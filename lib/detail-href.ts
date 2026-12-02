const PATHS = {
  country: '/countries',
  alliance: '/alliances',
  mu: '/mus',
  party: '/parties',
  user: '/users',
  battle: '/battles',
} as const

export type DetailKind = keyof typeof PATHS

/**
 * Lowercase ASCII words joined by hyphens; empty for names without Latin
 * letters or digits.
 */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

/**
 * A detail page's URL: `/mus/iron-wolves-<id>`. The id stays last so
 * {@link idFromParam} finds it whatever the name became since.
 */
export function detailHref(kind: DetailKind, id: string, name: string | null | undefined): string {
  const slug = name ? slugify(name) : ''

  return `${PATHS[kind]}/${slug ? `${slug}-${id}` : id}`
}

/**
 * The game id from a detail route's `[id]` segment. Game ids never contain a
 * hyphen, so the slug before the last one is ignored.
 */
export function idFromParam(param: string): string {
  return param.slice(param.lastIndexOf('-') + 1)
}

export function battleName(b: { attacker: { name: string | null }, defender: { name: string | null } }): string {
  return `${b.attacker.name ?? '?'} vs ${b.defender.name ?? '?'}`
}
