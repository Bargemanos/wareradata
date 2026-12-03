/**
 * Member columns the owner can switch on with `MU_COMPARE_COLUMNS`, a
 * comma-separated list. Viewers have no say in it.
 */
export const OPTIONAL_COLUMNS = ['build', 'skillReset'] as const

export type OptionalColumn = typeof OPTIONAL_COLUMNS[number]

export function optionalColumns(setting = process.env.MU_COMPARE_COLUMNS): OptionalColumn[] {
  const wanted = (setting ?? '').split(',').map(name => name.trim())

  return OPTIONAL_COLUMNS.filter(column => wanted.includes(column))
}
