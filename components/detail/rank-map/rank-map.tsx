import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import type { MemberRanks, PlayerStat } from './members'
import type { Peer, RankMapView } from './peer-ticks'
import type { PeerRow, Peers } from './peers'
import type { UserRow } from '@/lib/rows'

import { Stem, StemTrack } from '@/components/detail/stem'
import { Panel } from '@/components/panel'
import { formatNumber, formatRank, ofFirst, topPercent } from '@/lib/format'
import { cn } from '@/lib/utils'
import { HighlightedPlayerName, MemberTicks } from './member-ticks'
import { memberRanks } from './members'
import { PeerTicks, RankMapViews, ViewTabs } from './peer-ticks'
import { peerRows, rowKey } from './peers'
import { RANK_MARKS, rankPosition, VALUE_MARKS, valuePosition } from './scale'

/**
 * The tick header's insets must match the row columns either side of the track.
 */
const ROW_COLUMNS = 'grid-cols-[minmax(0,1fr)_auto_8.5rem] sm:grid-cols-[9.5rem_6rem_minmax(0,1fr)_8.5rem]'
const TRACK_INSET = 'mr-[calc(8.5rem+1rem)] ml-[calc(9.5rem+6rem+2rem)]'

export interface RankMapRow {
  label: string

  /**
   * A muted glyph before the label, for rows that need telling apart at a glance.
   */
  icon?: LucideIcon
  value: number | null | undefined

  /**
   * Formatted value (e.g. <CompactNumber>); falls back to the raw number.
   */
  display?: ReactNode
  rank: number | null | undefined

  /**
   * The player stat this row compares with, to place members (and the
   * highlighted player) on the same track.
   */
  stat?: PlayerStat
}

export interface RankMapGroup {
  title: string
  color: string
  rows: RankMapRow[]
}

interface Props {
  /**
   * Whose ranks these are; the heading reads "Where {name} ranks among …".
   */
  name: string
  groups: RankMapGroup[]

  /**
   * Size of the ranked set; the track runs from last to #1.
   */
  total: number

  /**
   * What the ranked set holds, plural ("players", "MUs").
   */
  unit: string

  /**
   * The set to compare with, this one included, drawn as ticks by their share
   * of the #1's value on every row and ranked among themselves.
   */
  peers?: Peers

  /**
   * The group's players, drawn as ticks on every row with a {@link RankMapRow.stat}.
   */
  members?: Members
}

interface Members {
  rows: UserRow[]

  /**
   * One of them, singular ("member", "citizen", "other MU member").
   */
  noun: string

  /**
   * Size of the player set the ticks are ranked in.
   */
  players: number
}

/**
 * Hides a view's layer while the other view shows.
 */
const HIDE: Record<RankMapView, string> = {
  peers: 'group-data-[view=members]/rank-map:hidden',
  members: 'group-data-[view=peers]/rank-map:hidden',
}

const MARKS: Record<RankMapView, typeof RANK_MARKS> = { peers: VALUE_MARKS, members: RANK_MARKS }

const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1)

/**
 * "25 members", "1 other MU member".
 */
function memberLabel({ rows, noun }: { rows: unknown[], noun: string }) {
  return `${formatNumber(rows.length)} ${noun}${rows.length === 1 ? '' : 's'}`
}

/**
 * Every stat as a dot on one shared track, so strong and weak spots read at a
 * glance. With peers, the track is the share of the #1's value and every other
 * member of the ranked set is a tick on it; with members, it's the rank and
 * each member is a tick ranked among all players. With both, tabs pick.
 */
