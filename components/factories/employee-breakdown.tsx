import type { ReactNode } from 'react'
import type { LedgerEmployee } from '@/lib/factories/ledger'

import { TooltipRow, TooltipSection } from '@/components/cells/tooltip-ledger'
import { ItemIcon } from '@/components/item-icon'
import { signed, STAT_NAMES } from '@/lib/factories/employee-stats'
import { formatNumber } from '@/lib/format'

import { goldSigned, humanizeCode, netClass } from './format'

/**
 * Everything the roster knows about one employee, for the name tooltip: where
 * each stat comes from, the bonus and happiness reasons, specialization, tool and
 * the money behind Net/day.
 */
export function EmployeeBreakdown({ employee, factory }: { employee: LedgerEmployee, factory?: ReactNode }) {
  const wageRate = formatNumber(employee.wagePerHour)

  return (
    <div className="w-64 space-y-2.5">
      <div>
        <div className="text-sm font-medium">{employee.name}</div>
        <div className="text-neutral-400">
          {factory && <>{factory} · </>}{employee.age}y · retires in {employee.retireInDays}d
        </div>
      </div>

      <TooltipSection title="Stats (base + trained + traits)">
        {STAT_NAMES.map((stat) => {
          const detail = employee.stats[stat]
          const extras = detail.contributions
            .map(({ code, delta, percent }) => `${humanizeCode(code)} ${signed(delta, percent ? '%' : '')}`)
            .join(', ')

          return (
            <TooltipRow key={stat} label={humanizeCode(stat)}>
              {detail.base} + {detail.trained}
              {extras && <span className="text-neutral-400"> · {extras}</span>}
              {' = '}
              <b>{detail.total}</b>
            </TooltipRow>
          )
        })}
        <TooltipRow label="Potential">{employee.potential} / {employee.potentialMax}</TooltipRow>
      </TooltipSection>

      <TooltipSection title={`Production bonus +${employee.bonusPct}%`}>
        {employee.bonusSources.map(bonus => (
          <TooltipRow key={bonus.source} label={humanizeCode(bonus.source)}>+{bonus.percent}%</TooltipRow>
        ))}
      </TooltipSection>

      <TooltipSection title={`Happiness ${employee.happiness}`}>
        {employee.happinessReasons.map((reason, index) => (
          // Reasons can repeat (employee.g. two care boosts), so the index keeps keys unique.
          // eslint-disable-next-line react/no-array-index-key
          <TooltipRow key={`${reason.label}-${index}`} label={humanizeCode(reason.label)}>
            <span className={netClass(reason.delta)}>{signed(reason.delta)}</span>
          </TooltipRow>
        ))}
      </TooltipSection>

      {(employee.specBest || employee.tool) && (
        <TooltipSection title="Specialization & tool">
          {employee.specBest && (
            <TooltipRow label="Specialization">
              {employee.specHere} here
              {employee.specBest.level > employee.specHere && (
                <span className="text-neutral-400">
                  {' · best '}
                  <ItemIcon code={employee.specBest.itemCode} small />
                  {` ${employee.specBest.level}`}
                </span>
              )}
            </TooltipRow>
          )}
          {employee.tool && (
            <TooltipRow label="Tool">
              {humanizeCode(employee.tool.code)} +{employee.tool.bonusPct}% · {Math.round(employee.tool.durabilityPct)}%
            </TooltipRow>
          )}
        </TooltipSection>
      )}

      <TooltipSection title="Per day">
        <TooltipRow label="Revenue">
          <span className="text-green">{goldSigned(employee.revenuePerDay)}</span>
        </TooltipRow>
        {employee.inputCostPerDay >= 0.05 && (
          <TooltipRow label="Inputs">
            <span className="text-red">{goldSigned(-employee.inputCostPerDay)}</span>
          </TooltipRow>
        )}
        <TooltipRow
          label={<>Wage <span className="text-neutral-500">({wageRate}/h, asks {employee.wageExpectation})</span></>}
        >
          <span className="text-red">{goldSigned(-employee.wagePerDay)}</span>
        </TooltipRow>
        <TooltipRow label="Net" className="mt-0.5 border-t border-white/20 pt-0.5 font-medium">
          <span className={netClass(employee.netPerDay)}>{goldSigned(employee.netPerDay)}</span>
        </TooltipRow>
      </TooltipSection>
    </div>
  )
}
