# Macro Meal Planner & Batch-Prep Recipe Book

Hector Oregel's mobile-first weekly meal planner. Static files only — no build step.

Live site (GitHub Pages from `main` root):

https://hectorioregel.github.io/week-meal-planner-macros/

## What it does

- **Today:** current weekday, 1-meal shift vs 2-meal day, Apple/Berry smoothie, 20k+ step toggle, live macro bars, eaten checkoffs, swap/add snack, Copy Today for Fit.
- **Week:** Mon–Sun planner, default week, Copy Week for Fit, JSON backup for sharing.
- **Shop:** merged shopping list grouped by Costco, Trader Joe's, and Other/Pantry.
- **Recipes:** 24 batch-prep recipes plus the Sunday 50-min blueprint and 5-min call-out backups.

Daily targets: 1,950 kcal / 160 g protein / 197 g carbs / 58 g fat. 20k+ step days: 2,200 kcal / 260 g carbs.

## Local use

Open `index.html` directly, or serve the folder:

```bash
python3 -m http.server 8080
```

Then visit `http://localhost:8080/`. Relative paths also work under `/week-meal-planner-macros/`.

## GitHub Pages

1. Merge this app to `main`.
2. In the repo settings, set Pages to deploy from the `main` branch root.
3. The site publishes at the URL above.

## Tests

```bash
node tests/logic.test.js
```
