"""Read-only public evidence collector for the local lead workflow."""
import concurrent.futures
import json
import re
import socket
import ipaddress
import sys
import subprocess
import threading
import time
import urllib.parse
import unicodedata
from html.parser import HTMLParser

MAX_PAGE = 3_000_000
TIMEOUT = 6
REQUEST_INTERVAL = 0.24
REQUEST_LOCK = threading.Lock()
last_request = 0.0
FALLBACKS = ("/pages/contact", "/pages/kontakt", "/policies/contact-information",
             "/pages/contact-us", "/pages/contactez-nous", "/policies/legal-notice",
             "/pages/impressum", "/pages/support", "/policies/privacy-policy", "/pages/kontakt-oss")
CONTACT = re.compile(r"contact|kontakt|impressum|legal.notice|nous.contacter|regulamin|support|kundendienst|customer.service|service-client", re.I)
SHOPIFY = re.compile(r"(?:Shopify\.shop\s*=|/cdn/shop/|cdn\.shopify\.com|powered by shopify|myshopify\.com|we use the shop system[^.]{0,100}shopify)", re.I)
EMAIL = re.compile(r"\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b")
COUNTS = re.compile(r"(?<![\d.])([1-9][0-9 .,'’]{0,7})\s+(?:producten|produkte|products|produits|produktów|produktov|produktů|productos|prodotti|produkter|produse)\b", re.I)
CANONICAL = re.compile(r'Shopify\.shop\s*=\s*["\x27]([a-z0-9-]+\.myshopify\.com)["\x27]', re.I)
BLOCKED = re.compile(r"just a moment|verifying your connection|store unavailable|access denied|attention required|coming soon", re.I)


def public_url(url, domain):
    parsed = urllib.parse.urlsplit(url)
    return (parsed.scheme == "https" and parsed.hostname in (domain, "www." + domain)
            and parsed.port in (None, 443) and not parsed.username and not parsed.password)


class Page(HTMLParser):
    def __init__(self, html, url):
        super().__init__(convert_charrefs=True)
        self.url = url
        self.hidden = 0
        self.anchors = []
        self.canonical_domain = None
        self.description = ""
        self.title = ""
        self.in_title = False
        self.text = []
        self.contact_form = False
        self.form = None
        self.products = set()
        self.feed(html)

    def handle_starttag(self, tag, attributes):
        a = dict(attributes)
        if tag in ("script", "style", "svg", "template"):
            self.hidden += 1
        if tag == "title":
            self.in_title = True
        if tag == "meta" and (a.get("name") == "description" or a.get("property") == "og:description"):
            self.description = self.description or (a.get("content") or "")
        if tag == "form":
            action = a.get("action") or ""
            self.form = {"action": action, "id": a.get("id") or "", "message": False, "email": False}
        if self.form is not None and tag in ("input", "textarea"):
            field = (a.get("name") or "").lower()
            self.form["message"] |= tag == "textarea" and bool(re.search(r"body|message|comment|question", field))
            self.form["email"] |= a.get("type") == "email" or "email" in field
        if tag == "a" and a.get("href"):
            self.anchors.append(a["href"])
            path = urllib.parse.urlsplit(urllib.parse.urljoin(self.url, a["href"])).path
            if "/products/" in path:
                self.products.add(path.rstrip("/").rsplit("/", 1)[-1])

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False
        if tag == "form" and self.form is not None:
            action = self.form["action"].split("#")[0].rstrip("/")
            self.contact_form |= (action.endswith("/contact") and self.form["message"] and self.form["email"]
                                  and "newsletter" not in self.form["id"].lower())
            self.form = None
        if tag in ("script", "style", "svg", "template") and self.hidden:
            self.hidden -= 1

    def handle_data(self, data):
        if self.in_title:
            self.title += data
        if not self.hidden and len(self.text) < 7500 and data.strip():
            self.text.append(data.strip())

    def signals(self, html, domain):
        text = " ".join(self.text)
        emails = set()
        for value in self.anchors + [text]:
            for address in EMAIL.findall(value):
                name, host = address.lower().rsplit("@", 1)
                if host.removeprefix("www.") == domain and name not in ("example", "noreply", "no-reply", "privacy", "datenschutz", "dpo"):
                    emails.add(address.lower())
        phones = {link[4:] for link in self.anchors if link.lower().startswith("tel:")
                  and sum(c.isdigit() for c in link) >= 7}
        contact = {"emails": sorted(emails)[:4], "phoneLinks": sorted(phones)[:3],
                   "contactForm": self.contact_form}
        shopify = SHOPIFY.search(html)
        product_count = COUNTS.search(text)
        total = int(re.sub(r"\D", "", product_count[1])) if product_count else None
        canonical = CANONICAL.search(html)
        return {"title": self.title.strip()[:160], "description": self.description[:450],
                "shopifyDomain": canonical[1].lower() if canonical else None,
                "productLinks": len(self.products), "listedCount": total,
                "shopifySignal": shopify[0] if shopify else None, "contact": contact}


