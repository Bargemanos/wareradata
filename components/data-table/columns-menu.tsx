'use client'

import type { RowData, Table } from '@tanstack/react-table'

import type { Category } from './column-categories'
import type { DataTableFeatures } from './features'
import { Check, ChevronDown, ChevronRight, Columns3, Minus } from 'lucide-react'

import { useState } from 'react'
import { buttonVariants } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { SearchInput } from '@/components/ui/search-input'

import { cn } from '@/lib/utils'

import { CategoryIcon } from './category-icon'
import { CATEGORY_META, groupByCategory } from './column-categories'
import { columnLabel, matchesQuery } from './column-views'
import { MenuCategoryLabel, MenuEmpty, MenuItem, MenuSeparator } from './menu-items'

type TriState = 'all' | 'some' | 'none'

/**
 * The Columns popover, with the hideable columns grouped by category and a search.
 */
export function ColumnsMenu<TData extends RowData>({ table }: { table: Table<DataTableFeatures, TData> }) {
  const [open, setOpen] = useState<Set<Category>>(() => new Set())
  const toggleOpen = (category: Category) =>
    setOpen((current) => {
      const next = new Set(current)
      if (next.has(category)) {
        next.delete(category)
      } else {
        next.add(category)
      }

      return next
    })

  const [query, setQuery] = useState('')
  const searching = query.trim() !== ''

  const allColumns = table.getAllColumns()
  // The leading identity column (MU / Country / User / …) gets its own top-level
  // toggle rather than being buried in the General group.
  const primary = allColumns[0]?.getCanHide() ? allColumns[0] : null
  const hideable = allColumns.filter(c => c.getCanHide() && c !== primary)
  const shown = hideable.filter(c => matchesQuery(columnLabel(c.columnDef), query))

  return (
    <Popover onOpenChange={open => !open && setQuery('')}>
      <PopoverTrigger className={cn(buttonVariants({ variant: 'outline' }), 'ml-auto')} aria-label="Columns">
        <Columns3 />
        <span className="hidden sm:inline">Columns</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-[70vh] w-56 overflow-y-auto p-1">
        <SearchInput
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Find a column…"
          aria-label="Search columns"
          className="mb-1"
        />
        {!searching && (
          <>
            <MenuItem onClick={() => table.toggleAllColumnsVisible(true)}>Show all</MenuItem>
            <MenuItem onClick={() => hideable.forEach(c => c.toggleVisibility(false))}>Hide all</MenuItem>
            <MenuSeparator />
          </>
        )}

        {primary && matchesQuery(columnLabel(primary.columnDef), query) && (
          <MenuItem
            checked={primary.getIsVisible()}
            onClick={() => primary.toggleVisibility(!primary.getIsVisible())}
            className="font-medium"
          >
            {columnLabel(primary.columnDef)}
          </MenuItem>
        )}

        {groupByCategory(shown).map(([category, cols]) => {
          const items = cols.map(column => (
            <MenuItem
              key={column.id}
              inset
              checked={column.getIsVisible()}
              onClick={() => column.toggleVisibility(!column.getIsVisible())}
            >
              {columnLabel(column.columnDef)}
            </MenuItem>
          ))

          // A search lists every match under a plain label, since a count or
          // toggle-all over just the matches would read as the whole group.
          if (searching) {
            return (
              <div key={category}>
                <MenuCategoryLabel category={category} />
                {items}
              </div>
            )
          }

          const meta = CATEGORY_META[category]
          const onCount = cols.filter(c => c.getIsVisible()).length
          const state: TriState = onCount === cols.length ? 'all' : onCount === 0 ? 'none' : 'some'
          const isOpen = open.has(category)
          const Chevron = isOpen ? ChevronDown : ChevronRight
          const toggleAll = () => {
            const target = state !== 'all'
            cols.forEach(c => c.toggleVisibility(target))
          }

          return (
            <div key={category}>
              <div className="flex items-center text-sm font-medium">
                <button
                  type="button"
                  onClick={() => toggleOpen(category)}
                  className="hover:bg-accent flex flex-1 items-center gap-1.5 rounded-md px-2 py-1.5"
                >
                  <Chevron className="text-muted-foreground size-4 shrink-0" />
                  <CategoryIcon category={category} />
                  {meta.label}
                  <span className="text-muted-foreground ml-auto text-xs tabular-nums">
                    {onCount}
                    /
                    {cols.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={toggleAll}
                  title="Toggle all"
                  aria-label={`Toggle all ${meta.label} columns`}
                  className="hover:bg-accent mr-0.5 flex size-7 shrink-0 items-center justify-center rounded-md"
                >
                  <TriBox state={state} />
                </button>
              </div>

              {isOpen && items}
            </div>
          )
        })}
        {searching && shown.length === 0 && <MenuEmpty />}
      </PopoverContent>
    </Popover>
  )
}

function TriBox({ state }: { state: TriState }) {
  return (
    <span
      className={cn(
        'flex size-4 items-center justify-center rounded-[3px] border',
        state === 'none' ? 'border-muted-foreground/50' : 'border-foreground/70 bg-foreground/10',
      )}
    >
      {state === 'all' && <Check className="size-3" />}
      {state === 'some' && <Minus className="size-3" />}
    </span>
  )
}
