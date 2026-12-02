'use client'

import type { ColumnSort, RowData } from '@tanstack/react-table'
import type { ReactNode } from 'react'

import type { ExtraTab } from './column-view-tabs'
import type { ColumnView } from './column-views'
import type { ColumnDef } from './features'

import type { PagedResult, QueryParams } from '@/lib/query'
import { useTable } from '@tanstack/react-table'
import { RotateCw } from 'lucide-react'
import { Suspense, useEffect, useRef, useState, useTransition } from 'react'

import { Button } from '@/components/ui/button'
import { SearchInput } from '@/components/ui/search-input'
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { parseColumnFilters, serializeColumnFilters } from '@/lib/column-filters'
import { cn } from '@/lib/utils'

import { AddFilterMenu, FilterChips } from './column-filters'
import { ColumnViewTabs } from './column-view-tabs'
import { columnId, columnViewCount, columnViews, columnViewSorts, viewVisibility } from './column-views'
import { ColumnsMenu } from './columns-menu'
import { DataTableHeaderCell } from './data-table-header-cell'
import { DataTableRow } from './data-table-row'
import { dataTableFeatures, filterKind } from './features'
import { fetchPaginated } from './fetch-paginated'
import { Pagination } from './pagination'
import { TableFrame } from './table-frame'
import { usePersistedColumnVisibility } from './use-persisted-column-visibility'
import { useTableUrlState } from './use-table-url-state'

/**
 * Props of an entity table wrapper (UsersTable, MUsTable, …), so a detail
 * page can scope and trim it and give it its own Overview.
 */
export type EntityTableProps<TData extends RowData> = {
  initial: PagedResult<TData>
} & Pick<DataTableProps<TData>, 'baseFilter' | 'omitColumns' | 'overview' | 'extraTab'>

interface DataTableProps<TData extends RowData> {
  /**
   * Names the table's remembered column visibility. Tables sharing a column
   * set share an id, so hiding a column on /users also hides it on a country's
   * citizens tab.
   */
  tableId: string
  columns: ColumnDef<TData>[]
  initialData: PagedResult<TData>
  initialSort: ColumnSort

  /**
   * Must match the size of `initialData` and be one of PAGE_SIZES.
   */
  pageSize?: number

  /**
   * The `/api/*` route serving this table's pages.
   */
  endpoint: string

  /**
   * A locked-in scope (e.g. `muId:<id>`) the user's filter can narrow but not widen.
   */
  baseFilter?: string
  searchPlaceholder?: string

  /**
   * Optional element rendered next to the search input — typically a help
   * affordance (info icon + popover) for pages that support advanced
   * query syntax.
   */
  searchHint?: ReactNode

  /**
   * Column ids left out entirely, for columns the page already implies (e.g.
   * MU on an MU's members). Gone from the Columns menu too.
   */
  omitColumns?: string[]

  /**
   * Called with the row under the pointer, and null when it leaves.
   */
  onRowHover?: (row: TData | null) => void

  /**
   * Shown in place of the rows on the Overview tab, for a detail page's summary
   * of the group the rows belong to.
   */
  overview?: ReactNode

  /**
   * A tab after Overview showing a detail page's other content instead of the
   * rows (an alliance's member countries).
   */
  extraTab?: ExtraTab
}

/**
 * Wraps the table in a Suspense boundary because the inner component reads URL
 * search params (via nuqs `useTableUrlState` -> `useSearchParams`). Next
 * requires a Suspense boundary around any client component that reads them.
 */
export function DataTable<TData extends RowData>(props: DataTableProps<TData>) {
  return (
    <Suspense>
      <DataTableInner {...props} />
    </Suspense>
  )
}

