import { NextResponse } from "next/server";
import { addExpenses, getStorageMode, readDatabase } from "@/lib/storage";
import { buildTripSummary, getVietnamDateString } from "@/lib/format";
import { detectCategory, parseExpenseMessage } from "@/lib/parser";
import type { Currency, ExpenseCategory } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await readDatabase();
    const summary = buildTripSummary(db.expenses, db.settings);
    return NextResponse.json({
      settings: db.settings,
      summary,
      storageMode: getStorageMode(),
      telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
    });
  } catch (err) {
    console.error("GET /api/expenses error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดข้อมูลได้" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      quickText?: string;
      amount?: number;
      currency?: Currency;
      note?: string;
      date?: string;
      category?: ExpenseCategory;
    };

    const date =
      body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
        ? body.date
        : getVietnamDateString();

    if (typeof body.quickText === "string" && body.quickText.trim()) {
      const parsed = parseExpenseMessage(body.quickText);
      if (parsed.length === 0) {
        return NextResponse.json(
          { error: "รูปแบบไม่ถูกต้อง ลองพิมพ์เช่น 50k เฝอ หรือ 100b กาแฟ" },
          { status: 400 }
        );
      }
      const { added, state } = await addExpenses(
        parsed.map((item) => ({
          ...item,
          date,
          source: "web",
        }))
      );
      return NextResponse.json({
        added,
        settings: state.settings,
        summary: buildTripSummary(state.expenses, state.settings),
      });
    }

    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "กรุณาระบุจำนวนเงินที่มากกว่า 0" },
        { status: 400 }
      );
    }

    const currency: Currency = body.currency === "THB" ? "THB" : "VND";
    const note = (body.note ?? "").trim() || "รายจ่าย";
    const category = body.category ?? detectCategory(note);

    const { added, state } = await addExpenses([
      {
        amount,
        currency,
        note,
        category,
        date,
        source: "web",
      },
    ]);

    return NextResponse.json({
      added,
      settings: state.settings,
      summary: buildTripSummary(state.expenses, state.settings),
    });
  } catch (err) {
    console.error("POST /api/expenses error:", err);
    return NextResponse.json(
      { error: "บันทึกรายจ่ายไม่สำเร็จ" },
      { status: 500 }
    );
  }
}
