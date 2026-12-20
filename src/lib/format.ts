import type { Currency, Expense, ExpenseCategory, TripSettings, TripSummary, DailySummary } from "./types";

export const VIETNAM_TZ = "Asia/Ho_Chi_Minh";

export function getVietnamDateString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: VIETNAM_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function formatVietnamTime(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: VIETNAM_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export function formatThaiDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const today = getVietnamDateString();
  const formatted = new Intl.DateTimeFormat("th-TH", {
    timeZone: VIETNAM_TZ,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date);

  if (dateStr === today) {
    return `วันนี้ · ${formatted}`;
  }
  return formatted;
}

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString("en-US")} ₫`;
}

export function formatThb(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  const hasDecimals = Math.abs(rounded - Math.round(rounded)) >= 0.01;
  return `฿${rounded.toLocaleString("en-US", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatAmount(amount: number, currency: Currency): string {
  return currency === "VND" ? formatVnd(amount) : formatThb(amount);
}

export function convertCurrency(
  amount: number,
  currency: Currency,
  exchangeRate: number
): { amountVnd: number; amountThb: number } {
  const safeRate = exchangeRate > 0 ? exchangeRate : 750;
  if (currency === "VND") {
    const amountVnd = Math.round(amount);
    const amountThb = Math.round((amountVnd / safeRate) * 100) / 100;
    return { amountVnd, amountThb };
  }
  const amountThb = Math.round(amount * 100) / 100;
  const amountVnd = Math.round(amountThb * safeRate);
  return { amountVnd, amountThb };
}

export const CATEGORY_META: Record<
  ExpenseCategory,
  { label: string; emoji: string; colorClass: string }
> = {
  food: { label: "อาหาร", emoji: "🍜", colorClass: "bg-orange-100 text-orange-800" },
  drink: { label: "เครื่องดื่ม/คาเฟ่", emoji: "☕", colorClass: "bg-amber-100 text-amber-800" },
  transport: { label: "เดินทาง", emoji: "🚕", colorClass: "bg-sky-100 text-sky-800" },
  hotel: { label: "ที่พัก", emoji: "🏨", colorClass: "bg-indigo-100 text-indigo-800" },
  shopping: { label: "ช้อปปิ้ง/ของฝาก", emoji: "🛍️", colorClass: "bg-pink-100 text-pink-800" },
  activity: { label: "เที่ยว/บัตรเข้าชม", emoji: "🎟️", colorClass: "bg-emerald-100 text-emerald-800" },
  other: { label: "อื่นๆ", emoji: "💸", colorClass: "bg-stone-100 text-stone-700" },
};

export function buildTripSummary(
  expenses: Expense[],
  settings: TripSettings
): TripSummary {
  const todayDate = getVietnamDateString();
  const byDate = new Map<string, Expense[]>();

  let totalSpentThb = 0;
  let totalSpentVnd = 0;

  for (const exp of expenses) {
    totalSpentThb += exp.amountThb;
    totalSpentVnd += exp.amountVnd;
    const list = byDate.get(exp.date) ?? [];
    list.push(exp);
    byDate.set(exp.date, list);
  }

  totalSpentThb = Math.round(totalSpentThb * 100) / 100;
  totalSpentVnd = Math.round(totalSpentVnd);

  const days: DailySummary[] = Array.from(byDate.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, list]) => {
      const sorted = [...list].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
      const dayVnd = Math.round(sorted.reduce((sum, e) => sum + e.amountVnd, 0));
      const dayThb =
        Math.round(sorted.reduce((sum, e) => sum + e.amountThb, 0) * 100) / 100;
      return {
        date,
        totalVnd: dayVnd,
        totalThb: dayThb,
        count: sorted.length,
        expenses: sorted,
      };
    });

  const todaySummary = days.find((d) => d.date === todayDate);
  const budgetThb = settings.budgetThb;
  const budgetVnd = Math.round(budgetThb * settings.exchangeRate);
  const remainingThb = Math.round((budgetThb - totalSpentThb) * 100) / 100;
  const remainingVnd = Math.round(remainingThb * settings.exchangeRate);
  const percentUsed =
    budgetThb > 0 ? Math.round((totalSpentThb / budgetThb) * 1000) / 10 : 0;
  const daysCount = days.length;
  const dailyAverageThb =
    daysCount > 0 ? Math.round((totalSpentThb / daysCount) * 100) / 100 : 0;

  return {
    totalSpentThb,
    totalSpentVnd,
    budgetThb,
    budgetVnd,
    remainingThb,
    remainingVnd,
    percentUsed,
    todayDate,
    todaySpentThb: todaySummary?.totalThb ?? 0,
    todaySpentVnd: todaySummary?.totalVnd ?? 0,
    dailyAverageThb,
    daysCount,
    days,
  };
}
