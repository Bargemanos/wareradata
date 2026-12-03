import { createLoader, parseAsArrayOf, parseAsString } from 'nuqs/server'

/**
 * The compared MUs' ids, in the URL as `?mu=a,b`. One definition for the page
 * that reads them and the picker that writes them.
 */
export const compareParsers = { mu: parseAsArrayOf(parseAsString).withDefault([]) }

export const loadCompareParams = createLoader(compareParsers)
