const assert = require("assert");
const DATA = require("../recipes.js");
const L = require("../logic.js");

function test(name, fn) {
  try {
    fn();
    console.log("ok  " + name);
  } catch (err) {
    console.error("fail  " + name);
    console.error(err);
    process.exitCode = 1;
  }
}

test("library has 25 recipes", () => {
  assert.strictEqual(DATA.RECIPES.length, 25);
});

test("boiled-egg Dijon mayo is a snack condiment with a 2 tbsp serving", () => {
  const recipe = DATA.RECIPES.find((item) => item.id === "boiled-egg-dijon-mayo");
  assert.ok(recipe, "recipe should exist");
  assert.strictEqual(recipe.name, "Homemade Boiled-Egg Dijon Mayo");
  assert.strictEqual(recipe.category, "snack");
  assert.ok(recipe.slots.indexOf("snack") !== -1);
  assert.ok(recipe.portions.snack, "snack portion should exist");
  assert.strictEqual(recipe.portions.snack.serving, "2 tbsp");
  assert.deepStrictEqual(recipe.portions.snack.macros, {
    kcal: 40,
    protein: 3.4,
    carbs: 0.6,
    fat: 2.7,
  });
  const names = recipe.portions.snack.ingredients.map((item) => item.name);
  assert.ok(names.indexOf("Eggs") !== -1);
  assert.ok(names.indexOf("Dijon mustard") !== -1);
  assert.ok(names.indexOf("Apple cider vinegar") !== -1);
  const egg = recipe.portions.snack.ingredients.find((item) => item.name === "Eggs");
  const dijon = recipe.portions.snack.ingredients.find((item) => item.name === "Dijon mustard");
  const vinegar = recipe.portions.snack.ingredients.find((item) => item.name === "Apple cider vinegar");
  assert.strictEqual(egg.store, "Costco");
  assert.strictEqual(dijon.store, "Trader Joe's");
  assert.ok(dijon.unit === "tbsp" || dijon.unit === "tsp", "Dijon should use spoon units so it merges");
  assert.strictEqual(vinegar.store, "Other/Pantry");
  const notes = [recipe.summary, recipe.callout].concat(recipe.batchPrep || []).join(" ");
  assert.match(notes, /1 tbsp/i);
  assert.match(notes, /20 kcal/);
  assert.match(notes, /1\.7 g P/);
  assert.ok(L.recipesForSlot("snack").some((item) => item.id === "boiled-egg-dijon-mayo"));
});

test("daily targets match the spec", () => {
  assert.deepStrictEqual(DATA.TARGETS.normal, { kcal: 1950, protein: 160, carbs: 197, fat: 58 });
  assert.deepStrictEqual(DATA.TARGETS.steps20k, { kcal: 2200, protein: 160, carbs: 260, fat: 58 });
});

test("smoothie macros match the spec", () => {
  assert.deepStrictEqual(DATA.SMOOTHIES.apple.macros, { kcal: 435, protein: 43, carbs: 53, fat: 6 });
  assert.deepStrictEqual(DATA.SMOOTHIES.berry.macros, { kcal: 390, protein: 44, carbs: 41, fat: 6 });
});

test("1-meal day uses the larger dinner portion", () => {
  const day = Object.assign(L.emptyDay(), {
    mode: "oneMeal",
    dinner: "mexican-chicken-bowl",
    snack: "car-protein-bridge",
  });
  const meals = L.plannedMeals("mon", day);
  const dinner = meals.find((meal) => meal.slot === "dinner");
  assert.strictEqual(dinner.macros.kcal, 880);
  assert.strictEqual(dinner.macros.protein, 76);
  assert.ok(!meals.find((meal) => meal.slot === "lunch"));
});

test("2-meal day uses lunch and the smaller dinner portion", () => {
  const day = Object.assign(L.emptyDay(), {
    mode: "twoMeal",
    lunch: "mexican-egg-brunch",
    dinner: "mexican-chicken-bowl",
  });
  const meals = L.plannedMeals("tue", day);
  assert.strictEqual(meals.find((meal) => meal.slot === "lunch").macros.kcal, 545);
  assert.strictEqual(meals.find((meal) => meal.slot === "dinner").macros.kcal, 630);
});

