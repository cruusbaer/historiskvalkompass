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

  // Direktlänk via ?budget=se-1994
  const urlParams = new URLSearchParams(window.location.search);
  const budgetId = urlParams.get("budget");
  if (budgetId) {
    openScenarioSetup(budgetId);
  }
});

async function loadBudgetsManifest() {
  try {
    const response = await fetch("data/budgets.json");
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
        <button type="button" class="mode-btn" onclick="openScenarioSetup('${item.id}')">📊 Tillträda som finansminister →</button>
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

    const res = await fetch(`data/${meta.file}`);
    if (!res.ok) throw new Error(`Kunde inte ladda data/${meta.file}`);
    currentScenario = await res.json();

    document.getElementById("focus-era-tag").textContent = currentScenario.era || meta.category;
    document.getElementById("focus-title").textContent = currentScenario.title;
    document.getElementById("focus-description").textContent = currentScenario.description;
    document.getElementById("focus-context").innerHTML = `<strong>Utgångsläge (${currentScenario.startYear}):</strong> ${currentScenario.context}`;

    const focusOptions = currentScenario.focusOptions || [];
    selectedFocusId = focusOptions.length > 0 ? focusOptions[0].id : null;

    renderFocusOptions();

    document.getElementById("header-title").textContent = currentScenario.title;
    document.getElementById("header-tagline").textContent = `Mandatperiod ${currentScenario.startYear}–${currentScenario.startYear + (currentScenario.maxYears || 4)}`;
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
    const div = document.createElement("div");
    div.className = `focus-option-card ${opt.id === selectedFocusId ? "selected" : ""}`;
    div.innerHTML = `
      <h4>${opt.title}</h4>
      <p>${opt.description}</p>
    `;
    div.onclick = () => {
      selectedFocusId = opt.id;
      renderFocusOptions();
    };
    list.appendChild(div);
  });
}

function beginMandate() {
  const init = currentScenario.initialState;
  yearLog = [];
  year4Checkpoint = null;

  simState = {
    yearIndex: 1, // 1..4 är ordinarie mandatperiod, 5+ är överlevnadsläge
    calendarYear: currentScenario.startYear,
    survivalMode: false,
    economyBase: init.economyBase,
    debt: init.debt,
    baseGrowth: init.baseGrowth,
    baseInterestRate: init.baseInterestRate,
    marketConfidence: init.marketConfidence,
    moods: {
      popular: init.moods.popular,
      middle: init.moods.middle,
      elite: init.moods.elite
    },
    revenues: currentScenario.revenues.map(r => ({ ...r })),
    expenditures: currentScenario.expenditures.map(e => ({ ...e })),
    activeEvent: null
  };

  renderSimulationView();
  switchView("view-sim");
}

