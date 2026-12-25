(function (root) {
  "use strict";

  const DAYS = [
    { id: "mon", label: "Monday", short: "Mon" },
    { id: "tue", label: "Tuesday", short: "Tue" },
    { id: "wed", label: "Wednesday", short: "Wed" },
    { id: "thu", label: "Thursday", short: "Thu" },
    { id: "fri", label: "Friday", short: "Fri" },
    { id: "sat", label: "Saturday", short: "Sat" },
    { id: "sun", label: "Sunday", short: "Sun" },
  ];

  const SLOT_LABELS = {
    smoothie: "Morning Smoothie",
    lunch: "Lunch",
    dinner: "Dinner",
    snack: "Snack / Protein Bridge",
    eveningCap: "Evening Cap",
    extra: "Extra snack",
  };

  function data() {
    return root.MEAL_PLANNER;
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function emptyDay() {
    return {
      mode: "oneMeal",
      smoothie: "apple",
      steps20k: false,
      lunch: null,
      dinner: null,
      snack: null,
      eveningCap: null,
      extras: [],
    };
  }

  function defaultState() {
    const week = {};
    DAYS.forEach((day) => {
      week[day.id] = Object.assign(emptyDay(), clone(data().DEFAULT_WEEK[day.id]), {
        extras: [],
      });
    });
    return {
      version: 1,
      theme: "dark",
      selectedDay: currentWeekdayId(),
      week,
      eaten: {},
      shopChecked: {},
    };
  }

  function currentWeekdayId(date) {
    const d = date || new Date();
    const map = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    return map[d.getDay()];
  }

  function isoDate(date) {
    const d = date || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function recipeById(id) {
    if (!id) return null;
    return data().RECIPES.find((recipe) => recipe.id === id) || null;
  }

  function portionKeyFor(recipe, day, slot) {
    if (!recipe) return null;
    if (slot === "snack" || slot === "eveningCap" || slot === "extra") {
      if (recipe.portions.snack) return "snack";
      if (recipe.portions.light) return "light";
      if (recipe.portions.twoMeal) return "twoMeal";
      return Object.keys(recipe.portions)[0];
    }
    if (slot === "lunch") {
      if (recipe.portions.twoMeal) return "twoMeal";
      if (recipe.portions.snack) return "snack";
      return Object.keys(recipe.portions)[0];
    }
    if (day.mode === "oneMeal") {
      if (recipe.portions.oneMeal) return "oneMeal";
      if (recipe.portions.twoMeal) return "twoMeal";
      if (recipe.portions.snack) return "snack";
      return Object.keys(recipe.portions)[0];
    }
    if (recipe.portions.twoMeal) return "twoMeal";
    if (recipe.portions.oneMeal) return "oneMeal";
    if (recipe.portions.snack) return "snack";
    return Object.keys(recipe.portions)[0];
  }

  function getPortion(recipe, key) {
    if (!recipe || !key) return null;
    return recipe.portions[key] || null;
  }

  function addMacros(a, b) {
    return {
      kcal: round1((a.kcal || 0) + (b.kcal || 0)),
      protein: round1((a.protein || 0) + (b.protein || 0)),
      carbs: round1((a.carbs || 0) + (b.carbs || 0)),
      fat: round1((a.fat || 0) + (b.fat || 0)),
    };
  }

  function zeroMacros() {
    return { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function targetsFor(day) {
    return day && day.steps20k ? data().TARGETS.steps20k : data().TARGETS.normal;
  }

  function smoothieFor(day) {
    const flavor = day && day.smoothie === "berry" ? "berry" : "apple";
    return data().SMOOTHIES[flavor];
  }

  function mealItem(dayId, day, slot, recipeId, extraIndex) {
    if (slot === "smoothie") {
      const smoothie = smoothieFor(day);
      return {
        key: dayId + ":smoothie",
        slot,
        slotLabel: SLOT_LABELS.smoothie,
        recipeId: smoothie.id,
        name: smoothie.name,
        portionLabel: smoothie.flavor === "berry" ? "Berry" : "Apple",
        macros: clone(smoothie.macros),
        ingredients: clone(smoothie.ingredients),
        minutes: smoothie.minutes,
      };
    }
    const recipe = recipeById(recipeId);
    if (!recipe) return null;
    const key = portionKeyFor(recipe, day, slot);
    const portion = getPortion(recipe, key);
    if (!portion) return null;
    const extraSuffix = slot === "extra" ? ":" + extraIndex : "";
    return {
      key: dayId + ":" + slot + extraSuffix,
      slot,
      slotLabel: SLOT_LABELS[slot] || slot,
      recipeId: recipe.id,
      name: recipe.name,
      portionLabel: portion.label,
      serving: portion.serving,
      macros: clone(portion.macros),
      ingredients: clone(portion.ingredients || []),
      minutes: recipe.minutes,
    };
  }

  function plannedMeals(dayId, day) {
    const meals = [mealItem(dayId, day, "smoothie")];
    if (day.mode === "twoMeal" && day.lunch) {
      const lunch = mealItem(dayId, day, "lunch", day.lunch);
      if (lunch) meals.push(lunch);
    }
    if (day.dinner) {
      const dinner = mealItem(dayId, day, "dinner", day.dinner);
      if (dinner) meals.push(dinner);
    }
    if (day.snack) {
      const snack = mealItem(dayId, day, "snack", day.snack);
      if (snack) meals.push(snack);
    }
    if (day.eveningCap) {
      const cap = mealItem(dayId, day, "eveningCap", day.eveningCap);
      if (cap) meals.push(cap);
    }
    (day.extras || []).forEach((recipeId, index) => {
      const extra = mealItem(dayId, day, "extra", recipeId, index);
      if (extra) meals.push(extra);
    });
    return meals;
  }

  function sumMeals(meals, eatenMap) {
    return meals.reduce((total, meal) => {
      if (eatenMap && !eatenMap[meal.key]) return total;
      return addMacros(total, meal.macros);
    }, zeroMacros());
  }

  function daySummary(dayId, day, eatenMap) {
    const meals = plannedMeals(dayId, day);
    const planned = sumMeals(meals);
    const eaten = sumMeals(meals, eatenMap || {});
    const targets = targetsFor(day);
    return {
      meals,
      planned,
      eaten,
      targets,
      remainingKcal: round1(targets.kcal - eaten.kcal),
      remainingProtein: round1(targets.protein - eaten.protein),
      plannedRemainingKcal: round1(targets.kcal - planned.kcal),
      plannedRemainingProtein: round1(targets.protein - planned.protein),
    };
  }

  const SHOP_ALIASES = {
    "oven-braised mexican chicken, cooked": { name: "Chicken thighs or breasts", qtyFactor: 1.3 },
    "shawarma-spiced chicken, cooked": { name: "Chicken thighs or breasts", qtyFactor: 1.3 },
    "chicken breast, cooked and chopped": { name: "Chicken breast", qtyFactor: 1.3 },
    "93/7 ground beef, cooked": { name: "93/7 ground beef", qtyFactor: 1.33 },
    "rotisserie chicken, shredded": { name: "Rotisserie chicken", qtyFactor: 1 },
    "bone-broth jasmine rice, cooked": { name: "Jasmine rice, dry", qtyFactor: 0.34 },
  };

  function shopItem(item) {
    const alias = SHOP_ALIASES[normalizeName(item.name)];
    if (!alias) return item;
    return {
      name: alias.name,
      qty: (Number(item.qty) || 0) * alias.qtyFactor,
      unit: item.unit,
      store: item.store,
    };
  }

  function normalizeName(name) {
    return String(name || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  }

  function canonicalMeasure(item) {
    const unit = String(item.unit || "").toLowerCase();
    const qty = Number(item.qty) || 0;
    if (unit === "tbsp") return { qty: qty * 3, unit: "tsp" };
    if (unit === "cup") return { qty: qty * 48, unit: "tsp" };
    return { qty, unit: item.unit };
  }

  function prettyMeasure(qty, unit) {
    if (unit === "tsp") {
      if (qty >= 48) return { qty: qty / 48, unit: "cup" };
      if (qty >= 3) return { qty: qty / 3, unit: "tbsp" };
    }
    return { qty, unit };
  }

  function mergeKey(item) {
    const measured = canonicalMeasure(item);
    return [normalizeName(item.name), measured.unit, item.store].join("|");
  }

  function formatQty(qty, unit) {
    const n = Number(qty) || 0;
    if (unit === "g" || unit === "ml") return String(Math.round(n));
    const rounded = Math.round(n * 100) / 100;
    if (Math.abs(rounded - Math.round(rounded)) < 0.001) return String(Math.round(rounded));
    return String(rounded);
  }

  function buildShoppingList(week) {
    const merged = {};
    DAYS.forEach((dayMeta) => {
      const day = week[dayMeta.id];
      if (!day) return;
      plannedMeals(dayMeta.id, day).forEach((meal) => {
        (meal.ingredients || []).forEach((raw) => {
          const item = shopItem(raw);
          const measured = canonicalMeasure(item);
          const key = mergeKey(item);
          if (!merged[key]) {
            merged[key] = {
              key,
              name: item.name,
              qty: 0,
              unit: measured.unit,
              store: item.store,
            };
          }
          merged[key].qty += measured.qty;
        });
      });
    });

    const groups = {
      Costco: [],
      "Trader Joe's": [],
      "Other/Pantry": [],
    };
    Object.keys(merged)
      .sort((a, b) => merged[a].name.localeCompare(merged[b].name))
      .forEach((key) => {
        const item = merged[key];
        const pretty = prettyMeasure(item.qty, item.unit);
        item.qty = pretty.qty;
        item.unit = pretty.unit;
        item.qtyLabel = formatQty(item.qty, item.unit) + " " + item.unit;
        const store = groups[item.store] ? item.store : "Other/Pantry";
        groups[store].push(item);
      });
    return groups;
  }

  function modeLabel(mode) {
    return mode === "twoMeal" ? "2-Meal Day" : "1-Meal Shift";
  }

  function formatMacroLine(macros) {
    return (
      Math.round(macros.kcal) +
      " kcal · " +
      round1(macros.protein) +
      " g P · " +
      round1(macros.carbs) +
      " g C · " +
      round1(macros.fat) +
      " g F"
    );
  }

  function copyTodayText(dayId, day, eatenMap, date) {
    const summary = daySummary(dayId, day, eatenMap);
    const dayMeta = DAYS.find((d) => d.id === dayId);
    const lines = [
      "Hector macros — " + (dayMeta ? dayMeta.label : dayId) + (date ? " " + date : ""),
      "Mode: " + modeLabel(day.mode),
      "Smoothie: " + (day.smoothie === "berry" ? "Berry" : "Apple"),
      "Steps: " + (day.steps20k ? "20k+ (+250 kcal)" : "Normal day"),
      "Target: " + formatMacroLine(summary.targets),
      "",
      "Meals:",
    ];
    summary.meals.forEach((meal) => {
      const checked = eatenMap && eatenMap[meal.key] ? "[x]" : "[ ]";
      lines.push(
        checked +
          " " +
          meal.slotLabel +
          ": " +
          meal.name +
          " (" +
          meal.portionLabel +
          ") — " +
          formatMacroLine(meal.macros)
      );
    });
    lines.push("");
    lines.push("Eaten: " + formatMacroLine(summary.eaten));
    lines.push("Planned: " + formatMacroLine(summary.planned));
    lines.push(
      "Remaining vs target: " +
        Math.round(summary.remainingKcal) +
        " kcal, " +
        round1(summary.remainingProtein) +
        " g protein"
    );
    return lines.join("\n");
  }

  function copyWeekText(week) {
    const lines = ["Hector weekly meal plan", ""];
    DAYS.forEach((dayMeta) => {
      const day = week[dayMeta.id];
      const summary = daySummary(dayMeta.id, day, {});
      lines.push(
        dayMeta.label +
          " · " +
          modeLabel(day.mode) +
          " · " +
          (day.smoothie === "berry" ? "Berry" : "Apple") +
          (day.steps20k ? " · 20k+ steps" : "")
      );
      summary.meals.forEach((meal) => {
        lines.push("  - " + meal.slotLabel + ": " + meal.name + " (" + meal.portionLabel + ")");
      });
      lines.push(
        "  Projected: " +
          Math.round(summary.planned.kcal) +
          " kcal / " +
          round1(summary.planned.protein) +
          " g protein"
      );
      lines.push("");
    });
    return lines.join("\n").trim();
  }

  function copyShoppingText(groups, checked) {
    const lines = ["Hector shopping list", ""];
    data().STORES.forEach((store) => {
      const items = groups[store] || [];
      if (!items.length) return;
      lines.push(store);
      items.forEach((item) => {
        const mark = checked && checked[item.key] ? "[x]" : "[ ]";
        lines.push("  " + mark + " " + item.qtyLabel + " " + item.name);
      });
      lines.push("");
    });
    return lines.join("\n").trim();
  }

  function recipesForSlot(slot) {
    return data().RECIPES.filter((recipe) => {
      if (slot === "lunch") return recipe.slots.indexOf("lunch") !== -1 || recipe.category === "brunch" || recipe.category === "dinner";
      if (slot === "dinner") return recipe.category === "dinner" || recipe.slots.indexOf("dinner") !== -1;
      if (slot === "snack" || slot === "eveningCap" || slot === "extra") {
        return recipe.category === "snack" || recipe.slots.indexOf("snack") !== -1 || recipe.slots.indexOf("eveningCap") !== -1;
      }
      return true;
    });
  }

  function exportBackup(state) {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        week: state.week,
        theme: state.theme,
      },
      null,
      2
    );
  }

  function importBackup(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!parsed || !parsed.week) throw new Error("Backup is missing a week plan.");
    const week = {};
    DAYS.forEach((day) => {
      week[day.id] = Object.assign(emptyDay(), parsed.week[day.id] || {}, {
        extras: Array.isArray(parsed.week[day.id] && parsed.week[day.id].extras)
          ? parsed.week[day.id].extras
          : [],
      });
    });
    return week;
  }

  const LOGIC = {
    DAYS,
    SLOT_LABELS,
    clone,
    emptyDay,
    defaultState,
    currentWeekdayId,
    isoDate,
    recipeById,
    portionKeyFor,
    getPortion,
    addMacros,
    zeroMacros,
    round1,
    targetsFor,
    smoothieFor,
    plannedMeals,
    daySummary,
    buildShoppingList,
    modeLabel,
    formatMacroLine,
    copyTodayText,
    copyWeekText,
    copyShoppingText,
    recipesForSlot,
    exportBackup,
    importBackup,
    formatQty,
  };

  root.MEAL_LOGIC = LOGIC;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = LOGIC;
  }
})(typeof window !== "undefined" ? window : globalThis);
