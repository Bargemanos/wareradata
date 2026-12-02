import { TableAvatar } from '@/components/cells/table-avatar'
import { InternalLink } from '@/components/links'
import { detailHref } from '@/lib/detail-href'

interface Props {
  /**
   * User id; when set the name links to the user's page.
   */
  userId: string | null | undefined
  name: string | null | undefined
  avatarUrl: string | null | undefined
  colorScheme: string | null | undefined

  /**
   * Shown as a small flag on the avatar.
   */
  countryCode?: string | null
}

/**
 * A player's avatar and name, linked when there's an id. A null name returns
 * null so the row shows its empty dash.
 */
export function UserNameCell({ userId, name, avatarUrl, colorScheme, countryCode }: Props) {
  if (!name) {
    return null
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      <TableAvatar src={avatarUrl} name={name} colorScheme={colorScheme} countryCode={countryCode} />
      {userId ? (
        <InternalLink href={detailHref('user', userId, name)} bold className="truncate">
          {name}
        </InternalLink>
      ) : (
        <span className="truncate font-medium">{name}</span>
      )}
    </div>
  )
}
