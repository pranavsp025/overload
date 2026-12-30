import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import type { Sync } from './sync'

const owner = location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : ''
const TEXT = { off: '', syncing: 'Syncing…', synced: 'Up to date', waiting: 'Saved here. Will sync when GitHub can be reached.', conflict: 'Waiting for you to pick a version above', error: '' }

export default function SyncPanel({ sync }: { sync: Sync }) {
  const [repo, setRepo] = useState(owner && `${owner}/overload-data`)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const connect = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setError('')
    try { await sync.connect(repo, token); setToken('') } catch (x) { setError((x as Error).message || 'No internet connection.') }
    setBusy(false)
  }
  if (sync.state !== 'off') return (
    <section>
      <h2>Sync</h2>
      <p role="status">{sync.state === 'error' ? sync.error : TEXT[sync.state]}</p>
      <p className="muted">{sync.repo}{sync.at ? `, last synced ${new Date(sync.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}</p>
      <div className="fields">
        <button className="btn wide" onClick={sync.now} disabled={sync.state === 'syncing'}><RefreshCw />Sync now</button>
        <button className="btn wide" onClick={() => { if (confirm('Stop syncing on this device and forget the token? Your log stays here and on GitHub.')) sync.disconnect() }}>Disconnect</button>
      </div>
    </section>
  )
  return (
    <section>
      <h2>Sync between devices</h2>
      <p className="muted">Keeps your log in a private GitHub repo, so your phone and PC share it. Connect each device once.</p>
      <form onSubmit={connect}>
        <label className="field"><span>Private repo</span><input value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="your-name/overload-data" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></label>
        <label className="field"><span>Access token</span><input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="github_pat_…" autoComplete="off" /></label>
        {error && <p role="alert">{error}</p>}
        <button className="btn primary wide" disabled={busy || !repo.trim() || !token.trim()}>{busy ? 'Connecting…' : 'Connect'}</button>
      </form>
    </section>
  )
}
