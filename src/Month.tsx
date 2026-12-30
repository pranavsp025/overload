import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import Backup from './Backup'
import { addDays, colorOf, exercisesOn, fmt, getDay, key, volume, weekOf, type Data } from './gym'
import { LOCAL, type Update } from './store'
import type { Sync } from './sync'
import SyncPanel from './SyncPanel'

export default function Month({ sync, data, update, date, onPick }: { sync: Sync; data: Data; update: Update; date: string; onPick: (k: string) => void }) {
  const [month, setMonth] = useState(date.slice(0, 7))
  const first = month + '-01', today = key(new Date())
  const shift = (n: number) => setMonth(addDays(first, n > 0 ? 31 : -1).slice(0, 7))
  const cells: string[] = []
  for (let k = weekOf(first)[0]; k.slice(0, 7) <= month || cells.length % 7; k = addDays(k, 1)) cells.push(k)

  const days = data.days.filter((d) => d.date.startsWith(month))
  const trained = days.filter((d) => data.exercises.some((x) => x.date === d.date && x.sets.some((s) => s.done)))
  const rest = days.filter((d) => d.focus.includes('Rest'))
  const lifted = volume(data.exercises.filter((x) => x.date.startsWith(month)))
  const count: Record<string, number> = {}
  for (const d of trained) for (const m of d.focus) if (m !== 'Rest') count[m] = (count[m] ?? 0) + 1

  return (
    <>
      <header className="top top-row">
        <h1>{fmt(first, { month: 'long', year: 'numeric' })}</h1>
        <div className="row">
          <button className="icon" aria-label="Previous month" onClick={() => shift(-1)}><ChevronLeft /></button>
          <button className="icon" aria-label="Next month" onClick={() => shift(1)}><ChevronRight /></button>
        </div>
      </header>
      <div className="month">
        {cells.slice(0, 7).map((k) => <small key={k} className="muted">{fmt(k, { weekday: 'short' })}</small>)}
        {cells.map((k) => {
          if (!k.startsWith(month)) return <span key={k} />
          const f = getDay(data, k).focus, ticked = exercisesOn(data, k).some((x) => x.sets.some((s) => s.done))
          return (
            <button key={k} className={`${k === today ? 'is-today' : ''} ${ticked ? 'ticked' : ''}`} onClick={() => onPick(k)}
              aria-label={`${fmt(k, { weekday: 'long', day: 'numeric', month: 'long' })}, ${f.join(' and ') || 'nothing planned'}${ticked ? ', trained' : ''}`}>
              <b>{Number(k.slice(8))}</b>
              <span>{f.slice(0, 2).map((m) => <em key={m} style={{ '--c': colorOf(m) } as React.CSSProperties}>{m}</em>)}</span>
            </button>
          )
        })}
      </div>
      <section>
        <dl className="stats">
          <div><dt>Workouts</dt><dd>{trained.length}</dd></div>
          <div><dt>Rest days</dt><dd>{rest.length}</dd></div>
          <div><dt>Lifted</dt><dd>{lifted.toLocaleString()} <small>kg</small></dd></div>
        </dl>
        {Object.keys(count).length > 0 && (
          <ul className="list">
            {Object.entries(count).sort((a, b) => b[1] - a[1]).map(([m, n]) => <li key={m}><span className="focus"><span><i style={{ background: colorOf(m) }} />{m}</span></span><b>{n} {n === 1 ? 'day' : 'days'}</b></li>)}
          </ul>
        )}
      </section>
      {LOCAL && <SyncPanel sync={sync} />}
      <Backup data={data} update={update} synced={sync.state !== 'off'} />
    </>
  )
}
