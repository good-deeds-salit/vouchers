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
