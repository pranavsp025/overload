import { addDays, eaten, exercisesOn, getDay, records, TRACKED, weekOf, type Data, type RankState } from './gym'

/** Ranks, lowest first. min is the 4-week average score a rank needs. */
export const TIERS = [
  { id: 'rookie', name: 'Rookie', min: 0 },
  { id: 'achiever', name: 'Achiever', min: 30 },
  { id: 'warrior', name: 'Warrior', min: 45 },
  { id: 'elite', name: 'Elite', min: 60 },
  { id: 'master', name: 'Master', min: 75 },
  { id: 'legend', name: 'Legend', min: 90 },
] as const
export const badge = (tier: number) => `${import.meta.env.BASE_URL}${TIERS[tier].id}-badge.svg`
/** Weeks averaged for the rank, and weeks in a row below your rank's line before dropping one. */
export const WINDOW = 4, GRACE = 2

export interface Part { key: string; label: string; got: number; max: number; detail: string }
export interface Week { monday: string; total: number; parts: Part[]; paused: boolean }

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

/** A workout day: a ticked set, or a past day with a day type set and nothing logged (same rule as Last trained). */
export const trainedOn = (d: Data, k: string, today: string) => {
  const xs = exercisesOn(d, k)
  if (xs.some((x) => x.sets.some((s) => s.done))) return true
  const f = getDay(d, k).focus
  return !xs.length && k < today && f.length > 0 && !f.includes('Rest')
}

/** One week's score out of 100. A week still going counts the days so far. */
export function score(d: Data, monday: string, today: string): Week {
  const days = weekOf(monday).filter((k) => k <= today)
  const food = eaten(d), { calorie_goal: kcal, protein_goal: protein } = d.settings
  const logged = days.filter((k) => food.has(k))
  const sessions = days.filter((k) => trainedOn(d, k, today)).length
  const proteinDays = protein > 0 ? logged.filter((k) => food.get(k)!.protein >= protein).length : 0
  const ate = logged.reduce((a, k) => a + food.get(k)!.calories, 0), budget = kcal * logged.length
  const off = budget ? Math.abs(ate - budget) / budget : 1
  const weighIns = d.body.filter((b) => b.weight_kg >= 30 && days.includes(b.date)).length
  const best = d.exercises.some((x) => days.includes(x.date) && records(d, x).length > 0)

  const parts: Part[] = [
    { key: 'workouts', label: 'Workouts', got: Math.round((Math.min(sessions, 3) / 3) * 40), max: 40, detail: `${plural(sessions, 'session')}, 3 or more for full points` },
    { key: 'protein', label: 'Protein goal', got: Math.round((proteinDays / 7) * 20), max: 20, detail: protein ? `Reached on ${plural(proteinDays, 'day')} of 7` : 'Set a protein goal in Food' },
    {
      key: 'calories', label: 'Calorie budget', max: 20,
      got: !kcal || logged.length < 4 ? 0 : off <= 0.05 ? 20 : off <= 0.1 ? 10 : 0,
      detail: !kcal ? 'Set a calorie goal in Food' : logged.length < 4 ? 'Log food on 4 or more days to score this'
        : `${Math.round(off * 100)}% ${ate > budget ? 'over' : 'under'} on logged days. Within 5% for full points, 10% for half`,
    },
    { key: 'logging', label: 'Food logged', got: logged.length >= 6 ? 10 : logged.length >= 4 ? 5 : 0, max: 10, detail: `${plural(logged.length, 'day')}. 6 or more for full points, 4 for half` },
    { key: 'weight', label: 'Weigh-ins', got: weighIns >= 2 ? 5 : 0, max: 5, detail: `${plural(weighIns, 'weigh-in')}, 2 or more for points` },
    { key: 'record', label: 'New record', got: best ? 5 : 0, max: 5, detail: best ? 'You set a personal best' : 'Beat a personal best' },
  ]
  return { monday, total: parts.reduce((a, p) => a + p.got, 0), parts, paused: (d.paused ?? []).includes(monday) }
}

/** Monday of the first week with anything logged, or null for an empty log. */
export function firstWeek(d: Data): string | null {
  const dates = [...d.days.filter((x) => x.focus.length).map((x) => x.date), ...d.exercises.map((x) => x.date), ...d.meals.map((m) => m.date), ...d.body.filter((b) => b.weight_kg >= 30).map((b) => b.date)]
  if (!dates.length) return null
  return weekOf(dates.reduce((a, b) => (a < b ? a : b)))[0]
}

/** Every week from the first one up to the current one, oldest first. */
export function weeks(d: Data, today: string): Week[] {
  const first = firstWeek(d), now = weekOf(today)[0], out: Week[] = []
  if (!first) return out
  for (let m = first; m <= now; m = addDays(m, 7)) out.push(score(d, m, today))
  return out
}

/** Average of the last WINDOW weeks that count (not paused), up to and including index i. */
export function average(list: Week[], i: number) {
  const counted = list.slice(0, i + 1).filter((w) => !w.paused).slice(-WINDOW)
  return counted.length ? Math.round(counted.reduce((a, w) => a + w.total, 0) / counted.length) : 0
}

const START: RankState = { tier: 0, week: '', below: 0, history: [] }

/**
 * Moves the rank forward through every week that has ended since the last one worked out.
 * Up one rank when the 4-week average reaches the next rank's line; down one after GRACE weeks in a row below your own.
 * Weeks already worked out are never redone, so the history stays as it happened.
 */
