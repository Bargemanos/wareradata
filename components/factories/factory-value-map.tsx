'use client'

import type { FactoryLedgerRow, LedgerEmployee } from '@/lib/factories/ledger'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Scatter as RechartsScatter,
  Tooltip as RechartsTooltip,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts'

import { TooltipHeading } from '@/components/cells/tooltip-ledger'
import { CHART_AXIS, CHART_GRID } from '@/components/chart'
import { ChartTooltip } from '@/components/chart-tooltip'

import { COLOR } from '@/components/colors'
import { ItemIcon } from '@/components/item-icon'
import { Panel } from '@/components/panel'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { potentialLeft } from '@/lib/factories/employee-stats'
import { cn } from '@/lib/utils'

import { EmployeeBreakdown } from './employee-breakdown'
import { ENGINE_FILL, goldSigned, itemColors, netClass } from './format'

interface Point {
  employee: LedgerEmployee
  factory: FactoryLedgerRow
  wage: number

  /**
   * Output value net of inputs, before wage.
   */
  value: number
  color: string
}

const AXIS_TEXT = 'fill-muted-foreground text-[11px] tabular-nums'

/**
 * The element's rendered width. The bars draw at real pixel size so text keeps
 * its size however wide the card gets.
 */
function useWidth<T extends Element>(initial: number) {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(initial)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }

    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)

    return () => observer.disconnect()
  }, [])

  return [ref, width] as const
}

/**
 * Round-number axis ticks from 0 to just past `max`.
 */
function ticks(max: number, count = 5): number[] {
  const raw = max / count
  const magnitude = 10 ** Math.floor(Math.log10(raw || 1))
  const step = [1, 2, 2.5, 5, 10].map(factor => factor * magnitude).find(size => size >= raw) ?? raw
  const steps = Math.max(1, Math.ceil(max / step))

  return Array.from({ length: steps + 1 }, (_, index) => index * step)
}

/**
 * One employee's dot. Larger dots have more room to train, the cheapest upside
 * to act on; the extremes carry their name so they read without hovering.
 */
function EmployeeDot({ cx = 0, cy = 0, payload, labelled }: {
  cx?: number
  cy?: number
  payload?: Point
  labelled: Set<Point>
}) {
  if (!payload) {
    return null
  }

  return (
    <g>
      <circle
        cx={cx}
        cy={cy}
        r={4 + potentialLeft(payload.employee) * 0.4}
        fill={payload.color}
        fillOpacity={0.85}
        className="stroke-card hover:stroke-foreground cursor-help stroke-[1.5]"
      />
      {labelled.has(payload) && (
        <text x={cx + 9} y={cy + 3} className="fill-foreground pointer-events-none text-[11px]">
          {payload.employee.name}
        </text>
      )}
    </g>
  )
}

/**
 * Employees by wage (x) and output value (y); the shaded wedge is where they
 * cost more than they make.
 */
