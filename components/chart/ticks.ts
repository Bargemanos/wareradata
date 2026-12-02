/**
 * Round-number axis ticks from 0 to just past `max`, for an axis whose end has
 * to be known up front (a shape drawn to it) or whose own ticks land on odd
 * values.
 */
export function roundTicks(max: number, count = 5): number[] {
  const raw = max / count
  const magnitude = 10 ** Math.floor(Math.log10(raw || 1))
  const step = [1, 2, 2.5, 5, 10].map(factor => factor * magnitude).find(size => size >= raw) ?? raw
  const steps = Math.max(1, Math.ceil(max / step))

  return Array.from({ length: steps + 1 }, (_, index) => index * step)
}
