let budgetsManifest = null;
let currentCategory = "Krisår";
let currentScenario = null;

// Aktivt simuleringstillstånd
let simState = null;
let selectedFocusId = null;
let yearLog = [];
let year4Checkpoint = null;

document.addEventListener("DOMContentLoaded", async () => {
  const headerTitle = document.getElementById("header-title");
  if (headerTitle) {
    headerTitle.onclick = () => showHome();
  }

  await loadBudgetsManifest();

  if (budgetsManifest && budgetsManifest.defaultCategory) {
    currentCategory = budgetsManifest.defaultCategory;
  }

  renderHome();

  const urlParams = new URLSearchParams(window.location.search);
  const budgetId = urlParams.get("budget");
  if (budgetId) {
    openScenarioSetup(budgetId);
  }
});

async function loadBudgetsManifest() {
  try {
    const response = await fetch(`data/budgets.json?v=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Kunde inte ladda data/budgets.json");
    budgetsManifest = await response.json();
  } catch (error) {
    console.error("Fel vid laddning av budgets.json:", error);
  }
}

function applyCategoryTheme(categoryId) {
  if (!budgetsManifest || !budgetsManifest.categories) return;
  const catObj = budgetsManifest.categories.find(c => c.id === categoryId);

  const titleEl = document.getElementById("active-category-title");
  const descEl = document.getElementById("active-category-desc");

  if (catObj) {
    if (titleEl) titleEl.textContent = catObj.label || catObj.id;
    if (descEl) {
      descEl.textContent = catObj.description || "";
      descEl.style.display = catObj.description ? "block" : "none";
    }
    if (catObj.bgColor) {
      document.documentElement.style.setProperty("--bg", catObj.bgColor);
    }
  } else {
    if (titleEl) titleEl.textContent = categoryId;
    document.documentElement.style.setProperty("--bg", "#f8f9fa");
  }
}

function renderHome() {
  applyCategoryTheme(currentCategory);
  renderHomeCards();
  renderCategorySwitcher();
}

function renderHomeCards() {
  const container = document.getElementById("scenarios-grid-container");
  if (!container || !budgetsManifest) return;

  container.innerHTML = "";

  const activeItems = (budgetsManifest.scenarios || []).filter(s => s.active !== false);
  const filtered = activeItems
    .filter(s => (s.category || "Krisår") === currentCategory)
    .sort((a, b) => (a.year || 0) - (b.year || 0));

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-category-box">
        <p>Inga scenarier inlagda i denna kategori ännu.</p>
      </div>
    `;
    return;
  }

  filtered.forEach(item => {
    const card = document.createElement("div");
    card.className = "election-card";

    card.innerHTML = `
      <h2>${item.title}</h2>
      ${item.lead ? `<p class="election-lead"><strong>${item.lead}</strong></p>` : ""}
      ${item.description ? `<p class="election-desc">${item.description}</p>` : ""}
      <div class="mode-buttons">
        <button type="button" class="mode-btn" onclick="openScenarioSetup('${item.id}')">Tillträda som finansminister →</button>
      </div>
    `;
    container.appendChild(card);
  });
}

function renderCategorySwitcher() {
  const switcherSection = document.getElementById("category-switcher-section");
  const buttonsContainer = document.getElementById("category-buttons");
  if (!switcherSection || !buttonsContainer || !budgetsManifest) return;

  const activeItems = (budgetsManifest.scenarios || []).filter(s => s.active !== false);
  const activeCatSet = new Set(activeItems.map(s => s.category || "Krisår"));
  const allCatIds = (budgetsManifest.categories || []).map(c => c.id);
  const otherCats = allCatIds.filter(id => id !== currentCategory && activeCatSet.has(id));

  if (otherCats.length > 0) {
    switcherSection.style.display = "block";
    buttonsContainer.innerHTML = "";
    otherCats.forEach(catId => {
      const catMeta = budgetsManifest.categories.find(c => c.id === catId);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "category-switch-btn";
      btn.textContent = `Visa ${(catMeta?.label || catId).toLowerCase()} →`;
      btn.onclick = () => {
        currentCategory = catId;
        renderHome();
        window.scrollTo({ top: 0, behavior: "smooth" });
      };
      buttonsContainer.appendChild(btn);
    });
  } else {
    switcherSection.style.display = "none";
  }
}

async function openScenarioSetup(scenarioId) {
  try {
    if (!budgetsManifest) await loadBudgetsManifest();

    const meta = budgetsManifest?.scenarios?.find(s => s.id === scenarioId && s.active !== false);
    if (!meta) throw new Error(`Hittade inte scenario: ${scenarioId}`);

    if (meta.category) {
      currentCategory = meta.category;
      applyCategoryTheme(currentCategory);
    }

    const res = await fetch(`data/${meta.file}?v=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`Kunde inte ladda data/${meta.file}`);
    currentScenario = await res.json();

    document.getElementById("focus-era-tag").textContent = currentScenario.era || meta.category;
    document.getElementById("focus-title").textContent = currentScenario.title;
    document.getElementById("focus-description").textContent = currentScenario.description;
    document.getElementById("focus-context").innerHTML = `<strong>Utgångsläge (${currentScenario.startYear}):</strong> ${currentScenario.context}`;

    const focusOptions = currentScenario.focusOptions || [];
    selectedFocusId = focusOptions.length > 0 ? focusOptions[0].id : null;

    renderFocusOptions();

    const bannerLink = document.getElementById("brand-banner-link");
    const headerTitle = document.getElementById("header-title");
    if (bannerLink) bannerLink.style.display = "none";
    if (headerTitle) {
      headerTitle.textContent = currentScenario.title;
      headerTitle.style.display = "block";
    }
    document.title = `${currentScenario.title} – Historisk Finansminister`;

    const taglineEl = document.getElementById("header-tagline");
    if (taglineEl) {
      taglineEl.textContent = `Mandatperiod ${currentScenario.startYear}–${currentScenario.startYear + (currentScenario.maxYears || 4)}`;
    }
    history.pushState({ budgetId: meta.id }, "", `?budget=${meta.id}`);

    switchView("view-focus");
  } catch (err) {
    console.error(err);
    alert("Kunde inte ladda scenariot.");
  }
}

function renderFocusOptions() {
  const list = document.getElementById("focus-options-list");
  list.innerHTML = "";

  (currentScenario.focusOptions || []).forEach(opt => {
    const isSelected = opt.id === selectedFocusId;
    const div = document.createElement("div");
    div.className = `focus-option-card ${isSelected ? "selected" : ""}`;
    div.setAttribute("role", "radio");
    div.setAttribute("aria-checked", isSelected ? "true" : "false");
    div.setAttribute("tabindex", "0");
    div.innerHTML = `
      <span class="focus-radio-circle" aria-hidden="true"></span>
      <div class="focus-option-body">
        <div class="focus-option-top">
          <h4>${opt.title}</h4>
          <span class="focus-option-state-pill">${isSelected ? "Vald inriktning" : "Välj"}</span>
        </div>
        <p>${opt.description}</p>
      </div>
    `;
    div.onclick = () => {
      selectedFocusId = opt.id;
      renderFocusOptions();
    };
    div.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectedFocusId = opt.id;
        renderFocusOptions();
      }
    };
    list.appendChild(div);
  });
}

function getActionsForCurrentYear() {
  if (!simState.survivalMode) {
    const yearlyList = currentScenario.yearlyActions || [];
    return yearlyList[simState.yearIndex - 1] || [];
  }

  // Överlevnadsläge (år 5+): varierat urval om 6 åtgärder beroende på om budgeten visar över- eller underskott
  const proj = calculateYearProjection(simState);
  const survivalPools = currentScenario.survivalActions || {
    deficit: [
      {
        id: "surv_def_tariff",
        title: "Höj tullar och gränsavgifter",
        tag: "Inkomster",
        description: "Tillfällig förstärkning via import- och konsumtionsavgifter.",
        revenueDeltas: { consumption_tax: 0.02 },
        moodEffects: { popular: 2, elite: 4 }
      },
      {
        id: "surv_def_temp_tax",
        title: "Tillfällig krisskatt på högre inkomster",
        tag: "Inkomster",
        description: "Extra uttag på förvärvsinkomster för att täppa till underskott.",
        revenueDeltas: { income_tax: 0.02 }
      },
      {
        id: "surv_def_freeze_welfare",
        title: "Frys uppräkningar i bidragssystemen",
        tag: "Utgifter",
        description: "Håller tillbaka utbetalningarna i transfereringarna under året.",
        expenditureDeltas: { welfare: -30 }
      },
      {
        id: "surv_def_admin_cut",
        title: "Generellt sparbeting i förvaltningen",
        tag: "Utgifter",
        description: "Neddragning i myndighetsadministration och statlig drift.",
        expenditureDeltas: { defense_admin: -20 }
      },
      {
        id: "surv_def_asset_sale",
        title: "Engångsförsäljning av statliga andelar",
        tag: "Finansiering",
        description: "Ger tillfälligt kassatillskott utan skattehöjning men minskar framtida avkastning.",
        directBudgetDelta: 35,
        confidenceDelta: 2,
        growthDelta: -0.002
      },
      {
        id: "surv_def_infra_delay",
        title: "Skjut upp större väg- och baninvesteringar",
        tag: "Utgifter",
        description: "Sparar pengar i närtid men dämpar ekonomins långsiktiga kapacitet.",
        expenditureDeltas: { infrastructure: -20 }
      },
      {
        id: "surv_def_wealth_surcharge",
        title: "Extra förmögenhets- och fastighetsuttag",
        tag: "Inkomster",
        description: "Riktad skatteförstärkning på egendom och kapital.",
        revenueDeltas: { wealth_tax: 0.03 }
      },
      {
        id: "surv_def_municipal_cap",
        title: "Strama åt statsbidragen till kommunerna",
        tag: "Utgifter",
        description: "Krav på effektivisering inom kommunal vård och skola.",
        expenditureDeltas: { healthcare_school: -20 }
      }
    ],
    surplus: [
      {
        id: "surv_sur_cut_income",
        title: "Sänk inkomstskatten för löntagare",
        tag: "Inkomster",
        description: "Återför budgetutrymme till breda löntagargrupper.",
        revenueDeltas: { income_tax: -0.02 }
      },
      {
        id: "surv_sur_cut_vat",
        title: "Sänk moms och punktskatter",
        tag: "Inkomster",
        description: "Lättar trycket på hushållens vardagskonsumtion.",
        revenueDeltas: { consumption_tax: -0.02 }
      },
      {
        id: "surv_sur_boost_health",
        title: "Förstärk statsbidragen till vård och skola",
        tag: "Utgifter",
        description: "Riktar överskottsmedel till kommunal kärnverksamhet.",
        expenditureDeltas: { healthcare_school: 20 }
      },
      {
        id: "surv_sur_boost_infra",
        title: "Framtidspaket i infrastruktur och forskning",
        tag: "Utgifter",
        description: "Långsiktiga satsningar på vägar, järnvägar och teknisk utveckling.",
        expenditureDeltas: { infrastructure: 20 },
        growthDelta: 0.004
      },
      {
        id: "surv_sur_corp_cut",
        title: "Sänk bolagsskatten för nyinvesteringar",
        tag: "Näringsliv",
        description: "Stärker konkurrenskraften och investeringsviljan i näringslivet.",
        revenueDeltas: { corporate_tax: -0.02 }
      },
      {
        id: "surv_sur_debt_signal",
        title: "Fastställ extra amorteringsmål på statsskulden",
        tag: "Finanspolitik",
        description: "Tydlig signal till obligationsmarknaden som pressar räntan.",
        confidenceDelta: 5,
        moodEffects: { elite: -3 }
      },
      {
        id: "surv_sur_welfare_lift",
        title: "Höj garantinivåer i pensioner och trygghet",
        tag: "Utgifter",
        description: "Förstärker skyddsnäten för hushåll med små marginaler.",
        expenditureDeltas: { welfare: 20 }
      },
      {
        id: "surv_sur_culture_pass",
        title: "Kultur- och fritidssatsning i hela landet",
        tag: "Kultur & samhälle",
        description: "Bred satsning på bibliotek, museer och lokalt föreningsliv.",
        directBudgetDelta: -8,
        moodEffects: { popular: -4, middle: -4 }
      }
    ]
  };

  const pool = proj.balance < 0 ? (survivalPools.deficit || []) : (survivalPools.surplus || []);
  if (pool.length <= 6) return pool;

  // Rotera urvalet 6 åt gången så att år 5, 6, 7 bjuder på variation
  const offset = ((simState.yearIndex - 5) * 3) % pool.length;
  const rotated = [...pool.slice(offset), ...pool.slice(0, offset)];
  return rotated.slice(0, 6);
}

function captureEntryValues() {
  simState.revenues.forEach(r => {
    r.entryRate = r.rate;
    r.manualDelta = 0;
  });
  simState.expenditures.forEach(e => {
    e.entryAmount = e.amount;
    e.manualDelta = 0;
  });
  simState.selectedActionIds = [];
  simState.currentActions = getActionsForCurrentYear();
}

function beginMandate() {
  const init = currentScenario.initialState;
  yearLog = [];
  year4Checkpoint = null;

  simState = {
    yearIndex: 1,
    calendarYear: currentScenario.startYear,
    survivalMode: false,
    economyBase: init.economyBase,
    debt: init.debt,
    baseGrowth: init.baseGrowth,
    growthMomentum: 0,
    baseInterestRate: init.baseInterestRate,
    marketConfidence: init.marketConfidence,
    moods: {
      popular: init.moods.popular,
      middle: init.moods.middle,
      elite: init.moods.elite
    },
    revenues: currentScenario.revenues.map(r => ({
      ...r,
      entryRate: r.rate,
      manualDelta: 0
    })),
    expenditures: currentScenario.expenditures.map(e => ({
      ...e,
      entryAmount: e.amount,
      manualDelta: 0
    })),
    selectedActionIds: [],
    currentActions: [],
    activeEvent: null
  };

  simState.currentActions = getActionsForCurrentYear();

  renderSimulationView();
  switchView("view-sim");
}

// Beräknar och synkar reglagevärden utifrån ingångsvärde + valda åtgärder + manuell justering
function syncSlidersFromState(updateInputs = true) {
  const activeActions = (simState.currentActions || []).filter(a =>
    simState.selectedActionIds.includes(a.id)
  );

  simState.revenues.forEach((rev, idx) => {
    let actionDelta = 0;
    activeActions.forEach(act => {
      if (act.revenueDeltas && typeof act.revenueDeltas[rev.id] === "number") {
        actionDelta += act.revenueDeltas[rev.id];
      }
    });
    const raw = rev.entryRate + actionDelta + (rev.manualDelta || 0);
    const clamped = clamp(Math.round(raw * 100) / 100, rev.min, rev.max);
    rev.rate = clamped;
    if (updateInputs) {
      const slider = document.querySelector(`input[data-rev-idx="${idx}"]`);
      if (slider) slider.value = rev.rate;
    }
  });

  simState.expenditures.forEach((exp, idx) => {
    let actionDelta = 0;
    activeActions.forEach(act => {
      if (act.expenditureDeltas && typeof act.expenditureDeltas[exp.id] === "number") {
        actionDelta += act.expenditureDeltas[exp.id];
      }
    });
    const raw = exp.entryAmount + actionDelta + (exp.manualDelta || 0);
    const stepped = Math.round(raw / exp.step) * exp.step;
    const clamped = clamp(stepped, exp.min, exp.max);
    exp.amount = clamped;
    if (updateInputs) {
      const slider = document.querySelector(`input[data-exp-idx="${idx}"]`);
      if (slider) slider.value = exp.amount;
    }
  });
}

function toggleActionSelection(actionId) {
  const idx = simState.selectedActionIds.indexOf(actionId);
  if (idx >= 0) {
    simState.selectedActionIds.splice(idx, 1);
  } else {
    simState.selectedActionIds.push(actionId);
  }
  syncSlidersFromState(true);
  renderActionsChecklist();
  updateLivePreview();
}

function resetSingleRevenue(idx) {
  const rev = simState.revenues[idx];
  if (!rev) return;
  rev.manualDelta = 0;
  simState.selectedActionIds = simState.selectedActionIds.filter(aid => {
    const act = (simState.currentActions || []).find(a => a.id === aid);
    return !(act && act.revenueDeltas && act.revenueDeltas[rev.id]);
  });
  syncSlidersFromState(true);
  renderActionsChecklist();
  updateLivePreview();
}

function resetSingleExpenditure(idx) {
  const exp = simState.expenditures[idx];
  if (!exp) return;
  exp.manualDelta = 0;
  simState.selectedActionIds = simState.selectedActionIds.filter(aid => {
    const act = (simState.currentActions || []).find(a => a.id === aid);
    return !(act && act.expenditureDeltas && act.expenditureDeltas[exp.id]);
  });
  syncSlidersFromState(true);
  renderActionsChecklist();
  updateLivePreview();
}

function resetAllSliders() {
  simState.selectedActionIds = [];
  simState.revenues.forEach(rev => {
    rev.manualDelta = 0;
  });
  simState.expenditures.forEach(exp => {
    exp.manualDelta = 0;
  });
  syncSlidersFromState(true);
  renderActionsChecklist();
  updateLivePreview();
}

// --- BERÄKNINGSMOTOR MED TYDLIG TILLVÄXTDYNAMIK, INDIREKTA EFFEKTER & TVÅSTEGADE VARNINGAR ---
function calculateYearProjection(state) {
  const ev = state.activeEvent?.effects || {};
  const effectiveEconomyBase = state.economyBase * (1 + (ev.economyBaseMod || 0));

  const sliderWarnings = {}; // id -> { level: "warn-caution" | "warn-stop", text: string }

  let totalRevenue = 0;
  let growthEffectFromTaxes = 0;
  let taxBaseDragNextYear = 0;
  let worsenedSparks = 0;

  let moodDelta = {
    popular: ev.popularMood || 0,
    middle: ev.middleMood || 0,
    elite: ev.eliteMood || 0
  };

  let directBudgetDelta = 0;
  let directConfidenceDelta = 0;
  let directGrowthDelta = 0;

  const activeActions = (state.currentActions || []).filter(a =>
    (state.selectedActionIds || []).includes(a.id)
  );
  activeActions.forEach(act => {
    if (act.moodEffects) {
      moodDelta.popular += act.moodEffects.popular || 0;
      moodDelta.middle += act.moodEffects.middle || 0;
      moodDelta.elite += act.moodEffects.elite || 0;
    }
    if (typeof act.directBudgetDelta === "number") {
      directBudgetDelta += act.directBudgetDelta;
    }
    if (typeof act.confidenceDelta === "number") {
      directConfidenceDelta += act.confidenceDelta;
    }
    if (typeof act.growthDelta === "number") {
      directGrowthDelta += act.growthDelta;
    }
  });

  const revenueDetails = state.revenues.map(rev => {
    const highWarn = rev.highWarnThreshold ?? (rev.defaultRate + 0.05);
    const highStop = rev.highStopThreshold ?? (rev.defaultRate + 0.09);
    const lowWarn = rev.lowWarnThreshold ?? Math.max(rev.min + 0.02, rev.defaultRate - 0.06);
    const lowStop = rev.lowStopThreshold ?? Math.max(rev.min + 0.01, rev.defaultRate - 0.10);
    const slope = rev.lafferSlope ?? 1.5;

    const excessHigh = Math.max(0, rev.rate - highWarn);
    const lafferPenalty = Math.pow(excessHigh, 1.3) * slope;
    const baseEfficiency = 1 - (rev.elasticity || 0.22) * rev.rate;
    const efficiency = Math.max(0.20, baseEfficiency - lafferPenalty);

    const amount = Math.round(effectiveEconomyBase * rev.baseShare * rev.rate * efficiency);
    totalRevenue += amount;

    const entryRate = rev.entryRate ?? rev.defaultRate;
    const deltaFromEntry = rev.rate - entryRate;
    if (deltaFromEntry > 0.004) worsenedSparks += 1;

    growthEffectFromTaxes -= deltaFromEntry * (rev.growthSensitivity || 0.16);

    if (rev.rate >= highStop) {
      taxBaseDragNextYear += excessHigh * 0.18;
      sliderWarnings[rev.id] = {
        level: "warn-stop",
        text: rev.highStopText || "🛑 Rekommenderat stopp: extremt skattetryck driver fram skatteflykt, minskat arbetsutbud och kraftig urholkning av skattebasen."
      };
    } else if (rev.rate >= highWarn) {
      taxBaseDragNextYear += excessHigh * 0.12;
      sliderWarnings[rev.id] = {
        level: "warn-caution",
        text: rev.highWarningText || "⚠ Varning: högt skattetryck ökar risken för beteendeförändringar och bromsar skattebasen nästa år."
      };
    } else if (rev.rate <= lowStop) {
      sliderWarnings[rev.id] = {
        level: "warn-stop",
        text: rev.lowStopText || "🛑 Rekommenderat stopp: kraftigt urholkad skattebas skapar ett djupt intäktsbortfall och oro på kreditmarknaden."
      };
    } else if (rev.rate <= lowWarn) {
      sliderWarnings[rev.id] = {
        level: "warn-caution",
        text: rev.lowWarningText || "⚠ Varning: låg skattesats minskar statens intäkter och riskerar större underskott."
      };
    }

    if (rev.moodImpact) {
      moodDelta.popular += deltaFromEntry * 220 * (rev.moodImpact.popular || 0);
      moodDelta.middle += deltaFromEntry * 220 * (rev.moodImpact.middle || 0);
      moodDelta.elite += deltaFromEntry * 220 * (rev.moodImpact.elite || 0);
    }

    return { id: rev.id, name: rev.name, rate: rev.rate, amount };
  });

  let chosenExpenditure = 0;
  let growthBoostFromSpending = 0;
  let confidencePenaltyFromState = 0;

  state.expenditures.forEach(exp => {
    chosenExpenditure += exp.amount;

    const entryVal = exp.entryAmount ?? exp.baseline;
    const deltaFromEntry = exp.amount - entryVal;
    if (deltaFromEntry < -5) worsenedSparks += 1;

    growthBoostFromSpending += (deltaFromEntry / 100) * (exp.growthSensitivity || 0);

    if (exp.moodImpact) {
      moodDelta.popular -= (deltaFromEntry / 10) * 1.45 * (exp.moodImpact.popular || 0);
      moodDelta.middle -= (deltaFromEntry / 10) * 1.45 * (exp.moodImpact.middle || 0);
      moodDelta.elite -= (deltaFromEntry / 10) * 1.45 * (exp.moodImpact.elite || 0);
    }

    const lowWarn = exp.minRequired ?? (exp.min + 40);
    const lowStop = exp.minStopThreshold ?? (exp.min + 15);
    const highWarn = exp.maxWarnThreshold ?? (exp.max - 45);
    const highStop = exp.maxStopThreshold ?? (exp.max - 15);

    if (exp.amount <= lowStop) {
      const shortfall = (lowWarn - exp.amount) / 10;
      confidencePenaltyFromState += shortfall * 1.5;
      moodDelta.middle += shortfall * 0.9;
      moodDelta.popular += shortfall * 0.8;
      sliderWarnings[exp.id] = {
        level: "warn-stop",
        text: exp.lowStopText || "🛑 Rekommenderat stopp: djupa nedskärningar hotar kärnverksamheten och utlöser starka protester."
      };
    } else if (exp.amount <= lowWarn) {
      const shortfall = (lowWarn - exp.amount) / 10;
      confidencePenaltyFromState += shortfall * 0.9;
      moodDelta.middle += shortfall * 0.5;
      moodDelta.popular += shortfall * 0.4;
      sliderWarnings[exp.id] = {
        level: "warn-caution",
        text: exp.lowWarningText || "⚠ Varning: låga anslag här ökar risken för kännbara nedskärningar och sämre samhällsservice."
      };
    } else if (exp.amount >= highStop) {
      const excess = (exp.amount - highWarn) / 10;
      confidencePenaltyFromState += excess * 1.4;
      sliderWarnings[exp.id] = {
        level: "warn-stop",
        text: exp.highStopText || "🛑 Rekommenderat stopp: extrem utgiftsexpansion spränger budgetramarna och undergräver förtroendet."
      };
    } else if (exp.amount >= highWarn) {
      const excess = (exp.amount - highWarn) / 10;
      confidencePenaltyFromState += excess * 0.8;
      sliderWarnings[exp.id] = {
        level: "warn-caution",
        text: exp.highWarningText || "⚠ Varning: kraftigt uppdrivna anslag tynger budgetsaldot och kan väcka långivarnas oro."
      };
    }
  });

  if (worsenedSparks >= 5) {
    const comboExtra = (worsenedSparks - 4) * 2.0;
    moodDelta.popular += comboExtra;
    moodDelta.middle += comboExtra * 0.8;
  }

  // Ränta och räntekostnad
  const debtRatio = state.debt / effectiveEconomyBase;
  const confidenceGap = Math.max(0, (52 - state.marketConfidence) / 100);
  const survivalDrag = state.survivalMode ? (state.yearIndex - 4) * 0.005 : 0;

  const interestRate = Math.max(
    0.015,
    state.baseInterestRate +
      (ev.interestRateMod || 0) +
      Math.pow(Math.max(0, debtRatio - 0.50), 2) * 0.14 +
      confidenceGap * 0.08 +
      survivalDrag
  );

  const interestCost = Math.round(state.debt * interestRate);
  const totalExpenditure = chosenExpenditure + interestCost - Math.min(0, directBudgetDelta);
  const adjustedTotalRevenue = totalRevenue + Math.max(0, directBudgetDelta);

  const balance = adjustedTotalRevenue - totalExpenditure;
  const nextDebt = Math.max(0, state.debt - balance);

  const impulse =
    growthEffectFromTaxes +
    growthBoostFromSpending +
    directGrowthDelta -
    taxBaseDragNextYear;

  const growth =
    state.baseGrowth +
    (state.growthMomentum || 0) +
    (ev.growthMod || 0) +
    impulse -
    (state.survivalMode ? 0.004 : 0);

  const nextGrowthMomentum = clamp(((state.growthMomentum || 0) * 0.55) + (impulse * 0.45), -0.025, 0.030);

  const baselineDeficit = currentScenario?.initialState?.referenceDeficit ?? -165;
  const balanceImprovement = (balance - baselineDeficit) / effectiveEconomyBase;
  let confidenceDelta = (ev.confidenceMod || 0) + directConfidenceDelta - confidencePenaltyFromState;
  confidenceDelta += balanceImprovement * 125 - 1.8;
  if (debtRatio > 0.90) confidenceDelta -= (debtRatio - 0.90) * 18;

  const nextConfidence = clamp(Math.round(state.marketConfidence + confidenceDelta), 0, 100);

  // Indirekta effekter på gruppstämningen
  if (growth < 0.012) {
    const slumpFactor = (0.012 - growth) * 100;
    moodDelta.popular += slumpFactor * 2.1;
    moodDelta.middle += slumpFactor * 1.4;
    moodDelta.elite += slumpFactor * 0.9;
  } else if (growth > 0.022) {
    const boomFactor = (growth - 0.022) * 100;
    moodDelta.popular -= boomFactor * 2.0;
    moodDelta.middle -= boomFactor * 1.8;
    moodDelta.elite -= boomFactor * 2.0;
  }

  if (nextConfidence < 38) {
    const marketStress = (38 - nextConfidence) * 0.35;
    moodDelta.elite += marketStress * 1.2;
    moodDelta.middle += marketStress * 0.8;
    moodDelta.popular += marketStress * 0.4;
  } else if (nextConfidence > 62) {
    const stabilityBonus = (nextConfidence - 62) * 0.18;
    moodDelta.elite -= stabilityBonus;
    moodDelta.middle -= stabilityBonus * 0.7;
  }

  const nextMoods = {
    popular: clamp(Math.round(state.moods.popular + moodDelta.popular), 0, 100),
    middle: clamp(Math.round(state.moods.middle + moodDelta.middle), 0, 100),
    elite: clamp(Math.round(state.moods.elite + moodDelta.elite), 0, 100)
  };

  const nextEconomyBase = Math.max(1000, Math.round(effectiveEconomyBase * (1 + growth)));

  return {
    effectiveEconomyBase,
    revenueDetails,
    totalRevenue: adjustedTotalRevenue,
    chosenExpenditure,
    interestRate,
    interestCost,
    totalExpenditure,
    balance,
    nextDebt,
    debtRatio,
    nextDebtRatio: nextDebt / Math.max(1, nextEconomyBase),
    growth,
    nextGrowthMomentum,
    nextConfidence,
    nextMoods,
    nextEconomyBase,
    sliderWarnings
  };
}

function getMoodFaceAndStatus(val) {
  if (val <= 30) return { face: "😄", status: "Nöjda", color: "#1b7a43" };
  if (val <= 55) return { face: "😐", status: "Avvaktande", color: "#495057" };
  if (val <= 79) return { face: "😠", status: "Missnöjda", color: "#c2410c" };
  return { face: "😡", status: "Krisläge", color: "#c62828" };
}

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function renderSimulationView() {
  const maxYears = currentScenario.maxYears || 4;
  const yearBadge = document.getElementById("sim-year-badge");
  const modeBadge = document.getElementById("sim-mode-badge");
  const commitBtn = document.getElementById("commit-year-btn");

  if (!simState.survivalMode) {
    yearBadge.textContent = `År ${simState.yearIndex} av ${maxYears} (${simState.calendarYear})`;
    modeBadge.style.display = "none";
    commitBtn.textContent = simState.yearIndex < maxYears
      ? `Fastställ budget för ${simState.calendarYear} →`
      : `Fastställ sista året (${simState.calendarYear}) & se utvärdering →`;
  } else {
    yearBadge.textContent = `År ${simState.yearIndex} (${simState.calendarYear})`;
    modeBadge.style.display = "inline-block";
    commitBtn.textContent = `Genomför år ${simState.calendarYear} →`;
  }

  const focusObj = (currentScenario.focusOptions || []).find(f => f.id === selectedFocusId);
  document.getElementById("sim-focus-label").textContent = focusObj ? `Fokus: ${focusObj.title}` : "";

  const eventCard = document.getElementById("event-card");
  if (simState.activeEvent) {
    eventCard.style.display = "block";
    document.getElementById("event-title").textContent = simState.activeEvent.title;
    document.getElementById("event-desc").textContent = simState.activeEvent.description;
    document.getElementById("event-effect-summary").textContent = simState.activeEvent.effectSummary;
  } else {
    eventCard.style.display = "none";
  }

  renderActionsChecklist();
  renderSliders();
  updateLivePreview();
}

function renderActionsChecklist() {
  const panel = document.getElementById("actions-panel");
  const titleEl = document.getElementById("actions-panel-title");
  const subtitleEl = document.getElementById("actions-panel-subtitle");
  const countEl = document.getElementById("actions-selected-count");
  const grid = document.getElementById("actions-checklist-grid");

  const actions = simState.currentActions || [];
  if (actions.length === 0) {
    panel.style.display = "none";
    return;
  }
  panel.style.display = "block";

  if (!simState.survivalMode) {
    const isBoom = currentScenario.scenarioType === "boom";
    titleEl.textContent = isBoom
      ? `Reformer & satsningar (${simState.calendarYear})`
      : `Åtgärdsplan (${simState.calendarYear})`;
    subtitleEl.textContent = "Välj politiska grepp i listan – reglagen under flyttas automatiskt och kan finjusteras efteråt.";
  } else {
    const proj = calculateYearProjection(simState);
    titleEl.textContent = proj.balance < 0
      ? `Kris- & saneringsval (${simState.calendarYear})`
      : `Överskottsval (${simState.calendarYear})`;
    subtitleEl.textContent = proj.balance < 0
      ? "Statsfinanserna visar underskott. Välj åtgärder för att stärka saldot eller justera reglagen manuellt."
      : "Budgeten visar överskott. Välj hur utrymmet ska användas eller justera reglagen manuellt.";
  }

  countEl.textContent = `${simState.selectedActionIds.length} valda`;
  grid.innerHTML = "";

  actions.forEach(act => {
    const isChecked = simState.selectedActionIds.includes(act.id);
    const label = document.createElement("label");
    label.className = `action-check-card ${isChecked ? "checked" : ""}`;
    label.innerHTML = `
      <input type="checkbox" ${isChecked ? "checked" : ""}>
      <div class="action-check-body">
        <div class="action-check-title-row">
          <span class="action-check-title">${act.title}</span>
          ${act.tag ? `<span class="action-check-tag">${act.tag}</span>` : ""}
        </div>
        <div class="action-check-desc">${act.description || ""}</div>
      </div>
    `;
    const checkbox = label.querySelector("input");
    checkbox.onchange = () => toggleActionSelection(act.id);
    grid.appendChild(label);
  });
}

function renderSliders() {
  const revContainer = document.getElementById("revenues-sliders");
  const expContainer = document.getElementById("expenditures-sliders");
  revContainer.innerHTML = "";
  expContainer.innerHTML = "";

  simState.revenues.forEach((rev, idx) => {
    const entryPct = Math.round((rev.entryRate ?? rev.defaultRate) * 100);
    const div = document.createElement("div");
    div.className = "slider-control";
    div.innerHTML = `
      <div class="slider-header">
        <span class="slider-title">${rev.name}</span>
        <div class="slider-header-right">
          <span class="slider-unit-badge" id="rev-badge-${rev.id}">${Math.round(rev.rate * 100)} %</span>
          <button type="button" class="reset-single-btn" id="rev-reset-${idx}" title="Återställ till årets ingångsvärde (${entryPct} %)" onclick="resetSingleRevenue(${idx})">↺</button>
        </div>
      </div>
      <div class="slider-meta-row">
        <span class="slider-desc">${rev.description || ""}</span>
        <span class="slider-entry-hint">Ingång i år: ${entryPct} %</span>
      </div>
      <input type="range" min="${rev.min}" max="${rev.max}" step="${rev.step}" value="${rev.rate}" data-rev-idx="${idx}">
      <div class="slider-warning-rect" id="rev-warn-${rev.id}"></div>
    `;
    const input = div.querySelector("input");
    input.oninput = (e) => {
      const targetVal = parseFloat(e.target.value);
      const actionDelta = (simState.currentActions || [])
        .filter(a => simState.selectedActionIds.includes(a.id))
        .reduce((sum, a) => sum + ((a.revenueDeltas && a.revenueDeltas[rev.id]) || 0), 0);
      rev.manualDelta = Math.round((targetVal - rev.entryRate - actionDelta) * 100) / 100;
      rev.rate = targetVal;
      updateLivePreview();
    };
    revContainer.appendChild(div);
  });

  simState.expenditures.forEach((exp, idx) => {
    const entryAmt = exp.entryAmount ?? exp.baseline;
    const div = document.createElement("div");
    div.className = "slider-control";
    div.innerHTML = `
      <div class="slider-header">
        <span class="slider-title">${exp.name}</span>
        <div class="slider-header-right">
          <span class="slider-unit-badge" id="exp-badge-${exp.id}">${exp.amount} enh.</span>
          <button type="button" class="reset-single-btn" id="exp-reset-${idx}" title="Återställ till årets ingångsvärde (${entryAmt} enh.)" onclick="resetSingleExpenditure(${idx})">↺</button>
        </div>
      </div>
      <div class="slider-meta-row">
        <span class="slider-desc">${exp.description || ""}</span>
        <span class="slider-entry-hint">Ingång i år: ${entryAmt} enh.</span>
      </div>
      <input type="range" min="${exp.min}" max="${exp.max}" step="${exp.step}" value="${exp.amount}" data-exp-idx="${idx}">
      <div class="slider-warning-rect" id="exp-warn-${exp.id}"></div>
    `;
    const input = div.querySelector("input");
    input.oninput = (e) => {
      const targetVal = parseInt(e.target.value, 10);
      const actionDelta = (simState.currentActions || [])
        .filter(a => simState.selectedActionIds.includes(a.id))
        .reduce((sum, a) => sum + ((a.expenditureDeltas && a.expenditureDeltas[exp.id]) || 0), 0);
      exp.manualDelta = targetVal - exp.entryAmount - actionDelta;
      exp.amount = targetVal;
      updateLivePreview();
    };
    expContainer.appendChild(div);
  });
}

function updateLivePreview() {
  const proj = calculateYearProjection(simState);

  proj.revenueDetails.forEach((r, idx) => {
    const rev = simState.revenues[idx];
    const badge = document.getElementById(`rev-badge-${r.id}`);
    if (badge) {
      badge.textContent = `${Math.round(r.rate * 100)} % → ${r.amount} enh.`;
    }
    const resetBtn = document.getElementById(`rev-reset-${idx}`);
    if (resetBtn) {
      resetBtn.disabled = Math.abs(rev.rate - rev.entryRate) < 0.0001;
    }
    updateSliderWarningBox(`rev-warn-${r.id}`, proj.sliderWarnings[r.id]);
  });

  simState.expenditures.forEach((exp, idx) => {
    const badge = document.getElementById(`exp-badge-${exp.id}`);
    if (badge) {
      badge.textContent = `${exp.amount} enh.`;
    }
    const resetBtn = document.getElementById(`exp-reset-${idx}`);
    if (resetBtn) {
      resetBtn.disabled = exp.amount === exp.entryAmount;
    }
    updateSliderWarningBox(`exp-warn-${exp.id}`, proj.sliderWarnings[exp.id]);
  });

  document.getElementById("locked-interest-value").textContent = `${proj.interestCost} enh.`;
  document.getElementById("interest-rate-detail").textContent =
    `Statsränta ${(proj.interestRate * 100).toFixed(1)} % på skuld ${simState.debt}`;

  const balEl = document.getElementById("macro-balance");
  balEl.textContent = proj.balance >= 0 ? `+${proj.balance} enh.` : `${proj.balance} enh.`;
  balEl.className = `macro-value ${proj.balance >= 0 ? "positive" : "negative"}`;
  document.getElementById("macro-balance-sub").textContent =
    proj.balance >= 0 ? "Amorterar statsskulden" : "Lånas till statsskulden";

  const debtPct = Math.round(proj.nextDebtRatio * 100);
  document.getElementById("macro-debt").textContent = `${proj.nextDebt} (${debtPct} %)`;
  document.getElementById("macro-debt-sub").textContent =
    `Nuvarande skuld: ${simState.debt} • Ränta: ${(proj.interestRate * 100).toFixed(1)} %`;

  const growthPct = (proj.growth * 100).toFixed(1);
  const growthEl = document.getElementById("macro-growth");
  growthEl.textContent = `${proj.growth >= 0 ? "+" : ""}${growthPct} %`;
  growthEl.className = `macro-value ${proj.growth >= 0.015 ? "positive" : proj.growth < 0 ? "negative" : ""}`;
  document.getElementById("macro-confidence-sub").textContent =
    `Bas: ${simState.economyBase} → ${proj.nextEconomyBase} • Förtroende: ${proj.nextConfidence}/100`;

  document.getElementById("total-rev-text").textContent = `${proj.totalRevenue} enh.`;
  document.getElementById("total-exp-text").textContent = `${proj.totalExpenditure} enh.`;
  const maxBar = Math.max(proj.totalRevenue, proj.totalExpenditure, 1050);
  document.getElementById("rev-bar-fill").style.width = `${Math.min(100, (proj.totalRevenue / maxBar) * 100)}%`;
  document.getElementById("exp-bar-fill").style.width = `${Math.min(100, (proj.totalExpenditure / maxBar) * 100)}%`;

  renderMoodBars(simState.moods, proj.nextMoods);
}

function updateSliderWarningBox(elementId, warningObj) {
  const el = document.getElementById(elementId);
  if (!el) return;
  if (!warningObj) {
    el.className = "slider-warning-rect";
    el.textContent = "";
    return;
  }
  el.className = `slider-warning-rect ${warningObj.level}`;
  el.textContent = warningObj.text;
}

function renderMoodBars(currentMoods, projectedMoods) {
  const container = document.getElementById("mood-bars-container");
  const labels = currentScenario.classLabels || {
    popular: { name: "Arbetare", desc: "Löntagare & breda hushåll" },
    middle: { name: "Medelklass", desc: "Tjänstemän & medelklass" },
    elite: { name: "Näringsliv & kapital", desc: "Företagare & kapitalägare" }
  };

  container.innerHTML = "";

  ["popular", "middle", "elite"].forEach(k => {
    const val = projectedMoods[k];
    const diff = val - currentMoods[k];
    const diffStr = diff > 0 ? `(+${diff})` : diff < 0 ? `(${diff})` : "(±0)";
    const info = getMoodFaceAndStatus(val);

    const div = document.createElement("div");
    div.className = "mood-item";
    div.innerHTML = `
      <div class="mood-item-top">
        <span>${labels[k].name}</span>
        <span style="color:${info.color};">${val}/100 ${diffStr}</span>
      </div>
      <div class="mood-face-row">
        <span class="mood-face" aria-hidden="true">${info.face}</span>
        <span class="mood-status-pill" style="color:${info.color};">${info.status}</span>
      </div>
      <div class="bar-track" style="height:8px; margin:0;">
        <div class="bar-fill" style="width:${val}%; background-color:${info.color};"></div>
      </div>
      <div class="mood-item-desc">${labels[k].desc}</div>
    `;
    container.appendChild(div);
  });
}

function commitYear() {
  const proj = calculateYearProjection(simState);
  const chosenActionTitles = (simState.currentActions || [])
    .filter(a => simState.selectedActionIds.includes(a.id))
    .map(a => a.title);

  yearLog.push({
    yearIndex: simState.yearIndex,
    calendarYear: simState.calendarYear,
    eventTitle: simState.activeEvent ? simState.activeEvent.title : "Startår",
    chosenActions: chosenActionTitles,
    revenue: proj.totalRevenue,
    expenditure: proj.totalExpenditure,
    interestCost: proj.interestCost,
    balance: proj.balance,
    debt: proj.nextDebt,
    debtRatio: proj.nextDebtRatio,
    economyBase: proj.nextEconomyBase,
    growth: proj.growth,
    confidence: proj.nextConfidence,
    moods: { ...proj.nextMoods }
  });

  simState.economyBase = proj.nextEconomyBase;
  simState.growthMomentum = proj.nextGrowthMomentum;
  simState.debt = proj.nextDebt;
  simState.marketConfidence = proj.nextConfidence;
  simState.moods = { ...proj.nextMoods };

  if (simState.marketConfidence <= 0 || proj.nextDebtRatio >= 1.6) {
    showEndSummary("bankruptcy");
    return;
  }
  if (simState.moods.popular >= 100) {
    showEndSummary("popular");
    return;
  }
  if (simState.moods.elite >= 100) {
    showEndSummary("elite");
    return;
  }
  if (simState.moods.middle >= 100) {
    showEndSummary("middle");
    return;
  }

  const maxYears = currentScenario.maxYears || 4;

  if (!simState.survivalMode && simState.yearIndex >= maxYears) {
    year4Checkpoint = JSON.parse(JSON.stringify({
      simState,
      yearLog
    }));
    showEndSummary("mandate_complete");
    return;
  }

  simState.yearIndex += 1;
  simState.calendarYear += 1;

  if (!simState.survivalMode) {
    const events = currentScenario.yearlyEvents || [];
    simState.activeEvent = events[simState.yearIndex - 2] || null;
  } else {
    simState.activeEvent = null;
  }

  captureEntryValues();

  renderSimulationView();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showEndSummary(reason) {
  const badgeEl = document.getElementById("summary-badge");
  const titleEl = document.getElementById("summary-title");
  const leadEl = document.getElementById("summary-lead");
  const survivalBtn = document.getElementById("survival-btn");
  const retryBtn = document.getElementById("retry-checkpoint-btn");

  survivalBtn.style.display = "none";
  retryBtn.style.display = year4Checkpoint ? "inline-block" : "none";

  const outcomes = currentScenario.crisisOutcomes || {
    bankruptcy: {
      badge: "Akut skuldkris",
      title: "Statsfinanserna tappade marknadens förtroende",
      lead: "Upplåningskostnaderna skenade och regeringen tvingades lämna över ansvaret."
    },
    popular: {
      badge: "Krav på avgång • Missnöje bland arbetare",
      title: "Partiet och fackföreningsrörelsen tvingade dig att avgå",
      lead: "Missnöjet bland löntagare och hushåll blev politiskt ohållbart och regeringen krävde en ny finansminister."
    },
    elite: {
      badge: "Finansiell förtroendekris • Näringsliv & kapital",
      title: "Kapitalflykt och motstånd från näringslivet fällde din linje",
      lead: "Investeringarna tvärstannade och statsministern tvingades byta ut finansministern."
    },
    middle: {
      badge: "Regeringskris • Medelklassens misstro",
      title: "Väljarflykt i samhällsmitten utlöste regeringskris",
      lead: "Utan stöd i medelklassen föll regeringens budgetunderlag i riksdagen."
    }
  };

  if (reason !== "mandate_complete" && outcomes[reason]) {
    badgeEl.textContent = `Avbrutet år ${simState.calendarYear} • ${outcomes[reason].badge}`;
    titleEl.textContent = outcomes[reason].title;
    leadEl.textContent = outcomes[reason].lead;
  } else {
    badgeEl.textContent = `Mandatperioden avslutad (${currentScenario.startYear}–${simState.calendarYear})`;
    titleEl.textContent = "Utvärdering efter fyra år vid rodret";
    leadEl.textContent = "Du tog dig igenom mandatperioden utan regerings- eller förtroendekris – här är utfallet för ditt fokus och de olika grupperna.";
    survivalBtn.style.display = "inline-block";
  }

  renderFocusEvaluation();
  renderClassesVerdict();
  renderIdeologyMatch();
  renderHistoricalFacit();
  renderYearLog();

  switchView("view-summary");
}

function renderFocusEvaluation() {
  const box = document.getElementById("summary-focus-box");
  const init = currentScenario.initialState;
  const focusObj = (currentScenario.focusOptions || []).find(f => f.id === selectedFocusId);
  if (!focusObj) {
    box.style.display = "none";
    return;
  }
  box.style.display = "block";

  const startDebtRatio = Math.round((init.debt / init.economyBase) * 100);
  const endDebtRatio = Math.round((simState.debt / simState.economyBase) * 100);
  const avgGrowth = yearLog.length > 0
    ? (yearLog.reduce((acc, y) => acc + y.growth, 0) / yearLog.length) * 100
    : 0;

  let verdictText = "";
  let achieved = false;

  if (focusObj.metric === "debt") {
    achieved = endDebtRatio <= startDebtRatio - 4 && simState.marketConfidence >= 52;
    verdictText = `Skuldkvoten gick från <strong>${startDebtRatio} %</strong> till <strong>${endDebtRatio} %</strong> och marknadsförtroendet landade på <strong>${simState.marketConfidence}/100</strong>.`;
  } else if (focusObj.metric === "popular") {
    achieved = simState.moods.popular <= init.moods.popular && simState.moods.popular <= 55;
    verdictText = `Missnöjet bland arbetare gick från <strong>${init.moods.popular}</strong> till <strong>${simState.moods.popular}/100</strong>.`;
  } else if (focusObj.metric === "growth") {
    achieved = avgGrowth >= 2.2 && simState.moods.elite <= 60;
    verdictText = `Genomsnittlig årlig tillväxt blev <strong>${avgGrowth.toFixed(1)} %</strong> (ekonomisk bas ${init.economyBase} → ${simState.economyBase}) och missnöjet hos näringsliv & kapital landade på <strong>${simState.moods.elite}/100</strong>.`;
  }

  box.innerHTML = `
    <div class="result-header">
      <span class="party-name">Ditt fokusmål: ${focusObj.title}</span>
      <span class="result-score" style="color:${achieved ? "#1b7a43" : "#b45309"};">${achieved ? "Uppfyllt" : "Delvis / Ej nått"}</span>
    </div>
    <p style="font-size:0.9rem; color:#495057; margin:6px 0 0 0;">${verdictText}</p>
  `;
}

function renderClassesVerdict() {
  const list = document.getElementById("summary-classes-list");
  const initMoods = currentScenario.initialState.moods;
  const labels = currentScenario.classLabels || {
    popular: { name: "Arbetare" },
    middle: { name: "Medelklass" },
    elite: { name: "Näringsliv & kapital" }
  };

  list.innerHTML = "";
  ["popular", "middle", "elite"].forEach(key => {
    const startVal = initMoods[key];
    const endVal = simState.moods[key];
    const diff = endVal - startVal;
    const info = getMoodFaceAndStatus(endVal);
    const statusText = diff <= -6
      ? "Lägre missnöje än vid tillträdet"
      : diff >= 12
        ? "Markant högre missnöje – stor politisk friktion"
        : "Ungefär oförändrat läge";

    list.innerHTML += `
      <div class="result-item" style="padding:10px 14px; margin-bottom:8px;">
        <div class="result-header">
          <span class="party-name" style="font-size:0.95rem;">${info.face} ${labels[key].name}</span>
          <span style="font-weight:700; color:${info.color};">${info.status} (${startVal} → ${endVal}/100)</span>
        </div>
        <p style="font-size:0.86rem; color:#495057; margin:4px 0 0 0;">${statusText}</p>
      </div>
    `;
  });
}

function renderIdeologyMatch() {
  const box = document.getElementById("summary-ideology-box");
  const profiles = currentScenario.ideologyProfiles || [];
  if (profiles.length === 0) {
    box.style.display = "none";
    return;
  }
  box.style.display = "block";

  const taxSum = simState.revenues.reduce((s, r) => s + r.rate, 0);
  const welfareItem = simState.expenditures.find(e => e.id === "welfare") || simState.expenditures[0];
  const welfareShare = welfareItem ? welfareItem.amount / simState.economyBase : 0.14;
  const debtRatio = simState.debt / simState.economyBase;

  let best = profiles[0];
  let bestDist = Infinity;

  profiles.forEach(p => {
    const dTax = (taxSum - p.targetTaxSum) * 2.2;
    const dWelf = (welfareShare - p.targetWelfareShare) * 4.0;
    const dDebt = (debtRatio - p.targetDebtRatio) * 1.2;
    const dist = Math.sqrt(dTax * dTax + dWelf * dWelf + dDebt * dDebt);
    if (dist < bestDist) {
      bestDist = dist;
      best = p;
    }
  });

  const similarity = Math.max(40, Math.min(98, Math.round(100 - bestDist * 35)));

  box.innerHTML = `
    <div class="result-header">
      <span class="party-name">Politisk linje: ${best.name}</span>
      <span class="result-score">${similarity}%</span>
    </div>
    <p style="font-size:0.9rem; color:#495057; margin:6px 0 0 0;">${best.description}</p>
  `;
}

function renderHistoricalFacit() {
  const box = document.getElementById("summary-historical-box");
  if (!currentScenario.historicalOutcome) {
    box.style.display = "none";
    return;
  }
  box.style.display = "block";
  box.innerHTML = `<strong>Historiskt facit (${currentScenario.startYear}–${currentScenario.startYear + (currentScenario.maxYears || 4)}):</strong><br>${currentScenario.historicalOutcome}`;
}

function renderYearLog() {
  const box = document.getElementById("year-log-box");
  box.innerHTML = yearLog.map(entry => {
    const actionsLine = entry.chosenActions && entry.chosenActions.length > 0
      ? `<div style="font-size:0.8rem; color:#475569; margin-top:4px;">Valda grepp: ${entry.chosenActions.join(", ")}</div>`
      : `<div style="font-size:0.8rem; color:#6c757d; margin-top:4px;">Valda grepp: Endast reglagejusteringar</div>`;

    return `
      <div class="history-card" style="padding:12px; margin-bottom:8px;">
        <strong>År ${entry.yearIndex} (${entry.calendarYear})</strong> – <em>${entry.eventTitle}</em><br>
        <span style="font-size:0.86rem;">
          Intäkter: ${entry.revenue} | Utgifter: ${entry.expenditure} (varav ränta ${entry.interestCost}) |
          Saldo: <strong>${entry.balance >= 0 ? "+" + entry.balance : entry.balance}</strong> |
          Skuldkvot: ${Math.round(entry.debtRatio * 100)} % | Tillväxt: ${(entry.growth * 100).toFixed(1)} % (bas ${entry.economyBase})
        </span>
        ${actionsLine}
      </div>
    `;
  }).join("");
}

function toggleYearLog() {
  const el = document.getElementById("year-log-box");
  el.style.display = el.style.display === "none" ? "block" : "none";
}

function startSurvivalMode() {
  simState.survivalMode = true;
  simState.yearIndex += 1;
  simState.calendarYear += 1;
  simState.activeEvent = null;
  captureEntryValues();
  renderSimulationView();
  switchView("view-sim");
}

function restoreCheckpoint() {
  if (!year4Checkpoint) return;
  const restored = JSON.parse(JSON.stringify(year4Checkpoint));
  simState = restored.simState;
  yearLog = restored.yearLog;
  startSurvivalMode();
}

function switchView(viewId) {
  ["view-home", "view-focus", "view-sim", "view-summary"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = id === viewId ? "block" : "none";
  });
  window.scrollTo(0, 0);
}

function showHome() {
  const bannerLink = document.getElementById("brand-banner-link");
  const headerTitle = document.getElementById("header-title");
  if (bannerLink) bannerLink.style.display = "block";
  if (headerTitle) {
    headerTitle.style.display = "none";
    headerTitle.textContent = "Historisk Finansminister";
  }
  document.title = "Historisk Finansminister";
  const taglineEl = document.getElementById("header-tagline");
  if (taglineEl) {
    taglineEl.textContent = "Hade du klarat att balansera rikets finanser i dåtidens kriser och högkonjunkturer?";
  }
  history.pushState({}, "", window.location.pathname);
  switchView("view-home");
  renderHome();
}
