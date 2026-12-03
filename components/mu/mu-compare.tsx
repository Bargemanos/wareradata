'use client'

import type { PotentialMember } from '@/lib/combat/mu-members'
import type { FightRules } from '@/lib/combat/potential'
import type { OptionalColumn } from '@/lib/mu-compare-config'
import type { MURow } from '@/lib/rows'

import { X } from 'lucide-react'
import { useQueryState } from 'nuqs'
import { Suspense } from 'react'

import { BuffBadge } from '@/components/badges/buff-badge'
import { CombatModeBadge } from '@/components/badges/combat-mode-badge'
import { CompactNumber } from '@/components/cells/compact-number'
import { UserNameCell } from '@/components/cells/user-name-cell'
import { TableFrame } from '@/components/data-table/table-frame'
import { SectionHeading } from '@/components/detail/section-heading'
import { EmptyDash } from '@/components/empty-dash'
import { Flag } from '@/components/flag'
import { InternalLink } from '@/components/links'
import { DamageCells } from '@/components/mu/damage-potential'
import { MuPicker } from '@/components/mu/mu-picker'
import { ScenarioControls } from '@/components/mu/scenario-controls'
import { useScenario } from '@/components/mu/use-scenario'
import { RelativeTime } from '@/components/relative-time'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { FORECAST_HOURS, HORIZONS, muPotential, totalAfter } from '@/lib/combat/potential'
import { detailHref } from '@/lib/detail-href'
import { formatDaysDuration, formatPercent, parseIso } from '@/lib/format'
import { compareParsers } from '@/lib/mu-compare-params'
import { cn } from '@/lib/utils'

export interface ComparedMU {
  mu: Pick<MURow, 'id' | 'name' | 'countryCode' | 'memberCount' | 'lastRefreshedAt'>
  members: PotentialMember[]
}

interface Props {
  units: ComparedMU[]
  rules: FightRules

  /**
   * The forecast's start, from the server so both renders agree.
   */
  start: number

  /**
   * Days without a connection after which the game counts a member as inactive.
   */
  inactiveDays: number

  /**
   * Member columns the owner has switched on.
   */
  optionalColumns: OptionalColumn[]

  /**
   * No room for another MU.
   */
  full: boolean
}

/**
 * The MUs' damage potential side by side, for the scenario the viewer sets.
 * The MUs live in the URL, so a link shares the comparison.
 */
export function MuCompare(props: Props) {
  return (
    <Suspense>
      <MuCompareInner {...props} />
    </Suspense>
  )
}

