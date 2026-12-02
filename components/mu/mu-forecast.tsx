'use client'

import type { Fighter, Forecast, MemberForecast, Phase, Scenario } from '@/lib/combat/forecast'

import { Link2, Target } from 'lucide-react'
import { parseAsBoolean, parseAsFloat, parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs'
import { Fragment, useEffect, useMemo, useState } from 'react'

import { Avatar } from '@/components/avatar'
import { BuffBadge } from '@/components/badges/buff-badge'
import { CompactNumber } from '@/components/cells/compact-number'
import { COLOR, seriesColor, tint } from '@/components/colors'
import { SidebarSection } from '@/components/detail/detail-sidebar'
import { StackedBar } from '@/components/stacked-bar'
import { TableFrame } from '@/components/data-table/table-frame'
import { Kpi } from '@/components/detail/kpi'
import { EmptyDash } from '@/components/empty-dash'
import { SectionHeading } from '@/components/detail/section-heading'
import { Panel } from '@/components/panel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { damageAfter, damagePerHit, FIGHT, FOODS, forecast, healthPerHit } from '@/lib/combat/forecast'
import { formatCompact } from '@/lib/format'
import { cn } from '@/lib/utils'

const HORIZONS = [1, 2, 4, 8, 12, 24]
const INACTIVE_MS = 3 * 24 * 3_600_000

const PHASE_COLOR: Record<Phase, string> = { buff: COLOR.green, none: COLOR.grey, debuff: COLOR.red }
const PHASE_LABEL: Record<Phase, string> = { buff: 'Buffed', none: 'No pill', debuff: 'Debuffed' }

const FOOD_LABEL = { bread: 'Bread (10%)', steak: 'Steak (15%)', fish: 'Fish (20%)' } as const
const PILL_LABEL = { real: 'As they are', max: 'Pill when ready', none: 'No pills' } as const
const START_LABEL = { now: 'As they are', full: 'All full' } as const
const AMMO_LABEL = { equipped: 'As equipped', none: 'No ammo', light: 'Light ammo', normal: 'Ammo', heavy: 'Heavy ammo' } as const

function useScenario() {
  const [q, setQ] = useQueryStates({
    bonus: parseAsInteger.withDefault(0),
    food: parseAsStringLiteral(['bread', 'steak', 'fish'] as const).withDefault('bread'),
    ammo: parseAsStringLiteral(['equipped', 'none', 'light', 'normal', 'heavy'] as const).withDefault('equipped'),
    pill: parseAsStringLiteral(['real', 'max', 'none'] as const).withDefault('real'),
    full: parseAsBoolean.withDefault(false),
    hold: parseAsBoolean.withDefault(false),
    target: parseAsString.withDefault(''),
    mock: parseAsInteger.withDefault(1),
    at: parseAsFloat.withDefault(4),
  }, { history: 'replace', scroll: false })

  const scenario: Scenario = { bonus: q.bonus, food: q.food, ammo: q.ammo, pill: q.pill, full: q.full, waitOutDebuff: q.hold }

  return { q, setQ, scenario }
}

/**
 * The forecast starts at the viewer's clock, which the server can't know, so
 * the first render waits for it.
 */
function useNow(): number | null {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    const update = () => setNow(Date.now())
    const initial = setTimeout(update, 0)
    const id = setInterval(update, 60_000)

    return () => {
      clearTimeout(initial)
      clearInterval(id)
    }
  }, [])

  return now
}

interface Rival {
  id: string
  name: string
  fighters: Fighter[]
}

interface Front {
  id: string
  region: string | null
  us: string | null
  them: string | null
  ourDamage: number
  theirDamage: number
}

function isActive(f: Fighter, now: number | null): boolean {
  return now == null || !f.lastSeenAt || now - Date.parse(f.lastSeenAt) < INACTIVE_MS
}

export function MuForecast({ fighters, rival, fronts }: { fighters: Fighter[], rival: Rival | null, fronts: Front[] }) {
  const { q, setQ, scenario } = useScenario()
  const now = useNow()
  const active = useMemo(
    () => fighters.filter(f => isActive(f, now)),
    [fighters, now],
  )
  const result = useMemo(() => now == null ? null : forecast(active, scenario, now), [active, scenario, now])

  if (!result) {
    return <Panel className="text-muted-foreground h-80 text-sm">Forecasting…</Panel>
  }

  const skipped = fighters.length - active.length
  const props = { f: result, skipped, scenario }
  const controls = <ScenarioControls q={q} setQ={setQ} />

  return (
    <div className="space-y-3">
      {q.mock !== 5 && controls}
      {q.mock === 1 && <CurveMock {...props} />}
      {q.mock === 2 && <TableMock {...props} />}
      {q.mock === 3 && <HourlyMock {...props} />}
      {q.mock === 4 && <TimelineMock {...props} />}
      {q.mock === 5 && <BonusMatrixMock active={active} now={now!} scenario={scenario} controls={controls} />}
      {q.mock === 6 && <StrategyMock active={active} now={now!} scenario={scenario} f={result} />}
      {q.mock === 7 && <TargetMock {...props} target={q.target} setTarget={t => setQ({ target: t })} />}
      {q.mock === 8 && <StackedMock {...props} />}
      {q.mock === 9 && <CardsMock {...props} />}
      {q.mock === 10 && <CurveMock {...props} />}
      {q.mock === 11 && <BurstMock {...props} />}
      {q.mock === 12 && <SliderMock {...props} at={q.at} setAt={at => setQ({ at })} />}
      {q.mock === 13 && <PillPlanMock {...props} />}
      {q.mock === 14 && <FrontMock {...props} fronts={fronts} />}
      {q.mock === 15 && rival && <RivalMock {...props} rival={rival} now={now!} />}
      <Assumptions skipped={skipped} />
    </div>
  )
}

