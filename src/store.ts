import { useCallback, useEffect, useRef, useState } from 'react'
import type { Data } from './gym'

export type Status = 'loading' | 'saved' | 'saving' | 'offline' | 'conflict' | 'error'
export type Update = (fn: (d: Data) => void) => void
const PENDING = 'overload.pending' // edits that haven't reached the file yet

const load = async (): Promise<Data> => {
  const r = await fetch('/data')
  const j = await r.json()
  if (!r.ok) throw new Error(j.error)
  return j
}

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
      const r = await fetch('/data', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cur.current) })
      const j = await r.json()
      if (r.status === 409) { dirty.current = true; conflict.current = true; setStatus('conflict'); return }
      if (!r.ok) throw new Error(j.error)
      show({ ...cur.current, rev: j.rev })
      if (dirty.current) localStorage.setItem(PENDING, JSON.stringify(cur.current))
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
    localStorage.setItem(PENDING, JSON.stringify(next))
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

  return { data, status, error, update, resolve, refresh }
}
