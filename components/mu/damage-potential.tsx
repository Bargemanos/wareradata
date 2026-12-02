'use client'

import type { Fighter, FightRules, PillPlan, Scenario } from '@/lib/combat/potential'

import type { UserRow } from '@/lib/rows'
import {
  parseAsArrayOf,
  parseAsBoolean,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from 'nuqs'

import { Suspense } from 'react'
import {
  Area,
  AreaChart,
  Tooltip as RechartsTooltip,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts'

import { BuffBadge } from '@/components/badges/buff-badge'
import { CompactNumber } from '@/components/cells/compact-number'
import { PercentBar } from '@/components/cells/percent-bar'
import { UserNameCell } from '@/components/cells/user-name-cell'
import { ChartTooltip } from '@/components/chart/chart-tooltip'
import { CHART_AXIS, CHART_GRID } from '@/components/chart/styles'
import { COLOR } from '@/components/colors'
import { TableFrame } from '@/components/data-table/table-frame'
import { BarRow } from '@/components/detail/bar-row'
import { SidebarSection } from '@/components/detail/detail-sidebar'
import { SectionHeading } from '@/components/detail/section-heading'
import { humanizeCode } from '@/components/factories/format'
import { InfoPopover } from '@/components/info-popover'
import { Panel } from '@/components/panel'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  HELP_EVERY_HOURS,
  memberPotential,
  PILL_PLANS,
  startingBars,
  STEP_MINUTES,
  totalAfter,
} from '@/lib/combat/potential'
import { formatCompactFixed, formatDuration, formatRelativeTime, HOUR_MS, percentOf } from '@/lib/format'
import { cn } from '@/lib/utils'

type MemberUser = Pick<
  UserRow,
  'id' | 'username' | 'avatarUrl' | 'colorScheme' | 'countryCode' | 'buffStatus' | 'buffEndsAt' | 'lastConnectionAt'
>

interface PotentialMember {
  user: MemberUser
  fighter: Fighter

  /**
   * False when the game counts them as inactive: shown, never counted.
   */
  active: boolean
}

interface Props {
  members: PotentialMember[]
  rules: FightRules

  /**
   * The forecast's start, from the server so both renders agree.
   */
  start: number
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

    // Members left out by hand, say because they're away.
    out: parseAsArrayOf(parseAsString).withDefault([]),
  })

  const scenario = {
    ...query,
    food: query.food in rules.foods ? query.food : bestFood(rules),
    ammo: query.ammo in rules.ammo ? query.ammo : 'equipped',
  } satisfies Scenario

  return [scenario, setScenario] as const
}

function usePotential({ members, rules, start }: Props) {
  const [scenario, setScenario] = useScenario(rules)
  const rows = members.map(member => ({
    ...member,
    bars: startingBars(member.fighter, scenario, start),
    running: memberPotential(member.fighter, scenario, rules, start, HOURS),
    counted: member.active && !scenario.out.includes(member.user.id),
  }))

  const counted = rows.filter(row => row.counted)
  const total = rows[0]?.running.map((_, step) => counted.reduce((sum, row) => sum + row.running[step], 0)) ?? []

  return { scenario, setScenario, rows, countedMembers: counted.length, total }
}

/**
 * The MU page's Potential tab: how much damage the members can still add over
 * the next hours, for a battle bonus and assumptions the viewer sets.
 */
export function DamagePotential(props: Props & { inactiveDays: number }) {
  return (
    <Suspense>
      <DamagePotentialInner {...props} />
    </Suspense>
  )
}