type Q = ReturnType<typeof useScenario>['q']
type SetQ = ReturnType<typeof useScenario>['setQ']

function ScenarioControls({ q, setQ }: { q: Q, setQ: SetQ }) {
  const [copied, setCopied] = useState(false)

  return (
    <Panel padding="sm" className="flex flex-wrap items-end gap-x-4 gap-y-2">
      <label className="flex flex-col gap-1 text-xs">
        <span className="text-muted-foreground">Battle bonus</span>
        <span className="relative">
          <Input
            type="number"
            inputMode="numeric"
            value={q.bonus || ''}
            placeholder="0"
            max={135}
            onChange={e => setQ({ bonus: Math.min(135, Number(e.target.value)) || null })}
            className="w-24 pr-6 tabular-nums"
          />
          <span className="text-muted-foreground pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm">%</span>
        </span>
      </label>
      <Pick label="Food" value={q.food} options={FOOD_LABEL} onChange={food => setQ({ food })} />
      <Pick label="Ammo" value={q.ammo} options={AMMO_LABEL} onChange={ammo => setQ({ ammo })} />
      <Pick label="Pills" value={q.pill} options={PILL_LABEL} onChange={pill => setQ({ pill })} />
      <Pick label="Health & hunger" value={q.full ? 'full' : 'now'} options={START_LABEL} onChange={v => setQ({ full: v === 'full' || null })} />
      <Button
        variant="outline"
        size="sm"
        className="ml-auto"
        onClick={() => {
          void navigator.clipboard.writeText(window.location.href)
          setCopied(true)
        }}
      >
        <Link2 />
        {copied ? 'Copied' : 'Copy link'}
      </Button>
    </Panel>
  )
}

function Pick<T extends string>({ label, value, options, onChange }: {
  label: string
  value: T
  options: Record<T, string>
  onChange: (v: T) => void
}) {
  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <Select value={value} onValueChange={v => v && onChange(v as T)}>
        <SelectTrigger size="sm" className="bg-card text-foreground min-w-32">
          <SelectValue>{(v: T) => options[v]}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(options) as T[]).map(k => <SelectItem key={k} value={k}>{options[k]}</SelectItem>)}
        </SelectContent>
      </Select>
    </label>
  )
}

interface MockProps {
  f: Forecast
  skipped: number
  scenario: Scenario
}

function Assumptions({ skipped }: { skipped: number }) {
  return (
    <p className="text-muted-foreground text-xs">
      Assumes every member fights with all the health they get, eats a food per hunger point and asks the MU for help
      every 12h, starting from their last refresh plus regen.
      {skipped > 0 && ` ${skipped} member${skipped === 1 ? '' : 's'} not seen in 3 days left out.`}
    </p>
  )
}

function HorizonKpis({ f }: { f: Forecast }) {
  return (
    <div className="grid grid-cols-3 gap-4 sm:grid-cols-6">
      {HORIZONS.map(h => (
        <Kpi key={h} label={`Next ${h}h`} value={<CompactNumber value={damageAfter(f.total, f.stepMinutes, h)} />} />
      ))}
    </div>
  )
}

function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

/**
 * Cumulative damage over the next hours as one line, hour ticks below.
 */
