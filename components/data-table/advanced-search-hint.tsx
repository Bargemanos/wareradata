'use client'

import { InfoPopover } from '@/components/info-popover'

interface SearchExample {
  q: string
  desc: string
}

interface Props {
  /**
   * Sentence shown above the example list. Should mention what plain text
   * matches against ("Type plain text to search across name, country…").
   */
  introText: string

  /**
   * Cheatsheet rows. Caller controls the full list — order, content, and
   * any page-specific field names.
   */
  examples: SearchExample[]

  /**
   * Trailing comma-separated list of available field names.
   */
  fieldsList: string
}

/**
 * Info icon next to a DataTable search input that opens a popover with
 * examples of the advanced (liqe-based) filter syntax.
 *
 * Each consumer passes the page-specific intro, example rows, and fields
 * list — this component just owns the icon, popover chrome, and layout.
 */
export function AdvancedSearchHint({ introText, examples, fieldsList }: Props) {
  return (
    <InfoPopover label="Advanced filter syntax" className="h-8 w-8 rounded-md" contentClassName="w-96 text-sm">
      <p className="mb-2 font-medium">Advanced filtering</p>
      <p className="text-muted-foreground mb-3">{introText}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 font-mono text-xs">
        {examples.map(ex => (
          <ExampleRow key={ex.q} q={ex.q} desc={ex.desc} />
        ))}
      </dl>
      <p className="text-muted-foreground mt-3 text-xs">
        Fields:
        {' '}
        {fieldsList}
      </p>
    </InfoPopover>
  )
}

function ExampleRow({ q, desc }: SearchExample) {
  return (
    <>
      <dt className="text-foreground">{q}</dt>
      <dd className="text-muted-foreground">{desc}</dd>
    </>
  )
}
