import type { MuType } from '@/lib/rows'

import { MU_TYPE_META } from '@/components/badges/mu-type-meta'
import { Badge } from '@/components/ui/badge'

/**
 * An MU's chosen type, tinted per type.
 */
export function MuTypeBadge({ type }: { type: MuType }) {
  const { label, className, icon } = MU_TYPE_META[type]

  return (
    <Badge className={className}>
      <svg viewBox="0 0 24 24" aria-hidden className="size-3.5 shrink-0">
        <path d={icon} fill="currentColor" />
      </svg>
      {label}
    </Badge>
  )
}
