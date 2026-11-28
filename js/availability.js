// Availability after the fair. `available` is written by tools/update_inventory.py from a one-time export of the sales
// system; `quantity` stays the number of vouchers the business donated. An offer without a usable `available` value is
// treated as unknown: no stock label and no purchase button, so nothing is ever offered by mistake.
export function availableCount(voucher) {
  const n = voucher.available;
  return Number.isInteger(n) && n >= 0 ? n : null;
}

export function isSoldOut(voucher) {
  return availableCount(voucher) === 0;
}

export function canBuy(voucher) {
  return availableCount(voucher) > 0;
}

// The stock line shown on the card and in the details; null when the count is unknown.
export function stockLabel(voucher) {
  const n = availableCount(voucher);
  if (n === null) return null;
  if (n === 0) return "המלאי אזל";
  return n === 1 ? "נותר שובר אחד" : `נותרו ${n} שוברים`;
}
