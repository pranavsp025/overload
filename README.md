# Overload

Gym and calorie tracker. No database. It runs in two ways:

- **On your computer** (`npm run dev`): the log is saved in `data/gym-data.json`.
- **Hosted on GitHub Pages**: the log is saved in the browser you use, and the app works offline once opened. Turn on sync to share one log between devices.

Move a log between the two with Export and Import in Settings > Backup. Both use the same JSON format.

```sh
npm install
npm run dev     # http://localhost:5180, this computer only
npm run phone   # also reachable from your phone on the same Wi-Fi (Vite prints the address)
```

One of these has to be running to save to the file.
`npm run phone` has no login: anyone on the same network can open and edit the data.

## Sync between devices

The hosted app can keep the log as `gym-data.json` in a **private** repo, so every device shares it. It refuses public repos.

1. Create a private repo named `overload-data`.
2. Create a [fine-grained token](https://github.com/settings/personal-access-tokens/new) with access to only that repo, and the permission Contents: Read and write.
3. On each device: Settings > Sync, paste the token, Connect.

It syncs a few seconds after an edit and when the app is opened. Each sync is a commit, so older versions are in the repo's history. If two devices change the log before syncing, the app asks which to keep; it doesn't merge them.
The token is stored in the browser, where other sites on the same `github.io` address could read it. Never give it access to other repos.

## Deploy

Every push to `main` runs `.github/workflows/deploy.yml`, which builds the app and publishes it. In the repo's Settings > Pages, Source must be **GitHub Actions**. `data/` is in `.gitignore`, so the log is never uploaded.

## New versions

An installed app checks for a new version each time it's opened, and loads it by itself if you haven't touched anything yet. If you're in the middle of something, an Update button appears above the menu instead. The top of Settings shows the version in use, with a button to check for updates.

## Suggestions and records

Each exercise card compares with the last time you did it. If every set at the top weight was ticked, it suggests the next step up (5 kg for legs, 1 kg under 10 kg, otherwise 2.5 kg). If a set was missed, it suggests staying. Bodyweight exercises suggest one more rep. A ticked set that beats every earlier day (heaviest weight, most reps at a weight, or longest cardio) gets a trophy. The first time you do an exercise sets no record.

## Calories over time

- **Real calorie needs** (Settings > Calories): uses the 28 days before today. It averages what you ate on logged days and fits a straight line through your weigh-ins, assuming 7,700 kcal per kg. Maintenance = average eaten − weight change per day × 7,700. It needs 14 days of food and 3 weigh-ins spread over at least 14 days. Results outside 1,000–6,000 kcal are flagged and the formula is used instead.
- **Calorie and protein charts** (Progress): one bar per logged day, plus a 7-day average and the goal line. Ranges over 45 days show one bar per week (over 550 days, per month), each the average of its logged days.
- **Weekly budget** (Food): the daily goal × 7. Past days with nothing logged count as the goal. The amount for the rest of the week is what's left before today, divided by the days left, today included.

## Food calculator

Type `2 eggs, 150g rice, 1 banana` in the Food tab and the calories and macros fill in. It runs in the browser, with no lookup online.
When a food isn't on the list, **Add food** can search Open Food Facts online (`src/online.ts`). It searches products sold in India first, and adds worldwide results when fewer than 5 are found. Each result shows values per 100 g and per serving, if the label gives one. Picking one fills in the numbers, which you can check before saving. The food is then saved to your own foods, so it works offline afterwards. Only the search words are sent.
The scan button next to the food box reads a packet's barcode with the camera (`src/Barcode.tsx`). It uses the browser's own barcode reader when there is one; on iPhone it loads `@zxing/library`, which is cached for offline use. The barcode is checked against your own foods first, then looked up on Open Food Facts. Only the barcode number is sent. If the packet isn't found, you type its nutrition table once. Either way the food is saved with its barcode (`code` in `foods`), so scanning it again works offline.
The built-in foods are the table in `src/foods.ts`. Values are approximate, per 100 g, and for cooked food unless the name says raw or dry.

## Data file

| Key | What it holds | DayOS |
| --- | --- | --- |
| `days` | `date, focus[], calories_in, calories_burned, duration_min, steps, note` | same fields as `GymDay` |
| `exercises` | `id, date, name, muscle, sets[{reps, weight, done}], order, note, x, y` | same fields as `Exercise` |
| `meals` | `id, date, name, calories, protein, carbs, fat, servings`. The numbers are totals for the amount eaten; `servings` is the multiplier (missing means 1). Logging the same food again on the same day raises `servings` | no table yet |
| `body` | `date, weight_kg, water_ml` | no table yet |
| `foods` | your own foods: `name, per` (`100g` or `piece`)`, calories, protein, carbs, fat`. Missing until you add one | no table yet |
| `hidden` | added exercises taken off the pick list, as `muscle/name`. Missing until you remove one | not needed |
| `profile` | `sex, age, height_cm, activity`, for the calorie need calculator (Mifflin-St Jeor). Missing until filled in | no table yet |
| `savedMeals` | named meals: `id, name, calories, protein, carbs, fat`. Missing until you save one | no table yet |
| `settings` | `weight_kg, calorie_goal, protein_goal` | `weight_kg` is `gym.weight_kg` |

A week or month export has the same keys plus `range: {from, to}`, and leaves out `foods`, `hidden` and `profile`. Importing one replaces only those dates.

For the DayOS import:

- `days`: `PUT /gym/days/{date}`. `exercises`: `POST /gym/exercises` without `id`, since DayOS assigns its own.
- That POST always creates a new row, so importing twice duplicates exercises unless the import checks for them.
- `calories_in` is the total of that day's meals. `calories_burned: 0` means not entered; the app shows an estimate instead.
- For the `Cardio` muscle, `reps` holds minutes.
- `Forearms` is not in the DayOS `MUSCLES` list yet. It imports fine but shows in grey there until it is added.
- `rev` goes up on every save, so an old tab can't overwrite newer data.