// --- BERÄKNINGSMOTOR FÖR ETT ÅR (FÖRHANDSGRANSKNING ELLER FASTSTÄLLANDE) ---
function calculateYearProjection(state) {
  const ev = state.activeEvent?.effects || {};
  const effectiveEconomyBase = state.economyBase * (1 + (ev.economyBaseMod || 0));

  // 1. Beräkna intäkter från skatteprocent
  let totalRevenue = 0;
  let totalTaxRateSum = 0;
  let growthPenaltyFromTaxes = 0;
  let moodDelta = {
    popular: ev.popularMood || 0,
    middle: ev.middleMood || 0,
    elite: ev.eliteMood || 0
  };

  const revenueDetails = state.revenues.map(rev => {
    // Avtagande avkastning (Laffereffekt) vid höga skattesatser
    const efficiency = Math.max(0.35, 1 - (rev.elasticity || 0.25) * rev.rate);
    const amount = Math.round(effectiveEconomyBase * rev.baseShare * rev.rate * efficiency);
    totalRevenue += amount;
    totalTaxRateSum += rev.rate;

    const rateDiff = rev.rate - rev.defaultRate;
    growthPenaltyFromTaxes += rateDiff * (rev.growthSensitivity || 0.08);

    // Klasspåverkan från skatteförändring jämfört med startnivå
    if (rev.moodImpact) {
      moodDelta.popular += rateDiff * 100 * (rev.moodImpact.popular || 0);
      moodDelta.middle += rateDiff * 100 * (rev.moodImpact.middle || 0);
      moodDelta.elite += rateDiff * 100 * (rev.moodImpact.elite || 0);
    }

    return { id: rev.id, name: rev.name, rate: rev.rate, amount };
  });

  // 2. Beräkna valda utgifter
  let chosenExpenditure = 0;
  let growthBoostFromSpending = 0;
  let confidencePenaltyFromWeakState = 0;

  state.expenditures.forEach(exp => {
    chosenExpenditure += exp.amount;
    const diffFromBaseline = exp.amount - exp.baseline;

    growthBoostFromSpending += (diffFromBaseline / 100) * (exp.growthSensitivity || 0);

    if (exp.moodImpact) {
      // Sänkta utgifter (negativ diff) ökar missnöjet om impact > 0
      moodDelta.popular -= (diffFromBaseline / 10) * (exp.moodImpact.popular || 0);
      moodDelta.middle -= (diffFromBaseline / 10) * (exp.moodImpact.middle || 0);
      moodDelta.elite -= (diffFromBaseline / 10) * (exp.moodImpact.elite || 0);
    }

    if (exp.minRequired && exp.amount < exp.minRequired) {
      const shortfall = (exp.minRequired - exp.amount) / 10;
      confidencePenaltyFromWeakState += shortfall * 1.5;
      moodDelta.middle += shortfall * 0.8;
    }
  });

  // 3. Beräkna aktuell ränta och räntekostnad på befintlig skuld
  const debtRatio = state.debt / effectiveEconomyBase;
  const confidenceGap = Math.max(0, (60 - state.marketConfidence) / 100);
  const survivalDrag = state.survivalMode ? (state.yearIndex - 4) * 0.004 : 0;

  const interestRate = Math.max(
    0.015,
    state.baseInterestRate +
      (ev.interestRateMod || 0) +
      Math.pow(Math.max(0, debtRatio - 0.45), 2) * 0.14 +
      confidenceGap * 0.09 +
      survivalDrag
  );

  const interestCost = Math.round(state.debt * interestRate);
  const totalExpenditure = chosenExpenditure + interestCost;

  // 4. Budgetsaldo & ny statsskuld
  const balance = totalRevenue - totalExpenditure;
  const nextDebt = Math.max(0, state.debt - balance);

  // 5. Tillväxt & Marknadsförtroende inför nästa år
  const growth =
    state.baseGrowth +
    (ev.growthMod || 0) -
    growthPenaltyFromTaxes +
    growthBoostFromSpending -
    (state.survivalMode ? 0.003 : 0);

  // Låg tillväxt skapar arbetslöshet och press underifrån/mitten
  if (growth < 0.01) {
    const slumpFactor = (0.01 - growth) * 100;
    moodDelta.popular += slumpFactor * 2.2;
    moodDelta.middle += slumpFactor * 1.4;
  } else if (growth > 0.03) {
    moodDelta.popular -= (growth - 0.03) * 80;
    moodDelta.elite -= (growth - 0.03) * 60;
  }

  // Marknadsförtroende reagerar på underskott, skuldkvot och skattetryck
  const deficitToBase = balance / effectiveEconomyBase;
  let confidenceDelta = (ev.confidenceMod || 0) - confidencePenaltyFromWeakState;
  confidenceDelta += deficitToBase * 140; // Överskott höjer, underskott sänker
  if (debtRatio > 0.75) confidenceDelta -= (debtRatio - 0.75) * 18;
  if (totalTaxRateSum > 0.85) confidenceDelta -= (totalTaxRateSum - 0.85) * 20;

  const nextConfidence = clamp(Math.round(state.marketConfidence + confidenceDelta), 0, 100);

  const nextMoods = {
    popular: clamp(Math.round(state.moods.popular + moodDelta.popular), 0, 100),
    middle: clamp(Math.round(state.moods.middle + moodDelta.middle), 0, 100),
    elite: clamp(Math.round(state.moods.elite + moodDelta.elite), 0, 100)
  };

  const nextEconomyBase = Math.round(effectiveEconomyBase * (1 + growth));

  return {
    effectiveEconomyBase,
    revenueDetails,
    totalRevenue,
    chosenExpenditure,
    interestRate,
    interestCost,
    totalExpenditure,
    balance,
    nextDebt,
    debtRatio,
    nextDebtRatio: nextDebt / Math.max(1, nextEconomyBase),
    growth,
    nextConfidence,
    nextMoods,
    nextEconomyBase
  };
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

  // Visa inspel för år 2, 3, 4
  const eventCard = document.getElementById("event-card");
  if (simState.activeEvent) {
    eventCard.style.display = "block";
    document.getElementById("event-title").textContent = simState.activeEvent.title;
    document.getElementById("event-desc").textContent = simState.activeEvent.description;
    document.getElementById("event-effect-summary").textContent = simState.activeEvent.effectSummary;
  } else {
    eventCard.style.display = "none";
  }

  renderSliders();
  updateLivePreview();
}

