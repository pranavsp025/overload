import { useState } from 'react'
import LineChart, { BarChart, type Bar, type Point } from './Chart'
import { Trophy } from 'lucide-react'
import { addDays, colorOf, daysBetween, eaten, fmt, key, lastTrained, listKey, parse, records, weekOf, type Data, type Exercise } from './gym'

const RANGES = [['1 month', 30], ['3 months', 91], ['1 year', 365], ['All', 0]] as const
const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 })
const short = (k: string) => fmt(k, { day: 'numeric', month: 'short' })
const ago = (n: number) => (n === 0 ? 'Today' : n === 1 ? 'Yesterday' : `${n} days ago`)

interface Lift { key: string; name: string; muscle: string; last: string; unit: string; points: Point[] }

/** One number per day for each exercise: the heaviest set, or the most reps without weight, or the minutes for cardio. */
function lifts(d: Data): Lift[] {
  const groups = new Map<string, Exercise[]>()
  for (const x of d.exercises) if (x.sets.some((s) => s.done)) {
    const k = listKey(x.name, x.muscle)
    groups.set(k, [...(groups.get(k) ?? []), x])
  }
  return [...groups].map(([k, list]) => {
    list.sort((a, b) => a.date.localeCompare(b.date))
    const latest = list.at(-1)!, cardio = latest.muscle === 'Cardio', weighted = list.some((x) => x.sets.some((s) => s.done && s.weight > 0))
    const days = new Map<string, Exercise['sets']>()
    for (const x of list) days.set(x.date, [...(days.get(x.date) ?? []), ...x.sets.filter((s) => s.done)])
    const points = [...days].map(([date, sets]): Point => {
      if (cardio) { const m = sets.reduce((a, s) => a + s.reps, 0); return { date, value: m, text: `${m} min` } }
      if (!weighted) { const r = Math.max(...sets.map((s) => s.reps)); return { date, value: r, text: `${r} reps` } }
      const top = sets.reduce((a, s) => (s.weight > a.weight || (s.weight === a.weight && s.reps > a.reps) ? s : a))
      return { date, value: top.weight, text: `${num(top.weight)} kg × ${top.reps}` }
    })
    return { key: k, name: latest.name, muscle: latest.muscle, last: latest.date, unit: cardio ? 'min' : weighted ? 'kg' : 'reps', points }
  }).sort((a, b) => b.last.localeCompare(a.last))
}