def pace():
    global last_request
    with REQUEST_LOCK:
        elapsed = time.monotonic() - last_request
        if elapsed < REQUEST_INTERVAL:
            time.sleep(REQUEST_INTERVAL-elapsed)
        last_request = time.monotonic()


def fetch(url, domain):
    for _ in range(4):
        if not public_url(url, domain):
            return None, {"url": url, "status": "outside-shop"}
        try:
            pace()
            result = subprocess.run(
                ["/usr/bin/curl", "--silent", "--show-error", "--compressed", "--proto", "=https",
                 "--max-time", str(TIMEOUT), "--max-filesize", str(MAX_PAGE),
                 "--write-out", "\n%{json}", url],
                capture_output=True, timeout=TIMEOUT + 2, check=False,
            )
            html, _, metadata = result.stdout.rpartition(b"\n")
            info = json.loads(metadata)
            status = info["http_code"]
            if result.returncode:
                return None, {"url": url, "status": status or "transport-error"}
            redirect = info.get("redirect_url")
            if status in (301, 302, 303, 307, 308) and redirect:
                url = redirect
                continue
            if status != 200:
                return None, {"url": url, "status": status}
            decoded = html.decode("utf-8", "replace")
            parsed = Page(decoded, url)
            if BLOCKED.search(parsed.title):
                return None, {"url": url, "status": "blocked-page"}
            return parsed, {"url": url, "status": status, **parsed.signals(decoded, domain)}
        except (OSError, ValueError, UnicodeError, subprocess.TimeoutExpired) as error:
            return None, {"url": url, "status": type(error).__name__}
    return None, {"url": url, "status": "redirect-limit"}


REGISTRATION = {
    "DE": r"Amtsgericht.{0,65}(?:HR[AB]|Handelsregister)|\bHRB\s*\d{3,}",
    "FR": r"\bSIRE[NT]\b[\s:–-]*[\d .]{8,}|\bRCS\b.{0,25}\d{3}",
    "NL": r"\b(?:KvK|Kamer van Koophandel)\b[\w\s.:–-]{0,26}\d{8}",
    "BE": r"\b(?:KBO|BCE|ondernemingsnummer)\b[\s.:–-]*[\d .]{9,}",
    "AT": r"\bFirmenbuchnummer[\s.:–-]*(?:FN\s*)?\d{3,}",
    "CZ": r"\bIČO[\s.:–-]*\d{8}",
    "SK": r"\bIČO[\s.:–-]*\d{8}",
    "PL": r"\b(?:KRS|NIP)\b[\s.:–-]*[\d -]{9,}",
    "IT": r"\b(?:partita iva|p[.]?iva)[\s.:–-]*\d{11}",
    "DK": r"\bCVR(?:[ -]?nr)?[\s.:–-]*\d{8}",
    "SE": r"\borg(?:anisationsnummer|[.]?nr)[\s.:–-]*\d{6}[- ]?\d{4}",
    "FI": r"\bY-tunnus[\s.:–-]*\d{7}-\d",
}
COUNTRY_NAMES = {
    "DE": "Deutschland|Germany", "FR": "France", "NL": "Nederland|Netherlands", "BE": "België|Belgique|Belgium",
    "AT": "Österreich|Austria", "CZ": "Česká republika|Czechia|Czech Republic", "SK": "Slovensko|Slovakia",
    "PL": "Polska|Poland", "ES": "España|Spain", "IT": "Italia|Italy", "DK": "Danmark|Denmark",
    "SE": "Sverige|Sweden", "FI": "Suomi|Finland", "PT": "Portugal",
}
LEGAL = re.compile(r"impress|legal|mentions|voorwaarden|conditions|regulamin|kontakt|contact|company|om-os|agb|terms|privacy|policies", re.I)


