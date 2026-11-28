// Post-fair purchase rules and the WhatsApp links, checked against the real voucher data. Run: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { availableCount, isSoldOut, canBuy, stockLabel } from "../js/availability.js";
import { getDonatedVouchers, getVisibleVouchers } from "../js/data.js";
import { SELLER, contactUrl, purchaseMessage, purchaseUrl } from "../js/purchase.js";
import { calculateTotals } from "../js/stats.js";

const { vouchers } = JSON.parse(readFileSync(new URL("../data/vouchers.json", import.meta.url), "utf8"));
const byId = Object.fromEntries(vouchers.map((v) => [v.id, v]));

test("Mor's contact details", () => {
  assert.equal(SELLER.phoneDisplay, "052-405-8883");
  assert.equal(SELLER.whatsapp, "972524058883");
  assert.equal(SELLER.whatsapp, "972" + SELLER.phoneDisplay.replace(/\D/g, "").slice(1));
  assert.equal(contactUrl(), "https://wa.me/972524058883");
});

test("the message is exactly the approved text with the selected offer's data", () => {
  assert.equal(
    purchaseMessage({ businessName: "עסק לדוגמה", offer: "הצעה לדוגמה", voucherValue: 1500, discountedPrice: 750 }),
    ["היי מור,", "אשמח לרכוש שובר מדוכן המעשים הטובים.", "בית העסק: עסק לדוגמה", "הצעה לדוגמה", "שווי השובר: 1,500 ₪", "מחיר לרכישה: 750 ₪", "האם השובר עדיין זמין?"].join("\n"),
  );
});

test("missing information leaves its line out", () => {
  const text = purchaseMessage({ businessName: "עסק", offer: "", discountedPrice: 0 });
  assert.equal(text, ["היי מור,", "אשמח לרכוש שובר מדוכן המעשים הטובים.", "בית העסק: עסק", "האם השובר עדיין זמין?"].join("\n"));
  assert.ok(!/undefined|null|NaN/.test(text));
});

test("every real offer: its link goes to Mor, decodes to its own message, and offers of one business differ", () => {
  const seen = new Set();
  for (const v of vouchers) {
    const url = new URL(purchaseUrl(v));
    assert.equal(url.origin + url.pathname, "https://wa.me/972524058883", v.id);
    const text = url.searchParams.get("text");
    assert.equal(text, purchaseMessage(v), v.id);
    for (const line of v.businessName.split("\n")) assert.ok(text.includes(line.trim()), v.id + " business");
    for (const line of v.offer.split("\n")) assert.ok(text.includes(line.trim()), v.id + " offer");
    assert.ok(text.includes(`מחיר לרכישה: ${new Intl.NumberFormat("he-IL").format(v.discountedPrice)} ₪`), v.id + " price");
    assert.ok(!seen.has(text), v.id + " has the same message as another offer");
    seen.add(text);
  }
  assert.notEqual(purchaseMessage(byId["v-016"]), purchaseMessage(byId["v-017"]));
  assert.ok(purchaseMessage(byId["v-024"]).includes("חבילת 3 מפגשים") && purchaseMessage(byId["v-024"]).includes("750 ₪"));
});

test("encoding: no emoji or broken character in any message, and every link decodes back to exactly its text", () => {
  for (const v of vouchers) {
    const text = purchaseMessage(v);
    assert.ok(text.startsWith("היי מור,\n"), v.id);
    // wa.me's redirect corrupts characters outside the Basic Multilingual Plane (emoji): none may be used
    assert.ok([...text].every((ch) => ch.codePointAt(0) <= 0xffff && ch !== "\ufffd"), v.id + " has an emoji or a broken character");
    const query = purchaseUrl(v).split("?text=")[1];
    assert.ok(/^[A-Za-z0-9%\-_.!~*'()]+$/.test(query), v.id + " is not fully percent-encoded");
    assert.ok(!/%F[0-4]%|%EF%BF%BD/.test(query), v.id + " contains 4-byte or replacement characters");
    assert.equal(decodeURIComponent(query), text, v.id);
  }
});

test("availability: sold out, available and unknown", () => {
  assert.deepEqual([isSoldOut({ available: 0 }), canBuy({ available: 0 })], [true, false]);
  assert.deepEqual([isSoldOut({ available: 2 }), canBuy({ available: 2 })], [false, true]);
  for (const bad of [{}, { available: -1 }, { available: 1.5 }, { available: "3" }, { available: null }]) {
    assert.deepEqual([availableCount(bad), isSoldOut(bad), canBuy(bad)], [null, false, false], JSON.stringify(bad));
  }
});

test("stock wording: many, exactly one, none, unknown", () => {
  assert.equal(stockLabel({ available: 2 }), "נותרו 2 שוברים");
  assert.equal(stockLabel({ available: 20 }), "נותרו 20 שוברים");
  assert.equal(stockLabel({ available: 1 }), "נותר שובר אחד");
  assert.equal(stockLabel({ available: 0 }), "המלאי אזל");
  assert.equal(stockLabel({}), null);
});

test("donation totals stay 29 businesses and 102 vouchers whatever is left or expired", () => {
  const soldEverything = vouchers.map((v) => ({ ...v, available: 0 }));
  const allExpired = vouchers.map((v) => ({ ...v, expirationDate: "2000-01-01" }));
  for (const list of [vouchers, soldEverything, allExpired]) {
    assert.deepEqual(calculateTotals(getDonatedVouchers(list)), { businesses: 29, vouchers: 102 });
  }
});

test("expired offers are still hidden from the cards", () => {
  assert.equal(getVisibleVouchers(vouchers.map((v) => ({ ...v, expirationDate: "2000-01-01" }))).length, 0);
  assert.equal(getVisibleVouchers(vouchers.map((v) => ({ ...v, expirationDate: "2999-01-01" }))).length, 31);
});

test("unpublished and demo records are not counted as donations", () => {
  const extra = [{ ...vouchers[0], id: "x-1", businessId: "x", published: false }, { ...vouchers[0], id: "x-2", businessId: "y", isDemo: true }];
  assert.deepEqual(calculateTotals(getDonatedVouchers([...vouchers, ...extra])), { businesses: 29, vouchers: 102 });
});

test("data: once the inventory is applied, every offer has a valid available count within the donated quantity", (t) => {
  if (!vouchers.some((v) => "available" in v)) return t.skip("inventory not applied yet");
  for (const v of vouchers) assert.ok(Number.isInteger(v.available) && v.available >= 0 && v.available <= v.quantity, v.id);
});
