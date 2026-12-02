'use client'

import type { Column, RowData, Table } from '@tanstack/react-table'

import type { DataTableFeatures } from './features'

import type { NumberRange } from '@/lib/column-filters'

import { ArrowLeft, Check, ChevronDown, ListFilter, X } from 'lucide-react'
import { useState } from 'react'
import { buttonVariants } from '@/components/ui/button'

import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { SearchInput } from '@/components/ui/search-input'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'
import { CategoryIcon } from './category-icon'

import { CATEGORIES, CATEGORY_META, columnCategory } from './column-categories'
import { columnLabel } from './column-views'
import { filterKind } from './features'

type FilterColumn<TData extends RowData> = Column<DataTableFeatures, TData>
type DataTableInstance<TData extends RowData> = Table<DataTableFeatures, TData>

interface EditorProps<TData extends RowData> {
  column: FilterColumn<TData>
  table: DataTableInstance<TData>
}

/**
 * Value lists longer than this get a search field.
 */
const SEARCHABLE_OPTIONS = 10

const ROW = 'hover:bg-accent flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm'

function isSelect<TData extends RowData>(column: FilterColumn<TData>): boolean {
  return filterKind(column.columnDef) === 'select'
}

/**
 * Columns declaring a `filterFn`: a value set (`arrIncludesSome`) or a number range (`inNumberRange`).
 */
function filterableColumns<TData extends RowData>(table: DataTableInstance<TData>): FilterColumn<TData>[] {
  return table.getAllLeafColumns().filter(c => c.getCanFilter() && filterKind(c.columnDef) !== null)
}

function matches(text: string, query: string): boolean {
  return text.toLowerCase().includes(query.trim().toLowerCase())
}

/**
 * A filter's value in a few words, for its chip.
 */
function summary<TData extends RowData>(column: FilterColumn<TData>): string {
  const value = column.getFilterValue()
  if (isSelect(column)) {
    const values = (value as string[] | undefined) ?? []
    const options = column.columnDef.meta?.filterOptions
    const first = options?.find(o => o.value === values[0])?.text ?? values[0]

    return values.length > 1 ? `${first} +${values.length - 1}` : first
  }

  const [min, max] = (value as NumberRange | undefined) ?? []
  if (min != null && max != null) {
    return `${formatNumber(min)} – ${formatNumber(max)}`
  }

  return min != null ? `≥ ${formatNumber(min)}` : `≤ ${formatNumber(max ?? null)}`
}

/**
 * Checkboxes for a value set, searchable when long.
 */
