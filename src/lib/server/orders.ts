import { getSiteData } from "../data";
import { formatKc } from "../products";
import { sendMail, ownerAddress } from "./mail";
import { getSupabaseAdmin } from "./supabaseAdmin";

/** A row of public.orders (see supabase/schema.sql). */
export interface OrderRow {
  id: string;
  number: string;
  token: string;
  status: "nova" | "ceka_na_platbu" | "zaplaceno" | "zruseno" | "vyrizeno";
  payment: "online" | "misto";
  name: string;
  email: string;
  phone: string;
  street: string;
  city: string;
  zip: string;
  note: string | null;
  items: { id: string; name: string; qty: number; price: number }[];
  subtotal: number;
  shipping: number;
  total: number;
  comgate_trans_id: string | null;
  test: boolean;
  paid_at: string | null;
  created_at: string;
}

export async function findOrderByToken(token: string): Promise<OrderRow | null> {
  const db = getSupabaseAdmin();
  if (!db || !/^[0-9a-f-]{36}$/i.test(token)) return null;
  const { data } = await db.from("orders").select("*").eq("token", token).maybeSingle();
  return (data as OrderRow | null) ?? null;
}

/**
 * Marks an order paid once. Returns true only for the call that actually changed it, so the
 * e-mails go out exactly once even when Comgate repeats the notification.
 */
export async function markPaid(transId: string): Promise<OrderRow | null> {
  const db = getSupabaseAdmin();
  if (!db) throw new Error("Service role key missing");
  const { data, error } = await db
    .from("orders")
    .update({ status: "zaplaceno", paid_at: new Date().toISOString() })
    .eq("comgate_trans_id", transId)
    .eq("status", "ceka_na_platbu")
    .select("*");
  if (error) throw error;
  return ((data ?? [])[0] as OrderRow | undefined) ?? null;
}

export async function markCancelled(transId: string): Promise<void> {
  const db = getSupabaseAdmin();
  if (!db) throw new Error("Service role key missing");
  const { error } = await db
    .from("orders")
    .update({ status: "zruseno" })
    .eq("comgate_trans_id", transId)
    .eq("status", "ceka_na_platbu");
  if (error) throw error;
}

// ---- e-mails ------------------------------------------------------------------------------

function summary(o: OrderRow): string {
  return [
    ...o.items.map((i) => `  ${i.qty} × ${i.name} — ${formatKc(i.price * i.qty)}`),
    `  Doprava: ${o.shipping === 0 ? "zdarma / v ceně" : formatKc(o.shipping)}`,
    `  Celkem: ${formatKc(o.total)}`,
    "",
    "Doručení:",
    `  ${o.name}`,
    `  ${o.street}`,
    `  ${o.zip} ${o.city}`,
    `  Telefon: ${o.phone}`,
    `  E-mail: ${o.email}`,
    ...(o.note ? ["", "Poznámka:", `  ${o.note}`] : []),
  ].join("\n");
}

/**
 * New order e-mails: one to the shop, one to the customer. `paid` = the online payment just
 * went through; otherwise it is an order paid in person at the handover.
 * A failure is only logged: the order is safely stored and visible in the admin.
 */
export async function sendOrderMails(o: OrderRow, paid: boolean): Promise<void> {
  const { content } = await getSiteData();
  const t = content.texts;
  const how = paid ? "zaplaceno online převodem" : "platba při osobním předání";
  const owner = ownerAddress();
  const results = await Promise.allSettled([
    owner &&
      sendMail({
        to: owner,
        replyTo: o.email,
        subject: `${o.test ? "[TEST] " : ""}Nová objednávka č. ${o.number} (${how})`,
        text: `Objednávka č. ${o.number}, ${how}.\n\n${summary(o)}\n\nObjednávku najdete také v administraci webu.`,
      }),
    sendMail({
      to: o.email,
      replyTo: owner,
      subject: paid
        ? `Platba přijata — objednávka č. ${o.number} — EpoxArt`
        : `Objednávka č. ${o.number} přijata — EpoxArt`,
      text: [
        "Dobrý den,",
        "",
        paid
          ? `děkujeme, vaše platba za objednávku č. ${o.number} proběhla v pořádku.`
          : `děkujeme, vaši objednávku č. ${o.number} jsme přijali. Zaplatíte ji při osobním předání.`,
        paid
          ? "Ozveme se vám, jakmile zboží odešleme."
          : "Brzy se vám ozveme a domluvíme termín předání.",
        "",
        "Shrnutí objednávky:",
        summary(o),
        "",
        "Pokud chcete něco doplnit, stačí odpovědět na tento e-mail.",
        "",
        "EpoxArt",
        t.owner,
        t.phone1,
        t.email,
      ].join("\n"),
    }),
  ]);
  for (const r of results) {
    if (r.status === "rejected") console.error("[orders] e-mail failed:", r.reason);
  }
}
