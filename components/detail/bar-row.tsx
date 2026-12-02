import type { ReactNode } from 'react'
import type { BarSegment } from '@/components/stacked-bar'

import { StackedBar } from '@/components/stacked-bar'

interface Props {
  label: ReactNode
  segments: BarSegment[]

  /**
   * Denominator for the bar; defaults to the segments' sum.
   */
  total?: number
  value: ReactNode
}

/**
 * A sidebar reading: label, plain bar, value, on the grid every such row shares.
 */
export function BarRow({ label, segments, total, value }: Props) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <dt className="text-muted-foreground w-16 shrink-0 whitespace-nowrap">{label}</dt>
      <StackedBar className="bg-muted h-1.5 flex-1" total={total} segments={segments} />
      <dd className="w-14 text-right tabular-nums">{value}</dd>
    </div>
  )
}
