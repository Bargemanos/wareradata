import type { LucideIcon } from 'lucide-react'
import type { AdviseRow } from './rows'
import type { TodoItem } from '@/lib/advisor/types'
import { ArrowLeftRight, Briefcase, Coins, Dumbbell, Factory, UserCog, UserPlus, Users, Wrench } from 'lucide-react'
import { COLOR } from '@/components/colors'

/**
 * Label, colour and icon per kind of action, shared by the table and the cards.
 */
export const KIND: Record<TodoItem['kind'], { label: string, color: string, icon: LucideIcon }> = {
  money: { label: 'Money', color: COLOR.red, icon: Coins },
  item: { label: 'Production', color: COLOR.gold, icon: Factory },
  manager: { label: 'Manager', color: COLOR.purple, icon: UserCog },
  train: { label: 'Training', color: 'var(--fire)', icon: Dumbbell },
  move: { label: 'Moves', color: COLOR.orange, icon: ArrowLeftRight },
  tool: { label: 'Tools', color: COLOR.teal, icon: Wrench },
  employee: { label: 'Staff', color: COLOR.blue, icon: Users },
  hire: { label: 'Hiring', color: COLOR.green, icon: UserPlus },
  work: { label: 'Work', color: COLOR.grey, icon: Briefcase },
}

export const GAIN = COLOR.green

/**
 * Shared by the header and every row, so the columns line up.
 */
export const COLUMNS = 'md:grid-cols-[28px_minmax(0,1fr)_70px_140px]'

export function gain(value: number): string {
  return `+${value.toFixed(2)}`
}

export function sum(rows: AdviseRow[], key: 'gainPerDay' | 'energy'): number {
  return rows.reduce((s, r) => s + r[key], 0)
}
