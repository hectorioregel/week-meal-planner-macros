(function () {
  "use strict";

  const DATA = window.MEAL_PLANNER;
  const L = window.MEAL_LOGIC;
  const STORAGE_KEY = "hector-macro-planner-v1";

  const els = {
    today: document.getElementById("view-today"),
    week: document.getElementById("view-week"),
    shop: document.getElementById("view-shop"),
    recipes: document.getElementById("view-recipes"),
    toast: document.getElementById("toast"),
    modal: document.getElementById("modal"),
    modalTitle: document.getElementById("modal-title"),
    modalBody: document.getElementById("modal-body"),
    themeToggle: document.getElementById("theme-toggle"),
  };

  let state = loadState();
  let currentView = "today";
  let recipeFilter = "all";
  let recipeQuery = "";
  let portionView = {};

  function loadState() {
    const fallback = L.defaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      const next = Object.assign(fallback, parsed);
      next.week = L.importBackup({ week: parsed.week || fallback.week });
      next.eaten = parsed.eaten || {};
      next.shopChecked = parsed.shopChecked || {};
      next.theme = parsed.theme === "light" ? "light" : "dark";
      next.selectedDay = parsed.selectedDay || L.currentWeekdayId();
      return next;
    } catch (err) {
      return fallback;
    }
  }

  function saveState() {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        theme: state.theme,
        selectedDay: state.selectedDay,
        week: state.week,
        eaten: state.eaten,
        shopChecked: state.shopChecked,
      })
    );
  }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme);
    els.themeToggle.textContent = state.theme === "dark" ? "Light" : "Dark";
    els.themeToggle.setAttribute(
      "aria-label",
      state.theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
    );
  }

  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => els.toast.classList.remove("show"), 1800);
  }

  async function copyText(text, okMessage) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error("clipboard unavailable");
      }
    } catch (err) {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      document.body.removeChild(area);
    }
    toast(okMessage || "Copied");
  }

  function setView(view) {
    currentView = view;
    els.toast.classList.remove("show");
    document.querySelectorAll("[data-view]").forEach((btn) => {
      const active = btn.getAttribute("data-view") === view;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-current", active ? "page" : "false");
    });
    document.querySelectorAll(".view").forEach((section) => {
      section.hidden = section.id !== "view-" + view;
    });
    render();
    window.scrollTo(0, 0);
  }

  function day() {
    return state.week[state.selectedDay];
  }

  function eatenMap() {
    const dateKey = L.isoDate();
    if (!state.eaten[dateKey]) state.eaten[dateKey] = {};
    return state.eaten[dateKey];
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function macroPills(macros) {
    return (
      '<div class="macro-pills">' +
      "<span>" +
      Math.round(macros.kcal) +
      " kcal</span>" +
      "<span>" +
      L.round1(macros.protein) +
      "g P</span>" +
      "<span>" +
      L.round1(macros.carbs) +
      "g C</span>" +
      "<span>" +
      L.round1(macros.fat) +
      "g F</span>" +
      "</div>"
    );
  }

  function progressRow(label, eaten, planned, target, unit) {
    const eatenPct = Math.max(0, Math.min(100, (eaten / target) * 100));
    const plannedPct = Math.max(0, Math.min(100, (planned / target) * 100));
    return (
      '<div class="progress-row">' +
      '<div class="progress-meta"><strong>' +
      label +
      "</strong><span>" +
      L.round1(eaten) +
      " eaten · " +
      L.round1(planned) +
      " planned · " +
      target +
      " " +
      unit +
      "</span></div>" +
      '<div class="bar"><i class="planned" style="width:' +
      plannedPct +
      '%"></i><i class="eaten" style="width:' +
      eatenPct +
      '%"></i></div>' +
      "</div>"
    );
  }

  function renderToday() {
    const d = day();
    const summary = L.daySummary(state.selectedDay, d, eatenMap());
    const dayButtons = L.DAYS.map((meta) => {
      const active = meta.id === state.selectedDay ? " active" : "";
      return (
        '<button class="chip' +
        active +
        '" data-action="select-day" data-day="' +
        meta.id +
        '">' +
        meta.short +
        "</button>"
      );
    }).join("");

    const mealsHtml = summary.meals
      .map((meal) => {
        const checked = eatenMap()[meal.key] ? " checked" : "";
        const swap =
          meal.slot === "smoothie"
            ? ""
            : '<button class="text-btn" data-action="swap-meal" data-slot="' +
              meal.slot +
              '" data-key="' +
              meal.key +
              '">Swap Meal</button>';
        return (
          '<article class="meal-card">' +
          '<label class="check-row">' +
          '<input type="checkbox" data-action="toggle-eaten" data-key="' +
          meal.key +
          '"' +
          checked +
          ">" +
          '<div><p class="eyebrow">' +
          escapeHtml(meal.slotLabel) +
          "</p><h3>" +
          escapeHtml(meal.name) +
          '</h3><p class="muted">' +
          escapeHtml(meal.portionLabel) +
          (meal.serving ? " · " + escapeHtml(meal.serving) : "") +
          "</p>" +
          macroPills(meal.macros) +
          "</div></label>" +
          '<div class="meal-actions">' +
          swap +
          (meal.slot === "extra"
            ? '<button class="text-btn danger" data-action="remove-extra" data-key="' +
              meal.key +
              '">Remove</button>'
            : "") +
          "</div></article>"
        );
      })
      .join("");

    els.today.innerHTML =
      '<div class="page-head"><div><p class="eyebrow">Meals Today</p><h1>' +
      L.DAYS.find((x) => x.id === state.selectedDay).label +
      "</h1></div>" +
      '<button class="primary" data-action="copy-today">Copy Today for Fit</button></div>' +
      '<div class="chip-row">' +
      dayButtons +
      "</div>" +
      '<div class="toggle-grid">' +
      '<button class="toggle' +
      (d.mode === "oneMeal" ? " active" : "") +
      '" data-action="set-mode" data-mode="oneMeal">1-Meal Shift</button>' +
      '<button class="toggle' +
      (d.mode === "twoMeal" ? " active" : "") +
      '" data-action="set-mode" data-mode="twoMeal">2-Meal Day</button>' +
      '<button class="toggle' +
      (d.smoothie === "apple" ? " active" : "") +
      '" data-action="set-smoothie" data-flavor="apple">Apple smoothie</button>' +
      '<button class="toggle' +
      (d.smoothie === "berry" ? " active" : "") +
      '" data-action="set-smoothie" data-flavor="berry">Berry smoothie</button>' +
      '<button class="toggle wide' +
      (d.steps20k ? " active" : "") +
      '" data-action="toggle-steps">20k+ Steps (+250 kcal)</button>' +
      "</div>" +
      '<section class="card progress-card">' +
      progressRow("Calories", summary.eaten.kcal, summary.planned.kcal, summary.targets.kcal, "kcal") +
      progressRow("Protein", summary.eaten.protein, summary.planned.protein, summary.targets.protein, "g") +
      progressRow("Carbs", summary.eaten.carbs, summary.planned.carbs, summary.targets.carbs, "g") +
      progressRow("Fat", summary.eaten.fat, summary.planned.fat, summary.targets.fat, "g") +
      '<p class="remaining">Remaining: <strong>' +
      Math.round(summary.remainingKcal) +
      " kcal</strong> and <strong>" +
      L.round1(summary.remainingProtein) +
      " g protein</strong></p>" +
      '<p class="muted">Planned vs target: ' +
      Math.round(summary.plannedRemainingKcal) +
      " kcal · " +
      L.round1(summary.plannedRemainingProtein) +
      " g protein still open on the plan.</p>" +
      "</section>" +
      '<div class="stack">' +
      mealsHtml +
      "</div>" +
      '<div class="action-row">' +
      (d.mode === "twoMeal" && !d.lunch
        ? '<button class="secondary" data-action="swap-meal" data-slot="lunch">Add Lunch</button>'
        : "") +
      (!d.dinner
        ? '<button class="secondary" data-action="swap-meal" data-slot="dinner">Add Dinner</button>'
        : "") +
      (!d.snack
        ? '<button class="secondary" data-action="swap-meal" data-slot="snack">Add Snack / Bridge</button>'
        : "") +
      (!d.eveningCap
        ? '<button class="secondary" data-action="swap-meal" data-slot="eveningCap">Add Evening Cap</button>'
        : "") +
      '<button class="secondary" data-action="add-snack">+ Add Snack</button>' +
      "</div>";
  }

  function daySelect(dayId, field, value, slot) {
    const options = ['<option value="">None</option>']
      .concat(
        L.recipesForSlot(slot).map((recipe) => {
          const selected = recipe.id === value ? " selected" : "";
          return (
            '<option value="' +
            recipe.id +
            '"' +
            selected +
            ">" +
            escapeHtml(recipe.name) +
            "</option>"
          );
        })
      )
      .join("");
    return (
      '<label class="field"><span>' +
      L.SLOT_LABELS[field] +
      '</span><select data-action="week-select" data-day="' +
      dayId +
      '" data-field="' +
      field +
      '">' +
      options +
      "</select></label>"
    );
  }

  function renderWeek() {
    const cards = L.DAYS.map((meta) => {
      const d = state.week[meta.id];
      const summary = L.daySummary(meta.id, d, {});
      return (
        '<article class="card week-card">' +
        '<div class="week-head"><h2>' +
        meta.label +
        "</h2><p>" +
        Math.round(summary.planned.kcal) +
        " kcal · " +
        L.round1(summary.planned.protein) +
        " g protein</p></div>" +
        '<div class="toggle-grid compact">' +
        '<button class="toggle' +
        (d.mode === "oneMeal" ? " active" : "") +
        '" data-action="week-mode" data-day="' +
        meta.id +
        '" data-mode="oneMeal">1-Meal Shift</button>' +
        '<button class="toggle' +
        (d.mode === "twoMeal" ? " active" : "") +
        '" data-action="week-mode" data-day="' +
        meta.id +
        '" data-mode="twoMeal">2-Meal Day</button>' +
        "</div>" +
        (d.mode === "twoMeal" ? daySelect(meta.id, "lunch", d.lunch, "lunch") : "") +
        daySelect(meta.id, "dinner", d.dinner, "dinner") +
        daySelect(meta.id, "snack", d.snack, "snack") +
        daySelect(meta.id, "eveningCap", d.eveningCap, "eveningCap") +
        "</article>"
      );
    }).join("");

    els.week.innerHTML =
      '<div class="page-head"><div><p class="eyebrow">Weekly Planner</p><h1>Mon–Sun</h1></div></div>' +
      '<div class="action-row">' +
      '<button class="primary" data-action="load-default-week">Load Default Week</button>' +
      '<button class="secondary" data-action="copy-week">Copy Week for Fit</button>' +
      "</div>" +
      '<div class="week-grid">' +
      cards +
      "</div>" +
      '<section class="card backup">' +
      "<h2>Backup</h2>" +
      '<p class="muted">Export or import the week JSON so Monika can share the same plan.</p>' +
      '<div class="action-row">' +
      '<button class="secondary" data-action="export-week">Export JSON</button>' +
      '<button class="secondary" data-action="import-week">Import JSON</button>' +
      "</div>" +
      '<textarea id="backup-json" rows="6" placeholder="Paste week JSON here to import"></textarea>' +
      "</section>";
  }

  function renderShop() {
    const groups = L.buildShoppingList(state.week);
    const html = DATA.STORES.map((store) => {
      const items = groups[store] || [];
      const rows = items
        .map((item) => {
          const checked = state.shopChecked[item.key] ? " checked" : "";
          return (
            '<label class="shop-row">' +
            '<input type="checkbox" data-action="toggle-shop" data-key="' +
            escapeHtml(item.key) +
            '"' +
            checked +
            ">" +
            "<span><strong>" +
            escapeHtml(item.qtyLabel) +
            "</strong> " +
            escapeHtml(item.name) +
            "</span></label>"
          );
        })
        .join("");
      return (
        '<section class="card"><h2>' +
        store +
        "</h2>" +
        (rows || '<p class="muted">Nothing needed from this store.</p>') +
        "</section>"
      );
    }).join("");

    els.shop.innerHTML =
      '<div class="page-head"><div><p class="eyebrow">Shopping List</p><h1>This week</h1></div></div>' +
      '<p class="muted">Generated from the Weekly Planner. Duplicate ingredients are merged.</p>' +
      '<div class="action-row">' +
      '<button class="primary" data-action="copy-shop">Copy Shopping List</button>' +
      '<button class="secondary" data-action="clear-shop">Clear Checked</button>' +
      "</div>" +
      html;
  }

  function recipeCard(recipe) {
    const keys = Object.keys(recipe.portions);
    const active = portionView[recipe.id] || (recipe.portions.oneMeal ? "oneMeal" : keys[0]);
    const portion = recipe.portions[active] || recipe.portions[keys[0]];
    const toggles = keys
      .map((key) => {
        const label = recipe.portions[key].label;
        return (
          '<button class="toggle' +
          (key === active ? " active" : "") +
          '" data-action="portion-view" data-id="' +
          recipe.id +
          '" data-portion="' +
          key +
          '">' +
          escapeHtml(label) +
          "</button>"
        );
      })
      .join("");
    const shop = (portion.ingredients || [])
      .map(
        (item) =>
          "<li><span>" +
          escapeHtml(item.qty + " " + item.unit + " " + item.name) +
          '</span><em>' +
          escapeHtml(item.store) +
          "</em></li>"
      )
      .join("");
    const steps = (recipe.batchPrep || [])
      .map((step) => "<li>" + escapeHtml(step) + "</li>")
      .join("");
    return (
      '<article class="card recipe-card">' +
      '<div class="recipe-top"><div><p class="eyebrow">' +
      categoryLabel(recipe.category) +
      "</p><h2>" +
      escapeHtml(recipe.name) +
      "</h2></div>" +
      (recipe.rating ? '<span class="rating">' + escapeHtml(recipe.rating) + "</span>" : "") +
      "</div>" +
      '<p class="muted">' +
      recipe.minutes +
      " min · " +
      escapeHtml((recipe.equipment || []).join(" · ")) +
      "</p>" +
      "<p>" +
      escapeHtml(recipe.summary) +
      "</p>" +
      '<div class="toggle-grid compact">' +
      toggles +
      "</div>" +
      "<p><strong>" +
      escapeHtml(portion.serving || portion.label) +
      "</strong></p>" +
      macroPills(portion.macros) +
      "<h3>Batch-prep instructions</h3><ol>" +
      steps +
      "</ol>" +
      '<h3>Shopping items</h3><ul class="shop-mini">' +
      shop +
      "</ul>" +
      (recipe.callout ? '<p class="callout">Call-out backup: ' + escapeHtml(recipe.callout) + "</p>" : "") +
      '<div class="action-row">' +
      (recipe.source
        ? '<a class="secondary link-btn" href="' +
          recipe.source +
          '" target="_blank" rel="noopener noreferrer">Source</a>'
        : "") +
      '<button class="primary" data-action="add-to-day" data-id="' +
      recipe.id +
      '">Add to Day...</button>' +
      "</div></article>"
    );
  }

  function categoryLabel(category) {
    if (category === "brunch") return "Brunch / Lunch";
    if (category === "dinner") return "Dinner";
    if (category === "snack") return "Snacks & Bridges";
    if (category === "batch") return "Batch Prep Guide";
    return category;
  }

  function renderRecipes() {
    const filters = [
      ["all", "All"],
      ["brunch", "Brunch / Lunch"],
      ["dinner", "Dinner"],
      ["snack", "Snacks & Bridges"],
      ["batch", "Batch Prep Guide"],
    ]
      .map((pair) => {
        const active = recipeFilter === pair[0] ? " active" : "";
        return (
          '<button class="chip' +
          active +
          '" data-action="recipe-filter" data-filter="' +
          pair[0] +
          '">' +
          pair[1] +
          "</button>"
        );
      })
      .join("");

    const query = recipeQuery.trim().toLowerCase();
    const recipes = DATA.RECIPES.filter((recipe) => {
      const catOk = recipeFilter === "all" || recipe.category === recipeFilter;
      const text = (recipe.name + " " + recipe.summary).toLowerCase();
      return catOk && (!query || text.indexOf(query) !== -1);
    });

    let extra = "";
    const batchText = (
      DATA.BATCH_PREP.name +
      " " +
      DATA.BATCH_PREP.summary +
      " 5-min call-out backups"
    ).toLowerCase();
    const showBatch =
      (recipeFilter === "all" || recipeFilter === "batch") &&
      (!query || batchText.indexOf(query) !== -1);
    if (showBatch) {
      extra +=
        '<article class="card recipe-card"><p class="eyebrow">Batch Prep Guide</p><h2>' +
        escapeHtml(DATA.BATCH_PREP.name) +
        '</h2><p class="muted">' +
        DATA.BATCH_PREP.minutes +
        " min · " +
        DATA.BATCH_PREP.equipment.join(" · ") +
        "</p><p>" +
        escapeHtml(DATA.BATCH_PREP.summary) +
        "</p><ol>" +
        DATA.BATCH_PREP.steps.map((step) => "<li>" + escapeHtml(step) + "</li>").join("") +
        "</ol><h3>Yields</h3><ul>" +
        DATA.BATCH_PREP.yields.map((line) => "<li>" + escapeHtml(line) + "</li>").join("") +
        '</ul><h3>Shopping items</h3><ul class="shop-mini">' +
        DATA.BATCH_PREP.shopping
          .map(
            (item) =>
              "<li><span>" +
              escapeHtml(item.qty + " " + item.unit + " " + item.name) +
              "</span><em>" +
              escapeHtml(item.store) +
              "</em></li>"
          )
          .join("") +
        "</ul></article>" +
        '<article class="card recipe-card"><p class="eyebrow">Batch Prep Guide</p><h2>5-Min Call-Out Backups</h2><ul>' +
        DATA.CALLOUT_BACKUPS.map(
          (item) =>
            "<li><strong>" +
            escapeHtml(item.name) +
            "</strong> · " +
            item.minutes +
            " min — " +
            escapeHtml(item.detail) +
            "</li>"
        ).join("") +
        "</ul></article>";
    }

    els.recipes.innerHTML =
      '<div class="page-head"><div><p class="eyebrow">Batch-Prep Recipe Book</p><h1>' +
      recipes.length +
      (recipes.length === 1 ? " recipe" : " recipes") +
      "</h1></div></div>" +
      '<input class="search" id="recipe-search" type="search" placeholder="Search recipes" value="' +
      escapeHtml(recipeQuery) +
      '">' +
      '<div class="chip-row">' +
      filters +
      "</div>" +
      extra +
      recipes.map(recipeCard).join("");
  }

  function render() {
    applyTheme();
    if (currentView === "today") renderToday();
    if (currentView === "week") renderWeek();
    if (currentView === "shop") renderShop();
    if (currentView === "recipes") renderRecipes();
  }

  function openModal(title, bodyHtml) {
    els.modalTitle.textContent = title;
    els.modalBody.innerHTML = bodyHtml;
    els.modal.hidden = false;
  }

  function closeModal() {
    els.modal.hidden = true;
    els.modalBody.innerHTML = "";
  }

  function pickerHtml(slot, dayId) {
    return L.recipesForSlot(slot)
      .map((recipe) => {
        const d = state.week[dayId];
        const key = L.portionKeyFor(recipe, d, slot);
        const portion = L.getPortion(recipe, key);
        return (
          '<button class="picker-row" data-action="pick-recipe" data-day="' +
          dayId +
          '" data-slot="' +
          slot +
          '" data-id="' +
          recipe.id +
          '"><strong>' +
          escapeHtml(recipe.name) +
          "</strong><span>" +
          (portion ? L.formatMacroLine(portion.macros) : "") +
          "</span></button>"
        );
      })
      .join("");
  }

  function assignMeal(dayId, slot, recipeId) {
    const d = state.week[dayId];
    if (slot === "extra") {
      d.extras = d.extras || [];
      d.extras.push(recipeId);
    } else {
      d[slot] = recipeId;
    }
    saveState();
    closeModal();
    render();
  }

  function onClick(event) {
    const btn = event.target.closest("[data-action], [data-view]");
    if (!btn) return;
    if (btn.hasAttribute("data-view")) {
      setView(btn.getAttribute("data-view"));
      return;
    }
    const action = btn.getAttribute("data-action");
    if (action === "select-day") {
      state.selectedDay = btn.getAttribute("data-day");
      saveState();
      render();
    } else if (action === "set-mode") {
      day().mode = btn.getAttribute("data-mode");
      if (day().mode === "oneMeal") day().lunch = null;
      saveState();
      render();
    } else if (action === "set-smoothie") {
      day().smoothie = btn.getAttribute("data-flavor");
      saveState();
      render();
    } else if (action === "toggle-steps") {
      day().steps20k = !day().steps20k;
      saveState();
      render();
    } else if (action === "copy-today") {
      copyText(
        L.copyTodayText(state.selectedDay, day(), eatenMap(), L.isoDate()),
        "Today copied for Fit"
      );
    } else if (action === "swap-meal") {
      const slot = btn.getAttribute("data-slot");
      openModal("Swap " + (L.SLOT_LABELS[slot] || "meal"), pickerHtml(slot, state.selectedDay));
    } else if (action === "add-snack") {
      openModal("+ Add Snack", pickerHtml("extra", state.selectedDay));
    } else if (action === "pick-recipe") {
      assignMeal(btn.getAttribute("data-day"), btn.getAttribute("data-slot"), btn.getAttribute("data-id"));
    } else if (action === "remove-extra") {
      const key = btn.getAttribute("data-key");
      const index = Number(key.split(":").pop());
      day().extras.splice(index, 1);
      saveState();
      render();
    } else if (action === "week-mode") {
      const target = state.week[btn.getAttribute("data-day")];
      target.mode = btn.getAttribute("data-mode");
      if (target.mode === "oneMeal") target.lunch = null;
      saveState();
      render();
    } else if (action === "load-default-week") {
      const fresh = L.defaultState();
      state.week = fresh.week;
      saveState();
      render();
      toast("Default week loaded");
    } else if (action === "copy-week") {
      copyText(L.copyWeekText(state.week), "Week copied for Fit");
    } else if (action === "export-week") {
      const json = L.exportBackup(state);
      const area = document.getElementById("backup-json");
      if (area) area.value = json;
      copyText(json, "Week JSON copied");
    } else if (action === "import-week") {
      const area = document.getElementById("backup-json");
      try {
        state.week = L.importBackup(area.value);
        saveState();
        render();
        toast("Week imported");
      } catch (err) {
        toast("Could not import that JSON");
      }
    } else if (action === "copy-shop") {
      copyText(L.copyShoppingText(L.buildShoppingList(state.week), state.shopChecked), "Shopping list copied");
    } else if (action === "clear-shop") {
      state.shopChecked = {};
      saveState();
      render();
    } else if (action === "recipe-filter") {
      recipeFilter = btn.getAttribute("data-filter");
      render();
    } else if (action === "portion-view") {
      portionView[btn.getAttribute("data-id")] = btn.getAttribute("data-portion");
      render();
    } else if (action === "add-to-day") {
      const recipe = L.recipeById(btn.getAttribute("data-id"));
      const dayOptions = L.DAYS.map(
        (meta) => '<option value="' + meta.id + '">' + meta.label + "</option>"
      ).join("");
      const slotOptions = (recipe.slots || ["dinner"])
        .map((slot) => '<option value="' + slot + '">' + (L.SLOT_LABELS[slot] || slot) + "</option>")
        .join("");
      openModal(
        "Add " + recipe.name,
        '<label class="field"><span>Day</span><select id="add-day">' +
          dayOptions +
          '</select></label><label class="field"><span>Slot</span><select id="add-slot">' +
          slotOptions +
          '</select></label><button class="primary" data-action="confirm-add" data-id="' +
          recipe.id +
          '">Add to plan</button>'
      );
      const daySelectEl = document.getElementById("add-day");
      if (daySelectEl) daySelectEl.value = state.selectedDay;
    } else if (action === "confirm-add") {
      const dayId = document.getElementById("add-day").value;
      const slot = document.getElementById("add-slot").value;
      const target = state.week[dayId];
      if (slot === "lunch" && target.mode !== "twoMeal") target.mode = "twoMeal";
      assignMeal(dayId, slot, btn.getAttribute("data-id"));
      toast("Added to " + dayId);
    } else if (action === "close-modal") {
      closeModal();
    }
  }

  function onChange(event) {
    const target = event.target;
    if (target.matches("[data-action='toggle-eaten']")) {
      eatenMap()[target.getAttribute("data-key")] = target.checked;
      saveState();
      render();
    } else if (target.matches("[data-action='toggle-shop']")) {
      state.shopChecked[target.getAttribute("data-key")] = target.checked;
      saveState();
    } else if (target.matches("[data-action='week-select']")) {
      const d = state.week[target.getAttribute("data-day")];
      d[target.getAttribute("data-field")] = target.value || null;
      saveState();
      render();
    } else if (target.id === "recipe-search") {
      recipeQuery = target.value;
      render();
      const search = document.getElementById("recipe-search");
      if (search) {
        search.focus();
        search.setSelectionRange(recipeQuery.length, recipeQuery.length);
      }
    }
  }

  document.addEventListener("click", onClick);
  document.addEventListener("change", onChange);
  document.addEventListener("input", function (event) {
    if (event.target.id === "recipe-search") onChange(event);
  });
  els.themeToggle.addEventListener("click", function () {
    state.theme = state.theme === "dark" ? "light" : "dark";
    saveState();
    applyTheme();
  });
  els.modal.addEventListener("click", function (event) {
    if (event.target === els.modal) closeModal();
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("./sw.js").catch(function () {});
    });
  }

  applyTheme();
  setView("today");
})();
