import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return NextResponse.json({
      configured: false,
      webhookUrl: null,
      botUsername: null,
    });
  }

  try {
    const [meRes, hookRes] = await Promise.all([
      fetch(`https://api.telegram.org/bot${token}/getMe`, { cache: "no-store" }),
      fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`, {
        cache: "no-store",
      }),
    ]);

    const meData = (await meRes.json()) as {
      ok: boolean;
      result?: { username?: string; first_name?: string };
    };
    const hookData = (await hookRes.json()) as {
      ok: boolean;
      result?: { url?: string; pending_update_count?: number; last_error_message?: string };
    };

    return NextResponse.json({
      configured: true,
      botUsername: meData.result?.username ?? null,
      botName: meData.result?.first_name ?? null,
      webhookUrl: hookData.result?.url || null,
      pendingUpdates: hookData.result?.pending_update_count ?? 0,
      lastError: hookData.result?.last_error_message ?? null,
    });
  } catch (err) {
    console.error("GET /api/telegram/webhook error:", err);
    return NextResponse.json(
      { error: "เชื่อมต่อ Telegram API ไม่สำเร็จ" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return NextResponse.json(
      { error: "ยังไม่ได้ตั้งค่า TELEGRAM_BOT_TOKEN ใน Environment Variables" },
      { status: 400 }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      webhookUrl?: string;
    };

    const origin = request.headers.get("origin") || new URL(request.url).origin;
    const targetUrl = (body.webhookUrl?.trim() || `${origin}/api/telegram`).replace(
      /\/+$/,
      ""
    );

    if (!targetUrl.startsWith("https://")) {
      return NextResponse.json(
        {
          error:
            "Telegram Webhook ต้องเป็น HTTPS (เช่น URL จาก Vercel) ถ้าทดสอบในเครื่องให้รัน npm run bot:dev แทนครับ",
        },
        { status: 400 }
      );
    }

    const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
    const payload: Record<string, string> = { url: targetUrl };
    if (secret) {
      payload.secret_token = secret;
    }

    const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = (await res.json()) as { ok: boolean; description?: string };
    if (!data.ok) {
      return NextResponse.json(
        { error: data.description || "ตั้งค่า Webhook ไม่สำเร็จ" },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      webhookUrl: targetUrl,
      description: data.description,
    });
  } catch (err) {
    console.error("POST /api/telegram/webhook error:", err);
    return NextResponse.json(
      { error: "ตั้งค่า Webhook ไม่สำเร็จ" },
      { status: 500 }
    );
  }
}