def matching_country_proof(page, cue, country, official_legal):
    text = " ".join(page.text)
    def normalize(value):
        decomposed = unicodedata.normalize("NFKD", value).casefold()
        plain = "".join(char for char in decomposed if not unicodedata.combining(char))
        return " ".join(re.findall(r"[^\W_]+", plain))
    normalized_cue = normalize(cue or "")
    if len(normalized_cue.split()) >= 2 and normalized_cue in normalize(text):
        return cue
    if not official_legal:
        return None
    code = "EL" if country == "GR" else country
    vat = re.search(r"\b(?:VAT|BTW|TVA|IVA|USt[\W_]*Id(?:Nr)?|ustidnr|MwSt|NIP|DIČ)\b.{0,55}?\b"
                    + re.escape(code) + r"[ .-]*[A-Z0-9][0-9 .-]{6,}", text, flags=re.I)
    registration = re.search(REGISTRATION[country], text, flags=re.I) if country in REGISTRATION else None
    local_match = page.url.split("/")[2].lower().endswith("."+country.lower())
    if vat or (registration and (country not in ("CZ","SK") or local_match)):
        return (vat or registration)[0].strip()[:100]
    if country in COUNTRY_NAMES:
        address = re.search(r"(?:\b\d{4,5}\s+[\w .’'-]{2,43}[, ]+|\b[A-Z]\d{2}\s+\w+)\s*(?:"
                            + COUNTRY_NAMES[country] + r")\b",text,flags=re.I)
        if address:
            return address[0].strip()[:100]
    return None


def has_contact(result):
    c = result.get("contact") or {}
    return bool(c.get("emails") or c.get("phoneLinks") or c.get("contactForm"))


def fetch_shop(shop):
    home = shop["home"]
    domain = urllib.parse.urlsplit(home).hostname.removeprefix("www.")
    if not re.fullmatch(r"[a-z0-9-]+(?:\.[a-z0-9-]+)+", domain):
        raise ValueError(f"Invalid domain: {domain}")
    try:
        addresses=socket.getaddrinfo(urllib.parse.urlsplit(home).hostname, 443, type=socket.SOCK_STREAM)
    except socket.gaierror:
        return {**shop, "pages": [{"url": home, "status": "dns-unavailable"}]}
    if not addresses or not all(ipaddress.ip_address(row[4][0]).is_global for row in addresses):
        return {**shop, "pages": [{"url": home, "status": "nonpublic-dns"}]}
    parsed, main = fetch(home, domain)
    pages = [main]
    country_url = shop.get("countryUrl")
    cue = shop.get("countryCue")
    if country_url and public_url(country_url, domain):
        country_page, country_details = fetch(country_url, domain) if country_url != home else (parsed, main)
        proof = matching_country_proof(country_page, cue, shop["country"], True) if country_page else None
        if proof:
            country_details["countryProof"] = proof
        if country_details["status"] == 200 and country_details not in pages:
            pages.append(country_details)
    if main["status"] in (403, 429, "blocked-page"):
        return {**shop, "pages": pages}
    base = main["url"]
    candidates = []
    if shop.get("countryUrl"):
        candidates.append(shop["countryUrl"])
    if parsed:
        candidates.extend(urllib.parse.urljoin(base, link) for link in parsed.anchors
                          if re.search(r"impress|mentions-legales|legal.notice|regulamin|agb|algemene-voorwaarden",urllib.parse.urlsplit(link).path,re.I))
    if shop.get("priorContact"):
        candidates.append(shop["priorContact"])
    if parsed:
        candidates.extend(urllib.parse.urljoin(base, link) for link in parsed.anchors
                          if CONTACT.search(urllib.parse.urlsplit(link).path)
                          and not any(part in link for part in ("/cdn/", "assets/", "/products/")))
    candidates.extend(urllib.parse.urljoin(base, path) for path in ("/policies/legal-notice","/pages/impressum", "/pages/mentions-legales", "/policies/terms-of-service", *FALLBACKS))
    if not main.get("productLinks"):
        _, catalog = fetch(urllib.parse.urljoin(base, "/collections/all"), domain)
        pages.append(catalog)
    urls = list(dict.fromkeys(url.split("?")[0].split("#")[0] for url in candidates if public_url(url, domain)))[:8]
    for url in urls:
        if any(page["url"] == url for page in pages):
            continue
        parsed_contact, contact = fetch(url, domain)
        if parsed_contact:
            proof = matching_country_proof(parsed_contact, cue, shop["country"], bool(LEGAL.search(url)))
            if proof:
                contact["countryProof"] = proof
        if contact["status"] == 200:
            pages.append(contact)
        if any(has_contact(page) for page in pages) and (not shop.get("countryUrl") or any(page.get("countryProof") for page in pages)):
            break
    return {**shop, "pages": pages}


if __name__ == "__main__":
    entries = json.load(sys.stdin)
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        json.dump(list(pool.map(fetch_shop, entries)), sys.stdout, ensure_ascii=False)
