import { Check, GripVertical, Moon, Pencil, Plus, RotateCcw, Trash2, Trophy, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { MUSCLES, SPLITS, colorOf, daysBetween, key, lastTrained, ensureDay, exercisesOn, fmt, getDay, lastSame, lastTime, listKey, nextId, records, setText, suggest, volume, type Data, type Exercise, type GymDay } from './gym'
import type { Update } from './store'
import { Field, Num, WeekStrip } from './ui'
import { useReorder } from './useReorder'

interface Props { data: Data; date: string; setDate: (k: string) => void; update: Update }

export default function Workout({ data, date, setDate, update }: Props) {
  const day = getDay(data, date), list = exercisesOn(data, date)
  const rest = day.focus.includes('Rest')
  const [editing, setEditing] = useState(false)
  const [editId, setEditId] = useState(0) // the card being edited
  const [cheer, setCheer] = useState('') // a new record, shown for a moment
  useEffect(() => { if (!cheer) return; const t = setTimeout(() => setCheer(''), 3500); return () => clearTimeout(t) }, [cheer])
  const tick = (x: Exercise, i: number) => {
    const next = { ...x, sets: x.sets.map((s, j) => (j === i ? { ...s, done: !s.done } : s)) }
    const best = next.sets[i].done && records(data, next).find((r) => r.set === i)
    if (best) setCheer(best.text)
    setEx(x.id, (e) => { e.sets[i].done = !e.sets[i].done })
  }
  const { card, handle } = useReorder(list.map((x) => x.id), (ids) => update((d) => { for (const x of d.exercises) if (ids.includes(x.id)) x.order = ids.indexOf(x.id) }))
  const picker = useRef<HTMLDialogElement>(null)
  const same = lastSame(data, day)
  const today = key(new Date())
  // muscles not trained for a week or more, longest first; only on today, before anything is picked
  const due = date === today && !day.focus.length ? Object.entries(lastTrained(data, today)).map(([m, d]) => [m, daysBetween(d, today)] as const).filter(([, n]) => n >= 7).sort((a, b) => b[1] - a[1]).slice(0, 3) : []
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
    d.hidden = d.hidden?.filter((k) => k !== listKey(name, muscle))
    addFocus(d, muscle)
  })
  const addFocus = (d: Data, muscle: string) => {
    const g = ensureDay(d, date)
    if (muscle !== 'Warm-up' && !g.focus.includes(muscle)) g.focus = [...g.focus.filter((f) => f !== 'Rest'), muscle]
  }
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
          {due.length > 0 && (
            <div className="stack">
              <p className="muted">Not trained lately</p>
              <div className="chips">
                {due.map(([m, n]) => <button key={m} onClick={() => saveDay({ focus: [m] })}><i style={{ background: colorOf(m) }} />{m}<span className="muted">{n} days</span></button>)}
              </div>
            </div>
          )}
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
        const tip = suggest(data, x), best = records(data, x), started = x.sets.some((s) => s.done)
        // the suggestion is in use once a set carries the new weight, or every set has more reps than last time
        const used = tip?.to !== undefined ? x.sets.some((s) => s.weight >= tip.to!) : tip?.moreReps ? x.sets.every((s, i) => s.reps > (prev?.sets[i]?.reps ?? Infinity)) : true
        const use = () => setEx(x.id, (e) => {
          if (tip?.to !== undefined) e.sets.forEach((s) => { if (!s.done && s.weight === tip.from) s.weight = tip.to! })
          else e.sets.forEach((s) => { if (!s.done) s.reps += 1 })
        })
        return (
          <section key={x.id} className="ex" {...card(x.id)} style={{ ...card(x.id).style, borderLeftColor: colorOf(x.muscle) }}>
            <div className="ex-head">
              {list.length > 1 && <button className="icon grip" aria-label={`Move ${x.name}. Drag, or use the up and down arrow keys`} {...handle(x.id)}><GripVertical /></button>}
              <div className="grow"><h3>{x.name}</h3><p className="muted">{prev ? `Last time (${fmt(prev.date, { day: 'numeric', month: 'short' })}): ${setText(prev)}` : x.muscle}</p></div>
              <button className="icon" aria-label={`Edit ${x.name}`} aria-expanded={editId === x.id} onClick={() => setEditId(editId === x.id ? 0 : x.id)}><Pencil /></button>
              <button className="icon" aria-label={`Delete ${x.name}`} onClick={() => { if (!x.sets.some((s) => s.done) || confirm(`Delete ${x.name} and its sets?`)) update((d) => { d.exercises = d.exercises.filter((o) => o.id !== x.id) }) }}><Trash2 /></button>
            </div>
            {tip && !started && ( // once you start, the sets speak for themselves
              <div className="hint">
                <p>{tip.text}</p>
                {!used && !started && <button className="btn small" onClick={use}>Use</button>}
              </div>
            )}
            {best.map((b) => <p key={b.set} className="best"><Trophy />{b.text}</p>)}
            {editId === x.id && <ExerciseForm name={x.name} muscle={x.muscle} hint="Changes this day only." onClose={() => setEditId(0)} onSave={(name, muscle) => {
              update((d) => { const o = d.exercises.find((e) => e.id === x.id); if (o) { Object.assign(o, { name, muscle }); addFocus(d, muscle) } })
              setEditId(0)
            }} />}
            {x.sets.map((s, i) => (
              <div key={i} className={`set ${s.done ? 'done' : ''}`}>
                {best.some((b) => b.set === i) ? <span className="best" role="img" aria-label={`Set ${i + 1}, new best`}><Trophy /></span> : <span className="muted">{i + 1}</span>}
                {!cardio && <label><Num label={`Set ${i + 1} weight in kg`} value={s.weight} onChange={(n) => setEx(x.id, (e) => { e.sets[i].weight = n })} /><em>kg</em></label>}
                <label><Num label={`Set ${i + 1} ${cardio ? 'minutes' : 'reps'}`} value={s.reps} onChange={(n) => setEx(x.id, (e) => { e.sets[i].reps = Math.round(n) })} /><em>{cardio ? 'min' : 'reps'}</em></label>
                <button className="icon" aria-label={`Remove set ${i + 1}`} onClick={() => setEx(x.id, (e) => { e.sets.splice(i, 1) })}><X /></button>
                <button className="tick" aria-label={`Set ${i + 1} done`} aria-pressed={s.done} onClick={() => tick(x, i)}><Check /></button>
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

      {cheer && <div className="float" role="status"><span className="cheer"><Trophy />{cheer}</span></div>}
      <Picker ref={picker} data={data} focus={day.focus} onAdd={add} update={update} />
    </>
  )
}

const GROUPS = Object.keys(MUSCLES).filter((m) => m !== 'Rest')

function ExerciseForm({ name, muscle, hint, onSave, onRemove, onClose }: { name: string; muscle: string; hint: string; onSave: (name: string, muscle: string) => void; onRemove?: () => void; onClose: () => void }) {
  const [n, setN] = useState(name)
  const [m, setM] = useState(muscle)
  return (
    <form className="teach" aria-label={`Edit ${name}`} onSubmit={(e) => { e.preventDefault(); if (n.trim()) onSave(n.trim(), m) }}>
      <input aria-label="Exercise name" value={n} onChange={(e) => setN(e.target.value)} />
      <select aria-label="Muscle" value={m} onChange={(e) => setM(e.target.value)}>{GROUPS.map((g) => <option key={g}>{g}</option>)}</select>
      <p className="muted">{hint}</p>
      <div className="row wrap">
        <button className="btn small primary" disabled={!n.trim()}>Save</button>
        <button type="button" className="btn small" onClick={onClose}>Cancel</button>
        {onRemove && <button type="button" className="btn small" onClick={onRemove}><Trash2 />Remove from list</button>}
      </div>
    </form>
  )
}

function Picker({ ref, data, focus, onAdd, update }: { ref: React.RefObject<HTMLDialogElement | null>; data: Data; focus: string[]; onAdd: (name: string, muscle: string) => void; update: Update }) {
  const [q, setQ] = useState('')
  const [group, setGroup] = useState('')
  const [edit, setEdit] = useState<{ name: string; muscle: string } | null>(null)
  const reset = () => { setQ(''); setEdit(null) }
  const close = () => { ref.current?.close(); reset() }
  const pick = (n: string, m: string) => { onAdd(n, m); close() }
  const groups = [...GROUPS].sort((a, b) => +focus.includes(b) - +focus.includes(a))
  const own = (m: string) => [...new Set(data.exercises.filter((x) => x.muscle === m && !MUSCLES[m].ex.includes(x.name) && !data.hidden?.includes(listKey(x.name, m))).map((x) => x.name))]
  const names = (m: string) => [...MUSCLES[m].ex, ...own(m)]
  const term = q.trim().toLowerCase()
  const shown = groups.map((m) => [m, names(m).filter((n) => n.toLowerCase().includes(term))] as const).filter(([, l]) => l.length)
  const exact = groups.some((m) => names(m).some((n) => n.toLowerCase() === term))
  const target = group || groups[0]
  // every logged entry is renamed too, so "last time" keeps working
  const rename = (name: string, muscle: string) => {
    update((d) => {
      const old = listKey(edit!.name, edit!.muscle)
      for (const x of d.exercises) if (listKey(x.name, x.muscle) === old) Object.assign(x, { name, muscle })
      d.hidden = d.hidden?.filter((k) => k !== listKey(name, muscle))
    })
    setEdit(null)
  }
  const remove = () => {
    update((d) => { d.hidden = [...(d.hidden ?? []), listKey(edit!.name, edit!.muscle)] })
    setEdit(null)
  }
  return (
    <dialog ref={ref} aria-label="Add exercise" onClose={reset} onClick={(e) => { if (e.target === e.currentTarget) close() }}>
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
              <div className="chips">
                {l.map((n) => own(m).includes(n) ? (
                  <span key={n} className="pair"><button onClick={() => pick(n, m)}>{n}</button><button aria-label={`Edit or remove ${n}`} onClick={() => setEdit({ name: n, muscle: m })}><Pencil /></button></span>
                ) : <button key={n} onClick={() => pick(n, m)}>{n}</button>)}
              </div>
              {edit?.muscle === m && l.includes(edit.name) && <ExerciseForm key={edit.name} {...edit} hint="Saving renames it in past workouts too. Removing only takes it off this list; past workouts keep it." onSave={rename} onRemove={remove} onClose={() => setEdit(null)} />}
            </div>
          ))}
        </div>
      </div>
    </dialog>
  )
}
