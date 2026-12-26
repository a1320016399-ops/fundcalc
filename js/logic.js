// 基金计算的核心逻辑，对应 Android 版 FundCalc 的 FundMath 与 FundViewModel。

export const MAX_ADJUSTMENT = 0.5;

export const RISK_CATEGORIES = [
  { id: "medium", title: "中风险", percentage: 0.5, sensitivity: 20 },
  { id: "medium_low", title: "中低风险", percentage: 0.3, sensitivity: 30 },
  { id: "low", title: "低风险", percentage: 0.2, sensitivity: 50 },
];

export function base(budget, category) {
  return budget * category.percentage;
}

export function adjustment(fluctuationPct, category) {
  const raw = (fluctuationPct / 100) * category.sensitivity;
  return Math.min(MAX_ADJUSTMENT, Math.max(-MAX_ADJUSTMENT, raw));
}

export function target(budget, fluctuationPct, category) {
  return base(budget, category) * (1 - adjustment(fluctuationPct, category));
}

export function isAdjustmentCapped(fluctuationPct, category) {
  return Math.abs((fluctuationPct / 100) * category.sensitivity) > MAX_ADJUSTMENT;
}

// 对应 Kotlin 的 String.toDoubleOrNull()：只接受完整的十进制数字。
export function parseDecimal(text) {
  if (typeof text !== "string") return null;
  const trimmed = text.trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)) return null;
  return Number(trimmed);
}

export function formatNum(value) {
  // Kotlin 版对整数值用 toLong().toString()，JS 的 String() 在整数值上结果相同。
  return String(value);
}

export function formatSigned(value, digits = 1) {
  const text = value.toFixed(digits);
  return text.startsWith("-") ? text : `+${text}`;
}
