import { NextResponse } from "next/server";
import { deleteExpenseById, updateExpenseById } from "@/lib/storage";
import { buildTripSummary } from "@/lib/format";
import type { Currency, ExpenseCategory } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { deleted, state } = await deleteExpenseById(id);
    if (!deleted) {
      return NextResponse.json({ error: "ไม่พบรายการนี้" }, { status: 404 });
    }
    return NextResponse.json({
      deleted,
      settings: state.settings,
      summary: buildTripSummary(state.expenses, state.settings),
    });
  } catch (err) {
    console.error("DELETE /api/expenses/[id] error:", err);
    return NextResponse.json({ error: "ลบรายการไม่สำเร็จ" }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      note?: string;
      amount?: number;
      currency?: Currency;
      date?: string;
      category?: ExpenseCategory;
    };

    const { updated, state } = await updateExpenseById(id, {
      note: body.note,
      amount: body.amount !== undefined ? Number(body.amount) : undefined,
      currency: body.currency,
      date: body.date,
      category: body.category,
    });

    if (!updated) {
      return NextResponse.json({ error: "ไม่พบรายการนี้" }, { status: 404 });
    }

    return NextResponse.json({
      updated,
      settings: state.settings,
      summary: buildTripSummary(state.expenses, state.settings),
    });
  } catch (err) {
    console.error("PATCH /api/expenses/[id] error:", err);
    return NextResponse.json(
      { error: "แก้ไขรายการไม่สำเร็จ" },
      { status: 500 }
    );
  }
}
