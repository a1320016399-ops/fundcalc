import {
  RISK_CATEGORIES,
  MAX_ADJUSTMENT,
  base,
  adjustment,
  target,
  parseDecimal,
  formatNum,
  formatSigned,
} from "./logic.js";

const WEEKLY_BUDGET_KEY = "weekly_budget";
const fluctuationKey = (category) => `${category.id}_fluctuation`;
const investedKey = (category) => `${category.id}_invested`;

function loadNumber(key) {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return 0;
    const value = Number(raw);
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

function saveNumber(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Safari 无痕模式或存储空间不足时忽略写入失败，本次使用不受影响。
  }
}

const state = {
  budget: loadNumber(WEEKLY_BUDGET_KEY),
  fluctuation: Object.fromEntries(
    RISK_CATEGORIES.map((category) => [category.id, loadNumber(fluctuationKey(category))])
  ),
  invested: Object.fromEntries(
    RISK_CATEGORIES.map((category) => [category.id, loadNumber(investedKey(category))])
  ),
};

const budgetInput = document.getElementById("budget-input");
const cardsRoot = document.getElementById("risk-cards");
const resetButton = document.getElementById("reset-button");

const modal = document.getElementById("confirm-modal");
const modalTitle = document.getElementById("confirm-title");
const modalMessage = document.getElementById("confirm-message");
const modalCancel = document.getElementById("confirm-cancel");
const modalConfirm = document.getElementById("confirm-confirm");

const cardRefs = new Map();
let pendingAction = null;
let focusBeforeModal = null;

function createCard(category) {
  const card = document.createElement("section");
  card.className = "card risk-card";
  card.dataset.category = category.id;
  card.setAttribute("aria-labelledby", `risk-title-${category.id}`);
  card.innerHTML = `
    <div class="risk-header">
      <h2 class="risk-title" id="risk-title-${category.id}">${category.title}</h2>
      <span class="risk-meta">占 ${Math.round(category.percentage * 100)}% · 敏感度 ×${Math.round(category.sensitivity)}</span>
    </div>
    <div class="row fluct-row">
      <div class="base-block">
        <span class="field-label">基础额</span>
        <span class="base-value">0.00</span>
      </div>
      <div class="field fluct-field">
        <label class="field-label" for="fluct-${category.id}">波动%</label>
        <div class="field-control">
          <input id="fluct-${category.id}" class="input fluct-input" type="text" inputmode="decimal"
            autocomplete="off" autocorrect="off" spellcheck="false">
          <button class="sign-toggle" type="button" aria-label="切换${category.title}波动的正负号">±</button>
        </div>
      </div>
    </div>
    <p class="adjust-hint" hidden></p>
    <hr class="divider">
    <div class="results">
      <div class="result">
        <span class="result-label">本周应投</span>
        <strong class="result-value target-value">0.00</strong>
      </div>
      <div class="result">
        <span class="result-label">已投入</span>
        <strong class="result-value invested-value">0.00</strong>
      </div>
      <div class="result">
        <span class="result-label">剩余</span>
        <strong class="result-value remaining-value">0.00</strong>
      </div>
    </div>
    <hr class="divider">
    <div class="row invest-row">
      <div class="field invest-field">
        <label class="field-label" for="invest-${category.id}">本次买入</label>
        <input id="invest-${category.id}" class="input invest-input" type="text" inputmode="decimal"
          autocomplete="off" autocorrect="off" spellcheck="false">
      </div>
      <button class="primary-button buy-button" type="button" disabled>买入</button>
    </div>
  `;

  const ref = {
    card,
    fluctInput: card.querySelector(".fluct-input"),
    signButton: card.querySelector(".sign-toggle"),
    investInput: card.querySelector(".invest-input"),
    buyButton: card.querySelector(".buy-button"),
    baseValue: card.querySelector(".base-value"),
    hint: card.querySelector(".adjust-hint"),
    targetValue: card.querySelector(".target-value"),
    investedValue: card.querySelector(".invested-value"),
    remainingValue: card.querySelector(".remaining-value"),
  };
  cardRefs.set(category.id, ref);
  cardsRoot.appendChild(card);

  const fluctuation = state.fluctuation[category.id];
  ref.fluctInput.value = fluctuation === 0 ? "" : formatNum(fluctuation);

  ref.fluctInput.addEventListener("input", () => {
    const parsed = parseDecimal(ref.fluctInput.value);
    if (parsed !== null) {
      setFluctuation(category, parsed);
    } else if (ref.fluctInput.value === "" || ref.fluctInput.value === "-") {
      setFluctuation(category, 0);
    }
  });

  ref.signButton.addEventListener("click", () => {
    toggleSign(ref, category);
    ref.fluctInput.focus();
  });

  ref.investInput.addEventListener("input", () => {
    const amount = parseDecimal(ref.investInput.value);
    ref.buyButton.disabled = !(amount !== null && amount > 0);
  });

  ref.buyButton.addEventListener("click", () => {
    const amount = parseDecimal(ref.investInput.value);
    if (amount === null || amount <= 0) return;
    openConfirm({
      title: "确认投资",
      message: `确认买入「${category.title}」 ${amount.toFixed(2)} 元？`,
      onConfirm: () => {
        invest(category, amount);
        ref.investInput.value = "";
        ref.buyButton.disabled = true;
      },
    });
  });
}