export function advance(d: Data, today: string): RankState {
  const list = weeks(d, today), was = d.rank ?? START
  const next: RankState = { ...was, history: [...was.history] }
  list.forEach((w, i) => {
    if (addDays(w.monday, 6) >= today || w.monday <= next.week) return // still going, or done already
    next.week = w.monday
    if (w.paused) return
    const avg = average(list, i), from = next.tier, on = addDays(w.monday, 7)
    const reach = TIERS.findLastIndex((t) => avg >= t.min)
    if (reach > next.tier) { next.tier++; next.below = 0; next.history.push({ date: on, tier: next.tier, from }) }
    else if (avg < TIERS[next.tier].min) {
      next.below++
      if (next.below >= GRACE && next.tier > 0) { next.tier--; next.below = 0; next.history.push({ date: on, tier: next.tier, from }) }
    } else next.below = 0
  })
  return next
}

/** XP is every point ever scored; a level never goes down. Level n needs 50 × n × (n − 1) XP. */
export const levelOf = (xp: number) => Math.floor((1 + Math.sqrt(1 + (8 * xp) / 100)) / 2)
export const xpFor = (level: number) => 50 * level * (level - 1)

export interface Badge { id: string; name: string; what: string; icon: string; date: string | null; have: number; need: number }

/** One-time badges. date is when it was earned, null while locked; have/need show how close you are. */
export function badges(d: Data, today: string): Badge[] {
  const sessions = [...new Set([...d.days.map((x) => x.date), ...d.exercises.map((x) => x.date)])].filter((k) => k <= today && trainedOn(d, k, today)).sort()
  const bests = d.exercises.filter((x) => records(d, x).length).map((x) => x.date).sort()
  const food = eaten(d), fed = [...food.keys()].filter((k) => k <= today)
  const heavy = d.exercises.filter((x) => x.sets.some((s) => s.done && s.weight >= 100)).map((x) => x.date).sort()
  const weigh = d.body.filter((b) => b.weight_kg >= 30).map((b) => b.date).sort()
  const nth = (list: string[], n: number) => list[n - 1] ?? null
  const count = (id: string, name: string, what: string, icon: string, list: string[], n: number): Badge => ({ id, name, what, icon, date: nth(list, n), have: Math.min(list.length, n), need: n })

  // protein goal reached on 7 days in a row
  let run = 0, best = 0, protein: string | null = null, prev = ''
  const goal = d.settings.protein_goal
  for (const k of fed) {
    const ok = goal > 0 && food.get(k)!.protein >= goal
    run = !ok ? 0 : prev === addDays(k, -1) ? run + 1 : 1
    if (ok) prev = k
    best = Math.max(best, run)
    if (run >= 7 && !protein) protein = k
  }
  // weeks: 3+ sessions four weeks running, every muscle in one week, a week on budget
  const all = weeks(d, today).filter((w) => addDays(w.monday, 6) < today)
  let streak = 0, most = 0, steady: string | null = null, wide: string | null = null, budget: string | null = null, muscles = 0
  for (const w of all) {
    const end = addDays(w.monday, 6), days = weekOf(w.monday)
    const n = days.filter((k) => trainedOn(d, k, today)).length
    streak = n >= 3 ? streak + 1 : 0
    most = Math.max(most, streak)
    if (streak >= 4 && !steady) steady = end
    const hit = new Set(d.exercises.filter((x) => days.includes(x.date) && x.sets.some((s) => s.done)).map((x) => x.muscle).filter((m) => TRACKED.includes(m)))
    muscles = Math.max(muscles, hit.size)
    if (hit.size === TRACKED.length && !wide) wide = end
    const p = w.parts.find((x) => x.key === 'calories')!, l = w.parts.find((x) => x.key === 'logging')!
    if (p.got === 20 && l.got === 10 && !budget) budget = end
  }
  return [
    count('first-best', 'First record', 'Beat a personal best', 'Trophy', bests, 1),
    count('ten-bests', 'Record breaker', 'Set 10 personal bests', 'Medal', bests, 10),
    count('ten', 'Getting started', 'Train on 10 days', 'Dumbbell', sessions, 10),
    count('fifty', 'Regular', 'Train on 50 days', 'Dumbbell', sessions, 50),
    count('hundred', 'Centurion', 'Train on 100 days', 'Crown', sessions, 100),
    { id: 'steady', name: 'Steady', what: '3 or more workouts a week, 4 weeks running', icon: 'CalendarCheck', date: steady, have: Math.min(most, 4), need: 4 },
    { id: 'all-round', name: 'All-rounder', what: `Train all ${TRACKED.length} muscle groups in one week`, icon: 'Target', date: wide, have: muscles, need: TRACKED.length },
    { id: 'heavy', name: '100 kg club', what: 'Tick a set at 100 kg or more', icon: 'Weight', date: heavy[0] ?? null, have: heavy.length ? 1 : 0, need: 1 },
    { id: 'protein', name: 'Protein week', what: 'Reach your protein goal 7 days in a row', icon: 'Drumstick', date: protein, have: Math.min(best, 7), need: 7 },
    count('logger', 'Logger', 'Log food on 30 days', 'Utensils', fed, 30),
    { id: 'budget', name: 'On budget', what: 'A week with food logged on 6+ days, within 5% of your calories', icon: 'Wallet', date: budget, have: budget ? 1 : 0, need: 1 },
    count('weigh', 'Tracker', 'Weigh in on 10 days', 'Scale', weigh, 10),
  ]
}