function Scatter({ points }: { points: Point[] }) {
  const xTicks = ticks(Math.max(1, ...points.map(point => point.wage)))
  const yTicks = ticks(Math.max(1, ...points.map(point => point.value)))
  const xMax = xTicks.at(-1)!
  const edge = Math.min(xMax, yTicks.at(-1)!)
  const lossWedge = [{ wage: 0, value: 0 }, { wage: edge, value: edge }, { wage: xMax, value: edge }]
  const byNet = points.toSorted((left, right) => right.employee.netPerDay - left.employee.netPerDay)
  const labelled = new Set(points.length > 1 ? [byNet[0], byNet.at(-1)!] : [])

  return (
    <ResponsiveContainer width="100%" aspect={5 / 3} minHeight={240} maxHeight={360}>
      <ComposedChart margin={{ top: 8, right: 16, bottom: 12, left: 0 }}>
        <CartesianGrid {...CHART_GRID} />
        <XAxis
          {...CHART_AXIS}
          dataKey="wage"
          type="number"
          domain={[0, xMax]}
          ticks={xTicks}
          label={{ value: 'wage, gold/day', position: 'insideBottom', offset: -6, style: CHART_AXIS.tick }}
        />
        <YAxis
          {...CHART_AXIS}
          dataKey="value"
          type="number"
          domain={[0, yTicks.at(-1)!]}
          ticks={yTicks}
          width={44}
          label={{
            value: 'output value, gold/day',
            angle: -90,
            position: 'insideLeft',
            offset: 10,
            style: { ...CHART_AXIS.tick, textAnchor: 'middle' },
          }}
        />
        <RechartsTooltip
          cursor={false}
          shared={false}
          isAnimationActive={false}
          allowEscapeViewBox={{ x: false, y: true }}
          wrapperStyle={{ zIndex: 50 }}
          content={({ active, payload }) => {
            const point = payload?.[0]?.payload as Point | undefined

            return active && point?.employee && (
              <ChartTooltip>
                <EmployeeBreakdown
                  employee={point.employee}
                  factory={<><ItemIcon code={point.factory.itemCode} small /> {point.factory.name}</>}
                />
              </ChartTooltip>
            )
          }}
        />
        <Area
          data={lossWedge}
          dataKey="value"
          type="linear"
          stroke="none"
          fill={COLOR.red}
          fillOpacity={0.1}
          activeDot={false}
          tooltipType="none"
          isAnimationActive={false}
        />
        <ReferenceLine
          segment={[{ x: 0, y: 0 }, { x: edge, y: edge }]}
          stroke={COLOR.red}
          strokeDasharray="4 3"
          label={{ value: 'break-even', position: 'insideBottomRight', fill: COLOR.red, fontSize: 10 }}
        />
        <RechartsScatter
          data={points}
          isAnimationActive={false}
          shape={(props: object) => <EmployeeDot {...props} labelled={labelled} />}
        />
      </ComposedChart>
    </ResponsiveContainer>
  )
}

/**
 * Green deepening with net/day relative to the best earner, red when an
 * employee loses money.
 */
function netFill(net: number, best: number): string {
  if (net < 0) {
    return COLOR.red
  }

  const t = best > 0 ? Math.min(1, net / best) : 0

  return `color-mix(in oklch, var(--green) ${Math.round(40 + t * 60)}%, var(--muted))`
}

interface Segment {
  key: string
  label: string
  points: number
  net: number
  color: string
}

/**
 * A factory's bar segments, engine first then each employee, shared by the bar
 * and its tooltip so the colour keys match.
 */
function segments(row: FactoryLedgerRow, best: number): Segment[] {
  return [
    {
      key: 'engine',
      label: `Engine Lvl ${row.engineLevel}`,
      points: row.enginePointsPerDay,
      net: row.engineNetPerDay,
      color: ENGINE_FILL,
    },
    ...row.employees.map(employee => ({
      key: employee.id,
      label: employee.name,
      points: employee.pointsPerDay,
      net: employee.netPerDay,
      color: netFill(employee.netPerDay, best),
    })),
  ]
}

const LEDGER_COLS = 'grid grid-cols-[1fr_auto_auto] items-center gap-x-5'

function Swatch({ color }: { color?: string }) {
  return <i className="size-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />
}

/**
 * One factory's bar spelled out: engine, each employee and the manager, summing
 * to Net.
 */
function FactoryBreakdown({ row, parts }: { row: FactoryLedgerRow, parts: Segment[] }) {
  return (
    <div className="min-w-60 tabular-nums">
      <TooltipHeading label={<><ItemIcon code={row.itemCode} small />{` ${row.name}`}</>}>
        {`${Math.round(row.pointsPerDay)} pts/day`}
      </TooltipHeading>
      <div className={cn(LEDGER_COLS, 'mb-0.5 text-[10px] tracking-wide text-neutral-500 uppercase')}>
        <span>Source</span>
        <span className="text-right">pts</span>
        <span className="text-right">gold/day</span>
      </div>
      <div className="space-y-0.5">
        {parts.map(part => (
          <div key={part.key} className={LEDGER_COLS}>
            <span className="flex items-center gap-1.5 text-neutral-400">
              <Swatch color={part.color} />
              {part.label}
            </span>
            <span className="text-right">{Math.round(part.points)}</span>
            <span className={cn('text-right', netClass(part.net))}>{goldSigned(part.net)}</span>
          </div>
        ))}
        {row.managerPerDay >= 0.05 && (
          <div className={LEDGER_COLS}>
            <span className="flex items-center gap-1.5 text-neutral-400">
              <Swatch />
              Manager
            </span>
            <span />
            <span className="text-red text-right">{goldSigned(-row.managerPerDay)}</span>
          </div>
        )}
        <div className={cn(LEDGER_COLS, 'mt-1 border-t border-white/20 pt-1 font-medium')}>
          <span>Net</span>
          <span />
          <span className={cn('text-right', netClass(row.netPerDay))}>{goldSigned(row.netPerDay)}</span>
        </div>
      </div>
    </div>
  )
}

