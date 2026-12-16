/**
 * Comgate payment gateway, REST API v2 (https://apidoc.comgate.cz/en/api/rest/).
 * Credentials only from environment variables (Vercel):
 *   COMGATE_MERCHANT  the connection's Merchant ID (portal: Služby → Platební brány → shop →
 *                     Propojení obchodu; not the MID on the "Detail" tab)
 *   COMGATE_SECRET    the connection's Secret
 *   COMGATE_TEST      "false" = real payments; anything else (or missing) = test payments
 */
const API = "https://payments.comgate.cz/v2.0";

function env(name: string): string | undefined {
  const v = process.env[name] ?? (import.meta.env as Record<string, string | undefined>)[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

export function comgateConfigured(): boolean {
  return Boolean(env("COMGATE_MERCHANT") && env("COMGATE_SECRET"));
}

/** Test payments unless COMGATE_TEST is explicitly "false". */
export function comgateTestMode(): boolean {
  return env("COMGATE_TEST") !== "false";
}

function authHeader(): string {
  return "Basic " + Buffer.from(`${env("COMGATE_MERCHANT")}:${env("COMGATE_SECRET")}`).toString("base64");
}

/** The push notification carries merchant + secret; both must be ours. */
export function isOurNotification(merchant: unknown, secret: unknown): boolean {
  return comgateConfigured() && merchant === env("COMGATE_MERCHANT") && secret === env("COMGATE_SECRET");
}

export interface NewPayment {
  /** in Kč; sent to Comgate in haléře */
  priceKc: number;
  /** shown to the customer, at most 16 characters */
  label: string;
  /** our order number (also the variable symbol) */
  refId: string;
  email: string;
  fullName: string;
  /** where the customer comes back to after paying / cancelling */
  returnUrl: string;
}

export async function createPayment(p: NewPayment): Promise<{ transId: string; redirect: string }> {
  const res = await fetch(`${API}/payment.json`, {
    method: "POST",
    headers: { Authorization: authHeader(), "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      price: Math.round(p.priceKc * 100),
      curr: "CZK",
      label: p.label.slice(0, 16),
      refId: p.refId,
      // the shop accepts online bank transfers only (bank buttons, no cards)
      method: "BANK_ONLY",
      email: p.email,
      fullName: p.fullName,
      country: "CZ",
      lang: "cs",
      test: comgateTestMode(),
      category: "PHYSICAL_GOODS_ONLY",
      url_paid: p.returnUrl,
      url_cancelled: p.returnUrl,
      url_pending: p.returnUrl,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    code?: number;
    message?: string;
    transId?: string;
    redirect?: string;
  };
  if (data.code !== 0 || !data.transId || !data.redirect) {
    throw new Error(`Comgate create failed (${res.status}): ${data.code} ${data.message ?? ""}`);
  }
  return { transId: data.transId, redirect: data.redirect };
}

export type PaymentStatus = "PENDING" | "PAID" | "CANCELLED" | "AUTHORIZED";

/** The real state of a payment, asked from Comgate (never trust a notification or redirect alone). */
export async function getPaymentStatus(transId: string): Promise<{ status: PaymentStatus; refId: string; price: number }> {
  const res = await fetch(`${API}/payment/transId/${encodeURIComponent(transId)}.json`, {
    headers: { Authorization: authHeader(), Accept: "application/json" },
  });
  const data = (await res.json().catch(() => ({}))) as {
    code?: number;
    message?: string;
    status?: PaymentStatus;
    refId?: string;
    price?: string | number;
  };
  if (data.code !== 0 || !data.status) {
    throw new Error(`Comgate status failed (${res.status}): ${data.code} ${data.message ?? ""}`);
  }
  return { status: data.status, refId: String(data.refId ?? ""), price: Number(data.price ?? 0) };
}
