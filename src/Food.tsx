import { Bookmark, BookmarkCheck, GlassWater, Minus, Plus, TriangleAlert, X } from 'lucide-react'
import { useState } from 'react'
import { lookup, sameName, total, type CustomFood, type Item, type Macros } from './foods'
import { ensureBody, ensureDay, estimate, exercisesOn, getDay, nextId, weekOf, type Data, type Meal } from './gym'
import type { Update } from './store'
import { Field, Num, WeekStrip } from './ui'

const KEYS = ['calories', 'protein', 'carbs', 'fat'] as const
const ZERO: Macros = { calories: 0, protein: 0, carbs: 0, fat: 0 }

export default function Food({ data, date, setDate, update }: { data: Data; date: string; setDate: (k: string) => void; update: Update }) {
  const [text, setText] = useState('')
  const [typed, setTyped] = useState<Macros | null>(null) // numbers entered by hand win over calculated ones
  const [teach, setTeach] = useState<Item | null>(null)
  const items = lookup(text, data.foods), known = items.some((i) => i.macros), sums = total(items)
  const form = typed ?? sums
  const clear = () => { setText(''); setTyped(null); setTeach(null) }
  const day = getDay(data, date), meals = data.meals.filter((m) => m.date === date)
  const body = data.body.find((b) => b.date === date)
  const { calorie_goal: goal, protein_goal, weight_kg } = data.settings
  const sum = (k: 'protein' | 'carbs' | 'fat') => Math.round(meals.reduce((a, m) => a + m[k], 0))
  const guess = estimate(day, exercisesOn(data, date), weight_kg), burned = day.calories_burned || guess
  const left = goal - day.calories_in
  const saved = data.savedMeals ?? [], isSaved = (n: string) => saved.some((s) => sameName(s.name, n))
  const recent = [...new Map(data.meals.map((m) => [m.name.toLowerCase(), m])).values()].filter((m) => !isSaved(m.name)).sort((a, b) => b.id - a.id).slice(0, 8)
  const [naming, setNaming] = useState<{ meal: Meal; name: string } | null>(null)
  // average over the days of this week that have meals logged
  const logged = weekOf(date).filter((k) => data.meals.some((m) => m.date === k))
  const week = data.meals.filter((m) => logged.includes(m.date)), avg = (k: 'calories' | 'protein') => Math.round(week.reduce((a, m) => a + m[k], 0) / (logged.length || 1))
  const keep = () => {
    if (!naming?.name.trim()) return
    const { meal: m, name } = naming
    update((d) => { d.savedMeals = [...(d.savedMeals ?? []).filter((s) => !sameName(s.name, name)), { id: nextId(d.savedMeals ?? []), name: name.trim(), calories: m.calories, protein: m.protein, carbs: m.carbs, fat: m.fat }] })
    setNaming(null)
  }

  // calories_in on the day is always the total of its meals: that's the number DayOS stores
  const change = (fn: (d: Data) => void) => update((d) => {
    fn(d)
    ensureDay(d, date).calories_in = Math.round(d.meals.filter((m) => m.date === date).reduce((a, m) => a + m.calories, 0))
  })
  const add = ({ name, calories, protein, carbs, fat }: Omit<Meal, 'id' | 'date'>) => change((d) => { d.meals.push({ id: nextId(d.meals), date, name: name.trim() || 'Meal', calories, protein, carbs, fat }) })
  const water = (n: number) => update((d) => { const b = ensureBody(d, date); b.water_ml = Math.max(0, b.water_ml + n) })
  const weigh = (n: number) => update((d) => {
    ensureBody(d, date).weight_kg = n
    const latest = d.body.filter((b) => b.weight_kg >= 30).at(-1)
    if (latest) d.settings.weight_kg = latest.weight_kg
  })

  return (
    <>
      <WeekStrip date={date} onPick={setDate} mark={(k) => getDay(data, k).calories_in || ''} describe={(k) => `${getDay(data, k).calories_in} kcal eaten`} />

      <section>
        <p className="big"><b>{day.calories_in.toLocaleString()}</b> <span className="muted">of {goal.toLocaleString()} kcal</span></p>
        <div className="meter"><i style={{ width: `${goal ? Math.min(100, (day.calories_in / goal) * 100) : 0}%` }} /></div>
        <p className="muted">{left >= 0 ? `${left.toLocaleString()} kcal left` : `${(-left).toLocaleString()} kcal over`}. Net {(day.calories_in - burned).toLocaleString()} after {burned.toLocaleString()} burned.</p>
        <dl className="stats">
          <div><dt>Protein</dt><dd>{sum('protein')} <small>of {protein_goal} g</small></dd></div>
          <div><dt>Carbs</dt><dd>{sum('carbs')} <small>g</small></dd></div>
          <div><dt>Fat</dt><dd>{sum('fat')} <small>g</small></dd></div>
        </dl>
        {logged.length >= 2 && <p className="muted">This week, {logged.length} days logged: on average <b className="ink">{avg('calories').toLocaleString()} kcal</b> and <b className="ink">{avg('protein')} g protein</b> a day.</p>}
      </section>

      <section>
        <h2>Meals</h2>
        {meals.length > 0 && (
          <ul className="list">
            {meals.map((m) => (
              <li key={m.id}><div><b>{m.name}</b><p className="muted">P {m.protein} · C {m.carbs} · F {m.fat}</p></div>
                <span className="row"><b>{m.calories}</b>{isSaved(m.name)
                  ? <span className="icon" role="img" aria-label={`${m.name} is a saved meal`}><BookmarkCheck /></span>
                  : <button className="icon" aria-label={`Save ${m.name} as a meal`} onClick={() => setNaming({ meal: m, name: m.name })}><Bookmark /></button>}<button className="icon" aria-label={`Delete ${m.name}`} onClick={() => change((d) => { d.meals = d.meals.filter((o) => o.id !== m.id) })}><X /></button></span></li>
            ))}
          </ul>
        )}
        {naming && (
          <div className="teach" role="group" aria-label="Save as a meal">
            <h3>Save as a meal</h3>
            <input aria-label="Meal name" value={naming.name} onChange={(e) => setNaming({ ...naming, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') keep() }} />
            <p className="muted">{naming.meal.calories} kcal · P {naming.meal.protein} · C {naming.meal.carbs} · F {naming.meal.fat}</p>
            <div className="row"><button className="btn small primary" disabled={!naming.name.trim()} onClick={keep}>Save</button><button className="btn small" onClick={() => setNaming(null)}>Cancel</button></div>
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); if (!known && !form.calories) return; add({ name: text, ...form }); clear() }}>
          <div className="stack">
            <input aria-label="What did you eat" placeholder="2 eggs, 150g rice, 1 banana" autoComplete="off" value={text}
              onChange={(e) => { setText(e.target.value); setTeach(null); if (!e.target.value) setTyped(null) }} />
            {!text && <p className="muted">Type foods with amounts and the numbers fill in. You can also enter them yourself.</p>}
          </div>
          {items.length > 0 && (
            <ul className="list found" aria-label="Foods found">
              {items.map((i, n) => (
                <li key={n}>
                  <div>
                    <b>{i.food ?? i.text}</b> {i.amount && <span className="muted">{i.amount}</span>}
                    {i.problem ? <p className="warn"><TriangleAlert />{i.problem}. Not counted.</p> : i.close && <p className="warn"><TriangleAlert />Closest match for “{i.text}”</p>}
                  </div>
                  <span className="row">
                    {i.macros && <b>{i.macros.calories}</b>}
                    {(i.problem || i.close || i.custom) && <button type="button" className="btn small" onClick={() => setTeach(i)}>{i.custom && !i.close ? 'Edit' : 'Add food'}</button>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {teach && <Teach key={teach.query} item={teach} onClose={() => setTeach(null)} onSave={(f) => {
            update((d) => { d.foods = [...(d.foods ?? []).filter((o) => !sameName(o.name, f.name)), f] })
            setTeach(null)
          }} />}
          <div className="fields four">
            {KEYS.map((k) => (
              <Field key={k} label={k === 'calories' ? 'kcal' : `${k[0].toUpperCase()}${k.slice(1)} g`}><Num label={k} value={form[k]} onChange={(n) => setTyped({ ...form, [k]: n })} /></Field>
            ))}
          </div>
          {typed && known && <button type="button" className="btn small" onClick={() => setTyped(null)}>Use calculated numbers ({sums.calories} kcal)</button>}
          <button className="btn primary wide" disabled={!known && !form.calories}><Plus />Add meal</button>
        </form>
        {saved.length > 0 && <><p className="muted">Saved meals</p><div className="chips">{saved.map((s) => (
          <span key={s.id} className="pair"><button onClick={() => add(s)}>{s.name} <span className="muted">{s.calories}</span></button><button aria-label={`Remove saved meal ${s.name}`} onClick={() => { if (confirm(`Remove “${s.name}” from saved meals? Meals already logged stay.`)) update((d) => { d.savedMeals = d.savedMeals?.filter((o) => o.id !== s.id) }) }}><X /></button></span>
        ))}</div></>}
        {recent.length > 0 && <><p className="muted">Add again</p><div className="chips">{recent.map((m) => <button key={m.id} onClick={() => add(m)}>{m.name} <span className="muted">{m.calories}</span></button>)}</div></>}
      </section>

      <section>
        <h2>Body</h2>
        <div className="top-row water">
          <span className="row"><GlassWater /><b>{((body?.water_ml ?? 0) / 1000).toFixed(2)} L</b></span>
          <span className="row"><button className="icon" aria-label="Remove 250 ml water" onClick={() => water(-250)}><Minus /></button><button className="btn small" onClick={() => water(250)}><Plus />250 ml</button></span>
        </div>
        <div className="fields">
          <Field label="Weight" unit="kg"><Num label="Body weight in kg" value={body?.weight_kg ?? 0} placeholder={String(weight_kg)} onChange={weigh} /></Field>
          <Field label="Burned" unit="kcal"><Num label="Calories burned" value={day.calories_burned} placeholder={`~${guess}`} onChange={(n) => update((d) => { ensureDay(d, date).calories_burned = Math.round(n) })} /></Field>
        </div>
        <p className="muted">Leave Burned empty to use the estimate from your sets, minutes and steps.</p>
      </section>

      <section>
        <h2>Daily goals</h2>
        <div className="fields">
          <Field label="Calories" unit="kcal"><Num label="Calorie goal" value={goal} onChange={(n) => update((d) => { d.settings.calorie_goal = Math.round(n) })} /></Field>
          <Field label="Protein" unit="g"><Num label="Protein goal" value={protein_goal} onChange={(n) => update((d) => { d.settings.protein_goal = Math.round(n) })} /></Field>
        </div>
      </section>
    </>
  )
}

/** Save a food's numbers so it's recognised from then on. */
function Teach({ item, onSave, onClose }: { item: Item; onSave: (f: CustomFood) => void; onClose: () => void }) {
  const old = item.close ? undefined : item.custom
  const [per, setPer] = useState<CustomFood['per']>(old?.per ?? '100g')
  const [m, setM] = useState<Macros>(old ? { calories: old.calories, protein: old.protein, carbs: old.carbs, fat: old.fat } : ZERO)
  const save = () => { if (m.calories) onSave({ name: old?.name ?? item.query, per, ...m }) }
  return (
    // inside the meal form, so Enter must save the food and not the meal
    <div className="teach" role="group" aria-label={`Numbers for ${item.query}`} onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) { e.preventDefault(); save() } }}>
      <h3>Numbers for “{old?.name ?? item.query}”</h3>
      <div className="chips">
        <button type="button" aria-pressed={per === '100g'} onClick={() => setPer('100g')}>Per 100 g</button>
        <button type="button" aria-pressed={per === 'piece'} onClick={() => setPer('piece')}>Per piece or serving</button>
      </div>
      <div className="fields four">
        {KEYS.map((k) => <Field key={k} label={k === 'calories' ? 'kcal' : `${k[0].toUpperCase()}${k.slice(1)} g`}><Num label={`Food ${k}`} value={m[k]} onChange={(n) => setM({ ...m, [k]: n })} /></Field>)}
      </div>
      <div className="row"><button type="button" className="btn small primary" disabled={!m.calories} onClick={save}>Save food</button><button type="button" className="btn small" onClick={onClose}>Cancel</button></div>
    </div>
  )
}
