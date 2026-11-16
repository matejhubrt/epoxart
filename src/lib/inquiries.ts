export interface InquiryInput {
  kind: "contact" | "custom";
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  message?: string;
  config?: Record<string, string>;
  /** hidden "website" field: only bots fill it in */
  website?: string;
  /** how long the form was open before sending (ms); very fast = a bot script */
  elapsedMs?: number;
}

/** How the configurator fields are called in the admin inbox and in the e-mails. */
export const CONFIG_LABELS: [string, string][] = [
  ["wood", "Dřevo"],
  ["resin", "Pryskyřice"],
  ["shape", "Tvar"],
  ["river", "Směr řeky"],
  ["size", "Rozměr"],
];

/** Same rule as the order form: optional +, then 9 to 16 digits or spaces. */
export const PHONE_PATTERN = "\\+?[0-9 ]{9,16}";

/**
 * Sends an inquiry to the server (`/api/poptavka`), which stores it for the admin inbox
 * and e-mails it to the owner, with a confirmation to the visitor.
 */
export async function submitInquiry(input: InquiryInput): Promise<{ ok: boolean }> {
  try {
    const res = await fetch("/api/poptavka", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}
