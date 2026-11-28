"""One-time inventory update: writes each offer's `available` into data/vouchers.json from a download of the sales
system's Catalog tab (File -> Download -> CSV). Python standard library only; reads two local files, no network.

  python tools/update_inventory.py --catalog <downloaded.csv>                 # check and report only
  python tools/update_inventory.py --catalog <downloaded.csv> --write         # also update data/vouchers.json
  add  --expect-sold N --expect-amount A   to require the totals of the sales system's sales report

Only the columns catalog_id, business_name, value_ils, price_ils, total_qty and remaining are read. The CSV itself must
never be committed (this repository is public). `quantity` (vouchers donated) is never changed.
Nothing is written if any check fails.
"""
import argparse, csv, io, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data", "vouchers.json")
NEEDED = ["catalog_id", "business_name", "value_ils", "price_ils", "total_qty", "remaining"]


def whole(text):
    text = str(text).strip()
    if not re.fullmatch(r"\d+(\.0+)?", text):
        raise ValueError(text)
    return int(float(text))


def squash(text):
    return re.sub(r"\s+", " ", str(text)).strip()


def read_catalog(text):
    rows = list(csv.DictReader(io.StringIO(text.lstrip("﻿"), newline="")))
    if not rows:
        raise ValueError("the file has no rows")
    missing = [c for c in NEEDED if c not in rows[0]]
    if missing:
        raise ValueError("missing columns: " + ", ".join(missing) + " (is this the Catalog tab, downloaded as CSV?)")
    return [r for r in rows if any((v or "").strip() for v in r.values())]


def check(vouchers, rows):
    """Returns (available by offer id, errors, sold units, sold amount)."""
    errors, available, sold, amount, seen = [], {}, 0, 0.0, set()
    offers = {v["id"]: v for v in vouchers if v.get("published") is True and v.get("isDemo") is not True}
    for r in rows:
        oid = r["catalog_id"].strip()
        if oid in seen:
            errors.append(f"{oid}: appears twice in the sales Catalog")
            continue
        seen.add(oid)
        v = offers.get(oid)
        if v is None:
            errors.append(f"{oid}: in the sales Catalog but not a published offer on the website")
            continue
        try:
            total, left = whole(r["total_qty"]), whole(r["remaining"])
            value, price = float(r["value_ils"]), float(r["price_ils"])
        except ValueError as e:
            errors.append(f"{oid}: not a valid number: {e}")
            continue
        if squash(r["business_name"]) != squash(v["businessName"]):
            errors.append(f"{oid}: business name differs between the website and the sales Catalog")
        if total != v.get("quantity"):
            errors.append(f"{oid}: total in the sales system is {total}, vouchers donated on the website: {v.get('quantity')}")
        if value != v.get("voucherValue") or price != v.get("discountedPrice"):
            errors.append(f"{oid}: value or price differs ({value:g}/{price:g} vs {v.get('voucherValue')}/{v.get('discountedPrice')})")
        if left > total:
            errors.append(f"{oid}: remaining {left} is more than the total {total}")
            continue
        available[oid] = left
        sold += total - left
        amount += (total - left) * price
    errors += [f"{oid}: offer on the website is missing from the sales Catalog" for oid in offers if oid not in seen]
    return available, errors, sold, amount


def apply(text, available):
    """Inserts or replaces the `available` line directly after each offer's `quantity`, leaving every other byte as it was."""
    newline = "\r\n" if "\r\n" in text else "\n"
    lines = [l for l in text.split(newline) if not re.fullmatch(r'\s*"available": \d+,?', l)]
    out, current = [], None
    for line in lines:
        m = re.fullmatch(r'\s*"id": "([^"]+)",', line)
        if m:
            current = m.group(1)
        out.append(line)
        q = re.fullmatch(r'(\s*)"quantity": \d+(,?)', line)
        if q and current in available:
            if not q.group(2):
                out[-1] = line + ","
            out.append(f'{q.group(1)}"available": {available[current]}{q.group(2)}')
            current = None
    return newline.join(out)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--catalog", required=True)
    ap.add_argument("--data", default=DATA)
    ap.add_argument("--expect-sold", type=int)
    ap.add_argument("--expect-amount", type=float)
    ap.add_argument("--write", action="store_true")
    a = ap.parse_args(argv)
    sys.stdout.reconfigure(encoding="utf-8")
    with open(a.data, encoding="utf-8", newline="") as f:
        original = f.read()
    vouchers = json.loads(original)["vouchers"]
    try:
        with open(a.catalog, encoding="utf-8-sig", newline="") as f:
            rows = read_catalog(f.read())
    except ValueError as e:
        print("ERROR:", e)
        return 1
    available, errors, sold, amount = check(vouchers, rows)
    if a.expect_sold is not None and a.expect_sold != sold:
        errors.append(f"sold vouchers: the Catalog gives {sold}, the sales report says {a.expect_sold}")
    if a.expect_amount is not None and abs(a.expect_amount - amount) > 0.005:
        errors.append(f"sold amount: the Catalog gives {amount:g} ILS, the sales report says {a.expect_amount:g}")
    for v in vouchers:
        if v["id"] in available:
            left = available[v["id"]]
            print("%-6s %3d of %3d left %s %s" % (v["id"], left, v["quantity"], "SOLD OUT" if left == 0 else "        ", squash(v["businessName"])))
    donated = sum(v["quantity"] for v in vouchers if v["id"] in available)
    left_total = sum(available.values())
    print(f"\noffers: {len(available)} | donated: {donated} | available: {left_total} | sold: {sold} | sold amount: {amount:g} ILS | sold-out offers: {sum(1 for x in available.values() if x == 0)}")
    if errors:
        print("\nCHECK FAILED, nothing written:")
        for e in errors:
            print("  " + e)
        return 1
    print("CHECK PASSED")
    if a.write:
        updated = apply(original, available)
        parsed = json.loads(updated)["vouchers"]
        strip = lambda vs: [{k: x for k, x in v.items() if k != "available"} for v in vs]
        if strip(parsed) != strip(vouchers) or {v["id"]: v["available"] for v in parsed if "available" in v} != available:
            print("ERROR: the rewritten file does not match; nothing written")
            return 1
        with open(a.data, "w", encoding="utf-8", newline="") as f:
            f.write(updated)
        print("data/vouchers.json updated")
    return 0


if __name__ == "__main__":
    sys.exit(main())
