import { useEffect, useRef, useState } from 'react'

const DONE = 'overload.refreshed'
const activated = (w: ServiceWorker) => new Promise<void>((ok) => {
  const look = () => { if (w.state === 'activated' || w.state === 'redundant') ok() }
  w.addEventListener('statechange', look)
  look()
})
const after = (ms: number) => new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), ms))

/**
 * Phones keep a home screen app alive in the background, so it has to look for new versions itself.
 * A new version loads by itself if you haven't touched anything since opening the app; otherwise it waits for you.
 */
export function useUpdate(save: () => Promise<void>) {
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(() => (sessionStorage.getItem(DONE) ? "You're on the latest version" : ''))
  const saving = useRef(save)
  saving.current = save
  const reload = async () => { await saving.current(); location.reload() }

  useEffect(() => {
    sessionStorage.removeItem(DONE)
    if (!note) return
    const t = setTimeout(() => setNote(''), 4000)
    return () => clearTimeout(t)
  }, [note])

  useEffect(() => {
    const sw = navigator.serviceWorker
    if (!import.meta.env.PROD || !sw) return
    let touched = false, waiting = false, first = !sw.controller
    const touch = () => { touched = true }
    const changed = () => {
      if (first) { first = false; return } // the very first install isn't an update
      waiting = true
      if (touched) setReady(true); else reload()
    }
    const shown = () => {
      if (document.visibilityState !== 'visible') return
      touched = false
      if (waiting) reload()
      else sw.getRegistration().then((r) => r?.update()).catch(() => { /* offline: next time */ })
    }
    sw.addEventListener('controllerchange', changed)
    document.addEventListener('visibilitychange', shown)
    addEventListener('pointerdown', touch, true)
    addEventListener('keydown', touch, true)
    return () => { sw.removeEventListener('controllerchange', changed); document.removeEventListener('visibilitychange', shown); removeEventListener('pointerdown', touch, true); removeEventListener('keydown', touch, true) }
  }, [])

  const refresh = async () => {
    setBusy(true)
    try {
      const reg = await navigator.serviceWorker?.getRegistration()
      if (reg) {
        await Promise.race([reg.update(), after(15_000)])
        const next = reg.installing ?? reg.waiting
        if (next) await Promise.race([activated(next), after(30_000)])
      }
      sessionStorage.setItem(DONE, '1')
      await reload()
    } catch {
      setBusy(false)
      setNote("Couldn't check. Are you online?")
    }
  }
  return { ready, busy, note, refresh }
}