export function RankMap({ name, groups, total, unit, peers: allPeers, members }: Props) {
  // Alone in its set (the only MU of its country), there's nothing to compare with.
  const peers = allPeers && allPeers.all.length > 1 ? allPeers : undefined
  const stats = groups.flatMap(g => g.rows.flatMap(r => (r.stat ? [r.stat] : [])))
  const memberSet = members && { ...members, rows: members.rows.map(m => memberRanks(m, stats)) }
  const peerSet = peers && peerRows(peers, groups)
  // Without peers, the rank view shows even with no members to tick.
  const views = [...(peers ? ['peers' as const] : []), ...(memberSet || !peers ? ['members' as const] : [])]
  const hide = (view: RankMapView) => (views.length > 1 ? HIDE[view] : '')
  const peerLabel = peers?.scope ? `${capitalize(unit)} ${peers.scope}` : `All ${unit}`

  return (
    <Panel as="section">
      <RankMapViews>
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="font-medium">
            Where {name} ranks among
            {' '}
            {peerSet && (
              <span className={hide('peers')}>
                {formatNumber(peerSet.count + 1)} {unit}{peers.scope && ` ${peers.scope}`}
              </span>
            )}
            {(memberSet || !peers) && <span className={hide('members')}>{formatNumber(total)} {unit}</span>}
          </h2>
          <span className="text-muted-foreground ml-auto inline-flex items-center text-xs">
            {memberSet && views.length === 1 && memberSet.rows.length > 0 && memberLabel(memberSet)}
            {memberSet && <HighlightedPlayerName members={memberSet.rows} />}
          </span>
        </div>
        {peerSet && memberSet && views.length > 1 && (
          <ViewTabs
            tabs={{
              peers: { label: peerLabel, count: peerSet.count + 1 },
              members: { label: `${capitalize(memberSet.noun)}s`, count: memberSet.rows.length },
            }}
          />
        )}

        {/* Lines up with the track column of the rows below. */}
        <div className={cn('text-muted-foreground relative hidden h-6 text-[10px] sm:block', TRACK_INSET)}>
          {views.map(view => (
            <div key={view} className={cn('absolute inset-0', hide(view))}>
              {MARKS[view].map(m => (
                <span
                  key={m.label}
                  className="absolute top-2 -translate-x-1/2 whitespace-nowrap tabular-nums"
                  style={{ left: `${m.at}%` }}
                >
                  {m.label}
                </span>
              ))}
            </div>
          ))}
        </div>

        {groups.map(g => (
          <div key={g.title} className="mt-2 border-t pt-2">
            <h3 className="text-xs font-medium tracking-wide uppercase" style={{ color: g.color }}>{g.title}</h3>
            {g.rows.map(row => (
              <Row
                key={row.label}
                row={row}
                color={g.color}
                total={total}
                hide={hide}
                members={memberSet}
                peers={peerSet && { names: peerSet.names, ...peerSet.rows.get(rowKey(g, row))! }}
              />
            ))}
          </div>
        ))}
      </RankMapViews>
    </Panel>
  )
}

interface RowProps {
  row: RankMapRow
  color: string
  total: number
  hide: (view: RankMapView) => string
  members?: { rows: MemberRanks[], players: number }
  peers?: PeerRow & { names: Peer[] }
}

/**
 * On phones the track drops under the label so it keeps the full width.
 */
function Row({ row, color, total, hide, members, peers }: RowProps) {
  const { label, icon: Icon, value, display, rank, stat } = row
  // Everyone at zero shares one rank, which would read as "top 12%" for nothing.
  const ranked = rank != null && value != null && value !== 0
  const peerRank = peers?.rank

  return (
    <div className={cn('grid items-center gap-x-3 gap-y-0.5 py-1 text-sm sm:gap-x-4', ROW_COLUMNS)}>
      <span className="text-muted-foreground inline-flex min-w-0 items-center gap-1.5">
        {Icon && <Icon className="size-3.5 shrink-0" />}
        <span className="truncate">{label}</span>
      </span>
      <span className="text-right whitespace-nowrap tabular-nums">
        {value == null ? '–' : (display ?? formatNumber(value))}
      </span>
      <StemTrack className="order-last col-span-3 h-4 sm:order-none sm:col-span-1">
        {peers && (
          <div className={cn('absolute inset-0', hide('peers'))}>
            <Marks marks={MARKS.peers} />
            <PeerTicks ticks={peers.ticks} peers={peers.names} color={color} />
            {peerRank != null && <Stem pct={valuePosition(value!, peers.max)} color={color} />}
          </div>
        )}
        {(members || !peers) && (
          <div className={cn('absolute inset-0', hide('members'))}>
            <Marks marks={MARKS.members} />
            {stat && members && (
              <MemberTicks stat={stat} members={members.rows} players={members.players} color={color} />
            )}
            {ranked && <Stem pct={rankPosition(rank, total)} color={color} />}
          </div>
        )}
      </StemTrack>
      <span className="text-muted-foreground text-right text-xs tabular-nums">
        {peers && (
          <span className={hide('peers')}>
            <RankText
              rank={peerRank}
              detail={peerRank != null && (peerRank === 1 ? lead(value!, peers.best) : ofFirst(value! / peers.max))}
            />
          </span>
        )}
        {(members || !peers) && (
          <span className={hide('members')}>
            <RankText rank={ranked ? rank : null} detail={ranked && topPercent(rank, total)} />
          </span>
        )}
      </span>
    </div>
  )
}

/**
 * "#3 · 84% of #1", or "unranked" without a rank.
 */
function RankText({ rank, detail }: { rank: number | null | undefined, detail: ReactNode }) {
  if (rank == null) {
    return 'unranked'
  }

  return (
    <>
      <span className="text-foreground">{formatRank(rank)}</span>
      {' · '}
      {detail}
    </>
  )
}

/**
 * How far the #1 is ahead of the #2: "1.2× #2".
 */
function lead(value: number, best: number) {
  if (best <= 0) {
    return 'the only one'
  }

  return value > best ? `${(value / best).toFixed(1)}× #2` : 'tied'
}

function Marks({ marks }: { marks: typeof RANK_MARKS }) {
  return marks.map(m => (
    <div
      key={m.label}
      className="bg-muted-foreground/45 absolute top-0.5 h-3 w-px -translate-x-1/2"
      style={{ left: `${m.at}%` }}
    />
  ))
}
