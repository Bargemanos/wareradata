import { EmptyDash } from '@/components/empty-dash'
import { formatCompactFixed } from '@/lib/format'

interface Props {
  value: number | null | undefined
}

/**
 * Renders a compact number with the magnitude unit (K/M/B) muted and slotted
 * into a fixed-width right slot so units stack vertically across rows.
 */
export function CompactNumber({ value }: Props) {
  if (value === null || value === undefined) {
    return <EmptyDash />
  }

  const text = formatCompactFixed(value)
  const match = text.match(/^([\d.,]+)([A-Z]+)$/i)
  if (!match) {
    return <>{text}</>
  }

  return (
    <span className="inline-flex items-baseline">
      <span>{match[1]}</span>
      <span className="text-muted-foreground w-4 pl-0.5 text-left">{match[2]}</span>
    </span>
  )
}