function MuCompareInner({ units, rules, start, inactiveDays, optionalColumns, full }: Props) {
  const [chosen] = useScenario(rules)

  // Bonus and ammo aren't chosen here, so a stray ?bonus= or ?ammo= can't skew
  // the comparison.
  const scenario = { ...chosen, bonus: rules.defaults.bonus, ammo: 'equipped' }

  // Server-rendered, so a change of MUs re-reads them.
  const [, setIds] = useQueryState('mu', compareParsers.mu.withOptions({ shallow: false }))
  const ids = units.map(unit => unit.mu.id)
  const select = (next: string[]) => setIds(next.length ? next : null)

  const potentials = units.map(unit => muPotential(unit.members, scenario, rules, start, FORECAST_HOURS))
  const [first, second] = potentials.map(potential => potential.total)

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <ScenarioControls rules={rules} withBattle={false} />
        {!full && <MuPicker picked={ids} onPick={id => select([...ids, id])} />}
      </div>
      {units.length > 0 && (
        <TableFrame>
          <Table className="min-w-[560px]">
            <TableHeader>
              <TableRow>
                <TableHead />
                {units.map(({ mu }) => (
                  <TableHead key={mu.id} className="text-right">
                    <span className="inline-flex items-center justify-end gap-1.5">
                      <Flag code={mu.countryCode} />
                      <InternalLink href={detailHref('mu', mu.id, mu.name)} bold>{mu.name}</InternalLink>
                      <button
                        type="button"
                        aria-label={`Remove ${mu.name}`}
                        onClick={() => select(ids.filter(id => id !== mu.id))}
                        className="text-muted-foreground hover:text-foreground rounded p-0.5"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </TableHead>
                ))}
                {second && (
                  <TableHead className="text-right">{`Gain from ${units[0].mu.name} to ${units[1].mu.name}`}</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>Active members</TableCell>
                {units.map(({ mu }, index) => (
                  <TableCell key={mu.id} className="text-right tabular-nums">
                    {`${potentials[index].countedMembers} of ${mu.memberCount}`}
                  </TableCell>
                ))}
                {second && <TableCell />}
              </TableRow>
              <TableRow>
                <TableCell>Data from</TableCell>
                {units.map(({ mu }) => (
                  <TableCell key={mu.id} className="text-muted-foreground text-right">
                    <RelativeTime iso={mu.lastRefreshedAt} />
                  </TableCell>
                ))}
                {second && <TableCell />}
              </TableRow>
              {[0, ...HORIZONS].map(hours => (
                <TableRow key={hours}>
                  <TableCell>{hours ? `Damage in the next ${hours}h` : 'Damage now'}</TableCell>
                  {potentials.map((potential, index) => (
                    <TableCell key={units[index].mu.id} className="text-right tabular-nums">
                      <CompactNumber value={totalAfter(potential.total, hours)} />
                    </TableCell>
                  ))}
                  {second && (
                    <TableCell className="text-right tabular-nums">
                      <Gain from={totalAfter(first, hours)} to={totalAfter(second, hours)} />
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableFrame>
      )}
      {units.map(({ mu }, index) => (
        <MemberTable
          key={mu.id}
          name={mu.name}
          rows={potentials[index].rows}
          start={start}
          inactiveDays={inactiveDays}
          optionalColumns={optionalColumns}
        />
      ))}
    </div>
  )
}

type MemberRow = ReturnType<typeof muPotential<PotentialMember>>['rows'][number]

interface MemberTableProps {
  name: string
  rows: MemberRow[]
  start: number
  inactiveDays: number
  optionalColumns: OptionalColumn[]
}

/**
 * One MU's members: what each can do now, from the last read of their profile
 * plus the regen since.
 */
function MemberTable({ name, rows, start, inactiveDays, optionalColumns }: MemberTableProps) {
  // Inactive members last: their full bars would put them on top.
  const sorted = rows.toSorted((left, right) => (
    Number(right.active) - Number(left.active) || (right.running.at(-1) ?? 0) - (left.running.at(-1) ?? 0)
  ))

  return (
    <section className="space-y-2">
      <SectionHeading title={`${name} members`} />
      <TableFrame>
        <Table className="min-w-[900px] table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-40">Member</TableHead>
              <TableHead className="w-24">Last seen</TableHead>
              <TableHead className="w-24">Pill</TableHead>
              <TableHead className="w-24 text-right">Health</TableHead>
              <TableHead className="w-20 text-right">Food</TableHead>
              {optionalColumns.includes('build') && <TableHead className="w-24">Build</TableHead>}
              {optionalColumns.includes('skillReset') && <TableHead className="w-28">Skill reset</TableHead>}
              <TableHead className="text-right">Now</TableHead>
              {HORIZONS.map(hours => <TableHead key={hours} className="text-right">{`+${hours}h`}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map(({ user, fighter, bars, running, counted, skillResetReadyAt }) => (
              <TableRow key={user.id} className={cn(!counted && 'opacity-50')}>
                <TableCell>
                  <UserNameCell
                    userId={user.id}
                    name={user.username}
                    avatarUrl={user.avatarUrl}
                    colorScheme={user.colorScheme}
                    countryCode={user.countryCode}
                  />
                </TableCell>
                <TableCell className="text-muted-foreground"><RelativeTime iso={user.lastConnectionAt} /></TableCell>
                <TableCell><BuffBadge status={user.buffStatus} endsAt={user.buffEndsAt} /></TableCell>
                <TableCell className="text-right tabular-nums">
                  {`${Math.round(bars.health)} / ${Math.round(fighter.healthMax)}`}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {`${Math.floor(bars.hunger)} / ${Math.round(fighter.hungerMax)}`}
                </TableCell>
                {optionalColumns.includes('build') && (
                  <TableCell><CombatModeBadge mode={user.combatMode} /></TableCell>
                )}
                {optionalColumns.includes('skillReset') && (
                  <TableCell className="tabular-nums">
                    <SkillReset readyAt={skillResetReadyAt} start={start} />
                  </TableCell>
                )}
                <DamageCells running={running} />
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableFrame>
      <p className="text-muted-foreground text-xs">
        {`Dimmed members were last seen over ${inactiveDays} days ago and aren't counted.`}
        {' Health and food are estimated from the last read of each profile plus the regen since.'}
      </p>
    </section>
  )
}

function SkillReset({ readyAt, start }: { readyAt: string | null, start: number }) {
  const ready = parseIso(readyAt)
  if (ready == null) {
    return <EmptyDash />
  }

  return ready <= start ? <>Ready</> : <>{formatDaysDuration(ready - start)}</>
}

/**
 * What moving from one total to another gains, as a signed percentage.
 */
function Gain({ from, to }: { from: number, to: number }) {
  if (!from) {
    return <EmptyDash />
  }

  const gain = to / from - 1

  return <>{`${gain > 0 ? '+' : ''}${formatPercent(gain)}`}</>
}
