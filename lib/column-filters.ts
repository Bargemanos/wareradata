/**
 * A table's column filters as one string, shared by the `f` URL param and the
 * API's `columnFilters` param: `type:stateArmy|paramilitary,memberCount:20..`.
 * A value with `..` is a number range (either end may be open), any other a
 * set of accepted values.
 */

export type NumberRange = [number | undefined, number | undefined]

export interface ColumnFilter {
  id: string
  value: string[] | NumberRange
}

const RANGE = '..'

function parseBound(text: string): number | undefined {
  const n = Number(text)

  return text !== '' && Number.isFinite(n) ? n : undefined
}

export function parseColumnFilters(text: string): ColumnFilter[] {
  const filters: ColumnFilter[] = []
  for (const part of text.split(',')) {
    const colon = part.indexOf(':')
    const id = part.slice(0, colon)
    const raw = part.slice(colon + 1)
    if (colon < 1 || !raw) {
      continue
    }

    if (raw.includes(RANGE)) {
      const [min, max] = raw.split(RANGE).map(parseBound)
      if (min != null || max != null) {
        filters.push({ id, value: [min, max] })
      }
    } else {
      filters.push({ id, value: raw.split('|').filter(Boolean) })
    }
  }

  return filters
}

export function isNumberRange(value: ColumnFilter['value']): value is NumberRange {
  return value.length === 2 && value.every(v => v === undefined || typeof v === 'number')
}

export function serializeColumnFilters(filters: readonly { id: string, value: unknown }[]): string {
  return filters
    .map(({ id, value }) => {
      const v = value as ColumnFilter['value']

      return `${id}:${isNumberRange(v) ? `${v[0] ?? ''}${RANGE}${v[1] ?? ''}` : v.join('|')}`
    })
    .join(',')
}

/**
 * Whether a row's field passes a filter; a missing or null field fails. Values
 * match ignoring case, like the search.
 */
function filterTest(value: ColumnFilter['value']): (field: unknown) => boolean {
  if (isNumberRange(value)) {
    const [min, max] = value

    return field => typeof field === 'number' && (min == null || field >= min) && (max == null || field <= max)
  }

  const accepted = new Set(value.map(v => v.toLowerCase()))

  return field => field != null && accepted.has(String(field).toLowerCase())
}

/**
 * Keeps the rows passing every filter.
 */
export function applyColumnFilters<T extends object>(rows: T[], filters: ColumnFilter[]): T[] {
  if (!filters.length) {
    return rows
  }

  const tests = filters.map(({ id, value }) => ({ id, test: filterTest(value) }))

  return rows.filter(row => tests.every(({ id, test }) =>
    test(Object.hasOwn(row, id) ? (row as Record<string, unknown>)[id] : undefined)))
}
