import contextlib, io, json, os, sys, tempfile, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import update_inventory as inv

OFFERS = [
    {"id": "v-001", "businessId": "b-1", "businessName": "עסק א", "offer": "x", "voucherValue": 100, "discountedPrice": 50, "quantity": 3, "description": "a", "published": True, "isDemo": False},
    {"id": "v-002", "businessId": "b-2", "businessName": "עסק\nב", "offer": "y", "voucherValue": 80, "discountedPrice": 40, "quantity": 2, "description": "b", "published": True, "isDemo": False},
]
HEAD = "catalog_id,business_name,value_ils,price_ils,total_qty,remaining\n"
GOOD = HEAD + 'v-001,עסק א,100,50,3,1\nv-002,"עסק\nב",80,40,2,0\n'


def data_text():
    return json.dumps({"schemaVersion": 1, "vouchers": OFFERS}, ensure_ascii=False, indent=2).replace("\n", "\r\n") + "\r\n"


class UpdateInventoryTests(unittest.TestCase):
    def run_tool(self, csv_text, *extra, data=None):
        with tempfile.TemporaryDirectory() as d:
            dp, cp = os.path.join(d, "v.json"), os.path.join(d, "c.csv")
            for path, text in ((dp, data or data_text()), (cp, csv_text)):
                with open(path, "w", encoding="utf-8", newline="") as f:
                    f.write(text)
            out = io.TextIOWrapper(io.BytesIO(), encoding="utf-8")
            with contextlib.redirect_stdout(out):
                code = inv.main(["--catalog", cp, "--data", dp, *extra])
            out.seek(0)
            with open(dp, encoding="utf-8", newline="") as f:
                return code, out.read(), f.read()

    def test_writes_available_by_id_and_changes_nothing_else(self):
        code, out, after = self.run_tool(GOOD, "--write", "--expect-sold", "4", "--expect-amount", "180")
        self.assertEqual(code, 0, out)
        self.assertEqual([v["available"] for v in json.loads(after)["vouchers"]], [1, 0])
        self.assertEqual(after.replace('      "available": 1,\r\n', "").replace('      "available": 0,\r\n', ""), data_text())
        again = self.run_tool(GOOD, "--write", data=after)
        self.assertEqual(again[2], after, "running twice gives the same file")

    def test_rows_are_matched_by_id_not_by_order(self):
        swapped = HEAD + 'v-002,"עסק\nב",80,40,2,2\nv-001,עסק א,100,50,3,3\n'
        code, _, after = self.run_tool(swapped, "--write")
        self.assertEqual((code, [v["available"] for v in json.loads(after)["vouchers"]]), (0, [3, 2]))

    def test_without_write_nothing_changes(self):
        self.assertEqual(self.run_tool(GOOD)[2], data_text())

    def test_every_mismatch_stops_the_update(self):
        cases = {
            "missing offer": HEAD + "v-001,עסק א,100,50,3,1\n",
            "unknown offer": GOOD + "v-009,עסק ט,1,1,1,1\n",
            "duplicate": GOOD + "v-001,עסק א,100,50,3,1\n",
            "other total": GOOD.replace(",3,1", ",4,1"),
            "more left than total": GOOD.replace(",3,1", ",3,4"),
            "negative": GOOD.replace(",3,1", ",3,-1"),
            "fraction": GOOD.replace(",3,1", ",3,1.5"),
            "empty": GOOD.replace(",3,1", ",3,"),
            "other price": GOOD.replace("100,50", "100,55"),
            "other name": GOOD.replace("עסק א", "עסק ז"),
            "not the catalog": "a,b\n1,2\n",
        }
        for name, text in cases.items():
            with self.subTest(name):
                code, _, after = self.run_tool(text, "--write")
                self.assertEqual((code, after), (1, data_text()))

    def test_sales_report_totals_must_match(self):
        for extra in (("--expect-sold", "5"), ("--expect-amount", "181")):
            code, out, after = self.run_tool(GOOD, "--write", *extra)
            self.assertEqual((code, after), (1, data_text()), out)


if __name__ == "__main__":
    unittest.main()
