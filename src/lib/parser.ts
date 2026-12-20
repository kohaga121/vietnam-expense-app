import type { Currency, ExpenseCategory } from "./types";

export interface ParsedExpenseInput {
  amount: number;
  currency: Currency;
  note: string;
  category: ExpenseCategory;
}

const AMOUNT_TOKEN_RE =
  /^(?:฿)?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k|m|b|thb|vnd|d|₫|฿|บาท|ดอง)?$/i;

const LEADING_AMOUNT_RE =
  /^(?:฿)?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k|m|b|thb|vnd|d|₫|฿|บาท|ดอง)?(?:\s+(.*))?$/i;

const TRAILING_AMOUNT_RE =
  /^(.+?)\s+(?:฿)?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k|m|b|thb|vnd|d|₫|฿|บาท|ดอง)?$/i;

function parseNumberAndCurrency(
  rawNumber: string,
  rawUnit?: string,
  hadLeadingBahtSign?: boolean
): { amount: number; currency: Currency } | null {
  const num = Number(rawNumber.replace(/,/g, ""));
  if (!Number.isFinite(num) || num <= 0) return null;

  const unit = (rawUnit ?? "").toLowerCase();

  if (hadLeadingBahtSign || unit === "b" || unit === "thb" || unit === "฿" || unit === "บาท") {
    return { amount: num, currency: "THB" };
  }

  if (unit === "k") {
    return { amount: Math.round(num * 1_000), currency: "VND" };
  }

  if (unit === "m") {
    return { amount: Math.round(num * 1_000_000), currency: "VND" };
  }

  // Default currency when user types plain numbers (e.g. `50000 เฝอ`) is VND
  return { amount: Math.round(num), currency: "VND" };
}

export function detectCategory(note: string): ExpenseCategory {
  const text = note.toLowerCase();

  if (
    /(กาแฟ|cafe|coffee|ชา|tea|น้ำ|เบียร์|beer|บาร์|bar|cà phê|egg coffee|สมูทตี้|น้ำปั่น|ชานม|matcha)/.test(
      text
    )
  ) {
    return "drink";
  }
  if (
    /(เฝอ|pho|phở|ข้าว|อาหาร|กิน|มื้อ|บุ๋นจ่า|bun cha|บั๋นหมี่|banh mi|bánh mì|ซีฟู้ด|seafood|หมูกระทะ|ปิ้งย่าง|pizza|burger|ขนม|ไอติม|ผลไม้|breakfast|lunch|dinner|buffet|ร้านอาหาร|ปอเปี๊ยะ)/.test(
      text
    )
  ) {
    return "food";
  }
  if (
    /(grab|taxi|แท็กซี่|รถ|bus|รถเมล์|รถไฟ|train|เครื่องบิน|flight|สนามบิน|airport|น้ำมัน|เช่ามอไซ|มอเตอร์ไซค์|เรือ|boat|mrt|metro|วิน|ทางด่วน|ค่าส่ง)/.test(
      text
    )
  ) {
    return "transport";
  }
  if (/(โรงแรม|รร|hotel|ที่พัก|hostel|airbnb|resort|รีสอร์ท|ห้องพัก)/.test(text)) {
    return "hotel";
  }
  if (
    /(ซื้อ|ช้อป|ของฝาก|เสื้อ|รองเท้า|กระเป๋า|ตลาด|market|mart|7-11|circle k|winmart|ของใช้|ยา|ซิม|sim|esim|ของขวัญ)/.test(
      text
    )
  ) {
    return "shopping";
  }
  if (
    /(ตั๋ว|บัตร|ticket|เข้าชม|ทัวร์|tour|บานาฮิลล์|bana|กระเช้า|cable car|นวด|massage|สปา|spa|พิพิธภัณฑ์|museum|สวนสนุก|show|โชว์)/.test(
      text
    )
  ) {
    return "activity";
  }

  return "other";
}

/**
 * Parse a single line of expense text.
 * Supports:
 * - "50k เฝอ" -> 50,000 VND, note "เฝอ"
 * - "50000 เฝอ" -> 50,000 VND, note "เฝอ"
 * - "1.5m โรงแรม" -> 1,500,000 VND, note "โรงแรม"
 * - "100b กาแฟ" / "100บาท กาแฟ" / "฿100 กาแฟ" -> 100 THB, note "กาแฟ"
 * - "เฝอ 50k" / "grab สนามบิน 120000" -> text-first format
 * - "50k" -> 50,000 VND, note "รายจ่าย"
 */
export function parseExpenseLine(rawLine: string): ParsedExpenseInput | null {
  const line = rawLine.trim();
  if (!line || line.startsWith("/")) return null;

  // Case 1: Only an amount token (e.g. "50k" or "100b")
  const soloMatch = line.match(AMOUNT_TOKEN_RE);
  if (soloMatch) {
    const parsed = parseNumberAndCurrency(
      soloMatch[1],
      soloMatch[2],
      line.startsWith("฿")
    );
    if (!parsed) return null;
    return {
      ...parsed,
      note: "รายจ่าย",
      category: "other",
    };
  }

  // Case 2: Number first (e.g. "50k เฝอ", "100b กาแฟ", "50,000 ข้าวผัด")
  const leadingMatch = line.match(LEADING_AMOUNT_RE);
  if (leadingMatch && leadingMatch[3]?.trim()) {
    const parsed = parseNumberAndCurrency(
      leadingMatch[1],
      leadingMatch[2],
      line.startsWith("฿")
    );
    if (parsed) {
      const note = leadingMatch[3].trim();
      return {
        ...parsed,
        note,
        category: detectCategory(note),
      };
    }
  }

  // Case 3: Text first, number at end (e.g. "เฝอ 50k", "grab สนามบิน 120000", "กาแฟ ฿80")
  const trailingMatch = line.match(TRAILING_AMOUNT_RE);
  if (trailingMatch) {
    const note = trailingMatch[1].trim();
    const hadBahtSign = line.slice(trailingMatch[1].length).trim().startsWith("฿");
    const parsed = parseNumberAndCurrency(
      trailingMatch[2],
      trailingMatch[3],
      hadBahtSign
    );
    if (parsed && note) {
      return {
        ...parsed,
        note,
        category: detectCategory(note),
      };
    }
  }

  return null;
}

/**
 * Parse single or multi-line message into one or more expenses.
 */
export function parseExpenseMessage(text: string): ParsedExpenseInput[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const results: ParsedExpenseInput[] = [];
  for (const line of lines) {
    const parsed = parseExpenseLine(line);
    if (parsed) {
      results.push(parsed);
    }
  }
  return results;
}
