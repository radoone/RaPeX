export type AlertDecisionAction = "resolve" | "dismiss" | "reactivate";

export type AlertDecisionTransition = {
  status: "active" | "resolved" | "dismissed";
  reviewState: "needs_review" | "waiting_for_supplier" | "resolved" | "dismissed";
  resolutionType: string | null;
  resolvedAt: Date | null;
  dismissedAt: Date | null;
  dismissedBy: string | null;
  notes: string | null;
};

const MAX_DECISION_NOTE_CHARS = 4000;
const ALLOWED_RESOLUTION_TYPES = new Set([
  "verified_safe",
  "match_not_confirmed",
  "match_confirmed",
  "removed_from_sale",
  "modified_product",
  "contacted_supplier",
  "false_positive",
  "not_my_product",
  "other",
]);

export function getAlertDecisionTransition(params: {
  action: AlertDecisionAction;
  resolutionType?: string | null;
  notes?: string | null;
  actorId: string;
  now?: Date;
}): AlertDecisionTransition {
  const now = params.now || new Date();
  const rawNotes = params.notes?.trim() || null;
  if (rawNotes && rawNotes.length > MAX_DECISION_NOTE_CHARS) {
    throw new Error(`Decision notes must be at most ${MAX_DECISION_NOTE_CHARS} characters`);
  }
  const resolutionType = params.resolutionType?.trim() || null;
  if (resolutionType && !ALLOWED_RESOLUTION_TYPES.has(resolutionType)) {
    throw new Error("Invalid decision outcome");
  }
  const notes = rawNotes;

  if (params.action === "dismiss") {
    return {
      status: "dismissed",
      reviewState: "dismissed",
      resolutionType,
      resolvedAt: null,
      dismissedAt: now,
      dismissedBy: params.actorId,
      notes,
    };
  }

  if (params.action === "reactivate") {
    return {
      status: "active",
      reviewState: "needs_review",
      resolutionType: null,
      resolvedAt: null,
      dismissedAt: null,
      dismissedBy: null,
      notes: null,
    };
  }

  if (resolutionType === "match_confirmed") {
    if (!notes) throw new Error("Evidence is required to confirm a product match");
    return {
      status: "active",
      reviewState: "needs_review",
      resolutionType,
      resolvedAt: null,
      dismissedAt: null,
      dismissedBy: null,
      notes,
    };
  }

  if (resolutionType === "contacted_supplier") {
    return {
      status: "active",
      reviewState: "waiting_for_supplier",
      resolutionType,
      resolvedAt: null,
      dismissedAt: null,
      dismissedBy: null,
      notes,
    };
  }

  return {
    status: "resolved",
    reviewState: "resolved",
    resolutionType,
    resolvedAt: now,
    dismissedAt: null,
    dismissedBy: null,
    notes,
  };
}
