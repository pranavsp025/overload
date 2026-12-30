import Backup from './Backup'
import type { Data } from './gym'
import Needs from './Needs'
import { LOCAL, type Update } from './store'
import type { Sync } from './sync'
import SyncPanel from './SyncPanel'

declare const __BUILD__: string

export default function Settings({ data, update, sync }: { data: Data; update: Update; sync: Sync }) {
  return (
    <>
      <header className="top"><h1>Settings</h1></header>
      <Needs data={data} update={update} />
      <Backup data={data} update={update} synced={sync.state !== 'off'} />
      {LOCAL && <SyncPanel sync={sync} />}
      <p className="muted version">Version {__BUILD__}</p>
    </>
  )
}
