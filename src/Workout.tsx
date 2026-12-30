import { Check, Moon, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { MUSCLES, SPLITS, colorOf, ensureDay, exercisesOn, fmt, getDay, lastSame, lastTime, nextId, setText, volume, type Data, type Exercise, type GymDay } from './gym'
import type { Update } from './store'
import { Field, Num, WeekStrip } from './ui'

interface Props { data: Data; date: string; setDate: (k: string) => void; update: Update }

export default function Workout({ data, date, setDate, update }: Props) {
  const day = getDay(data, date), list = exercisesOn(data, date)
  const rest = day.focus.includes('Rest')
  const [editing, setEditing] = useState(false)
  const picker = useRef<HTMLDialogElement>(null)
  const same = lastSame(data, day)
  const sets = list.flatMap((x) => x.sets), done = sets.filter((s) => s.done).length

  const saveDay = (p: Partial<GymDay>) => update((d) => { Object.assign(ensureDay(d, date), p) })
  const setEx = (id: number, fn: (x: Exercise) => void) => update((d) => { const x = d.exercises.find((o) => o.id === id); if (x) fn(x) })
  const toggle = (m: string) => {
    if (m === 'Rest') return saveDay({ focus: rest ? [] : ['Rest'] })
    const f = day.focus.filter((x) => x !== 'Rest')
    saveDay({ focus: f.includes(m) ? f.filter((x) => x !== m) : [...f, m] })
  }
  const add = (name: string, muscle: string) => update((d) => {
    const prev = lastTime(d, name, date), today = exercisesOn(d, date)
    const sets = prev?.sets.map((s) => ({ ...s, done: false })) ?? Array.from({ length: muscle === 'Cardio' ? 1 : 3 }, () => ({ reps: 10, weight: 0, done: false }))
    d.exercises.push({ id: nextId(d.exercises), date, name, muscle, sets, order: (today.at(-1)?.order ?? -1) + 1, note: '', x: 0, y: 0 })
    const g = ensureDay(d, date)
    if (muscle !== 'Warm-up' && !g.focus.includes(muscle)) g.focus = [...g.focus.filter((f) => f !== 'Rest'), muscle]
  })
  const repeat = () => update((d) => {
    for (const x of exercisesOn(d, same!)) d.exercises.push({ ...x, id: nextId(d.exercises), date, note: '', sets: x.sets.map((s) => ({ ...s, done: false })) })
  })

  return (
    <>
      <WeekStrip date={date} onPick={setDate} describe={(k) => getDay(data, k).focus.join(' and ') || 'nothing planned'}
        mark={(k) => getDay(data, k).focus.slice(0, 3).map((m) => <i key={m} style={{ background: colorOf(m) }} />)} />

      {!day.focus.length && !editing ? (
        <section>
          <h2>What are you training?</h2>
          <div className="splits">
            {SPLITS.map((f) => (
              <button key={f.join()} onClick={() => saveDay({ focus: f })}>
                <span className="bars">{f.map((m) => <i key={m} style={{ background: colorOf(m) }} />)}</span>{f.join(' + ')}
              </button>
            ))}
          </div>
          <button className="btn wide" onClick={() => setEditing(true)}>Pick muscles yourself</button>
        </section>
      ) : (
        <section>
          <div className="top-row">
            <h2 className="focus">{day.focus.map((m) => <span key={m}><i style={{ background: colorOf(m) }} />{m}</span>)}{!day.focus.length && 'Pick muscles'}</h2>
            <button className="btn small" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Change'}</button>
          </div>
          {editing && (
            <div className="chips">
              {Object.keys(MUSCLES).filter((m) => m !== 'Warm-up').map((m) => (
                <button key={m} aria-pressed={day.focus.includes(m)} onClick={() => toggle(m)}><i style={{ background: colorOf(m) }} />{m}</button>
              ))}
            </div>
          )}
          {!!sets.length && <p className="muted">{done} of {sets.length} sets done{volume(list) > 0 && `, ${volume(list).toLocaleString()} kg lifted`}</p>}
        </section>
      )}

      {rest && !list.length && <section className="empty"><Moon /><h2>Rest day</h2><p className="muted">Nothing to log. Steps and a note still count below.</p></section>}

      {list.map((x) => {
        const prev = lastTime(data, x.name, date), cardio = x.muscle === 'Cardio'
        return (
          <section key={x.id} className="ex" style={{ borderLeftColor: colorOf(x.muscle) }}>
            <div className="top-row">
              <div><h3>{x.name}</h3><p className="muted">{prev ? `Last time (${fmt(prev.date, { day: 'numeric', month: 'short' })}): ${setText(prev)}` : x.muscle}</p></div>
              <button className="icon" aria-label={`Delete ${x.name}`} onClick={() => { if (!x.sets.some((s) => s.done) || confirm(`Delete ${x.name} and its sets?`)) update((d) => { d.exercises = d.exercises.filter((o) => o.id !== x.id) }) }}><Trash2 /></button>
            </div>
            {x.sets.map((s, i) => (
              <div key={i} className={`set ${s.done ? 'done' : ''}`}>
                <span className="muted">{i + 1}</span>
                {!cardio && <label><Num label={`Set ${i + 1} weight in kg`} value={s.weight} onChange={(n) => setEx(x.id, (e) => { e.sets[i].weight = n })} /><em>kg</em></label>}
                <label><Num label={`Set ${i + 1} ${cardio ? 'minutes' : 'reps'}`} value={s.reps} onChange={(n) => setEx(x.id, (e) => { e.sets[i].reps = Math.round(n) })} /><em>{cardio ? 'min' : 'reps'}</em></label>
                <button className="icon" aria-label={`Remove set ${i + 1}`} onClick={() => setEx(x.id, (e) => { e.sets.splice(i, 1) })}><X /></button>
                <button className="tick" aria-label={`Set ${i + 1} done`} aria-pressed={s.done} onClick={() => setEx(x.id, (e) => { e.sets[i].done = !e.sets[i].done })}><Check /></button>
              </div>
            ))}
            <button className="btn small" onClick={() => setEx(x.id, (e) => { const l = e.sets.at(-1); e.sets.push({ reps: l?.reps ?? 10, weight: l?.weight ?? 0, done: false }) })}><Plus />Add set</button>
          </section>
        )
      })}

      {!rest && (
        <div className="stack">
          {!list.length && same && <button className="btn wide" onClick={repeat}><RotateCcw />Repeat {fmt(same, { weekday: 'long', day: 'numeric', month: 'short' })}</button>}
          <button className="btn primary wide" onClick={() => picker.current?.showModal()}><Plus />Add exercise</button>
        </div>
      )}

      <section>
        <div className="fields">
          {!rest && <Field label="Duration" unit="min"><Num label="Duration in minutes" value={day.duration_min} onChange={(n) => saveDay({ duration_min: Math.round(n) })} /></Field>}
          <Field label="Steps"><Num label="Steps" value={day.steps} onChange={(n) => saveDay({ steps: Math.round(n) })} /></Field>
        </div>
        <textarea rows={2} aria-label="Note" placeholder="How did it go?" value={day.note} onChange={(e) => saveDay({ note: e.target.value })} />
      </section>

      <Picker ref={picker} data={data} focus={day.focus} onAdd={add} />
    </>
  )
}

function Picker({ ref, data, focus, onAdd }: { ref: React.RefObject<HTMLDialogElement | null>; data: Data; focus: string[]; onAdd: (name: string, muscle: string) => void }) {
  const [q, setQ] = useState('')
  const [group, setGroup] = useState('')
  const close = () => { ref.current?.close(); setQ('') }
  const pick = (n: string, m: string) => { onAdd(n, m); close() }
  const groups = Object.keys(MUSCLES).filter((m) => m !== 'Rest').sort((a, b) => +focus.includes(b) - +focus.includes(a))
  const names = (m: string) => [...new Set([...MUSCLES[m].ex, ...data.exercises.filter((x) => x.muscle === m).map((x) => x.name)])]
  const term = q.trim().toLowerCase()
  const shown = groups.map((m) => [m, names(m).filter((n) => n.toLowerCase().includes(term))] as const).filter(([, l]) => l.length)
  const exact = groups.some((m) => names(m).some((n) => n.toLowerCase() === term))
  const target = group || groups[0]
  return (
    <dialog ref={ref} aria-label="Add exercise" onClose={() => setQ('')} onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <div className="sheet">
        <div className="row"><input type="search" aria-label="Search or name an exercise" placeholder="Search or type a new one" value={q} onChange={(e) => setQ(e.target.value)} /><button className="icon" aria-label="Close" onClick={close}><X /></button></div>
        {term && !exact && (
          <div className="row custom">
            <select aria-label="Muscle for the new exercise" value={target} onChange={(e) => setGroup(e.target.value)}>{groups.map((m) => <option key={m}>{m}</option>)}</select>
            <button className="btn primary" onClick={() => pick(q.trim(), target)}><Plus />Add “{q.trim()}”</button>
          </div>
        )}
        <div className="scroll">
          {shown.map(([m, l]) => (
            <div key={m}>
              <h3 className="focus"><span><i style={{ background: colorOf(m) }} />{m}</span></h3>
              <div className="chips">{l.map((n) => <button key={n} onClick={() => pick(n, m)}>{n}</button>)}</div>
            </div>
          ))}
        </div>
      </div>
    </dialog>
  )
}
