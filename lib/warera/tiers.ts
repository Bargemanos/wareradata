/**
 * Ranking tiers from weakest to strongest. Kept apart from the API client so
 * client components can list them.
 */
export const RANKING_TIERS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'master'] as const
export type RankingTier = (typeof RANKING_TIERS)[number]

/**
 * Progression index of a ranking tier (bronze = 0 … master = 5), so tier
 * columns sort by strength instead of alphabetically.
 */
export function tierIndex(tier: RankingTier | null): number | null {
  return tier ? RANKING_TIERS.indexOf(tier) : null
}