export default function Progress({ data }: { data: Data }) {
  const today = key(new Date())
  const [range, setRange] = useState<number>(91)
  const all = lifts(data)
  const [pick, setPick] = useState('')
  const lift = all.find((l) => l.key === pick) ?? all[0]
  const weights: Point[] = data.body.filter((b) => b.weight_kg >= 30).map((b) => ({ date: b.date, value: b.weight_kg, text: `${num(b.weight_kg)} kg` }))
  const trained = Object.entries(lastTrained(data, today)).map(([m, d]) => [m, daysBetween(d, today)] as const).sort((a, b) => b[1] - a[1])

  const recent = data.exercises.flatMap((x) => records(data, x).map((r) => ({ id: `${x.id}-${r.set}`, date: x.date, name: x.name, text: r.text }))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)
  const inRange = (l: Point[]) => (range ? l.filter((p) => p.date >= addDays(today, 1 - range) && p.date <= today) : l)
  const start = (l: Point[]) => (range ? addDays(today, 1 - range) : l[0]?.date ?? today)

  return (
    <>
      <header className="top"><h1>Progress</h1></header>

      <section>
        <h2>Last trained</h2>
        {trained.length ? (
          <ul className="list">
            {trained.map(([m, n]) => (
              <li key={m}><span className="focus"><span><i style={{ background: colorOf(m) }} />{m}</span></span><span className={n >= 7 ? 'late' : 'muted'}>{ago(n)}</span></li>
            ))}
          </ul>
        ) : <p className="muted">Tick off sets in Workout and they show up here.</p>}
      </section>

      {recent.length > 0 && (
        <section>
          <h2>Recent records</h2>
          <ul className="list">
            {recent.map((r) => <li key={r.id}><div><b>{r.name}</b><p className="muted">{r.text}</p></div><span className="row best"><Trophy /><span className="muted">{short(r.date)}</span></span></li>)}
          </ul>
        </section>
      )}

      <div className="chips" role="group" aria-label="Time range">
        {RANGES.map(([t, n]) => <button key={t} aria-pressed={range === n} onClick={() => setRange(n)}>{t}</button>)}
      </div>

      <section>
        <h2>Exercise</h2>
        {lift ? <>
          <select aria-label="Exercise" value={lift.key} onChange={(e) => setPick(e.target.value)}>
            {all.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}
          </select>
          <Trend points={inRange(lift.points)} from={start(lift.points)} to={today} unit={lift.unit} best={lift.points}
            what={lift.unit === 'kg' ? 'Heaviest set each session' : lift.unit === 'min' ? 'Minutes each session' : 'Most reps in a set, each session'} name={lift.name} />
        </> : <p className="muted">Tick off sets in Workout and your progress shows here.</p>}
      </section>

      <section>
        <h2>Body weight</h2>
        {weights.length ? <Trend points={inRange(weights)} from={start(weights)} to={today} unit="kg" what="Your weigh-ins" name="body weight" />
          : <p className="muted">Log your weight in Food, under Body, to see the trend.</p>}
      </section>

      <section>
        <h2>Calories eaten</h2>
        <Intake data={data} range={range} today={today} what="calories" />
      </section>

      <section>
        <h2>Protein eaten</h2>
        <Intake data={data} range={range} today={today} what="protein" />
      </section>
    </>
  )
}

