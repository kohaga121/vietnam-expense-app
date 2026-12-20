# Vietnam Trip Expense Tracker 🇻🇳 + Telegram Bot

เว็บแอปบันทึกรายจ่ายเที่ยวเวียดนาม เชื่อมต่อ Telegram Bot พิมพ์ตัวเลข + ข้อความแล้วคำนวณแปลงเงิน VND ↔ THB สรุปรายวันและงบคงเหลือให้อัตโนมัติ

## วิธีพิมพ์รายจ่าย (ทั้งใน Telegram และบนเว็บ)
- `50k เฝอ` หรือ `50000 เฝอ` → **50,000 ₫** (แปลงเป็นบาทให้อัตโนมัติ)
- `1.5m โรงแรม` → **1,500,000 ₫**
- `100b กาแฟ` หรือ `100บาท กาแฟ` → **฿100** (แปลงเป็นดองให้อัตโนมัติ)
- พิมพ์ข้อความนำหน้าก็ได้ เช่น `เฝอ 50k`, `grab สนามบิน 120000`
- พิมพ์หลายบรรทัดในข้อความเดียวได้ บอทจะบันทึกให้ทุกรายการ!

### คำสั่ง Telegram Bot
- `/start` หรือ `/help` — วิธีใช้งาน & ดู Chat ID ของตัวเอง
- `/today` หรือ `/วันนี้` — สรุปรายการและยอดวันนี้
- `/summary` หรือ `/สรุป` — สรุปรวมทั้งทริป แยกรายวัน และงบคงเหลือ
- `/budget 15000` — ตั้งงบประมาณทั้งหมด (บาท)
- `/rate 750` — ตั้งเรทแลกเปลี่ยน (1 บาท = กี่ดอง)
- `/undo` — ลบรายการล่าสุดที่เพิ่งบันทึก

---

## ขั้นตอนที่ 1: สร้าง Telegram Bot (ฟรี, ใช้เวลา 1 นาที)
1. เปิดแอป Telegram ค้นหา **@BotFather**
2. พิมพ์ `/newbot` แล้วตั้งชื่อบอท (เช่น `My Vietnam Expense`) และ username ที่ลงท้ายด้วย `bot`
3. คัดลอก **HTTP API Token** ที่ได้มา (เช่น `123456:ABC-DEF...`)

## ขั้นตอนที่ 2: ทดลองใช้งานในเครื่อง (Local)
1. คัดลอกไฟล์ `.env.example` เป็น `.env.local` แล้วใส่ `TELEGRAM_BOT_TOKEN=...`
2. เปิด Terminal ที่โฟลเดอร์นี้แล้วรันเว็บแอป:
   ```bash
   npm run dev
   ```
   เปิดเว็บที่ `http://localhost:3000`
3. เปิดอีก Terminal เพื่อรันตัวรับข้อความ Telegram (Local Polling):
   ```bash
   npm run bot:dev
   ```
4. ทักหาบอทใน Telegram แล้วลองพิมพ์ `50k เฝอ` ได้เลย!

---

## ขั้นตอนที่ 3: ขึ้นออนไลน์ใช้งานจริงตอนอยู่เวียดนาม (Vercel + Upstash ฟรี 100%)
1. อัปโหลดโฟลเดอร์นี้ขึ้น GitHub แล้ว Import เข้า [Vercel](https://vercel.com)
2. เพิ่มฐานข้อมูลฟรี **Upstash Redis** (ผ่าน Vercel Marketplace → Storage → Upstash Redis หรือสมัครที่ [upstash.com](https://upstash.com))
3. ตั้งค่า Environment Variables ใน Vercel:
   - `TELEGRAM_BOT_TOKEN` = Token จาก @BotFather
   - `TELEGRAM_WEBHOOK_SECRET` = รหัสลับอะไรก็ได้ (เช่น `vietnam2026`)
   - `TELEGRAM_ALLOWED_CHAT_IDS` = (ไม่บังคับ) ใส่ Chat ID ของคุณ (พิมพ์ `/start` ในบอทเพื่อดูเลข)
   - `UPSTASH_REDIS_REST_URL` = URL จาก Upstash
   - `UPSTASH_REDIS_REST_TOKEN` = Token จาก Upstash
4. Deploy เสร็จแล้ว เปิดเว็บ Vercel ของคุณ → กดไอคอน **⚙️ ตั้งค่า** → กดปุ่ม **"เชื่อมต่อ Telegram Webhook กับ URL ปัจจุบัน"** เพียงครั้งเดียว
5. พร้อมใช้งาน 24 ชม. ตลอดทริปเวียดนาม! 🇻🇳✈️