function DataTableInner<TData extends RowData>({
  tableId,
  columns: allColumns,
  initialData,
  initialSort,
  pageSize: defaultPageSize = 25,
  endpoint,
  baseFilter,
  searchPlaceholder = 'Filter…',
  searchHint,
  omitColumns,
  onRowHover,
  overview,
  extraTab,
}: DataTableProps<TData>) {
  const columns = omitColumns
    ? allColumns.filter(c => !omitColumns.includes(columnId(c)))
    : allColumns

  const views = columnViews(columns)
  const [firstView, ...restViews] = views
  const tabIds: string[] = extraTab && firstView ? [firstView, extraTab.id, ...restViews] : views

  const {
    q,
    filterInput,
    setFilterInput,
    f,
    columnFilters,
    setColumnFilters,
    sorting,
    setSorting,
    pageIndex,
    setPageIndex,
    pageSize,
    setPageSize,
    view: tab,
    setView,
    isAtInitialState,
  } = useTableUrlState({ initialSort, defaultPageSize, views: tabIds, viewSorts: columnViewSorts(columns) })

  // From all columns, so stored choices for omitted ones match the full table's.
  const hiddenByDefault = allColumns
    .filter(c => c.meta?.hiddenByDefault)
    .map(columnId)

  const [columnVisibility, setColumnVisibility] = usePersistedColumnVisibility(tableId, hiddenByDefault)

  // Tables without view tabs show every column; so does the extra tab, which shows no rows.
  const onExtraTab = extraTab !== undefined && tab === extraTab.id
  const view = (onExtraTab ? 'all' : tab || 'all') as ColumnView
  const shownColumns = viewVisibility(columns, view) ?? columnVisibility
  const [data, setData] = useState<PagedResult<TData>>(initialData)
  const [isPending, startTransition] = useTransition()
  const [loadFailed, setLoadFailed] = useState(false)

  // Lets Retry re-run the fetch effect with unchanged params.
  const [retryCount, setRetryCount] = useState(0)

  // Adopt a fresh `initialData` (after revalidatePath) only while the user
  // hasn't sorted, filtered or paged; React's adjust-state-on-prop-change pattern.
  const [prevInitialData, setPrevInitialData] = useState(initialData)
  if (initialData !== prevInitialData) {
    setPrevInitialData(initialData)
    if (isAtInitialState) {
      setData(initialData)
    }
  }

  // Filters on columns this table lacks (a hand-edited or shared URL) would hide every row unseen.
  const filterIds = columns.filter(c => filterKind(c)).map(columnId)
  const knownFilters = serializeColumnFilters(parseColumnFilters(f).filter(cf => filterIds.includes(cf.id)))

  // Skip the very first fetch when state matches initialData (no URL params).
  // After any state change, fetch from the server.
  const firstRenderRef = useRef(true)

  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false
      if (isAtInitialState) {
        return
      }
    }

    const first = sorting[0]
    const query: QueryParams = {
      page: pageIndex,
      pageSize,
      sort: first?.id ?? null,
      dir: first?.desc ? 'desc' : 'asc',
      filter: q,
      baseFilter,
      columnFilters: knownFilters,
    }

    // Responses can arrive out of order; a stale one must not overwrite a newer result.
    let superseded = false
    startTransition(async () => {
      try {
        const result = await fetchPaginated<TData>(endpoint, query)
        if (!superseded) {
          setData(result)
          setLoadFailed(false)
        }
      } catch {
        if (!superseded) {
          setLoadFailed(true)
        }
      }
    })

    return () => {
      superseded = true
    }
  }, [pageIndex, pageSize, sorting, q, knownFilters, endpoint, baseFilter, isAtInitialState, retryCount])

  const pageCount = Math.max(1, Math.ceil(data.total / pageSize))

  const table = useTable({
    features: dataTableFeatures,
    data: data.rows,
    columns,
    state: { sorting, columnVisibility: shownColumns, columnFilters },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: updater => setColumnVisibility(
      updater,
      // Omitted ids count as known so this page keeps their stored choices.
      [...table.getAllLeafColumns().filter(c => c.getCanHide()).map(c => c.id), ...(omitColumns ?? [])],
    ),
    manualSorting: true,
    manualFiltering: true,
    meta: { ranges: data.ranges },
  })

  const rows = table.getRowModel().rows

  const tabs = views.length > 0 && (
    <ColumnViewTabs
      views={views}
      value={onExtraTab ? extraTab.id : view}
      onChange={setView}
      counts={columnViewCount(columns)}
      extraTab={extraTab}
    />
  )

  const content = onExtraTab ? extraTab.content : view === 'overview' ? overview : null
  if (content) {
    return (
      <div className="space-y-3">
        {tabs}
        {content}
      </div>
    )
  }

  return (
    <div className="space-y-3" data-pending={isPending ? 'true' : 'false'}>
      {/* Tabs first, so switching to an Overview without a search leaves them in place. */}
      {tabs}

      <div className="flex items-center gap-2">
        <SearchInput
          value={filterInput}
          onChange={e => setFilterInput(e.target.value)}
          onClear={() => setFilterInput('')}
          placeholder={searchPlaceholder}
          aria-label="Filter table"
          className="w-full max-w-xl"
        />
        {searchHint}
        <AddFilterMenu table={table} />
        {view === 'all' && <ColumnsMenu table={table} />}
      </div>

      <FilterChips table={table} />

      {loadFailed && (
        <div
          role="alert"
          className="border-destructive/40 bg-destructive/10 flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
        >
          <span>Couldn&apos;t load these results. The rows below may be out of date.</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRetryCount(n => n + 1)}
            disabled={isPending}
          >
            <RotateCw />
            Retry
          </Button>
        </div>
      )}

      <TableFrame className={cn(isPending && 'opacity-60')}>
        <Table className="table-fixed">
          <TableHeader>
            {table.getHeaderGroups().map(hg => (
              <TableRow key={hg.id}>
                {hg.headers.map((header, index) => (
                  <DataTableHeaderCell key={header.id} header={header} sticky={index === 0} />
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.map(row => <DataTableRow key={row.id} row={row} onHover={onRowHover} />)}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={table.getVisibleLeafColumns().length} className="h-24 text-center">
                  No results.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableFrame>

      <Pagination
        pageIndex={pageIndex}
        pageCount={pageCount}
        pageSize={pageSize}
        total={data.total}
        disabled={isPending}
        onPageChange={setPageIndex}
        onPageSizeChange={setPageSize}
      />
    </div>
  )
}
