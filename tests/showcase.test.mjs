// The permanent showcase: every offer stays visible, nothing is offered for sale, and the approved texts are exact.
// Run: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { getDonatedVouchers, getVisibleVouchers } from "../js/data.js";
import { calculateTotals } from "../js/stats.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const { vouchers } = JSON.parse(read("data/vouchers.json"));
const html = read("index.html");
const siteCode = ["index.html", ...["js", "css"].flatMap((dir) => readdirSync(new URL(`../${dir}`, import.meta.url)).map((name) => `${dir}/${name}`))];
// The text of every element with the given class, without tags.
const texts = (className) =>
  [...html.matchAll(new RegExp(`<p class="(?:[^"]* )?${className}(?: [^"]*)?">(.*?)</p>`, "g"))].map((m) => m[1].replace(/<[^>]+>/g, "").trim());

test("all 31 offers are visible", () => {
  assert.equal(vouchers.length, 31);
  assert.equal(getVisibleVouchers(vouchers).length, 31);
});

test("all 31 offers stay visible after their expiration dates", (t) => {
  assert.equal(getVisibleVouchers(vouchers.map((v) => ({ ...v, expirationDate: "2000-01-01" }))).length, 31);
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2040-01-01T12:00:00Z") });
  assert.ok(vouchers.every((v) => v.expirationDate < "2040-01-01"));
  assert.equal(getVisibleVouchers(vouchers).length, 31);
});

test("whatever is left, every offer is visible; unpublished records are not", () => {
  assert.equal(getVisibleVouchers(vouchers.map((v) => ({ ...v, available: 0 }))).length, 31);
  assert.equal(getVisibleVouchers([{ ...vouchers[0], published: false }]).length, 0);
});

test("donation totals stay 29 businesses and 102 vouchers, also when everything has expired", () => {
  for (const list of [vouchers, vouchers.map((v) => ({ ...v, available: 0, expirationDate: "2000-01-01" }))]) {
    assert.deepEqual(calculateTotals(getDonatedVouchers(list)), { businesses: 29, vouchers: 102 });
  }
});

test("unpublished and demo records are not counted as donations", () => {
  const extra = [{ ...vouchers[0], id: "x-1", businessId: "x", published: false }, { ...vouchers[0], id: "x-2", businessId: "y", isDemo: true }];
  assert.deepEqual(calculateTotals(getDonatedVouchers([...vouchers, ...extra])), { businesses: 29, vouchers: 102 });
});

test("the inventory is preserved in the data file", () => {
  for (const v of vouchers) assert.ok(Number.isInteger(v.available) && v.available >= 0 && v.available <= v.quantity, v.id);
});

test("no stock labels, purchase button or purchase contact anywhere in the site code", () => {
  const forbidden = ["מור פנפיל", "052-405-8883", "0524058883", "972524058883", "לרכישה בוואטסאפ", "לרכישת שוברים", "המלאי אזל", "נותרו", "נותר שובר", "כמות שוברים", "stockLabel", "voucher-card--sold-out"];
  for (const file of siteCode) {
    const content = read(file);
    for (const phrase of forbidden) assert.ok(!content.includes(phrase), `${file} still contains ${phrase}`);
  }
  for (const gone of ["js/purchase.js", "js/availability.js"]) assert.ok(!existsSync(new URL(`../${gone}`, import.meta.url)), gone);
  assert.ok(!/\bavailable\b/.test(["js/offer.js", "js/modal.js", "js/render.js", "js/main.js"].map(read).join()), "the page must not read the inventory");
});

test("header: the exact thank-you texts, with the title and the business acknowledgment unchanged", () => {
  assert.deepEqual(texts("site-intro"), ["תודה לכל מי שלקח חלק בעשיית הטוב! ❤️"]);
  assert.deepEqual(texts("site-intro-extra"), [
    "המכירה הסתיימה. תודה לכל העסקים שתרמו בנדיבות ולכל הרוכשים שבזכותם הצלחנו לגייס תרומה למטרה חשובה.",
    "כל השוברים, המוצרים והשירותים נתרמו באהבה גדולה על ידי העסקים המופיעים מטה",
  ]);
  assert.ok(html.includes('<span class="title-line">השוברים השווים</span> <span class="title-line">של דוכן המעשים הטובים</span>'));
  assert.ok(!html.includes("היריד הסתיים"));
});

test("closing banner: the exact text, each charity on its own line", () => {
  assert.deepEqual(texts("donation-banner__lead"), ["בזכותכם עושים טוב ❤️"]);
  assert.deepEqual(texts("donation-banner__note"), ["כל ההכנסות יועברו לשלוש העמותות שנבחרו על ידי רוכשי הדוכן ביריד:"]);
  assert.deepEqual(texts("donation-banner__charity"), [
    "שומר אחי - לחיילים עם פוסט טראומה",
    "להתחיל מחדש - מקלט שיקומי לבעלי חיים",
    "לא עומדות מנגד - לנפגעות מעגל הזנות",
  ]);
});

test("link preview: all descriptions say the sale has ended and invite no purchase", () => {
  const descriptions = [...html.matchAll(/<meta (?:name|property)="(?:og:|twitter:)?description" content="([^"]*)"/g)].map((m) => m[1]);
  assert.equal(descriptions.length, 3);
  for (const text of descriptions) {
    assert.ok(text.includes("המכירה הסתיימה"), text);
    for (const old of ["עדיין תוכלו", "שנותרו", "זמינים", "לרכישה", "לרכישת", "יריד"]) assert.ok(!text.includes(old), old);
  }
});
