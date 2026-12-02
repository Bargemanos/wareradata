import type { ComponentProps } from 'react'

import type { Category } from './column-categories'

import { Check } from 'lucide-react'

import { cn } from '@/lib/utils'

import { CategoryIcon } from './category-icon'
import { CATEGORY_META } from './column-categories'

interface MenuItemProps extends ComponentProps<'button'> {
  /**
   * Shows a check slot, ticked when true; leave out for a plain action.
   */
  checked?: boolean

  /**
   * Indents the item under a category label.
   */
  inset?: boolean
}

/**
 * A row in the table's popover menus (Columns, Filter).
 */
export function MenuItem({ checked, inset, className, children, ...props }: MenuItemProps) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      className={cn(
        'hover:bg-accent flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm',
        inset && 'pl-7',
        className,
      )}
      {...props}
    >
      {checked !== undefined && (
        <span className="flex size-4 shrink-0 items-center justify-center">
          {checked && <Check className="size-3.5" />}
        </span>
      )}
      {children}
    </button>
  )
}

export function MenuEmpty() {
  return <p className="text-muted-foreground px-2 py-1.5 text-sm">No columns match.</p>
}

export function MenuSeparator() {
  return <div className="bg-border -mx-1 my-1 h-px" />
}

/**
 * A category heading over its columns.
 */
export function MenuCategoryLabel({ category }: { category: Category }) {
  return (
    <p className="text-muted-foreground flex items-center gap-1.5 px-2 pt-1.5 pb-1 text-xs">
      <CategoryIcon category={category} />
      {CATEGORY_META[category].label}
    </p>
  )
}
