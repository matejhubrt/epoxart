import { useEffect, useRef, useState, type FormEvent } from "react";
import { PHONE_PATTERN, submitInquiry } from "../lib/inquiries";

// Real visitors need at least this long to read the form and type into it;
// a submission faster than this is almost certainly a bot script.
const MIN_FILL_TIME_MS = 2500;

export default function ContactForm({
  title = "Napište nám",
  subject = "",
  messagePlaceholder = "Vaše zpráva",
  submitLabel = "ODESLAT ZPRÁVU",
  sentText = "Děkujeme za zprávu! Ozveme se vám co nejdříve.",
}: {
  title?: string;
  /** subject pre-filled in the form (the visitor can still change it) */
  subject?: string;
  messagePlaceholder?: string;
  submitLabel?: string;
  sentText?: string;
}) {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const mountedAt = useRef(Date.now());
  const subjectRef = useRef<HTMLInputElement>(null);

  // links from a product page open the form with the subject already filled in
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("predmet");
    if (wanted && subjectRef.current && !subjectRef.current.value) {
      subjectRef.current.value = wanted.slice(0, 300);
    }
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    // hidden "website" field (only bots fill it in) + a minimum fill time —
    // both fail silently as "sent" so we don't tip off the bot.
    const isBot =
      String(f.get("website") ?? "") !== "" || Date.now() - mountedAt.current < MIN_FILL_TIME_MS;
    if (isBot) {
      setStatus("sent");
      return;
    }
    setStatus("sending");
    const res = await submitInquiry({
      kind: "contact",
      name: String(f.get("name") ?? "").trim(),
      email: String(f.get("email") ?? "").trim(),
      phone: String(f.get("phone") ?? "").trim(),
      website: String(f.get("website") ?? ""),
      elapsedMs: Date.now() - mountedAt.current,
      subject: String(f.get("subject") ?? "").trim(),
      message: String(f.get("message") ?? "").trim(),
    });
    setStatus(res.ok ? "sent" : "error");
  }

  if (status === "sent") {
    return (
      // focused, so screen readers read it out and keyboard users do not lose their place
      <div role="status" tabIndex={-1} ref={(el) => el?.focus()} className="rounded-[22px] bg-teal-wash p-8 text-teal outline-none">
        {sentText}
      </div>
    );
  }

  const input =
    "rounded-xl border border-border-2 bg-white px-4 py-[13px] text-sm focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20";

  return (
    <form className="rounded-[22px] bg-surface p-[34px]" onSubmit={onSubmit}>
      <h2 className="font-display text-[30px]">{title}</h2>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <input required name="name" maxLength={200} type="text" placeholder="Jméno" className={input} />
        <input required name="email" maxLength={320} type="email" placeholder="E-mail" className={input} />
        <input
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={20}
          pattern={PHONE_PATTERN}
          title="Telefon, např. +420 777 123 456"
          placeholder="Telefon (nepovinné)"
          className={input}
        />
        <input ref={subjectRef} defaultValue={subject} name="subject" maxLength={300} type="text" placeholder="Předmět" className={input} />
        <textarea
          required
          name="message"
          maxLength={5000}
          rows={5}
          placeholder={messagePlaceholder}
          className={`${input} sm:col-span-2`}
        />
        <input
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          className="hidden"
        />
      </div>

      {status === "error" && (
        <p role="alert" className="mt-4 text-sm text-danger">
          Zprávu se nepodařilo odeslat. Zkuste to prosím znovu nebo nám zavolejte.
        </p>
      )}

      <button
        type="submit"
        disabled={status === "sending"}
        className="mt-6 whitespace-nowrap rounded-full bg-teal px-6 py-3.5 sm:px-8 text-[13px] tracking-[0.06em] text-page transition-colors hover:bg-teal-hover disabled:opacity-60"
      >
        {status === "sending" ? "ODESÍLÁM…" : submitLabel}
      </button>
      <p className="mt-4 text-xs leading-relaxed text-muted">
        Odesláním formuláře berete na vědomí zpracování osobních údajů podle{" "}
        <a href="/ochrana-osobnich-udaju" className="underline underline-offset-2 hover:text-teal">
          zásad ochrany osobních údajů
        </a>
        .
      </p>
    </form>
  );
}
