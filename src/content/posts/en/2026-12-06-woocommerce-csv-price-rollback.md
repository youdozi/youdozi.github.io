---
{
  "title": "How to bulk update and roll back WooCommerce prices with CSV",
  "description": "Use the WooCommerce product importer to change regular prices on a test store, restore them from a rollback CSV, and compare the exports.",
  "language": "en",
  "translationKey": "2026-12-06-woocommerce-csv-price-rollback",
  "routeSlug": "2026-12-06-woocommerce-csv-price-rollback",
  "kind": "post",
  "publishedAt": "2026-12-06T23:25:00+09:00",
  "categories": ["tips"],
  "tags": ["woocommerce", "csv", "ecommerce"],
  "reviewedAt": "2026-12-06",
  "reviewStatus": "source-audited",
  "reviewScope": "Checked the import steps against WooCommerce's documentation and ran the comparison script on local CSV fixtures.",
  "reviewSources": ["https://woocommerce.com/document/product-csv-importer-exporter/"]
}
---

Before changing prices in bulk, export the original prices and use them to make a rollback CSV. Rehearse both imports in a test store. A test with 10 synthetic products changed and restored prices for 7 of them, and the exported non-price fields matched throughout. The test used only synthetic data.

![Export the original product data, prepare both CSVs, import the changes and compare a fresh export, then import the rollback and compare again.](/assets/img/architecture/woocommerce-csv-price-rollback-en.svg)

Run both imports in the same test store so each CSV targets the same products as the original export.

## Prepare the two CSVs

In **Products → All Products → Export**, export all columns and save the CSV as `before.csv`. For this example, use two existing simple products with unique SKUs and no sale prices. Suppose their original regular prices are `12.00` and `18.50`. Save the new prices in `change.csv` and copy the original prices from `before.csv` into `rollback.csv`. Use UTF-8 for both files. [WooCommerce Product CSV Importer and Exporter](https://woocommerce.com/document/product-csv-importer-exporter/)

`change.csv`

```csv
SKU,Regular price
demo-mug,14.00
demo-mat,20.00
```

`rollback.csv`

```csv
SKU,Regular price
demo-mug,12.00
demo-mat,18.50
```

## Apply, compare, and restore

1. Go to **Products → All Products → Import**, upload `change.csv`, and select **Update existing products**. WooCommerce can match existing products by `ID` or `SKU`. This example uses `SKU`. On **Column mapping**, confirm that `SKU` and `Regular price` map to their corresponding fields, then select **Run the importer**. [WooCommerce Product CSV Importer and Exporter](https://woocommerce.com/document/product-csv-importer-exporter/)
2. Check the import report for failed or skipped rows. Export again with the same options and save the result as `after-change.csv`. Compare it with `before.csv` by SKU. Only the expected regular prices should differ.
3. Repeat the same import steps with `rollback.csv`. Re-export to `after-rollback.csv` and check that the original prices and other exported fields match `before.csv`.

Save this comparison as `compare.py` and run it with Python 3 on the full exports. It compares exported field values and ignores the order of product rows.

```python
import csv
import sys


def read_export(filename):
    with open(filename, encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file)
        rows = {}
        for row in reader:
            sku = row["SKU"]
            if not sku or sku in rows:
                raise SystemExit(f"{filename}: each SKU must be present and unique")
            rows[sku] = row
        return set(reader.fieldnames or []), rows


columns, before = read_export(sys.argv[1])
after_columns, after = read_export(sys.argv[2])
if columns != after_columns or before.keys() != after.keys():
    raise SystemExit("The exports have different columns or SKUs")

differences = 0
for sku, fields in before.items():
    for field, original in fields.items():
        current = after[sku][field]
        if original != current:
            print(f"{sku} | {field} | {original} -> {current}")
            differences += 1

print(f"{differences} field differences")
```

For this two-product example, `python3 compare.py before.csv after-change.csv` should show two `Regular price` differences. `python3 compare.py before.csv after-rollback.csv` should report `0 field differences`. The comparison script produced those results on local CSV fixtures.

[Get the free WooCommerce price CSV rollback sample](https://woocommerce-price-csv-intent.sunnycue-youdozi.workers.dev/)
