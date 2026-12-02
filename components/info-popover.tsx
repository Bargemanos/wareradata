'use client'

import type { ReactNode } from 'react'
import { Info } from 'lucide-react'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

interface Props {
  /**
   * The icon's accessible name.
   */
  label: string
  children: ReactNode

  /**
   * Trigger utilities, such as a bigger hit area beside an input.
   */
  className?: string

  /**
   * Popup utilities (width, layout, text size).
   */
  contentClassName?: string
}

/**
 * An info icon with details behind it. A popover rather than a tooltip, so a
 * tap opens it too.
 */
export function InfoPopover({ label, children, className, contentClassName }: Props) {
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={0}
        aria-label={label}
        className={cn(
          'text-muted-foreground hover:text-foreground focus-visible:text-foreground',
          'inline-flex shrink-0 items-center justify-center rounded-full outline-none',
          className,
        )}
      >
        <Info aria-hidden className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent side="bottom" align="start" className={cn('w-80 text-xs', contentClassName)}>
        {children}
      </PopoverContent>
    </Popover>
  )
}
