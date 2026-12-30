import { useCallback, useEffect, useRef, useState } from 'react'
import { check, FILE, Offline, pull, push, type Remote } from './github'
import { valid, type Data } from './gym'
import { LOCAL, type Core } from './store'

const KEY = 'overload.sync'
/** sha: the GitHub version this device last matched. rev: the local version at that moment. */
interface Config { repo: string; token: string; sha?: string; rev?: number; at?: number }
const config = (): Config | null => JSON.parse(localStorage.getItem(KEY) ?? 'null')
const setConfig = (c: Config) => localStorage.setItem(KEY, JSON.stringify(c))

export type SyncState = 'off' | 'syncing' | 'synced' | 'waiting' | 'conflict' | 'error'
export interface Sync { state: SyncState; error: string; repo: string; at?: number; connect: (repo: string, token: string) => Promise<void>; disconnect: () => void; now: () => void; resolve: (keep: 'mine' | 'file') => void }

const text = (d: Data) => JSON.stringify(d, null, 2) + '\n'
const same = (a: Data, b: Data) => JSON.stringify({ ...a, rev: 0 }) === JSON.stringify({ ...b, rev: 0 })
const isEmpty = (d: Data) => !d.days.length && !d.exercises.length && !d.meals.length && !d.body.length
const read = (r: Remote): Data => {
  let d: unknown
  try { d = JSON.parse(r.text) } catch { /* reported below */ }
  if (!valid(d) || d.range) throw new Error(`${FILE} in the repo isn't a gym log Overload can read. Nothing was changed.`)
  return d
}

/** Keeps this browser's log and the one on GitHub the same. The local copy always saves first, so it works offline. */
export function useSync(core: Core, data: Data | null): Sync {
  const [state, setState] = useState<SyncState>(() => (LOCAL && config() ? 'waiting' : 'off'))
  const [error, setError] = useState('')
  const [, redraw] = useState(0)
  const running = useRef(false), again = useRef(false), asked = useRef<Remote | null>(null)

  const run = useCallback(async () => {
    if (!LOCAL || !config() || !core.cur.current || asked.current) return
    if (running.current) { again.current = true; return }
    running.current = true
    setState('syncing')
    try {
      for (let i = 0; i < 4; i++) {
        const start = config()
        if (!start) return
        const remote = await pull(start)
        await core.flush()
        const c = config(), mine = core.cur.current
        if (!c || c.token !== start.token || c.repo !== start.repo) return // disconnected meanwhile
        if (core.dirty.current) { setState('waiting'); return } // not saved here yet
        const done = (sha: string, rev: number) => { setConfig({ ...c, sha, rev, at: Date.now() }); setError(''); setState('synced') }

        if (remote && remote.sha === c.sha && mine.rev === c.rev) return done(remote.sha, mine.rev)
        const theirs = remote && remote.sha !== c.sha ? read(remote) : null
        if (remote && theirs) {
          if (same(theirs, mine)) return done(remote.sha, mine.rev)
          if (mine.rev !== c.rev && !isEmpty(mine)) { asked.current = remote; setState('conflict'); return }
          const rev = await core.adopt(theirs)
          if (rev === null) continue // edited in that instant: look again
          return done(remote.sha, rev)
        }
        const sha = await push(c, text(mine), remote?.sha)
        if (sha === null) continue // the other device saved first: look again
        if (!config()) return
        return done(sha, mine.rev)
      }
      setState('waiting')
    } catch (e) {
      if (e instanceof Offline) setState('waiting')
      else { setError((e as Error).message); setState('error') }
    } finally {
      running.current = false
      if (again.current) { again.current = false; run() }
    }
  }, [core])

  const resolve = async (keep: 'mine' | 'file') => {
    const remote = asked.current, c = config()
    if (!remote || !c) return
    if (keep === 'mine') setConfig({ ...c, sha: remote.sha, rev: -1 }) // counts as an edit on top of theirs
    else {
      const rev = await core.adopt(read(remote), true)
      if (rev === null) return
      setConfig({ ...c, sha: remote.sha, rev })
    }
    asked.current = null
    run()
  }
  const connect = async (repo: string, token: string) => {
    const c = { repo: repo.trim().replace(/^https:\/\/github\.com\/|\.git$|\/$/g, ''), token: token.trim() }
    if (!/^[\w.-]+\/[\w.-]+$/.test(c.repo)) throw new Error('Write the repo as your-name/overload-data.')
    await check(c)
    setConfig(c)
    setError('')
    run()
  }
  const disconnect = () => { localStorage.removeItem(KEY); asked.current = null; setError(''); setState('off') }

  // a few seconds after each edit, and whenever the app is opened, shown or back online
  const rev = data?.rev
  useEffect(() => {
    if (rev === undefined) return
    const c = config()
    if (!c || c.rev === rev) return
    setState((s) => (s === 'synced' ? 'waiting' : s))
    const t = setTimeout(run, c.rev === undefined ? 0 : 4000)
    return () => clearTimeout(t)
  }, [rev, run])
  const ready = !!data
  useEffect(() => {
    if (!LOCAL || !ready) return
    run()
    const onVisible = () => { run(); redraw((n) => n + 1) }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', run)
    const retry = setInterval(() => { const c = config(); if (c && c.rev !== core.cur.current?.rev) run() }, 60_000)
    return () => { document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('online', run); clearInterval(retry) }
  }, [ready, run, core])

  const c = LOCAL ? config() : null
  return { state, error, repo: c?.repo ?? '', at: c?.at, connect, disconnect, now: run, resolve }
}
