import {
  addExpenses,
  deleteLatestExpense,
  readDatabase,
  updateSettings,
} from "./storage";
import { parseExpenseMessage } from "./parser";
import {
  buildTripSummary,
  CATEGORY_META,
  formatThaiDate,
  formatThb,
  formatVnd,
  getVietnamDateString,
} from "./format";

export interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    chat: {
      id: number;
      type: string;
      first_name?: string;
      username?: string;
    };
    text?: string;
    date: number;
  };
}

export async function sendTelegramMessage(
  chatId: number,
  text: string
): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.warn("TELEGRAM_BOT_TOKEN is not set; skipping reply.");
    return false;
  }

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error("Failed to send Telegram message:", res.status, errText);
    return false;
  }
  return true;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function isChatAllowed(chatId: number): boolean {
  const raw = process.env.TELEGRAM_ALLOWED_CHAT_IDS?.trim();
  if (!raw) return true;
  const allowed = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return allowed.includes(String(chatId));
}

function getHelpMessage(chatId: number, exchangeRate: number, budgetThb: number): string {
  return [
    "🇻🇳 <b>บอทจดรายจ่ายทริปเวียดนาม</b>",
    "",
    "<b>วิธีจดรายจ่าย (พิมพ์ตัวเลข + รายการ):</b>",
    "• <code>50k เฝอ</code> หรือ <code>50000 เฝอ</code> → เงินดอง (VND)",
    "• <code>1.5m โรงแรม</code> → 1,500,000 ดอง",
    "• <code>100b กาแฟ</code> หรือ <code>100บาท กาแฟ</code> → เงินบาท (THB)",
    "• พิมพ์หลายบรรทัดในข้อความเดียวก็ได้!",
    "",
    "<b>คำสั่งที่ใช้ได้:</b>",
    "/today — ดูยอดและรายการวันนี้",
    "/summary — สรุปรวมทั้งทริปและงบคงเหลือ",
    "/budget 15000 — ตั้งงบประมาณ (บาท)",
    "/rate 750 — ตั้งเรทแลกเปลี่ยน (1 บาท = กี่ดอง)",
    "/undo — ลบรายการล่าสุด",
    "",
    `⚙️ เรทปัจจุบัน: 1 ฿ = ${exchangeRate} ₫ | งบ: ${formatThb(budgetThb)}`,
    `🆔 Chat ID ของคุณ: <code>${chatId}</code>`,
  ].join("\n");
}