function CumulativeChart({ series, f, height = 220, marker, stacked }: {
  series: { values: number[], color: string, label: string, dashed?: boolean }[]
  f: Forecast
  height?: number
  marker?: number

  /**
   * Series are running sums, bottom first; each fills down to the one below.
   */
  stacked?: boolean
}) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 720
  const H = height
  const pad = { l: 4, r: 4, t: 8, b: 20 }
  const n = f.total.length
  const max = Math.max(...series.flatMap(s => s.values), marker ?? 0) * 1.05 || 1
  const x = (i: number) => pad.l + ((i + 1) / n) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b)
  const stepsPerHour = 60 / f.stepMinutes
  const hours = n / stepsPerHour

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full overflow-visible"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const i = Math.round(((e.clientX - r.left) / r.width) * n) - 1
          setHover(Math.max(0, Math.min(n - 1, i)))
        }}
        onPointerLeave={() => setHover(null)}
      >
        {[0.25, 0.5, 0.75, 1].map(t => (
          <line key={t} x1={pad.l} x2={W - pad.r} y1={y(max * t / 1.05)} y2={y(max * t / 1.05)} stroke="var(--border)" />
        ))}
        {HORIZONS.filter(h => h <= hours).map(h => (
          <g key={h}>
            <line x1={x(h * stepsPerHour - 1)} x2={x(h * stepsPerHour - 1)} y1={pad.t} y2={H - pad.b} stroke="var(--border)" strokeDasharray="2 3" />
            <text x={x(h * stepsPerHour - 1)} y={H - 4} textAnchor={h === hours ? 'end' : 'middle'} className="fill-muted-foreground text-[11px]">{`${h}h`}</text>
          </g>
        ))}
        {marker != null && (
          <line x1={pad.l} x2={W - pad.r} y1={y(marker)} y2={y(marker)} stroke="var(--foreground)" strokeDasharray="4 4" />
        )}
        {stacked && series.map((s, k) => {
          const below = k > 0 ? series[k - 1].values : s.values.map(() => 0)
          const top = s.values.map((v, i) => `${x(i)},${y(v)}`)
          const bottom = below.map((v, i) => `${x(i)},${y(v)}`).reverse()

          return <polygon key={`a${s.label}`} points={[`${pad.l},${y(0)}`, ...top, ...bottom].join(' ')} fill={s.color} fillOpacity={0.85} stroke="var(--card)" strokeWidth={1} />
        })}
        {!stacked && series.map(s => (
          <polyline
            key={s.label}
            fill="none"
            stroke={s.color}
            strokeWidth={2}
            strokeDasharray={s.dashed ? '5 4' : undefined}
            strokeLinejoin="round"
            points={[`${pad.l},${y(0)}`, ...s.values.map((v, i) => `${x(i)},${y(v)}`)].join(' ')}
          />
        ))}
        {hover != null && (
          <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--muted-foreground)" />
        )}
      </svg>
      {hover != null && (
        <div
          className="bg-popover text-popover-foreground pointer-events-none absolute top-2 rounded-md border px-2 py-1 text-xs shadow-sm"
          style={{ left: `min(calc(${((hover + 1) / n) * 100}% + 8px), calc(100% - 9rem))` }}
        >
          <div className="text-muted-foreground">{`${clock(f.start + (hover + 1) * f.stepMinutes * 60_000)} · +${((hover + 1) / stepsPerHour).toFixed(1)}h`}</div>
          {(stacked ? [...series].reverse() : series).map((s, k, list) => (
            <div key={s.label} className="flex items-center gap-1.5 tabular-nums">
              <span className="size-2 rounded-full" style={{ background: s.color }} />
              {`${s.label} ${formatCompact(s.values[hover] - (stacked && k < list.length - 1 ? list[k + 1].values[hover] : 0))}`}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* 1. Headline numbers over a cumulative curve. */
function CurveMock({ f }: MockProps) {
  return (
    <Panel className="space-y-5">
      <SectionHeading title="Damage potential" aside={<span className="text-muted-foreground text-xs">{`from ${clock(f.start)}`}</span>} />
      <HorizonKpis f={f} />
      <CumulativeChart f={f} series={[{ values: f.total, color: COLOR.red, label: 'MU' }]} />
    </Panel>
  )
}

/* 2. The members table with a column per horizon. */
function TableMock({ f }: MockProps) {
  const rows = [...f.members].sort((a, b) => damageAfter(b.cumulative, f.stepMinutes, 24) - damageAfter(a.cumulative, f.stepMinutes, 24))
  const healthPct = (m: MemberForecast) => Math.min(1, m.fighter.health / m.fighter.healthMax)

  return (
    <TableFrame>
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-40">Member</TableHead>
            <TableHead className="w-24">Pill</TableHead>
            <TableHead className="w-16 text-right">Health</TableHead>
            <TableHead className="w-16 text-right">Hunger</TableHead>
            <TableHead className="w-[4.5rem] text-right">Now</TableHead>
            {HORIZONS.map(h => <TableHead key={h} className="w-[4.5rem] text-right">{`+${h}h`}</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow className="bg-muted/40 font-medium">
            <TableCell>{`All ${f.members.length} members`}</TableCell>
            <TableCell />
            <TableCell />
            <TableCell />
            <TableCell className="text-right tabular-nums"><CompactNumber value={f.total[0]} /></TableCell>
            {HORIZONS.map(h => <TableCell key={h} className="text-right tabular-nums"><CompactNumber value={damageAfter(f.total, f.stepMinutes, h)} /></TableCell>)}
          </TableRow>
          {rows.map(m => (
            <TableRow key={m.fighter.id}>
              <TableCell><Member f={m.fighter} /></TableCell>
              <TableCell><PillBadge f={m.fighter} /></TableCell>
              <TableCell className="text-right tabular-nums">{`${Math.round(healthPct(m) * 100)}%`}</TableCell>
              <TableCell className="text-right tabular-nums">{`${Math.floor(m.fighter.hunger)}/${m.fighter.hungerMax}`}</TableCell>
              <TableCell className="text-right tabular-nums"><CompactNumber value={m.cumulative[0]} /></TableCell>
              {HORIZONS.map(h => <TableCell key={h} className="text-right tabular-nums"><CompactNumber value={damageAfter(m.cumulative, f.stepMinutes, h)} /></TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableFrame>
  )
}

function Member({ f }: { f: Fighter }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Avatar src={f.avatarUrl} name={f.name} size={22} />
      <span className="truncate">{f.name}</span>
    </span>
  )
}

function PillBadge({ f }: { f: Fighter }) {
  if (f.buffEndsAt) {
    return <BuffBadge status="buff" endsAt={new Date(f.buffEndsAt).toISOString()} />
  }

  if (f.debuffEndsAt) {
    return <BuffBadge status="debuff" endsAt={new Date(f.debuffEndsAt).toISOString()} />
  }

  return <BuffBadge status="neither" />
}

/**
 * Damage added in each hour, split by members' pill phase in that hour.
 */
function hourlyByPhase(f: Forecast) {
  const per = 60 / f.stepMinutes

  return Array.from({ length: f.total.length / per }, (_, h) => {
    const by: Record<Phase, number> = { buff: 0, none: 0, debuff: 0 }
    for (const m of f.members) {
      for (let i = h * per; i < (h + 1) * per; i++) {
        by[m.phases[i]] += m.cumulative[i] - (i > 0 ? m.cumulative[i - 1] : 0)
      }
    }

    return by
  })
}

/* 3. Damage added per hour, stacked by pill phase. */
function HourlyMock({ f }: MockProps) {
  const hours = hourlyByPhase(f)
  const max = Math.max(...hours.map(h => h.buff + h.none + h.debuff))

  return (
    <Panel className="space-y-4">
      <SectionHeading title="Damage per hour" aside={<Legend />} />
      <HorizonKpis f={f} />
      <div className="flex h-48 items-end gap-[2px]">
        {hours.map((h, i) => (
          <div key={i} className="group relative flex h-full flex-1 flex-col justify-end">
            {(['debuff', 'none', 'buff'] as const).map(p => h[p] > 0 && (
              <div key={p} className="w-full first:rounded-t-sm" style={{ height: `${(h[p] / max) * 100}%`, background: PHASE_COLOR[p] }} />
            ))}
            <div className="bg-popover pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md border px-2 py-1 text-xs whitespace-nowrap shadow-sm group-hover:block">
              {`${clock(f.start + i * 3_600_000)}: ${formatCompact(h.buff + h.none + h.debuff)}`}
            </div>
          </div>
        ))}
      </div>
      <div className="text-muted-foreground flex justify-between text-[11px] tabular-nums">
        {[0, 6, 12, 18, 23].map(h => <span key={h}>{clock(f.start + h * 3_600_000)}</span>)}
      </div>
    </Panel>
  )
}

function Legend() {
  return (
    <span className="text-muted-foreground flex gap-3 text-xs">
      {(['buff', 'none', 'debuff'] as const).map(p => (
        <span key={p} className="flex items-center gap-1">
          <span className="size-2 rounded-full" style={{ background: PHASE_COLOR[p] }} />
          {PHASE_LABEL[p]}
        </span>
      ))}
    </span>
  )
}

/* 4. One lane per member: pill phase over time, damage to the right. */
function TimelineMock({ f }: MockProps) {
  const rows = [...f.members].sort((a, b) => damageAfter(b.cumulative, f.stepMinutes, 8) - damageAfter(a.cumulative, f.stepMinutes, 8))
  const n = f.total.length

  return (
    <Panel className="space-y-3">
      <SectionHeading title="Who can hit, when" aside={<Legend />} />
      <CumulativeChart f={f} height={120} series={[{ values: f.total, color: COLOR.red, label: 'MU' }]} />
      <div className="grid grid-cols-[minmax(0,9rem)_1fr_4rem_4rem] items-center gap-x-3 gap-y-1.5 text-sm">
        <span />
        <span className="text-muted-foreground flex justify-between text-[11px] tabular-nums">
          {[0, 6, 12, 18].map(h => <span key={h}>{clock(f.start + h * 3_600_000)}</span>)}
        </span>
        <span className="text-muted-foreground text-right text-xs">+8h</span>
        <span className="text-muted-foreground text-right text-xs">+24h</span>
        {rows.map(m => (
          <Fragment key={m.fighter.id}>
            <Member f={m.fighter} />
            <div className="flex h-3 overflow-hidden rounded-full">
              {m.phases.map((p, i) => {
                const added = m.cumulative[i] - (i > 0 ? m.cumulative[i - 1] : 0)
                const peak = m.cumulative[0]

                return (
                  <div
                    key={i}
                    style={{
                      width: `${100 / n}%`,
                      background: PHASE_COLOR[p],
                      opacity: i === 0 ? 1 : 0.25 + 0.75 * Math.min(1, added / Math.max(1, peak / 4)),
                    }}
                  />
                )
              })}
            </div>
            <span className="text-right tabular-nums"><CompactNumber value={damageAfter(m.cumulative, f.stepMinutes, 8)} /></span>
            <span className="text-right tabular-nums"><CompactNumber value={damageAfter(m.cumulative, f.stepMinutes, 24)} /></span>
          </Fragment>
        ))}
      </div>
    </Panel>
  )
}

// The game caps battle bonus at 105% (135% in revolts).
const BONUS_ROWS = [0, 20, 40, 60, 80, 105]

/* 5. Bonus × horizon matrix; the typed bonus gets its own highlighted row. */
function BonusMatrixMock({ active, now, scenario, controls }: { active: Fighter[], now: number, scenario: Scenario, controls: React.ReactNode }) {
  const bonuses = [...new Set([...BONUS_ROWS, scenario.bonus])].sort((a, b) => a - b)
  const rows = bonuses.map(bonus => ({ bonus, f: forecast(active, { ...scenario, bonus }, now) }))

  return (
    <>
      {controls}
      <TableFrame>
        <Table className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-28">Battle bonus</TableHead>
              <TableHead className="w-20 text-right">Now</TableHead>
              {HORIZONS.map(h => <TableHead key={h} className="w-20 text-right">{`+${h}h`}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ bonus, f }) => (
              <TableRow key={bonus} className={cn(bonus === scenario.bonus && 'bg-muted/50 font-medium')}>
                <TableCell className="tabular-nums">{`+${bonus}%`}</TableCell>
                <TableCell className="text-right tabular-nums"><CompactNumber value={f.total[0]} /></TableCell>
                {HORIZONS.map(h => <TableCell key={h} className="text-right tabular-nums"><CompactNumber value={damageAfter(f.total, f.stepMinutes, h)} /></TableCell>)}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableFrame>
    </>
  )
}

/* Wildcard A. Fight now, or hold through the debuff? */
function StrategyMock({ active, now, scenario, f }: { active: Fighter[], now: number, scenario: Scenario, f: Forecast }) {
  const hold = forecast(active, { ...scenario, waitOutDebuff: true }, now)
  const repill = forecast(active, { ...scenario, pill: 'max', waitOutDebuff: true }, now)
  const series = [
    { values: f.total, color: COLOR.red, label: 'Hit whenever' },
    { values: hold.total, color: COLOR.blue, label: 'Hold in debuff' },
    { values: repill.total, color: COLOR.green, label: 'Hold + pill when ready', dashed: true },
  ]
  const debuffed = f.members.filter(m => m.phases[0] === 'debuff')
  const buffed = f.members.filter(m => m.phases[0] === 'buff')

  return (
    <Panel className="space-y-4">
      <SectionHeading title="When to hit" />
      <div className="grid grid-cols-3 gap-4">
        {series.map(s => (
          <Kpi key={s.label} label={s.label} value={<CompactNumber value={damageAfter(s.values, f.stepMinutes, 24)} />} sub="next 24h" />
        ))}
      </div>
      <CumulativeChart f={f} series={series} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Advice title={`Hit now · ${buffed.length} buffed`} rows={buffed} note={m => `buff ends ${clock(m.fighter.buffEndsAt!)}`} />
        <Advice title={`Hold · ${debuffed.length} debuffed`} rows={debuffed} note={m => `debuff ends ${clock(m.fighter.debuffEndsAt ?? 0)}`} />
      </div>
    </Panel>
  )
}

function Advice({ title, rows, note }: { title: string, rows: MemberForecast[], note: (m: MemberForecast) => string }) {
  return (
    <div className="space-y-1.5">
      <SectionHeading title={title} />
      {rows.map(m => (
        <div key={m.fighter.id} className="flex items-center justify-between gap-2 text-sm">
          <Member f={m.fighter} />
          <span className="text-muted-foreground shrink-0 text-xs tabular-nums">{note(m)}</span>
        </div>
      ))}
    </div>
  )
}

function parseTarget(text: string): number {
  const m = text.trim().toLowerCase().match(/^([\d.]+)\s*([km]?)$/)
  if (!m) {
    return 0
  }

  return Number(m[1]) * (m[2] === 'm' ? 1e6 : m[2] === 'k' ? 1e3 : 1)
}

/* Wildcard B. When does the MU reach a damage target? */
function TargetMock({ f, target, setTarget }: MockProps & { target: string, setTarget: (t: string) => void }) {
  const goal = parseTarget(target || '5m')
  const i = f.total.findIndex(v => v >= goal)
  const at = i < 0 ? null : f.start + (i + 1) * f.stepMinutes * 60_000
  const top = [...f.members]
    .map(m => ({ m, share: m.cumulative[i < 0 ? m.cumulative.length - 1 : i] }))
    .sort((a, b) => b.share - a.share)
    .slice(0, 5)

  return (
    <Panel className="space-y-4">
      <SectionHeading title="Reach a target" />
      <div className="flex flex-wrap items-end gap-6">
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-muted-foreground">Damage needed</span>
          <span className="relative">
            <Target className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
            <Input value={target} placeholder="5m" onChange={e => setTarget(e.target.value)} className="w-32 pl-8" />
          </span>
        </label>
        <Kpi
          label="Reached at"
          value={at ? clock(at) : 'Not within 24h'}
          sub={at ? `in ${((at - f.start) / 3_600_000).toFixed(1)}h` : `${formatCompact(f.total.at(-1))} by then`}
        />
      </div>
      <CumulativeChart f={f} marker={goal} series={[{ values: f.total, color: COLOR.red, label: 'MU' }]} />
      <div className="space-y-1.5">
        <SectionHeading title="Biggest contributors to it" />
        {top.map(({ m, share }) => (
          <div key={m.fighter.id} className="flex items-center justify-between gap-2 text-sm">
            <Member f={m.fighter} />
            <span className="tabular-nums"><CompactNumber value={share} /></span>
          </div>
        ))}
      </div>
    </Panel>
  )
}

/**
 * When the MU's running total first reaches `goal`, or null past the horizon.
 */
function reachedAt(f: Forecast, goal: number): number | null {
  const i = f.total.findIndex(v => v >= goal)

  return i < 0 ? null : f.start + (i + 1) * f.stepMinutes * 60_000
}

function hoursFrom(f: Forecast, at: number): string {
  return `in ${((at - f.start) / 3_600_000).toFixed(1)}h`
}

const TOP_MEMBERS = 6

/* 6. Who the damage comes from: the top members stacked, the rest as Others. */
function StackedMock({ f }: MockProps) {
  const ranked = [...f.members].sort((a, b) => (b.cumulative.at(-1) ?? 0) - (a.cumulative.at(-1) ?? 0))
  const top = ranked.slice(0, TOP_MEMBERS)
  const rest = ranked.slice(TOP_MEMBERS)
  const layers = [
    { label: `${rest.length} others`, color: COLOR.grey, values: f.total.map((_, i) => rest.reduce((s, m) => s + m.cumulative[i], 0)) },
    ...top.map((m, k) => ({ label: m.fighter.name, color: seriesColor(k), values: m.cumulative })).reverse(),
  ]
  let running = f.total.map(() => 0)
  const series = layers.map((l) => {
    running = running.map((v, i) => v + l.values[i])

    return { ...l, values: running }
  })

  return (
    <Panel className="space-y-4">
      <SectionHeading title="Who brings the damage" />
      <HorizonKpis f={f} />
      <CumulativeChart f={f} series={series} stacked />
      <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {[...layers].reverse().map(l => (
          <span key={l.label} className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: l.color }} />
            {`${l.label} ${formatCompact(l.values.at(-1))}`}
          </span>
        ))}
      </div>
    </Panel>
  )
}

function hoursUntilFull(m: MemberForecast): number {
  const f = m.fighter

  return Math.max((f.healthMax - f.health) / f.healthRegen, (f.hungerMax - f.hunger) / f.hungerRegen, 0)
}

function Spark({ values, color }: { values: number[], color: string }) {
  const max = values.at(-1) || 1

  return (
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="h-6 w-full">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
        points={values.map((v, i) => `${(i / (values.length - 1)) * 100},${24 - (v / max) * 22}`).join(' ')}
      />
    </svg>
  )
}

/* 7. A card per member: what they can hit now and over the day. */
function CardsMock({ f }: MockProps) {
  const ranked = [...f.members].sort((a, b) => damageAfter(b.cumulative, f.stepMinutes, 8) - damageAfter(a.cumulative, f.stepMinutes, 8))

  return (
    <div className="space-y-3">
      <Panel padding="sm"><HorizonKpis f={f} /></Panel>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ranked.map(m => (
          <Panel key={m.fighter.id} padding="sm" className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Member f={m.fighter} />
              <PillBadge f={m.fighter} />
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <Kpi label="Now" value={<span className="text-base"><CompactNumber value={m.cumulative[0]} /></span>} sub={`${Math.round(m.hitsNow)} hits`} />
              <Kpi label="+8h" value={<span className="text-base"><CompactNumber value={damageAfter(m.cumulative, f.stepMinutes, 8)} /></span>} />
              <Kpi label="Full in" value={<span className="text-base">{hoursUntilFull(m) < 0.1 ? 'Full' : `${hoursUntilFull(m).toFixed(1)}h`}</span>} />
            </div>
            <Spark values={m.cumulative} color={PHASE_COLOR[m.phases[0]]} />
          </Panel>
        ))}
      </div>
    </div>
  )
}

/**
 * Proposal 8: the forecast's headline numbers in the MU sidebar, next to the
 * members' buffs and vitals.
 */
export function ForecastSidebarSection({ fighters }: { fighters: Fighter[] }) {
  const { q, scenario } = useScenario()
  const now = useNow()
  const f = useMemo(
    () => now == null ? null : forecast(fighters.filter(x => isActive(x, now)), scenario, now),
    [fighters, scenario, now],
  )
  if (q.mock !== 10 || !f) {
    return null
  }

  return (
    <SidebarSection>
      <SectionHeading
        title="Damage potential"
        aside={<span className="text-muted-foreground text-xs">{q.bonus ? `+${q.bonus}% bonus` : 'no bonus'}</span>}
      />
      <dl className="space-y-1.5 text-sm">
        {[1, 4, 8, 24].map(h => (
          <div key={h} className="flex items-center gap-3">
            <dt className="text-muted-foreground w-16 shrink-0 whitespace-nowrap">{`Next ${h}h`}</dt>
            <StackedBar className="h-1.5 flex-1 bg-muted" total={f.total.at(-1)} segments={[{ key: 'd', value: damageAfter(f.total, f.stepMinutes, h), color: COLOR.red }]} />
            <dd className="w-14 text-right tabular-nums"><CompactNumber value={damageAfter(f.total, f.stepMinutes, h)} /></dd>
          </div>
        ))}
      </dl>
    </SidebarSection>
  )
}

/* 9. Burst now versus the steady trickle after it. */
function BurstMock({ f }: MockProps) {
  const after8 = (m: MemberForecast) => damageAfter(m.cumulative, f.stepMinutes, 8) - m.cumulative[0]
  const ranked = [...f.members].sort((a, b) => b.cumulative[0] + after8(b) - a.cumulative[0] - after8(a))
  const max = Math.max(...ranked.map(m => m.cumulative[0] + after8(m)))
  const burst = f.total[0]
  const perHour = (damageAfter(f.total, f.stepMinutes, 8) - burst) / 8

  return (
    <Panel className="space-y-4">
      <SectionHeading title="Burst and refill" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Kpi label="Can hit right now" value={<CompactNumber value={burst} />} sub="stored health + hunger" />
        <Kpi label="Then per hour" value={<CompactNumber value={perHour} />} sub="average over the next 8h" />
        <Kpi label="Next 8h in total" value={<CompactNumber value={damageAfter(f.total, f.stepMinutes, 8)} />} />
      </div>
      <div className="grid grid-cols-[minmax(0,9rem)_1fr_4rem] items-center gap-x-3 gap-y-1.5 text-sm">
        <span />
        <span className="text-muted-foreground flex gap-3 text-xs">
          <span className="flex items-center gap-1"><span className="size-2 rounded-full" style={{ background: COLOR.red }} />Now</span>
          <span className="flex items-center gap-1"><span className="size-2 rounded-full" style={{ background: tint(COLOR.red, 40) }} />Next 8h</span>
        </span>
        <span className="text-muted-foreground text-right text-xs">Now</span>
        {ranked.map(m => (
          <Fragment key={m.fighter.id}>
            <Member f={m.fighter} />
            <StackedBar
              className="h-2 bg-muted"
              total={max}
              segments={[
                { key: 'now', value: m.cumulative[0], color: COLOR.red },
                { key: 'later', value: after8(m), color: tint(COLOR.red, 40) },
              ]}
            />
            <span className="text-right tabular-nums"><CompactNumber value={m.cumulative[0]} /></span>
          </Fragment>
        ))}
      </div>
    </Panel>
  )
}

/* 10. One moment on a slider, with every member's share of it. */
function SliderMock({ f, at, setAt }: MockProps & { at: number, setAt: (at: number) => void }) {
  const total = damageAfter(f.total, f.stepMinutes, at)
  const ranked = f.members
    .map(m => ({ m, v: damageAfter(m.cumulative, f.stepMinutes, at) }))
    .sort((a, b) => b.v - a.v)

  return (
    <Panel className="space-y-4">
      <SectionHeading title="Damage by a moment" />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Kpi label={`By ${clock(f.start + at * 3_600_000)}`} value={<span className="text-4xl"><CompactNumber value={total} /></span>} sub={`in ${at}h`} />
        <input
          type="range"
          min={0.25}
          max={24}
          step={0.25}
          value={at}
          onChange={e => setAt(Number(e.target.value))}
          className="accent-foreground w-full sm:w-1/2"
          aria-label="Hours ahead"
        />
      </div>
      <div className="grid grid-cols-[minmax(0,9rem)_1fr_4rem_3rem] items-center gap-x-3 gap-y-1.5 text-sm">
        {ranked.map(({ m, v }) => (
          <Fragment key={m.fighter.id}>
            <Member f={m.fighter} />
            <StackedBar className="h-2 bg-muted" total={ranked[0].v} segments={[{ key: 'v', value: v, color: COLOR.red }]} />
            <span className="text-right tabular-nums"><CompactNumber value={v} /></span>
            <span className="text-muted-foreground text-right text-xs tabular-nums">{`${Math.round((v / total) * 100)}%`}</span>
          </Fragment>
        ))}
      </div>
    </Panel>
  )
}

/**
 * Damage one pill gives when taken at `t`, having saved up until then: the
 * stored health and hunger plus eight hours of regen, all hit while buffed.
 */
function pillDamage(f: Fighter, s: Scenario, now: number, t: number): number {
  const hours = (t - now) / 3_600_000
  const food = FOODS[s.food] / 100
  const health = Math.min(f.healthMax, f.health + f.healthRegen * hours) + f.healthRegen * FIGHT.buffHours
  const hunger = Math.min(f.hungerMax, f.hunger + f.hungerRegen * hours) + f.hungerRegen * FIGHT.buffHours

  return ((health + hunger * food * f.healthMax) / healthPerHit(f)) * damagePerHit(f, s, 'buff')
}

/* Wildcard C. When each member should take their next pill. */
function PillPlanMock({ f, scenario }: MockProps) {
  const rows = f.members
    .filter(m => m.phases[0] !== 'buff')
    .map((m) => {
      const x = m.fighter
      const earliest = Math.max(f.start, x.debuffEndsAt ?? f.start)
      const full = Math.max(earliest, f.start + hoursUntilFull(m) * 3_600_000)
      const early = pillDamage(x, scenario, f.start, earliest)
      const best = pillDamage(x, scenario, f.start, full)

      return { m, earliest, full, early, best }
    })
    .sort((a, b) => b.best - b.early - (a.best - a.early))

  return (
    <Panel className="space-y-4">
      <SectionHeading title="Plan the next pill" />
      <p className="text-muted-foreground text-sm">
        A pill pays most when it starts on full health and hunger: save up, then hit for eight hours.
      </p>
      <TableFrame>
        <Table className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-40">Member</TableHead>
              <TableHead className="w-24">Pill</TableHead>
              <TableHead className="w-24 text-right">Can pill</TableHead>
              <TableHead className="w-24 text-right">Full at</TableHead>
              <TableHead className="w-24 text-right">Pill early</TableHead>
              <TableHead className="w-24 text-right">Pill when full</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ m, earliest, full, early, best }) => (
              <TableRow key={m.fighter.id}>
                <TableCell><Member f={m.fighter} /></TableCell>
                <TableCell><PillBadge f={m.fighter} /></TableCell>
                <TableCell className="text-right tabular-nums">{earliest <= f.start ? 'Now' : clock(earliest)}</TableCell>
                <TableCell className="text-right tabular-nums">{full <= f.start ? 'Now' : clock(full)}</TableCell>
                <TableCell className="text-right tabular-nums">{full > earliest ? <CompactNumber value={early} /> : <EmptyDash />}</TableCell>
                <TableCell className={cn('text-right tabular-nums', best > early && 'text-green')}>
                  <CompactNumber value={best} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableFrame>
    </Panel>
  )
}

/* Wildcard D. Can the MU close the current round's gap on a live front? */
function FrontMock({ f, fronts }: MockProps & { fronts: Front[] }) {
  if (!fronts.length) {
    return <Panel className="text-muted-foreground text-sm">No live battles for this MU's country.</Panel>
  }

  return (
    <Panel className="space-y-4">
      <SectionHeading title="Live fronts" />
      {fronts.map((b) => {
        const gap = b.theirDamage - b.ourDamage
        const at = gap > 0 ? reachedAt(f, gap) : null

        return (
          <div key={b.id} className="space-y-2 border-t pt-3 first:border-t-0 first:pt-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="font-medium">{`${b.us} vs ${b.them}`}<span className="text-muted-foreground font-normal">{b.region ? ` · ${b.region}` : ''}</span></span>
              <span className="tabular-nums">
                {gap > 0
                  ? `${formatCompact(gap)} behind this round · ${at ? `MU alone closes it by ${clock(at)} (${hoursFrom(f, at)})` : 'more than a day of MU damage'}`
                  : `${formatCompact(-gap)} ahead this round`}
              </span>
            </div>
            <StackedBar
              className="h-2 bg-muted"
              segments={[
                { key: 'us', value: b.ourDamage, color: COLOR.red },
                { key: 'mu', value: gap > 0 ? Math.min(gap, f.total[0]) : 0, color: tint(COLOR.red, 40) },
                { key: 'them', value: b.theirDamage, color: COLOR.blue },
              ]}
            />
          </div>
        )
      })}
      <p className="text-muted-foreground text-xs">Light red: what the MU can add right now. Rounds are won on points, so a closed gap is a direction, not a win.</p>
    </Panel>
  )
}

/* Wildcard E. This MU against another one, same bonus and assumptions. */
function RivalMock({ f, scenario, rival, now }: MockProps & { rival: Rival, now: number }) {
  const other = forecast(rival.fighters.filter(x => isActive(x, now)), scenario, now)
  const series = [
    { values: f.total, color: COLOR.red, label: 'This MU' },
    { values: other.total, color: COLOR.blue, label: rival.name },
  ]

  return (
    <Panel className="space-y-4">
      <SectionHeading title={`Against ${rival.name}`} aside={<span className="text-muted-foreground text-xs">pick any MU with ?vs=</span>} />
      <TableFrame>
        <Table className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-40">MU</TableHead>
              {HORIZONS.map(h => <TableHead key={h} className="w-[4.5rem] text-right">{`+${h}h`}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {series.map(s => (
              <TableRow key={s.label}>
                <TableCell>
                  <span className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: s.color }} />{s.label}</span>
                </TableCell>
                {HORIZONS.map(h => <TableCell key={h} className="text-right tabular-nums"><CompactNumber value={damageAfter(s.values, f.stepMinutes, h)} /></TableCell>)}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableFrame>
      <CumulativeChart f={f} series={series} />
    </Panel>
  )
}
