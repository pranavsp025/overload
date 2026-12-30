import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'

const GAP = 12 // same as the gap in <main>

/** Drag cards of different heights up and down by a handle, with mouse, touch or arrow keys. */
export function useReorder(ids: number[], onMove: (ids: number[]) => void) {
  const cards = useRef(new Map<number, HTMLElement>())
  const start = useRef<{ id: number; from: number; pageY: number; clientY: number; ids: number[]; boxes: { top: number; height: number }[] } | null>(null)
  const frame = useRef(0)
  const [drag, setDrag] = useState<{ from: number; to: number; dy: number } | null>(null)

  const place = () => {
    const s = start.current!
    const { top, height } = s.boxes[s.from], first = s.boxes[0], last = s.boxes.at(-1)!
    const dy = Math.min(last.top + last.height - height - top, Math.max(first.top - top, s.clientY + scrollY - s.pageY))
    // a card gives way once the dragged one passes its middle
    let to = s.from
    s.boxes.forEach((b, i) => {
      const mid = b.top + b.height / 2
      if (i < s.from && top + dy < mid) to--
      if (i > s.from && top + dy + height > mid) to++
    })
    return { from: s.from, to, dy }
  }
  const tick = () => {
    const s = start.current
    if (!s) return
    const up = 80 - s.clientY, down = s.clientY - (innerHeight - 140) // clear of the tab bar
    if (up > 0) scrollBy(0, -Math.min(16, up / 4))
    else if (down > 0) scrollBy(0, Math.min(16, down / 4))
    setDrag(place())
    frame.current = requestAnimationFrame(tick)
  }
  const stop = (drop: boolean) => {
    const s = start.current
    if (!s) return
    cancelAnimationFrame(frame.current)
    const { from, to } = place()
    start.current = null
    setDrag(null)
    if (drop && to !== from) move(s.ids, from, to)
  }
  const move = (list: number[], from: number, to: number) => {
    const next = [...list]
    next.splice(to, 0, ...next.splice(from, 1))
    onMove(next)
  }
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const card = (id: number) => {
    const i = ids.indexOf(id)
    let style: CSSProperties = {}
    if (drag && start.current) {
      const shift = start.current.boxes[drag.from].height + GAP
      if (i === drag.from) style = { transform: `translateY(${drag.dy}px)`, zIndex: 2, position: 'relative' }
      else style = { transition: 'transform .16s', transform: i > drag.from && i <= drag.to ? `translateY(${-shift}px)` : i < drag.from && i >= drag.to ? `translateY(${shift}px)` : 'none' }
    }
    return { ref: (el: HTMLElement | null) => { if (el) cards.current.set(id, el); else cards.current.delete(id) }, style, 'data-dragging': (drag && i === drag.from) || undefined }
  }
  const handle = (id: number) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button || start.current) return
      e.currentTarget.setPointerCapture(e.pointerId)
      const boxes = ids.map((k) => { const r = cards.current.get(k)!.getBoundingClientRect(); return { top: r.top + scrollY, height: r.height } })
      start.current = { id, from: ids.indexOf(id), pageY: e.clientY + scrollY, clientY: e.clientY, ids, boxes }
      tick()
    },
    onPointerMove: (e: PointerEvent) => { if (start.current) start.current.clientY = e.clientY },
    onPointerUp: () => stop(true),
    onPointerCancel: () => stop(false),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Escape') return stop(false)
      const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0, from = ids.indexOf(id), to = from + by
      if (!by) return
      e.preventDefault()
      if (!start.current && to >= 0 && to < ids.length) move(ids, from, to)
    },
  })
  return { card, handle }
}
