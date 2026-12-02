import { BarRow } from '@/components/detail/bar-row'
import { heatColor, heatTextColor } from '@/lib/utils'

/**
 * Health and hunger as heat-tinted bar rows, inside a `dl`.
 */
export function VitalRows({ health, hunger }: { health: number | null, hunger: number | null }) {
  return (
    <>
      <VitalRow label="Health" value={health} />
      <VitalRow label="Hunger" value={hunger} />
    </>
  )
}

function VitalRow({ label, value }: { label: string, value: number | null }) {
  if (value == null) {
    return null
  }

  return (
    <BarRow
      label={label}
      segments={[{ key: label, value, color: heatColor(value) }]}
      total={100}
      value={<span style={{ color: heatTextColor(value) }}>{`${value}%`}</span>}
    />
  )
}
