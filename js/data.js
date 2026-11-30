// Loading, validating and filtering voucher data. All data comes from data/vouchers.json.
const DATA_URL = "data/vouchers.json";
const REQUIRED_FIELDS = [
  "id",
  "businessId",
  "businessName",
  "offer",
  "voucherValue",
  "discountedPrice",
  "description",
  "category",
  "expirationDate",
];
const WHATSAPP_URL = /^https:\/\/(chat\.whatsapp\.com\/[A-Za-z0-9]+|wa\.me\/\S+)$/;

export async function loadVouchers() {
  const response = await fetch(DATA_URL);
  if (!response.ok) throw new Error(`Failed to load ${DATA_URL}: ${response.status}`);
  const data = await response.json();
  return Array.isArray(data.vouchers) ? data.vouchers : [];
}

function isValid(voucher) {
  const missing = REQUIRED_FIELDS.filter((field) => voucher[field] === undefined || voucher[field] === "");
  if (missing.length > 0) {
    console.warn(`Skipping voucher ${voucher.id ?? "(no id)"}: missing ${missing.join(", ")}`);
    return false;
  }
  return true;
}

// The site is a permanent showcase: every published, valid voucher is shown, also after its expiration date.
export function getVisibleVouchers(vouchers) {
  return vouchers.filter((voucher) => voucher.published === true && isValid(voucher));
}

// Every voucher that was donated and published, expired or not and whatever is left: the basis of the donation totals,
// which stay as they were at the fair.
export function getDonatedVouchers(vouchers) {
  return vouchers.filter((voucher) => voucher.published === true && voucher.isDemo !== true);
}

export function isValidWhatsAppUrl(url) {
  return typeof url === "string" && WHATSAPP_URL.test(url);
}

export function isValidWebsiteUrl(url) {
  return typeof url === "string" && url.startsWith("https://");
}
