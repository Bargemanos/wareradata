'use client'

import type { ColumnDef } from '@/components/data-table/features'

import type { AllianceRow } from '@/lib/rows'

import Link from 'next/link'

import { AllianceAvatar } from '@/components/cells/alliance-avatar'
import { WareraLinkIcon } from '@/components/cells/warera-link-icon'
import { CountryHoverCard } from '@/components/country-hover-card'
import { buildColumns } from '@/components/data-table/column-categories'
import {
  buffColumn,
  combatModeColumn,
  compactNumberColumn,
  dateColumn,
  decimalColumn,
  gearColumn,
  leaderColumn,
  localeNumberColumn,
  percentBarColumn,
  rankTooltipColumn,
  tierColumn,
} from '@/components/data-table/column-factories'
import {
  casesColumns,
  employeesColumns,
  factoriesColumns,
  pointsColumns,
  premiumColumns,
  wealthColumns,
} from '@/components/data-table/column-groups'
import { Flag } from '@/components/flag'
import { InternalLink } from '@/components/links'
import { detailHref } from '@/lib/detail-href'
import { schemeRgb } from '@/lib/warera/color-schemes'

export type { AllianceRow }

/**
 * The logo and name, washed in the alliance's color scheme.
 *
 * The tint is an absolute full-bleed layer (the cell is `relative` via
 * meta.cellClassName), so it tracks the row height when another cell wraps.
 */
function identityCell(a: AllianceRow) {
  const rgb = schemeRgb(a.scheme)

  return (
    <>
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(90deg, rgba(${rgb}, 0.18), transparent 80%)`,
          borderLeft: `3px solid rgb(${rgb})`,
        }}
      />
      {/* min-h matches a two-line flag wrap in the Members column, so every
          row sits at the same height whether or not its flags wrap. */}
      <div className="relative flex min-h-11 items-center gap-2.5 overflow-hidden">
        <AllianceAvatar name={a.name} avatarUrl={a.avatarUrl} scheme={a.scheme} size={26} />
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <InternalLink
            href={detailHref('alliance', a.id, a.name)}
            className="font-brand truncate text-base tracking-wide"
          >
            {a.name}
          </InternalLink>
          <WareraLinkIcon kind="alliance" id={a.id} />
        </span>
      </div>
    </>
  )
}

/**
 * Every member's flag (ordered by development contribution, country name on
 * hover), sortable by member count.
 */
const membersColumn: ColumnDef<AllianceRow> = {
  accessorKey: 'memberCount',
  header: 'Members',
  cell: ({ row }) => (
    <span className="flex flex-wrap items-center gap-1">
      {row.original.members.map(m => (
        <CountryHoverCard key={m.countryId} countryId={m.countryId} triggerClassName="inline-flex">
          <Link href={detailHref('country', m.countryId, m.name)} aria-label={m.name} className="inline-flex">
            <Flag code={m.code} />
          </Link>
        </CountryHoverCard>
      ))}
    </span>
  ),
  sortDescFirst: true,
  meta: { width: 230 },
}

export const allianceColumns: ColumnDef<AllianceRow>[] = buildColumns<AllianceRow>(
  {
    accessorKey: 'name',
    header: 'Alliance',
    cell: ({ row }) => identityCell(row.original),
    meta: { width: 280, cellClassName: 'relative' },
  },
  {
    points: pointsColumns<AllianceRow>('citizens'),
    general: [
      membersColumn,
      localeNumberColumn<AllianceRow>('population', 'Population', { heat: 'ramp', width: 125 }),
      leaderColumn<AllianceRow>(),
      dateColumn<AllianceRow>('createdAt', 'Founded'),
      decimalColumn<AllianceRow>('development', 'Current Dev', {
        width: 150,
        tooltip: 'Combined development of the regions the members currently hold; drives the tier.',
      }),
      decimalColumn<AllianceRow>('coreDevelopment', 'Core Dev', {
        width: 115,
        tooltip: 'Combined development of the members’ core (original) regions.',
      }),
      decimalColumn<AllianceRow>('averageDevelopment', 'Avg Dev', {
        width: 110,
        tooltip: '(core + current development) / 2',
      }),
      tierColumn<AllianceRow>('developmentTier'),
    ],
    combat: [
      gearColumn<AllianceRow>('avgGearScore', 'Avg Gear', {
        width: 120,
        tooltip: 'Average gear score across citizens. Higher means better-equipped fighters.',
      }),
      percentBarColumn<AllianceRow>('avgHealth', 'Avg Health', { tooltip: 'Average health across citizens.' }),
      percentBarColumn<AllianceRow>('avgHunger', 'Avg Hunger', {
        width: 140,
        tooltip: 'Average hunger across citizens.',
      }),
      buffColumn<AllianceRow>(),
      combatModeColumn<AllianceRow>(),
      tierColumn<AllianceRow>('damageTier'),
      rankTooltipColumn<AllianceRow>('damage', 'damageRank', 'Total', { width: 140, rankLabel: 'Total damage' }),
      compactNumberColumn<AllianceRow>('weeklyDamage', 'Weekly', { heat: 'median', width: 110 }),
      compactNumberColumn<AllianceRow>('weeklyDamagePerCitizen', 'Weekly / Citizen', { heat: 'median', width: 170 }),
    ],
    wealth: wealthColumns<AllianceRow>('citizenWealth', 'citizens'),
    factories: factoriesColumns<AllianceRow>('citizens'),
    employees: employeesColumns<AllianceRow>('citizens'),
    premium: premiumColumns<AllianceRow>(),
    cases: casesColumns<AllianceRow>(),
  },
)
