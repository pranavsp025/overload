# Overload

Gym and calorie tracker. No database: everything lives in `data/gym-data.json`.

```sh
npm install
npm run dev     # http://localhost:5180, this computer only
npm run phone   # also reachable from your phone on the same Wi-Fi (Vite prints the address)
```

The app needs one of these running, because the Vite server is what writes the file. A static build can't save.
`npm run phone` has no login: anyone on the same network can open and edit the data.

## Food calculator

Type `2 eggs, 150g rice, 1 banana` in the Food tab and the calories and macros fill in. It runs in the browser, with no lookup online.
The built-in foods are the table in `src/foods.ts`. Values are approximate, per 100 g, and for cooked food unless the name says raw or dry.

## Data file

| Key | What it holds | DayOS |
| --- | --- | --- |
| `days` | `date, focus[], calories_in, calories_burned, duration_min, steps, note` | same fields as `GymDay` |
| `exercises` | `id, date, name, muscle, sets[{reps, weight, done}], order, note, x, y` | same fields as `Exercise` |
| `meals` | `id, date, name, calories, protein, carbs, fat` | no table yet |
| `body` | `date, weight_kg, water_ml` | no table yet |
| `foods` | your own foods: `name, per` (`100g` or `piece`)`, calories, protein, carbs, fat`. Missing until you add one | no table yet |
| `settings` | `weight_kg, calorie_goal, protein_goal` | `weight_kg` is `gym.weight_kg` |

For the DayOS import:

- `days`: `PUT /gym/days/{date}`. `exercises`: `POST /gym/exercises` without `id`, since DayOS assigns its own.
- That POST always creates a new row, so importing twice duplicates exercises unless the import checks for them.
- `calories_in` is the total of that day's meals. `calories_burned: 0` means not entered; the app shows an estimate instead.
- For the `Cardio` muscle, `reps` holds minutes.
- `Forearms` is not in the DayOS `MUSCLES` list yet. It imports fine but shows in grey there until it is added.
- `rev` goes up on every save, so an old tab can't overwrite newer data.