function renderSliders() {
  const revContainer = document.getElementById("revenues-sliders");
  const expContainer = document.getElementById("expenditures-sliders");
  revContainer.innerHTML = "";
  expContainer.innerHTML = "";

  simState.revenues.forEach((rev, idx) => {
    const div = document.createElement("div");
    div.className = "slider-control";
    div.innerHTML = `
      <div class="slider-header">
        <span class="slider-title">${rev.name}</span>
        <span class="slider-unit-badge" id="rev-badge-${rev.id}">${Math.round(rev.rate * 100)} %</span>
      </div>
      <div class="slider-desc">${rev.description || ""}</div>
      <input type="range" min="${rev.min}" max="${rev.max}" step="${rev.step}" value="${rev.rate}" data-rev-idx="${idx}">
    `;
    const input = div.querySelector("input");
    input.oninput = (e) => {
      simState.revenues[idx].rate = parseFloat(e.target.value);
      updateLivePreview();
    };
    revContainer.appendChild(div);
  });

  simState.expenditures.forEach((exp, idx) => {
    const div = document.createElement("div");
    div.className = "slider-control";
    div.innerHTML = `
      <div class="slider-header">
        <span class="slider-title">${exp.name}</span>
        <span class="slider-unit-badge" id="exp-badge-${exp.id}">${exp.amount} enh.</span>
      </div>
      <div class="slider-desc">${exp.description || ""}</div>
      <input type="range" min="${exp.min}" max="${exp.max}" step="${exp.step}" value="${exp.amount}" data-exp-idx="${idx}">
    `;
    const input = div.querySelector("input");
    input.oninput = (e) => {
      simState.expenditures[idx].amount = parseInt(e.target.value, 10);
      updateLivePreview();
    };
    expContainer.appendChild(div);
  });
}

function updateLivePreview() {
  const proj = calculateYearProjection(simState);

  // Uppdatera skatte-badges med både % och beräknade enheter
  proj.revenueDetails.forEach(r => {
    const badge = document.getElementById(`rev-badge-${r.id}`);
    if (badge) {
      badge.textContent = `${Math.round(r.rate * 100)} % → ${r.amount} enh.`;
    }
  });

  simState.expenditures.forEach(exp => {
    const badge = document.getElementById(`exp-badge-${exp.id}`);
    if (badge) {
      badge.textContent = `${exp.amount} enh.`;
    }
  });

  // Låst räntepost
  document.getElementById("locked-interest-value").textContent = `${proj.interestCost} enh.`;
  document.getElementById("interest-rate-detail").textContent =
    `Statsränta ${(proj.interestRate * 100).toFixed(1)} % på skuld ${simState.debt}`;

  // Makrokort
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
  growthEl.className = `macro-value ${proj.growth >= 0.01 ? "positive" : proj.growth < 0 ? "negative" : ""}`;
  document.getElementById("macro-confidence-sub").textContent =
    `Förtroende: ${simState.marketConfidence} → ${proj.nextConfidence}/100`;

  // Budgetstaplar
  document.getElementById("total-rev-text").textContent = `${proj.totalRevenue} enh.`;
  document.getElementById("total-exp-text").textContent = `${proj.totalExpenditure} enh.`;
  const maxBar = Math.max(proj.totalRevenue, proj.totalExpenditure, 1200);
  document.getElementById("rev-bar-fill").style.width = `${Math.min(100, (proj.totalRevenue / maxBar) * 100)}%`;
  document.getElementById("exp-bar-fill").style.width = `${Math.min(100, (proj.totalExpenditure / maxBar) * 100)}%`;

  // Klasshumör (prognos vid årsslut)
  renderMoodBars(simState.moods, proj.nextMoods);
}

