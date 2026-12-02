'use client'

import type { ColumnDef } from '@/components/data-table/features'

import type { MURow } from '@/lib/rows'

import { MuTypeBadge } from '@/components/badges/mu-type-badge'
import { MU_TYPE_META, MU_TYPES } from '@/components/badges/mu-type-meta'
import { GroupCell } from '@/components/cells/group-cell'
import { IdentityCell } from '@/components/cells/identity-cell'
import { MuTypeCell } from '@/components/cells/mu-type-cell'
import { buildColumns } from '@/components/data-table/column-categories'
import {
  avgLevelColumn,
  buffColumn,
  combatModeColumn,
  compactNumberColumn,
  countryColumn,
  gearColumn,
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

export type { MURow }

export const muColumns: ColumnDef<MURow>[] = buildColumns<MURow>(
  {
    accessorKey: 'name',
    header: 'MU',
    cell: ({ row }) => (
      <IdentityCell kind="mu" id={row.original.id}>
        <GroupCell
          kind="mu"
          name={row.original.name}
          id={row.original.id}
          avatarUrl={row.original.avatarUrl}
          countryCode={row.original.countryCode}
          bold
        />
      </IdentityCell>
    ),
    meta: { width: 220 },
  },
  {
    points: pointsColumns<MURow>('members'),
    general: [
      avgLevelColumn<MURow>(),
      // The flag on the avatar already shows the country.
      countryColumn<MURow>({ hiddenByDefault: true }),
      {
        accessorKey: 'regionName',
        header: 'Region',
        cell: ({ row }) => row.original.regionName ?? null,
        meta: { width: 140 },
      },
      localeNumberColumn<MURow>('memberCount', 'Members', { heat: 'median', width: 100 }),
    ],
    combat: [
      gearColumn<MURow>('avgGearScore', 'Avg Gear', {
        width: 120,
        tooltip: 'Average gear score across members. Higher means better-equipped fighters.',
      }),
      percentBarColumn<MURow>('avgHealth', 'Avg Health', { tooltip: 'Average health across members.' }),
      percentBarColumn<MURow>('avgHunger', 'Avg Hunger', { width: 140, tooltip: 'Average hunger across members.' }),
      buffColumn<MURow>(),
      combatModeColumn<MURow>(),
      tierColumn<MURow>('damageTier'),
      rankTooltipColumn<MURow>('damage', 'damageRank', 'Total', { width: 90, rankLabel: 'Total damage' }),
      compactNumberColumn<MURow>('weeklyDamage', 'Weekly', { heat: 'median', width: 110 }),
      localeNumberColumn<MURow>('terrain', 'Terrain', { heat: 'median', width: 105 }),
    ],
    muSpecific: [
      {
        accessorKey: 'type',
        header: 'Type',
        cell: ({ row }) => <MuTypeCell mu={row.original} />,
        filterFn: 'arrIncludesSome',
        meta: {
          width: 170,
          filterOptions: MU_TYPES.map(type => ({
            value: type,
            label: <MuTypeBadge type={type} />,
            text: MU_TYPE_META[type].label,
          })),
        },
      },
      localeNumberColumn<MURow>('reputation', 'Reputation', { heat: 'median', heatCenter: 0, width: 135 }),
      localeNumberColumn<MURow>('dormitoriesLevel', 'Dorms', { heat: 'median', width: 105 }),
      localeNumberColumn<MURow>('headquartersLevel', 'HQ', { heat: 'median', heatCenter: 2.5, width: 80 }),
    ],
    wealth: [
      ...wealthColumns<MURow>('memberWealth', 'members'),
      compactNumberColumn<MURow>('investedMoney', 'Invested', {
        heat: 'ramp',
        width: 120,
        tooltip: 'Total money members have invested in the MU.',
      }),
      compactNumberColumn<MURow>('bounty', 'Bounty', {
        heat: 'median',
        width: 110,
        tooltip: 'Coins this MU has put up as a battle bounty, paid to fighters per 1k damage dealt.',
      }),
      rankTooltipColumn<MURow>('wealth', 'wealthRank', 'MU Wealth', {
        width: 135,
        tooltip: 'Wealth held by the MU itself (its own account and inventory), not the combined member Total.',
      }),
    ],
    factories: factoriesColumns<MURow>('members'),
    employees: employeesColumns<MURow>('members'),
    premium: premiumColumns<MURow>(),
    cases: casesColumns<MURow>(),
  },
)