export async function handleTelegramUpdate(
  update: TelegramUpdate
): Promise<{ handled: boolean; reply?: string }> {
  const msg = update.message;
  if (!msg || !msg.text) {
    return { handled: false };
  }

  const chatId = msg.chat.id;
  const text = msg.text.trim();

  if (!isChatAllowed(chatId)) {
    const denied = `⛔ แชทนี้ยังไม่ได้รับอนุญาต\nChat ID ของคุณคือ <code>${chatId}</code>`;
    await sendTelegramMessage(chatId, denied);
    return { handled: true, reply: denied };
  }

  // Handle slash commands
  const [rawCmd, ...argParts] = text.split(/\s+/);
  const cmd = rawCmd.toLowerCase().split("@")[0];
  const args = argParts.join(" ").trim();

  if (cmd === "/start" || cmd === "/help") {
    const db = await readDatabase();
    const reply = getHelpMessage(
      chatId,
      db.settings.exchangeRate,
      db.settings.budgetThb
    );
    await sendTelegramMessage(chatId, reply);
    return { handled: true, reply };
  }

  if (cmd === "/today" || cmd === "/วันนี้") {
    const db = await readDatabase();
    const summary = buildTripSummary(db.expenses, db.settings);
    const today = summary.days.find((d) => d.date === summary.todayDate);

    if (!today || today.expenses.length === 0) {
      const reply = [
        `📅 <b>${formatThaiDate(summary.todayDate)}</b>`,
        "ยังไม่มีรายจ่ายวันนี้ครับ",
        "",
        `💰 เหลืองบ: <b>${formatThb(summary.remainingThb)}</b> / ${formatThb(summary.budgetThb)}`,
      ].join("\n");
      await sendTelegramMessage(chatId, reply);
      return { handled: true, reply };
    }

    const lines = today.expenses.map((e) => {
      const emoji = CATEGORY_META[e.category]?.emoji ?? "💸";
      return `${emoji} ${escapeHtml(e.note)} — ${formatVnd(e.amountVnd)} (${formatThb(e.amountThb)})`;
    });

    const reply = [
      `📅 <b>${formatThaiDate(today.date)}</b> (${today.count} รายการ)`,
      "",
      ...lines,
      "",
      `🧾 รวมวันนี้: <b>${formatThb(today.totalThb)}</b> (${formatVnd(today.totalVnd)})`,
      `💰 เหลืองบ: <b>${formatThb(summary.remainingThb)}</b> / ${formatThb(summary.budgetThb)}`,
    ].join("\n");
    await sendTelegramMessage(chatId, reply);
    return { handled: true, reply };
  }

  if (cmd === "/summary" || cmd === "/สรุป") {
    const db = await readDatabase();
    const summary = buildTripSummary(db.expenses, db.settings);

    const dayLines =
      summary.days.length > 0
        ? summary.days.slice(0, 10).map(
            (d) =>
              `• ${formatThaiDate(d.date)}: <b>${formatThb(d.totalThb)}</b> (${formatVnd(d.totalVnd)})`
          )
        : ["ยังไม่มีรายจ่ายในทริปนี้"];

    const statusIcon = summary.remainingThb < 0 ? "🚨 เกินงบ" : "💰 เหลืองบ";
    const reply = [
      `📊 <b>สรุป${escapeHtml(db.settings.tripName)}</b>`,
      "",
      `💸 ใช้ไปแล้วทั้งหมด: <b>${formatThb(summary.totalSpentThb)}</b> (${formatVnd(summary.totalSpentVnd)})`,
      `🎯 งบประมาณ: ${formatVnd(summary.budgetVnd)} (${formatThb(summary.budgetThb)})`,
      `${statusIcon}: <b>${formatVnd(Math.abs(summary.remainingVnd))}</b> (${formatThb(Math.abs(summary.remainingThb))}) · ใช้ไป ${summary.percentUsed}%`,
      "",
      "<b>สรุปรายวัน:</b>",
      ...dayLines,
    ].join("\n");
    await sendTelegramMessage(chatId, reply);
    return { handled: true, reply };
  }

  if (cmd === "/budget") {
    const num = Number(args.replace(/,/g, "").replace(/[^\d.]/g, ""));
    if (!Number.isFinite(num) || num <= 0) {
      const reply = "พิมพ์ยอดงบเป็นบาท เช่น <code>/budget 15000</code>";
      await sendTelegramMessage(chatId, reply);
      return { handled: true, reply };
    }
    const state = await updateSettings({ budgetThb: num });
    const summary = buildTripSummary(state.expenses, state.settings);
    const reply = [
      `✅ ตั้งงบใหม่เป็น <b>${formatThb(state.settings.budgetThb)}</b> แล้วครับ`,
      `💰 เหลืองบตอนนี้: <b>${formatThb(summary.remainingThb)}</b>`,
    ].join("\n");
    await sendTelegramMessage(chatId, reply);
    return { handled: true, reply };
  }

  if (cmd === "/rate") {
    const num = Number(args.replace(/,/g, "").replace(/[^\d.]/g, ""));
    if (!Number.isFinite(num) || num <= 0) {
      const reply = "พิมพ์เรทแลกเปลี่ยน (1 บาท = กี่ดอง) เช่น <code>/rate 750</code>";
      await sendTelegramMessage(chatId, reply);
      return { handled: true, reply };
    }
    const state = await updateSettings({ exchangeRate: num });
    const reply = `✅ ตั้งเรทใหม่เป็น <b>1 ฿ = ${state.settings.exchangeRate} ₫</b> แล้วครับ`;
    await sendTelegramMessage(chatId, reply);
    return { handled: true, reply };
  }

  if (cmd === "/undo") {
    const { deleted, state } = await deleteLatestExpense();
    if (!deleted) {
      const reply = "ยังไม่มีรายการให้ลบครับ";
      await sendTelegramMessage(chatId, reply);
      return { handled: true, reply };
    }
    const summary = buildTripSummary(state.expenses, state.settings);
    const reply = [
      `🗑️ ลบรายการล่าสุดแล้ว: <b>${escapeHtml(deleted.note)}</b> (${formatVnd(deleted.amountVnd)} / ${formatThb(deleted.amountThb)})`,
      `💰 เหลืองบตอนนี้: <b>${formatThb(summary.remainingThb)}</b>`,
    ].join("\n");
    await sendTelegramMessage(chatId, reply);
    return { handled: true, reply };
  }

  // Otherwise, parse as expense(s)
  const parsedItems = parseExpenseMessage(text);
  if (parsedItems.length === 0) {
    const reply = [
      "🤔 ไม่พบตัวเลขรายจ่ายครับ",
      "ลองพิมพ์แบบนี้ได้เลย:",
      "• <code>50k เฝอ</code> (50,000 ดอง)",
      "• <code>120000 grab</code> (120,000 ดอง)",
      "• <code>100b กาแฟ</code> (100 บาท)",
      "",
      "หรือพิมพ์ /summary เพื่อดูยอดสรุป",
    ].join("\n");
    await sendTelegramMessage(chatId, reply);
    return { handled: true, reply };
  }

  const todayDate = getVietnamDateString();
  const { added, state } = await addExpenses(
    parsedItems.map((item) => ({
      ...item,
      date: todayDate,
      source: "telegram",
      telegramChatId: chatId,
      telegramMessageId: msg.message_id,
    }))
  );

  const summary = buildTripSummary(state.expenses, state.settings);

  const itemLines = added.map((e) => {
    const emoji = CATEGORY_META[e.category]?.emoji ?? "💸";
    return `${emoji} ${escapeHtml(e.note)} — <b>${formatVnd(e.amountVnd)}</b> (${formatThb(e.amountThb)})`;
  });

  const remainLabel =
    summary.remainingThb < 0
      ? `🚨 เกินงบ: <b>${formatVnd(Math.abs(summary.remainingVnd))}</b> (${formatThb(Math.abs(summary.remainingThb))})`
      : `💰 เหลืองบ: <b>${formatVnd(summary.remainingVnd)}</b> (${formatThb(summary.remainingThb)})`;

  const reply = [
    added.length === 1 ? "✅ <b>บันทึกแล้ว!</b>" : `✅ <b>บันทึก ${added.length} รายการแล้ว!</b>`,
    ...itemLines,
    "",
    `📅 วันนี้ใช้ไป: <b>${formatThb(summary.todaySpentThb)}</b> (${formatVnd(summary.todaySpentVnd)})`,
    remainLabel,
  ].join("\n");

  await sendTelegramMessage(chatId, reply);
  return { handled: true, reply };
}
