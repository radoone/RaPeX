"""Discover candidate storefronts from a public Shopify directory."""
import concurrent.futures
import html
import json
import re
import subprocess

COUNTRIES = {"germany":"DE","france":"FR","netherlands":"NL","belgium":"BE","austria":"AT",
             "czechia":"CZ","poland":"PL","slovakia":"SK","spain":"ES","italy":"IT",
             "denmark":"DK","sweden":"SE","finland":"FI","portugal":"PT"}
ROW = re.compile(r"<tr>\s*<td>(.*?)</td>\s*<td>(.*?)</td>", re.S)
HOST = re.compile(r"^[a-z0-9-]+(?:\.[a-z0-9-]+)+$", re.I)
OTHERS = re.compile(r"food|drink|grocery|restaurant|supplement|beverage|smok|tobacco|vape|pharma", re.I)


def stores(entry):
    country, code = entry
    source = "https://storesbeat.com/shopify-stores/" + country
    result = subprocess.run(["/usr/bin/curl", "-fsS", "--max-time", "10", "--max-filesize", "500000", source],
                            capture_output=True, text=True, timeout=12, check=False)
    if result.returncode:
        return []
    shops = []
    for raw_domain, raw_category in ROW.findall(result.stdout):
        domain = html.unescape(re.sub(r"<[^>]*>", "", raw_domain)).lower().removeprefix("www.")
        category = html.unescape(re.sub(r"<[^>]*>", "", raw_category)).strip()
        if not HOST.fullmatch(domain) or domain.endswith((".myshopify.com", ".co.uk", ".uk", ".no", ".ch")) or OTHERS.search(category):
            continue
        shops.append({"name": domain, "home": "https://" + domain + "/", "country": code,
                      "category": category if category and category != "–" else "", "directory": source})
    return shops


with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
    groups = list(pool.map(stores, COUNTRIES.items()))
# Round-robin countries instead of exhausting a single country per pass.
shops = [group[i] for i in range(max(map(len, groups), default=0)) for group in groups if i < len(group)]
print(json.dumps(shops, ensure_ascii=False))
