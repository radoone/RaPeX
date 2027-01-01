"""Count public Shopify product records without initiating a safety scan."""
import concurrent.futures
import json
import re
import subprocess
import sys
import urllib.parse

from collect import fetch, public_url

PAGE_SIZE = 250
MAX_PAGES = 20


def count(lead):
    domain = lead["domain"]
    base = lead["activeEvidence"]["url"]
    root = urllib.parse.urlunsplit(("https", urllib.parse.urlsplit(base).netloc, "", "", ""))
    collection = root + "/collections/all"
    try:
        _, page = fetch(collection, domain)
        listed = page.get("listedCount")
    except (ValueError, KeyError):
        listed = None
    if isinstance(listed, int) and listed > 0:
        return {"domain": domain, "count": listed, "method": "listed", "url": collection}
    ids = set()
    for i in range(1, MAX_PAGES + 1):
        url = f"{root}/products.json?limit={PAGE_SIZE}&fields=id&page={i}"
        if not public_url(url, domain):
            break
        try:
            result = subprocess.run(
                ["/usr/bin/curl", "-sS", "--compressed", "--proto", "=https", "--max-time", "8",
                 "--max-filesize", "3000000", "--write-out", "\n%{http_code}", url],
                timeout=10, capture_output=True, check=False,
            )
            body, _, status = result.stdout.rpartition(b"\n")
            if result.returncode or status != b"200":
                break
            products = json.loads(body)["products"]
            page_ids = {row["id"] for row in products}
            if len(page_ids) != len(products) or ids.intersection(page_ids):
                break
            ids.update(page_ids)
            if len(products) < PAGE_SIZE:
                if ids:
                    return {"domain": domain, "count": len(ids), "method": "enumerated", "url": root + "/products.json"}
                break
        except (ValueError, KeyError, TypeError, OSError, subprocess.TimeoutExpired):
            break
    if ids:
        return {"domain": domain, "count": len(ids), "method": "lower-bound", "url": root + "/products.json"}
    lower = max((lead["activeEvidence"].get("productLinks") or 0), 0)
    return {"domain": domain, "count": lower or None, "method": "visible-product-links" if lower else "unavailable",
            "url": lead["activeEvidence"]["url"]}


with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    json.dump(list(pool.map(count, json.load(sys.stdin))), sys.stdout)
