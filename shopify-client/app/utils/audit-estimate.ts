// Initial ranges are deliberately broad. On 14 dev installs, import (including
// queueing) took 5–33 seconds. Photo-heavy catalogs can take substantially longer.
export function estimateAuditSeconds(
  phase: string | null, total: number, done: number, elapsed: number | null, retrying: boolean,
): [number, number] | null {
  if (retrying || !phase || total <= 0 || done >= total ||
      elapsed === null || !Number.isFinite(elapsed) || elapsed < 0) return null;
  if (phase === "import") {
    const pages = Math.ceil(total / 100);
    const upper = 45 * pages;
    if (elapsed >= upper) return null;
    return [Math.max(5, 5 * pages - elapsed), Math.max(10, upper - elapsed)];
  }
  if (phase !== "monitor" || done < 3 || elapsed < 10) return null;
  const seconds = elapsed / done * (total - done);
  return [Math.max(5, seconds * 0.6), Math.max(10, seconds * 1.6)];
}

const remaining: Record<string, string> = {
  en: "Estimated time left", sk: "Odhadovaný zostávajúci čas", cs: "Odhad zbývajícího času",
  de: "Geschätzte Restzeit", fr: "Temps restant estimé", es: "Tiempo restante estimado",
  it: "Tempo residuo stimato", pt: "Tempo restante estimado", nl: "Geschatte resterende tijd",
  pl: "Szacowany pozostały czas", hu: "Becsült hátralévő idő", ro: "Timp rămas estimat",
  bg: "Приблизително оставащо време", da: "Anslået resterende tid", el: "Εκτιμώμενος χρόνος που απομένει",
  et: "Hinnanguline järelejäänud aeg", fi: "Arvioitu jäljellä oleva aika", ga: "Am measta fágtha",
  hr: "Procijenjeno preostalo vrijeme", lt: "Numatomas likęs laikas", lv: "Aptuvenais atlikušais laiks",
  mt: "Ħin stmat li fadal", sl: "Predvideni preostali čas", sv: "Beräknad återstående tid",
};

export function auditEstimateLabel(language: string, range: [number, number]) {
  const locale = language.split(/[-_]/)[0].toLowerCase();
  const divisor = range[1] >= 7200 ? 3600 : range[1] >= 120 ? 60 : 1;
  const unit = divisor === 3600 ? "hour" : divisor === 60 ? "minute" : "second";
  const step = divisor === 1 ? 5 : 1;
  const low = Math.max(step, Math.floor(range[0] / divisor / step) * step);
  const high = Math.max(low + step, Math.ceil(range[1] / divisor / step) * step);
  const time = new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "short" });
  return `${remaining[locale] ?? remaining.en} · ${time.format(low)}–${time.format(high)}`;
}
