import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import type { DatabaseState, Expense, TripSettings } from "./types";
import { convertCurrency, getVietnamDateString } from "./format";

const DEFAULT_SETTINGS: TripSettings = {
  tripName: "ทริปเวียดนาม 🇻🇳",
  budgetThb: 9333.333333333334, // 7,000,000 VND at 1 THB = 750 VND
  exchangeRate: 750,
};

const DB_KEY = "vietnam_expense_app:v1";
const LOCAL_DB_PATH = path.join(process.cwd(), "data", "db.json");

function isUpstashConfigured(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
  );
}

export function getStorageMode(): "upstash" | "local-file" {
  return isUpstashConfigured() ? "upstash" : "local-file";
}

async function upstashCommand<T = unknown>(command: unknown[]): Promise<T> {
  const url = process.env.UPSTASH_REDIS_REST_URL!;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN!;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Upstash error (${res.status}): ${body}`);
  }

  const data = (await res.json()) as { result: T; error?: string };
  if (data.error) {
    throw new Error(`Upstash command error: ${data.error}`);
  }
  return data.result;
}

export async function readDatabase(): Promise<DatabaseState> {
  if (isUpstashConfigured()) {
    const raw = await upstashCommand<string | null>(["GET", DB_KEY]);
    if (!raw) {
      return { settings: { ...DEFAULT_SETTINGS }, expenses: [] };
    }
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    return {
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
    };
  }

  // Local JSON file fallback for local development
  try {
    const content = await fs.readFile(LOCAL_DB_PATH, "utf-8");
    const parsed = JSON.parse(content) as Partial<DatabaseState>;
    return {
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
    };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return { settings: { ...DEFAULT_SETTINGS }, expenses: [] };
    }
    throw err;
  }
}

export async function writeDatabase(state: DatabaseState): Promise<void> {
  const payload = JSON.stringify(state, null, 2);

  if (isUpstashConfigured()) {
    await upstashCommand(["SET", DB_KEY, payload]);
    return;
  }

  await fs.mkdir(path.dirname(LOCAL_DB_PATH), { recursive: true });
  await fs.writeFile(LOCAL_DB_PATH, payload, "utf-8");
}

export async function addExpenses(
  items: Array<{
    amount: number;
    currency: "VND" | "THB";
    note: string;
    category: Expense["category"];
    source: "telegram" | "web";
    date?: string;
    telegramChatId?: number;
    telegramMessageId?: number;
  }>
): Promise<{ added: Expense[]; state: DatabaseState }> {
  const state = await readDatabase();
  const now = new Date();
  const defaultDate = getVietnamDateString(now);

  const added: Expense[] = items.map((item, idx) => {
    const { amountVnd, amountThb } = convertCurrency(
      item.amount,
      item.currency,
      state.settings.exchangeRate
    );
    return {
      id: crypto.randomUUID(),
      date: item.date || defaultDate,
      createdAt: new Date(now.getTime() + idx).toISOString(),
      note: item.note,
      amount: item.amount,
      currency: item.currency,
      amountVnd,
      amountThb,
      exchangeRate: state.settings.exchangeRate,
      category: item.category,
      source: item.source,
      telegramChatId: item.telegramChatId,
      telegramMessageId: item.telegramMessageId,
    };
  });

  state.expenses.push(...added);
  await writeDatabase(state);
  return { added, state };
}

export async function deleteExpenseById(
  id: string
): Promise<{ deleted: Expense | null; state: DatabaseState }> {
  const state = await readDatabase();
  const idx = state.expenses.findIndex((e) => e.id === id);
  if (idx === -1) {
    return { deleted: null, state };
  }
  const [deleted] = state.expenses.splice(idx, 1);
  await writeDatabase(state);
  return { deleted, state };
}

export async function deleteLatestExpense(): Promise<{
  deleted: Expense | null;
  state: DatabaseState;
}> {
  const state = await readDatabase();
  if (state.expenses.length === 0) {
    return { deleted: null, state };
  }
  // Find latest by createdAt
  let latestIdx = 0;
  for (let i = 1; i < state.expenses.length; i++) {
    if (state.expenses[i].createdAt > state.expenses[latestIdx].createdAt) {
      latestIdx = i;
    }
  }
  const [deleted] = state.expenses.splice(latestIdx, 1);
  await writeDatabase(state);
  return { deleted, state };
}

export async function updateExpenseById(
  id: string,
  patch: Partial<Pick<Expense, "note" | "amount" | "currency" | "date" | "category">>
): Promise<{ updated: Expense | null; state: DatabaseState }> {
  const state = await readDatabase();
  const exp = state.expenses.find((e) => e.id === id);
  if (!exp) {
    return { updated: null, state };
  }

  if (patch.note !== undefined) exp.note = patch.note.trim() || exp.note;
  if (patch.date !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(patch.date)) {
    exp.date = patch.date;
  }
  if (patch.category !== undefined) exp.category = patch.category;

  const newAmount = patch.amount !== undefined ? patch.amount : exp.amount;
  const newCurrency = patch.currency !== undefined ? patch.currency : exp.currency;

  if (newAmount > 0) {
    exp.amount = newAmount;
    exp.currency = newCurrency;
    const converted = convertCurrency(newAmount, newCurrency, exp.exchangeRate);
    exp.amountVnd = converted.amountVnd;
    exp.amountThb = converted.amountThb;
  }

  await writeDatabase(state);
  return { updated: exp, state };
}

export async function updateSettings(
  patch: Partial<TripSettings>
): Promise<DatabaseState> {
  const state = await readDatabase();
  if (typeof patch.tripName === "string" && patch.tripName.trim()) {
    state.settings.tripName = patch.tripName.trim();
  }
  if (
    typeof patch.budgetThb === "number" &&
    Number.isFinite(patch.budgetThb) &&
    patch.budgetThb >= 0
  ) {
    state.settings.budgetThb = Math.round(patch.budgetThb * 100) / 100;
  }
  if (
    typeof patch.exchangeRate === "number" &&
    Number.isFinite(patch.exchangeRate) &&
    patch.exchangeRate > 0
  ) {
    state.settings.exchangeRate = patch.exchangeRate;
  }
  if (patch.startDate !== undefined) {
    state.settings.startDate = patch.startDate || undefined;
  }
  if (patch.endDate !== undefined) {
    state.settings.endDate = patch.endDate || undefined;
  }

  await writeDatabase(state);
  return state;
}
