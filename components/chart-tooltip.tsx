import type { ReactNode } from 'react'

import { TOOLTIP_SURFACE } from '@/components/ui/tooltip'

/**
 * A chart's hover content, on the same surface as every other tooltip.
 */
export function ChartTooltip({ children }: { children: ReactNode }) {
  return <div className={TOOLTIP_SURFACE}>{children}</div>
}
