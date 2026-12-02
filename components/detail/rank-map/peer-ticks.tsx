'use client'

import type { ReactNode } from 'react'

import type { PeerTick } from './peers'

import { createContext, use, useState } from 'react'

import { Flag } from '@/components/flag'
import { Tabs, TabsList, TabsTab } from '@/components/ui/tabs'
import { formatNumber, formatRank, ofFirst } from '@/lib/format'
import { valueShare } from './scale'

import { TickLabel, TickMarker, TickTrack } from './tick-track'

export interface Peer {
  name: string

  /**
   * Its country, for a flag.
   */
  code: string | null
}

export type RankMapView = 'peers' | 'members'

const PeerContext = createContext<{
  view: RankMapView
  show: (view: RankMapView) => void
  hovered: number | null
  hover: (peer: number | null) => void
} | null>(null)

/**
 * The rank map's view and hovered peer; only inside {@link RankMapViews}.
 */
function usePeers() {
  const peers = use(PeerContext)
  if (!peers) {
    throw new Error('usePeers needs a <RankMapViews> around it')
  }

  return peers
}

/**
 * Holds which set the rank map's ticks show, as `data-view` for the
 * `group/rank-map` variants, and which peer the pointer is on.
 */
export function RankMapViews({ children }: { children: ReactNode }) {
  const [view, setView] = useState<RankMapView>('peers')
  const [hovered, setHovered] = useState<number | null>(null)

  return (
    <PeerContext value={{ view, show: setView, hovered, hover: setHovered }}>
      <div className="group/rank-map" data-view={view}>{children}</div>
    </PeerContext>
  )
}

/**
 * Picks the set the rank map compares with, each tab named with its size.
 */
export function ViewTabs({ tabs }: { tabs: Record<RankMapView, { label: string, count: number }> }) {
  const { view, show } = usePeers()

  return (
    <Tabs value={view} onValueChange={next => show(next as RankMapView)}>
      <TabsList className="mb-1">
        {(['peers', 'members'] as const).map(v => (
          <TabsTab key={v} value={v} className="inline-flex items-baseline gap-1.5 first:pl-0">
            {tabs[v].label}
            <span className="text-muted-foreground/70 text-xs tabular-nums">{formatNumber(tabs[v].count)}</span>
          </TabsTab>
        ))}
      </TabsList>
    </Tabs>
  )
}

/**
 * The other groups as ticks on a value track. Pointing at a tick marks that
 * peer with a white tick on every row.
 */
export function PeerTicks({ ticks, peers, color }: { ticks: PeerTick[], peers: Peer[], color: string }) {
  const { hovered, hover } = usePeers()
  const marked = ticks.find(([, peer]) => peer === hovered)

  return (
    <TickTrack
      ticks={new Map(ticks.map(([at, , , count]) => [at, count]))}
      alpha={0.35}
      color={color}
      faded={hovered != null}
      spots={ticks.map(([at, peer]) => [at, peer])}
      hovered={hovered}
      hover={hover}
    >
      {marked && <TickMarker at={marked[0]} />}
      {marked && (
        <TickLabel at={marked[0]}>
          <Flag code={peers[marked[1]].code} className="mr-1 align-[-1px]" />
          {peers[marked[1]].name}
          <span className="text-muted-foreground">
            {' · '}
            {formatRank(marked[2])}
            {' · '}
            {ofFirst(valueShare(marked[0]))}
            {marked[3] > 1 && ` · +${marked[3] - 1} more`}
          </span>
        </TickLabel>
      )}
    </TickTrack>
  )
}
