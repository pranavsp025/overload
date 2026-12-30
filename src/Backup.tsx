import { ChevronLeft, ChevronRight, Download, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { addDays, fmt, key, mergeRange, slice, valid, weekOf, type Data, type Range } from './gym'
import { LOCAL, type Update } from './store'

type Span = 'week' | 'month' | 'all'
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const count = (d: Data) => `${many(d.exercises.length, 'exercise')} and ${many(d.meals.length, 'meal')}`
const short = (k: string) => fmt(k, { day: 'numeric', month: 'short' })

/** The share sheet is the reliable way to save a file from an iPhone home screen app. Elsewhere, download it. */
async function saveFile(name: string, text: string) {
  const file = new File([text], name, { type: 'application/json' })
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }) } catch (e) { if ((e as Error).name === 'AbortError') return }
  }
  const url = URL.createObjectURL(file)
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export default function Backup({ data, update, synced }: { data: Data; update: Update; synced: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const today = key(new Date())
  const [span, setSpan] = useState<Span>('week')
  const [day, setDay] = useState(today) // any day in the chosen week or month
  const [msg, setMsg] = useState('')

  const month = day.slice(0, 7), week = weekOf(day)
  const nextMonth = addDays(month + '-01', 31).slice(0, 7) + '-01'
  const range: Range | null = span === 'week' ? { from: week[0], to: week[6] } : span === 'month' ? { from: month + '-01', to: addDays(nextMonth, -1) } : null
  const step = (n: number) => setDay(span === 'week' ? addDays(day, 7 * n) : n > 0 ? nextMonth : addDays(month + '-01', -1))
  const part = range ? slice(data, range) : data
  const empty = !part.days.length && !part.exercises.length && !part.meals.length && !part.body.length

  const save = () => saveFile(`gym-data-${span === 'week' ? `week-${week[0]}` : span === 'month' ? `month-${month}` : today}.json`, JSON.stringify(part, null, 2) + '\n')
  const load = async (f: File) => {
    try {
      const next = JSON.parse(await f.text())
      if (!valid(next)) throw new Error()
      const r = next.range
      if (!confirm(r
        ? `Replace ${short(r.from)} to ${short(r.to)} here (${count(slice(data, r))}) with ${f.name} (${count(next)})? Other days stay as they are.`
        : `Replace everything here (${count(data)}) with ${f.name} (${count(next)})?`)) return
      update((d) => {
        if (r) return mergeRange(d, next, r)
        const { rev } = d
        delete d.foods; delete d.hidden; delete d.profile; delete d.savedMeals; delete d.rank; delete d.paused
        Object.assign(d, next, { rev })
      })
      setMsg('Imported.')
    } catch { setMsg(`${f.name} isn't an Overload export. Nothing was changed.`) }
  }
  return (
    <section>
      <h2>Export and import</h2>
      <p className="muted">{!LOCAL ? 'Saved in data/gym-data.json on the computer running Overload.' : synced ? 'Your log is saved on this device and in your private repo.' : 'Your log is saved only on this device. Removing the app or clearing its data erases it, so export a copy now and then.'}</p>
      <div className="chips" role="group" aria-label="What to export">
        {([['week', 'Week'], ['month', 'Month'], ['all', 'Everything']] as const).map(([s, t]) => <button key={s} aria-pressed={span === s} onClick={() => { setSpan(s); setDay(today) }}>{t}</button>)}
      </div>
      {range && (
        <div className="top-row">
          <button className="icon" aria-label={`Previous ${span}`} onClick={() => step(-1)}><ChevronLeft /></button>
          <b>{span === 'week' ? `${short(week[0])} – ${short(week[6])}` : fmt(range.from, { month: 'long', year: 'numeric' })}</b>
          <button className="icon" aria-label={`Next ${span}`} onClick={() => step(1)}><ChevronRight /></button>
        </div>
      )}
      <p className="muted">{empty ? 'Nothing logged here.' : `${count(part)}.`}</p>
      <div className="fields">
        <button className="btn wide" onClick={save} disabled={empty}><Download />Export</button>
        <button className="btn wide" onClick={() => input.current?.click()}><Upload />Import</button>
      </div>
      <input ref={input} type="file" accept=".json,application/json" aria-label="Import file" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) load(f); e.target.value = '' }} />
      {msg && <p role="status">{msg}</p>}
    </section>
  )
}
