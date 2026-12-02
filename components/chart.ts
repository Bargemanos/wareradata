/**
 * Axis props every Recharts chart shares: small muted numbers, no axis or tick
 * lines.
 */
export const CHART_AXIS = {
  tick: { fontSize: 11, fill: 'var(--muted-foreground)', fontVariantNumeric: 'tabular-nums' },
  tickLine: false,
  axisLine: false,
} as const

/**
 * Dotted grid and reference lines.
 */
export const CHART_GRID = { stroke: 'var(--border)', strokeDasharray: '2 3' } as const
