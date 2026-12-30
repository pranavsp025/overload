import { CalendarDays, Dumbbell, Utensils } from 'lucide-react'
import { useState } from 'react'
import { key } from './gym'
import { LOCAL, useData } from './store'
import { useSync } from './sync'
import Food from './Food'
import Month from './Month'
import Workout from './Workout'

const TABS = [
  { id: 'workout', label: 'Workout', icon: Dumbbell },
  { id: 'month', label: 'Month', icon: CalendarDays },
  { id: 'food', label: 'Food', icon: Utensils },
] as const
type Tab = (typeof TABS)[number]['id']

export default function App() {
  const { core, data, status, error, update, resolve, refresh } = useData()
  const sync = useSync(core, data)
  const [tab, setTab] = useState<Tab>(() => TABS.find((t) => t.id === location.hash.slice(1))?.id ?? 'workout')
  const [date, setDate] = useState(() => key(new Date()))
  const go = (t: Tab) => { setTab(t); history.replaceState(null, '', '#' + t); window.scrollTo(0, 0) }

  if (!data) return (
    <main className="center">
      {status === 'error' ? <><h1>Couldn't read your data</h1><p className="muted">{error}</p><button className="btn primary" onClick={refresh}>Try again</button></> : <p className="muted">Loading…</p>}
    </main>
  )
  return (
    <>
      <nav className="tabs">
        <strong className="brand"><img src={import.meta.env.BASE_URL + 'icon.svg'} alt="" />Overload</strong>
        {TABS.map((t) => (
          <button key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}><t.icon /><span>{t.label}</span></button>
        ))}
      </nav>
      <main>
        {status === 'offline' && <div className="notice" role="status">{LOCAL ? "Couldn't save in this browser. Its storage may be full or blocked. Export your data from the Month tab before closing." : "Can't reach the data file. Your changes are kept on this device and will save when it's back."}</div>}
        {status === 'conflict' && (
          <div className="notice" role="alert">
            <p>Your log was changed somewhere else, and there are changes here that aren't saved. Keeping one discards the other.</p>
            <div className="row"><button className="btn small" onClick={() => resolve('mine')}>Keep what's here</button><button className="btn small" onClick={() => resolve('file')}>Use the other version</button></div>
          </div>
        )}
        {sync.state === 'conflict' && status !== 'conflict' && (
          <div className="notice" role="alert">
            <p>Your log was changed on another device, and there are changes here that hadn't synced. Pick the one to keep.</p>
            <div className="row"><button className="btn small" onClick={() => sync.resolve('mine')}>Keep what's here</button><button className="btn small" onClick={() => sync.resolve('file')}>Use the other version</button></div>
          </div>
        )}
        {sync.state === 'error' && tab !== 'month' && <div className="notice" role="alert"><p>Sync stopped. {sync.error} Your changes are still saved here.</p></div>}
        {tab === 'workout' && <Workout key={date} data={data} date={date} setDate={setDate} update={update} />}
        {tab === 'month' && <Month sync={sync} data={data} update={update} date={date} onPick={(k) => { setDate(k); go('workout') }} />}
        {tab === 'food' && <Food key={date} data={data} date={date} setDate={setDate} update={update} />}
      </main>
    </>
  )
}
