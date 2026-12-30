import { useCallback, useEffect, useRef, useState } from 'react'
import { EMPTY } from './empty'
import type { Data } from './gym'

export type Status = 'loading' | 'saved' | 'saving' | 'offline' | 'conflict' | 'error'
export type Update = (fn: (d: Data) => void) => void
/** What sync needs from the store. */
export interface Core {
  cur: { current: Data }
  dirty: { current: boolean }
  flush: () => Promise<void>
  /** Replace the log with one from elsewhere. Returns the new rev, or null if there are unsaved edits (unless forced). */
  adopt: (d: Data, force?: boolean) => Promise<number | null>
}
const PENDING = 'overload.pending' // edits that haven't reached the file yet

/** The built site has no server to write the file, so it keeps the log in this browser. `npm run dev` uses the file. */
export const LOCAL = import.meta.env.PROD
const STORE = 'overload.data'

const load = async (): Promise<Data> => {
  if (LOCAL) return JSON.parse(localStorage.getItem(STORE) ?? 'null') ?? structuredClone(EMPTY)
  const r = await fetch('/data')
  const j = await r.json()
  if (!r.ok) throw new Error(j.error)
  return j
}

/** Returns the new rev, or null if something else saved first. */
const save = async (d: Data): Promise<number | null> => {
  if (LOCAL) {
    const rev = JSON.parse(localStorage.getItem(STORE) ?? 'null')?.rev ?? 0
    if (d.rev !== rev) return null
    localStorage.setItem(STORE, JSON.stringify({ ...d, rev: rev + 1 }))
    return rev + 1
  }
  const r = await fetch('/data', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })
  const j = await r.json()
  if (r.status === 409) return null
  if (!r.ok) throw new Error(j.error)
  return j.rev
}
const keepPending = (d: Data) => { if (!LOCAL) localStorage.setItem(PENDING, JSON.stringify(d)) }

export function useData() {
  const [data, setData] = useState<Data | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState('')
  const cur = useRef<Data | null>(null), dirty = useRef(false), busy = useRef(false), conflict = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const show = (d: Data) => { cur.current = d; setData(d) }

  const flush = useCallback(async () => {
    if (busy.current || conflict.current || !dirty.current || !cur.current) return
    busy.current = true
    dirty.current = false
    setStatus('saving')
    try {
      const rev = await save(cur.current)
      if (rev === null) { dirty.current = true; conflict.current = true; setStatus('conflict'); return }
      show({ ...cur.current, rev })
      if (dirty.current) keepPending(cur.current)
      else { localStorage.removeItem(PENDING); setStatus('saved') }
    } catch {
      dirty.current = true
      setStatus('offline')
      return
    } finally { busy.current = false }
    if (dirty.current) flush()
  }, [])

  const update: Update = useCallback((fn) => {
    if (!cur.current) return
    const next = structuredClone(cur.current)
    fn(next)
    show(next)
    dirty.current = true
    keepPending(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, 400)
  }, [flush])

  /** Read the file again, unless there are edits still to save. */
  const refresh = useCallback(async () => {
    if (dirty.current) return flush()
    if (busy.current) return
    try {
      const file = await load()
      if (dirty.current || busy.current) return // edited while loading
      const raw = cur.current ? null : localStorage.getItem(PENDING)
      if (raw) {
        const mine = JSON.parse(raw) as Data
        show(mine)
        dirty.current = true
        if (mine.rev !== file.rev) { conflict.current = true; setStatus('conflict') } else flush()
        return
      }
      if (file.rev !== cur.current?.rev) show(file)
      setStatus('saved')
    } catch (e) {
      if (cur.current) setStatus('offline')
      else { setError((e as Error).message); setStatus('error') }
    }
  }, [flush])

  const adopt = useCallback(async (d: Data, force = false) => {
    if (!cur.current || (dirty.current && !force)) return null
    dirty.current = false
    const next = { ...d, rev: cur.current.rev }
    const rev = await save(next)
    if (rev === null) return null
    show({ ...next, rev })
    setStatus('saved')
    return rev
  }, [])
  const [core] = useState(() => ({ cur, dirty, flush, adopt }) as Core)

  const resolve = async (keep: 'mine' | 'file') => {
    try {
      const file = await load()
      conflict.current = false
      if (keep === 'mine' && cur.current) { show({ ...cur.current, rev: file.rev }); dirty.current = true; flush() }
      else { dirty.current = false; localStorage.removeItem(PENDING); show(file); setStatus('saved') }
    } catch { /* still unreachable: leave the choice on screen */ }
  }

  useEffect(() => {
    refresh()
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); else flush() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', refresh)
    const retry = setInterval(() => { if (dirty.current) flush() }, 10_000)
    return () => { document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('online', refresh); clearInterval(retry) }
  }, [refresh, flush])

  return { core, data, status, error, update, resolve, refresh }
}
