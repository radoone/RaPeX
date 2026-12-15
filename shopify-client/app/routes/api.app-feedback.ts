import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";

export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const { session } = await authenticate.admin(request);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return new Response(null, { status: 415 });
  }
  const feedback = await request.json().catch(() => null);
  if (!feedback || typeof feedback !== "object" || Array.isArray(feedback)) {
    return new Response(null, { status: 400 });
  }
  const apiKey = process.env.SAFETY_GATE_API_KEY?.trim();
  if (!apiKey) return new Response(null, { status: 503 });
  const baseUrl = process.env.FIREBASE_FUNCTIONS_BASE_URL ||
    "https://europe-west1-rapex-99a2c.cloudfunctions.net";

  try {
    const response = await fetch(`${baseUrl}/sendAppFeedbackAPI`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey },
      body: JSON.stringify({
        shop: session.shop,
        submissionId: feedback.submissionId,
        category: feedback.category,
        message: feedback.message,
        replyEmail: feedback.replyEmail,
      }),
      signal: AbortSignal.timeout(20_000),
      redirect: "error",
    });
    const status = [204, 400, 429].includes(response.status) ? response.status : 502;
    return new Response(null, { status });
  } catch {
    return new Response(null, { status: 502 });
  }
}
