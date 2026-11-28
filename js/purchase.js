// Post-fair purchases go through Mor on WhatsApp. This file holds Mor's contact details and the prefilled message.
import { formatShekel } from "./format.js";

export const SELLER = {
  name: "מור פנפיל",
  phoneDisplay: "052-405-8883",
  whatsapp: "972524058883",
};

export function contactUrl() {
  return `https://wa.me/${SELLER.whatsapp}`;
}

// A value written on several lines (a business name or an offer) as one line.
function oneLine(text, separator) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .join(separator);
}

const isAmount = (value) => typeof value === "number" && Number.isFinite(value) && value > 0;

// The message uses the selected offer's own data. A line whose information is missing is left out.
export function purchaseMessage(voucher) {
  const business = oneLine(voucher.businessName, " – ");
  const offer = oneLine(voucher.offer, " ");
  return [
    "היי מור,", // no emoji: WhatsApp's wa.me redirect turns emoji into a broken character (U+FFFD)
    "אשמח לרכוש שובר מדוכן המעשים הטובים.",
    business && `בית העסק: ${business}`,
    offer,
    isAmount(voucher.voucherValue) && `שווי השובר: ${formatShekel(voucher.voucherValue)}`,
    isAmount(voucher.discountedPrice) && `מחיר לרכישה: ${formatShekel(voucher.discountedPrice)}`,
    "האם השובר עדיין זמין?",
  ]
    .filter(Boolean)
    .join("\n");
}

export function purchaseUrl(voucher) {
  return `${contactUrl()}?text=${encodeURIComponent(purchaseMessage(voucher))}`;
}
