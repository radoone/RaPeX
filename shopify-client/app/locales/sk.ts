import { workspaceCopy } from "./workspace";
const sk = {
    translation: {
      loadingOverview: "Načítava sa prehľad…",
      loadingPage: "Načítava sa stránka…",
      confirmMatch: "Potvrdzujem, že ide o ten istý produkt",
      matchConfirmed: "Zhoda produktu potvrdená",
      confirmationHelp: "Uveďte model, čiarový kód, šaržu alebo iný podklad, podľa ktorého ste potvrdili zhodu.",
      confirmationNote: "Podklad na potvrdenie zhody",
      afterConfirmation: "Nález zostáva otvorený, kým nezaznamenáte opatrenie.",
      decisionDestination: "Nález je v zozname {{status}}.",
      viewDecisionDestination: "Otvoriť zoznam {{status}}",
      manualMonitoring: "Ručný monitoring",
      scheduledMonitoring: "Automatický monitoring",
      monitoringScope: "Nové alebo zmenené hlásenia Safety Gate",
      historicalMonitoringScope: "Historické hlásenia Safety Gate",
      scanScope: "Rozsah",
      fullCatalogScope: "Aktuálny katalóg",
      viewExternalSource: "Otvoriť Safety Gate v novej karte",
      copyCaseNumber: "Kopírovať číslo hlásenia",
      caseNumberCopied: "Číslo hlásenia skopírované",
      copyCaseNumberFailed: "Číslo hlásenia sa nepodarilo skopírovať.",

      redesign: {
        overview: "Prehľad",
        potentialMatches: "Potenciálne zhody",
        productsScanned: "Skontrolované produkty",
        lastScan: "Posledná kontrola",
        scanHistory: "História kontrol",
        aiSimilarity: "Podobnosť podľa AI",
        review: "Skontrolovať",
        viewAllMatches: "Zobraziť všetky zhody",
        matchReview: "Kontrola zhody",
        safetyGateReference: "Referencia Safety Gate",
        officialMeasures: "Oficiálne opatrenia",
        scans: "Kontroly",
        scanDate: "Dátum a čas",
        scanType: "Typ kontroly",
        initialScan: "Prvá kontrola katalógu",
        noScans: "Zatiaľ nie sú zaznamenané žiadne kontroly.",
        notifications: "E-mailové upozornenia",
        matching: "Zhody a výnimky",
        recentScans: "Nedávne kontroly",
        runDelta: "Skontrolovať nové hlásenia Safety Gate",
        percent: "{{value}}%",
      },
      workspace: workspaceCopy.sk,
      settingsOverview: {
        stopRenewal: "Vypnúť automatické obnovenie",
        stopRenewalHelp: "Obnovenie môže vypnúť vlastník obchodu. Monitoring bude pokračovať do {{date}}. Uložené výsledky zostanú dostupné.",
        endsOn: "Obnovenie je vypnuté. Monitoring sa skončí {{date}}.",
        cancellationPending: "Shopify prijal vašu požiadavku. Obnovte stránku a skontrolujte stav plánu.",
        cancelError: {
          ownerRequired: "Požiadajte vlastníka obchodu, aby vypol obnovenie.",
          failed: "Zmenu sa nepodarilo potvrdiť v Shopify. Obnovte stránku a skontrolujte stav plánu.",
        },
        "testAccess": "Testovací prístup vlastníka",
        "planUnverified": "Plán neoverený",
        "activePlan": "Aktívny plán Shopify",
        "noActivePlan": "Bez aktívneho plánu",
        "active": "Aktívny",
        "previousPlan": "Naposledy overený plán: {{plan}}",
        "mondayEmail": "Pondelkový súhrn",
        "on": "Zapnuté",
        "off": "Vypnuté",
        "recipient": "Príjemca: {{email}}",
        "editEmail": "Upraviť nastavenia e-mailov",
        "weeklyHelp": "Každý pondelok dostanete stav monitoringu a prehľad otvorených nálezov.",
        "delivery": {
          "paused": "Odosielanie je pozastavené, kým nebude aktívny prístup k monitoringu.",
          "unconfirmed": "Stav odosielania e-mailov sa nepodarilo overiť."
        }
      },
      reviewOverview: {
        filters: "Filtre",
        current: "Aktuálne nálezy",
        closed: "Uzavreté (vyriešené alebo zamietnuté)",
        open: "Otvorené nálezy",
        decisions: "Zaznamenané rozhodnutia",
        emptyDecisions: "Zatiaľ chýbajú zaznamenané rozhodnutia.",
        report: "Nálezy v tomto reporte",
      },
      pendingCoverage: {
        title_one: "{{count}} produkt čaká na kontrolu",
        title_few: "{{count}} produkty čakajú na kontrolu",
        title_plural: "{{count}} produktov čaká na kontrolu",
        emptyTitle: "Zatiaľ žiadne produkty na kontrolu",
        current: "Aktuálny výsledok má {{checked}} z {{total}} produktov.",
        empty: "Produkty sa tu zobrazia po pridaní v Shopify.",
        complete: "Každá aktuálna verzia produktu v Shopify má uložený výsledok.",
        automaticOnly: "ZeroRecall tieto produkty skontroluje automaticky. Nemusíte nič robiť.",
        automaticCount_one: "{{count}} produkt má naplánovanú automatickú kontrolu.",
        automaticCount_few: "{{count}} produkty majú naplánovanú automatickú kontrolu.",
        automaticCount_plural: "{{count}} produktov má naplánovanú automatickú kontrolu.",
        manualHelp: "Produkty bez potvrdenej automatickej kontroly môžete skontrolovať teraz.",
        planRequired: "Kontrola zostávajúcich produktov vyžaduje aktívny plán Shopify.",
        planUnconfirmed: "Automatická kontrola zostávajúcich produktov nie je potvrdená. Stav plánu nájdete v nastaveniach monitoringu.",
        checkBatch_one: "Skontrolovať {{count}} produkt",
        checkBatch_few: "Skontrolovať {{count}} produkty",
        checkBatch_plural: "Skontrolovať {{count}} produktov",
        batchResult: "Dokončené kontroly: {{checked}}. Neúspešné kontroly: {{failed}}.",
        filters: "Vyhľadávanie a filtre",
        pendingTab: "Čakajú na kontrolu",
        viewAll: "Zobraziť všetky produkty",
        row: {
          automatic: "Automatická kontrola je v rade alebo prebieha",
          unconfirmed: "Automatická kontrola nie je potvrdená",
          planRequired: "Vyžaduje aktívny plán Shopify",
          planUnconfirmed: "Automatická kontrola ani stav plánu nie sú potvrdené",
        },
      },
      findingOverview: {
        matchBasis: "Dôvod zhody",
        matches: "Čo sa zhoduje",
        noConfirmedIdentifiers: "Zhodné identifikátory sa nepotvrdili.",
        verify: "Čo treba overiť",
        missing: "Chýbajúce údaje: {{fields}}.",
        verifyApplicability: "Overte, či sa oficiálne upozornenie vzťahuje na váš produkt.",
        officialRisk: "Riziko podľa Safety Gate",
        riskUnavailable: "V tomto uloženom upozornení nie sú dostupné podrobnosti o riziku.",
        saveFailed: "Rozhodnutie sa nepodarilo uložiť. Skúste to znova.",
      },
      catalogOverview: {
        currentVersionsChecked: "Skontrolované aktuálne verzie",
        firstResultTitle: "Úvodná kontrola dokončená",
        firstResultCount: "Počet produktov skontrolovaných v databáze EÚ Safety Gate: {{checked}}.",
        firstResultNoMatches: "Pri tejto kontrole sa nenašli nové možné zhody.",
        activityTitle: "Monitoring za posledných 30 dní",
        activityRuns: "Dokončené kontroly",
        activityRecords: "Spracované záznamy Safety Gate",
        recordsSinceCheck: "Nové záznamy Safety Gate od poslednej kontroly",
        activityQuiet: "Pri týchto kontrolách neboli na porovnanie žiadne nové ani aktualizované záznamy Safety Gate.",
        emailEnabled: "E-maily o nových možných zhodách sú zapnuté. Kontroly pokračujú aj počas vašej neprítomnosti.",
        emailDisabled: "E-maily o nových možných zhodách sú vypnuté alebo nemajú príjemcu. Zmeniť to môžete v nastaveniach.",
        auditTitle: "Prebieha úvodná kontrola katalógu",
        auditBackground: "Túto stránku môžete zatvoriť. Kontrola pokračuje na pozadí. Výsledky si po dokončení pozriete v ZeroRecall.",
        resultBoundary: "Kontrola v Safety Gate nepotvrdzuje bezpečnosť produktu.",
        purpose: "ZeroRecall porovnáva váš katalóg v Shopify s upozorneniami <portalLink>EÚ Safety Gate</portalLink> a ukáže vám možné zhody na preverenie.",
        lastCheck: "Posledná úspešná kontrola katalógu",
        noCompletedCheck: "Zatiaľ bez záznamu o dokončenej kontrole katalógu",
        initialAudit: "Úvodná kontrola katalógu",
        monitoringRun: "Monitoring Safety Gate",
        currentProducts: "Skontrolované produkty",
        coverage: "{{checked}} z {{total}}",
        reviewNext: "Preveriť ďalšiu zhodu",
        reviewHelp: "Porovnajte svoj produkt s oficiálnym upozornením a zaznamenajte rozhodnutie.",
        coverageHelp: "Niektoré produkty sú nové alebo sa od poslednej kontroly zmenili. V zozname uvidíte, ktoré ešte treba skontrolovať.",
        noActionHelp: "Aktuálne verzie produktov sú skontrolované a žiadna možná zhoda nečaká na preverenie.",
        refreshStatus: "Obnoviť stav monitoringu",
        monitoring: {
          starting: "Čaká sa na prvú automatickú kontrolu",
          enabled: "Zapnuté · čaká na ďalšiu kontrolu",
          processing: "Kontrola prebieha",
          unknown: "Činnosť nepotvrdená",
          preview: "Vývojový náhľad",
          paused: "Pozastavený",
          unverified: "Plán sa nepodarilo overiť",
          failed: "Posledná kontrola zlyhala",
          delayed: "Kontrola mešká",
        },
        monitoringHelp: {
          processing: "Kontrola čaká v rade alebo prebieha. Výsledky sa zobrazia po dokončení.",
          unknown: "Zatiaľ nemáme záznam o dokončenej automatickej kontrole. Ak sa stav po obnovení nezmení, kontaktujte podporu.",
          preview: "Plánované kontroly vyžadujú overený plán Shopify.",
          paused: "Ak chcete obnoviť automatické kontroly, vyberte si aktívny plán Shopify.",
          unverified: "Obnovte stav a overte plán Shopify. Ak stav pretrváva, kontaktujte podporu.",
          failed: "Výsledky poslednej úspešnej kontroly sú dostupné. Ak zlyhá aj ďalšia kontrola, kontaktujte podporu.",
          delayed: "Od poslednej automatickej kontroly uplynulo viac než 48 hodín. Ak stav pretrváva, kontaktujte podporu.",
        },
      },
      "billingRedirect": {
        "opening": "Otváram cenové plány Shopify...",
        "openPricingPlans": "Otvoriť cenové plány"
      },
      "billing": {
        "freeScanAvailableHeading": "Bezplatný úvodný scan katalógu je pripravený",
        "freeScanAvailableDescription": "Máte k dispozícii 1 bezplatný scan katalógu. Spustite svoj prvý audit a skontrolujte produkty voči databáze nebezpečných výrobkov EU Safety Gate.",
        "upgradeRequiredHeading": "Pokračujte v monitorovaní Safety Gate",
        "upgradeRequiredDescription": "Bezplatný úvodný scan je dokončený. Vyberte si Shopify plán na sledovanie nových upozornení Safety Gate a kontrolu zmenených produktov.",
        "upgradePlanButton": "Prejsť na Pro predplatné",
        "managePlanButton": "Spravovať predplatné",
        "planEyebrow": "Plán a ochrana",
        "planTitle": "Predplatné a monitoring bezpečnosti",
        "planActiveDescription": "Monitoring tohto Shopify obchodu je aktívny. Pozrite si posledný beh a produkty, ktoré vyžadujú pozornosť.",
        "planFreeUsedDescription": "Váš bezplatný úvodný scan bol vyčerpaný. Prejdite na plný plán pre zachovanie dennej ochrany a audítorskej stopy.",
        "planFreeAvailableDescription": "Máte k dispozícii jeden bezplatný úvodný scan katalógu Safety Gate.",
        "statusLabel": "Aktuálny plán",
        "statusActivePro": "ZeroRecall Pro (Aktívne)",
        "statusFreeUsed": "Bezplatný scan vyčerpaný",
        "statusFreeAvailable": "Bezplatný úvodný scan",
        "statusDevelopmentBypass": "Vývojový náhľad (platby vypnuté)",
        "statusUnverified": "Predplatné sa nepodarilo overiť",
        "verificationError": "Nové kontroly sú pozastavené, kým sa nepodarí overiť platby Shopify. Existujúce nálezy a rozhodnutia sú naďalej dostupné.",
        "pricingUnavailable": "Cenové plány Shopify pre túto aplikáciu nie sú nastavené."
      },
      "dashboard": {
        "title": "ZeroRecall",
        "liveScan": {
          "eyebrow": "Automatický bezpečnostný audit",
          "heading": "Prebieha bezplatný audit bezpečnosti katalógu...",
        "description": "Importujeme váš katalóg zo Shopify a porovnávame produkty s 35 000+ záznamami v oficiálnej databáze EU Safety Gate (RAPEX). Výsledky sa okamžite zobrazia nižšie.",
        "progress": "Importovaných {{imported}} z {{fetched}} produktov; s {{alerts}} upozorneniami Safety Gate sme zatiaľ porovnali {{scanned}} produktov.",
        "importingLabel": "Importované produkty",
        "checkingLabel": "Skontrolované produkty",
        "importingNote": "Importujeme produkty zo Shopify. Celkový počet bude známy po dokončení importu.",
        "checkingNote": "Porovnávame importovaný katalóg s databázou Safety Gate. Priebeh sa aktualizuje po dokončení dávok.",
        "retryingHeading": "Pri audite nastal problém",
        "retrying": "Kontrola narazila na problém a zopakuje sa. Dokončená práca zostáva zachovaná.",
        "failedHeading": "Audit katalógu treba zopakovať",
        "failedDescription": "Audit sa nepodarilo dokončiť a katalóg nebol označený ako úplne skontrolovaný. Spustite kontrolu znova alebo kontaktujte podporu, ak problém pretrváva.",
          "stepImport": "1. Import produktov zo Shopify",
          "stepScan": "2. Porovnávanie s databázou Safety Gate (35 000+ záznamov)",
          "stepAudit": "3. Príprava GPSR audítorskej stopy a súladu",
          "inProgress": "Prebieha...",
          "completed": "Hotovo",
          "pending": "Čaká"
        },
        "safetyBreakdown": {
          "eyebrow": "Stav kontrol katalógu",
          "title": "Bezpečnostný status produktov",
          "description": "Prehľad overenia vašich produktov voči európskym bezpečnostným zoznamom a nariadeniu GPSR.",
          "protectedLabel": "Skontrolované produkty bez otvoreného nálezu",
          "protectedDesc": "Produkty, pri ktorých posledná zaznamenaná kontrola nenašla pravdepodobnú zhodu.",
          "actionLabel": "Vyžaduje akciu",
          "actionDesc": "Zistená zhoda s hlásením EU Safety Gate vyžadujúca rozhodnutie.",
          "unprotectedLabel": "Zatiaľ neskontrolované",
          "unprotectedDesc": "Produkty bez zaznamenanej Safety Gate kontroly.",
          "unprotectedAllCovered": "Každý aktuálny produkt má zaznamenaný výsledok kontroly.",
          "reviewAlertsAction": "Skontrolovať upozornenia",
          "protectRemainingAction": "Skontrolovať zvyšné ({{count}})",
          "scanAllAction": "Spustiť audit celého katalógu"
        },
        "activeAlertsBanner": {
          "title": "Aktívne bezpečnostné upozornenia vyžadujú pozornosť",
          "content": "Vyriešte {{count}} aktívne upozornenie, aby ste udržali dotknuté produkty dostupné vo vašom obchode.",
          "content_few": "Vyriešte {{count}} aktívne upozornenia, aby ste udržali dotknuté produkty dostupné vo vašom obchode.",
          "content_plural": "Vyriešte {{count}} aktívnych upozornení, aby ste udržali dotknuté produkty dostupné vo vašom obchode.",
          "reviewAction": "Skontrolovať prvé upozornenie",
          "manualCheckAction": "Manuálna kontrola"
        },
        "monitorCard": {
          "title": "Monitorujte bezpečnosť produktov na prvý pohľad",
          "description": "Sledujte upozornenia, spúšťajte kontroly katalógu a udržujte regulátorov spokojných.",
          "reviewAction": "Skontrolovať upozornenia"
        },
        "stats": {
          "activeAlerts": "Aktívne upozornenia",
          "alertsLogged": "Zaznamenané upozornenia",
          "productsChecked": "Skontrolované produkty",
          "allClear": "Všetko čisté",
          "open": "{{count}} otvorené",
          "resolved": "{{count}} vyriešené",
          "newSetup": "Nové nastavenie",
          "actionNeeded": "Potrebná akcia",
          "autoMonitoring": "Automatický monitoring",
          "descriptions": {
            "activeAlerts": "Skontrolujte tieto produkty dnes, aby ste zostali v súlade s predpismi.",
            "activeAlertsZero": "Všetky bezpečnostné problémy sú vyriešené.",
            "alertsLogged": "Zahŕňa vyriešené a zamietnuté upozornenia pre audit.",
            "alertsLoggedZero": "Žiadne historické upozornenia. Pokračujte v monitorovaní nových produktov.",
            "productsChecked": "Automatické udalosti Shopify naďalej monitorujú aktualizácie.",
            "productsCheckedZero": "Spustite hromadnú kontrolu na skenovanie vášho aktuálneho katalógu."
          }
        },
        "bulkCheck": {
          "title": "Hromadná bezpečnostná kontrola",
          "description": "Naskenujte každý produkt vo vašom obchode voči databáze Safety Gate, aby ste odhalili skryté riziká.",
          "action": "Skontrolovať všetky produkty",
          "processed": "Spracované {{count}}",
          "checked": "Skontrolované {{count}}",
          "alerts": "Upozornenia {{count}}",
          "errors": "Chyby {{count}}",
          "completed": "Dokončené za {{seconds}} sekúnd",
          "started": "Spustené {{date}}",
          "totalProducts": "Produkty v rozsahu",
          "alreadyChecked": "Už skontrolované",
          "notYetChecked": "Zatiaľ nekontrolované",
          "includeAlreadyChecked": "Zahrnúť už skontrolované produkty",
          "willCheckAll": "Skontroluje všetkých {{count}} produktov",
          "willCheckUnchecked": "Skontroluje {{count}} nekontrolovaných (preskočí {{skip}} už skontrolovaných)"
        },
        "recentAlerts": {
          "title": "Nedávne bezpečnostné upozornenia",
          "description": "Preskúmajte najnovšie zhody zo Safety Gate pred vybavením objednávok.",
          "active": "{{count}} aktívne",
          "allResolved": "Všetky vyriešené",
          "matchCount": "{{count}} zhoda",
          "matchCount_few": "{{count}} zhody",
          "matchCount_plural": "{{count}} zhôd",
          "emptyState": {
            "heading": "Zatiaľ žiadne bezpečnostné upozornenia",
            "content": "Skvelé správy – momentálne nie sú označené žiadne produkty. Pokračujte v monitorovaní na udržanie súladu."
          }
        },
        "quickActions": {
          "title": "Rýchle akcie",
          "manualCheck": "Spustiť manuálnu kontrolu",
          "browsePortal": "Prehliadať portál Safety Gate",
          "description": "Pravidelné kontroly a dokumentácia pomáhajú preukázať náležitú starostlivosť regulátorom."
        },
        "howItWorks": {
          "title": "Ako to funguje",
          "autoMonitoring": {
            "title": "Auto-monitoring",
            "description": "Produkty sú kontrolované voči databáze EÚ vždy, keď sú vytvorené alebo aktualizované."
          },
          "alertGeneration": {
            "title": "Generovanie upozornení",
            "description": "Zhody generujú upozornenia, ktoré môžete zamietnuť alebo vyriešiť na sledovanie súladu."
          }
        },
        "setup": {
          "title": "Sprievodca nastavením",
          "description": "Pripravte svoj obchod na súlad s bezpečnosťou produktov EÚ.",
          "progress": "{{completed}} z {{total}} krokov dokončených",
          "steps": {
            "step1": {
              "label": "Spustite prvú hromadnú kontrolu produktov",
              "description": "Kliknite na \"Skontrolovať všetky produkty\" a naskenujte celý katalóg voči databáze EU Safety Gate."
            },
            "step2": {
              "label": "Skontrolujte bezpečnostné upozornenia",
              "description": "Pozrite stránku upozornení a skontrolujte produkty, ktoré zodpovedajú varovaniam Safety Gate."
            },
            "step3": {
              "label": "Nastavte automatické monitorovanie",
              "description": "Povoľte automatické kontroly v Nastaveniach, aby sa nové produkty kontrolovali automaticky."
            }
          }
        },
        "metricsCard": {
          "activeAlertsHeading": "Aktívne upozornenia",
          "totalRecorded": "{{count}} zaznamenaných",
          "resolutionHeading": "Miera vyriešenia",
          "resolved": "{{count}} vyriešených",
          "resolvedAndDismissed": "{{resolved}} vyriešených • {{dismissed}} zamietnutých",
          "productsCheckedHeading": "Skontrolované produkty",
          "scans": "Kontroly Safety Gate"
        },
        "bulkResults": {
          "success": "Hromadná kontrola dokončená: {{processed}} spracovaných, {{checked}} skontrolovaných, {{alertsCreated}} vytvorených upozornení."
        },
        "admin": {
          "actionNeeded": "Potrebná akcia",
          "actionNeededTitle": "{{count}} aktívne upozornenie vyžaduje kontrolu",
          "actionNeededTitle_few": "{{count}} aktívne upozornenia vyžadujú kontrolu",
          "actionNeededTitle_plural": "{{count}} aktívnych upozornení vyžaduje kontrolu",
          "actionNeededDescription": "Najprv skontrolujte označené produkty, aby ste vedeli rozhodnúť, či ich ponechať v predaji, zamietnuť zhodu alebo uzavrieť upozornenie.",
          "criticalBannerTitle": "{{count}} aktívne upozornenie obsahuje vysokorizikové zhody",
          "criticalBannerTitle_few": "{{count}} aktívne upozornenia obsahujú vysokorizikové zhody",
          "criticalBannerTitle_plural": "{{count}} aktívnych upozornení obsahuje vysokorizikové zhody",
          "criticalBannerDescription": "{{count}} aktívna zhoda je označená ako vysoké alebo vážne riziko. Tieto produkty riešte prednostne ešte pred ďalším predajom.",
          "criticalBannerDescription_few": "{{count}} aktívne zhody sú označené ako vysoké alebo vážne riziko. Tieto produkty riešte prednostne ešte pred ďalším predajom.",
          "criticalBannerDescription_plural": "{{count}} aktívnych zhôd je označených ako vysoké alebo vážne riziko. Tieto produkty riešte prednostne ešte pred ďalším predajom.",
          "warningBannerTitle": "{{count}} aktívne upozornenie potrebuje rozhodnutie obchodníka",
          "warningBannerTitle_few": "{{count}} aktívne upozornenia potrebujú rozhodnutie obchodníka",
          "warningBannerTitle_plural": "{{count}} aktívnych upozornení potrebuje rozhodnutie obchodníka",
          "warningBannerDescription": "Skontrolujte tieto zhody, zamietnite falošné poplachy alebo potvrdené problémy uzavrite, aby bol zoznam stále použiteľný.",
          "storeStatus": "Stav obchodu",
          "noActiveAlertsTitle": "Žiadne aktívne bezpečnostné upozornenia",
          "noActiveAlertsDescription": "Posledné kontroly momentálne nevyžadujú zásah. Pokračujte v skenovaní novo pridaných produktov, aby ste udržali pokrytie.",
          "needsReviewTitle": "Produkty na kontrolu",
          "activeAlertsDescription": "Produkty, pri ktorých ešte treba rozhodnutie obchodníka, aby bol zoznam čistý.",
          "highRiskMatchesTitle": "Vysokorizikové zhody",
          "highRiskMatchesDescription": "Vážne alebo vysokorizikové zhody v Safety Gate, ktoré treba skontrolovať ako prvé.",
          "catalogCoverageTitle": "Pokrytie katalógu",
          "catalogCoverageDescription": "Podiel katalógu, ktorý už bol skontrolovaný voči Safety Gate.",
          "checksCompletedTitle": "Dokončené kontroly",
        "monitoringRunsTitle": "Monitoringové kontroly",
        "monitoringRunHistoryTitle": "Nedávne behy monitoringu",
        "monitoringRunHistoryEmpty": "Zatiaľ nie sú zaznamenané žiadne plánované kontroly.",
        "monitoringRunProgress": "Skontrolované produkty: {{products}} · nové upozornenia: {{alerts}}",
        "monitoringRunDateUnknown": "Čas nie je dostupný",
        "monitoringRunStatus": {
          "queued": "Vo fronte",
          "processing": "Prebieha",
          "retrying": "Opakuje sa",
          "completed": "Dokončené",
          "failed": "Zlyhalo",
          "enqueue_failed": "Nepodarilo sa spustiť",
          "skipped_unentitled": "Plán nie je aktívny",
          "unknown": "Stav nie je dostupný"
        },
        "checksCompletedDescription": "Automatické a manuálne kontroly, ktoré znižujú ručnú kontrolu katalógu.",
          "lastMonitoringRunTitle": "Posledný monitoring",
          "lastMonitoringRunDescription": "Najnovšia automatická, manuálna alebo hromadná kontrola Safety Gate.",
          "auditRecordsTitle": "Auditné záznamy",
          "auditRecordsDescription": "Vyriešené a zamietnuté rozhodnutia s dôvodmi a internými poznámkami.",
          "auditReady": "Report pripravený",
          "monitoringStatusEyebrow": "Stav monitoringu",
          "monitoringStatusNeedsReview": "{{count}} produkt potrebuje rozhodnutie obchodníka",
          "monitoringStatusNeedsReview_few": "{{count}} produkty potrebujú rozhodnutie obchodníka",
          "monitoringStatusNeedsReview_plural": "{{count}} produktov potrebuje rozhodnutie obchodníka",
          "monitoringStatusAllClear": "Monitoring katalógu beží",
          "monitoringStatusDescription": "ZeroRecall kontroluje katalóg voči novým aktualizáciám EÚ Safety Gate, zvýrazní produkty na kontrolu a uchováva dôkazy pre auditné reporty.",
          "productsMonitored": "Produkty s aktuálnym výsledkom",
          "lastSafetyGateUpdateChecked": "Posledná kontrola Safety Gate aktualizácie",
          "nextAutomaticCheck": "Ďalšia automatická kontrola",
          "dailyAtTime": "Denne o 03:47 (Europe/Bratislava)",
          "dailyAtTimePlanned": "Plánované (denne o 03:47)",
          "riskInAlert": "Riziko uvedené v upozornení Safety Gate",
          "auditReport": "Audit report",
          "status": {
            "factsLabel": "Aktuálne fakty o monitoringu",
            "matchesNeedingReview": "Zhody čakajúce na kontrolu",
            "none": "Žiadne",
            "cachedEvidence": "Využívajú sa uložené dôkazy",
            "deltaMonitoring": "Kontrolujú sa iba nové alerty Safety Gate",
            "monitoringNotConfirmed": "Monitoring zatiaľ nie je potvrdený",
            "scheduledPlanned": "Plánovaný beh",
            "reviewNeeded": {
              "eyebrow": "Treba skontrolovať",
              "title": "{{count}} možná zhoda čaká na kontrolu",
              "title_few": "{{count}} možné zhody čakajú na kontrolu",
              "title_plural": "{{count}} možných zhôd čaká na kontrolu",
              "description": "Možné zhody so Safety Gate čakajú na rozhodnutie. Najprv ich skontrolujte; výsledky ostatných produktov zostávajú v katalógu.",
              "criticalEyebrow": "Urgentná kontrola",
              "criticalTitle": "{{count}} možná zhoda s upozornením na vážne riziko vyžaduje kontrolu",
              "criticalTitle_few": "{{count}} možné zhody s upozornením na vážne riziko vyžadujú kontrolu",
              "criticalTitle_plural": "{{count}} možných zhôd s upozornením na vážne riziko vyžaduje kontrolu",
              "criticalDescription": "Pred pokračovaním v predaji tieto možné zhody skontrolujte. Porovnajte produkt s dôkazmi Safety Gate a zaznamenajte rozhodnutie."
            },
            "coverageIncomplete": {
              "eyebrow": "Pokrytie nie je úplné",
              "title": "{{count}} produkt ešte potrebuje pokrytie",
              "title_few": "{{count}} produkty ešte potrebujú pokrytie",
              "title_plural": "{{count}} produktov ešte potrebuje pokrytie",
              "description": "V {{checked}} monitorovaných produktoch momentálne nie sú zhody Safety Gate na kontrolu. Dokončite pokrytie všetkých {{total}} aktuálnych produktov, až potom je potvrdený celý katalóg."
            },
            "monitoringProblem": {
              "eyebrow": "Monitoring potrebuje pozornosť",
              "title": "Pokrytie katalógu nemá zaznamenaný monitoringový beh",
              "description": "Aktuálne produkty majú dôkaz pokrytia, ale aplikácia nevie potvrdiť, kedy sa Safety Gate monitoring naposledy dokončil. Obnovte pokrytie katalógu, aby bol stav opäť spoľahlivý.",
              "action": "Obnoviť pokrytie katalógu"
            },
            "noActionNeeded": {
              "eyebrow": "Aktuálny stav Safety Gate",
              "title": "Žiadna zhoda nečaká na preverenie",
              "description": "Žiadny produkt vo vašom monitorovanom katalógu momentálne nemá zhodu s alertmi EU Safety Gate. Monitoring pokračuje na pozadí a prácu vyžadujú iba nové alerty alebo zmenené produkty.",
              "emptyCatalogTitle": "Zatiaľ nie sú produkty na monitoring",
              "emptyCatalogDescription": "Pridajte produkty do Shopify katalógu a ZeroRecall bude pripravený ich pokryť.",
              "action": "Zobraziť pokrytie katalógu"
            }
          },
          "protectionEyebrow": "Záznam monitoringu",
          "protectionTitle": "Prehľad posledných kontrol a rozhodnutí.",
          "protectionDescription": "Počty vyjadrujú zaznamenanú aktivitu v aplikácii, nie bezpečnostný certifikát produktu.",
          "checkChangedProducts": "Skontrolovať zmenené produkty",
          "exportProof": "Exportovať dôkazy",
          "proofGridLabel": "Aktivita monitoringu",
          "coveragePercent": "Katalóg s uloženou kontrolou",
          "productsCoveredShort": "s aktuálnym výsledkom kontroly",
          "decisionsClosed": "Uzavreté rozhodnutia",
          "auditHistoryKept": "Auditná história uložená",
          "automaticChecks": "Automatické kontroly",
          "daily": "Denne",
          "withReadOnlyShopifyAccess": "Prístup do Shopify iba na čítanie",
          "valueProofEyebrow": "Akcia pre pokrytie",
          "valueProofTitle": "Čo ZeroRecall priebežne robí",
          "valueProofDescription": "Ukážte tímu, že predplatné nie je jednorazový sken: pokrytie katalógu, kontroly, rozhodnutia a read-only prístup k produktom ostávajú aktívne.",
          "valueProofTitleComplete": "Každý aktuálny produkt má zaznamenanú kontrolu",
          "valueProofTitleIncomplete": "{{count}} produktov má zaznamenanú kontrolu",
          "valueProofDescriptionComplete": "Tieto počty zobrazujú zaznamenané kontroly aktuálneho katalógu.",
          "valueProofDescriptionIncomplete": "Skontrolujte zvyšné produkty a doplňte výsledky do záznamu aktuálneho katalógu.",
          "finishCoverage": "Dokončiť pokrytie katalógu",
          "valueMetrics": {
            "productsCovered": "Skontrolované produkty",
            "checksRun": "Spustené kontroly",
            "decisionsRecorded": "Zaznamenané rozhodnutia",
            "openDecisions": "Otvorené rozhodnutia",
            "evidenceRetained": "Rozhodnutia s dôkazmi"
          },
          "resolvedRateTitle": "Miera uzavretia",
          "resolvedRateDescription": "Aká časť zaznamenaných upozornení už bola uzavretá.",
          "priorityQueue": "Zoznam rozhodnutí",
          "recentAlertsTitle": "Produkty čakajúce na rozhodnutie obchodníka",
          "recentAlertsDescription": "Skontrolujte pravdepodobné zhody so Safety Gate, zaznamenajte rozhodnutie a uchovajte dôkazy pre audit.",
          "noAlertsTitle": "Žiadne produkty nevyžadujú kontrolu",
          "noAlertsDescription": "Momentálne nie sú otvorené žiadne kontroly produktov. Aj to má hodnotu: denný monitoring beží na pozadí a dôkazy ostávajú pripravené na export.",
          "emptyProofMonitoring": "Denný Safety Gate monitoring stále beží.",
          "emptyProofEvidence": "{{count}} uzavretých rozhodnutí ostáva uložených pre audit.",
          "emptyProofCoverage": "{{count}} produktov má zaznamenaný výsledok kontroly.",
          "demoAlert": {
            "badge": "Ukážkový workflow",
            "sample": "Čo obchodník vidí pri zhode",
            "title": "Nájdená pravdepodobná zhoda so Safety Gate",
            "description": "Aplikácia ukáže Shopify produkt, záznam zo Safety Gate, dôvod zhody a akciu na zaznamenanie rozhodnutia.",
            "reason": "Porovnať značku, model, kategóriu a fotografie produktu",
            "action": "Vyriešiť, zamietnuť alebo kontaktovať dodávateľa",
            "evidence": "Uložiť poznámky a exportovať audit report"
          },
          "fallbackAlertDescription": "Zhoda s upozornením v databáze Safety Gate.",
          "recommendedAction": "Odporúčaná akcia: skontrolovať zhodu a zaznamenať rozhodnutie.",
          "coverage": "Pokrytie",
          "bulkCheckTitle": "Hromadná kontrola katalógu",
          "bulkCheckDescription": "Najprv skontrolujte nekontrolované produkty alebo zahrňte celý katalóg, ak chcete spustiť nový úplný prechod.",
          "bulkCheckAllSummary": "Spustí sa úplná kontrola všetkých {{count}} produktov.",
          "bulkCheckUncheckedSummary": "Skontroluje sa zostávajúcich {{count}} produktov a preskočí sa {{skip}} už skontrolovaných položiek.",
          "latestRun": "Posledný beh",
          "bulkCheckSummary": "Súhrn hromadnej kontroly",
          "bulkCheckSummaryDescription": "Súhrn ostáva kompaktný, aby obchodník vedel potvrdiť výsledky bez otvárania ďalšej obrazovky.",
          "stats": {
            "totalProducts": "Všetky produkty",
            "alreadyChecked": "Už skontrolované",
            "stillUnchecked": "Ešte nekontrolované",
            "checked": "Skontrolované",
            "skipped": "Preskočené",
            "alertsCreated": "Vytvorené upozornenia",
            "errors": "Chyby"
          },
          "results": {
            "completed": "Dokončené",
            "alertCreated": "Upozornenie vytvorené",
            "error": "Chyba",
            "skipped": "Preskočené",
            "checked": "Skontrolované"
          },
          "reviewOneProduct": "Skontrolovať jeden produkt",
          "runBulkCheck": "Spustiť hromadnú kontrolu"
        }
      },
      "nav": {
        "dashboard": "Nástenka",
        "safetyAlerts": "Zoznam na kontrolu",
        "manualCheck": "Pokrytie katalógu",
        "catalogCoverage": "Pokrytie katalógu",
        "evidence": "Auditná stopa",
        "settings": "Nastavenia"
      },
      "settings": {
        "title": "Nastavenia monitoringu",
        "subtitle": "Nastavte, ako ZeroRecall sleduje váš Shopify katalóg.",
        "threshold": {
          "title": "Režim monitoringu",
          "howItWorks": "Ako to funguje",
          "description": "Vyberte, koľko možných zhôd zo Safety Gate má tím kontrolovať. Vyvážený monitoring je odporúčaný pre väčšinu Shopify katalógov.",
          "currentDefault": "Aktuálne predvolené prostredie",
          "label": "Pokročilý prah zhody (%)",
          "save": "Uložiť",
          "resetToDefault": "Obnoviť predvolené"
        },
        "monitoring": {
          "title": "Monitorovanie",
          "automatic": {
            "title": "Automatická kontrola",
            "description": "Produkty sú automaticky kontrolované pri vytvorení alebo aktualizácii cez webhooky.",
            "enabled": "Povolené"
          },
          "manual": {
            "title": "Manuálne kontroly",
            "description": "Spustite kontroly bezpečnosti na požiadanie pre akýkoľvek produkt vo vašom katalógu.",
            "goToManualCheck": "Prejsť na manuálnu kontrolu"
          }
        },
        "navigation": {
          "title": "Navigácia",
          "dashboard": "Nástenka",
          "viewAlerts": "Zobraziť upozornenia",
          "manualCheck": "Manuálna kontrola"
        }
      },
      "common": {
        "loading": "Načítava sa...",
        "confirm": "Potvrdiť",
        "cancel": "Zrušiť",
        "close": "Zatvoriť",
        "language": "Jazyk",
        "all": "Všetky",
        "unknown": "Neznáme"
      },
      "actions": {
        "checkAll": "Skontrolovať všetky produkty",
        "checkNewSafetyGateAlerts": "Skontrolovať nové Safety Gate alerty",
        "checkOneProduct": "Skontrolovať jeden produkt",
        "checkSelectedProduct": "Skontrolovať vybraný produkt",
        "reviewActiveProducts": "Skontrolovať aktívne produkty",
        "checking": "Kontrolujeme...",
        "downloadAuditReport": "Stiahnuť audit report",
        "auditReport": "Audit report",
        "protectRemainingProducts": "Skontrolovať {{count}} zostávajúcich produktov",
        "refreshCoverage": "Obnoviť pokrytie katalógu",
        "viewEvidence": "Zobraziť históriu rozhodnutí",
        "reviewProductsNeedingAction": "Skontrolovať {{count}} produkt vyžadujúci akciu",
        "reviewProductsNeedingAction_few": "Skontrolovať {{count}} produkty vyžadujúce akciu",
        "reviewProductsNeedingAction_plural": "Skontrolovať {{count}} produktov vyžadujúcich akciu",
        "checkAllProducts": "Skontrolovať všetkých {{count}} produktov",
        "checkUnchecked": "Skontrolovať {{count}} nekontrolovaných",
        "manualCheck": "Skontrolovať produkt",
        "settings": "Nastavenia",
        "viewAlerts": "Zobraziť upozornenia",
        "reviewAlerts": "Skontrolovať upozornenia",
        "reviewOneMatch": "Preveriť 1 možnú zhodu",
        "reviewMultipleMatches": "Preveriť možné zhody ({{count}})",
        "openFirstMatch": "Otvoriť prvú zhodu",
        "dashboard": "Nástenka",
        "tryAgain": "Skúsiť znova",
        "retry": "Skúsiť znova",
        "previous": "Predchádzajúca",
        "next": "Ďalšia",
        "search": "Hľadať",
        "clear": "Vymazať",
        "view": "Zobraziť",
        "viewDetails": "Zobraziť detaily",
        "reviewDecision": "Porovnať produkty",
        "resolve": "Vyriešiť",
        "recordDecision": "Zaznamenať rozhodnutie",
        "reactivate": "Reaktivovať"
      },
      "resolveActions": {
        "menuLabel": "Akcie riešenia",
        "actionTaken": "Vykonaná akcia",
        "noActionNeeded": "Akcia nie je potrebná",
        "verifiedSafe": "Historický výsledok: produkt overený ako bezpečný",
        "removedFromSale": "Stiahnuté z predaja",
        "modifiedProduct": "Produkt upravený",
        "contactedSupplier": "Kontaktoval som dodávateľa",
        "contactPending": "Čaká sa na odpoveď dodávateľa",
        "falsePositive": "Falošná zhoda",
        "notMyProduct": "Nie je môj produkt",
        "other": "Iné"
      },
      "dates": {
        "today": "Dnes",
        "yesterday": "Včera",
        "daysAgo": "Pred {{count}} dňami",
        "weeksAgo": "Pred {{count}} týždňami"
      },
      "status": {
        "allClear": "Všetko čisté",
        "needsReview": "Vyžaduje kontrolu",
        "monitored": "Monitorované",
        "runCheck": "Spustiť kontrolu",
        "archived": "Archivované",
        "resolved": "Vyriešené",
        "dismissed": "Zamietnuté",
        "notChecked": "Nekontrolované",
        "safe": "Bez nájdenej zhody",
        "unsafe": "Vyžaduje kontrolu",
        "updated": "Aktualizované",
        "flagged": "označené",
        "protected": "Skontrolované",
        "unprotected": "Neskontrolované",
        "actionRequired": "Vyžaduje akciu",
        "scanning": "Prebieha kontrola"
      },
      "analysis": {
        "modalHeading": "Skontrolovať zhodu zo Safety Gate",
        "modalAccessibilityLabel": "Detaily zhody Safety Gate pre {{title}}",
        "reviewLayout": {
          "possibleMatch": "Možná zhoda v Safety Gate",
          "compareHeading": "Porovnajte produkty",
          "compareHint": "Pred rozhodnutím overte fotografie, značku, model a kategóriu.",
          "noImage": "Obrázok nie je dostupný",
          "unnamedRecord": "Záznam Safety Gate",
          "reviewPointsHeading": "Body na overenie",
          "fullEvidence": "Úplné podklady Safety Gate ({{count}})",
          "decisionHeading": "Zaznamenajte rozhodnutie",
          "actionNeeded": "Potrebné rozhodnutie",
          "readyToRecord": "Pripravené na uloženie",
          "decisionPrompt": "Vyberte výsledok posúdenia. Môžete doplniť, čo ste overili.",
          "outcomeLabel": "Výsledok posúdenia",
          "chooseOutcome": "Vyberte výsledok",
          "noteLabel": "Čo ste overili? (voliteľné)",
          "noteRequiredLabel": "Čo ste overili? (povinné)",
          "otherNoteRequired": "Pri výsledku Iné doplňte poznámku s vysvetlením.",
          "identifiersHeading": "Porovnanie identifikátorov oboch strán",
          "identifiers": {
            "field": "Identifikátor",
            "yourProduct": "Váš Shopify produkt",
            "safetyGate": "Upozornenie Safety Gate",
            "result": "Porovnanie",
            "match": "Zhoda",
            "mismatch": "Rozpor",
            "notSpecified": "nezadané",
            "brand": "Značka",
            "model": "Model",
            "barcode": "Čiarový kód (GTIN/EAN)",
            "batch": "Šarža (Batch)"
          },
          "groupHelp": {
            "information": "Nález zostane otvorený, kým od dodávateľa zistíte šaržu, model alebo dokumentáciu.",
            "different": "Uzavrieť alebo zamietnuť nález, pretože predávate iný model, značku alebo šaržu.",
            "action": "Uzavrieť nález po tom, čo ste produkt stiahli z predaja alebo upravili v Shopify.",
            "other": "Zaznamenať iný výsledok s povinnou poznámkou pre vašu auditnú stopu."
          },
          "languageDiffNote": "Jazyk prostredia aplikácie ({{appLang}}) a jazyk e-mailových upozornení ({{emailLang}}) sa nastavujú samostatne."
        },
        "yourProduct": "Váš produkt v Shopify",
        "editInShopify": "Upraviť produkt v Shopify",
        "openProductImage": "Otvoriť obrázok produktu {{title}}",
        "safetyGateMatches": "Zhody v Safety Gate",
        "riskLevel": "Úroveň rizika",
        "riskSeverity": "Závažnosť rizika",
        "hazardType": "Typ nebezpečenstva",
        "decisionContextTitle": "Zaznamenávanie rozhodnutí",
        "decisionContextDesc": "Zaznamenanie rozhodnutia eviduje preverenie tejto zhody a uchováva vašu auditnú stopu. Automaticky nemení produkt na Shopify ani ho nesťahuje z predaja.",
        "riskDescription": "Popis rizika",
        "legalProvision": "Právne ustanovenie",
        "viewOnSafetyGate": "Zobraziť v Safety Gate",
        "alertNumber": "Alert {{number}}",
        "enlargedSafetyAlert": "Zväčšený obrázok bezpečnostného upozornenia",
        "fields": {
          "accessibilityLabel": "Tabuľka podrobností o zhode alertu",
          "field": "Pole",
          "value": "Hodnota",
          "productName": "Názov produktu",
          "brand": "Značka",
          "model": "Model",
          "category": "Kategória",
          "notifyingCountry": "Oznamujúca krajina",
          "origin": "Pôvod",
          "alertDate": "Dátum alertu",
          "productDescription": "Popis produktu"
        },
        "withImage": "Kontrola s obrázkami",
        "textOnly": "Len textová kontrola",
        "noIssuesFound": "Neboli nájdené bezpečnostné problémy",
        "potentialRisk": "Potenciálne bezpečnostné riziko",
        "seriousRisk": "Vážne riziko: {{category}}",
        "decisionRecorded": "Rozhodnutie zaznamenané",
        "checkedAt": "Skontrolované: {{date}}",
        "productImagesUsed": "Obrázky produktu: {{used}} / {{provided}}",
        "alertImagesUsed": "Porovnané obrázky alertov: {{count}}",
        "candidateAlerts": "Kandidátne alerty: {{count}}",
        "overallMatch": "Celková zhoda",
        "imageMatch": "Zhoda obrázka",
        "overallMatchShort": "{{count}}% celkom",
        "imageMatchShort": "{{count}}% obrázok",
        "scoreHelper": "Celková zhoda je finálne skóre pre rozhodnutie. Zhoda obrázka vyjadruje len podobnosť obalu.",
        "whyThisMatched": "Prečo vznikla zhoda",
        "originalReason": "Zobraziť pôvodné odôvodnenie AI",
        "imageDominated": "Táto zhoda bola vyhodnotená s prioritou obrázkov, takže vizuálna podobnosť obalu mala vyššiu váhu než textové rozdiely.",
        "matchesHint": "Začnite prvou kartou zhody nižšie. Najprv potvrďte podobnosť obalu, potom model a značku.",
        "primaryRiskFocus": "Hlavné riziko na kontrolu: {{category}} na úrovni {{level}}. Toto overte ako prvé.",
        "summary": {
          "matchType": "Typ zhody",
          "likelySafetyGateMatch": "Pravdepodobná zhoda v Safety Gate",
          "noLikelyMatch": "Bez pravdepodobnej zhody",
          "overallMatch": "Celkové skóre",
          "confidence": "Istota",
          "confidenceUnknown": "Istota neznáma",
          "highConfidence": "Vysoká istota",
          "likelyMatch": "Pravdepodobná zhoda",
          "reviewRecommended": "Odporúčaná kontrola",
          "nextStep": "Ďalší krok",
          "decisionRequired": "Potrebné rozhodnutie",
          "decisionRecorded": "Rozhodnutie zaznamenané"
        },
        "sections": {
          "whatHappened": "Čo sa stalo?",
          "whatHappenedRisk": "Tento Shopify produkt vyzerá ako produkt už nahlásený v Safety Gate.",
          "whatHappenedSafe": "Posledná kontrola nenašla pravdepodobnú zhodu v Safety Gate.",
          "whatHappenedReviewed": "Táto zhoda už bola skontrolovaná a zaznamenaná.",
          "whyMatched": "Prečo vznikla zhoda",
          "whatToDo": "Čo mám spraviť?"
        },
        "merchantRecommendation": {
          "active": "Porovnajte obrázky produktu a Safety Gate, potvrďte značku alebo model a zaznamenajte opatrenie obchodu.",
          "safe": "Teraz nie je potrebné opatrenie. Kontrolu zopakujte po zmene produktu, obalu, obrázkov alebo dodávateľa.",
          "reviewed": "Tento nález je uzavretý. Pred opätovnou aktiváciou overte zaznamenaný výsledok a dôkazy."
        },
        "supplierFollowUp": {
          "copy": "Kopírovať správu dodávateľovi",
          "template": "Dobrý deň, kontrolujeme produkt {{product}}, pretože sa môže zhodovať so Safety Gate alertom {{alert}} (riziko: {{risk}}). Prosíme, potvrďte, či ide o rovnaký model/šaržu, pošlite dokumentáciu k bezpečnosti produktu a vysvetlite prípadné rozdiely. Dôvod zhody: {{reason}}"
        },
        "technicalDetails": {
          "title": "Technické detaily zhody",
          "description": "Skóre a počty nájdených kandidátov sú tu pre hlbšiu kontrolu. Najprv riešte fotky produktu, značku, model a odporúčanú akciu vyššie.",
          "show": "Zobraziť detaily",
          "hide": "Skryť detaily"
        },
        "audit": {
          "noteLabel": "Auditná poznámka",
          "notePlaceholder": "Doplňte, čo ste overili, dôkaz od dodávateľa alebo prečo bola zhoda zamietnutá.",
          "existingNotes": "Auditné poznámky"
        },
        "focus": {
          "criticalTitle": "Potrebná okamžitá akcia",
          "criticalLead": "Produkt má zhodu s vysokou istotou. Rozhodnutie zaznamenajte až po kontrole.",
          "criticalStepCompare": "Porovnajte fotku produktu s prvou zhodou zo Safety Gate nižšie.",
          "criticalStepDecide": "Vyberte výsledok v menu Zaznamenať rozhodnutie podľa kontroly.",
          "criticalStepDocument": "Doplňte internú poznámku kvôli dohľadateľnosti a komunikácii s dodávateľom.",
          "safeTitle": "Nie je potrebná urgentná akcia",
          "safeLead": "Aktuálny výsledok je bezpečný. Pokračujte v monitorovaní zmien produktu.",
          "safeStepMonitor": "Nechajte produkt v automatickom monitorovaní.",
          "safeStepRecheck": "Spustite novú kontrolu pri zmene obrázkov, obalu alebo dodávateľa.",
          "safeStepClose": "Zatvorte detail a pokračujte na ďalšie aktívne upozornenia.",
          "reviewedTitle": "Kontrola už bola uzavretá",
          "reviewedLead": "Tento alert nie je aktívny. Udržujte záznam čistý pre audit.",
          "recordedOutcome": "Zaznamenaný výsledok: {{outcome}}",
          "reviewedStepAudit": "Overte zvolený typ riešenia a poznámky.",
          "reviewedStepReactivate": "Reaktivujte len ak pribudnú nové dôkazy o produkte."
        }
      },
      "pagination": {
        "pageOf": "Strana {{current}} z {{total}} ({{count}} upozornení)"
      },
      "alerts": {
        "title": "Zoznam na kontrolu",
        "subtitle": "Skontrolujte produkty čakajúce na rozhodnutie.",
        "breadcrumbs": {
          "dashboard": "Nástenka",
          "current": "Zoznam na kontrolu"
        },
        "meta": {
          "active": "{{count}} na preverenie",
          "total": "{{count}} celkom"
        },
        "metrics": {
          "activeHeading": "Aktívne upozornenia",
          "totalRecorded": "{{count}} zaznamenaných",
          "resolutionHeading": "Miera vyriešenia",
          "resolved": "{{count}} vyriešených",
          "resolvedAndDismissed": "{{resolved}} vyriešených • {{dismissed}} zamietnutých",
          "dismissedHeading": "Zamietnuté",
          "archived": "Archivované",
          "dismissedDescriptionZero": "Zatiaľ žiadne zamietnuté upozornenia",
          "dismissedDescription": "Uchovávajte poznámky pre audit"
        },
        "pagination": {
          "previous": "Predchádzajúca",
          "next": "Ďalšia"
        },
        "checklist": {
          "title": "Kontrolný zoznam reakcie",
          "items": [
            "Uprednostnite aktívne upozornenia",
            "Zaznamenajte kroky nápravy",
            "Overte pred zamietnutím"
          ]
        },
        "table": {
          "accessibilityLabel": "Tabuľka bezpečnostných upozornení",
          "tabs": {
            "all": "Všetky",
            "active": "Na kontrolu",
            "resolved": "Vyriešené",
            "dismissed": "Zamietnuté"
          },
          "searchLabel": "Hľadať upozornenia",
          "searchPlaceholder": "Hľadajte podľa názvu produktu...",
          "sort": "Triediť",
          "sortBy": "Triediť podľa",
          "sortOptions": {
            "created": "Dátum zistenia",
            "risk": "Úroveň rizika",
            "name": "Názov produktu"
          },
          "order": "Poradie",
          "orderOptions": {
            "desc": "Najnovšie ako prvé",
            "asc": "Najstaršie ako prvé"
          },
          "headers": {
            "product": "Produkt",
            "status": "Stav",
            "risk": "Riziko",
            "detected": "Zistené",
            "actions": "Akcie"
          },
          "empty": "Žiadne upozornenia pre zvolené filtre",
          "emptyAllClearTitle": "Žiadna možná zhoda momentálne nečaká na preverenie.",
          "emptyAllClearBody": "Momentálne nie sú otvorené žiadne rozhodnutia obchodníka. Denný monitoring stále beží a uzavreté rozhodnutia ostávajú v auditnej stope.",
          "emptyFilteredTitle": "Žiadne položky na kontrolu nezodpovedajú týmto filtrom",
          "emptyFilteredBody": "Upravte filtre alebo vyhľadajte iný produkt. Aktívny zoznam môže byť stále čistý.",
          "thumbnailLabel": "Náhľad {{title}}",
          "selectedCount": "Vybratých: {{count}}",
          "similarityTooltip": "Miera podobnosti: {{score}}%"
          ,"selectAll": "Vybrať všetky viditeľné nálezy",
          "selectProduct": "Vybrať nález pre {{title}}",
          "reviewProduct": "Skontrolovať rozhodnutie pre {{title}}",
          "viewProduct": "Zobraziť zaznamenaný nález pre {{title}}"
        },
        "admin": {
          "actionNeeded": "Potrebná akcia",
          "actionNeededTitle": "{{count}} aktívne upozornenie ešte čaká na rozhodnutie",
          "actionNeededTitle_few": "{{count}} aktívne upozornenia ešte čakajú na rozhodnutie",
          "actionNeededTitle_plural": "{{count}} aktívnych upozornení ešte čaká na rozhodnutie",
          "actionNeededDescription": "Skontrolujte zhody, zamietnite falošné poplachy alebo uzavrite potvrdené riziká, aby zoznam upozornení ostal použiteľný.",
          "criticalBannerTitle": "{{count}} zhodu s vysokým rizikom treba preveriť",
          "criticalBannerTitle_few": "{{count}} zhody s vysokým rizikom treba preveriť",
          "criticalBannerTitle_plural": "{{count}} zhôd s vysokým rizikom treba preveriť",
          "criticalBannerDescription": "{{count}} aktívna zhoda je označená ako vysoké alebo vážne riziko v Safety Gate. Najprv preverte tieto produkty.",
          "criticalBannerDescription_few": "{{count}} aktívne zhody sú označené ako vysoké alebo vážne riziko v Safety Gate. Najprv preverte tieto produkty.",
          "criticalBannerDescription_plural": "{{count}} aktívnych zhôd je označených ako vysoké alebo vážne riziko v Safety Gate. Najprv preverte tieto produkty.",
          "warningBannerTitle": "{{count}} aktívne upozornenie stále čaká na kontrolu",
          "warningBannerTitle_few": "{{count}} aktívne upozornenia stále čakajú na kontrolu",
          "warningBannerTitle_plural": "{{count}} aktívnych upozornení stále čaká na kontrolu",
          "warningBannerDescription": "Tento zoznam používajte len na reálne rozhodnutia: potvrdené riziká vyriešte a falošné zhody rýchlo zamietnite.",
          "queue": "Zoznam produktových rozhodnutí",
          "queueDescription": "Potvrďte pravdepodobné zhody, zamietnite falošné poplachy alebo zaznamenajte vykonanú akciu."
        },
        "toasts": {
          "updated": "Upozornenie bolo aktualizované"
        }
      },
      "manualCheck": {
        "title": "Pokrytie katalógu",
        "subtitle": "Ochráňte zvyšok katalógu, obnovte monitoring alebo skontrolujte vybraný produkt.",
        "breadcrumbs": {
          "dashboard": "Nástenka",
          "current": "Pokrytie katalógu"
        },
        "badges": {
          "flagged": "{{count}} označených",
          "needsReview": "{{count}} vyžaduje kontrolu",
          "checks": "{{count}} kontrol"
        },
        "banners": {
          "failedHeading": "Kontrola zlyhala",
          "alertHeading": "Vytvorené bezpečnostné upozornenie",
          "alertDescription": "Pre tento produkt bola nájdená potenciálna bezpečnostná hrozba.",
          "textOnlyHeading": "Porovnanie podľa obrázkov nebolo dostupné",
          "textOnlyDescription": "Tento výsledok použil len textové polia. Ak produkt závisí od vizuálnych rozdielov, zhodu skontrolujte dôkladnejšie."
        },
        "overview": {
          "title": "Prehľad kontrol",
          "productsInScope": "Produkty v rozsahu",
          "productsDescription": "Najnovšie produkty z vášho obchodu.",
          "manualCompleted": "Dokončené manuálne kontroly",
          "manualCompletedDescription": "{{checked}} z {{total}} produktov skontrolovaných",
          "coverage": "{{coverage}}% pokrytie",
          "productsFlagged": "Produkty s rizikom",
          "productsNeedingReview": "Produkty vyžadujúce rozhodnutie",
          "noRisks": "Zatiaľ neboli zistené žiadne riziká.",
          "noOpenReviews": "Žiadne otvorené rozhodnutia o produktoch.",
          "prioritise": "Uprednostnite tieto produkty na akciu."
        },
        "coverage": {
          "eyebrow": "Stav kontrol katalógu",
          "completeTitle": "Každý aktuálny produkt má uložený výsledok kontroly",
          "incompleteTitle": "{{count}} produktov ešte nemá uložený výsledok",
          "completeDescription": "Každý aktuálny produkt v Shopify má zaznamenanú kontrolu Safety Gate. Nové alebo zmenené produkty naďalej vyžadujú novú kontrolu.",
          "incompleteDescription": "Skontrolujte zostávajúce produkty a uložte výsledok Safety Gate pre aktuálny katalóg.",
          "percent": "{{percent}}% s aktuálnym výsledkom",
          "productsCovered": "Skontrolované produkty",
          "productsCoveredDescription": "Produkty s uloženým výsledkom pre aktuálnu verziu v Shopify.",
          "lastRun": "Posledná kontrola",
          "lastRunResultWithCounts": "Skontrolované {{checked}}, preskočené {{skipped}} nezmenené, vytvorených {{alerts}} položiek na kontrolu, {{errors}} chýb.",
          "lastProductSafe": "Posledná kontrola produktu nenašla pravdepodobnú zhodu so Safety Gate.",
          "lastProductNeedsReview": "Posledná kontrola produktu vytvorila alebo aktualizovala položku na kontrolu.",
          "noRunYet": "Zatiaľ neprebehla žiadna kontrola katalógu ani produktu.",
          "remaining": "Zatiaľ neskontrolované",
          "remainingDescription": "Spustite kontrolu a uložte pre tieto produkty výsledok Safety Gate.",
          "noneRemaining": "Každý aktuálny produkt má uložený výsledok kontroly."
        },
        "bulk": {
          "title": "Skontrolovať katalóg",
          "description": "Prezrite uložené kontroly a spustite nové porovnanie produktov s aktuálnymi záznamami Safety Gate.",
          "checkAllProducts": "Skontrolovať zostávajúce produkty",
          "checkingAll": "Kontrolujeme katalóg..."
        },
        "filters": {
          "all": "Všetky ({{count}})",
          "unprotected": "Neskontrolované alebo zmenené ({{count}})",
          "needsReview": "Možná zhoda na preverenie ({{count}})",
          "safe": "Bez nájdenej zhody ({{count}})"
        },
        "catalogue": {
          "accessibilityLabel": "Tabuľka katalógu produktov",
          "heading": "Katalóg produktov ({{count}})",
          "emptyHeading": "Žiadne produkty",
          "emptyBody": "Nie sú dostupné žiadne produkty na kontrolu.",
          "columns": {
            "product": "Produkt",
            "status": "Stav",
            "checks": "Kontroly",
            "action": "Akcia"
          },
          "searchLabel": "Nájsť produkt",
          "searchPlaceholder": "Hľadajte podľa názvu, SKU, dodávateľa alebo typu",
          "unknownVendor": "Neznámy dodávateľ",
          "noType": "Bez typu",
          "lastChecked": "Naposledy kontrolované {{date}}",
          "totalChecks": "{{count}} celkom",
          "firstCheck": "Spustite prvú kontrolu",
          "status": {
            "safe": "Bez nájdenej zhody",
            "unsafe": "Možná zhoda na preverenie",
            "reviewed": "Skontrolované",
            "notChecked": "Nekontrolované"
          },
          "actions": {
            "checkAgain": "Skontrolovať znova",
            "checkSafety": "Skontrolovať produkt",
            "viewForProduct": "Zobraziť zaznamenaný nález pre {{title}}",
            "checkAgainForProduct": "Znova skontrolovať {{title}}",
            "checkSafetyForProduct": "Skontrolovať bezpečnosť produktu {{title}}"
          }
        },
        "quickActions": {
          "title": "Rýchle akcie"
        },
        "modal": {
          "unknownProduct": "Neznámy produkt",
          "unknown": "Neznáme"
        },
        "admin": {
          "manualReview": "Kontrola na požiadanie",
          "manualReviewDescription": "Vyberte produkt z katalógu a spustite cielenú kontrolu Safety Gate, keď potrebujete okamžitú odpoveď.",
          "checkFailed": "Kontrola zlyhala",
          "productFlagged": "Produkt označený",
          "catalog": "Katalóg",
          "catalogDescription": "Produkty sú zoradené podľa posledných aktualizácií v Shopify, aby bolo možné najprv skontrolovať čerstvé zmeny."
        },
        "toasts": {
          "completed": "Bezpečnostná kontrola je dokončená",
          "flagged": "Našiel sa možný bezpečnostný problém"
        }
      },
      "portal": {
        "title": "Portál Safety Gate",
        "description": "Prístup k oficiálnej databáze Safety Gate na vyhľadávanie nebezpečných produktov a detailných upozornení.",
        "searchDatabase": "Vyhľadať v databáze",
        "searchDescription": "Vyhľadajte nebezpečné produkty v EU Safety Gate",
        "home": "Hlavná stránka Safety Gate",
        "homeDescription": "Prístup k oficiálnemu portálu Európskej komisie"
      },
      "errors": {
        "pageLoadFailed": "Načítanie stránky zlyhalo",
        "unknown": "Niekde nastala chyba",
        "apiError": "Externá bezpečnostná služba je dočasne nedostupná. Skúste to prosím neskôr."
      },
      "evidence": {
        "title": "Auditná stopa",
        "eyebrow": "Auditná stopa",
        "heading": "História rozhodnutí a dôkazov",
        "description": "Skontrolujte zaznamenané rozhodnutia o bezpečnosti produktov, poznámky, rizikový kontext a dôkazy z komunikácie s dodávateľom.",
        "records": "{{count}} záznamov",
        "empty": "Zatiaľ neboli zaznamenané žiadne rozhodnutia o bezpečnosti produktov.",
        "alertNumber": "Safety Gate alert {{number}}",
        "noNotes": "Bez poznámky",
        "filteredRecords": "{{visible}} z {{total}} záznamov",
        "filters": {
          "searchLabel": "Hľadať v auditnej stope",
          "searchPlaceholder": "Produkt, číslo alertu alebo dôkaz",
          "statusLabel": "Stav rozhodnutia",
          "noResults": "Týmto filtrom nezodpovedajú žiadne auditné záznamy.",
          "showMore": "Zobraziť dôkaz",
          "showLess": "Skryť dôkaz",
          "expandForProduct": "Zobraziť celý dôkaz pre {{title}}",
          "collapseForProduct": "Skryť celý dôkaz pre {{title}}"
        },
        "table": {
          "accessibilityLabel": "Tabuľka dôkazov bezpečnosti produktov",
          "product": "Produkt",
          "status": "Stav",
          "decision": "Rozhodnutie",
          "notes": "Poznámky / dôkazy",
          "summary": "Súhrn dôkazu",
          "updated": "Aktualizované",
          "details": "Detail"
        },
        "fullEvidence": "Celý dôkaz"
      },
      "auditReport": {
        "title": "Audit report bezpečnosti",
        "open": "Otvoriť audit report",
        "download": "Stiahnuť CSV",
        "viewHistory": "Zobraziť auditnú stopu",
        "eyebrow": "Záznam pripravený na export",
        "heading": "Nálezy a rozhodnutia",
        "description": "Pred exportom CSV pre tím, dodávateľa alebo audit si pozrite úplný záznam.",
        "summaryLabel": "Súhrn audit reportu",
        "total": "Zaznamenané zistenia",
        "needsReview": "Vyžadujú kontrolu",
        "documented": "Zdokumentované rozhodnutia",
        "generated": "Vygenerované {{date}}",
        "empty": "Zatiaľ neboli zaznamenané žiadne zistenia o bezpečnosti produktov.",
        "tableLabel": "Audit report bezpečnosti",
        "product": "Produkt",
        "status": "Stav",
        "risk": "Závažnosť rizika",
        "decision": "Rozhodnutie",
        "detected": "Zistené",
        "notRecorded": "Nezaznamenané"
      },
      "news": {
        "title": "Novinky",
        "items": {
          "databaseUpdate": {
            "date": "Dec 2025",
            "title": "Aktualizovaná databáza Safety Gate",
            "description": "Databáza Safety Gate sa priebežne aktualizuje o nové upozornenia. Spúšťajte pravidelné kontroly, aby ste ostali v súlade."
          },
          "gpsr": {
            "date": "GPSR 2024",
            "title": "Nariadenie o všeobecnej bezpečnosti výrobkov",
            "description": "Zistite požiadavky GPSR a ako zabezpečiť, že vaše produkty spĺňajú štandardy EÚ."
          }
        }
      },
      "settingsAdmin": {
        "configuration": "Konfigurácia",
        "configurationDescription": "Stránka je zameraná na jedno rozhodnutie obchodníka: aké prísne má byť porovnávanie produktov s upozorneniami Safety Gate.",
        "currentThreshold": "Aktuálny prah",
        "storeSetting": "Nastavenie obchodu",
        "currentThresholdDescription": "Nižšie hodnoty zachytia viac možných zhôd. Vyššie hodnoty znižujú počet falošných poplachov.",
        "environmentDefault": "Predvolená hodnota prostredia",
        "fallback": "Predvolená náhrada",
        "environmentDefaultDescription": "Použije sa vtedy, keď obchod ešte nemá uložený vlastný prah.",
        "matchingStrictness": "Prísnosť porovnávania",
        "monitoringModeEyebrow": "Režim monitoringu",
        "advancedMatchingSettings": "Pokročilé nastavenia zhody",
        "automationStatusEyebrow": "Automatický monitoring",
        "automationStatusTitle": "Safety Gate monitoring pracuje pre tento obchod",
        "automationStatusDescription": "Denné aktualizácie EÚ Safety Gate, zmeny produktov v Shopify a auditné záznamy sa spracúvajú automaticky. Tieto nastavenia slúžia hlavne na doladenie počtu kontrol a notifikácií.",
        "automationStatus": {
          "notStarted": {
            "title": "Úvodný audit katalógu nie je potvrdený",
            "description": "Úvodný import sa ešte nedokončil, preto pokrytie katalógu zatiaľ nie je potvrdené.",
            "badge": "Neoverené"
          },
          "scanning": {
            "title": "Prebieha úvodný audit katalógu",
            "description": "Produkty sa importujú a kontrolujú. Pokrytie katalógu sa potvrdí po dokončení auditu.",
            "badge": "Prebieha"
          },
          "failed": {
            "title": "Úvodný audit katalógu vyžaduje pozornosť",
            "description": "Posledný import alebo audit sa nedokončil. Pred spoliehaním sa na monitoring obnovte pokrytie katalógu.",
            "badge": "Vyžaduje pozornosť"
          },
          "completedNoPlan": {
            "title": "Úvodný audit katalógu je dokončený",
            "description": "Úvodný audit katalógu je hotový. Priebežný automatický monitoring vyžaduje aktívny plán.",
            "badge": "Audit dokončený"
          },
          "active": {
            "title": "Audit katalógu je dokončený",
            "description": "Úvodný audit katalógu sa dokončil a tento obchod má aktívny plán monitoringu.",
            "badge": "Plán aktívny"
          },
          "openCatalog": "Otvoriť pokrytie katalógu"
        },
        "valueEyebrow": "Monitoring katalógu",
        "valueTitle": "Čo ostáva pokryté",
        "valueDescription": "Priebežné monitorovanie porovnáva príslušné produkty v katalógu s novo zverejnenými záznamami Safety Gate.",
        "included": {
          "eyebrow": "Priebežný monitoring",
          "title": "Čo má váš obchod pokryté",
          "description": "Aplikácia nepretržite monitoruje váš katalóg voči Safety Gate alertom, uchováva dôkazy o zhode a upozorní vás, keď produkty vyžadujú kontrolu.",
          "monitoringTitle": "Priebežný EU monitoring",
          "monitoringDescription": "Nové Safety Gate záznamy sa porovnávajú s monitorovanými Shopify produktmi bez manuálneho skenu.",
          "evidenceTitle": "Exportovateľné dôkazy",
          "evidenceDescription": "Vyriešené a zamietnuté rozhodnutia uchovávajú poznámky, dôvody, rizikový kontext a časové značky.",
          "teamTitle": "Postup preverovania",
          "teamDescription": "Prioritná kontrola, správa dodávateľom a filtre pomáhajú tímu rýchlejšie riešiť skutočné rozhodnutia."
        },
        "mode": {
          "broad": "Viac zhôd",
          "balanced": "Vyvážený",
          "strict": "Menej zhôd"
        },
        "status": {
          "running": "Beží",
          "on": "Zapnuté",
          "off": "Vypnuté",
          "dailySafetyGateUpdates": "Denné Safety Gate aktualizácie",
          "shopifyProductUpdates": "Nové/upravené Shopify produkty",
          "auditTrail": "Auditná stopa",
          "emailDigest": "E-mailový súhrn",
          "autoQuarantine": "Prioritná kontrola"
        },
        "strictnessHint": "40-60% znamená širšie skenovanie. 70-85% je prísnejšie a zvyčajne vytvára menej falošných zhôd.",
        "guidance": "Odporúčania",
        "recommendedSetup": "Odporúčané nastavenie",
        "guidanceItems": {
          "broadTitle": "Širšie monitorovanie",
          "broadDescription": "Použite okolo 50%, ak chcete zachytiť viac možných zhôd a neprekáža vám viac manuálneho preverovania.",
          "balancedTitle": "Vyvážený základ",
          "balancedDescription": "Odporúčané pre väčšinu katalógov (65-70%). Zachytáva pravdepodobné riziká a udržiava nízky počet falošných poplachov.",
          "strictTitle": "Prísne porovnávanie",
          "strictDescription": "Použite 80 %+, ak je váš katalóg stabilný a chcete menej manuálnych kontrol."
        },
        "automation": {
          "eyebrow": "Prevádzka v reálnom čase",
          "title": "Bezpečnostná automatizácia",
          "description": "Nastavte prioritnú kontrolu pre vysokorizikové zhody.",
          "autoDraftTitle": "Prioritizovať vážne riziká",
          "autoDraftDescription": "Automaticky označiť produkty na prioritnú kontrolu, ak sa zhodujú so Safety Gate alertmi s vážnym rizikom (prah >= 95%)."
        },
        "notifications": {
          "enabledTitle": "E-mailové bezpečnostné upozornenia",
          "enabledDescription": "Vyberte si okamžité nálezy, týždenný prehľad alebo oba typy e-mailov.",
          "immediateTitle": "Nové nálezy",
          "immediateDescription": "Pošlite mi e-mail hneď, keď produkt vyžaduje kontrolu.",
          "weeklyTitle": "Týždenný prehľad monitoringu",
          "weeklyDescription": "Pondelkový prehľad monitoringu: potvrdí stav bez nových nálezov alebo zhrnie otvorené prípady vyžadujúce pozornosť.",
          "emailLabel": "E-mail pre upozornenia",
          "emailHelp": "Pôvodne sa prevezme zo Shopify. Môžete použiť inú adresu.",
          "languageLabel": "Jazyk e-mailov",
          "invalidEmail": "Pred zapnutím e-mailových upozornení zadajte platnú e-mailovú adresu.",
          "noRecipientHeading": "Upozornenia nemajú nastaveného príjemcu",
          "noRecipientDescription": "E-mailové upozornenia sú zapnuté, ale nie je nastavená e-mailová adresa. Správy sa nedoručia, kým nezadáte e-mail.",
          "useShopifyEmail": "Použiť e-mail zo Shopify ({{email}})"
        },
        "exclusions": {
          "eyebrow": "Pravidlá filtrovania",
          "title": "Pravidlá vylúčenia",
          "description": "Vylúčte konkrétnych dodávateľov alebo typy produktov z kontrol Safety Gate, aby ste znížili falošné zhody.",
          "vendorsTitle": "Vylúčení dodávatelia",
          "vendorsDescription": "Zadajte názov dodávateľa a stlačte Enter alebo čiarku.",
          "vendorsPlaceholder": "Dodávateľ A, Dodávateľ B, ...",
          "typesTitle": "Vylúčené typy produktov",
          "typesDescription": "Zadajte kategóriu alebo typ produktu a stlačte Enter alebo čiarku.",
          "typesPlaceholder": "Darčeková karta, Služba, ..."
        },
        "plans": {
          "eyebrow": "Hodnota predplatného",
          "title": "Možnosti plánov",
          "description": "Funkcie a možnosti zahrnuté v monitorovacom pláne obchodu.",
          "manualTitle": "Bezplatne: manuálne kontroly",
          "manualDescription": "Spúšťajte kontroly po jednom produkte a sledujte posledný stav produktu.",
          "monitorTitle": "Platený plán: denný monitoring a reporty",
          "monitorDescription": "Porovnávajte nové Safety Gate alerty s katalógom, exportujte CSV audit reporty a udržiavajte históriu rozhodnutí.",
          "advancedTitle": "Pokročilé: automatizácia a viacjazyčné postupy",
          "advancedDescription": "Pridajte prioritnú kontrolu, správu dodávateľovi a workflow v jazykoch EÚ."
        },
        "valueItems": {
          "dailyTitle": "Denný monitoring katalógu",
          "dailyDescription": "Nové Safety Gate upozornenia sa kontrolujú voči monitorovaným produktom bez manuálneho skenu.",
          "auditTitle": "Dôkazy pripravené na audit",
          "auditDescription": "Vyriešené a zamietnuté rozhodnutia uchovávajú poznámky, dôvody a históriu kontroly pre exportovateľné reporty.",
          "workflowTitle": "Postup priamo v Shopify",
          "workflowDescription": "Obchodník rieši iba produkty čakajúce na rozhodnutie a potom ich vyrieši, zamietne alebo kontaktuje dodávateľa."
        },
        "saveAll": "Uložiť všetky nastavenia",
        "workspace": "Pracovné prostredie",
        "onDemand": "Na požiadanie"
      },
      "onboarding": {
        "title": "Monitorujte katalóg voči EÚ Safety Gate",
        "subtitle": "Nájdite možné zhody s nebezpečnými produktmi, skontrolujte ich v Shopify a uchovajte dôkazy ku každému rozhodnutiu.",
        "value": {
          "monitor": {
            "title": "Denný monitoring EÚ Safety Gate",
            "description": "Nové Safety Gate upozornenia sa kontrolujú voči vášmu Shopify katalógu."
          },
          "review": {
            "title": "Postup rozhodovania obchodníka",
            "description": "Porovnajte zhodu, zvoľte ďalší krok a udržujte zoznam aktuálny."
          },
          "audit": {
            "title": "Dôkazy pripravené na audit",
            "description": "Vyriešené a zamietnuté rozhodnutia uchovávajú poznámky pre export a komunikáciu s dodávateľom."
          }
        },
        "stepIndicator": "Krok {{current}} z {{total}}",
        "back": "Späť",
        "nextStep": "Ďalší krok",
        "finishButton": "Dokončiť nastavenie a prejsť na prehľad",
        "steps": {
          "sensitivity": {
            "title": "Krok 1: Nastavenie prísnosti zhody",
            "description": "Vyberte, ako tesne sa má produkt zhodovať so záznamom v Safety Gate, aby vyžadoval kontrolu.",
            "label": "Prísnosť zhody",
            "thresholdLabel": "Prah zhody: {{value}}%",
            "broad": "40 % (Široký – viac varovaní)",
            "balanced": "70% (Odporúčaný - Vyvážený)",
            "strict": "90% (Prísny - Menej varovaní)",
            "calibration": {
              "broadTitle": "Režim širokej detekcie",
              "broadDesc": "Vysoká citlivosť. Zachytí aj vzdialenejšie podobnosti. Odporúča sa, ak predávate rizikové kategórie (hračky, elektronika) a chcete maximálne pokrytie, no očakávate viac falošných upozornení.",
              "balancedTitle": "Režim vyváženej detekcie",
              "balancedDesc": "Štandardná citlivosť. Optimalizovaný pomer medzi presnosťou a počtom upozornení. Skenuje názvy, popisy a overuje kľúčové značky a modelové štruktúry.",
              "strictTitle": "Režim prísnej detekcie",
              "strictDesc": "Vysoká presnosť. Filtruje drobné podobnosti. Varovania sa spustia len pri veľmi jasných zhodách názvov značiek/modelov. Minimálna miera falošných upozornení."
            }
          },
          "scan": {
            "title": "Krok 2: Importovať a monitorovať aktuálny katalóg",
            "description": "Importujte aktuálne produkty zo Shopify do Safety Gate monitoringu a potom ich porovnajte s nedávnymi Safety Gate upozorneniami.",
            "label": "Import katalógu",
            "toScan": "Produkty na import do monitoringu: {{count}}",
            "scanning": "Importujeme katalóg a porovnávame produkty so Safety Gate upozorneniami...",
            "complete": "Katalóg je teraz monitorovaný",
            "scanned": "Naskenované produkty: {{count}}",
            "imported": "Produkty importované do monitoringu: {{count}}",
            "monitored": "Produkty porovnané so Safety Gate upozorneniami: {{count}}",
            "alerts": "Vytvorené varovania: {{count}}",
            "startButton": "Importovať a monitorovať aktuálny katalóg"
          },
          "automation": {
            "title": "Krok 3: Automatický monitoring a upozornenia",
            "description": "Nakonfigurujte prioritnú kontrolu rizikových produktov a automatické bezpečnostné pravidlá.",
            "label": "Bezpečnostná automatizácia",
            "webhooks": {
              "title": "Skenovanie v reálnom čase",
              "desc": "Produkty sa automaticky skontrolujú voči EÚ databáze pri každom vytvorení alebo aktualizácii."
            },
            "quarantine": {
              "title": "Prioritizovať vážne riziká",
              "desc": "Automaticky označiť produkty na prioritnú kontrolu, ak vykazujú vážnu zhodu s nebezpečným produktom (skóre >= 95%).",
              "label": "Zapnúť prioritnú kontrolu"
            }
          }
        }
      },
      "uxEnhancements": {
        "complianceRing": {
          "title": "Stav monitorovaného katalógu",
          "subtitle": "Podiel skontrolovaných produktov bez otvorených rozhodnutí",
          "scoreLabel": "Čisté"
        },
        "activityTimeline": {
          "eyebrow": "Auditná stopa",
          "title": "História rozhodnutí a dôkazov",
          "description": "Zaznamenané bezpečnostné kontroly, rozhodnutia k produktom a dôkazy uchované pre auditné reporty.",
          "noActivity": "Zatiaľ žiadne auditné udalosti. Spustite monitoring a začnite budovať dôkazy.",
          "actions": {
            "check": "Produkt skontrolovaný",
            "quarantine": "Produkt označený na kontrolu",
            "resolve": "Rozhodnutie zaznamenané: vyriešené",
            "dismiss": "Rozhodnutie zaznamenané: zamietnuté"
          },
          "details": {
            "checkSafe": "Pri tejto kontrole sa nenašla zhoda.",
            "checkUnsafe": "Produkt vyžaduje kontrolu. Záznam rozhodnutia bol vytvorený.",
            "bulkScanned": "Hromadný sken katalógu bol dokončený.",
            "autoDrafted": "Produkt bol označený na prioritnú kontrolu.",
            "reason": "Dôvod: {{reason}}",
            "noReason": "Dôvod nebol špecifikovaný."
          },
          "types": {
            "automatic": "Systémová udalosť",
            "manual": "Akcia obchodníka",
            "bulk": "Hromadný sken"
          }
        },
        "alerts": {
          "floating": {
            "selectedCount": "{{count}} vybrané upozornenie",
            "selectedCount_few": "{{count}} vybrané upozornenia",
            "selectedCount_plural": "{{count}} vybraných upozornení",
            "resolveSelected": "Vyriešiť vybrané",
            "dismissSelected": "Zamietnuť vybrané"
          },
          "quickFilters": {
            "title": "Rýchle filtre",
            "allAlerts": "Všetky záznamy",
            "allAlertsDesc": "Zobraziť všetky bezpečnostné varovania.",
            "needsReview": "Vyžaduje kontrolu",
            "needsReviewDesc": "Nevyriešené bezpečnostné upozornenia.",
            "highRisk": "Iba vysoké riziko",
            "highRiskDesc": "Závažné úrovne rizika vyžadujúce akciu.",
            "resolved": "Vyriešené / Zamietnuté",
            "resolvedDesc": "Historické upozornenia uchované pre audit."
          }
        }
      }
    }
  } as const;

export default sk;
