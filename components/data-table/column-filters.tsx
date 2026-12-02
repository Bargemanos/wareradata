'use client'

import type { Column, RowData, Table } from '@tanstack/react-table'

import type { DataTableFeatures } from './features'

import type { NumberRange } from '@/lib/column-filters'

import { ArrowLeft, ChevronDown, ListFilter, X } from 'lucide-react'
import { useState } from 'react'
import { buttonVariants } from '@/components/ui/button'

import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { SearchInput } from '@/components/ui/search-input'
import { formatCompact, formatNumber, parseCompact } from '@/lib/format'
import { CategoryIcon } from './category-icon'

import { columnCategory, groupByCategory } from './column-categories'
import { columnLabel, filterKind, matchesQuery } from './column-views'
import { MenuCategoryLabel, MenuEmpty, MenuItem, MenuSeparator } from './menu-items'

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

function isSelect<TData extends RowData>(column: FilterColumn<TData>): boolean {
  return filterKind(column.columnDef) === 'select'
}

/**
 * Columns declaring a `filterFn`: a value set (`arrIncludesSome`) or a number range (`inNumberRange`).
 */
function filterableColumns<TData extends RowData>(table: DataTableInstance<TData>): FilterColumn<TData>[] {
  return table.getAllLeafColumns().filter(c => c.getCanFilter() && filterKind(c.columnDef) !== null)
}

/**
 * A range bound as text: compact when that's exact ("43.2B"), else in full
 * ("12,345"). '' for an open end.
 */
function boundText(n: number | undefined): string {
  if (n == null) {
    return ''
  }

  const compact = formatCompact(n)

  return parseCompact(compact) === n ? compact : formatNumber(n)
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
    return `${boundText(min)} – ${boundText(max)}`
  }

  return min != null ? `≥ ${boundText(min)}` : `≤ ${boundText(max)}`
}

/**
 * Checkboxes for a value set, searchable when long.
 */
function SelectEditor<TData extends RowData>({ column }: { column: FilterColumn<TData> }) {
  const [query, setQuery] = useState('')
  const options = column.columnDef.meta?.filterOptions ?? []
  const selected = (column.getFilterValue() as string[] | undefined) ?? []
  const shown = options.filter(o => matchesQuery(o.text, query))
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
        <MenuItem key={o.value} checked={selected.includes(o.value)} onClick={() => toggle(o.value)}>
          {o.label}
        </MenuItem>
      ))}
    </div>
  )
}

/**
 * Min and max inputs, taking "43.2B" or "1,234" as the table shows them, with
 * the current results' range and median as hints. A bound applies on Enter or
 * on leaving the field, so the rows don't refetch on every keystroke.
 */
function RangeEditor<TData extends RowData>({ column, table }: EditorProps<TData>) {
  const [min, max] = (column.getFilterValue() as NumberRange | undefined) ?? []
  const label = columnLabel(column.columnDef)
  const range = table.options.meta?.ranges?.[column.id]
  const applied = [boundText(min), boundText(max)]

  // The typed text, kept as is until applied. It resets when the filter
  // changes, by applying or from elsewhere (Back, Clear all).
  const [draft, setDraft] = useState(applied)
  const [synced, setSynced] = useState(applied.join('..'))
  if (applied.join('..') !== synced) {
    setSynced(applied.join('..'))
    setDraft(applied)
  }

  // Marked only once applying fails, so a half-typed "-" isn't flagged.
  const [tried, setTried] = useState(false)
  const invalid = draft.map(t => t.trim() !== '' && parseCompact(t) === undefined)
  const apply = () => {
    if (invalid.some(Boolean)) {
      setTried(true)

      return
    }

    if (draft.every((t, i) => t === applied[i])) {
      return
    }

    const bounds = draft.map(t => (t.trim() === '' ? undefined : parseCompact(t)))
    column.setFilterValue(bounds[0] == null && bounds[1] == null ? undefined : bounds)
  }

  const input = (index: 0 | 1) => (
    <Input
      aria-label={`${label} ${index ? 'maximum' : 'minimum'}`}
      aria-invalid={(tried && invalid[index]) || undefined}
      enterKeyHint="done"
      placeholder={range ? formatCompact(range[index]) : index ? 'Max' : 'Min'}
      value={draft[index]}
      onChange={(e) => {
        setTried(false)
        setDraft(index ? [draft[0], e.target.value] : [e.target.value, draft[1]])
      }}
      onBlur={apply}
      onKeyDown={(e) => {
        // Escape closes the menu, so it keeps what was typed like a click outside does.
        if (e.key === 'Enter' || e.key === 'Escape') {
          apply()
        }
      }}
    />
  )

  return (
    <div className="space-y-2 p-1">
      <div className="flex items-center gap-2">
        {input(0)}
        <span className="text-muted-foreground">–</span>
        {input(1)}
      </div>
      {range && (
        <p className="text-muted-foreground px-0.5 text-xs">
          Median
          {' '}
          {formatCompact(range[2])}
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
  const columns = filterable.filter(c => !c.getIsFiltered() && matchesQuery(columnLabel(c.columnDef), query))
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
      <PopoverTrigger className={buttonVariants({ variant: 'outline' })} aria-label="Filter">
        <ListFilter />
        <span className="hidden sm:inline">Filter</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-[70vh] w-64 overflow-y-auto p-1">
        {picked
          ? (
              <>
                <MenuItem onClick={() => setPicked(null)} className="font-medium">
                  <ArrowLeft className="text-muted-foreground size-4" />
                  {columnLabel(picked.columnDef)}
                </MenuItem>
                <MenuSeparator />
                <FilterEditor column={picked} table={table} />
              </>
            )
          : (
              <>
                <SearchInput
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
                {groupByCategory(columns).map(([category, cols]) => (
                  <div key={category}>
                    <MenuCategoryLabel category={category} />
                    {cols.map(c => (
                      <MenuItem key={c.id} inset onClick={() => setPicked(c)}>
                        {columnLabel(c.columnDef)}
                      </MenuItem>
                    ))}
                  </div>
                ))}
                {columns.length === 0 && <MenuEmpty />}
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
