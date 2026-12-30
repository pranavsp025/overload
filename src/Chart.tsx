import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { fmt, key, parse } from './gym'

/** One value on one date. text is what the tooltip and the list show, like "60 kg × 8". */
export interface Point { date: string; value: number; text: string }

const H = 180, M = { top: 26, right: 54, bottom: 26, left: 40 } // the right margin holds the latest value
const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 })
const nice = (raw: number) => { const p = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw)! }

/** Round gridline values covering lo..hi. */
function ticks(lo: number, hi: number) {
  if (hi - lo < 1e-9) { const pad = Math.max(1, Math.abs(lo) * 0.05); lo -= pad; hi += pad }
  const step = nice((hi - lo) / 3), out: number[] = []
  for (let v = Math.floor(lo / step) * step; v <= Math.ceil(hi / step) * step + 1e-9; v += step) out.push(+v.toFixed(2))
  return out
}

/** A single-series line over time. Tap, drag or use the arrow keys to read a value. */
export default function LineChart({ points, from, to, unit, label }: { points: Point[]; from: string; to: string; unit: string; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  const [at, setAt] = useState<number | null>(null)
  useLayoutEffect(() => {
    const el = box.current!, size = new ResizeObserver(() => setW(el.clientWidth))
    setW(el.clientWidth) // draw on the first frame, not after a resize callback
    size.observe(el)
    return () => size.disconnect()
  }, [])
  useEffect(() => setAt(null), [from]) // a new time range closes the readout

  const iw = Math.max(1, w - M.left - M.right), ih = H - M.top - M.bottom
  const vals = points.map((p) => p.value), ys = ticks(Math.min(...vals), Math.max(...vals)), y0 = ys[0], y1 = ys.at(-1)!
  const t0 = parse(from).getTime(), t1 = parse(to).getTime()
  const x = (d: string) => (t1 === t0 ? M.left + iw / 2 : M.left + ((parse(d).getTime() - t0) / (t1 - t0)) * iw)
  const y = (v: number) => M.top + ih - ((v - y0) / (y1 - y0)) * ih
  const pts = points.map((p) => [x(p.date), y(p.value)] as const)
  const last = points.length - 1, show = at !== null && at <= last ? at : null
  const dates = t1 === t0 ? [from] : [from, key(new Date((t0 + t1) / 2)), to]

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left
    setAt(pts.reduce((best, [a], i) => (Math.abs(a - px) < Math.abs(pts[best][0] - px) ? i : best), 0))
  }
  const keys = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!by) return
    e.preventDefault()
    setAt((i) => Math.min(last, Math.max(0, (i ?? last) + by)))
  }
  const end = pts[last]
  return (
    <div className="chart" ref={box}>
      {w > 0 && (
        <svg width={w} height={H} role="img" aria-label={label} tabIndex={0} onPointerDown={pick} onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) pick(e) }}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAt(null) }} onKeyDown={keys} onFocus={() => setAt((i) => i ?? last)} onBlur={() => setAt(null)}>
          {ys.map((v) => (
            <g key={v}>
              <line className="grid" x1={M.left} x2={w - M.right} y1={y(v)} y2={y(v)} />
              <text className="tick" x={M.left - 8} y={y(v)} dy="0.32em" textAnchor="end">{num(v)}</text>
            </g>
          ))}
          {dates.map((d, i) => (
            <text key={d} className="tick" y={H - 6} x={dates.length === 1 ? x(d) : i === 0 ? M.left : i === 2 ? w - M.right : x(d)}
              textAnchor={dates.length === 1 || i === 1 ? 'middle' : i === 0 ? 'start' : 'end'}>{fmt(d, { day: 'numeric', month: 'short' })}</text>
          ))}
          {show !== null && <line className="cross" x1={pts[show][0]} x2={pts[show][0]} y1={M.top - 6} y2={M.top + ih} />}
          <path className="series" d={pts.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`).join('')} />
          {pts.map(([a, b], i) => (points.length <= 24 || i === last || i === show) && <circle key={i} className="dot" cx={a} cy={b} r={i === show ? 5.5 : 4} />)}
          {show === null && <text className="end" x={end[0] + 10} y={end[1]} dy="0.32em">{num(points[last].value)} {unit}</text>}
        </svg>
      )}
      {show !== null && (
        <div className="tip" style={{ left: Math.min(w - 74, Math.max(74, pts[show][0])) }}>
          <b>{points[show].text}</b><span>{fmt(points[show].date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </div>
      )}
    </div>
  )
}

/** One bar: the value for one slot, with the text the readout and the list show. */
export interface Bar { value: number; text: string; note: string }

/** Rounded top, square at the baseline. */
const barPath = (x: number, top: number, base: number, w: number) => {
  const r = Math.min(4, w / 2, base - top)
  return `M${x} ${base}V${top + r}Q${x} ${top} ${x + r} ${top}H${x + w - r}Q${x + w} ${top} ${x + w} ${top + r}V${base}Z`
}

/**
 * Bars over time slots (days, weeks or months), a dashed goal line and an optional running average.
 * slots are the slot start dates; bars and avg line up with them, null where nothing was logged.
 */
export function BarChart({ slots, bars, avg, goal, label, month, legend }: {
  slots: string[]; bars: (Bar | null)[]; avg?: (number | null)[]; goal: number; label: string; month?: boolean; legend: [string, string?]
}) {
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  const [at, setAt] = useState<number | null>(null)
  useLayoutEffect(() => {
    const el = box.current!, size = new ResizeObserver(() => setW(el.clientWidth))
    setW(el.clientWidth)
    size.observe(el)
    return () => size.disconnect()
  }, [])
  useEffect(() => setAt(null), [slots[0], slots.length])

  const n = slots.length, iw = Math.max(1, w - M.left - M.right), ih = H - M.top - M.bottom
  const ys = ticks(0, Math.max(goal, ...bars.map((b) => b?.value ?? 0), 1)), top = ys.at(-1)!
  const y = (v: number) => M.top + ih - (v / top) * ih
  const slot = iw / n, bw = slot >= 4 ? Math.min(24, slot - 2) : slot * 0.7 // 2px gap between bars
  const cx = (i: number) => M.left + (i + 0.5) * slot
  const filled = bars.flatMap((b, i) => (b ? [i] : []))
  const show = at !== null && bars[at] ? at : null
  const when = (k: string) => fmt(k, month ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' })
  const marks = n === 1 ? [0] : n === 2 ? [0, 1] : [0, Math.floor((n - 1) / 2), n - 1]

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    if (!filled.length) return
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left
    setAt(filled.reduce((best, i) => (Math.abs(cx(i) - px) < Math.abs(cx(best) - px) ? i : best), filled[0]))
  }
  const keys = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!by || !filled.length) return
    e.preventDefault()
    setAt((i) => { const k = i === null ? filled.length - 1 : filled.indexOf(i) + by; return filled[Math.min(filled.length - 1, Math.max(0, k))] })
  }
  // the average as line pieces, broken where there's no value
  const line = (avg ?? []).map((v, i) => (v === null ? '' : `${i && avg![i - 1] !== null ? 'L' : 'M'}${cx(i).toFixed(1)} ${y(v).toFixed(1)}`)).join('')

  return (
    <>
      <ul className="legend">
        <li><i className="key-bar" />{legend[0]}</li>
        {legend[1] && <li><i className="key-line" />{legend[1]}</li>}
        {goal > 0 && <li><i className="key-goal" />Goal</li>}
      </ul>
      <div className="chart" ref={box}>
        {w > 0 && (
          <svg width={w} height={H} role="img" aria-label={label} tabIndex={0} onPointerDown={pick} onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) pick(e) }}
            onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAt(null) }} onKeyDown={keys} onFocus={() => setAt((i) => i ?? filled.at(-1) ?? null)} onBlur={() => setAt(null)}>
            {ys.map((v) => (
              <g key={v}>
                <line className="grid" x1={M.left} x2={w - M.right} y1={y(v)} y2={y(v)} />
                <text className="tick" x={M.left - 8} y={y(v)} dy="0.32em" textAnchor="end">{num(v)}</text>
              </g>
            ))}
            {marks.map((i, j) => (
              <text key={i} className="tick" y={H - 6} x={marks.length === 1 ? cx(i) : j === 0 ? M.left : j === marks.length - 1 ? w - M.right : cx(i)}
                textAnchor={marks.length === 1 || (j > 0 && j < marks.length - 1) ? 'middle' : j === 0 ? 'start' : 'end'}>{when(slots[i])}</text>
            ))}
            {bars.map((b, i) => b && b.value > 0 && <path key={i} className={i === show ? 'bar on' : 'bar'} d={barPath(cx(i) - bw / 2, y(b.value), y(0), bw)} />)}
            {line && <path className="series" d={line} />}
            {show !== null && avg?.[show] != null && <circle className="dot" cx={cx(show)} cy={y(avg[show]!)} r={4} />}
            {goal > 0 && <>
              <line className="goal" x1={M.left} x2={w - M.right} y1={y(goal)} y2={y(goal)} />
              <text className="tick goal-label" x={w - M.right + 6} y={y(goal)} dy="-0.25em">Goal</text>
              <text className="tick goal-label" x={w - M.right + 6} y={y(goal)} dy="0.95em">{num(goal)}</text>
            </>}
          </svg>
        )}
        {show !== null && (
          <div className="tip" style={{ left: Math.min(w - 96, Math.max(96, cx(show))) }}>
            <b>{bars[show]!.text}</b>{bars[show]!.note.split(' · ').map((t) => <span key={t}>{t}</span>)}
          </div>
        )}
      </div>
    </>
  )
}
