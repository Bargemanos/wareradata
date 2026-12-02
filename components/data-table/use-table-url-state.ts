'use client'

import type { ColumnFiltersState, ColumnSort, OnChangeFn, SortingState, Updater } from '@tanstack/react-table'

import type { ColumnFilter } from '@/lib/column-filters'
import { parseAsInteger, parseAsString, parseAsStringEnum, useQueryState, useQueryStates } from 'nuqs'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { parseColumnFilters, serializeColumnFilters } from '@/lib/column-filters'
import { useStored } from '@/lib/local-storage'

const FILTER_DEBOUNCE_MS = 250

const urlOpts = { shallow: true, scroll: false, history: 'replace' as const }

/**
 * The last view tab picked on any table, so every table that has it opens there.
 */
const VIEW_KEY = 'wareradata:column-view'

/**
 * A table's default page size must be one of these.
 */
export const PAGE_SIZES = [25, 50, 100] as const

interface Args<V extends string> {
  initialSort: ColumnSort
  defaultPageSize: number

  /**
   * The table's view tabs, the first being its default; empty for none.
   */
  views?: readonly V[]

  /**
   * Default sort per view tab, replacing `initialSort` while that tab is open.
   */
  viewSorts?: Partial<Record<string, ColumnSort>>

  /**
   * Ids of the filterable columns. Filters on other ids (a hand-edited or
   * shared URL) are dropped, since they would hide every row without a chip.
   */
  filterIds?: readonly string[]
}

interface State<V extends string> {
  /**
   * Debounced filter value — drives the fetch.
   */
  q: string

  /**
   * Snappy input value — drives the controlled `<Input value=...>`.
   */
  filterInput: string
  setFilterInput: (value: string) => void

  /**
   * Debounced column filters, serialized — drives the fetch.
   */
  columnFilterQuery: string

  /**
   * Snappy column filters — drive the table state and filter controls.
   */
  columnFilters: ColumnFiltersState
  setColumnFilters: OnChangeFn<ColumnFiltersState>
  sorting: SortingState
  setSorting: (updater: SortingState | ((prev: SortingState) => SortingState)) => void
  pageIndex: number
  setPageIndex: (updater: number | ((prev: number) => number)) => void
  pageSize: number
  setPageSize: (size: number) => void

  /**
   * The open view tab: the URL's, else the last one picked on any table, else
   * the first. Switching tabs drops the sort and page, so the new tab opens on
   * its own default sort. '' for a table without tabs.
   */
  view: V | ''
  setView: (view: V) => void

  /**
   * True when the fetched rows match `initialSort` with no filter or paging,
   * i.e. `initialData` is still the right page.
   */
  isAtInitialState: boolean
}

/**
 * Syncs the table's search, column filters, sort and page with the URL,
 * leaving defaults out so the URL stays clean.
 *
 * Search and filters are debounced, and updates are shallow so the server
 * doesn't re-render on each change.
 */
