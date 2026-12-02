import type { ReactNode } from 'react'

import { StackedBar } from '@/components/stacked-bar'
import { EMPTY } from '@/lib/format'
import { heatColor, heatTextColor } from '@/lib/utils'

interface Props {
  /**
   * 0–100; null renders an empty track with a muted dash.
   */
  pct: number | null

  /**
   * Optional leading icon (e.g. a Heart for health).
   */
  icon?: ReactNode
}

/**
 * The vitals fill bar shared by the hover cards: an optional leading icon, a
 * heat-colored fill proportional to `pct`, and the percentage at right.
 */
export function FillBar({ pct, icon }: Props) {
  if (pct == null) {
    return (
      <div className="flex items-center gap-2">
        {icon}
        <div className="h-1.5 flex-1 rounded-full bg-white/10" />
        <span className="w-9 text-right text-[11px] text-neutral-50/40">{EMPTY}</span>
      </div>
    )
  }

  const color = heatColor(pct)
  const textColor = heatTextColor(pct)

  return (
    <div className="flex items-center gap-2">
      {icon}
      <StackedBar className="h-1.5 flex-1 bg-white/10" total={100} segments={[{ key: 'fill', value: pct, color }]} />
      <span className="w-9 text-right text-[11px] tabular-nums" style={{ color: textColor }}>
        {pct}
        %
      </span>
    </div>
  )
}
