import { CalendarDays, Dumbbell, RefreshCw, TrendingUp, Utensils } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { key } from './gym'
import Profile from './Profile'
import { advance, badge, TIERS } from './rank'
import { LOCAL, useData } from './store'
import { useSync } from './sync'
import Food from './Food'
import Month from './Month'
import Progress from './Progress'
import Settings from './Settings'
import TabBar from './TabBar'
import { useUpdate } from './useUpdate'
import Workout from './Workout'

const TABS = [
  { id: 'workout', label: 'Workout', icon: Dumbbell },
  { id: 'month', label: 'Month', icon: CalendarDays },
  { id: 'progress', label: 'Progress', icon: TrendingUp },
  { id: 'food', label: 'Food', icon: Utensils },
  { id: 'profile', label: 'Profile', icon: () => null },
] as const
type Tab = (typeof TABS)[number]['id']

export default function App() {
  const { core, data, status, error, update, resolve, refresh } = useData()
  const sync = useSync(core, data)
  const fresh = useUpdate(core.flush)
  // #settings is Settings inside Profile (and where older versions kept it)
  const [tab, setTab] = useState<Tab>(() => (location.hash === '#settings' ? 'profile' : TABS.find((t) => t.id === location.hash.slice(1))?.id ?? 'workout'))
  const [settings, setSettings] = useState(() => location.hash === '#settings')
  const [date, setDate] = useState(() => key(new Date()))
  const go = (t: Tab, inside = false) => { setTab(t); setSettings(inside); history.replaceState(null, '', '#' + (inside ? 'settings' : t)); window.scrollTo(0, 0) }
  const [news, setNews] = useState<{ tier: number; up: boolean } | null>(null)

  // each Monday, add the week that ended to the rank, and keep any change in the history
  const week = data?.rank?.week ?? '', tier = data?.rank?.tier ?? 0
  useEffect(() => {
    if (!data) return
    const next = advance(data, key(new Date()))
    if (next.week === week) return
    update((d) => { d.rank = advance(d, key(new Date())) })
    const change = next.history.at(-1)
    if (data.rank && change && next.history.length > data.rank.history.length) {
      setNews({ tier: change.tier, up: change.tier > change.from })
      setTimeout(() => setNews(null), 6000)
    }
  }, [data, week, update])
  const items = useMemo(() => TABS.map((t) => (t.id === 'profile' ? { ...t, icon: () => <img className="rank-icon" src={badge(tier)} alt="" /> } : t)), [tier])

  if (!data) return (
    <main className="center">
      {status === 'error' ? <><h1>Couldn't read your data</h1><p className="muted">{error}</p><button className="btn primary" onClick={refresh}>Try again</button></> : <p className="muted">Loading…</p>}
    </main>
  )
  return (
    <>
      <TabBar items={items} current={tab} onPick={(t) => go(t)} />
      {news && (
        <div className="float rank-news" role="status">
          <img src={badge(news.tier)} alt="" width={40} height={40} />
          <span>{news.up ? 'Ranked up' : 'Dropped'} to <b>{TIERS[news.tier].name}</b></span>
          <button className="btn small" onClick={() => { setNews(null); go('profile') }}>See</button>
        </div>
      )}
      {(fresh.ready || fresh.note) && !news && (
        <div className="float" role="status">
          {fresh.note && <span>{fresh.note}</span>}
          {fresh.ready && <button className="btn small primary" disabled={fresh.busy} onClick={fresh.refresh}><RefreshCw className={fresh.busy ? 'spin' : ''} />Update to the new version</button>}
        </div>
      )}
      <main>
        {status === 'offline' && <div className="notice" role="status">{LOCAL ? "Couldn't save in this browser. Its storage may be full or blocked. Export your data from Profile > Settings > Backup before closing." : "Can't reach the data file. Your changes are kept on this device and will save when it's back."}</div>}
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
        {sync.state === 'error' && !(tab === 'profile' && settings) && <div className="notice" role="alert"><p>Sync stopped. {sync.error} Your changes are still saved here.</p></div>}
        {tab === 'workout' && <Workout key={date} data={data} date={date} setDate={setDate} update={update} />}
        {tab === 'month' && <Month data={data} date={date} onPick={(k) => { setDate(k); go('workout') }} />}
        {tab === 'progress' && <Progress data={data} />}
        {tab === 'food' && <Food key={date} data={data} date={date} setDate={setDate} update={update} />}
        {tab === 'profile' && (settings
          ? <Settings data={data} update={update} sync={sync} fresh={fresh} onBack={() => go('profile')} />
          : <Profile data={data} update={update} onSettings={() => go('profile', true)} alert={sync.state === 'error' || sync.state === 'conflict'} />)}
      </main>
    </>
  )
}
