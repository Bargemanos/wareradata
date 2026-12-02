'use client'

import type { SVGProps } from 'react'
import type { Fighter, FightRules, PillPlan, Scenario } from '@/lib/combat/potential'

import type { UserRow } from '@/lib/rows'
import { parseAsBoolean, parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs'

import { Suspense, useState } from 'react'

import { BuffBadge } from '@/components/badges/buff-badge'
import { CompactNumber } from '@/components/cells/compact-number'
import { PercentBar } from '@/components/cells/percent-bar'
import { UserNameCell } from '@/components/cells/user-name-cell'
import { COLOR } from '@/components/colors'
import { TableFrame } from '@/components/data-table/table-frame'
import { SidebarSection } from '@/components/detail/detail-sidebar'
import { Kpi } from '@/components/detail/kpi'
import { SectionHeading } from '@/components/detail/section-heading'
import { humanizeCode } from '@/components/factories/format'
import { Panel } from '@/components/panel'
import { StackedBar } from '@/components/stacked-bar'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  HELP_EVERY_HOURS,
  memberPotential,
  PILL_PLANS,
  startingBars,
  STEP_MINUTES,
  totalAfter,
} from '@/lib/combat/potential'
import { formatCompact, formatDuration, MINUTE_MS, percentOf, plural } from '@/lib/format'
import { cn } from '@/lib/utils'

type MemberUser = Pick<
  UserRow,
  'id' | 'username' | 'avatarUrl' | 'colorScheme' | 'countryCode' | 'buffStatus' | 'buffEndsAt'
>

interface PotentialMember {
  user: MemberUser
  fighter: Fighter
}

interface Props {
  members: PotentialMember[]
  rules: FightRules

  /**
   * The forecast's start, from the server so both renders agree.
   */
  start: number
}

/**
 * Members the game counts as inactive, left out of the forecast.
 */
interface Inactive {
  members: number
  days: number
}

const HORIZONS = [1, 2, 4, 8, 12, 24]
const HOURS = HORIZONS.at(-1)!

/**
 * The game caps battle bonus at 105%, 135% in revolts.
 */
const MAX_BONUS = 135

/**
 * A typical battle's bonus, so a bare link starts from realistic numbers.
 */
const DEFAULT_BONUS = 50

const PILL_LABEL: Record<PillPlan, string> = { 'max': 'Pill when ready', 'as-is': 'No new pills', 'none': 'No pills' }

/**
 * The food that heals most, what serious fighters eat.
 */
function bestFood(rules: FightRules): string {
  return Object.keys(rules.foods).toSorted((left, right) => rules.foods[right] - rules.foods[left])[0] ?? ''
}

/**
 * The scenario lives in the URL so a link shares it; unknown food or ammo
 * codes fall back to the defaults.
 */
function useScenario(rules: FightRules) {
  const [query, setScenario] = useQueryStates({
    bonus: parseAsInteger.withDefault(DEFAULT_BONUS),
    food: parseAsString.withDefault(''),
    ammo: parseAsString.withDefault('equipped'),
    pill: parseAsStringLiteral(PILL_PLANS).withDefault('max'),
    full: parseAsBoolean.withDefault(false),
  })

  const scenario: Scenario = {
    ...query,
    food: query.food in rules.foods ? query.food : bestFood(rules),
    ammo: query.ammo in rules.ammo ? query.ammo : 'equipped',
  }

  return [scenario, setScenario] as const
}

function usePotential({ members, rules, start }: Props) {
  const [scenario] = useScenario(rules)
  const rows = members.map(member => ({
    ...member,
    bars: startingBars(member.fighter, scenario, start),
    running: memberPotential(member.fighter, scenario, rules, start, HOURS),
  }))

  const total = rows[0]?.running.map((_, step) => rows.reduce((sum, row) => sum + row.running[step], 0)) ?? []

  return { scenario, rows, total }
}

/**
 * The MU page's Potential tab: how much damage the members can still add over
 * the next hours, for a battle bonus and assumptions the viewer sets.
 */
