import test from "node:test";
import assert from "node:assert/strict";
import { parseExpenseLine, parseExpenseMessage } from "./parser.ts";
import { convertCurrency } from "./format.ts";

test("parses VND shorthand with k and m", () => {
  const pho = parseExpenseLine("50k เฝอ");
  assert.deepEqual(pho, {
    amount: 50000,
    currency: "VND",
    note: "เฝอ",
    category: "food",
  });

  const hotel = parseExpenseLine("1.5m โรงแรมดานัง");
  assert.deepEqual(hotel, {
    amount: 1500000,
    currency: "VND",
    note: "โรงแรมดานัง",
    category: "hotel",
  });
});

test("parses plain numbers as VND and b/บาท/thb as THB", () => {
  const grab = parseExpenseLine("120,000 grab สนามบิน");
  assert.equal(grab?.amount, 120000);
  assert.equal(grab?.currency, "VND");
  assert.equal(grab?.category, "transport");

  const coffee = parseExpenseLine("100b กาแฟ");
  assert.equal(coffee?.amount, 100);
  assert.equal(coffee?.currency, "THB");
  assert.equal(coffee?.note, "กาแฟ");
  assert.equal(coffee?.category, "drink");

  const bahtWord = parseExpenseLine("250บาท ซิมเวียดนาม");
  assert.equal(bahtWord?.amount, 250);
  assert.equal(bahtWord?.currency, "THB");
  assert.equal(bahtWord?.category, "shopping");
});

test("parses text-first format and multi-line messages", () => {
  const trailing = parseExpenseLine("กาแฟไข่ 45k");
  assert.equal(trailing?.amount, 45000);
  assert.equal(trailing?.currency, "VND");
  assert.equal(trailing?.note, "กาแฟไข่");

  const multi = parseExpenseMessage("50k เฝอ\n35k กาแฟ\n120b ซื้อของฝาก");
  assert.equal(multi.length, 3);
  assert.equal(multi[0].amount, 50000);
  assert.equal(multi[1].amount, 35000);
  assert.equal(multi[2].currency, "THB");
});

test("ignores non-expense chat text and commands", () => {
  assert.equal(parseExpenseLine("สวัสดี"), null);
  assert.equal(parseExpenseLine("/summary"), null);
});

test("converts VND and THB accurately", () => {
  const vndToThb = convertCurrency(75000, "VND", 750);
  assert.deepEqual(vndToThb, { amountVnd: 75000, amountThb: 100 });

  const thbToVnd = convertCurrency(200, "THB", 750);
  assert.deepEqual(thbToVnd, { amountVnd: 150000, amountThb: 200 });
});
