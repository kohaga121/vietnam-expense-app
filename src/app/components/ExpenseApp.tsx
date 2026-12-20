"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Settings,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import type {
  Currency,
  Expense,
  ExpenseCategory,
  TripSettings,
  TripSummary,
} from "@/lib/types";
import {
  CATEGORY_META,
  convertCurrency,
  formatThaiDate,
  formatThb,
  formatVietnamTime,
  formatVnd,
} from "@/lib/format";
import { parseExpenseLine } from "@/lib/parser";

interface ExpenseAppProps {
  initialSettings: TripSettings;
  initialSummary: TripSummary;
  storageMode: "upstash" | "local-file";
  telegramConfigured: boolean;
}

interface WebhookInfo {
  configured: boolean;
  botUsername: string | null;
  botName?: string | null;
  webhookUrl: string | null;
  pendingUpdates?: number;
  lastError?: string | null;
}

function attachLightDismissFallback(dialog: HTMLDialogElement | null) {
  if (!dialog) return () => {};
  if ("closedBy" in HTMLDialogElement.prototype) return () => {};

  const onClick = (event: MouseEvent) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const inside =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!inside) {
      dialog.close();
    }
  };
  dialog.addEventListener("click", onClick);
  return () => dialog.removeEventListener("click", onClick);
}

