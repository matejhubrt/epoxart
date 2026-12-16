import type { APIRoute } from "astro";
import { getSiteData } from "../../lib/data";
import {
  calcTotals,
  EMPTY_FORM,
  validateContact,
  validateDelivery,
  validatePayment,
  type CheckoutForm,
} from "../../lib/checkout";
import { PAYMENT_GATEWAY_LIVE } from "../../lib/shop";
import { getSupabaseAdmin } from "../../lib/server/supabaseAdmin";
import { comgateConfigured, comgateTestMode, createPayment } from "../../lib/server/comgate";
import { sendOrderMails, type OrderRow } from "../../lib/server/orders";

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/**
 * Places an order. Prices, shipping and the total are always computed here from the database,
 * never taken from the browser. "online" orders get a Comgate payment and the customer is sent
 * to the gateway; "misto" (pay at the handover of a table/kitchen) is confirmed straight away.
 */
export const POST: APIRoute = async ({ request }) => {
  if (!PAYMENT_GATEWAY_LIVE) return json({ ok: false, error: "Objednávky zatím nelze odeslat." }, 403);
  const db = getSupabaseAdmin();
  if (!db) return json({ ok: false, error: "Objednávku se nepodařilo uložit." }, 500);

  let body: { form?: Partial<CheckoutForm>; cart?: Record<string, unknown> };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "bad-request" }, 400);
  }

  // the form: only known fields, as strings, trimmed and capped
  const raw = body.form ?? {};
  const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const form: CheckoutForm = {
    ...EMPTY_FORM,
    name: s(raw.name, 200),
    email: s(raw.email, 320),
    phone: s(raw.phone, 40),
    street: s(raw.street, 200),
    city: s(raw.city, 120),
    zip: s(raw.zip, 10),
    note: s(raw.note, 500),
    payment: raw.payment === "online" || raw.payment === "misto" ? raw.payment : "",
    agree: raw.agree === true,
  };

  // the cart: known products with a price, whole quantities 1–20
  const { products, content } = await getSiteData();
  const byId = new Map(products.map((p) => [p.id, p]));
  const cart: Record<string, number> = {};
  for (const [id, q] of Object.entries(body.cart ?? {})) {
    const p = byId.get(id);
    const qty = typeof q === "number" ? Math.floor(q) : 0;
    if (p && p.price !== null && qty >= 1) cart[id] = Math.min(qty, 20);
  }
  const totals = calcTotals(cart, byId, content.shipping);
  if (totals.lines.length === 0) return json({ ok: false, error: "Košík je prázdný." }, 400);

  const errors = {
    ...validateContact(form),
    ...validateDelivery(form),
    ...validatePayment(form, totals.hasPersonal),
  };
  // tables and kitchens are paid at the handover, so they never go through the gateway
  if (form.payment === "online" && totals.hasPersonal) errors.payment = "Vyberte prosím platbu při předání.";
  if (Object.keys(errors).length > 0) return json({ ok: false, error: "invalid", errors }, 400);

  const online = form.payment === "online";
  if (online && !comgateConfigured()) return json({ ok: false, error: "Platební brána není nastavená." }, 503);

  const { data, error } = await db
    .from("orders")
    .insert({
      status: online ? "ceka_na_platbu" : "nova",
      payment: form.payment,
      name: form.name,
      email: form.email,
      phone: form.phone,
      street: form.street,
      city: form.city,
      zip: form.zip,
      note: form.note || null,
      items: totals.lines.map((l) => ({ id: l.product.id, name: l.product.name, qty: l.qty, price: l.product.price })),
      subtotal: totals.subtotal,
      shipping: totals.shipping,
      total: totals.total,
      test: online && comgateTestMode(),
    })
    .select("*")
    .single();
  if (error || !data) {
    console.error("[api/objednavka] insert failed:", error?.message);
    return json({ ok: false, error: "Objednávku se nepodařilo uložit." }, 500);
  }
  const order = data as OrderRow;
  const resultUrl = new URL(`/objednavka/hotovo?o=${order.token}`, request.url).toString();

  if (!online) {
    await sendOrderMails(order, false);
    return json({ ok: true, redirect: resultUrl });
  }

  try {
    const payment = await createPayment({
      priceKc: order.total,
      label: `EpoxArt ${order.number}`,
      refId: order.number,
      email: order.email,
      fullName: order.name,
      returnUrl: resultUrl,
    });
    await db.from("orders").update({ comgate_trans_id: payment.transId }).eq("id", order.id);
    return json({ ok: true, redirect: payment.redirect });
  } catch (e) {
    console.error("[api/objednavka] payment failed:", e);
    return json(
      {
        ok: false,
        error: `Platbu se nepodařilo založit. Objednávka č. ${order.number} je uložená, zkuste to prosím znovu nebo nám napište.`,
      },
      502
    );
  }
};