function SelectEditor<TData extends RowData>({ column }: { column: FilterColumn<TData> }) {
  const [query, setQuery] = useState('')
  const options = column.columnDef.meta?.filterOptions ?? []
  const selected = (column.getFilterValue() as string[] | undefined) ?? []
  const shown = options.filter(o => matches(o.text, query))
  const toggle = (value: string) => {
    const next = selected.includes(value) ? selected.filter(v => v !== value) : [...selected, value]
    column.setFilterValue(next.length ? next : undefined)
  }

  return (
    <div>
      {options.length > SEARCHABLE_OPTIONS && (
        <SearchInput
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search…"
          aria-label={`Search ${columnLabel(column.columnDef)} values`}
          className="mb-1"
        />
      )}
      {shown.map(o => (
        <button key={o.value} type="button" className={ROW} onClick={() => toggle(o.value)}>
          <span className="flex size-4 shrink-0 items-center justify-center">
            {selected.includes(o.value) && <Check className="size-3.5" />}
          </span>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/**
 * Min and max inputs, with the current results' range and median as hints.
 */
function RangeEditor<TData extends RowData>({ column, table }: EditorProps<TData>) {
  const [min, max] = (column.getFilterValue() as NumberRange | undefined) ?? []

  // Text drafts, so a half-typed "-" or "1." stays in the field.
  const [draft, setDraft] = useState([min?.toString() ?? '', max?.toString() ?? ''])
  const range = table.options.meta?.ranges?.[column.id]
  const update = (index: 0 | 1, text: string) => {
    const next = [...draft]
    next[index] = text
    setDraft(next)
    const bounds = next.map(t => (t.trim() === '' ? undefined : Number(t)))
    if (bounds.every(b => b === undefined || Number.isFinite(b))) {
      column.setFilterValue(bounds[0] == null && bounds[1] == null ? undefined : bounds)
    }
  }

  return (
    <div className="space-y-2 p-1">
      <div className="flex items-center gap-2">
        <Input
          inputMode="decimal"
          aria-label="Minimum"
          placeholder={range ? formatNumber(range[0]) : 'Min'}
          value={draft[0]}
          onChange={e => update(0, e.target.value)}
        />
        <span className="text-muted-foreground">–</span>
        <Input
          inputMode="decimal"
          aria-label="Maximum"
          placeholder={range ? formatNumber(range[1]) : 'Max'}
          value={draft[1]}
          onChange={e => update(1, e.target.value)}
        />
      </div>
      {range && (
        <p className="text-muted-foreground px-0.5 text-xs">
          Median
          {' '}
          {formatNumber(range[2])}
        </p>
      )}
    </div>
  )
}

function FilterEditor<TData extends RowData>({ column, table }: EditorProps<TData>) {
  return isSelect(column) ? <SelectEditor column={column} /> : <RangeEditor column={column} table={table} />
}

/**
 * "+ Filter": a searchable list of the filterable columns by category, then
 * the picked column's editor. Nothing for a table without filterable columns.
 */
export function AddFilterMenu<TData extends RowData>({ table }: { table: DataTableInstance<TData> }) {
  const [picked, setPicked] = useState<FilterColumn<TData> | null>(null)
  const [query, setQuery] = useState('')
  const filterable = filterableColumns(table)
  const columns = filterable.filter(c => !c.getIsFiltered() && matches(columnLabel(c.columnDef), query))
  if (!filterable.length) {
    return null
  }

  return (
    <Popover
      onOpenChange={(open) => {
        if (!open) {
          setPicked(null)
          setQuery('')
        }
      }}
    >
      <PopoverTrigger className={buttonVariants({ variant: 'outline' })}>
        <ListFilter />
        Filter
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-[70vh] w-64 overflow-y-auto p-1">
        {picked
          ? (
              <>
                <button type="button" onClick={() => setPicked(null)} className={cn(ROW, 'font-medium')}>
                  <ArrowLeft className="text-muted-foreground size-4" />
                  {columnLabel(picked.columnDef)}
                </button>
                <div className="bg-border -mx-1 my-1 h-px" />
                <FilterEditor column={picked} table={table} />
              </>
            )
          : (
              <>
                <SearchInput
                  autoFocus
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && columns[0]) {
                      setPicked(columns[0])
                    }
                  }}
                  placeholder="Filter by…"
                  aria-label="Search columns"
                  className="mb-1"
                />
                {CATEGORIES.map((category) => {
                  const cols = columns.filter(c => columnCategory(c.columnDef) === category)

                  return cols.length > 0 && (
                    <div key={category}>
                      <p className="text-muted-foreground flex items-center gap-1.5 px-2 pt-1.5 pb-1 text-xs">
                        <CategoryIcon category={category} />
                        {CATEGORY_META[category].label}
                      </p>
                      {cols.map(c => (
                        <button key={c.id} type="button" className={cn(ROW, 'pl-7')} onClick={() => setPicked(c)}>
                          {columnLabel(c.columnDef)}
                        </button>
                      ))}
                    </div>
                  )
                })}
                {columns.length === 0 && <p className="text-muted-foreground px-2 py-1.5 text-sm">No columns match.</p>}
              </>
            )}
      </PopoverContent>
    </Popover>
  )
}

/**
 * The active column filters, each a chip that opens its editor.
 */
export function FilterChips<TData extends RowData>({ table }: { table: DataTableInstance<TData> }) {
  const active = filterableColumns(table).filter(c => c.getIsFiltered())
  if (!active.length) {
    return null
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {active.map(column => (
        <div key={column.id} className="bg-muted/40 inline-flex h-8 items-center rounded-lg border">
          <Popover>
            <PopoverTrigger
              className="hover:bg-muted inline-flex h-full items-center gap-1.5 rounded-l-lg pr-1 pl-2.5 text-sm"
            >
              <CategoryIcon category={columnCategory(column.columnDef)} />
              <span className="text-muted-foreground">{columnLabel(column.columnDef)}</span>
              <span className="font-medium">{summary(column)}</span>
              <ChevronDown className="text-muted-foreground size-3.5" />
            </PopoverTrigger>
            <PopoverContent align="start" className="max-h-[70vh] w-64 overflow-y-auto p-1">
              <FilterEditor column={column} table={table} />
            </PopoverContent>
          </Popover>
          <button
            type="button"
            aria-label={`Remove ${columnLabel(column.columnDef)} filter`}
            onClick={() => column.setFilterValue(undefined)}
            className="text-muted-foreground hover:text-foreground hover:bg-muted inline-flex h-full items-center rounded-r-lg px-1.5"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="text-muted-foreground hover:text-foreground text-sm"
        onClick={() => table.resetColumnFilters(true)}
      >
        Clear all
      </button>
    </div>
  )
}
