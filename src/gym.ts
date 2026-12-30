// GymSet, GymDay and Exercise match the DayOS shapes field for field, so they can be imported as they are.
import type { CustomFood } from './foods'

export interface GymSet { reps: number; weight: number; done: boolean }
export interface GymDay { date: string; focus: string[]; calories_burned: number; calories_in: number; duration_min: number; steps: number; note: string }
export interface Exercise { id: number; date: string; name: string; muscle: string; sets: GymSet[]; order: number; note: string; x: number; y: number }
// Not in DayOS yet
export interface Meal { id: number; date: string; name: string; calories: number; protein: number; carbs: number; fat: number }
export interface Body { date: string; weight_kg: number; water_ml: number }
/** For working out daily calories. 0 or '' means not filled in. */
export interface Profile { sex: '' | 'male' | 'female'; age: number; height_cm: number; activity: number }
export interface Range { from: string; to: string }
export interface Data {
  app: string; version: number; rev: number
  settings: { weight_kg: number; calorie_goal: number; protein_goal: number }
  days: GymDay[]; exercises: Exercise[]; meals: Meal[]; body: Body[]
  hidden?: string[] // exercises the user took off the pick list, as listKey()
  profile?: Profile
  range?: Range // only in week and month export files
  foods?: CustomFood[] // added by the user; missing in files from before the food calculator
}

export const MUSCLES: Record<string, { color: string; met: number; ex: string[] }> = {
  Chest: { color: '#ef4444', met: 5, ex: ['Bench Press', 'Incline DB Press', 'Cable Fly', 'Chest Dips', 'Push-ups'] },
  Triceps: { color: '#ec4899', met: 3.5, ex: ['Tricep Pushdown', 'Skull Crushers', 'Overhead Extension', 'Close-grip Bench'] },
  Back: { color: '#3b82f6', met: 6, ex: ['Deadlift', 'Pull-ups', 'Lat Pulldown', 'Barbell Row', 'Seated Cable Row'] },
  Biceps: { color: '#8b5cf6', met: 3.5, ex: ['Barbell Curl', 'Hammer Curl', 'Preacher Curl'] },
  Forearms: { color: '#c08457', met: 3.5, ex: ['Wrist Curl', 'Reverse Wrist Curl', 'Reverse Curl', 'Farmer\'s Carry', 'Dead Hang'] },
  Shoulders: { color: '#f59e0b', met: 5, ex: ['Overhead Press', 'Lateral Raise', 'Rear Delt Fly', 'Face Pull'] },
  Legs: { color: '#22c55e', met: 6, ex: ['Squat', 'Leg Press', 'Romanian Deadlift', 'Lunges', 'Leg Curl', 'Calf Raise'] },
  Abs: { color: '#06b6d4', met: 3.5, ex: ['Plank', 'Crunches', 'Hanging Leg Raise', 'Russian Twist'] },
  Cardio: { color: '#f97316', met: 8, ex: ['Treadmill', 'Cycling', 'Rowing', 'Jump Rope'] },
  'Warm-up': { color: '#84cc16', met: 3.5, ex: ['Jumping Jacks', 'Arm Circles', 'Hip Openers', 'Light Jog', 'Band Pull-aparts'] },
  Rest: { color: '#64748b', met: 0, ex: [] },
}
export const SPLITS = [['Chest', 'Triceps'], ['Back', 'Biceps'], ['Legs'], ['Shoulders', 'Abs'], ['Cardio'], ['Rest']]
export const colorOf = (m: string) => MUSCLES[m]?.color ?? '#64748b'

export const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const parse = (k: string) => new Date(k + 'T00:00')
export const addDays = (k: string, n: number) => { const d = parse(k); d.setDate(d.getDate() + n); return key(d) }
export const weekOf = (k: string) => { const mon = addDays(k, -((parse(k).getDay() + 6) % 7)); return Array.from({ length: 7 }, (_, i) => addDays(mon, i)) }
export const fmt = (k: string, o: Intl.DateTimeFormatOptions) => parse(k).toLocaleDateString('en-GB', o)
export const dayName = (k: string) => {
  const t = key(new Date())
  return k === t ? 'Today' : k === addDays(t, -1) ? 'Yesterday' : k === addDays(t, 1) ? 'Tomorrow' : fmt(k, { weekday: 'long' })
}

