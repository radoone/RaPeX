import { workspaceCopy } from "./workspace";
const en = {
    translation: {
      loadingOverview: "Loading the overview…",
      loadingPage: "Loading page…",
      confirmMatch: "I confirm this is the same product",
      matchConfirmed: "Product match confirmed",
      confirmationHelp: "Confirm the match using a model, barcode, batch number, or other evidence.",
      confirmationNote: "Evidence for confirming the match",
      afterConfirmation: "The finding stays open until you record an action.",
      decisionDestination: "Saved to {{status}}.",
      viewDecisionDestination: "Go to {{status}}",
      manualMonitoring: "Manual monitoring",
      scheduledMonitoring: "Automatic monitoring",
      monitoringScope: "New or changed Safety Gate alerts",
      historicalMonitoringScope: "Historical Safety Gate alerts",
      scanScope: "Scope",
      fullCatalogScope: "Current catalog",
      viewExternalSource: "Open Safety Gate in a new tab",
      copyCaseNumber: "Copy alert number",
      caseNumberCopied: "Alert number copied",
      copyCaseNumberFailed: "Could not copy the alert number.",

      redesign: {
        overview: "Overview",
        potentialMatches: "Potential matches",
        productsScanned: "Products scanned",
        lastScan: "Last scan",
        scanHistory: "Scan history",
        aiSimilarity: "AI similarity",
        review: "Review",
        viewAllMatches: "View all matches",
        matchReview: "Match review",
        safetyGateReference: "Safety Gate reference",
        officialMeasures: "Official measures",
        scans: "Scans",
        scanDate: "Date and time",
        scanType: "Scan type",
        initialScan: "Initial catalog scan",
        noScans: "No scan runs have been recorded yet.",
        notifications: "Email notifications",
        matching: "Matching and exclusions",
        recentScans: "Recent scans",
        runDelta: "Check for new Safety Gate alerts",
        percent: "{{value}}%",
      },
      workspace: workspaceCopy.en,
      settingsOverview: {
        stopRenewal: "Turn off automatic renewal",
        stopRenewalHelp: "The store owner can turn off renewal. Monitoring continues through {{date}}. Your saved results stay available.",
        endsOn: "Renewal is off. Monitoring ends on {{date}}.",
        cancellationPending: "Shopify accepted your request. Refresh this page to see the updated plan.",
        cancelError: {
          ownerRequired: "Ask the store owner to turn off renewal.",
          failed: "We couldn't confirm the change with Shopify. Refresh the page and check your plan.",
        },
        "testAccess": "Owner test access",
        "planUnverified": "Plan unverified",
        "activePlan": "Active Shopify plan",
        "noActivePlan": "No active plan",
        "active": "Active",
        "previousPlan": "Last verified plan: {{plan}}",
        "mondayEmail": "Monday summary",
        "on": "On",
        "off": "Off",
        "recipient": "Sent to {{email}}",
        "editEmail": "Edit email preferences",
        "weeklyHelp": "Sent on Mondays with your monitoring status and open findings.",
        "delivery": {
          "paused": "Delivery is paused until monitoring access is active.",
          "unconfirmed": "Email delivery status is unconfirmed."
        }
      },
      reviewOverview: {
        filters: "Filters",
        current: "Current findings",
        closed: "Closed (resolved or dismissed)",
        open: "Open findings",
        decisions: "Recorded decisions",
        emptyDecisions: "No decisions recorded yet.",
        report: "Findings in this report",
      },
      pendingCoverage: {
        title_one: "{{count}} product is waiting for a check",
        title_plural: "{{count}} products are waiting for a check",
        emptyTitle: "No products to check yet",
        current: "Current results for {{checked}} of {{total}} products.",
        empty: "Products appear here after you add them in Shopify.",
        complete: "Every current Shopify product version has a saved result.",
        automaticOnly: "ZeroRecall is checking these products automatically. No action needed.",
        automaticCount_one: "{{count}} product has an automatic check in the queue.",
        automaticCount_plural: "{{count}} products have automatic checks in the queue.",
        manualHelp: "Check products now if ZeroRecall has no automatic check confirmed.",
        planRequired: "An active Shopify plan is required to check the remaining products.",
        planUnconfirmed: "Automatic checks are unconfirmed for the remaining products. Check your plan status in Monitoring Settings.",
        checkBatch_one: "Check {{count}} product",
        checkBatch_plural: "Check {{count}} products",
        batchResult: "Checks completed: {{checked}}. Failed checks: {{failed}}.",
        filters: "Search and filter",
        pendingTab: "Waiting for a check",
        viewAll: "View all products",
        row: {
          automatic: "Automatic check queued or in progress",
          unconfirmed: "No automatic check confirmed",
          planRequired: "An active Shopify plan is required",
          planUnconfirmed: "Automatic check and plan status unconfirmed",
        },
      },
      findingOverview: {
        matchBasis: "Reason for the match",
        matches: "What matches",
        noConfirmedIdentifiers: "No matching identifiers confirmed.",
        verify: "What to verify",
        missing: "Missing information: {{fields}}.",
        verifyApplicability: "Check that the official alert applies to your product.",
        officialRisk: "Risk in the Safety Gate alert",
        riskUnavailable: "Risk details are unavailable in this saved alert.",
        saveFailed: "The decision could not be saved. Try again.",
      },
      catalogOverview: {
        currentVersionsChecked: "Current versions checked",
        firstResultTitle: "Initial catalog check complete",
        firstResultCount: "Products checked against EU Safety Gate: {{checked}}.",
        firstResultNoMatches: "This check found no new possible matches.",
        activityTitle: "Monitoring activity in the last 30 days",
        activityRuns: "Completed checks",
        activityRecords: "Safety Gate records considered",
        recordsSinceCheck: "New Safety Gate records since the last check",
        activityQuiet: "These runs found no new or updated Safety Gate records to compare.",
        emailEnabled: "Email for new possible matches is on. Checks continue while you’re away.",
        emailDisabled: "Email for new possible matches is off or has no recipient. You can update it in Settings.",
        auditTitle: "Initial catalog check in progress",
        auditBackground: "You can close this page. The check continues in the background. Return to ZeroRecall to see the results when it finishes.",
        resultBoundary: "A Safety Gate check cannot certify product safety.",
        purpose: "ZeroRecall checks your Shopify catalog against <portalLink>EU Safety Gate</portalLink> alerts and shows you which possible matches need review.",
        lastCheck: "Last successful catalog check",
        noCompletedCheck: "No completed catalog check on record",
        initialAudit: "Initial catalog check",
        monitoringRun: "Safety Gate monitoring",
        currentProducts: "Products checked",
        coverage: "{{checked}} of {{total}}",
        reviewNext: "Review next match",
        reviewHelp: "Compare your product with the official alert, then record your decision.",
        coverageHelp: "Some products are new or have changed since their last check. Open the list to see what still needs checking.",
        noActionHelp: "Your current catalog is covered and no possible matches are waiting for your review.",
        refreshStatus: "Refresh monitoring status",
        monitoring: {
          starting: "First automatic check pending",
          enabled: "On · waiting for the next check",
          processing: "Check in progress",
          unknown: "Activity unconfirmed",
          preview: "Development preview",
          paused: "Paused",
          unverified: "Plan verification unavailable",
          failed: "Last check failed",
          delayed: "Check overdue",
        },
        monitoringHelp: {
          processing: "The check is queued or running. Results appear when it completes.",
          unknown: "No completed automatic check is on record. If refreshing this status does not help, contact support.",
          preview: "Scheduled checks require a verified Shopify plan.",
          paused: "Choose an active Shopify plan to resume automatic checks.",
          unverified: "Refresh to verify your Shopify plan. If the status persists, contact support.",
          failed: "Your last successful results are still available. If the next check also fails, contact support.",
          delayed: "The last automatic check was more than 48 hours ago. If the status persists, contact support.",
        },
      },
      responseGuide: {
        title: "Guide: respond to a confirmed match",
        intro: "Confirm the product, model and affected batch with the official notice and your supplier before recording a decision.",
        verify: "Compare identifiers and affected batches against the official notice. A similar image alone does not confirm a match.",
        contain: "If the product is affected, consider pausing its sale while you follow the official notice and your own procedures.",
        contact: "Contact your supplier and determine whether customers or authorities need to be informed. Follow the applicable instructions.",
        record: "Record what you verified, the action taken and relevant dates in the decision note below. Update the decision as new information arrives.",
        source: "Open the official Safety Gate notice",
      },
      monitorEvidence: {
        title: "Monitoring status at report time",
        explanation: "These operational values are a current snapshot; the finding filters below do not change them.",
        initialStatus: "Initial catalog audit",
        imported: "Products imported during initial audit",
        monitorStatus: "Latest monitoring run",
        monitorEnded: "Latest monitoring run ended",
        sourceStatus: "Latest Safety Gate import",
        sourceEnded: "Latest Safety Gate import ended",
        unknown: "Unavailable",
        limit: "Importing a product is not a completed safety check. A failed, incomplete or unavailable run must not be interpreted as no findings.",
        states: { completed: "Completed", scanning: "In progress", queued: "Queued", failed: "Failed", enqueue_failed: "Could not start", SUCCESS: "Completed", FAILURE: "Failed", IN_PROGRESS: "In progress" },
      },
      "billingRedirect": {
        "opening": "Opening Shopify pricing plans...",
        "openPricingPlans": "Open pricing plans"
      },
      "billing": {
        "freeScanAvailableHeading": "Free Initial Catalog Scan Active",
        "freeScanAvailableDescription": "You have 1 free catalog scan available. Run your first audit to check your store's products against the EU Safety Gate database for dangerous non-food products.",
        "upgradeRequiredHeading": "Continue Safety Gate monitoring",
        "upgradeRequiredDescription": "Your free initial scan is complete. Choose a Shopify plan to monitor new Safety Gate alerts and check changed products.",
        "upgradePlanButton": "Upgrade to Pro",
        "managePlanButton": "Manage subscription",
        "planEyebrow": "Plan & Coverage",
        "planTitle": "Subscription & Safety Monitoring",
        "planActiveDescription": "Monitoring is enabled for this Shopify store. Review the latest run and any products that need attention.",
        "planFreeUsedDescription": "Your free initial scan has finished. Choose a plan to start ongoing monitoring and keep exporting the audit trail.",
        "planFreeAvailableDescription": "One free initial Safety Gate catalog scan is available.",
        "statusLabel": "Current Plan",
        "statusActivePro": "ZeroRecall Pro (Active)",
        "statusFreeUsed": "Free Scan Used",
        "statusFreeAvailable": "Free Initial Scan",
        "statusDevelopmentBypass": "Development preview (billing bypassed)",
        "statusUnverified": "Subscription could not be verified",
        "verificationError": "New scans are paused until Shopify billing can be checked. Your existing findings and decisions remain available.",
        "pricingUnavailable": "Shopify pricing is not configured for this app."
      },
      "dashboard": {
        "title": "ZeroRecall",
        "liveScan": {
          "eyebrow": "Automated Safety Audit",
          "heading": "Free catalog safety audit in progress...",
        "description": "Importing your catalog from Shopify and scanning products against 35,000+ records in the official EU Safety Gate (RAPEX) database. Results will appear below momentarily.",
        "progress": "Imported {{imported}} of {{fetched}} products; compared {{scanned}} products with {{alerts}} Safety Gate alerts so far.",
        "importingLabel": "Products imported",
        "checkingLabel": "Products checked",
        "importingNote": "Importing products from Shopify. The total will be known when import finishes.",
        "checkingNote": "Checking the imported catalog against Safety Gate. Progress updates as batches finish.",
        "retryingHeading": "The audit encountered a problem",
        "retrying": "The check hit a problem and will retry. Completed work is retained.",
        "failedHeading": "Catalog audit needs another try",
        "failedDescription": "We could not finish this audit. Your catalog was not marked as fully checked. Start the scan again or contact support if the problem continues.",
          "stepImport": "1. Import products from Shopify",
          "stepScan": "2. Compare with Safety Gate database (35,000+ records)",
          "stepAudit": "3. Prepare GPSR audit trail and compliance status",
          "inProgress": "In progress...",
          "completed": "Done",
          "pending": "Pending"
        },
        "safetyBreakdown": {
          "eyebrow": "Catalog Protection Status",
          "title": "Product Safety Status",
          "description": "Overview of your product catalog verification against European safety lists and the GPSR directive.",
          "protectedLabel": "Checked products without open findings",
          "protectedDesc": "Products whose latest recorded check found no likely match.",
          "actionLabel": "Action Required",
          "actionDesc": "Matches found with EU Safety Gate reports that require review and resolution.",
          "unprotectedLabel": "Not checked yet",
          "unprotectedDesc": "Products with no recorded Safety Gate check.",
          "unprotectedAllCovered": "Every current product has a recorded check result.",
          "reviewAlertsAction": "Review alerts",
          "protectRemainingAction": "Check remaining ({{count}})",
          "scanAllAction": "Run full catalog audit"
        },
        "activeAlertsBanner": {
          "title": "Active safety alerts need attention",
          "content": "Resolve {{count}} active alert to keep affected products available in your store.",
          "content_plural": "Resolve {{count}} active alerts to keep affected products available in your store.",
          "reviewAction": "Review first alert",
          "manualCheckAction": "Manual check"
        },
        "monitorCard": {
          "title": "Monitor product safety at a glance",
          "description": "Track alerts, run catalog checks, and keep regulators satisfied.",
          "reviewAction": "Review alerts"
        },
        "stats": {
          "activeAlerts": "Active alerts",
          "alertsLogged": "Alerts logged",
          "productsChecked": "Products checked",
          "allClear": "All clear",
          "open": "{{count}} open",
          "resolved": "{{count}} resolved",
          "newSetup": "New setup",
          "actionNeeded": "Action needed",
          "autoMonitoring": "Auto monitoring",
          "descriptions": {
            "activeAlerts": "Review these products today to stay compliant.",
            "activeAlertsZero": "All safety issues are resolved.",
            "alertsLogged": "Includes resolved and dismissed alerts for audit trail.",
            "alertsLoggedZero": "No historical alerts. Keep monitoring new products.",
            "productsChecked": "Automatic Shopify events continue to monitor updates.",
            "productsCheckedZero": "Run a bulk check to scan your current catalog."
          }
        },
        "bulkCheck": {
          "title": "Bulk safety check",
          "description": "Scan every product in your store against the Safety Gate database to catch hidden risks.",
          "action": "Check all products",
          "processed": "Processed {{count}}",
          "checked": "Checked {{count}}",
          "alerts": "Alerts {{count}}",
          "errors": "Errors {{count}}",
          "completed": "Completed in {{seconds}} seconds",
          "started": "Started {{date}}",
          "totalProducts": "Total products",
          "alreadyChecked": "Already checked",
          "notYetChecked": "Not yet checked",
          "includeAlreadyChecked": "Include already checked products",
          "willCheckAll": "Will check all {{count}} products",
          "willCheckUnchecked": "Will check {{count}} unchecked products (skip {{skip}} already checked)"
        },
        "recentAlerts": {
          "title": "Recent safety alerts",
          "description": "Investigate the latest matches from Safety Gate before fulfilling orders.",
          "active": "{{count}} active",
          "allResolved": "All resolved",
          "matchCount": "{{count}} match found",
          "matchCount_plural": "{{count}} matches found",
          "emptyState": {
            "heading": "No safety alerts yet",
            "content": "Great news—no products are currently flagged. Keep monitoring to maintain compliance."
          }
        },
        "quickActions": {
          "title": "Quick actions",
          "manualCheck": "Run a manual check",
          "browsePortal": "Browse Safety Gate portal",
          "description": "Regular checks and documentation help demonstrate due diligence to regulators."
        },
        "howItWorks": {
          "title": "How it works",
          "autoMonitoring": {
            "title": "Auto-monitoring",
            "description": "Products are checked against the EU database whenever they are created or updated."
          },
          "alertGeneration": {
            "title": "Alert generation",
            "description": "Matches generate alerts that you can dismiss or resolve to track compliance."
          }
        },
        "setup": {
          "title": "Setup Guide",
          "description": "Get your store ready for EU product safety compliance.",
          "progress": "{{completed}} out of {{total}} steps completed",
          "steps": {
            "step1": {
              "label": "Run your first bulk product check",
              "description": "Click \"Check all products\" to scan your entire catalog against the EU Safety Gate database."
            },
            "step2": {
              "label": "Review any safety alerts",
              "description": "Check the alerts page to review any products that match Safety Gate warnings."
            },
            "step3": {
              "label": "Configure automatic monitoring",
              "description": "Enable automatic checks in Settings to monitor new products automatically."
            }
          }
        },
        "metricsCard": {
          "activeAlertsHeading": "Active Alerts",
          "totalRecorded": "{{count}} total recorded",
          "resolutionHeading": "Resolution Rate",
          "resolved": "{{count}} resolved",
          "resolvedAndDismissed": "{{resolved}} resolved • {{dismissed}} dismissed",
          "productsCheckedHeading": "Products Checked",
          "scans": "Safety Gate scans"
        },
        "bulkResults": {
          "success": "Bulk check completed: {{processed}} processed, {{checked}} checked, {{alertsCreated}} alerts created."
        },
        "admin": {
          "actionNeeded": "Action needed",
          "actionNeededTitle": "{{count}} active alert needs review",
          "actionNeededTitle_plural": "{{count}} active alerts need review",
          "actionNeededDescription": "Review flagged products first so you can decide whether to keep them on sale, dismiss the match, or resolve the alert.",
          "criticalBannerTitle": "{{count}} active alert includes high-risk matches",
          "criticalBannerTitle_plural": "{{count}} active alerts include high-risk matches",
          "criticalBannerDescription": "{{count}} active match is marked high or serious risk. Prioritise these products before new sales continue.",
          "criticalBannerDescription_plural": "{{count}} active matches are marked high or serious risk. Prioritise these products before new sales continue.",
          "warningBannerTitle": "{{count}} active alert needs a merchant decision",
          "warningBannerTitle_plural": "{{count}} active alerts need merchant decisions",
          "warningBannerDescription": "Review these matches, dismiss false positives, or resolve confirmed issues so the queue stays actionable.",
          "storeStatus": "Store status",
          "noActiveAlertsTitle": "No active safety alerts",
          "noActiveAlertsDescription": "Your latest checks do not currently require action. Keep scanning newly added products to maintain coverage.",
          "needsReviewTitle": "Products needing review",
          "activeAlertsDescription": "Products that still need a merchant decision before the queue is clear.",
          "highRiskMatchesTitle": "High-risk matches",
          "highRiskMatchesDescription": "Serious or high-risk Safety Gate matches to review first.",
          "catalogCoverageTitle": "Catalog coverage",
          "catalogCoverageDescription": "Share of catalog already checked against Safety Gate.",
          "checksCompletedTitle": "Checks completed",
        "monitoringRunsTitle": "Monitoring checks",
        "monitoringRunHistoryTitle": "Recent monitoring runs",
        "monitoringRunHistoryEmpty": "No scheduled monitoring runs have been recorded yet.",
        "monitoringRunProgress": "{{products}} products checked · {{alerts}} new alerts",
        "monitoringRunDateUnknown": "Time unavailable",
        "monitoringRunStatus": {
          "queued": "Queued",
          "processing": "In progress",
          "retrying": "Retrying",
          "completed": "Completed",
          "failed": "Failed",
          "enqueue_failed": "Could not start",
          "skipped_unentitled": "Plan inactive",
          "unknown": "Status unavailable"
        },
        "checksCompletedDescription": "Automatic and manual checks that reduce manual catalog review work.",
          "lastMonitoringRunTitle": "Last monitoring run",
          "lastMonitoringRunDescription": "Most recent automatic, manual, or bulk Safety Gate check.",
          "auditRecordsTitle": "Audit records",
          "auditRecordsDescription": "Resolved and dismissed decisions with reasons and internal notes.",
          "auditReady": "Report ready",
          "monitoringStatusEyebrow": "Monitoring status",
          "monitoringStatusNeedsReview": "{{count}} product needs a merchant decision",
          "monitoringStatusNeedsReview_plural": "{{count}} products need merchant decisions",
          "monitoringStatusAllClear": "Catalog monitoring is running",
          "monitoringStatusDescription": "ZeroRecall checks your catalog against new EU Safety Gate updates, highlights products needing review, and keeps evidence for audit reports.",
          "productsMonitored": "Current product versions checked",
          "lastSafetyGateUpdateChecked": "Last Safety Gate update checked",
          "nextAutomaticCheck": "Next automatic check",
          "dailyAtTime": "Daily at 03:47 Europe/Bratislava",
          "dailyAtTimePlanned": "Scheduled (daily at 03:47)",
          "riskInAlert": "Risk described in Safety Gate alert",
          "auditReport": "Audit report",
          "status": {
            "factsLabel": "Current monitoring facts",
            "matchesNeedingReview": "Matches needing review",
            "none": "None",
            "cachedEvidence": "Cached evidence is reused",
            "deltaMonitoring": "Only new Safety Gate alerts are checked",
            "monitoringNotConfirmed": "Monitoring not yet confirmed",
            "scheduledPlanned": "Scheduled run",
            "reviewNeeded": {
              "eyebrow": "Review needed",
              "title": "{{count}} possible match needs review",
              "title_plural": "{{count}} possible matches need review",
              "description": "Potential Safety Gate matches need a merchant decision. Review the matches first; check results for other products remain available in the catalog.",
              "criticalEyebrow": "Urgent review",
              "criticalTitle": "{{count}} possible match with a serious-risk alert needs review",
              "criticalTitle_plural": "{{count}} possible matches with a serious-risk alert need review",
              "criticalDescription": "Review these possible matches before continuing sales. Compare the product and Safety Gate evidence, then record your decision."
            },
            "coverageIncomplete": {
              "eyebrow": "Coverage incomplete",
              "title": "{{count}} product still needs coverage",
              "title_plural": "{{count}} products still need coverage",
              "description": "No Safety Gate matches need review in the {{checked}} monitored products. Finish coverage for all {{total}} current products before confirming the whole catalog."
            },
            "monitoringProblem": {
              "eyebrow": "Monitoring needs attention",
              "title": "Catalog coverage has no recorded monitoring run",
              "description": "Your current products have coverage evidence, but the app cannot confirm when Safety Gate monitoring last completed. Refresh catalog coverage to restore a reliable status.",
              "action": "Refresh catalog coverage"
            },
            "noActionNeeded": {
              "eyebrow": "Current Safety Gate status",
              "title": "No matches waiting for review",
              "description": "No products in your monitored catalog currently match EU Safety Gate alerts. Monitoring continues in the background and only new alerts or changed products need work.",
              "emptyCatalogTitle": "No products to monitor yet",
              "emptyCatalogDescription": "Add products to your Shopify catalog and ZeroRecall will be ready to cover them.",
              "action": "View catalog coverage"
            }
          },
          "protectionEyebrow": "Your monitoring record",
          "protectionTitle": "Review recent checks and merchant decisions.",
          "protectionDescription": "Counts describe results recorded in the app; they are not a product safety certification.",
          "checkChangedProducts": "Check changed products",
          "exportProof": "Export proof",
          "proofGridLabel": "Monitoring activity",
          "coveragePercent": "Catalog with saved checks",
          "productsCoveredShort": "with a recorded check result",
          "decisionsClosed": "Decisions closed",
          "auditHistoryKept": "Audit history kept",
          "automaticChecks": "Automatic checks",
          "daily": "Daily",
          "withReadOnlyShopifyAccess": "Read-only Shopify access",
          "valueProofEyebrow": "Coverage action",
          "valueProofTitle": "What ZeroRecall keeps doing",
          "valueProofDescription": "Show the team that the subscription is not a one-time scan: catalog coverage, checks, decisions, and read-only Shopify access stay active.",
          "valueProofTitleComplete": "Every current product has a recorded check",
          "valueProofTitleIncomplete": "{{count}} products have a recorded check",
          "valueProofDescriptionComplete": "These counts show recorded check activity for the current catalog.",
          "valueProofDescriptionIncomplete": "Run checks for the remaining products to add results to the current catalog record.",
          "finishCoverage": "Finish catalog coverage",
          "valueMetrics": {
            "productsCovered": "Products checked",
            "checksRun": "Checks run",
            "decisionsRecorded": "Decisions recorded",
            "openDecisions": "Open decisions",
            "evidenceRetained": "Decisions with evidence"
          },
          "resolvedRateTitle": "Resolved rate",
          "resolvedRateDescription": "How much of logged alert activity has already been closed.",
          "priorityQueue": "Decision queue",
          "recentAlertsTitle": "Products needing merchant decision",
          "recentAlertsDescription": "Review likely Safety Gate matches, record a decision, and keep evidence for audits.",
          "noAlertsTitle": "No products need review",
          "noAlertsDescription": "There are no open product reviews right now. That is still useful: daily monitoring continues in the background and your evidence stays ready for export.",
          "emptyProofMonitoring": "Daily Safety Gate monitoring is still running.",
          "emptyProofEvidence": "{{count}} closed decisions are retained for audit history.",
          "emptyProofCoverage": "{{count}} products have a recorded check result.",
          "demoAlert": {
            "badge": "Example workflow",
            "sample": "What merchants see when a match appears",
            "title": "Likely Safety Gate match found",
            "description": "The app shows the Shopify product, the Safety Gate record, why it matched, and the action to record.",
            "reason": "Compare brand, model, category, and product photos",
            "action": "Resolve, dismiss, or follow up with the supplier",
            "evidence": "Keep notes and export an audit report"
          },
          "fallbackAlertDescription": "Matched against a Safety Gate alert.",
          "recommendedAction": "Recommended action: review the match and record a decision.",
          "coverage": "Coverage",
          "bulkCheckTitle": "Bulk catalog check",
          "bulkCheckDescription": "Scan unchecked products first, or include the whole catalog when you want a fresh pass.",
          "bulkCheckAllSummary": "This will run a full pass for all {{count}} products.",
          "bulkCheckUncheckedSummary": "This will check {{count}} remaining products and skip {{skip}} already reviewed items.",
          "latestRun": "Latest run",
          "bulkCheckSummary": "Bulk check summary",
          "bulkCheckSummaryDescription": "Keep this summary compact so merchants can confirm outcomes without opening a second screen.",
          "stats": {
            "totalProducts": "Total products",
            "alreadyChecked": "Already checked",
            "stillUnchecked": "Still unchecked",
            "checked": "Checked",
            "skipped": "Skipped",
            "alertsCreated": "Alerts created",
            "errors": "Errors"
          },
          "results": {
            "completed": "Completed",
            "alertCreated": "Alert created",
            "error": "Error",
            "skipped": "Skipped",
            "checked": "Checked"
          },
          "reviewOneProduct": "Check one product",
          "runBulkCheck": "Run bulk check"
        }
      },
      "nav": {
        "dashboard": "Dashboard",
        "safetyAlerts": "Review Queue",
        "manualCheck": "Catalog Coverage",
        "catalogCoverage": "Catalog Coverage",
        "evidence": "Audit Trail",
        "settings": "Settings"
      },
      "settings": {
        "title": "Monitoring Settings",
        "subtitle": "Control how ZeroRecall watches your Shopify catalog.",
        "threshold": {
          "title": "Monitoring mode",
          "howItWorks": "How this works",
          "description": "Choose how many possible Safety Gate matches your team wants to review. Balanced monitoring is recommended for most Shopify catalogs.",
          "currentDefault": "Current environment default",
          "label": "Advanced match threshold (%)",
          "save": "Save",
          "resetToDefault": "Reset to default"
        },
        "monitoring": {
          "title": "Monitoring",
          "automatic": {
            "title": "Automatic checking",
            "description": "Products are automatically checked when created or updated via webhooks.",
            "enabled": "Enabled"
          },
          "manual": {
            "title": "Manual checks",
            "description": "Run on-demand safety checks for any product in your catalog.",
            "goToManualCheck": "Go to Manual Check"
          }
        },
        "navigation": {
          "title": "Navigation",
          "dashboard": "Dashboard",
          "viewAlerts": "View alerts",
          "manualCheck": "Manual check"
        }
      },
      "common": {
        "loading": "Loading...",
        "confirm": "Confirm",
        "cancel": "Cancel",
        "close": "Close",
        "language": "Language",
        "all": "All",
        "unknown": "Unknown"
      },
      "actions": {
        "checkAll": "Check all products",
        "checkNewSafetyGateAlerts": "Check new Safety Gate alerts",
        "checkOneProduct": "Check one product",
        "checkSelectedProduct": "Check selected product",
        "reviewActiveProducts": "Review active products",
        "checking": "Checking...",
        "downloadAuditReport": "Download audit report",
        "auditReport": "Audit report",
        "protectRemainingProducts": "Check {{count}} remaining products",
        "refreshCoverage": "Refresh catalog coverage",
        "viewEvidence": "View decision history",
        "reviewProductsNeedingAction": "Review {{count}} product needing action",
        "reviewProductsNeedingAction_plural": "Review {{count}} products needing action",
        "checkAllProducts": "Check all {{count}} products",
        "checkUnchecked": "Check {{count}} unchecked products",
        "manualCheck": "Check product",
        "settings": "Settings",
        "viewAlerts": "View alerts",
        "reviewAlerts": "Review alerts",
        "reviewOneMatch": "Review 1 match",
        "reviewMultipleMatches": "Review {{count}} matches",
        "openFirstMatch": "Open first match",
        "dashboard": "Dashboard",
        "tryAgain": "Try again",
        "retry": "Retry",
        "previous": "Previous",
        "next": "Next",
        "search": "Search",
        "clear": "Clear",
        "view": "View",
        "viewDetails": "View details",
        "reviewDecision": "Compare products",
        "resolve": "Resolve",
        "recordDecision": "Record decision",
        "reactivate": "Reactivate"
      },
      "resolveActions": {
        "menuLabel": "Resolution actions",
        "actionTaken": "Action taken",
        "noActionNeeded": "No action needed",
        "verifiedSafe": "Historical outcome: product verified safe",
        "removedFromSale": "Removed from sale",
        "modifiedProduct": "Product modified",
        "contactedSupplier": "I contacted the supplier",
        "contactPending": "Waiting for supplier response",
        "falsePositive": "False positive",
        "notMyProduct": "Not my product",
        "other": "Other"
      },
      "dates": {
        "today": "Today",
        "yesterday": "Yesterday",
        "daysAgo": "{{count}} days ago",
        "weeksAgo": "{{count}} weeks ago"
      },
      "status": {
        "allClear": "All clear",
        "needsReview": "Needs review",
        "monitored": "Monitored",
        "runCheck": "Run check",
        "archived": "Archived",
        "resolved": "Resolved",
        "dismissed": "Dismissed",
        "notChecked": "Not checked",
        "safe": "No match found",
        "unsafe": "Needs review",
        "updated": "Updated",
        "flagged": "flagged",
        "protected": "Checked",
        "unprotected": "Not checked",
        "actionRequired": "Action required",
        "scanning": "Scanning in progress"
      },
      "analysis": {
        "modalHeading": "Review Safety Gate match",
        "modalAccessibilityLabel": "Safety Gate match details for {{title}}",
        "reviewLayout": {
          "possibleMatch": "Possible Safety Gate match",
          "compareHeading": "Compare the products",
          "compareHint": "Check the photos, brand, model and category before deciding.",
          "noImage": "No image available",
          "unnamedRecord": "Safety Gate record",
          "reviewPointsHeading": "Points to review",
          "fullEvidence": "Full Safety Gate evidence ({{count}})",
          "decisionHeading": "Record your decision",
          "actionNeeded": "Action needed",
          "readyToRecord": "Ready to record",
          "decisionPrompt": "Choose the review outcome. You can add a note on what you checked.",
          "outcomeLabel": "Review outcome",
          "chooseOutcome": "Choose an outcome",
          "noteLabel": "What did you check? (optional)",
          "noteRequiredLabel": "What did you check? (required)",
          "otherNoteRequired": "Add a note to explain the other outcome.",
          "identifiersHeading": "Side-by-side identifier comparison",
          "identifiers": {
            "field": "Identifier",
            "yourProduct": "Your Shopify product",
            "safetyGate": "Safety Gate alert",
            "result": "Comparison",
            "match": "Match",
            "mismatch": "Discrepancy",
            "notSpecified": "not specified",
            "brand": "Brand",
            "model": "Model",
            "barcode": "Barcode (GTIN/EAN)",
            "batch": "Batch / Lot"
          },
          "groupHelp": {
            "information": "Keep the finding open while you ask your supplier for batch, model, or safety documents.",
            "different": "Close or dismiss the finding because your product is a different model, brand, or batch.",
            "action": "Close the finding after you removed the product from sale or updated it in Shopify.",
            "other": "Record another outcome with a required explanatory note for your audit trail."
          },
          "languageDiffNote": "App interface language ({{appLang}}) and email notification language ({{emailLang}}) are set independently."
        },
        "yourProduct": "Your Shopify product",
        "editInShopify": "Edit Product in Shopify",
        "openProductImage": "Open image for {{title}}",
        "safetyGateMatches": "Safety Gate matches",
        "riskLevel": "Risk level",
        "riskSeverity": "Risk severity",
        "hazardType": "Hazard type",
        "decisionContextTitle": "Recording compliance decisions",
        "decisionContextDesc": "Recording a decision documents that this safety match was reviewed and preserves your audit trail. It does not automatically modify your Shopify product or unpublish it from your store.",
        "riskDescription": "Risk description",
        "legalProvision": "Legal provision",
        "viewOnSafetyGate": "View on Safety Gate",
        "alertNumber": "Alert {{number}}",
        "enlargedSafetyAlert": "Enlarged safety alert image",
        "fields": {
          "accessibilityLabel": "Alert matching details table",
          "field": "Field",
          "value": "Value",
          "productName": "Product name",
          "brand": "Brand",
          "model": "Model",
          "category": "Category",
          "notifyingCountry": "Notifying country",
          "origin": "Origin",
          "alertDate": "Alert date",
          "productDescription": "Product description"
        },
        "withImage": "Checked with images",
        "textOnly": "Text-only check",
        "noIssuesFound": "No Safety Issues Found",
        "potentialRisk": "Potential Safety Risk",
        "seriousRisk": "Serious {{category}} risk",
        "decisionRecorded": "Decision recorded",
        "checkedAt": "Checked: {{date}}",
        "productImagesUsed": "Product images: {{used}} / {{provided}}",
        "alertImagesUsed": "Alert images compared: {{count}}",
        "candidateAlerts": "Candidate alerts: {{count}}",
        "overallMatch": "Overall match",
        "imageMatch": "Image match",
        "overallMatchShort": "{{count}}% overall",
        "imageMatchShort": "{{count}}% image",
        "scoreHelper": "Overall match is the final review score. Image match reflects packaging similarity only.",
        "whyThisMatched": "Why this matched",
        "originalReason": "View the original AI explanation",
        "imageDominated": "This match was scored with image-first weighting, so visual packaging similarity carried more weight than text mismatch.",
        "matchesHint": "Start with the top match card below and confirm visual packaging first, then model and brand details.",
        "primaryRiskFocus": "Primary risk focus: {{category}} at {{level}} level. Confirm this first before deciding.",
        "summary": {
          "matchType": "Match type",
          "likelySafetyGateMatch": "Likely Safety Gate match",
          "noLikelyMatch": "No likely match",
          "overallMatch": "Overall score",
          "confidence": "Confidence",
          "confidenceUnknown": "Confidence unknown",
          "highConfidence": "High confidence",
          "likelyMatch": "Likely match",
          "reviewRecommended": "Review recommended",
          "nextStep": "Next step",
          "decisionRequired": "Decision required",
          "decisionRecorded": "Decision recorded"
        },
        "sections": {
          "whatHappened": "What happened?",
          "whatHappenedRisk": "This Shopify product looks like a product already reported in Safety Gate.",
          "whatHappenedSafe": "The latest check did not find a likely Safety Gate match.",
          "whatHappenedReviewed": "This match has already been reviewed and recorded.",
          "whyMatched": "Why it matched",
          "whatToDo": "What should I do?"
        },
        "merchantRecommendation": {
          "active": "Compare the product and Safety Gate images, confirm the brand or model, then record the action your store will take.",
          "safe": "No store action is required now. Re-check if the product, packaging, images, or supplier changes.",
          "reviewed": "This finding is closed. Verify the recorded outcome and evidence before reactivating it."
        },
        "supplierFollowUp": {
          "copy": "Copy supplier follow-up",
          "template": "Hi, we are reviewing {{product}} because it may match Safety Gate alert {{alert}} (risk: {{risk}}). Please confirm whether this is the same model/batch, provide product safety documentation, and explain any differences. Match reason: {{reason}}"
        },
        "technicalDetails": {
          "title": "Technical match details",
          "description": "Scores and retrieval counts are kept here for deeper review. Start with product photos, brand, model, and the recommended action above.",
          "show": "Show details",
          "hide": "Hide details"
        },
        "audit": {
          "noteLabel": "Audit note",
          "notePlaceholder": "Add what you checked, supplier evidence, or why this was dismissed.",
          "existingNotes": "Audit notes"
        },
        "focus": {
          "criticalTitle": "Action required now",
          "criticalLead": "This product has a high-confidence match. Record a decision only after review.",
          "criticalStepCompare": "Compare your product photo with the first Safety Gate match below.",
          "criticalStepDecide": "Choose an outcome in the Record decision menu based on your review.",
          "criticalStepDocument": "Add internal notes for traceability and supplier follow-up.",
          "safeTitle": "No urgent action needed",
          "safeLead": "Current result is safe. Keep monitoring product updates.",
          "safeStepMonitor": "Keep this product in automatic monitoring.",
          "safeStepRecheck": "Run a new check if images, packaging, or supplier change.",
          "safeStepClose": "Close this detail and continue with other active alerts.",
          "reviewedTitle": "Review already completed",
          "reviewedLead": "This alert is not active. Keep records clear for audits.",
          "recordedOutcome": "Recorded outcome: {{outcome}}",
          "reviewedStepAudit": "Verify the selected resolution and notes.",
          "reviewedStepReactivate": "Reactivate only if new product evidence appears."
        }
      },
      "pagination": {
        "pageOf": "Page {{current}} of {{total}} ({{count}} alerts)"
      },
      "alerts": {
        "title": "Review Queue",
        "subtitle": "Review products needing a decision.",
        "breadcrumbs": {
          "dashboard": "Dashboard",
          "current": "Review queue"
        },
        "meta": {
          "active": "{{count}} to review",
          "total": "{{count}} total"
        },
        "metrics": {
          "activeHeading": "Active Alerts",
          "totalRecorded": "{{count}} total recorded",
          "resolutionHeading": "Resolution Rate",
          "resolved": "{{count}} resolved",
          "resolvedAndDismissed": "{{resolved}} resolved • {{dismissed}} dismissed",
          "dismissedHeading": "Dismissed",
          "archived": "Archived",
          "dismissedDescriptionZero": "No dismissed alerts yet",
          "dismissedDescription": "Keep notes for audit"
        },
        "pagination": {
          "previous": "Previous",
          "next": "Next"
        },
        "checklist": {
          "title": "Response checklist",
          "items": [
            "Prioritise active alerts",
            "Document remediation steps",
            "Verify before dismissing"
          ]
        },
        "table": {
          "accessibilityLabel": "Safety alerts table",
          "tabs": {
            "all": "All",
            "active": "Needs review",
            "resolved": "Resolved",
            "dismissed": "Dismissed"
          },
          "searchLabel": "Search alerts",
          "searchPlaceholder": "Search by product name...",
          "sort": "Sort",
          "sortBy": "Sort by",
          "sortOptions": {
            "created": "Date detected",
            "risk": "Risk level",
            "name": "Product name"
          },
          "order": "Order",
          "orderOptions": {
            "desc": "Newest first",
            "asc": "Oldest first"
          },
          "headers": {
            "product": "Product",
            "status": "Status",
            "risk": "Risk",
            "detected": "Detected",
            "actions": "Actions"
          },
          "empty": "No alerts matching your filters",
          "emptyAllClearTitle": "No possible matches are waiting for review.",
          "emptyAllClearBody": "There are no open merchant decisions right now. Daily monitoring is still running and closed decisions stay in the audit trail.",
          "emptyFilteredTitle": "No review items match these filters",
          "emptyFilteredBody": "Adjust the filters or search another product. Your active queue may still be clear.",
          "thumbnailLabel": "{{title}} thumbnail",
          "selectedCount": "{{count}} selected",
          "similarityTooltip": "Similarity score: {{score}}%",
          "selectAll": "Select all visible findings",
          "selectProduct": "Select finding for {{title}}",
          "reviewProduct": "Review decision for {{title}}",
          "viewProduct": "View recorded finding for {{title}}"
        },
        "admin": {
          "actionNeeded": "Action needed",
          "actionNeededTitle": "{{count}} active alert still needs a decision",
          "actionNeededTitle_plural": "{{count}} active alerts still need a decision",
          "actionNeededDescription": "Review matches, dismiss false positives, or resolve confirmed risks so the alert queue stays actionable.",
          "criticalBannerTitle": "{{count}} high-risk match needs review",
          "criticalBannerTitle_plural": "{{count}} high-risk matches need review",
          "criticalBannerDescription": "{{count}} active match is marked high or serious risk in Safety Gate. Resolve those matches first.",
          "criticalBannerDescription_plural": "{{count}} active matches are marked high or serious risk in Safety Gate. Resolve those matches first.",
          "warningBannerTitle": "{{count}} active alert still needs review",
          "warningBannerTitle_plural": "{{count}} active alerts still need review",
          "warningBannerDescription": "Use this queue for real decisions only: resolve confirmed risks and dismiss false positives quickly.",
          "queue": "Product decision queue",
          "queueDescription": "Confirm likely matches, dismiss false positives, or record what action was taken."
        },
        "toasts": {
          "updated": "Alert updated"
        }
      },
      "manualCheck": {
        "title": "Catalog coverage",
        "subtitle": "Protect the rest of your catalog, refresh monitoring, or check one selected product.",
        "breadcrumbs": {
          "dashboard": "Dashboard",
          "current": "Catalog coverage"
        },
        "badges": {
          "flagged": "{{count}} flagged",
          "needsReview": "{{count}} need review",
          "checks": "{{count}} checks"
        },
        "banners": {
          "failedHeading": "Check failed",
          "alertHeading": "Safety alert created",
          "alertDescription": "A potential safety issue was found for this product.",
          "textOnlyHeading": "Image comparison was not available",
          "textOnlyDescription": "This result used text fields only. If the product relies on visual differences, review the match more carefully."
        },
        "overview": {
          "title": "Checks overview",
          "productsInScope": "Products in scope",
          "productsDescription": "Latest products from your store.",
          "manualCompleted": "Manual checks completed",
          "manualCompletedDescription": "{{checked}} of {{total}} products checked",
          "coverage": "{{coverage}}% coverage",
          "productsFlagged": "Products flagged",
          "productsNeedingReview": "Products needing review",
          "noRisks": "No risks detected yet.",
          "noOpenReviews": "No open product decisions.",
          "prioritise": "Prioritise these products for action."
        },
        "coverage": {
          "eyebrow": "Catalog check status",
          "completeTitle": "Every current product has a saved check result",
          "incompleteTitle": "{{count}} products have no saved check yet",
          "completeDescription": "Every current Shopify product has a recorded Safety Gate check. New or changed products still need a fresh check.",
          "incompleteDescription": "Check the remaining products to save a Safety Gate result for the current catalog.",
          "percent": "{{percent}}% with a current check",
          "productsCovered": "Products checked",
          "productsCoveredDescription": "Products with a saved result for their current Shopify version.",
          "lastRun": "Last check",
          "lastRunResultWithCounts": "Checked {{checked}}, skipped {{skipped}} unchanged, created {{alerts}} review items, {{errors}} errors.",
          "lastProductSafe": "Latest product check found no likely Safety Gate match.",
          "lastProductNeedsReview": "Latest product check created or updated a review item.",
          "noRunYet": "No catalog or product check has run yet.",
          "remaining": "Not checked yet",
          "remainingDescription": "Run a check to save a Safety Gate result for these products.",
          "noneRemaining": "Every current product has a saved check result."
        },
        "bulk": {
          "title": "Check your catalog",
          "description": "Review saved checks and run a fresh Safety Gate comparison for products in your current catalog.",
          "checkAllProducts": "Check remaining products",
          "checkingAll": "Checking catalog..."
        },
        "filters": {
          "all": "All ({{count}})",
          "unprotected": "Unchecked or changed ({{count}})",
          "needsReview": "Possible match ({{count}})",
          "safe": "No match found ({{count}})"
        },
        "catalogue": {
          "accessibilityLabel": "Product catalogue table",
          "heading": "Product Catalogue ({{count}})",
          "emptyHeading": "No products found",
          "emptyBody": "No products are available for checking.",
          "columns": {
            "product": "Product",
            "status": "Status",
            "checks": "Checks",
            "action": "Action"
          },
          "searchLabel": "Find product",
          "searchPlaceholder": "Search products by title, SKU, vendor, or type",
          "unknownVendor": "Unknown vendor",
          "noType": "No type",
          "lastChecked": "Last checked {{date}}",
          "totalChecks": "{{count}} total",
          "firstCheck": "Run your first check",
          "status": {
            "safe": "No match found",
            "unsafe": "Needs review",
            "reviewed": "Reviewed",
            "notChecked": "Not checked"
          },
          "actions": {
            "checkAgain": "Check again",
            "checkSafety": "Check product",
            "viewForProduct": "View recorded finding for {{title}}",
            "checkAgainForProduct": "Check {{title}} again",
            "checkSafetyForProduct": "Check safety for {{title}}"
          }
        },
        "quickActions": {
          "title": "Quick Actions"
        },
        "modal": {
          "unknownProduct": "Unknown Product",
          "unknown": "Unknown"
        },
        "admin": {
          "manualReview": "On-demand review",
          "manualReviewDescription": "Pick any product from your catalog and run a targeted Safety Gate check when you need an immediate answer.",
          "checkFailed": "Check failed",
          "productFlagged": "Product flagged",
          "catalog": "Catalog",
          "catalogDescription": "Products are sorted by latest Shopify updates so merchants can re-check recent changes first."
        },
        "toasts": {
          "completed": "Safety check completed",
          "flagged": "Potential safety issue found"
        }
      },
      "portal": {
        "title": "Safety Gate Portal",
        "description": "Access the official European Safety Gate database to search for dangerous products and view detailed safety alerts.",
        "searchDatabase": "Search Database",
        "searchDescription": "Search the EU Safety Gate for dangerous products",
        "home": "Safety Gate Home",
        "homeDescription": "Access the official European Commission portal"
      },
      "errors": {
        "pageLoadFailed": "Page load failed",
        "unknown": "Something went wrong",
        "apiError": "External safety service is temporarily unavailable. Please try again later."
      },
      "evidence": {
        "title": "Audit Trail",
        "eyebrow": "Audit trail",
        "heading": "Decision and evidence history",
        "description": "Review recorded product safety decisions, notes, risk context, and supplier follow-up evidence.",
        "records": "{{count}} records",
        "empty": "No product safety decisions have been recorded yet.",
        "alertNumber": "Safety Gate alert {{number}}",
        "noNotes": "No note recorded",
        "filteredRecords": "{{visible}} of {{total}} records",
        "filters": {
          "searchLabel": "Search audit trail",
          "searchPlaceholder": "Search product, alert number, or evidence",
          "statusLabel": "Decision status",
          "noResults": "No audit records match these filters.",
          "showMore": "Show evidence",
          "showLess": "Hide evidence",
          "expandForProduct": "Show full evidence for {{title}}",
          "collapseForProduct": "Hide full evidence for {{title}}"
        },
        "table": {
          "accessibilityLabel": "Product safety evidence table",
          "product": "Product",
          "status": "Status",
          "decision": "Decision",
          "notes": "Notes / evidence",
          "summary": "Evidence summary",
          "updated": "Updated",
          "details": "Details"
        },
        "fullEvidence": "Full evidence"
      },
      "auditReport": {
        "title": "Safety audit report",
        "open": "Open audit report",
        "download": "Download CSV",
        "viewHistory": "View audit trail",
        "eyebrow": "Export-ready record",
        "heading": "Findings and decisions",
        "description": "Review the complete record before exporting a CSV for your team, supplier, or audit.",
        "summaryLabel": "Audit report summary",
        "total": "Recorded findings",
        "needsReview": "Need review",
        "documented": "Decisions documented",
        "generated": "Generated {{date}}",
        "empty": "No product safety findings have been recorded yet.",
        "tableLabel": "Safety audit report",
        "product": "Product",
        "status": "Status",
        "risk": "Risk severity",
        "decision": "Decision",
        "detected": "Detected",
        "notRecorded": "Not recorded"
      },
      "news": {
        "title": "News",
        "items": {
          "databaseUpdate": {
            "date": "Dec 2025",
            "title": "EU Safety Gate Database Updated",
            "description": "The Safety Gate database is continuously updated with new product alerts. Run regular checks to stay compliant."
          },
          "gpsr": {
            "date": "GPSR 2024",
            "title": "General Product Safety Regulation",
            "description": "Learn about GPSR requirements and how to ensure your products meet EU safety standards."
          }
        }
      },
      "settingsAdmin": {
        "configuration": "Configuration",
        "configurationDescription": "Keep the page focused on one merchant decision: how strict the checker should be when comparing products to Safety Gate alerts.",
        "currentThreshold": "Current threshold",
        "storeSetting": "Store setting",
        "currentThresholdDescription": "Lower values catch more possible matches. Higher values reduce false positives.",
        "environmentDefault": "Environment default",
        "fallback": "Fallback",
        "environmentDefaultDescription": "Used when the shop has no custom threshold saved yet.",
        "matchingStrictness": "Matching strictness",
        "monitoringModeEyebrow": "Monitoring mode",
        "advancedMatchingSettings": "Advanced matching settings",
        "automationStatusEyebrow": "Automatic monitoring",
        "automationStatusTitle": "Safety Gate monitoring is working for this store",
        "automationStatusDescription": "Daily EU Safety Gate updates, Shopify product changes, and audit records are handled automatically. Use these settings only to tune review volume and notifications.",
        "automationStatus": {
          "notStarted": {
            "title": "Catalog audit not confirmed",
            "description": "The initial import has not completed, so catalog coverage is not confirmed yet.",
            "badge": "Not verified"
          },
          "scanning": {
            "title": "Initial catalog audit in progress",
            "description": "Products are being imported and checked. Catalog coverage will be confirmed after the audit finishes.",
            "badge": "In progress"
          },
          "failed": {
            "title": "Initial catalog audit needs attention",
            "description": "The last import or audit did not complete. Retry catalog coverage before relying on monitoring status.",
            "badge": "Needs attention"
          },
          "completedNoPlan": {
            "title": "Initial catalog audit completed",
            "description": "The initial catalog audit is complete. Ongoing automatic monitoring requires an active plan.",
            "badge": "Audit complete"
          },
          "active": {
            "title": "Catalog audit completed",
            "description": "The initial catalog audit completed and this store has an active monitoring plan.",
            "badge": "Plan active"
          },
          "openCatalog": "Open catalog coverage"
        },
        "valueEyebrow": "Catalog monitoring",
        "valueTitle": "What stays covered",
        "valueDescription": "Ongoing monitoring compares eligible catalog products with newly published Safety Gate records.",
        "included": {
          "eyebrow": "Ongoing monitoring",
          "title": "What your store keeps covered",
          "description": "The app continuously monitors your catalog against Safety Gate alerts, preserves compliance evidence, and alerts you when products need review.",
          "monitoringTitle": "Ongoing EU monitoring",
          "monitoringDescription": "New Safety Gate records are compared with monitored Shopify products without a manual scan.",
          "evidenceTitle": "Exportable proof",
          "evidenceDescription": "Resolved and dismissed decisions keep notes, reasons, risk context, and timestamps.",
          "teamTitle": "Review workflow",
          "teamDescription": "Priority review, supplier documentation, and filters help your team handle real decisions faster."
        },
        "mode": {
          "broad": "More matches",
          "balanced": "Balanced",
          "strict": "Fewer matches"
        },
        "status": {
          "running": "Running",
          "on": "On",
          "off": "Off",
          "dailySafetyGateUpdates": "Daily Safety Gate updates",
          "shopifyProductUpdates": "New/updated Shopify products",
          "auditTrail": "Audit trail",
          "emailDigest": "Email digest",
          "autoQuarantine": "Priority review"
        },
        "strictnessHint": "40-60% is broader scanning. 70-85% is stricter and usually produces fewer false positives.",
        "guidance": "Guidance",
        "recommendedSetup": "Recommended setup",
        "guidanceItems": {
          "broadTitle": "Broad monitoring",
          "broadDescription": "Use around 50% when you prefer catching more possible matches and are comfortable reviewing more alerts.",
          "balancedTitle": "Balanced default",
          "balancedDescription": "Recommended for most catalogs (65-70%). Catches likely risks while keeping false alerts low.",
          "strictTitle": "Strict matching",
          "strictDescription": "Use 80%+ when your catalog is stable and you want fewer manual reviews."
        },
        "automation": {
          "eyebrow": "Real-time operations",
          "title": "Safety automation",
          "description": "Configure priority review for high-risk matches.",
          "autoDraftTitle": "Prioritize serious risks",
          "autoDraftDescription": "Automatically mark products for priority review when they match Safety Gate alerts with serious risk (threshold >= 95%)."
        },
        "notifications": {
          "enabledTitle": "Email safety alerts",
          "enabledDescription": "Choose whether you receive urgent findings, a weekly summary, or both.",
          "immediateTitle": "New findings",
          "immediateDescription": "Email me as soon as a product needs review.",
          "weeklyTitle": "Weekly monitoring summary",
          "weeklyDescription": "Monday monitoring summary: confirms when no new findings occurred, or summarizes open cases needing review.",
          "emailLabel": "Notification email",
          "emailHelp": "Initially taken from Shopify. You can use a different address.",
          "languageLabel": "Email language",
          "invalidEmail": "Enter a valid email address before enabling email notifications.",
          "noRecipientHeading": "No email recipient configured",
          "noRecipientDescription": "Email notifications are enabled, but no address is specified. No messages will be delivered until an email is entered.",
          "useShopifyEmail": "Use store contact email ({{email}})"
        },
        "exclusions": {
          "eyebrow": "Filtering rules",
          "title": "Exclusion rules",
          "description": "Exclude specific vendors or product categories from Safety Gate checks to reduce false positives.",
          "vendorsTitle": "Excluded vendors",
          "vendorsDescription": "Type a vendor name and press Enter or comma to add it.",
          "vendorsPlaceholder": "Vendor A, Vendor B, ...",
          "typesTitle": "Excluded product types",
          "typesDescription": "Type a product category or type and press Enter or comma to add it.",
          "typesPlaceholder": "Gift Card, Service, ..."
        },
        "plans": {
          "eyebrow": "Subscription value",
          "title": "Plan capabilities",
          "description": "Features and capabilities included in your store monitoring plan.",
          "manualTitle": "Free: manual checks",
          "manualDescription": "Run checks one product at a time and see the latest product status.",
          "monitorTitle": "Paid: daily monitoring and reports",
          "monitorDescription": "Monitor new Safety Gate alerts against the catalog, export CSV audit reports, and keep a decision trail.",
          "advancedTitle": "Advanced: automation and multilingual workflows",
          "advancedDescription": "Add priority review, supplier follow-up, and EU language workflows."
        },
        "valueItems": {
          "dailyTitle": "Daily catalog monitoring",
          "dailyDescription": "New Safety Gate alerts are checked against monitored products without the merchant starting a manual scan.",
          "auditTitle": "Audit-ready evidence",
          "auditDescription": "Resolved and dismissed decisions keep notes, reasons, and review history for exportable reports.",
          "workflowTitle": "Shopify-native review workflow",
          "workflowDescription": "Merchants review only products needing a decision, then resolve, dismiss, or follow up with suppliers."
        },
        "saveAll": "Save all settings",
        "workspace": "Workspace",
        "onDemand": "On demand"
      },
      "onboarding": {
        "title": "Monitor your catalog against EU Safety Gate",
        "subtitle": "Find possible dangerous-product matches, review them in Shopify, and keep audit evidence for every decision.",
        "value": {
          "monitor": {
            "title": "Daily EU Safety Gate monitoring",
            "description": "New Safety Gate alerts are checked against your Shopify catalog."
          },
          "review": {
            "title": "Merchant decision workflow",
            "description": "Compare the match, decide what to do, and keep the queue actionable."
          },
          "audit": {
            "title": "Audit-ready evidence",
            "description": "Resolved and dismissed decisions keep notes for exports and supplier follow-up."
          }
        },
        "stepIndicator": "Step {{current}} of {{total}}",
        "back": "Back",
        "nextStep": "Next Step",
        "finishButton": "Finish Setup & Go to Dashboard",
        "steps": {
          "sensitivity": {
            "title": "Step 1: Set match strictness",
            "description": "Choose how closely a product should match a Safety Gate record before it needs review.",
            "label": "Match strictness",
            "thresholdLabel": "Match threshold: {{value}}%",
            "broad": "40% (Broad - More warnings)",
            "balanced": "70% (Recommended - Balanced)",
            "strict": "90% (Strict - Fewer warnings)",
            "calibration": {
              "broadTitle": "Broad Detection Mode",
              "broadDesc": "High sensitivity. Catches loosely related matches. Recommended if you sell high-risk product categories (toys, electronics) and want complete coverage, but expect some false positives.",
              "balancedTitle": "Balanced Detection Mode",
              "balancedDesc": "Standard sensitivity. Optimized balance between precision and alert volume. Scans titles, descriptions, and matches key brands and model structures.",
              "strictTitle": "Strict Detection Mode",
              "strictDesc": "High precision. Filters out minor similarities. Alerts will trigger only for very clear brand/model name matches. Low rate of false alerts."
            }
          },
          "scan": {
            "title": "Step 2: Import and monitor current catalog",
            "description": "Import your current Shopify products into Safety Gate monitoring, then compare the catalog with recent Safety Gate alerts.",
            "label": "Catalog import",
            "toScan": "Products to import for monitoring: {{count}}",
            "scanning": "Importing catalog and comparing products with Safety Gate alerts...",
            "complete": "Catalog is now monitored",
            "scanned": "Products Scanned: {{count}}",
            "imported": "Products imported for monitoring: {{count}}",
            "monitored": "Products compared with Safety Gate alerts: {{count}}",
            "alerts": "Risk Alerts Created: {{count}}",
            "startButton": "Import and monitor current catalog"
          },
          "automation": {
            "title": "Step 3: Auto-Monitoring & Alerts",
            "description": "Configure priority review and automatic safety rules for your store.",
            "label": "Safety Automation",
            "webhooks": {
              "title": "Real-time Webhook Scanning",
              "desc": "Products are automatically checked against the EU database whenever created or updated."
            },
            "quarantine": {
            "title": "Prioritize Serious Risks",
            "desc": "Automatically mark products for priority review when they match Safety Gate alerts with serious risk (threshold >= 95%).",
            "label": "Enable priority review"
            }
          }
        }
      },
      "uxEnhancements": {
        "complianceRing": {
          "title": "Monitored catalog health",
          "subtitle": "Share of checked products without open review items",
          "scoreLabel": "Clear"
        },
        "activityTimeline": {
          "eyebrow": "Audit trail",
          "title": "Decision and evidence history",
          "description": "Recorded safety checks, product decisions, and evidence kept for audit reports.",
          "noActivity": "No audit events yet. Run monitoring to start building evidence.",
          "actions": {
            "check": "Product checked",
            "quarantine": "Product marked for review",
            "resolve": "Decision recorded: resolved",
            "dismiss": "Decision recorded: dismissed"
          },
          "details": {
            "checkSafe": "No match was found in this check.",
            "checkUnsafe": "Product needs review. Decision record created.",
            "bulkScanned": "Bulk catalog scan completed.",
            "autoDrafted": "Product marked for priority review.",
            "reason": "Reason: {{reason}}",
            "noReason": "No reason specified."
          },
          "types": {
            "automatic": "System Event",
            "manual": "Merchant Event",
            "bulk": "Bulk Event"
          }
        },
        "alerts": {
          "floating": {
            "selectedCount": "{{count}} selected alert",
            "selectedCount_plural": "{{count}} selected alerts",
            "resolveSelected": "Resolve Selected",
            "dismissSelected": "Dismiss Selected"
          },
          "quickFilters": {
            "title": "Quick Filters",
            "allAlerts": "All records",
            "allAlertsDesc": "Show all safety warnings in catalog.",
            "needsReview": "Needs Review",
            "needsReviewDesc": "Pending safety alerts.",
            "highRisk": "High Risk Only",
            "highRiskDesc": "Serious risk levels requiring action.",
            "resolved": "Resolved / Dismissed",
            "resolvedDesc": "Past alerts kept for auditing."
          }
        }
      }
    }
  } as const;

export default en;
