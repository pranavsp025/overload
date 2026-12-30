import { RefreshCw } from 'lucide-react'
import Backup from './Backup'
import type { Data } from './gym'
import Needs from './Needs'
import { LOCAL, type Update } from './store'
import type { Sync } from './sync'
import SyncPanel from './SyncPanel'
import type { useUpdate } from './useUpdate'

declare const __BUILD__: string

export default function Settings({ data, update, sync, fresh }: { data: Data; update: Update; sync: Sync; fresh: ReturnType<typeof useUpdate> }) {
  return (
    <>
      <header className="top"><h1>Settings</h1></header>
      <Needs data={data} update={update} />
      <Backup data={data} update={update} synced={sync.state !== 'off'} />
      {LOCAL && <SyncPanel sync={sync} />}
      <section>
        <h2>App version</h2>
        <p className="muted version">{__BUILD__}</p>
        <button className="btn wide" disabled={fresh.busy} onClick={fresh.refresh}><RefreshCw className={fresh.busy ? 'spin' : ''} />{fresh.busy ? 'Checking…' : 'Check for updates'}</button>
        {fresh.note && <p role="status">{fresh.note}</p>}
      </section>
    </>
  )
}