/**
 * Production points per factory, stacked engine-first then each employee, with
 * Net/day at the end of the bar.
 */
function OutputBars({ rows }: { rows: FactoryLedgerRow[] }) {
  const best = Math.max(0, ...rows.flatMap(row => row.employees.map(employee => employee.netPerDay)))
  const [ref, width] = useWidth<HTMLDivElement>(380)
  const rowH = 22
  const left = 40
  const right = 70
  const max = Math.max(1, ...rows.map(row => row.pointsPerDay))
  const scale = (points: number) => (points / max) * (width - left - right)
  const height = rows.length * rowH

  return (
    <div ref={ref}>
      <svg
        width={width}
        height={height}
        className="block"
        role="img"
        aria-label="Production points per day by factory"
      >
        {rows.map((row, index) => {
          const top = index * rowH + 3
          const parts = segments(row, best)
          let acc = 0

          return (
            <g key={row.id}>
              <text x={left - 6} y={top + 12} textAnchor="end" className={AXIS_TEXT}>{row.name}</text>
              {parts.map((part) => {
                const x0 = left + scale(acc)
                acc += part.points

                return (
                  <rect
                    key={part.key}
                    x={x0}
                    y={top}
                    width={Math.max(0, scale(part.points) - 1.5)}
                    height={rowH - 7}
                    rx={2}
                    fill={part.color}
                  />
                )
              })}
              <text
                x={left + scale(acc) + 6}
                y={top + 12}
                className={cn(
                  'text-[11px] tabular-nums',
                  row.netPerDay >= 0 ? 'fill-green' : 'fill-red',
                )}
              >
                {goldSigned(row.netPerDay)}
              </text>
              {/* One hover target per row, so the tooltip explains the whole bar. */}
              <Tooltip>
                <TooltipTrigger
                  render={(
                    <rect
                      x={0}
                      y={index * rowH}
                      width={width}
                      height={rowH}
                      className="hover:fill-foreground/5 cursor-help fill-transparent"
                    />
                  )}
                />
                <TooltipContent side="top" className="max-w-none">
                  <FactoryBreakdown row={row} parts={parts} />
                </TooltipContent>
              </Tooltip>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/**
 * The value map as two cards: who pays for themselves (scatter) next to where
 * each factory's output comes from (stacked bars).
 */
export function FactoryValueMap({ rows }: { rows: FactoryLedgerRow[] }) {
  const colors = itemColors(rows.map(row => row.itemCode))
  const points: Point[] = rows.flatMap(factory => factory.employees.map(employee => ({
    employee,
    factory,
    wage: employee.wagePerDay,
    value: employee.revenuePerDay - employee.inputCostPerDay,
    color: colors.get(factory.itemCode)!,
  })))

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel as="section" padding="sm" className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-medium">Who pays for themselves</h2>
          <span className="text-muted-foreground flex flex-wrap gap-x-3 text-xs">
            {[...colors].map(([itemCode, color]) => (
              <span key={itemCode} className="inline-flex items-center gap-1">
                <i className="size-2 rounded-full" style={{ background: color }} />
                <ItemIcon code={itemCode} small />
              </span>
            ))}
            <span>dot size = room to train</span>
          </span>
        </div>
        {points.length ? <Scatter points={points} /> : <p className="text-muted-foreground text-sm">No employees.</p>}
      </Panel>
      <Panel as="section" padding="sm" className="min-w-0 space-y-2">
        <h2 className="text-sm font-medium">Points per day by factory</h2>
        <OutputBars rows={rows} />
        <p className="text-muted-foreground text-xs">
          Slate is the automated engine. Each employee is greener the more they net per day, red when they lose money.
        </p>
      </Panel>
    </div>
  )
}
