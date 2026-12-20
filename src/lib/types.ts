export type Currency = "VND" | "THB";

export type ExpenseCategory =
  | "food"
  | "drink"
  | "transport"
  | "hotel"
  | "shopping"
  | "activity"
  | "other";

export interface Expense {
  id: string;
  /** Date string in Vietnam timezone (YYYY-MM-DD, UTC+7) */
  date: string;
  /** ISO timestamp when recorded */
  createdAt: string;
  /** Description / note */
  note: string;
  /** Original amount entered by user */
  amount: number;
  /** Original currency entered by user */
  currency: Currency;
  /** Converted amount in VND (rounded integer) */
  amountVnd: number;
  /** Converted amount in THB (2 decimal places) */
  amountThb: number;
  /** Exchange rate used at recording time (1 THB = X VND) */
  exchangeRate: number;
  /** Auto-detected category */
  category: ExpenseCategory;
  /** Source of entry */
  source: "telegram" | "web";
  /** Optional Telegram metadata */
  telegramChatId?: number;
  telegramMessageId?: number;
}

export interface TripSettings {
  tripName: string;
  /** Total budget in THB */
  budgetThb: number;
  /** Exchange rate: 1 THB = X VND (e.g. 750) */
  exchangeRate: number;
  /** Trip start date (optional, YYYY-MM-DD) */
  startDate?: string;
  /** Trip end date (optional, YYYY-MM-DD) */
  endDate?: string;
}

export interface DatabaseState {
  settings: TripSettings;
  expenses: Expense[];
}

export interface DailySummary {
  date: string;
  totalVnd: number;
  totalThb: number;
  count: number;
  expenses: Expense[];
}

export interface TripSummary {
  totalSpentThb: number;
  totalSpentVnd: number;
  budgetThb: number;
  budgetVnd: number;
  remainingThb: number;
  remainingVnd: number;
  percentUsed: number;
  todayDate: string;
  todaySpentThb: number;
  todaySpentVnd: number;
  dailyAverageThb: number;
  daysCount: number;
  days: DailySummary[];
}
