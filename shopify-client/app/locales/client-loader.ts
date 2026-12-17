import enTranslation from "./complete/en.json";
import { EU_LANGUAGES } from "./languages";
import { loadCompleteLocale } from "./complete-loader";
import { appFeedbackCopy } from "./app-feedback";

const supported = new Set<string>(EU_LANGUAGES.map(language => language.code));
const pendingBundles = new Map<string, Promise<Record<string, unknown> | null>>();
const firstAuditCopy = {
  en: {
    notify: "Your first full scan is free. You can close Shopify. We’ll email you when the results are ready.",
    exampleTitle: "Example only · How to review a possible match",
    exampleProduct: "USB wall charger",
    exampleEvidence: "The barcode and model match. The notice covers batch B24. Check the batch printed on the charger or packaging before deciding.",
    waitForImport: "Importing your Shopify products. Safety Gate checks start as soon as the import finishes.",
    addProduct: "Add products in Shopify",
  },
  sk: {
    notify: "Prvá kontrola celého katalógu je bezplatná. Shopify môžete zavrieť. Po dokončení vám pošleme výsledok e-mailom.",
    exampleTitle: "Príklad · Ako posúdiť možnú zhodu",
    exampleProduct: "USB nabíjačka do zásuvky",
    exampleEvidence: "Čiarový kód aj model sa zhodujú. Hlásenie sa týka šarže B24. Pred rozhodnutím overte šaržu na nabíjačke alebo na obale.",
    waitForImport: "Importujeme produkty zo Shopify. Hneď potom ich začneme porovnávať s hláseniami Safety Gate.",
    addProduct: "Pridať produkty v Shopify",
  },
};

function deepMerge<T extends Record<string, unknown>>(
  base: T,
  override: Record<string, unknown>,
): T {
  const output: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const existing = output[key];
    output[key] =
      existing &&
      typeof existing === "object" &&
      !Array.isArray(existing) &&
      value &&
      typeof value === "object" &&
      !Array.isArray(value)
        ? deepMerge(
            existing as Record<string, unknown>,
            value as Record<string, unknown>,
          )
        : value;
  }
  return output as T;
}

export const englishResources = {
  en: {
    translation: { ...enTranslation, firstAudit: firstAuditCopy.en, appFeedback: appFeedbackCopy.en } as Record<string, unknown>,
  },
};

export async function loadLocaleBundle(language: string): Promise<Record<string, unknown> | null> {
  const code = language.toLowerCase().split(/[-_]/)[0];
  if (code === "en" || !supported.has(code)) return null;
  if (!pendingBundles.has(code)) {
    const promise = (async () => {
      const [{ localizedResources }, completeCatalog] = await Promise.all([
        import("./index"),
        loadCompleteLocale(code),
      ]);
      const base = (localizedResources[code]?.translation || enTranslation) as Record<string, unknown>;
      const catalog = completeCatalog ? deepMerge(base, completeCatalog) : base;
      return {
        ...catalog,
        ...(code === "sk" ? { firstAudit: firstAuditCopy.sk } : {}),
        appFeedback: appFeedbackCopy[code] ?? appFeedbackCopy.en,
      };
    })().catch(error => {
      pendingBundles.delete(code);
      throw error;
    });
    pendingBundles.set(code, promise);
  }
  return pendingBundles.get(code)!;
}