export const blankDay = (date: string): GymDay => ({ date, focus: [], calories_burned: 0, calories_in: 0, duration_min: 0, steps: 0, note: '' })
export const getDay = (d: Data, date: string) => d.days.find((x) => x.date === date) ?? blankDay(date)
/** The stored day, created if missing. Only for use inside update(). */
export const ensureDay = (d: Data, date: string) => {
  let x = d.days.find((o) => o.date === date)
  if (!x) { x = blankDay(date); d.days.push(x); d.days.sort((a, b) => a.date.localeCompare(b.date)) }
  return x
}
export const ensureBody = (d: Data, date: string) => {
  let x = d.body.find((o) => o.date === date)
  if (!x) { x = { date, weight_kg: 0, water_ml: 0 }; d.body.push(x); d.body.sort((a, b) => a.date.localeCompare(b.date)) }
  return x
}
export const exercisesOn = (d: Data, date: string) => d.exercises.filter((x) => x.date === date).sort((a, b) => a.order - b.order || a.id - b.id)
export const listKey = (name: string, muscle: string) => `${muscle}/${name}`.toLowerCase()
export const nextId = (l: { id: number }[]) => l.reduce((a, x) => Math.max(a, x.id), 0) + 1
export const volume = (l: Exercise[]) => Math.round(l.filter((x) => x.muscle !== 'Cardio').flatMap((x) => x.sets).reduce((a, s) => a + (s.done ? s.reps * s.weight : 0), 0))

/** Latest earlier session of an exercise. */
export const lastTime = (d: Data, name: string, before: string) =>
  d.exercises.filter((x) => x.name.toLowerCase() === name.toLowerCase() && x.date < before && x.sets.some((s) => s.done)).sort((a, b) => b.date.localeCompare(a.date))[0]
/** Latest earlier date with the same focus and some exercises. */
export const lastSame = (d: Data, day: GymDay) => {
  const id = (f: string[]) => [...f].sort().join()
  return d.days.filter((x) => x.date < day.date && x.focus.length && id(x.focus) === id(day.focus) && d.exercises.some((e) => e.date === x.date)).at(-1)?.date
}
export const setText = (x: Exercise) => {
  const done = x.sets.filter((s) => s.done)
  if (x.muscle === 'Cardio') return `${done.reduce((a, s) => a + s.reps, 0)} min`
  return done.map((s) => (s.weight ? `${s.weight}×${s.reps}` : `${s.reps}`)).join(', ')
}

/** kcal ≈ MET × body kg × hours, plus steps. Each done set counts as 2.5 min; cardio uses its logged minutes. */
export const estimate = (day: GymDay, list: Exercise[], kg: number) => {
  const work = list.flatMap((x) => x.sets.filter((s) => s.done).map((s) => ({ met: MUSCLES[x.muscle]?.met ?? 5, min: x.muscle === 'Cardio' ? s.reps : 2.5 })))
  const min = work.reduce((a, w) => a + w.min, 0), metMin = work.reduce((a, w) => a + w.met * w.min, 0)
  const total = day.duration_min ? day.duration_min * (min ? metMin / min : 5) : metMin
  return Math.round((total * kg) / 60 + day.steps * 0.0005 * kg)
}

/** The part of the log between two dates, for a week or month export. */
export const slice = (d: Data, range: Range): Data => {
  const cut = <T extends { date: string }>(l: T[]) => l.filter((x) => x.date >= range.from && x.date <= range.to)
  return { app: d.app, version: d.version, rev: 0, range, settings: d.settings, days: cut(d.days), exercises: cut(d.exercises), meals: cut(d.meals), body: cut(d.body) }
}
/** Swap those dates in the log for the ones in a week or month export. Goals and every other date stay. */
export const mergeRange = (d: Data, part: Data, range: Range) => {
  const swap = <T extends { date: string }>(mine: T[], theirs: T[]) => [...mine.filter((x) => x.date < range.from || x.date > range.to), ...theirs]
  const fresh = <T extends { id: number; date: string }>(mine: T[], theirs: T[]) => { const n = nextId(mine); return swap(mine, theirs.map((x, i) => ({ ...x, id: n + i }))) }
  const byDate = (a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date)
  const p = slice(part, range)
  d.days = swap(d.days, p.days).sort(byDate)
  d.body = swap(d.body, p.body).sort(byDate)
  d.exercises = fresh(d.exercises, p.exercises)
  d.meals = fresh(d.meals, p.meals)
}

/** Is this a log we can open? Checked before importing or syncing one in. */
const isList = (v: unknown, ok: (x: any) => boolean) => Array.isArray(v) && v.every((x) => x && typeof x.date === 'string' && ok(x))
export const valid = (d: any): d is Data =>
  d && typeof d.settings?.calorie_goal === 'number' && (d.range === undefined || (typeof d.range?.from === 'string' && typeof d.range?.to === 'string')) &&
  isList(d.days, (x) => Array.isArray(x.focus)) && isList(d.exercises, (x) => typeof x.name === 'string' && Array.isArray(x.sets)) &&
  isList(d.meals, (x) => typeof x.name === 'string' && typeof x.calories === 'number') && isList(d.body, () => true)
