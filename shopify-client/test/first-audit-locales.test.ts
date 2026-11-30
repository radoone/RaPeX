import { describe, expect, it } from "vitest";
import { englishResources, loadLocaleBundle } from "../app/locales/client-loader";
import { EU_LANGUAGES } from "../app/locales/languages";

describe("first audit translations", () => {
  it("loads all first audit messages in every supported language", async () => {
    const source = englishResources.en.translation.firstAudit as Record<string, string>;
    for (const { code } of EU_LANGUAGES) {
      const bundle = code === "en" ? englishResources.en.translation : await loadLocaleBundle(code);
      const translations = bundle?.firstAudit as Record<string, string>;
      for (const [key, value] of Object.entries(source)) {
        expect(translations?.[key], `${code}:${key}`).toBeTruthy();
        if (code !== "en") expect(translations[key], `${code}:${key}`).not.toBe(value);
      }
    }
  });
});
