import { ArrowLeft, Cloud, DatabaseBackup, Flame, RefreshCw } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import Backup from './Backup'
import type { Data } from './gym'
import Needs from './Needs'
import { LOCAL, type Update } from './store'
import type { Sync } from './sync'
import SyncPanel from './SyncPanel'
import type { useUpdate } from './useUpdate'

declare const __BUILD__: string

const PAGES = [
  { id: 'calories', label: 'Calories', icon: Flame },
  { id: 'backup', label: 'Backup', icon: DatabaseBackup },
  ...(LOCAL ? [{ id: 'sync', label: 'Sync', icon: Cloud }] : []),
]
const OPEN = 'overload.settings' // the open tab, so checking for updates comes back to it

export default function Settings({ data, update, sync, fresh, onBack }: { data: Data; update: Update; sync: Sync; fresh: ReturnType<typeof useUpdate>; onBack: () => void }) {
  const [page, setPage] = useState(() => PAGES.find((p) => p.id === sessionStorage.getItem(OPEN))?.id ?? PAGES[0].id)
  const go = (id: string) => {
    setPage(id)
    sessionStorage.setItem(OPEN, id)
    scrollTo(0, 0)
    document.getElementById(`tab-${id}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }) // when there are more tabs than fit
  }
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!by) return
    e.preventDefault()
    const i = (PAGES.findIndex((p) => p.id === page) + by + PAGES.length) % PAGES.length
    go(PAGES[i].id)
    ;(e.currentTarget.children[i] as HTMLElement).focus()
  }
  const alert = sync.state === 'error' || sync.state === 'conflict'
  return (
    <>
      <header className="top">
        <div className="top-row">
          <div className="row back"><button className="icon" aria-label="Back to Profile" onClick={onBack}><ArrowLeft /></button><h1>Settings</h1></div>
          <div className="about">
            <span className="muted version">Version {__BUILD__}</span>
            <button disabled={fresh.busy} onClick={fresh.refresh}><RefreshCw className={fresh.busy ? 'spin' : ''} />{fresh.busy ? 'Checking…' : 'Check for updates'}</button>
          </div>
        </div>
        <div className="segments" role="tablist" aria-label="Settings" onKeyDown={onKey}>
          {PAGES.map((p) => (
            <button key={p.id} id={`tab-${p.id}`} role="tab" aria-selected={page === p.id} aria-controls="settings-page" tabIndex={page === p.id ? 0 : -1} onClick={() => go(p.id)}>
              <p.icon />{p.label}{p.id === 'sync' && alert && <i role="img" aria-label="needs attention" />}
            </button>
          ))}
        </div>
      </header>
      <div className="page" id="settings-page" role="tabpanel" aria-labelledby={`tab-${page}`}>
        {page === 'calories' && <Needs data={data} update={update} />}
        {page === 'backup' && <Backup data={data} update={update} synced={sync.state !== 'off'} />}
        {page === 'sync' && <SyncPanel sync={sync} />}
      </div>
    </>
  )
}
