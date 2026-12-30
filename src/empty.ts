/** What a new log starts as. Shared by the Vite server (file) and the hosted app (browser storage). */
export const EMPTY = {
  app: 'overload', version: 1, rev: 0,
  settings: { weight_kg: 70, calorie_goal: 2200, protein_goal: 120 },
  days: [], exercises: [], meals: [], body: [],
}
