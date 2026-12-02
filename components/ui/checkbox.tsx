'use client'

import { Checkbox as CheckboxPrimitive } from '@base-ui/react/checkbox'
import { CheckIcon, MinusIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

function Checkbox({ className, indeterminate, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      indeterminate={indeterminate}
      className={cn(
        'border-input dark:data-unchecked:bg-input/50 flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border shadow-xs',
        'data-checked:bg-primary data-checked:border-primary data-checked:text-primary-foreground',
        'data-indeterminate:bg-primary data-indeterminate:border-primary data-indeterminate:text-primary-foreground',
        'focus-visible:border-ring focus-visible:ring-ring/50 transition-colors outline-none focus-visible:ring-3',
        'data-disabled:cursor-not-allowed data-disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator data-slot="checkbox-indicator" className="flex items-center justify-center">
        {indeterminate ? <MinusIcon className="size-3" /> : <CheckIcon className="size-3" />}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
