import type { LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'

interface Item<T> { id: T; label: string; icon: LucideIcon }
const REACH = 36, SPREAD = 104 // how far the curve rises, and half its width

// drawn wider than the screen, so the curve isn't cut off at the first and last icon
const outline = (w: number, h: number, x: number, a: number) =>
  `M-200 ${h}V0H${x - SPREAD}C${x - SPREAD * 0.42} 0 ${x - SPREAD * 0.6} ${-a} ${x} ${-a}C${x + SPREAD * 0.6} ${-a} ${x + SPREAD * 0.42} 0 ${x + SPREAD} 0H${w + 200}V${h}Z`

/** Bottom menu. Its edge curves up around the icon under your finger or mouse to show the name; slide to change, lift to open. */
export default function TabBar<T extends string>({ items, current, onPick }: { items: readonly Item<T>[]; current: T; onPick: (id: T) => void }) {
  const nav = useRef<HTMLElement>(null), path = useRef<SVGPathElement>(null), label = useRef<HTMLSpanElement>(null)
  const pos = useRef({ x: 0, a: 0 })
  const [over, setOver] = useState<T | null>(null)
  const [name, setName] = useState('') // stays while the bulge closes
  const hide = useRef<ReturnType<typeof setTimeout>>(undefined)

  const show = (id: T) => { clearTimeout(hide.current); setOver(id); setName(items.find((i) => i.id === id)!.label) }
  const close = (ms = 0) => { clearTimeout(hide.current); hide.current = setTimeout(() => setOver(null), ms) }
  const at = (e: PointerEvent) => {
    if (e.clientY < nav.current!.getBoundingClientRect().top - REACH - 60) return null // finger moved away: cancel
    return [...nav.current!.querySelectorAll('button')].find((b) => { const r = b.getBoundingClientRect(); return e.clientX >= r.left && e.clientX < r.right })?.dataset.id as T | undefined ?? null
  }

  useEffect(() => {
    const el = nav.current!
    const button = over && el.querySelector<HTMLElement>(`[data-id="${over}"]`)
    const p = pos.current
    const x = button ? button.offsetLeft + button.offsetWidth / 2 : p.x, a = button ? REACH : 0
    if (p.a < 1) p.x = x // open in place, don't fly in from the last spot
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0, last = performance.now()
    const draw = (now: number) => {
      const k = still ? 1 : 1 - Math.exp(-(now - last) / 55)
      last = now
      p.x += (x - p.x) * k
      p.a += (a - p.a) * k
      if (Math.abs(x - p.x) + Math.abs(a - p.a) < 0.4) { p.x = x; p.a = a }
      path.current!.setAttribute('d', outline(el.offsetWidth, el.offsetHeight, p.x, p.a))
      label.current!.style.transform = `translate(${p.x}px, ${(REACH - p.a) * 0.4}px) translateX(-50%)`
      label.current!.style.opacity = String(Math.max(0, (p.a / REACH) * 2 - 1))
      if (p.x !== x || p.a !== a) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    const size = new ResizeObserver(() => path.current?.setAttribute('d', outline(el.offsetWidth, el.offsetHeight, p.x, p.a)))
    size.observe(el)
    return () => { cancelAnimationFrame(frame); size.disconnect() }
  }, [over])
  useEffect(() => () => clearTimeout(hide.current), [])

  return (
    <nav className="tabs" ref={nav} aria-label="Main"
      onPointerDown={(e) => { const id = at(e); if (id) show(id) }}
      onPointerMove={(e) => { if (e.pointerType !== 'mouse' && !e.buttons) return; const id = at(e); if (id) show(id); else close() }}
      onPointerUp={(e) => { if (e.pointerType === 'mouse') return; const id = at(e); if (id) onPick(id); close(id ? 450 : 0) }}
      onPointerCancel={() => close()}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') close(80) }}>
      <svg aria-hidden="true"><path ref={path} /></svg>
      <span className="tab-name" ref={label} aria-hidden="true">{name}</span>
      {items.map((t) => (
        <button key={t.id} data-id={t.id} data-over={over === t.id || undefined} aria-label={t.label} aria-current={current === t.id ? 'page' : undefined}
          onClick={() => onPick(t.id)} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) show(t.id) }} onBlur={() => close()}><t.icon /></button>
      ))}
    </nav>
  )
}
