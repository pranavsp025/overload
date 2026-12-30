import { Bookmark, BookmarkCheck, GlassWater, Minus, Plus, ScanBarcode, Search, TriangleAlert, X } from 'lucide-react'
import Barcode from './Barcode'
import { useEffect, useRef, useState } from 'react'
import { lookup, sameName, total, type CustomFood, type Item, type Macros } from './foods'
import { ensureBody, ensureDay, estimate, exercisesOn, getDay, key, nextId, weekOf, type Data, type Meal } from './gym'
import { searchFoods, type Product } from './online'
import type { Update } from './store'
import { Field, Num, WeekStrip } from './ui'

const KEYS = ['calories', 'protein', 'carbs', 'fat'] as const
const r2 = (n: number) => Math.round(n * 100) / 100
const r1 = (n: number) => +n.toFixed(1)
const times = (n: number) => `×${+n.toFixed(2)}`
/** One serving of a logged meal. */
const per = (m: Meal): Macros => { const n = m.servings ?? 1; return { calories: m.calories / n, protein: m.protein / n, carbs: m.carbs / n, fat: m.fat / n } }
const sameFood = (a: Macros, b: Macros) => Math.abs(a.calories - b.calories) < 1 && KEYS.every((k) => Math.abs(a[k] - b[k]) < 0.5)
const scale = (m: Meal, n: number) => { const p = per(m); m.servings = n; for (const k of KEYS) m[k] = r2(p[k] * n) }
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
  const [amount, setAmount] = useState(0) // the meal whose amount is open
  const recent = [...new Map(data.meals.map((m) => [m.name.toLowerCase(), m])).values()].filter((m) => !isSaved(m.name)).sort((a, b) => b.id - a.id).slice(0, 8)
  const [naming, setNaming] = useState<{ meal: Meal; name: string } | null>(null)
  // average over the days of this week that have meals logged
  const logged = weekOf(date).filter((k) => data.meals.some((m) => m.date === k))
  const week = data.meals.filter((m) => logged.includes(m.date)), avg = (k: 'calories' | 'protein') => Math.round(week.reduce((a, m) => a + m[k], 0) / (logged.length || 1))
  const keep = () => {
    if (!naming?.name.trim()) return
    const { meal: m, name } = naming
    update((d) => { d.savedMeals = [...(d.savedMeals ?? []).filter((s) => !sameName(s.name, name)), { id: nextId(d.savedMeals ?? []), name: name.trim(), calories: r2(m.calories), protein: r2(m.protein), carbs: r2(m.carbs), fat: r2(m.fat) }] })
    setNaming(null)
  }

  // calories_in on the day is always the total of its meals: that's the number DayOS stores
  const change = (fn: (d: Data) => void) => update((d) => {
    fn(d)
    ensureDay(d, date).calories_in = Math.round(d.meals.filter((m) => m.date === date).reduce((a, m) => a + m.calories, 0))
  })
  /** Log n servings (1 by default). The same food already logged today gets more servings instead of a second row. */
  const add = (food: Macros & { name: string }, n = 1) => change((d) => {
    const name = food.name.trim() || 'Meal'
    const same = d.meals.find((m) => m.date === date && sameName(m.name, name) && sameFood(per(m), food))
    if (same) return scale(same, (same.servings ?? 1) + n)
    const m: Meal = { id: nextId(d.meals), date, name, calories: r2(food.calories), protein: r2(food.protein), carbs: r2(food.carbs), fat: r2(food.fat), servings: 1 }
    if (n !== 1) scale(m, n)
    d.meals.push(m)
  })
  const [scanning, setScanning] = useState(false)
  const resize = (id: number, n: number) => { if (n > 0) change((d) => { const m = d.meals.find((o) => o.id === id); if (m) scale(m, n) }) }
  const open = meals.find((m) => m.id === amount)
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
        {goal > 0 && logged.length > 0 && <Budget data={data} date={date} goal={goal} />}
        {logged.length >= 2 && <p className="muted">This week, {logged.length} days logged: on average <b className="ink">{avg('calories').toLocaleString()} kcal</b> and <b className="ink">{avg('protein')} g protein</b> a day.</p>}
      </section>

      <section>
        <h2>Meals</h2>
        {meals.length > 0 && (
          <ul className="list">
            {meals.map((m) => (
              <li key={m.id}><div><b>{m.name}</b><p className="muted">P {r1(m.protein)} · C {r1(m.carbs)} · F {r1(m.fat)}</p></div>
                <span className="row meal-actions"><button className={`qty${(m.servings ?? 1) !== 1 ? ' on' : ''}`} aria-label={`Amount of ${m.name}: ${times(m.servings ?? 1)}`} aria-expanded={amount === m.id} onClick={() => setAmount(amount === m.id ? 0 : m.id)}>{times(m.servings ?? 1)}</button><b>{Math.round(m.calories)}</b>{isSaved(m.name)
                  ? <span className="icon" role="img" aria-label={`${m.name} is a saved meal`}><BookmarkCheck /></span>
                  : <button className="icon" aria-label={`Save ${m.name} as a meal`} onClick={() => setNaming({ meal: m, name: (m.servings ?? 1) !== 1 ? `${m.name} ${times(m.servings!)}` : m.name })}><Bookmark /></button>}<button className="icon" aria-label={`Delete ${m.name}`} onClick={() => change((d) => { d.meals = d.meals.filter((o) => o.id !== m.id) })}><X /></button></span></li>
            ))}
          </ul>
        )}
        {open && (
          <div className="teach" role="group" aria-label={`Amount of ${open.name}`}>
            <h3>How much {open.name}?</h3>
            <div className="row stepper">
              <button className="icon boxed" aria-label="Less" disabled={(open.servings ?? 1) <= 0.5} onClick={() => resize(open.id, Math.max(0.5, (open.servings ?? 1) - 0.5))}><Minus /></button>
              <Num label="Servings" value={open.servings ?? 1} onChange={(n) => resize(open.id, n)} />
              <button className="icon boxed" aria-label="More" onClick={() => resize(open.id, (open.servings ?? 1) + 0.5)}><Plus /></button>
            </div>
            <div className="chips" role="group" aria-label="Quick amounts">
              {[0.5, 1, 1.5, 2, 3].map((v) => <button key={v} aria-pressed={(open.servings ?? 1) === v} onClick={() => resize(open.id, v)}>{times(v)}</button>)}
            </div>
            <p className="muted">{Math.round(open.calories)} kcal · P {r1(open.protein)} · C {r1(open.carbs)} · F {r1(open.fat)}</p>
            <button className="btn small primary" onClick={() => setAmount(0)}>Done</button>
          </div>
        )}
        {naming && (
          <div className="teach" role="group" aria-label="Save as a meal">
            <h3>Save as a meal</h3>
            <input aria-label="Meal name" value={naming.name} onChange={(e) => setNaming({ ...naming, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') keep() }} />
            <p className="muted">{Math.round(naming.meal.calories)} kcal · P {r1(naming.meal.protein)} · C {r1(naming.meal.carbs)} · F {r1(naming.meal.fat)}</p>
            <div className="row"><button className="btn small primary" disabled={!naming.name.trim()} onClick={keep}>Save</button><button className="btn small" onClick={() => setNaming(null)}>Cancel</button></div>
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); if (!known && !form.calories) return; add({ name: text, ...form }); clear() }}>
          <div className="stack">
            <div className="row eat">
              <input aria-label="What did you eat" placeholder="2 eggs, 150g rice, 1 banana" autoComplete="off" value={text}
                onChange={(e) => { setText(e.target.value); setTeach(null); if (!e.target.value) setTyped(null) }} />
              <button type="button" className="icon boxed" aria-label="Scan a barcode" aria-expanded={scanning} onClick={() => setScanning(!scanning)}><ScanBarcode /></button>
            </div>
            {scanning && <Barcode foods={data.foods ?? []} onClose={() => setScanning(false)} onAdd={add}
              onSave={(f) => update((d) => { d.foods = [...(d.foods ?? []).filter((o) => !sameName(o.name, f.name) && o.code !== f.code), f] })} />}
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
        {recent.length > 0 && <><p className="muted">Add again</p><div className="chips">{recent.map((m) => <button key={m.id} onClick={() => add({ name: m.name, ...per(m) })}>{m.name} <span className="muted">{Math.round(per(m).calories)}</span></button>)}</div></>}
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
      <Online query={item.query} onPick={(macros, by) => { setM(macros); setPer(by) }} />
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

const line = (m: Macros) => `${m.calories} kcal · P ${m.protein} · C ${m.carbs} · F ${m.fat}`

/** Looks a food up on Open Food Facts, products sold in India first, and fills in the numbers from the one you pick. */
function Online({ query, onPick }: { query: string; onPick: (m: Macros, per: CustomFood['per']) => void }) {
  const [q, setQ] = useState(query)
  const [state, setState] = useState<{ busy?: boolean; error?: string; list?: Product[] }>({})
  const [picked, setPicked] = useState<{ name: string; by: string } | null>(null)
  const stop = useRef<AbortController | null>(null)
  useEffect(() => () => stop.current?.abort(), [])
  const run = async () => {
    if (!q.trim()) return
    if (!navigator.onLine) return setState({ error: "You're offline. Searching needs the internet." })
    stop.current?.abort()
    const ctl = (stop.current = new AbortController())
    setState({ busy: true }); setPicked(null)
    try { setState({ list: await searchFoods(q, ctl.signal) }) } catch (e) {
      if (ctl.signal.aborted) return
      setState({ error: e instanceof TypeError ? "Couldn't reach Open Food Facts. Check the connection and try again." : (e as Error).message })
    }
  }
  const use = (p: Product, by: CustomFood['per']) => {
    onPick(by === '100g' ? p.per100 : p.serving!.macros, by)
    setPicked({ name: p.brand && !p.name.toLowerCase().includes(p.brand.split(',')[0].toLowerCase()) ? `${p.brand.split(',')[0]} ${p.name}` : p.name, by: by === '100g' ? 'per 100 g' : `per serving (${p.serving!.label})` })
  }
  return (
    <div className="online">
      <div className="row search">
        <input aria-label="Search online for" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search"
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); run() } }} />
        <button type="button" className="btn small" aria-label="Search online" disabled={state.busy || !q.trim()} onClick={run}><Search />Search</button>
      </div>
      {state.busy && <p className="muted" role="status">Searching Open Food Facts…</p>}
      {state.error && <p className="warn" role="status"><TriangleAlert />{state.error}</p>}
      {picked ? <p className="muted" role="status">Using {picked.name}, {picked.by}. Check the numbers below, then save. <button type="button" className="link" onClick={() => setPicked(null)}>Pick another</button></p>
        : state.list && (state.list.length ? (
          <ul className="list results" aria-label="Online results">
            {state.list.map((p) => (
              <li key={p.id}>
                <div>
                  <b>{p.name}</b>{(p.brand || p.size) && <p className="muted">{[p.brand, p.size].filter(Boolean).join(' · ')}</p>}
                  <p className="muted">100 g: {line(p.per100)}</p>
                  {p.serving && <p className="muted">Serving, {p.serving.label}: {line(p.serving.macros)}</p>}
                </div>
                <span className="pick">
                  <button type="button" className="btn small" aria-label={`Use ${p.name} per 100 g`} onClick={() => use(p, '100g')}>100 g</button>
                  {p.serving && <button type="button" className="btn small" aria-label={`Use ${p.name} per serving`} onClick={() => use(p, 'piece')}>Serving</button>}
                </span>
              </li>
            ))}
          </ul>
        ) : <p className="muted" role="status">Nothing found. Try the brand too, like “amul paneer”, or type the numbers from the label.</p>)}
      {!state.list && !state.busy && !state.error && <p className="muted">Best for packaged foods. Only the search words are sent to Open Food Facts.</p>}
    </div>
  )
}