function renderMoodBars(currentMoods, projectedMoods) {
  const container = document.getElementById("mood-bars-container");
  const labels = currentScenario.classLabels || {
    popular: { name: "Underifrån (Arbetare & breda lager)", desc: "Känsliga för moms, välfärd & jobb" },
    middle: { name: "Mitten (Tjänstemän & medelklass)", desc: "Känsliga för inkomstskatt & stabilitet" },
    elite: { name: "Uppifrån (Näringsliv & kapital)", desc: "Känsliga för bolags-/förmögenhetsskatt" }
  };

  const keys = ["popular", "middle", "elite"];
  container.innerHTML = "";

  keys.forEach(k => {
    const val = projectedMoods[k];
    const diff = val - currentMoods[k];
    const diffStr = diff > 0 ? `(+${diff})` : diff < 0 ? `(${diff})` : "(±0)";
    const color = val >= 80 ? "#c62828" : val >= 55 ? "#d97706" : "#2e7d32";

    const div = document.createElement("div");
    div.className = "mood-item";
    div.innerHTML = `
      <div class="mood-item-top">
        <span>${labels[k].name}</span>
        <span style="color:${color};">${val}/100 ${diffStr}</span>
      </div>
      <div class="bar-track" style="height:10px; margin:0;">
        <div class="bar-fill" style="width:${val}%; background-color:${color};"></div>
      </div>
      <div class="mood-item-desc">${labels[k].desc}</div>
    `;
    container.appendChild(div);
  });
}

function commitYear() {
  const proj = calculateYearProjection(simState);

  yearLog.push({
    yearIndex: simState.yearIndex,
    calendarYear: simState.calendarYear,
    eventTitle: simState.activeEvent ? simState.activeEvent.title : "Startår (inget inspel)",
    revenue: proj.totalRevenue,
    expenditure: proj.totalExpenditure,
    interestCost: proj.interestCost,
    balance: proj.balance,
    debt: proj.nextDebt,
    debtRatio: proj.nextDebtRatio,
    growth: proj.growth,
    confidence: proj.nextConfidence,
    moods: { ...proj.nextMoods }
  });

  // Uppdatera tillstånd inför nästa år
  simState.economyBase = proj.nextEconomyBase;
  simState.debt = proj.nextDebt;
  simState.marketConfidence = proj.nextConfidence;
  simState.moods = { ...proj.nextMoods };

  // Kontrollera akuta kraschvillkor (Statsbankrutt eller Revolution/Revolt)
  if (simState.marketConfidence <= 0 || proj.nextDebtRatio >= 1.6) {
    showEndSummary("bankruptcy");
    return;
  }
  if (simState.moods.popular >= 100) {
    showEndSummary("revolution_popular");
    return;
  }
  if (simState.moods.elite >= 100) {
    showEndSummary("revolution_elite");
    return;
  }
  if (simState.moods.middle >= 100) {
    showEndSummary("crisis_middle");
    return;
  }

  const maxYears = currentScenario.maxYears || 4;

  // Avsluta ordinarie mandatperiod efter år 4
  if (!simState.survivalMode && simState.yearIndex >= maxYears) {
    // Spara checkpoint i minnet för sessionen
    year4Checkpoint = JSON.parse(JSON.stringify({
      simState,
      yearLog
    }));
    showEndSummary("mandate_complete");
    return;
  }

  // Gå vidare till nästa år
  simState.yearIndex += 1;
  simState.calendarYear += 1;

  if (!simState.survivalMode) {
    // Hämta statiskt inspel för år 2, 3 eller 4 (index 0, 1, 2 i yearlyEvents)
    const events = currentScenario.yearlyEvents || [];
    simState.activeEvent = events[simState.yearIndex - 2] || null;
  } else {
    simState.activeEvent = null;
  }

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

  if (reason === "bankruptcy") {
    badgeEl.textContent = `Avbrutet år ${simState.calendarYear} • Statsbankrutt`;
    titleEl.textContent = "Statsfinanserna kollapsade";
    leadEl.textContent = "Marknadens förtroende föll till botten och staten kunde inte längre finansiera sina åtaganden.";
  } else if (reason === "revolution_popular") {
    badgeEl.textContent = `Avbrutet år ${simState.calendarYear} • Uppror underifrån`;
    titleEl.textContent = "Folkligt uppror tvingade bort regeringen";
    leadEl.textContent = "Missnöjet bland breda folklager kokade över efter hårda pålagor och nedskärningar.";
  } else if (reason === "revolution_elite") {
    badgeEl.textContent = `Avbrutet år ${simState.calendarYear} • Revolt uppifrån`;
    titleEl.textContent = "Kapitalflykt och elitrevolt lamslog styret";
    leadEl.textContent = "De besuttna och ekonomiskt ledande skikten vände regeringen ryggen.";
  } else if (reason === "crisis_middle") {
    badgeEl.textContent = `Avbrutet år ${simState.calendarYear} • Regeringskris`;
    titleEl.textContent = "Medelklassen och statsapparaten tappade förtroendet";
    leadEl.textContent = "Utan stöd i samhällsmitten föll regeringen mitt under mandatperioden.";
  } else {
    badgeEl.textContent = `Mandatperioden avslutad (${currentScenario.startYear}–${simState.calendarYear})`;
    titleEl.textContent = "Utvärdering efter fyra år vid rodret";
    leadEl.textContent = "Du tog dig igenom mandatperioden utan statskollaps – men hur gick det för dina mål och samhällets grupper?";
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
    achieved = endDebtRatio <= startDebtRatio - 5 && simState.marketConfidence >= 60;
    verdictText = `Skuldkvoten gick från <strong>${startDebtRatio} %</strong> till <strong>${endDebtRatio} %</strong> och marknadsförtroendet landade på <strong>${simState.marketConfidence}/100</strong>.`;
  } else if (focusObj.metric === "popular") {
    achieved = simState.moods.popular <= init.moods.popular && simState.moods.popular < 55;
    verdictText = `Missnöjet underifrån gick från <strong>${init.moods.popular}</strong> till <strong>${simState.moods.popular}/100</strong>.`;
  } else if (focusObj.metric === "growth") {
    achieved = avgGrowth >= 2.2 && simState.moods.elite <= 60;
    verdictText = `Genomsnittlig årlig tillväxt blev <strong>${avgGrowth.toFixed(1)} %</strong> och missnöjet uppifrån landade på <strong>${simState.moods.elite}/100</strong>.`;
  }

  box.innerHTML = `
    <div class="result-header">
      <span class="party-name">Ditt fokusmål: ${focusObj.title}</span>
      <span class="result-score" style="color:${achieved ? "#2e7d32" : "#d97706"};">${achieved ? "Uppfyllt" : "Delvis / Ej nått"}</span>
    </div>
    <p style="font-size:0.9rem; color:#495057; margin:6px 0 0 0;">${verdictText}</p>
  `;
}

