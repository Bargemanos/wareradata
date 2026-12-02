'use client'

import type { FactoryLedgerRow } from '@/lib/factories/ledger'
import type { PortfolioTotals } from '@/lib/factories/profit'

import { useState } from 'react'

import { Panel } from '@/components/panel'
import { plural } from '@/lib/format'
import { FactoryIncome } from './factory-income'
import { FactoryRoster } from './factory-roster'
import { FactoryValueMap } from './factory-value-map'

/**
 * The user-page factories section: the daily income bar and the roster
 * in one card, then the value map cards when there are employees to plot.
 */
export function FactoryOverview({ rows, totals }: { rows: FactoryLedgerRow[], totals: PortfolioTotals }) {
  const [open, setOpen] = useState(() => new Set<string>())
  const employeeCount = rows.reduce((n, r) => n + r.employees.length, 0)
  const disabledCount = rows.filter(r => r.disabled).length
  const allOpen = open.size === rows.length

  function toggle(id: string) {
    setOpen((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) {
        next.add(id)
      }

      return next
    })
  }

  return (
    <>
      <Panel as="section" padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 pt-4 sm:px-5">
          <h2 className="font-medium">Factories</h2>
          <span className="text-muted-foreground text-xs tabular-nums">
            {disabledCount > 0
              ? `${plural(totals.count, 'factory', 'factories')} · ${disabledCount} disabled`
              : totals.activeCount < totals.count
                ? `${totals.activeCount}/${totals.count} active`
                : plural(totals.count, 'factory', 'factories')}
            {' · '}
            {plural(employeeCount, 'employee')}
          </span>
        </div>
        <div className="max-w-2xl px-4 pt-3 pb-4 sm:px-5">
          <FactoryIncome rows={rows} totals={totals} />
        </div>
        <div className="flex justify-end border-t px-4 py-2 sm:px-5">
          <button
            type="button"
            onClick={() => setOpen(allOpen ? new Set() : new Set(rows.map(r => r.id)))}
            className="text-muted-foreground hover:text-foreground text-xs"
          >
            {allOpen ? 'Collapse all' : 'Expand all'}
          </button>
        </div>
        <FactoryRoster rows={rows} totals={totals} open={open} onToggle={toggle} />
      </Panel>
      {employeeCount > 0 && <FactoryValueMap rows={rows} />}
    </>
  )
}
