import { Resend } from "resend";

// Lazily instantiate so the module can be imported at build time even when the
// API key isn't set yet (e.g. placeholder env during CI).
let client: Resend | null = null;

export function getResend(): Resend {
  if (!client) {
    const key = process.env.RESEND_API_KEY;
    if (!key) throw new Error("RESEND_API_KEY is not configured.");
    client = new Resend(key);
  }
  return client;
}

// The verified sender. Until you verify a domain in Resend, use their shared
// onboarding sender "onboarding@resend.dev" (works immediately for testing).
export const FROM_EMAIL =
  process.env.RESEND_FROM_EMAIL || "NIK Hosting <onboarding@resend.dev>";