function Trend({ points, from, to, unit, what, name, best }: { points: Point[]; from: string; to: string; unit: string; what: string; name: string; best?: Point[] }) {
  const [list, setList] = useState(false)
  if (!points.length) return <p className="muted">Nothing logged in this time range.</p>
  const first = points[0], last = points.at(-1)!, change = last.value - first.value
  const top = best && best.reduce((a, p) => (p.value > a.value ? p : a))
  return (
    <>
      <p className="muted">
        {what}. {top && <>Best: <b className="ink">{top.text}</b> on {short(top.date)}. </>}
        {points.length > 1 && <>{change === 0 ? 'No change' : <><b className="ink">{change > 0 ? '+' : '−'}{num(Math.abs(change))} {unit}</b></>} since {short(first.date)}.</>}
      </p>
      <LineChart key={name} points={points} from={from} to={to} unit={unit} label={`${what}, ${name}, ${points.length} entries, latest ${last.text} on ${short(last.date)}`} />
      {points.length === 1 && <p className="muted">Log it again on another day to see a trend.</p>}
      <button className="btn small" aria-expanded={list} onClick={() => setList(!list)}>{list ? 'Hide list' : 'Show as list'}</button>
      {list && <ul className="list">{[...points].reverse().map((p) => <li key={p.date}><span>{fmt(p.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span><b>{p.text}</b></li>)}</ul>}
    </>
  )
}

const nextMonth = (k: string) => { const d = parse(k); d.setMonth(d.getMonth() + 1, 1); return key(d) }

/** Calories or protein per day against the goal. Long ranges show one bar per week or month: the average of its logged days. */
function Intake({ data, range, today, what }: { data: Data; range: number; today: string; what: 'calories' | 'protein' }) {
  const [list, setList] = useState(false)
  const kcal = what === 'calories', unit = kcal ? 'kcal' : 'g'
  const goal = kcal ? data.settings.calorie_goal : data.settings.protein_goal
  const all = [...eaten(data)].filter(([k]) => k <= today).map(([k, e]) => [k, e[what]] as const)
  if (!all.length) return <p className="muted">Log meals in Food to see this.</p>
  const from = range ? addDays(today, 1 - range) : all[0][0]
  const days = all.filter(([k]) => k >= from)
  if (!days.length) return <p className="muted">Nothing logged in this time range.</p>

  const amount = (v: number) => `${Math.round(v).toLocaleString()} ${unit}`
  const versus = (v: number) => {
    if (!goal) return ''
    const diff = Math.round(v - goal)
    if (kcal) return diff === 0 ? 'on goal' : `${Math.abs(diff).toLocaleString()} ${diff > 0 ? 'over' : 'under'} goal`
    return diff >= 0 ? 'goal reached' : `${-diff} g short of goal`
  }
  const span = daysBetween(from, today) + 1, mode = span <= 45 ? 'day' : span <= 550 ? 'week' : 'month'
  const bucket = (k: string) => (mode === 'day' ? k : mode === 'week' ? weekOf(k)[0] : `${k.slice(0, 8)}01`)
  const slots: string[] = []
  for (let k = bucket(from); k <= today; k = mode === 'day' ? addDays(k, 1) : mode === 'week' ? addDays(k, 7) : nextMonth(k)) slots.push(k)

  const byDay = new Map(all)
  const bars = slots.map((s): Bar | null => {
    const inside = days.filter(([k]) => bucket(k) === s)
    if (!inside.length) return null
    const v = inside.reduce((a, [, x]) => a + x, 0) / inside.length
    if (mode === 'day') return { value: v, text: amount(v), note: [fmt(s, { weekday: 'short', day: 'numeric', month: 'short' }), versus(v)].filter(Boolean).join(' · ') }
    const head = mode === 'week' ? `Week of ${short(s)}` : fmt(s, { month: 'long', year: 'numeric' })
    return { value: v, text: `${amount(v)} a day`, note: `${head} · ${inside.length} ${inside.length === 1 ? 'day' : 'days'} logged` }
  })
  // 7-day average of the logged days, daily view only
  const avg = mode === 'day' ? slots.map((s) => {
    const week = Array.from({ length: 7 }, (_, i) => byDay.get(addDays(s, -i))).filter((v) => v !== undefined)
    return week.length ? week.reduce((a, v) => a + v, 0) / week.length : null
  }) : undefined
  if (avg) bars.forEach((b, i) => { if (b && avg[i] !== null) b.note += ` · 7-day average ${amount(avg[i]!)}` })

  const mean = days.reduce((a, [, v]) => a + v, 0) / days.length
  const over = days.filter(([, v]) => Math.round(v - goal) > 0).length
  const n = (c: number) => `${c} ${c === 1 ? 'day' : 'days'}`
  return (
    <>
      <p className="muted">
        Average <b className="ink">{amount(mean)}</b> a day on {n(days.length)} logged.{' '}
        {goal > 0 && (kcal ? <>{n(over)} over goal, {n(days.length - over)} on or under.</> : <>Goal reached on {n(days.filter(([, v]) => v >= goal).length)}.</>)}
      </p>
      <BarChart slots={slots} bars={bars} avg={avg} goal={goal} month={mode === 'month'}
        legend={[mode === 'day' ? 'Each day' : mode === 'week' ? 'Each week, daily average' : 'Each month, daily average', avg && '7-day average']}
        label={`${kcal ? 'Calories' : 'Protein'} eaten, ${mode === 'day' ? 'each day' : `average per ${mode}`}: ${days.length} logged days, average ${amount(mean)}${goal ? `, goal ${amount(goal)}` : ''}`} />
      <button className="btn small" aria-expanded={list} onClick={() => setList(!list)}>{list ? 'Hide list' : 'Show as list'}</button>
      {list && <ul className="list">{slots.map((s, i) => bars[i] && <li key={s}><span>{bars[i]!.note}</span><b>{bars[i]!.text}</b></li>).reverse()}</ul>}
    </>
  )
}
