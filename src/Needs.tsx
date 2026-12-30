import { useState } from 'react'
import { key, REAL, realNeeds, type Data, type Profile, type Real } from './gym'
import type { Update } from './store'
import { Field, Num } from './ui'

const ACTIVITY: [number, string][] = [
  [1.2, 'Little or no exercise'],
  [1.375, 'Light: exercise 1–3 days a week'],
  [1.465, 'Moderate: exercise 4–5 days a week'],
  [1.55, 'Active: daily, or intense 3–4 days a week'],
  [1.725, 'Very active: intense 6–7 days a week'],
  [1.9, 'Extra active: very intense daily, or physical job'],
]
const GOALS: [string, string, number][] = [
  ['Lose weight fast', '1 kg a week', -1000],
  ['Lose weight', '0.5 kg a week', -500],
  ['Lose slowly', '0.25 kg a week', -250],
  ['Stay the same', '', 0],
  ['Gain slowly', '0.25 kg a week', 250],
  ['Gain weight', '0.5 kg a week', 500],
]

/** kcal a day to keep the same weight: Mifflin-St Jeor resting rate × activity. */
export const maintain = (p: Profile, kg: number) => (10 * kg + 6.25 * p.height_cm - 5 * p.age + (p.sex === 'male' ? 5 : -161)) * p.activity