export function DamagePotential(props: Props & { inactive: Inactive }) {
  return (
    <Suspense>
      <DamagePotentialInner {...props} />
    </Suspense>
  )
}

function DamagePotentialInner({ inactive, ...props }: Props & { inactive: Inactive }) {
  const { rows, total } = usePotential(props)
  const sorted = rows.toSorted((left, right) => (right.running.at(-1) ?? 0) - (left.running.at(-1) ?? 0))

  return (
    <div className="space-y-3">
      <ScenarioControls rules={props.rules} />

      <Panel className="space-y-5">
        <SectionHeading title="Damage potential" />
        <div className="grid grid-cols-3 gap-4 sm:grid-cols-6">
          {HORIZONS.map(hours => (
            <Kpi key={hours} label={`Next ${hours}h`} value={<CompactNumber value={totalAfter(total, hours)} />} />
          ))}
        </div>
        <PotentialChart running={total} start={props.start} />
      </Panel>

      <TableFrame>
        <Table className="min-w-[920px] table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-40">Member</TableHead>
              <TableHead className="w-24">Pill</TableHead>
              <TableHead className="w-24">Health</TableHead>
              <TableHead className="w-24">Hunger</TableHead>
              <TableHead className="text-right">Now</TableHead>
              {HORIZONS.map(hours => <TableHead key={hours} className="text-right">{`+${hours}h`}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow className="bg-muted/40 font-medium">
              <TableCell colSpan={4}>{`All ${rows.length} members`}</TableCell>
              <DamageCells running={total} />
            </TableRow>
            {sorted.map(({ user, fighter, bars, running }) => (
              <TableRow key={user.id}>
                <TableCell>
                  <UserNameCell
                    userId={user.id}
                    name={user.username}
                    avatarUrl={user.avatarUrl}
                    colorScheme={user.colorScheme}
                    countryCode={user.countryCode}
                  />
                </TableCell>
                <TableCell><BuffBadge status={user.buffStatus} endsAt={user.buffEndsAt} /></TableCell>
                <TableCell><PercentBar value={percentOf(bars.health, fighter.healthMax)} width={36} /></TableCell>
                <TableCell><PercentBar value={percentOf(bars.hunger, fighter.hungerMax)} width={36} /></TableCell>
                <DamageCells running={running} />
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableFrame>

      <p className="text-muted-foreground text-xs">
        {'An upper bound: every member hits with all the health and hunger shown right away, then with their regen, '
          + `eating a food per hunger point and asking the MU for help every ${HELP_EVERY_HOURS}h. The bars are their `
          + 'last refresh plus the regen since, unless all are set to full.'}
        {inactive.members > 0 && ` ${plural(inactive.members, 'member')} not seen in ${inactive.days} days left out.`}
      </p>
    </div>
  )
}

function DamageCells({ running }: { running: number[] }) {
  return [0, ...HORIZONS].map(hours => (
    <TableCell key={hours} className="text-right tabular-nums">
      <CompactNumber value={totalAfter(running, hours)} />
    </TableCell>
  ))
}

function ScenarioControls({ rules }: { rules: FightRules }) {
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

function GridLine({ dashed, stroke = 'var(--border)', ...props }: SVGProps<SVGLineElement> & { dashed?: boolean }) {
  return (
    <line stroke={stroke} strokeDasharray={dashed ? '2 3' : undefined} vectorEffect="non-scaling-stroke" {...props} />
  )
}

function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

const CHART_WIDTH = 720
const CHART_HEIGHT = 200
const STEPS_PER_HOUR = 60 / STEP_MINUTES
const STEP_MS = STEP_MINUTES * MINUTE_MS

/**
 * The running total as a line with hour marks, and a crosshair tooltip.
 */
function PotentialChart({ running, start }: { running: number[], start: number }) {
  const [hover, setHover] = useState<number | null>(null)
  const lastStep = running.length - 1
  const final = running.at(-1) || 1
  const xAt = (step: number) => (step / lastStep) * CHART_WIDTH
  const yAt = (total: number) => (1 - total / (final * 1.05)) * CHART_HEIGHT

  return (
    <div className="relative pb-5">
      <svg
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        preserveAspectRatio="none"
        className="h-48 w-full overflow-visible"
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect()
          const step = Math.round(((event.clientX - box.left) / box.width) * lastStep)
          setHover(Math.max(0, Math.min(lastStep, step)))
        }}
        onPointerLeave={() => setHover(null)}
      >
        {[0.25, 0.5, 0.75, 1].map(share => (
          <GridLine key={share} x1={0} x2={CHART_WIDTH} y1={yAt(final * share)} y2={yAt(final * share)} />
        ))}
        {HORIZONS.map(hours => (
          <GridLine
            key={hours}
            x1={xAt(hours * STEPS_PER_HOUR)}
            x2={xAt(hours * STEPS_PER_HOUR)}
            y1={0}
            y2={CHART_HEIGHT}
            dashed
          />
        ))}
        <polyline
          fill="none"
          stroke={COLOR.red}
          strokeWidth={2}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          points={[`0,${CHART_HEIGHT}`, ...running.map((total, step) => `${xAt(step)},${yAt(total)}`)].join(' ')}
        />
        {hover != null && (
          <GridLine x1={xAt(hover)} x2={xAt(hover)} y1={0} y2={CHART_HEIGHT} stroke="var(--muted-foreground)" />
        )}
      </svg>
      {HORIZONS.map(hours => (
        <span
          key={hours}
          // The first marks crowd each other on phones.
          className={cn(
            'text-muted-foreground absolute bottom-0 -translate-x-1/2 text-[11px] tabular-nums last:-translate-x-full',
            hours < 4 && 'max-sm:hidden',
          )}
          style={{ left: `${(hours / HOURS) * 100}%` }}
        >
          {`${hours}h`}
        </span>
      ))}
      {hover != null && (
        <div
          className={cn(
            'bg-popover text-popover-foreground pointer-events-none absolute top-0',
            'rounded-md border px-2 py-1 text-xs whitespace-nowrap shadow-sm',
          )}
          style={{ left: `min(calc(${(hover / lastStep) * 100}% + 8px), calc(100% - 8rem))` }}
        >
          <div className="text-muted-foreground">
            {`${clock(start + hover * STEP_MS)} · ${hover ? `+${formatDuration(hover * STEP_MS)}` : 'Now'}`}
          </div>
          <div className="tabular-nums">{formatCompact(running[hover])}</div>
        </div>
      )}
    </div>
  )
}

const SIDEBAR_HORIZONS = [1, 4, 8, 24]

/**
 * The headline numbers in the MU sidebar, so every tab shows them.
 */
export function DamagePotentialSection(props: Props) {
  return (
    <Suspense>
      <DamagePotentialSectionInner {...props} />
    </Suspense>
  )
}

function DamagePotentialSectionInner(props: Props) {
  const { scenario, total } = usePotential(props)
  const final = total.at(-1) ?? 0

  return (
    <SidebarSection>
      <SectionHeading
        title="Damage potential"
        aside={(
          <span className="text-muted-foreground text-xs">
            {scenario.bonus ? `+${scenario.bonus}% bonus` : 'no bonus'}
          </span>
        )}
      />
      <dl className="space-y-1.5 text-sm">
        {SIDEBAR_HORIZONS.map(hours => (
          <div key={hours} className="flex items-center gap-3">
            <dt className="text-muted-foreground w-16 shrink-0 whitespace-nowrap">{`Next ${hours}h`}</dt>
            <StackedBar
              className="bg-muted h-1.5 flex-1"
              total={final}
              segments={[{ key: 'damage', value: totalAfter(total, hours), color: COLOR.red }]}
            />
            <dd className="w-14 text-right tabular-nums"><CompactNumber value={totalAfter(total, hours)} /></dd>
          </div>
        ))}
      </dl>
    </SidebarSection>
  )
}
