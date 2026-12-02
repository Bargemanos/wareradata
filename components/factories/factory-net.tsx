import type { FactoryProfit } from '@/lib/factories/profit'

import { goldSigned, netClass } from './format'

/**
 * A factory's Net/day, or why it has none: "disabled" when switched off in the
 * game, "idle" when nothing produces.
 */
export function FactoryNet({ row }: { row: Pick<FactoryProfit, 'isIdle' | 'disabled' | 'netPerDay'> }) {
  if (row.isIdle) {
    return <span className="text-muted-foreground font-normal">{row.disabled ? 'disabled' : 'idle'}</span>
  }

  return <span className={netClass(row.netPerDay)}>{goldSigned(row.netPerDay)}</span>
}
