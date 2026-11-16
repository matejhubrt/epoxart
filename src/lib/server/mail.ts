import nodemailer from "nodemailer";

/**
 * Sends e-mail through the shop's own mailbox (info@epoxart.cz at WEDOS) over SMTP.
 * The login lives only in environment variables (Vercel -> Settings -> Environment Variables):
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and optionally MAIL_TO (default: SMTP_USER).
 * Without them nothing is sent (local development keeps working; inquiries are still stored).
 */
function env(name: string): string | undefined {
  const v = process.env[name] ?? (import.meta.env as Record<string, string | undefined>)[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

export interface Mail {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
}

export function mailConfigured(): boolean {
  return Boolean(env("SMTP_HOST") && env("SMTP_USER") && env("SMTP_PASS"));
}

/** Where inquiries go: MAIL_TO, otherwise the mailbox that sends them. */
export function ownerAddress(): string | undefined {
  return env("MAIL_TO") ?? env("SMTP_USER");
}

let transport: nodemailer.Transporter | null = null;

export async function sendMail(mail: Mail): Promise<void> {
  if (!mailConfigured()) return;
  if (!transport) {
    const port = Number(env("SMTP_PORT") ?? 465);
    transport = nodemailer.createTransport({
      host: env("SMTP_HOST"),
      port,
      secure: port === 465,
      auth: { user: env("SMTP_USER")!, pass: env("SMTP_PASS")! },
      // the visitor waits for this request, so give up quickly when the mail server does not answer
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });
  }
  await transport.sendMail({
    from: { name: "EpoxArt", address: env("SMTP_USER")! },
    to: mail.to,
    replyTo: mail.replyTo,
    subject: mail.subject,
    text: mail.text,
  });
}
