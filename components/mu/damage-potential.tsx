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
  return Object.entries(rules.foods).reduce((best, food) => (food[1] > best[1] ? food : best), ['', 0])[0]
}

/**
 * The scenario lives in the URL so a link shares it.
 */
function useScenario(rules: FightRules): Scenario {
  const [q] = useScenarioState()

  return {
    bonus: q.bonus,
    food: q.food in rules.foods ? q.food : bestFood(rules),
    ammo: q.ammo in rules.ammo ? q.ammo : 'equipped',
    pill: q.pill,
    full: q.full,
  }
}

function useScenarioState() {
  return useQueryStates({
    bonus: parseAsInteger.withDefault(DEFAULT_BONUS),
    food: parseAsString.withDefault(''),
    ammo: parseAsString.withDefault('equipped'),
    pill: parseAsStringLiteral(PILL_PLANS).withDefault('max'),
    full: parseAsBoolean.withDefault(false),
  })
}

function usePotential({ members, rules, start }: Props) {
  const scenario = useScenario(rules)
  const rows = members.map(m => ({
    ...m,
    bars: startingBars(m.fighter, scenario, start),
    running: memberPotential(m.fighter, scenario, rules, start, HOURS),
  }))

  const total = rows[0]?.running.map((_, i) => rows.reduce((sum, r) => sum + r.running[i], 0)) ?? []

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
  const sorted = [...rows].sort((a, b) => (b.running.at(-1) ?? 0) - (a.running.at(-1) ?? 0))

  return (
    <div className="space-y-3">
      <ScenarioControls rules={props.rules} />

      <Panel className="space-y-5">
        <SectionHeading title="Damage potential" />
        <div className="grid grid-cols-3 gap-4 sm:grid-cols-6">
          {HORIZONS.map(h => (
            <Kpi key={h} label={`Next ${h}h`} value={<CompactNumber value={totalAfter(total, h)} />} />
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
              {HORIZONS.map(h => <TableHead key={h} className="text-right">{`+${h}h`}</TableHead>)}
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
  return [0, ...HORIZONS].map(h => (
    <TableCell key={h} className="text-right tabular-nums">
      <CompactNumber value={totalAfter(running, h)} />
    </TableCell>
  ))
}

function ScenarioControls({ rules }: { rules: FightRules }) {
  const [q, setQ] = useScenarioState()
  const scenario = useScenario(rules)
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
          value={q.bonus || ''}
          placeholder="0"
          onChange={e => setQ({ bonus: Math.min(MAX_BONUS, Math.max(0, Number(e.target.value))) })}
          className="w-24 tabular-nums"
        />
      </label>
      <Choice label="Food" value={scenario.food} options={foods} onChange={food => setQ({ food })} />
      <Choice
        label="Ammo"
        value={scenario.ammo}
        options={ammo}
        onChange={ammo => setQ({ ammo })}
      />
      <Choice
        label="Pills"
        value={scenario.pill}
        options={PILL_LABEL}
        onChange={pill => setQ({ pill })}
      />
      <Choice
        label="Health & hunger"
        value={scenario.full ? 'full' : 'now'}
        options={{ now: 'Current', full: 'All full' }}
        onChange={v => setQ({ full: v === 'full' })}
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
      <Select value={value} onValueChange={v => v && onChange(v)}>
        <SelectTrigger className="min-w-32">
          <SelectValue>{(v: T) => options[v]}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(options) as T[]).map(k => <SelectItem key={k} value={k}>{options[k]}</SelectItem>)}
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

/**
 * The running total as a line with hour marks, and a crosshair tooltip.
 */
function PotentialChart({ running, start }: { running: number[], start: number }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 720
  const H = 200
  const last = running.length - 1
  const max = (running.at(-1) ?? 0) * 1.05 || 1
  const x = (i: number) => (i / last) * W
  const y = (v: number) => (1 - v / max) * H
  const stepsPerHour = 60 / STEP_MINUTES
  const stepMs = STEP_MINUTES * MINUTE_MS
  const pct = (h: number) => `${(h / HOURS) * 100}%`

  return (
    <div className="relative pb-5">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-48 w-full overflow-visible"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setHover(Math.max(0, Math.min(last, Math.round(((e.clientX - r.left) / r.width) * last))))
        }}
        onPointerLeave={() => setHover(null)}
      >
        {[0.25, 0.5, 0.75, 1].map(t => (
          <GridLine key={t} x1={0} x2={W} y1={y(max * t / 1.05)} y2={y(max * t / 1.05)} />
        ))}
        {HORIZONS.map(h => (
          <GridLine key={h} x1={x(h * stepsPerHour)} x2={x(h * stepsPerHour)} y1={0} y2={H} dashed />
        ))}
        <polyline
          fill="none"
          stroke={COLOR.red}
          strokeWidth={2}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          points={[`0,${H}`, ...running.map((v, i) => `${x(i)},${y(v)}`)].join(' ')}
        />
        {hover != null && <GridLine x1={x(hover)} x2={x(hover)} y1={0} y2={H} stroke="var(--muted-foreground)" />}
      </svg>
      {HORIZONS.map(h => (
        <span
          key={h}
          // The first marks crowd each other on phones.
          className={cn(
            'text-muted-foreground absolute bottom-0 -translate-x-1/2 text-[11px] tabular-nums last:-translate-x-full',
            h < 4 && 'max-sm:hidden',
          )}
          style={{ left: pct(h) }}
        >
          {`${h}h`}
        </span>
      ))}
      {hover != null && (
        <div
          className={cn(
            'bg-popover text-popover-foreground pointer-events-none absolute top-0',
            'rounded-md border px-2 py-1 text-xs whitespace-nowrap shadow-sm',
          )}
          style={{ left: `min(calc(${(hover / last) * 100}% + 8px), calc(100% - 8rem))` }}
        >
          <div className="text-muted-foreground">
            {`${clock(start + hover * stepMs)} · ${hover ? `+${formatDuration(hover * stepMs)}` : 'Now'}`}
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
  const most = total.at(-1) ?? 0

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
        {SIDEBAR_HORIZONS.map(h => (
          <div key={h} className="flex items-center gap-3">
            <dt className="text-muted-foreground w-16 shrink-0 whitespace-nowrap">{`Next ${h}h`}</dt>
            <StackedBar
              className="bg-muted h-1.5 flex-1"
              total={most}
              segments={[{ key: 'damage', value: totalAfter(total, h), color: COLOR.red }]}
            />
            <dd className="w-14 text-right tabular-nums"><CompactNumber value={totalAfter(total, h)} /></dd>
          </div>
        ))}
      </dl>
    </SidebarSection>
  )
}
