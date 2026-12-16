import type { APIRoute } from "astro";
import { getPaymentStatus, isOurNotification } from "../../../lib/server/comgate";
import { markCancelled, markPaid, sendOrderMails } from "../../../lib/server/orders";

export const prerender = false;

/**
 * Comgate calls this (POST, JSON) whenever a payment changes. Address to set in the Comgate
 * portal as the "Result URL": https://www.epoxart.cz/api/comgate/notifikace
 * The real state is always asked from Comgate; the notification only says "go and look".
 * Any 2xx answer = received; anything else and Comgate sends it again (up to 1000 times).
 */
export const POST: APIRoute = async ({ request }) => {
  let body: Record<string, unknown> = {};
  try {
    const type = request.headers.get("content-type") ?? "";
    body = type.includes("application/json")
      ? await request.json()
      : Object.fromEntries(new URLSearchParams(await request.text()));
  } catch {
    return new Response("bad request", { status: 400 });
  }

  if (!isOurNotification(body.merchant, body.secret)) return new Response("forbidden", { status: 403 });
  const transId = typeof body.transId === "string" ? body.transId : "";
  if (!transId) return new Response("bad request", { status: 400 });

  try {
    const { status } = await getPaymentStatus(transId);
    if (status === "PAID") {
      const order = await markPaid(transId);
      if (order) await sendOrderMails(order, true);
    } else if (status === "CANCELLED") {
      await markCancelled(transId);
    }
    return new Response("OK", { status: 200 });
  } catch (e) {
    console.error("[api/comgate/notifikace]", e);
    // not 2xx: Comgate will try again later
    return new Response("error", { status: 500 });
  }
};