/** Works out a daily calorie goal from body details. */
export default function Needs({ data, update }: { data: Data; update: Update }) {
  const p: Profile = data.profile ?? { sex: '', age: 0, height_cm: 0, activity: 0 }
  const kg = data.settings.weight_kg, goal = data.settings.calorie_goal
  const set = (x: Partial<Profile>) => update((d) => { d.profile = { ...p, ...x } })

  const filled = p.sex && p.age && p.height_cm && kg && p.activity
  const problem = !filled ? 'Fill in all five to see your daily calories.'
    : p.age < 18 || p.age > 80 ? 'This formula is for ages 18 to 80.'
    : p.height_cm < 120 || p.height_cm > 230 ? 'Check the height. It should be in centimetres.'
    : kg < 30 || kg > 250 ? 'Check the weight. It should be in kilograms.' : ''
  const least = p.sex === 'male' ? 1500 : 1200
  const thin = kg / (p.height_cm / 100) ** 2 < 18.5
  const real = realNeeds(data, key(new Date()))
  const usable = real.kcal !== undefined && real.kcal >= 1000 && real.kcal <= 6000
  const [source, setSource] = useState<'log' | 'formula'>('log')
  const fromLog = usable && source === 'log'
  const base = fromLog ? real.kcal! : problem ? 0 : maintain(p, kg)

  return (
    <>
    <section>
      <h2>How many calories do I need?</h2>
      <RealNeeds real={real} usable={usable} />
      {usable && (
        <div className="chips" role="group" aria-label="Work it out from">
          <button aria-pressed={fromLog} onClick={() => setSource('log')}>Your log</button>
          <button aria-pressed={!fromLog} onClick={() => setSource('formula')}>The formula</button>
        </div>
      )}
      {!fromLog && <>
        <div className="chips" role="group" aria-label="Sex">
          {(['male', 'female'] as const).map((s) => <button key={s} aria-pressed={p.sex === s} onClick={() => set({ sex: s })}>{s === 'male' ? 'Male' : 'Female'}</button>)}
        </div>
        <div className="fields three">
          <Field label="Age"><Num label="Age" value={p.age} onChange={(n) => set({ age: Math.round(n) })} /></Field>
          <Field label="Height" unit="cm"><Num label="Height in cm" value={p.height_cm} onChange={(n) => set({ height_cm: n })} /></Field>
          <Field label="Weight" unit="kg"><Num label="Your weight in kg" value={kg} onChange={(n) => update((d) => { d.settings.weight_kg = n })} /></Field>
        </div>
        <label className="field"><span>Activity</span>
          <select value={p.activity || ''} onChange={(e) => set({ activity: Number(e.target.value) })}>
            <option value="" disabled>Choose one</option>
            {ACTIVITY.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
      </>}
      {problem && !fromLog ? <p className="muted">{problem}</p> : (
        <>
          <ul className="list" aria-label="Daily calories">
            {GOALS.filter(([, , n]) => !(thin && n < 0)).map(([name, pace, n]) => {
              const kcal = Math.round(base + n), low = kcal < least
              return (
                <li key={name}>
                  <div><b>{name}</b>{pace && <p className="muted">{pace}</p>}{low && <p className="warn">Under {least.toLocaleString()} a day. Ask a doctor first.</p>}</div>
                  <span className="row"><b>{kcal.toLocaleString()}</b>{!low && (kcal === goal
                    ? <button className="btn small" disabled>Your goal</button>
                    : <button className="btn small" aria-label={`Use ${kcal} as my goal`} onClick={() => update((d) => { d.settings.calorie_goal = kcal })}>Use</button>)}</span>
                </li>
              )
            })}
          </ul>
          {thin && <p className="muted">Your weight is already low for your height, so weight loss isn't shown.</p>}
          <p className="muted">{fromLog ? 'From your own food and weight log, so your workouts are already in it. It updates as you keep logging.' : "An estimate. Your workouts are already counted in Activity, so don't add burned calories on top."}</p>
        </>
      )}
    </section>
    <Protein data={data} update={update} />
    </>
  )
}

const plural = (n: number, one: string, many: string) => `${n} more ${n === 1 ? one : many}`

/** Maintenance worked out from what you ate and how your weight moved. */
function RealNeeds({ real, usable }: { real: Real; usable: boolean }) {
  if (real.kcal === undefined) {
    const todo = [
      real.foodDays < REAL.food && `log food on ${plural(REAL.food - real.foodDays, 'day', 'days')}`,
      real.weighIns < REAL.weighIns && `weigh in ${plural(REAL.weighIns - real.weighIns, 'time', 'times')}`,
      real.span < REAL.span && (real.weighIns ? `keep weighing in for ${plural(REAL.span - real.span, 'day', 'days')}` : 'spread the weigh-ins over 2 weeks'),
    ].filter(Boolean) as string[]
    const list = todo.length > 1 ? `${todo.slice(0, -1).join(', ')} and ${todo.at(-1)}` : todo[0]
    return (
      <div className="real">
        <h3>Your real needs</h3>
        <p className="muted">Comparing what you eat with how your weight changes shows what you really burn. To see it, {list}.</p>
      </div>
    )
  }
  const steady = Math.abs(real.perWeek!) < 0.05
  const moved = steady ? 'stayed about the same' : `went ${real.perWeek! > 0 ? 'up' : 'down'} ${Math.abs(real.perWeek!).toLocaleString('en-US', { maximumFractionDigits: 2 })} kg a week`
  return (
    <div className="real">
      <h3>Your real needs</h3>
      <p>In the last 4 weeks you ate on average <b>{real.intake!.toLocaleString()} kcal</b> a day on {real.foodDays} logged days, and your weight {moved}.</p>
      {usable
        ? <p>So you really burn about <b className="big-num">{real.kcal.toLocaleString()} kcal</b> a day.</p>
        : <p className="warn">That works out to {real.kcal.toLocaleString()} kcal a day, which looks wrong. Check that you log every meal, and weigh in at the same time of day.</p>}
      <p className="muted">Only as good as your log: missed snacks make it look lower.</p>
    </div>
  )
}

const PROTEIN: [string, string, number][] = [
  ['Not training', 'the minimum for health', 0.8],
  ['Training to build muscle', 'more than this adds little', 1.6],
  ['Losing fat while training', 'helps keep muscle while eating less', 2],
]

/** Daily protein from body weight. */
function Protein({ data, update }: { data: Data; update: Update }) {
  const kg = data.settings.weight_kg, goal = data.settings.protein_goal
  return (
    <section>
      <h2>How much protein do I need?</h2>
      {kg < 30 || kg > 250 ? <p className="muted">Enter your weight above to see this.</p> : <>
        <p className="muted">For your weight, {kg} kg.</p>
        <ul className="list" aria-label="Daily protein">
          {PROTEIN.map(([name, why, g]) => {
            const v = Math.round((kg * g) / 5) * 5
            return (
              <li key={name}>
                <div><b>{name}</b><p className="muted">{g} g per kg: {why}</p></div>
                <span className="row"><b>{v} g</b>{v === goal
                  ? <button className="btn small" disabled>Your goal</button>
                  : <button className="btn small" aria-label={`Use ${v} g as my protein goal`} onClick={() => update((d) => { d.settings.protein_goal = v })}>Use</button>}</span>
              </li>
            )
          })}
        </ul>
        <p className="muted">If you carry a lot of extra weight, work it out from the weight you're aiming for instead.</p>
      </>}
    </section>
  )
}
