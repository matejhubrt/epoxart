import type { APIRoute } from "astro";
import { getSupabase } from "../../lib/supabase";
import { getSiteData } from "../../lib/data";
import { CONFIG_LABELS, PHONE_PATTERN } from "../../lib/inquiries";
import { mailConfigured, ownerAddress, sendMail } from "../../lib/server/mail";

export const prerender = false;

// a real visitor needs at least this long to fill in the form
const MIN_FILL_TIME_MS = 2500;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = new RegExp(`^${PHONE_PATTERN}$`);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export const POST: APIRoute = async ({ request }) => {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "bad-request" }, 400);
  }

  // bots: pretend everything went fine, so they do not learn anything
  const elapsed = typeof body.elapsedMs === "number" ? body.elapsedMs : 0;
  if (str(body.website, 200) !== "" || elapsed < MIN_FILL_TIME_MS) return json({ ok: true });

  const kind = body.kind === "custom" ? "custom" : "contact";
  const name = str(body.name, 200);
  const email = str(body.email, 320);
  const phone = str(body.phone, 40);
  const subject = str(body.subject, 300);
  const message = str(body.message, 5000);
  const rawConfig = body.config && typeof body.config === "object" ? (body.config as Record<string, unknown>) : null;
  const config = rawConfig
    ? Object.fromEntries(CONFIG_LABELS.map(([k]) => [k, str(rawConfig[k], 120)]))
    : null;

  if (!name || !EMAIL.test(email) || (phone && !PHONE.test(phone)) || (kind === "contact" && !message)) {
    return json({ ok: false, error: "invalid" }, 400);
  }

  // 1) store it for the admin inbox; this is what must not fail
  const supabase = getSupabase();
  if (supabase) {
    const row = {
      kind,
      name,
      email,
      phone: phone || null,
      subject: subject || null,
      message: message || null,
      config,
    };
    let { error } = await supabase.from("inquiries").insert(row);
    if (error && /phone/i.test(error.message)) {
      // the database does not have the phone column yet: keep the number in the message instead
      const { phone: _drop, ...rest } = row;
      ({ error } = await supabase
        .from("inquiries")
        .insert({ ...rest, message: [message, phone && `Telefon: ${phone}`].filter(Boolean).join("\n\n") || null }));
    }
    if (error) {
      console.error("[api/poptavka] insert failed:", error.message);
      return json({ ok: false, error: "store" }, 500);
    }
  }

  // 2) e-mails: a failure is only logged, the inquiry is already safe in the inbox
  if (mailConfigured()) {
    const { content } = await getSiteData();
    const t = content.texts;
    const kindLabel = kind === "custom" ? "stůl na míru" : subject || "zpráva z webu";
    const details = [
      `Jméno: ${name}`,
      `E-mail: ${email}`,
      ...(phone ? [`Telefon: ${phone}`] : []),
      ...(subject ? [`Předmět: ${subject}`] : []),
      ...(config
        ? ["", "Konfigurace stolu:", ...CONFIG_LABELS.map(([k, label]) => `  ${label}: ${config[k] || "—"}`)]
        : []),
      ...(message ? ["", "Zpráva:", message] : []),
    ].join("\n");

    const to = ownerAddress();
    const results = await Promise.allSettled([
      to &&
        sendMail({
          to,
          replyTo: email,
          subject: `Nová poptávka: ${kindLabel} — ${name}`,
          text: `${details}\n\nOdpovědět můžete přímo na tento e-mail.\nVšechny poptávky najdete také v administraci webu.`,
        }),
      sendMail({
        to: email,
        replyTo: ownerAddress(),
        subject: "Děkujeme za vaši poptávku — EpoxArt",
        text: [
          "Dobrý den,",
          "",
          "děkujeme, vaši zprávu jsme přijali a brzy se vám ozveme.",
          "",
          "Co jste nám poslali:",
          details,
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
      if (r.status === "rejected") console.error("[api/poptavka] e-mail failed:", r.reason);
    }
  }

  return json({ ok: true });
};
