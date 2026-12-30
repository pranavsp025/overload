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