test("20k step toggle raises calorie and carb targets", () => {
  const day = Object.assign(L.emptyDay(), { steps20k: true });
  const targets = L.targetsFor(day);
  assert.strictEqual(targets.kcal, 2200);
  assert.strictEqual(targets.carbs, 260);
});

test("shopping list merges duplicate ingredients across the week", () => {
  const state = L.defaultState();
  const groups = L.buildShoppingList(state.week);
  const yogurt = groups.Costco.find((item) => item.name === "Kirkland organic nonfat Greek yogurt");
  assert.ok(yogurt, "yogurt should appear on the Costco list");
  assert.ok(yogurt.qty > 170, "weekly yogurt should be more than one smoothie");
  const cooked = []
    .concat(groups.Costco, groups["Trader Joe's"], groups["Other/Pantry"])
    .filter((item) => /cooked/i.test(item.name));
  assert.strictEqual(cooked.length, 0, "shopping list should use buyable ingredient names");
  assert.ok(groups.Costco.find((item) => item.name === "Jasmine rice, dry"));
  assert.ok(groups.Costco.find((item) => item.name === "93/7 ground beef"));
  const dijon = groups["Trader Joe's"].filter((item) => item.name === "Dijon mustard");
  assert.strictEqual(dijon.length, 1, "Dijon mustard should merge across tsp and tbsp");

  const weekWithMayo = L.clone(state.week);
  weekWithMayo.mon.extras = ["boiled-egg-dijon-mayo"];
  const mayoGroups = L.buildShoppingList(weekWithMayo);
  const mayoDijon = mayoGroups["Trader Joe's"].filter((item) => item.name === "Dijon mustard");
  assert.strictEqual(mayoDijon.length, 1, "mayo Dijon should merge with other Dijon mustard");
  const eggsBefore = groups.Costco.find((item) => item.name === "Eggs");
  const eggsAfter = mayoGroups.Costco.find((item) => item.name === "Eggs");
  assert.ok(eggsBefore && eggsAfter, "mayo eggs should land on the Costco list");
  assert.strictEqual(eggsAfter.qty, eggsBefore.qty + 0.5, "2 tbsp mayo should add 0.5 egg, not the whole batch");
  assert.ok(mayoDijon[0].qty > dijon[0].qty, "mayo Dijon should increase the merged Dijon quantity");
  assert.ok(
    mayoDijon[0].qty < dijon[0].qty + 1,
    "2 tbsp mayo should add a serving of Dijon, not a full 3 tbsp batch"
  );
  const vinegar = mayoGroups["Other/Pantry"].find((item) => item.name === "Apple cider vinegar");
  assert.ok(vinegar, "apple cider vinegar should land on the pantry list");
  assert.ok(vinegar.qty < 0.5, "vinegar should be scaled to the 2 tbsp serving");
  const mayo = DATA.RECIPES.find((item) => item.id === "boiled-egg-dijon-mayo");
  const mayoEgg = mayo.portions.snack.ingredients.find((item) => item.name === "Eggs");
  const mayoMustard = mayo.portions.snack.ingredients.find((item) => item.name === "Dijon mustard");
  assert.strictEqual(mayoEgg.qty, 0.5);
  assert.strictEqual(mayoMustard.qty, 0.38);
  const kachava = groups["Other/Pantry"].find((item) => item.name === "Ka'Chava");
  assert.ok(kachava);
  assert.strictEqual(kachava.qty, 434);
});

test("copy today includes remaining calories and protein", () => {
  const state = L.defaultState();
  const text = L.copyTodayText("mon", state.week.mon, {}, "2026-12-25");
  assert.match(text, /Copy|Hector macros/);
  assert.match(text, /Remaining vs target/);
  assert.match(text, /1-Meal Shift/);
});

test("default week projects calories and protein for every day", () => {
  const state = L.defaultState();
  L.DAYS.forEach((day) => {
    const summary = L.daySummary(day.id, state.week[day.id], {});
    assert.ok(summary.planned.kcal > 1000, day.id + " should have a real plan");
    assert.ok(summary.planned.protein > 100, day.id + " should land near the protein target");
  });
});

if (!process.exitCode) {
  console.log("all tests passed");
}
