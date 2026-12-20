import { NextResponse } from "next/server";
import { readDatabase, updateSettings } from "@/lib/storage";
import { buildTripSummary } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await readDatabase();
    return NextResponse.json({ settings: db.settings });
  } catch (err) {
    console.error("GET /api/settings error:", err);
    return NextResponse.json({ error: "โหลดการตั้งค่าไม่สำเร็จ" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as {
      tripName?: string;
      budgetThb?: number;
      exchangeRate?: number;
      startDate?: string;
      endDate?: string;
    };

    const state = await updateSettings({
      tripName: body.tripName,
      budgetThb:
        body.budgetThb !== undefined ? Number(body.budgetThb) : undefined,
      exchangeRate:
        body.exchangeRate !== undefined ? Number(body.exchangeRate) : undefined,
      startDate: body.startDate,
      endDate: body.endDate,
    });

    return NextResponse.json({
      settings: state.settings,
      summary: buildTripSummary(state.expenses, state.settings),
    });
  } catch (err) {
    console.error("PUT /api/settings error:", err);
    return NextResponse.json({ error: "บันทึกการตั้งค่าไม่สำเร็จ" }, { status: 500 });
  }
}
