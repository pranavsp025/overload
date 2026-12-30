import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { addDays, dayName, fmt, key, weekOf } from './gym'

/** Number field that lets you clear it and type decimals. Empty counts as 0. */
export function Num({ value, onChange, label, placeholder = '0', className = '' }: { value: number; onChange: (n: number) => void; label: string; placeholder?: string; className?: string }) {
  const [text, setText] = useState<string | null>(null)
  return (
    <input className={`num ${className}`} inputMode="decimal" aria-label={label} placeholder={placeholder}
      value={text ?? (value ? String(value) : '')}
      onFocus={(e) => { setText(value ? String(value) : ''); e.target.select() }}
      onBlur={() => setText(null)}
      onChange={(e) => {
        const t = e.target.value.replace(',', '.')
        if (!/^\d*\.?\d*$/.test(t)) return
        setText(t)
        onChange(Number(t) || 0)
      }} />
  )
}

export function Field({ label, unit, children }: { label: string; unit?: string; children: ReactNode }) {
  return <div className="field"><span>{label}</span><div>{children}{unit && <em>{unit}</em>}</div></div>
}

export function WeekStrip({ date, onPick, mark, describe }: { date: string; onPick: (k: string) => void; mark: (k: string) => ReactNode; describe: (k: string) => string }) {
  const today = key(new Date()), days = weekOf(date)
  const away = !days.includes(today) // looking at another week
  return (
    <header className="top">
      <div className="top-row">
        <div>
          <h1>{dayName(date)}</h1>
          <p className="muted date">{fmt(date, { day: 'numeric', month: away ? 'short' : 'long', year: 'numeric' })}{away && <button className="link" onClick={() => onPick(today)}>Go to today</button>}</p>
        </div>
        <div className="row arrows">
          <button className="icon" aria-label="Previous week" onClick={() => onPick(addDays(date, -7))}><ChevronLeft /></button>
          <button className="icon" aria-label="Next week" onClick={() => onPick(addDays(date, 7))}><ChevronRight /></button>
        </div>
      </div>
      <div className="week">
        {days.map((k) => (
          <button key={k} className={k === today ? 'is-today' : ''} aria-current={k === date ? 'date' : undefined}
            aria-label={`${fmt(k, { weekday: 'long', day: 'numeric', month: 'long' })}, ${describe(k)}`} onClick={() => onPick(k)}>
            <small>{fmt(k, { weekday: 'short' })}</small>
            <b>{Number(k.slice(8))}</b>
            <span className="mark">{mark(k)}</span>
          </button>
        ))}
      </div>
    </header>
  )
}