export function useTableUrlState<V extends string>({
  initialSort,
  defaultPageSize,
  views = [],
  viewSorts,
  filterIds = [],
}: Args<V>): State<V> {
  const [q, filterInput, setFilterInput] = useDebouncedParam('q')
  const [f, filtersInput, setFiltersInput] = useDebouncedParam('f')
  // Joined, so the memo holds while the caller rebuilds the array each render.
  const filterIdList = filterIds.join(',')
  const columnFilterQuery = serializeColumnFilters(knownFilters(f, filterIdList))
  const columnFilters = useMemo(() => knownFilters(filtersInput, filterIdList), [filtersInput, filterIdList])
  const setColumnFilters = useCallback(
    (updater: Updater<ColumnFiltersState>) => {
      const next = typeof updater === 'function' ? updater(columnFilters) : updater
      setFiltersInput(serializeColumnFilters(next))
    },
    [columnFilters, setFiltersInput],
  )

  const [viewParam, setViewParam] = useQueryState('view', parseAsString.withDefault('').withOptions(urlOpts))
  const [storedView, setStoredView] = useStored(VIEW_KEY)

  // Views this table lacks (from another table's URL or pick) fall back.
  const view = views.find(v => v === viewParam) ?? views.find(v => v === storedView) ?? views[0] ?? ''
  const defaultSort = viewSorts?.[view] ?? initialSort

  const [sortParam, setSortParam] = useQueryState(
    'sort',
    parseAsString.withDefault(defaultSort.id).withOptions(urlOpts),
  )

  const defaultDir = sortDir(defaultSort)
  const [dirParam, setDirParam] = useQueryState(
    'dir',
    parseAsStringEnum(['asc', 'desc']).withDefault(defaultDir).withOptions(urlOpts),
  )

  const [pageParam, setPageParam] = useQueryState(
    'page',
    parseAsInteger.withDefault(1).withOptions(urlOpts),
  )

  const [sizeParam, setSizeParam] = useQueryState(
    'size',
    parseAsInteger.withDefault(defaultPageSize).withOptions(urlOpts),
  )

  // Hand-edited URLs can carry any size.
  const pageSize = (PAGE_SIZES as readonly number[]).includes(sizeParam) ? sizeParam : defaultPageSize
  const setPageSize = useCallback(
    (size: number) => {
      setSizeParam(size === defaultPageSize ? null : size)
    },
    [defaultPageSize, setSizeParam],
  )

  const pageIndex = Math.max(0, pageParam - 1)
  const setPageIndex = useCallback(
    (updater: number | ((prev: number) => number)) => {
      const next = typeof updater === 'function' ? updater(pageIndex) : updater
      setPageParam(next === 0 ? null : next + 1)
    },
    [pageIndex, setPageParam],
  )

  const sorting: SortingState = useMemo(
    () => [{ id: sortParam, desc: dirParam === 'desc' }],
    [sortParam, dirParam],
  )

  const setSorting = useCallback(
    (updater: SortingState | ((prev: SortingState) => SortingState)) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater
      const first = next[0] ?? defaultSort
      const nextDir = sortDir(first)
      setSortParam(first.id === defaultSort.id ? null : first.id)
      setDirParam(nextDir === defaultDir ? null : nextDir)
    },
    [sorting, setSortParam, setDirParam, defaultSort, defaultDir],
  )

  // Any change to sort, filter or page size snaps back to page 1 — keeps URLs
  // sensible (a page index into a now-different set is rarely useful).
  const resetKey = `${sortParam}:${dirParam}|${q}|${columnFilterQuery}|${pageSize}`
  const lastResetKeyRef = useRef(resetKey)
  if (lastResetKeyRef.current !== resetKey) {
    lastResetKeyRef.current = resetKey
    if (pageIndex !== 0) {
      setPageIndex(0)
    }
  }

  const isAtInitialState
    = pageIndex === 0
      && q === ''
      && columnFilterQuery === ''
      && sortParam === initialSort.id
      && dirParam === sortDir(initialSort)
      && pageSize === defaultPageSize

  return {
    q,
    filterInput,
    setFilterInput,
    columnFilterQuery,
    columnFilters,
    setColumnFilters,
    sorting,
    setSorting,
    pageIndex,
    setPageIndex,
    pageSize,
    setPageSize,
    view,
    setView: (next: V) => {
      const isDefault = next === views[0]
      setSortParam(null)
      setDirParam(null)
      setPageParam(null)
      setViewParam(isDefault ? null : next)
      setStoredView(isDefault ? null : next)
    },
    isAtInitialState,
  }
}

/**
 * A URL param edited through an input: the input updates at once, the param
 * after a pause, so history doesn't fill with every keystroke. Returns
 * [param, input, setInput].
 */
function useDebouncedParam(key: string): [string, string, (value: string) => void] {
  const [param, setParam] = useQueryState(key, parseAsString.withDefault('').withOptions(urlOpts))
  const [input, setInput] = useState(param)

  // The last value typed, to tell typing from an outside URL change
  // (back/forward, a link like /users?q=country:nl) that must overwrite the input.
  const lastTypedRef = useRef(param)
  if (param !== lastTypedRef.current && param !== input) {
    lastTypedRef.current = param
    setInput(param)
  }

  useEffect(() => {
    if (input === param) {
      return
    }

    const handle = setTimeout(() => {
      lastTypedRef.current = input
      setParam(input || null)
    }, FILTER_DEBOUNCE_MS)

    return () => clearTimeout(handle)
  }, [input, param, setParam])

  return [param, input, setInput]
}

function knownFilters(text: string, filterIdList: string): ColumnFilter[] {
  const ids = filterIdList.split(',')

  return parseColumnFilters(text).filter(cf => ids.includes(cf.id))
}

function sortDir(sort: ColumnSort): 'asc' | 'desc' {
  return sort.desc ? 'desc' : 'asc'
}

/**
 * The `tab` URL key for pages that swap one DataTable for another behind tabs.
 * Every table reads the same keys, so a tab switch clears them; `?page=2` from
 * one table would otherwise carry into the next.
 */
export function useTableTabs<T extends string>(tabs: readonly T[]): [T, (next: string) => void] {
  const [{ tab }, setState] = useQueryStates(
    {
      tab: parseAsStringEnum([...tabs]).withDefault(tabs[0]),
      q: parseAsString,
      f: parseAsString,
      sort: parseAsString,
      dir: parseAsString,
      page: parseAsString,
      view: parseAsString,
    },
    urlOpts,
  )

  const select = useCallback((next: string) => {
    void setState({ tab: next as T, q: null, f: null, sort: null, dir: null, page: null, view: null })
  }, [setState])

  return [tab as T, select]
}
