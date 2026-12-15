import { useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

type FeedbackStatus = "idle" | "sending" | "sent" | "invalid" | "limited" | "failed";
type FieldEvent = { currentTarget: { value: string } };

export function AppFeedbackForm() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<FeedbackStatus>("idle");
  const [category, setCategory] = useState("idea");
  const [message, setMessage] = useState("");
  const [replyEmail, setReplyEmail] = useState("");
  const submissionId = useRef<string>(null);
  const sending = status === "sending";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || !message.trim()) return;
    submissionId.current ??= crypto.randomUUID();
    setStatus("sending");

    try {
      const response = await fetch("/api/app-feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ category, message, replyEmail, submissionId: submissionId.current }),
      });
      if (response.status !== 204) {
        setStatus(response.status === 400 ? "invalid" : response.status === 429 ? "limited" : "failed");
        return;
      }

      setCategory("idea");
      setMessage("");
      setReplyEmail("");
      submissionId.current = null;
      setStatus("sent");
      setOpen(false);
    } catch {
      setStatus("failed");
    }
  }

  return (
    <s-stack gap="small">
      {!open && (
        <s-stack direction="inline">
          <s-button variant="secondary" onClick={() => { setOpen(true); setStatus("idle"); }}>
            {t("appFeedback.send")}
          </s-button>
        </s-stack>
      )}
      <div role="status">{status === "sent" ? t("appFeedback.sent") : null}</div>
      {open && (
        <form onSubmit={submit}>
          <s-stack gap="base">
            <s-select
              label={t("appFeedback.category")}
              value={category}
              onChange={(event: FieldEvent) => setCategory(event.currentTarget.value)}
              disabled={sending}
            >
              <s-option value="idea">{t("appFeedback.idea")}</s-option>
              <s-option value="problem">{t("appFeedback.problem")}</s-option>
              <s-option value="question">{t("appFeedback.question")}</s-option>
            </s-select>
            <s-text-area
              label={t("appFeedback.message")}
              value={message}
              onInput={(event: FieldEvent) => setMessage(event.currentTarget.value)}
              maxLength={2000}
              rows={4}
              disabled={sending}
              required
            />
            <s-email-field
              label={t("appFeedback.replyEmail")}
              value={replyEmail}
              onInput={(event: FieldEvent) => setReplyEmail(event.currentTarget.value)}
              maxLength={254}
              autocomplete="email"
              disabled={sending}
            />
            {(status === "invalid" || status === "limited" || status === "failed") && (
              <p role="alert">{t(`appFeedback.${status}`)}</p>
            )}
            <s-stack direction="inline" gap="small">
              <s-button type="submit" variant="primary" loading={sending} disabled={sending || !message.trim()}>
                {t("appFeedback.send")}
              </s-button>
              <s-button type="button" disabled={sending} onClick={() => setOpen(false)}>
                {t("common.cancel")}
              </s-button>
            </s-stack>
          </s-stack>
        </form>
      )}
    </s-stack>
  );
}
