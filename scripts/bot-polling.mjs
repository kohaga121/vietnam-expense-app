/**
 * Local Telegram Polling Script (for testing on localhost without ngrok/HTTPS)
 * Usage:
 *   1. Put TELEGRAM_BOT_TOKEN in .env.local
 *   2. Start web app: npm run dev
 *   3. In another terminal: npm run bot:dev
 */
import fs from "node:fs";
import path from "node:path";

// Load .env.local if present
const envPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const APP_URL = process.env.LOCAL_APP_URL || "http://localhost:3000";
const SECRET = process.env.TELEGRAM_WEBHOOK_SECRET || "";

if (!TOKEN) {
  console.error("❌ กรุณาใส่ TELEGRAM_BOT_TOKEN ในไฟล์ .env.local ก่อนรันครับ");
  process.exit(1);
}

async function deleteWebhook() {
  await fetch(`https://api.telegram.org/bot${TOKEN}/deleteWebhook`);
}

async function poll() {
  await deleteWebhook();
  console.log("🤖 Telegram Local Polling เริ่มทำงานแล้ว! (ส่งข้อความหาบอทได้เลย)");
  console.log(`🔗 กำลังส่งต่อข้อความไปที่ ${APP_URL}/api/telegram`);

  let offset = 0;

  while (true) {
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${TOKEN}/getUpdates?timeout=25&offset=${offset}`
      );
      const data = await res.json();

      if (data.ok && Array.isArray(data.result)) {
        for (const update of data.result) {
          offset = update.update_id + 1;
          const text = update.message?.text;
          if (text) {
            console.log(`📩 [${update.message.chat.id}]: ${text}`);
          }
          const headers = { "Content-Type": "application/json" };
          if (SECRET) {
            headers["x-telegram-bot-api-secret-token"] = SECRET;
          }
          await fetch(`${APP_URL}/api/telegram`, {
            method: "POST",
            headers,
            body: JSON.stringify(update),
          });
        }
      }
    } catch (err) {
      console.error("⚠️ Polling error:", err.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

poll();