export default function ExpenseApp({
  initialSettings,
  initialSummary,
  storageMode,
  telegramConfigured,
}: ExpenseAppProps) {
  const [settings, setSettings] = useState<TripSettings>(initialSettings);
  const [summary, setSummary] = useState<TripSummary>(initialSummary);
  const [quickInput, setQuickInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>("all");

  // Settings form state
  const [tripNameInput, setTripNameInput] = useState(initialSettings.tripName);
  const [budgetInput, setBudgetInput] = useState(
    String(initialSettings.budgetThb)
  );
  const [rateInput, setRateInput] = useState(
    String(initialSettings.exchangeRate)
  );
  const [webhookInfo, setWebhookInfo] = useState<WebhookInfo | null>(null);
  const [webhookBusy, setWebhookBusy] = useState(false);
  const [webhookNotice, setWebhookNotice] = useState<string | null>(null);

  // Edit expense state
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [editNote, setEditNote] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editCurrency, setEditCurrency] = useState<Currency>("VND");
  const [editDate, setEditDate] = useState("");
  const [editCategory, setEditCategory] = useState<ExpenseCategory>("other");

  // Delete confirmation state
  const [deletingExpense, setDeletingExpense] = useState<Expense | null>(null);

  // Dialog refs
  const settingsDialogRef = useRef<HTMLDialogElement>(null);
  const editDialogRef = useRef<HTMLDialogElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  // Light-dismiss fallback for browsers without native closedby support (Safari)
  useEffect(() => {
    const c1 = attachLightDismissFallback(settingsDialogRef.current);
    const c2 = attachLightDismissFallback(editDialogRef.current);
    const c3 = attachLightDismissFallback(deleteDialogRef.current);
    return () => {
      c1();
      c2();
      c3();
    };
  }, []);

  const refreshData = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const res = await fetch("/api/expenses", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setSettings(data.settings);
      setSummary(data.summary);
    } finally {
      if (!silent) setRefreshing(false);
    }
  }, []);

  // Auto-refresh when returning from Telegram app to browser
  useEffect(() => {
    const onFocus = () => refreshData(true);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refreshData]);

  // Live preview of quick input
  const quickPreview = useMemo(() => {
    const parsed = parseExpenseLine(quickInput);
    if (!parsed) return null;
    const converted = convertCurrency(
      parsed.amount,
      parsed.currency,
      settings.exchangeRate
    );
    return { ...parsed, ...converted };
  }, [quickInput, settings.exchangeRate]);

  async function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!quickInput.trim() || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quickText: quickInput,
          date: selectedDate !== "all" ? selectedDate : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "บันทึกไม่สำเร็จ");
        return;
      }
      setSettings(data.settings);
      setSummary(data.summary);
      setQuickInput("");
      showToast("บันทึกรายจ่ายแล้ว!");
    } catch {
      setErrorMsg("เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ");
    } finally {
      setSubmitting(false);
    }
  }

  async function openSettingsModal() {
    setTripNameInput(settings.tripName);
    setBudgetInput(String(settings.budgetThb));
    setRateInput(String(settings.exchangeRate));
    setWebhookNotice(null);
    settingsDialogRef.current?.showModal();

    if (telegramConfigured) {
      try {
        const res = await fetch("/api/telegram/webhook", { cache: "no-store" });
        if (res.ok) {
          setWebhookInfo(await res.json());
        }
      } catch {
        // ignore
      }
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tripName: tripNameInput,
        budgetThb: Number(budgetInput),
        exchangeRate: Number(rateInput),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
      setSummary(data.summary);
      settingsDialogRef.current?.close();
      showToast("บันทึกการตั้งค่าแล้ว");
    }
  }

  async function handleSetWebhook() {
    setWebhookBusy(true);
    setWebhookNotice(null);
    try {
      const res = await fetch("/api/telegram/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setWebhookNotice(data.error || "ตั้งค่า Webhook ไม่สำเร็จ");
      } else {
        setWebhookNotice(`เชื่อมต่อสำเร็จ: ${data.webhookUrl}`);
        const infoRes = await fetch("/api/telegram/webhook", {
          cache: "no-store",
        });
        if (infoRes.ok) setWebhookInfo(await infoRes.json());
      }
    } finally {
      setWebhookBusy(false);
    }
  }

  function openEditModal(exp: Expense) {
    setEditingExpense(exp);
    setEditNote(exp.note);
    setEditAmount(String(exp.amount));
    setEditCurrency(exp.currency);
    setEditDate(exp.date);
    setEditCategory(exp.category);
    editDialogRef.current?.showModal();
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingExpense) return;
    const res = await fetch(`/api/expenses/${editingExpense.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        note: editNote,
        amount: Number(editAmount),
        currency: editCurrency,
        date: editDate,
        category: editCategory,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
      setSummary(data.summary);
      editDialogRef.current?.close();
      setEditingExpense(null);
      showToast("แก้ไขรายการแล้ว");
    }
  }

  function openDeleteModal(exp: Expense) {
    setDeletingExpense(exp);
    deleteDialogRef.current?.showModal();
  }

  async function confirmDelete() {
    if (!deletingExpense) return;
    const res = await fetch(`/api/expenses/${deletingExpense.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
      setSummary(data.summary);
      showToast("ลบรายการแล้ว");
    }
    deleteDialogRef.current?.close();
    setDeletingExpense(null);
  }

  function exportCsv() {
    const rows = [
      ["วันที่", "เวลา", "รายการ", "หมวดหมู่", "ยอดเดิม", "สกุลเงิน", "บาท (THB)", "ดอง (VND)", "แหล่งที่มา"],
    ];
    for (const day of summary.days) {
      for (const e of day.expenses) {
        rows.push([
          e.date,
          formatVietnamTime(e.createdAt),
          `"${e.note.replace(/"/g, '""')}"`,
          CATEGORY_META[e.category]?.label ?? e.category,
          String(e.amount),
          e.currency,
          String(e.amountThb),
          String(e.amountVnd),
          e.source,
        ]);
      }
    }
    const csvContent = "\uFEFF" + rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vietnam-expenses-${summary.todayDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const visibleDays =
    selectedDate === "all"
      ? summary.days
      : summary.days.filter((d) => d.date === selectedDate);

  const isOverBudget = summary.remainingThb < 0;
  const barPercent = Math.min(100, Math.max(0, summary.percentUsed));
  const barColor =
    isOverBudget || summary.percentUsed >= 95
      ? "bg-rose-400"
      : summary.percentUsed >= 75
        ? "bg-amber-300"
        : "bg-emerald-300";

  return (
    <div className="max-w-xl mx-auto pb-16">
      {/* Top Hero Card */}
      <header className="bg-gradient-to-br from-[#C8322B] via-[#B42722] to-[#8E1C19] text-white px-5 pt-6 pb-8 rounded-b-[2rem] shadow-lg">
        <div className="flex items-center justify-between gap-2 mb-5">
          <div>
            <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
              {settings.tripName}
            </h1>
            <button
              type="button"
              onClick={openSettingsModal}
              className="text-xs text-red-100/90 hover:text-white underline-offset-2 hover:underline mt-0.5 cursor-pointer"
            >
              เรท 1 ฿ = {settings.exchangeRate.toLocaleString("en-US")} ₫ · แตะเพื่อแก้ไข
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => refreshData(false)}
              aria-label="รีเฟรชข้อมูล"
              className="p-2.5 rounded-full bg-white/15 hover:bg-white/25 transition cursor-pointer"
            >
              <RefreshCw
                className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={exportCsv}
              aria-label="ส่งออก CSV"
              className="p-2.5 rounded-full bg-white/15 hover:bg-white/25 transition cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={openSettingsModal}
              aria-label="ตั้งค่าทริปและ Telegram"
              className="p-2.5 rounded-full bg-white/15 hover:bg-white/25 transition cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Remaining Budget */}
        <div className="bg-black/15 backdrop-blur-sm rounded-2xl p-4 border border-white/15">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs uppercase tracking-wider text-red-100">
              {isOverBudget ? "เกินงบประมาณ" : "งบประมาณคงเหลือ"}
            </span>
            <span className="text-xs font-medium text-red-100">
              ใช้ไปแล้ว {summary.percentUsed}%
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-2.5 flex-wrap">
            <span
              className={`text-3xl font-bold tracking-tight ${
                isOverBudget ? "text-amber-200" : "text-white"
              }`}
            >
              {isOverBudget ? "-" : ""}
              {formatVnd(Math.abs(summary.remainingVnd))}
            </span>
            <span className="text-sm text-red-100/90">
              ({isOverBudget ? "-" : ""}
              {formatThb(Math.abs(summary.remainingThb))})
            </span>
          </div>

          {/* Progress Bar */}
          <div className="mt-3 h-2.5 w-full rounded-full bg-black/25 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${barColor}`}
              style={{ width: `${barPercent}%` }}
            />
          </div>

          {/* 3 Mini Stats */}
          <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-white/15 text-center">
            <div>
              <p className="text-[11px] text-red-100/80">งบทั้งหมด</p>
              <p className="text-sm font-semibold mt-0.5">
                {formatVnd(summary.budgetVnd)}
              </p>
              <p className="text-[10px] text-red-100/75">
                {formatThb(summary.budgetThb)}
              </p>
            </div>
            <div className="border-x border-white/15">
              <p className="text-[11px] text-red-100/80">ใช้ไปทั้งหมด</p>
              <p className="text-sm font-semibold mt-0.5">
                {formatVnd(summary.totalSpentVnd)}
              </p>
              <p className="text-[10px] text-red-100/75">
                {formatThb(summary.totalSpentThb)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-red-100/80">ใช้ไปวันนี้</p>
              <p className="text-sm font-semibold mt-0.5">
                {formatVnd(summary.todaySpentVnd)}
              </p>
              <p className="text-[10px] text-red-100/75">
                {formatThb(summary.todaySpentThb)}
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="px-4 -mt-4 space-y-4">
        {/* Quick Add Card */}
        <section className="bg-white rounded-2xl shadow-sm border border-stone-200/80 p-3.5">
          <form onSubmit={handleQuickAdd} className="flex gap-2">
            <input
              type="text"
              value={quickInput}
              onChange={(e) => {
                setQuickInput(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="พิมพ์เช่น 50k เฝอ, 120000 grab, 100b กาแฟ"
              aria-label="เพิ่มรายจ่ายด่วน"
              className="flex-1 min-w-0 rounded-xl bg-stone-50 border border-stone-200 px-3.5 py-2.5 text-sm placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#C8322B]/30 focus:border-[#C8322B]"
            />
            <button
              type="submit"
              disabled={submitting || !quickInput.trim()}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#C8322B] hover:bg-[#AD2620] disabled:opacity-45 text-white font-medium text-sm px-4 py-2.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              จด
            </button>
          </form>

          {quickPreview && (
            <div className="mt-2 flex items-center justify-between text-xs bg-amber-50/90 text-amber-900 rounded-lg px-3 py-1.5 border border-amber-200/60">
              <span>
                {CATEGORY_META[quickPreview.category].emoji} {quickPreview.note}
              </span>
              <span className="font-semibold">
                {formatVnd(quickPreview.amountVnd)} ≈{" "}
                {formatThb(quickPreview.amountThb)}
              </span>
            </div>
          )}

          {errorMsg && (
            <p className="mt-2 text-xs text-rose-600 font-medium">{errorMsg}</p>
          )}
        </section>

        {/* Telegram Status Banner */}
        <section className="flex items-center justify-between gap-3 bg-sky-50 border border-sky-200/70 rounded-2xl px-4 py-3 text-xs text-sky-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="shrink-0 w-7 h-7 rounded-full bg-sky-500 text-white flex items-center justify-center">
              <Send className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold truncate">
                {telegramConfigured
                  ? "เชื่อมต่อ Telegram Bot พร้อมใช้งาน"
                  : "ยังไม่ได้ใส่ Telegram Bot Token"}
              </p>
              <p className="text-sky-700/90 truncate">
                {telegramConfigured
                  ? "พิมพ์ 50k เฝอ ใน Telegram ยอดจะเด้งเข้าหน้านี้ทันที"
                  : "กดตั้งค่าเพื่อดูวิธีเชื่อมต่อกับ @BotFather"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openSettingsModal}
            className="shrink-0 text-sky-700 hover:text-sky-900 font-semibold underline underline-offset-2 cursor-pointer"
          >
            ตั้งค่า
          </button>
        </section>

        {/* Date Filter Pills */}
        {summary.days.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedDate("all")}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                selectedDate === "all"
                  ? "bg-stone-900 text-white"
                  : "bg-white text-stone-600 border border-stone-200 hover:bg-stone-100"
              }`}
            >
              ทุกวัน ({summary.daysCount})
            </button>
            {summary.days.map((day) => (
              <button
                key={day.date}
                type="button"
                onClick={() => setSelectedDate(day.date)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                  selectedDate === day.date
                    ? "bg-[#C8322B] text-white"
                    : "bg-white text-stone-600 border border-stone-200 hover:bg-stone-100"
                }`}
              >
                {formatThaiDate(day.date)}
              </button>
            ))}
          </div>
        )}

        {/* Daily Expense List */}
        {visibleDays.length === 0 ? (
          <section className="bg-white rounded-2xl border border-stone-200/80 p-10 text-center">
            <div className="w-12 h-12 rounded-2xl bg-red-50 text-[#C8322B] mx-auto flex items-center justify-center mb-3">
              <Wallet className="w-6 h-6" />
            </div>
            <h2 className="font-semibold text-stone-800">
              ยังไม่มีรายจ่ายในทริปนี้
            </h2>
            <p className="text-sm text-stone-500 mt-1">
              ลองพิมพ์ <code className="bg-stone-100 px-1.5 py-0.5 rounded">50k เฝอ</code>{" "}
              ในช่องด้านบน หรือส่งข้อความเข้า Telegram Bot ได้เลยครับ
            </p>
          </section>
        ) : (
          <div className="space-y-4">
            {visibleDays.map((day) => (
              <section
                key={day.date}
                className="bg-white rounded-2xl border border-stone-200/80 shadow-xs overflow-hidden"
              >
                {/* Day Header */}
                <div className="flex items-center justify-between px-4 py-3 bg-stone-50/90 border-b border-stone-100">
                  <div>
                    <h2 className="text-sm font-bold text-stone-800">
                      {formatThaiDate(day.date)}
                    </h2>
                    <p className="text-[11px] text-stone-500">
                      {day.count} รายการ
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-[#C8322B]">
                      {formatThb(day.totalThb)}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      {formatVnd(day.totalVnd)}
                    </p>
                  </div>
                </div>

                {/* Items */}
                <ul className="divide-y divide-stone-100">
                  {day.expenses.map((exp) => {
                    const meta =
                      CATEGORY_META[exp.category] ?? CATEGORY_META.other;
                    return (
                      <li
                        key={exp.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-stone-50/60 transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-base ${meta.colorClass}`}
                          >
                            {meta.emoji}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-stone-900 truncate">
                              {exp.note}
                            </p>
                            <div className="flex items-center gap-1.5 text-[11px] text-stone-500 mt-0.5">
                              <span>{formatVietnamTime(exp.createdAt)}</span>
                              <span>·</span>
                              <span>{meta.label}</span>
                              {exp.source === "telegram" && (
                                <span className="inline-flex items-center px-1.5 py-0.2 rounded bg-sky-100 text-sky-700 font-medium text-[10px]">
                                  TG
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right">
                            <p className="text-sm font-semibold text-stone-900">
                              {formatThb(exp.amountThb)}
                            </p>
                            <p className="text-[11px] text-stone-500">
                              {formatVnd(exp.amountVnd)}
                            </p>
                          </div>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(exp)}
                              aria-label={`แก้ไข ${exp.note}`}
                              className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openDeleteModal(exp)}
                              aria-label={`ลบ ${exp.note}`}
                              className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}

        {/* Footer info */}
        <footer className="text-center text-[11px] text-stone-400 pt-2">
          Storage: {storageMode === "upstash" ? "Upstash Redis (Cloud)" : "Local JSON (data/db.json)"} ·
          เฉลี่ยวันละ {formatThb(summary.dailyAverageThb)}
        </footer>
      </main>

      {/* Toast */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 bg-stone-900 text-white text-xs font-medium px-4 py-2.5 rounded-full shadow-lg z-50"
        >
          {toastMsg}
        </div>
      )}

      {/* Settings & Telegram Dialog */}
      <dialog
        ref={settingsDialogRef}
        closedby="any"
        aria-labelledby="settings-dialog-title"
      >
        <div className="bg-white rounded-2xl p-5 shadow-2xl border border-stone-200 max-h-[85dvh] overflow-y-auto">
          <div className="flex items-center justify-between mb-4">
            <h1
              id="settings-dialog-title"
              className="text-base font-bold text-stone-900"
            >
              ตั้งค่าทริป & Telegram
            </h1>
            <button
              type="button"
              onClick={() => settingsDialogRef.current?.close()}
              aria-label="ปิดหน้าต่าง"
              className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveSettings} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                ชื่อทริป
              </label>
              <input
                type="text"
                value={tripNameInput}
                onChange={(e) => setTripNameInput(e.target.value)}
                required
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C8322B]/30"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  งบประมาณทั้งหมด (บาท)
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  required
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C8322B]/30"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  เรทเงิน (1 บาท = กี่ดอง)
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={rateInput}
                  onChange={(e) => setRateInput(e.target.value)}
                  required
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C8322B]/30"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-[#C8322B] hover:bg-[#AD2620] text-white font-semibold text-sm py-2.5 transition cursor-pointer"
            >
              บันทึกการตั้งค่า
            </button>
          </form>

          {/* Telegram Webhook Section */}
          <div className="mt-5 pt-4 border-t border-stone-200 space-y-2.5">
            <h2 className="text-sm font-bold text-stone-800 flex items-center gap-1.5">
              <Send className="w-4 h-4 text-sky-600" />
              การเชื่อมต่อ Telegram Bot
            </h2>

            {!telegramConfigured ? (
              <p className="text-xs text-stone-600 leading-relaxed">
                ยังไม่ได้ตั้งค่า <code className="bg-stone-100 px-1 rounded">TELEGRAM_BOT_TOKEN</code>{" "}
                สร้างบอทฟรีได้ที่ <strong>@BotFather</strong> ใน Telegram แล้วนำ Token มาใส่ใน{" "}
                <code className="bg-stone-100 px-1 rounded">.env.local</code> (หรือ Environment Variables บน Vercel)
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                {webhookInfo?.botUsername && (
                  <p className="text-stone-700">
                    บอท: <strong>@{webhookInfo.botUsername}</strong>
                  </p>
                )}
                <p className="text-stone-600 break-all">
                  Webhook ปัจจุบัน:{" "}
                  <span className="font-mono text-stone-800">
                    {webhookInfo?.webhookUrl || "ยังไม่ได้ตั้ง (หรือกำลังใช้ Local Polling)"}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={handleSetWebhook}
                  disabled={webhookBusy}
                  className="w-full rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-medium text-xs py-2.5 transition cursor-pointer"
                >
                  {webhookBusy
                    ? "กำลังเชื่อมต่อ..."
                    : "เชื่อมต่อ Telegram Webhook กับ URL ปัจจุบัน (สำหรับ Vercel/HTTPS)"}
                </button>
                {webhookNotice && (
                  <p className="text-xs text-sky-800 bg-sky-50 border border-sky-200 rounded-lg p-2">
                    {webhookNotice}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </dialog>

      {/* Edit Expense Dialog */}
      <dialog
        ref={editDialogRef}
        closedby="any"
        aria-labelledby="edit-dialog-title"
      >
        <div className="bg-white rounded-2xl p-5 shadow-2xl border border-stone-200">
          <div className="flex items-center justify-between mb-4">
            <h1
              id="edit-dialog-title"
              className="text-base font-bold text-stone-900"
            >
              แก้ไขรายจ่าย
            </h1>
            <button
              type="button"
              onClick={() => editDialogRef.current?.close()}
              aria-label="ปิดหน้าต่าง"
              className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveEdit} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                รายการ
              </label>
              <input
                type="text"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                required
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  จำนวนเงิน
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  required
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  สกุลเงิน
                </label>
                <select
                  value={editCurrency}
                  onChange={(e) => setEditCurrency(e.target.value as Currency)}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm bg-white"
                >
                  <option value="VND">VND (ดอง ₫)</option>
                  <option value="THB">THB (บาท ฿)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  วันที่
                </label>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  required
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  หมวดหมู่
                </label>
                <select
                  value={editCategory}
                  onChange={(e) =>
                    setEditCategory(e.target.value as ExpenseCategory)
                  }
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm bg-white"
                >
                  {Object.entries(CATEGORY_META).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.emoji} {meta.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => editDialogRef.current?.close()}
                className="px-4 py-2 rounded-xl text-sm text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-[#C8322B] hover:bg-[#AD2620] text-white cursor-pointer"
              >
                บันทึก
              </button>
            </div>
          </form>
        </div>
      </dialog>

      {/* Delete Confirmation Dialog */}
      <dialog
        ref={deleteDialogRef}
        closedby="any"
        aria-labelledby="delete-dialog-title"
      >
        <div className="bg-white rounded-2xl p-5 shadow-2xl border border-stone-200">
          <h1
            id="delete-dialog-title"
            className="text-base font-bold text-stone-900"
          >
            ลบรายการนี้ใช่ไหม?
          </h1>
          {deletingExpense && (
            <p className="text-sm text-stone-600 mt-2">
              <strong>{deletingExpense.note}</strong> —{" "}
              {formatVnd(deletingExpense.amountVnd)} (
              {formatThb(deletingExpense.amountThb)})
            </p>
          )}
          <div className="flex justify-end gap-2 mt-5">
            <button
              type="button"
              autoFocus
              onClick={() => deleteDialogRef.current?.close()}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-stone-100 hover:bg-stone-200 text-stone-800 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={confirmDelete}
              className="px-4 py-2 rounded-xl text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
            >
              ลบเลย
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
