import type { APIRoute } from "astro";
import { getSupabaseAdmin } from "../../../lib/server/supabaseAdmin";
import { createPayment } from "../../../lib/server/comgate";
import { findOrderByToken } from "../../../lib/server/orders";

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** "Zkusit zaplatit znovu": a new Comgate payment for an unpaid online order (by its secret token). */
export const POST: APIRoute = async ({ request }) => {
  let token = "";
  try {
    token = String(((await request.json()) as { token?: unknown }).token ?? "");
  } catch {
    return json({ ok: false }, 400);
  }
  const order = await findOrderByToken(token);
  if (!order || order.payment !== "online" || !["ceka_na_platbu", "zruseno"].includes(order.status)) {
    return json({ ok: false, error: "Tuto objednávku nelze zaplatit." }, 400);
  }
  try {
    const payment = await createPayment({
      priceKc: order.total,
      label: `EpoxArt ${order.number}`,
      refId: order.number,
      email: order.email,
      fullName: order.name,
      returnUrl: new URL(`/objednavka/hotovo?o=${order.token}`, request.url).toString(),
    });
    await getSupabaseAdmin()!
      .from("orders")
      .update({ comgate_trans_id: payment.transId, status: "ceka_na_platbu" })
      .eq("id", order.id);
    return json({ ok: true, redirect: payment.redirect });
  } catch (e) {
    console.error("[api/objednavka/zaplatit]", e);
    return json({ ok: false, error: "Platbu se nepodařilo založit. Zkuste to prosím za chvíli." }, 502);
  }
};
