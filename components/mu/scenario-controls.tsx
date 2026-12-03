'use client'

import type { FightRules, PillPlan } from '@/lib/combat/potential'

import { humanizeCode } from '@/components/factories/format'
import { Panel } from '@/components/panel'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MAX_BONUS } from '@/lib/combat/potential'
import { useScenario } from './use-scenario'

/**
 * The game caps battle bonus at 105%, 135% in revolts.
 */
const PILL_LABEL: Record<PillPlan, string> = { 'max': 'Pill when ready', 'as-is': 'No new pills', 'none': 'No pills' }

interface Props {
  rules: FightRules

  /**
   * False where the owner fixes the battle bonus and each member's own food
   * and ammo count, so none of them is chosen here.
   */
  withBattle?: boolean
}

export function ScenarioControls({ rules, withBattle = true }: Props) {
  const [scenario, setScenario] = useScenario(rules)
  const foods = Object.fromEntries(Object.entries(rules.foods).map(([code, share]) => (
    [code, `${humanizeCode(code)} (${Math.round(share * 100)}%)`]
  )))

  const ammo = {
    equipped: 'As equipped',
    ...Object.fromEntries(Object.entries(rules.ammo).map(([code, bonus]) => (
      [code, `${humanizeCode(code)} (+${bonus}%)`]
    ))),
  }

  return (
    <Panel padding="sm" className="flex flex-wrap items-end gap-x-4 gap-y-2">
      {withBattle && (
        <>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Battle bonus %</span>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_BONUS}
              value={scenario.bonus || ''}
              placeholder="0"
              onChange={event => setScenario({ bonus: Math.min(MAX_BONUS, Math.max(0, Number(event.target.value))) })}
              className="w-24 tabular-nums"
            />
          </label>
          <Choice label="Food" value={scenario.food} options={foods} onChange={food => setScenario({ food })} />
          <Choice label="Ammo" value={scenario.ammo} options={ammo} onChange={ammo => setScenario({ ammo })} />
        </>
      )}
      <Choice label="Pills" value={scenario.pill} options={PILL_LABEL} onChange={pill => setScenario({ pill })} />
      <Choice
        label="Health & hunger"
        value={scenario.full ? 'full' : 'current'}
        options={{ current: 'Current', full: 'All full' }}
        onChange={bars => setScenario({ full: bars === 'full' })}
      />
    </Panel>
  )
}

function Choice<T extends string>({ label, value, options, onChange }: {
  label: string
  value: T
  options: Record<T, string>
  onChange: (value: T) => void
}) {
  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <Select value={value} onValueChange={picked => picked && onChange(picked)}>
        <SelectTrigger className="min-w-32">
          <SelectValue>{(picked: T) => options[picked]}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(options) as T[]).map(option => (
            <SelectItem key={option} value={option}>{options[option]}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  )
}
