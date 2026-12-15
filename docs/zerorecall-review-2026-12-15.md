# ZeroRecall pred Shopify review • 15. 12. 2026

Cloud Run `zerorecall-offer-20261215` (100 %), Shopify `product-status-link-20261215`, Firebase `merchantcatalogaudittask-00031-qeh` a `sendfirstcatalogresult-00001-fon`.

## Kontrola na dev store

- [x] Čistá inštalácia cez Test app. Po udelení prístupu bez formulára a platby vidno priebeh. Po zatvorení karty sa kontrola dokončila.
- [x] Pred plánom overiť cez `node firebase/functions/scripts/verify-first-install.mjs rapex-99a2c zerorecall-install-qa.myshopify.com`. Jeden beh, 1/1 produktov, tri páry, 60 286 ms, bez nálezu, jedno doručenie. Opätovné otvorenie nevytvorilo ďalší beh. Tento malý katalóg bez fotky obchodníka nevypovedá o škálovaní.
- [x] V Gmaili overiť výsledok a návrat do správneho obchodu. Na dashboarde je dokončená kontrola a vysvetlenie výhod pred výberom plánu. Spätná väzba z nastavení prišla so správnym obchodom.
- [x] Na Beta 02 otvoriť produktovú akciu, spustiť kontrolu a opäť otvoriť uložený stav. Overiť prechod na A12/1534/12 a vysvetlenie bez obrazových dôkazov pri A12/1208/16.
- [ ] Pripnúť blok produktu a preveriť zmenený produkt aj v natívnom mobilnom Shopify Admin.
- [ ] Na izolovanom katalógu simulovať prerušenie poslednej strany. Očakávať nedokončený stav, žiadny čistý report, po obnove jeden výsledok.
- [ ] Overiť aktiváciu testovacieho plánu, návrat, potvrdenie oprávnenia, prvú deltu, nový nález s jedným e-mailom a odkazom na konkrétny prípad. Pri prázdnej delte očakávať ticho a aktivitu v prehľade.
- [ ] Zrušiť testovací plán, skontrolovať koniec oprávnenia a zastavenie platených kontrol. Skontrolovať aj cestu z verejného listingu po jeho sprístupnení.

## Navrhované meranie

Počítať unikátne obchody podľa týždňa prvej inštalácie. Vylúčiť dev, interné a verejné skeny. Sledovať podiel spustených a úspešných prvých behov do 24 h od inštalácie, p50/p95 času podľa veľkosti katalógu a konverziu do 7 dní od výsledku podľa nulového alebo nenulového počtu nálezov. Aktiváciu počítať až po potvrdení plánu u Shopify. D30 a D90 merať ako podiel stále aktívnych z aktivovaných obchodov s dostatočne dlhou históriou vrátane odinštalovaných v menovateli. Oddeliť skúšobné obdobia a evidovať zrušenie obnovy zvlášť.

Pri porovnaní 4 a 8 produktov na úlohu sledovať opakovania, čas, čítania a zápisy Firestore, zásahy cache, embeddingy, vstupné a výstupné tokeny a výpočtový čas na dokončený produkt. Porovnávať rovnaký mix fotografií a veľkostí. Cenu plánu aj úsporu považovať za hypotézy do získania dát.
