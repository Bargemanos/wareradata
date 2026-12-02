import type { ComponentProps } from 'react'

import { Input as InputPrimitive } from '@base-ui/react/input'

import { FIELD_CLASS } from '@/components/ui/field'
import { cn } from '@/lib/utils'

function Input({ className, type, ...props }: ComponentProps<'input'>) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        FIELD_CLASS,
        'file:text-foreground placeholder:text-muted-foreground disabled:bg-input/50 dark:disabled:bg-input/80 w-full min-w-0 px-2.5 py-1 text-base file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none md:text-sm',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
