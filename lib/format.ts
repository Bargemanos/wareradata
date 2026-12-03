/**
 * Placeholder shown wherever a value is missing. DataTableRow detects this
 * sentinel and renders it muted, so cells can keep returning the bare string.
 */
export const EMPTY = '—'

export const MINUTE_MS = 60_000
export const HOUR_MS = 60 * MINUTE_MS
export const DAY_MS = 24 * HOUR_MS

/**
 * Reads the clock here so components calling it stay pure for the linter.
 */
export function isOlderThan(iso: string | null, ms: number): boolean {
  const then = parseIso(iso)

  return then != null && Date.now() - then > ms
}

/**
 * Epoch ms of an ISO timestamp, or null when it's missing or unparseable.
 */
export function parseIso(iso: string | null | undefined): number | null {
  const ms = iso ? Date.parse(iso) : Number.NaN

  return Number.isNaN(ms) ? null : ms
}

/**
 * Grouped number ("12,345"). Fixed to English so the server and browser
 * render the same text.
 */
export function formatNumber(n: number | null | undefined, maximumFractionDigits = 3): string {
  return n == null ? EMPTY : n.toLocaleString('en', { maximumFractionDigits })
}

/**
 * A count with its noun ("1 member", "1,234 members").
 */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${formatNumber(n)} ${n === 1 ? one : many}`
}

/**
 * Leaderboard position ("#1,234"), or the empty placeholder.
 */
export function formatRank(rank: number | null | undefined): string {
  return rank == null ? EMPTY : `#${formatNumber(rank)}`
}

/**
 * The calendar date of an ISO timestamp ("2025-03-14").
 */
export function formatDate(iso: string | null | undefined): string {
  return iso ? iso.slice(0, 10) : EMPTY
}

/**
 * Number with a fixed count of decimals ("12.3"), for scores like development.
 */
export function formatDecimal(n: number | null | undefined, digits = 1): string {
  return n == null ? EMPTY : n.toFixed(digits)
}

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

/**
 * Short plain-text number ("1.2K", "40M"), for labels where <CompactNumber>'s
 * aligned markup doesn't fit.
 */
export function formatCompact(n: number | null | undefined): string {
  return n == null ? EMPTY : compact.format(n)
}

const compactFixed = new Intl.NumberFormat('en', {
  notation: 'compact',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

/**
 * Compact with always one decimal ("19.0M"), so numbers side by side line up
 * and read alike.
 */
export function formatCompactFixed(n: number): string {
  return compactFixed.format(n)
}

const COMPACT_SUFFIX: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 }

/**
 * Reads a typed number the way the tables show them: "1,234", "-5", "43.2B",
 * "1.5k". Undefined for anything else.
 */
export function parseCompact(text: string): number | undefined {
  const match = /^(-?(?:\d+(?:\.\d*)?|\.\d+))([kmbt])?$/i.exec(text.replaceAll(',', '').replaceAll(' ', ''))
  if (!match) {
    return undefined
  }

  // Rounded, so "4.35B" is 4350000000 rather than float noise.
  return match[2] ? Math.round(Number(match[1]) * COMPACT_SUFFIX[match[2].toLowerCase()]) : Number(match[1])
}

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto', style: 'narrow' })

/**
 * Formats an ISO timestamp as a short relative time ("3h ago", "2d ago",
 * "1mo ago", "2y ago") via Intl.RelativeTimeFormat in narrow style.
 */
export function formatRelativeTime(iso: string | null): string {
  const then = parseIso(iso)
  if (then == null) {
    return EMPTY
  }

  const seconds = Math.max(0, Math.floor((Date.now() - then) / 1000))
  if (seconds < 60) {
    return rtf.format(0, 'second')
  }

  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) {
    return rtf.format(-minutes, 'minute')
  }

  const hours = Math.floor(minutes / 60)
  if (hours < 48) {
    return rtf.format(-hours, 'hour')
  }

  const days = Math.floor(hours / 24)
  if (days < 30) {
    return rtf.format(-days, 'day')
  }

  const months = Math.floor(days / 30)
  if (months < 12) {
    return rtf.format(-months, 'month')
  }

  return rtf.format(-Math.floor(days / 365), 'year')
}

/**
 * Formats a future ISO timestamp as a compact countdown ("3h12m", "12m") for a
 * live "time remaining" label. Clamps to "0m" once the moment has passed.
 * Returns the empty placeholder for a null or unparseable input.
 */
export function formatCountdown(iso: string | null): string {
  const then = parseIso(iso)

  return then == null ? EMPTY : formatDuration(then - Date.now())
}

/**
 * Time between two ISO timestamps, up to now when `to` is null.
 */
export function elapsedMs(from: string, to: string | null): number {
  return (to ? Date.parse(to) : Date.now()) - Date.parse(from)
}

/**
 * A span of time as "3h12m" or "12m"; negative spans read "0m".
 */
export function formatDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.round(ms / MINUTE_MS))
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours > 0) {
    return `${hours}h${String(minutes).padStart(2, '0')}m`
  }

  return `${minutes}m`
}

/**
 * A span of time as "3d 23h 19m"; leading units that are zero are left out.
 */
export function formatDaysDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.round(ms / MINUTE_MS))
  const days = Math.floor(totalMinutes / (24 * 60))
  const hours = Math.floor(totalMinutes / 60) % 24
  const minutes = totalMinutes % 60

  return [days && `${days}d`, (days || hours) && `${hours}h`, `${minutes}m`].filter(Boolean).join(' ')
}

/**
 * A 0-1 fraction as "38%".
 */
export function formatPercent(fraction: number): string {
  return `${Math.round(fraction * 100)}%`
}

/**
 * `part` as a whole-number percentage of `whole`; 0 when there is no whole.
 */
export function percentOf(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0
}

/**
 * "top 9%", with a decimal under 1% so the very best don't all read "top 0%",
 * floored at 0.1% so they don't read "top 0.0%" either.
 */
export function topPercent(rank: number, total: number): string {
  const pct = (rank / total) * 100

  return pct < 1 ? `top ${Math.max(pct, 0.1).toFixed(1)}%` : `top ${Math.round(pct)}%`
}

/**
 * A share of the #1's value: "84% of #1", "0.4% of #1".
 */
export function ofFirst(share: number): string {
  const pct = share * 100

  return `${pct < 1 ? pct.toFixed(1) : Math.round(pct)}% of #1`
}