function DamagePotentialInner({ inactiveDays, ...props }: Props & { inactiveDays: number }) {
  const { scenario, setScenario, rows, countedMembers, total } = usePotential(props)
  const setOut = (out: string[]) => setScenario({ out: out.length ? out : null })
  const active = rows.filter(row => row.active)

  // Inactive members last: their full bars would put them on top.
  const sorted = rows.toSorted((left, right) => (
    Number(right.active) - Number(left.active) || (right.running.at(-1) ?? 0) - (left.running.at(-1) ?? 0)
  ))

  return (
    <div className="space-y-3">
      <ScenarioControls rules={props.rules} />

      <Panel className="space-y-5">
        <SectionHeading title="Damage potential" />
        <PotentialChart running={total} start={props.start} />
        <HowItWorks inactiveDays={inactiveDays} />
      </Panel>

      <TableFrame>
        <Table className="min-w-[920px] table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-8">
                <Checkbox
                  aria-label="Count all members"
                  checked={countedMembers === active.length}
                  indeterminate={countedMembers > 0 && countedMembers < active.length}
                  onCheckedChange={all => setOut(all ? [] : active.map(row => row.user.id))}
                />
              </TableHead>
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
              <TableCell colSpan={5}>
                {countedMembers === active.length
                  ? `All ${active.length} active members`
                  : `${countedMembers} of ${active.length} active members`}
              </TableCell>
              <DamageCells running={total} />
            </TableRow>
            {sorted.map(({ user, fighter, bars, running, active, counted }) => (
              // Dim all but the checkbox, so an unticked box still reads as one to tick.
              <TableRow key={user.id} className={cn(!counted && '*:not-first:opacity-50')}>
                <TableCell>
                  {active
                    ? (
                        <Checkbox
                          aria-label={`Count ${user.username}`}
                          checked={counted}
                          onCheckedChange={count => setOut(
                            count ? scenario.out.filter(id => id !== user.id) : [...scenario.out, user.id],
                          )}
                        />
                      )
                    : <InactiveCheckbox user={user} />}
                </TableCell>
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
    </div>
  )
}

/**
 * The model in one line under the chart, with the details behind an info icon.
 */
function HowItWorks({ inactiveDays }: { inactiveDays: number }) {
  return (
    <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
      An upper bound: every member hits with all they have, then with their regen as it comes in.
      <InfoPopover label="How it's worked out" contentClassName="w-96">
        <p className="mb-2 font-medium">How it's worked out</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
          <dt className="text-muted-foreground">Members</dt>
          <dd>{`Those seen in the last ${inactiveDays} days, unless you untick them in the table`}</dd>
          <dt className="text-muted-foreground">Start</dt>
          <dd>Health and hunger at their last refresh plus the regen since, or all full</dd>
          <dt className="text-muted-foreground">Refills</dt>
          <dd>{`Regen as it comes in, a food per hunger point, MU help every ${HELP_EVERY_HOURS}h`}</dd>
          <dt className="text-muted-foreground">Per hit</dt>
          <dd>Average damage from skills, gear, ammo and your bonus, with misses and crits; pills raise or lower it</dd>
          <dt className="text-muted-foreground">Health cost</dt>
          <dd>Lower with armor and dodge</dd>
        </dl>
      </InfoPopover>
    </div>
  )
}

/**
 * A member the game counts as inactive: a box that can't be ticked, with why.
 */
function InactiveCheckbox({ user }: { user: MemberUser }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex" />}>
        <Checkbox aria-label={`${user.username} is inactive`} checked={false} disabled />
      </TooltipTrigger>
      <TooltipContent>
        {`Inactive (last seen ${formatRelativeTime(user.lastConnectionAt)}), so not counted`}
      </TooltipContent>
    </Tooltip>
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

function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

const STEPS_PER_HOUR = 60 / STEP_MINUTES

/**
 * The marks labelled on the curve; the first hours sit too close to label.
 */
const CURVE_MARKS = [0, 4, 8, 12, 24]

/**
 * The running total as an area with its value labelled at each mark, and a
 * crosshair tooltip for any moment in between.
 */
function PotentialChart({ running, start }: { running: number[], start: number }) {
  const points = running.map((total, step) => ({ hours: step / STEPS_PER_HOUR, total }))

  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={points} margin={{ top: 28, right: 24, bottom: 0, left: 24 }}>
        {CURVE_MARKS.slice(1).map(hours => <ReferenceLine key={hours} x={hours} {...CHART_GRID} />)}
        <XAxis
          {...CHART_AXIS}
          dataKey="hours"
          type="number"
          domain={[0, HOURS]}
          ticks={CURVE_MARKS}
          tickFormatter={(hours: number) => (hours ? `${hours}h` : 'Now')}
        />
        <YAxis hide domain={[0, running.at(-1) || 1]} />
        <RechartsTooltip
          cursor={{ stroke: 'var(--muted-foreground)' }}
          isAnimationActive={false}
          content={({ active, payload }) => {
            const point = payload?.[0]?.payload as typeof points[number] | undefined
            if (!active || !point) {
              return null
            }

            const ahead = point.hours * HOUR_MS

            return (
              <ChartTooltip>
                <div className="text-neutral-400">
                  {`${clock(start + ahead)} · ${ahead ? `+${formatDuration(ahead)}` : 'Now'}`}
                </div>
                <div className="text-sm font-medium tabular-nums">{formatCompactFixed(point.total)}</div>
              </ChartTooltip>
            )
          }}
        />
        <Area
          dataKey="total"
          type="monotone"
          stroke={COLOR.red}
          strokeWidth={2}
          fill={COLOR.red}
          fillOpacity={0.12}
          isAnimationActive={false}
          activeDot={{ r: 4, strokeWidth: 0 }}
        />
        {CURVE_MARKS.map(hours => (
          <ReferenceDot
            key={hours}
            x={hours}
            y={totalAfter(running, hours)}
            r={4}
            fill={COLOR.red}
            stroke="var(--card)"
            strokeWidth={2}
            label={{
              ...CHART_AXIS.tick,
              value: formatCompactFixed(totalAfter(running, hours)),
              position: 'top',
              offset: 10,
              fill: 'var(--foreground)',
              fontSize: 12,
              fontWeight: 500,
            }}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  )
}

const SIDEBAR_HORIZONS = [0, 1, 4, 8, 24]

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
      <dl className="space-y-1.5">
        {SIDEBAR_HORIZONS.map(hours => (
          <BarRow
            key={hours}
            label={hours ? `Next ${hours}h` : 'Now'}
            segments={[{ key: 'damage', value: totalAfter(total, hours), color: COLOR.red }]}
            total={final}
            value={<CompactNumber value={totalAfter(total, hours)} />}
          />
        ))}
      </dl>
    </SidebarSection>
  )
}
