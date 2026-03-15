const LANGUAGE_TO_LOCALE = {
  en: "en-IN",
  hi: "hi-IN",
  ta: "ta-IN",
  te: "te-IN",
  bn: "bn-IN",
  mr: "mr-IN",
  gu: "gu-IN",
};

function resolveLanguage(language) {
  return String(language || "en")
    .split("-")[0]
    .toLowerCase();
}

export function getLocale(language) {
  const normalized = resolveLanguage(language);
  return LANGUAGE_TO_LOCALE[normalized] || "en-IN";
}

export function formatCurrencyInr(value, language, options = {}) {
  const amount = Number(value);
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const locale = getLocale(language);

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: options.minimumFractionDigits ?? 2,
    maximumFractionDigits: options.maximumFractionDigits ?? 2,
  }).format(safeAmount);
}

export function formatCompactNumber(value, language, options = {}) {
  const amount = Number(value);
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const locale = getLocale(language);

  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: options.minimumFractionDigits ?? 0,
    maximumFractionDigits: options.maximumFractionDigits ?? 2,
  }).format(safeAmount);
}

export function formatPercentValue(value, language, options = {}) {
  const numeric = Number(value);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  const locale = getLocale(language);

  return new Intl.NumberFormat(locale, {
    style: "percent",
    minimumFractionDigits: options.minimumFractionDigits ?? 1,
    maximumFractionDigits: options.maximumFractionDigits ?? 1,
  }).format(safe / 100);
}