function setFluctuation(category, value) {
  state.fluctuation[category.id] = value;
  saveNumber(fluctuationKey(category), value);
  renderCard(category);
}

function invest(category, amount) {
  const next = state.invested[category.id] + amount;
  state.invested[category.id] = next;
  saveNumber(investedKey(category), next);
  renderCard(category);
}

function toggleSign(ref, category) {
  const parsed = parseDecimal(ref.fluctInput.value);
  if (parsed === null) {
    if (ref.fluctInput.value === "") {
      ref.fluctInput.value = "-";
      setFluctuation(category, 0);
    } else if (ref.fluctInput.value === "-") {
      ref.fluctInput.value = "";
      setFluctuation(category, 0);
    }
    return;
  }
  const next = parsed === 0 ? 0 : -parsed;
  ref.fluctInput.value = formatNum(next);
  setFluctuation(category, next);
}

function resetWeek() {
  for (const category of RISK_CATEGORIES) {
    state.fluctuation[category.id] = 0;
    state.invested[category.id] = 0;
    saveNumber(fluctuationKey(category), 0);
    saveNumber(investedKey(category), 0);
    const ref = cardRefs.get(category.id);
    ref.fluctInput.value = "";
    renderCard(category);
  }
}

function renderCard(category) {
  const ref = cardRefs.get(category.id);
  const fluctuation = state.fluctuation[category.id];
  const invested = state.invested[category.id];
  const baseValue = base(state.budget, category);
  const targetValue = target(state.budget, fluctuation, category);
  const remaining = targetValue - invested;

  ref.baseValue.textContent = baseValue.toFixed(2);
  ref.targetValue.textContent = targetValue.toFixed(2);
  ref.investedValue.textContent = invested.toFixed(2);
  ref.remainingValue.textContent = remaining.toFixed(2);
  ref.remainingValue.classList.toggle("is-positive", remaining > 0);

  if (fluctuation !== 0) {
    const adj = adjustment(fluctuation, category);
    const capped = Math.abs((fluctuation / 100) * category.sensitivity) > MAX_ADJUSTMENT;
    ref.hint.textContent = `调整 ${formatSigned(-adj * 100, 1)}%${capped ? " (已封顶±50%)" : ""}`;
    ref.hint.hidden = false;
  } else {
    ref.hint.textContent = "";
    ref.hint.hidden = true;
  }
}

function renderAllCards() {
  for (const category of RISK_CATEGORIES) renderCard(category);
}

function openConfirm({ title, message, confirmLabel = "确定", cancelLabel = "取消", onConfirm }) {
  modalTitle.textContent = title;
  modalMessage.textContent = message;
  modalConfirm.textContent = confirmLabel;
  modalCancel.textContent = cancelLabel;
  pendingAction = onConfirm;
  focusBeforeModal = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  modal.hidden = false;
  document.body.classList.add("modal-open");
  modalCancel.focus();
}

function closeConfirm({ restoreFocus = true } = {}) {
  if (modal.hidden) return;
  modal.hidden = true;
  pendingAction = null;
  document.body.classList.remove("modal-open");
  if (restoreFocus && focusBeforeModal && document.contains(focusBeforeModal) && !focusBeforeModal.disabled) {
    focusBeforeModal.focus();
  }
  focusBeforeModal = null;
}

modalCancel.addEventListener("click", () => closeConfirm());
modalConfirm.addEventListener("click", () => {
  const action = pendingAction;
  closeConfirm({ restoreFocus: false });
  if (action) action();
});
modal.addEventListener("click", (event) => {
  if (event.target === modal) closeConfirm();
});
document.addEventListener("keydown", (event) => {
  if (modal.hidden) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeConfirm();
  }
});

budgetInput.value = state.budget === 0 ? "" : formatNum(state.budget);
budgetInput.addEventListener("input", () => {
  const parsed = parseDecimal(budgetInput.value);
  if (parsed !== null) {
    state.budget = parsed;
    saveNumber(WEEKLY_BUDGET_KEY, parsed);
    renderAllCards();
  } else if (budgetInput.value === "") {
    state.budget = 0;
    saveNumber(WEEKLY_BUDGET_KEY, 0);
    renderAllCards();
  }
});

resetButton.addEventListener("click", () => {
  openConfirm({
    title: "确认",
    message: "重置本周数据？(三类的波动和已投入清零，本周额度保留)",
    onConfirm: resetWeek,
  });
});

for (const category of RISK_CATEGORIES) createCard(category);
renderAllCards();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register("./sw.js");
      await navigator.serviceWorker.ready;
      // 页面加载中 Service Worker 恰好激活时，activate 里的 claim 可能还没覆盖到当前页面，
      // 这里在页面稳定后再请求一次接管，保证当前页面也能离线。
      if (!navigator.serviceWorker.controller && registration.active) {
        registration.active.postMessage({ type: "CLAIM_CLIENTS" });
      }
    } catch (error) {
      console.warn("Service Worker 注册失败，离线功能不可用：", error);
    }
  });
}