function renderClassesVerdict() {
  const list = document.getElementById("summary-classes-list");
  const initMoods = currentScenario.initialState.moods;
  const labels = currentScenario.classLabels || {
    popular: { name: "Underifrån (Arbetare & breda lager)" },
    middle: { name: "Mitten (Tjänstemän & medelklass)" },
    elite: { name: "Uppifrån (Näringsliv & kapital)" }
  };

  list.innerHTML = "";
  ["popular", "middle", "elite"].forEach(key => {
    const startVal = initMoods[key];
    const endVal = simState.moods[key];
    const diff = endVal - startVal;
    const statusText = diff <= -5
      ? "Betydligt gladare än vid tillträdet"
      : diff >= 12
        ? "Markant mer missnöjda – stor politisk friktion"
        : "Ungefär oförändrat läge";

    list.innerHTML += `
      <div class="result-item" style="padding:10px 14px; margin-bottom:8px;">
        <div class="result-header">
          <span class="party-name" style="font-size:0.95rem;">${labels[key].name}</span>
          <span style="font-weight:700;">Missnöje: ${startVal} → ${endVal}/100</span>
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
  const welfareShare = welfareItem ? welfareItem.amount / simState.economyBase : 0.1;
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
  box.innerHTML = yearLog.map(entry => `
    <div class="history-card" style="padding:12px; margin-bottom:8px;">
      <strong>År ${entry.yearIndex} (${entry.calendarYear})</strong> – <em>${entry.eventTitle}</em><br>
      <span style="font-size:0.86rem;">
        Intäkter: ${entry.revenue} | Utgifter: ${entry.expenditure} (varav ränta ${entry.interestCost}) |
        Saldo: <strong>${entry.balance >= 0 ? "+" + entry.balance : entry.balance}</strong> |
        Skuldkvot: ${Math.round(entry.debtRatio * 100)} % | Tillväxt: ${(entry.growth * 100).toFixed(1)} %
      </span>
    </div>
  `).join("");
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
  document.getElementById("header-title").textContent = "Historisk Finansminister";
  document.getElementById("header-tagline").textContent = "Hade du klarat att balansera rikets finanser i dåtidens kriser och högkonjunkturer?";
  history.pushState({}, "", window.location.pathname);
  switchView("view-home");
  renderHome();
}