/**
 * The week's calories as one allowance: the daily goal × 7. Going over one day leaves less for the rest of the week.
 * Days with nothing logged count as the goal, so a forgotten day doesn't look like a free one.
 */
function Budget({ data, date, goal }: { data: Data; date: string; goal: number }) {
  const today = key(new Date()), week = weekOf(date), budget = goal * 7
  if (week[0] > today) return null
  const logged = (k: string) => data.meals.some((m) => m.date === k)
  const count = (k: string) => (logged(k) ? getDay(data, k).calories_in : goal)
  const kcal = (n: number) => Math.round(n).toLocaleString()
  const now = week.includes(today)
  const past = week.filter((k) => k < today), missed = past.filter((k) => !logged(k)).length
  const used = past.reduce((a, k) => a + count(k), 0) + (now ? getDay(data, today).calories_in : 0)
  const meter = <div className="meter" role="img" aria-label={`${kcal(used)} of ${kcal(budget)} kcal used this week`}><i style={{ width: `${Math.min(100, (used / budget) * 100)}%` }} /></div>
  const gap = missed > 0 && <p className="muted">{missed === 1 ? '1 day' : `${missed} days`} with nothing logged {missed === 1 ? 'counts' : 'count'} as your goal.</p>

  if (!now) {
    const diff = Math.round(used - budget)
    return (
      <div className="week-budget">
        <p>Week budget: <b>{kcal(used)}</b> <span className="muted">of {kcal(budget)} kcal, {diff === 0 ? 'right on budget' : `${kcal(Math.abs(diff))} ${diff > 0 ? 'over' : 'under'}`}.</span></p>
        {meter}{gap}
      </div>
    )
  }
  const rest = week.length - past.length, aim = Math.round((budget - used + getDay(data, today).calories_in) / rest)
  return (
    <div className="week-budget">
      <p>Week budget: <b>{kcal(used)}</b> <span className="muted">of {kcal(budget)} kcal used.</span></p>
      {meter}
      {aim <= 0 ? <p className="warn">This week's budget is used up. Start fresh on Monday rather than skipping meals.</p>
        : rest === 1 ? <p className="muted">Today is the last day: <b className="ink">{kcal(aim)} kcal</b> fits the budget.</p>
        : <p className="muted">To stay on budget, aim for about <b className="ink">{kcal(aim)} kcal a day</b> for the rest of the week, today included.</p>}
      {aim > 0 && aim < goal - 500 && <p className="warn">That's a big cut. It's fine to just eat your normal goal and end the week a little over.</p>}
      {gap}
    </div>
  )
}
