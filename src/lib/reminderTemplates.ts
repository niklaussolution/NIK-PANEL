// Reminder message templates. Variables in {{double_braces}} are replaced with
// the selected user's live data at preview/send time.

export interface ReminderTemplate {
  id: string;
  name: string;
  emoji: string;
  subject: string;      // email subject
  emailBody: string;    // plain text with {{vars}} — rendered into HTML
  whatsappBody: string; // plain text with {{vars}} — used for wa.me link
  accent: string;       // tailwind text color for the UI chip
}

export interface TemplateVars {
  name: string;
  plan: string;
  amount: string;
  expiryDate: string;
  hostname: string;
}

export const REMINDER_TEMPLATES: ReminderTemplate[] = [
  {
    id: "renewal",
    name: "Renewal Reminder",
    emoji: "🔄",
    accent: "text-[#0066FF]",
    subject: "Your {{plan}} renews soon — NIK Hosting",
    emailBody:
`Hi {{name}},

This is a friendly reminder that your {{plan}} (hostname: {{hostname}}) is due for renewal on {{expiryDate}}.

Amount: ₹{{amount}}/month

To avoid any interruption to your VPS, please ensure your payment method is active. Your subscription will auto-renew if auto-pay is enabled.

Need help? Just reply to this email — we're happy to assist.

— The NIK Hosting Team`,
    whatsappBody:
`Hi {{name}} 👋

Reminder: your *{{plan}}* ({{hostname}}) renews on *{{expiryDate}}*.
Amount: ₹{{amount}}/month.

Keep your payment method active to avoid downtime. Reply here if you need help! — NIK Hosting`,
  },
  {
    id: "payment_failed",
    name: "Payment Failed",
    emoji: "⚠️",
    accent: "text-red-600",
    subject: "Action needed: payment failed for {{plan}}",
    emailBody:
`Hi {{name}},

We were unable to process the payment of ₹{{amount}} for your {{plan}} (hostname: {{hostname}}).

Your VPS may be suspended if payment isn't completed soon. Please update your payment method or retry the payment from your dashboard.

If you've already paid, please ignore this message.

— The NIK Hosting Team`,
    whatsappBody:
`Hi {{name}} ⚠️

We couldn't process your payment of ₹{{amount}} for *{{plan}}* ({{hostname}}).

Please retry from your dashboard to avoid suspension. Already paid? Ignore this. — NIK Hosting`,
  },
  {
    id: "welcome",
    name: "Welcome",
    emoji: "🎉",
    accent: "text-green-600",
    subject: "Welcome to NIK Hosting, {{name}}!",
    emailBody:
`Hi {{name}},

Welcome aboard! 🎉 Your {{plan}} is now active.

Hostname: {{hostname}}
Every VPS comes pre-installed with AlmaLinux 9, CyberPanel, and Docker — so you can start building right away.

Log in to your dashboard to view your server details and credentials.

Happy hosting!
— The NIK Hosting Team`,
    whatsappBody:
`Hi {{name}} 🎉

Welcome to NIK Hosting! Your *{{plan}}* ({{hostname}}) is now active with AlmaLinux 9, CyberPanel & Docker pre-installed.

Log in to your dashboard to get started. Happy hosting! — NIK Hosting`,
  },
  {
    id: "promo",
    name: "Promo / Offer",
    emoji: "📢",
    accent: "text-[#FF6B00]",
    subject: "Special offer just for you, {{name}} 🎁",
    emailBody:
`Hi {{name}},

As a valued customer, we'd like to offer you an exclusive upgrade deal on your next billing cycle.

Upgrade your {{plan}} and get more CPU, RAM, and NVMe storage — with priority support included.

Reply to this email or visit your dashboard to learn more.

— The NIK Hosting Team`,
    whatsappBody:
`Hi {{name}} 🎁

Exclusive offer for you! Upgrade your *{{plan}}* and get more CPU, RAM & NVMe storage with priority support.

Visit your dashboard to learn more. — NIK Hosting`,
  },
  {
    id: "maintenance",
    name: "Maintenance Notice",
    emoji: "🛠️",
    accent: "text-purple-600",
    subject: "Scheduled maintenance notice — NIK Hosting",
    emailBody:
`Hi {{name}},

We're performing scheduled maintenance on the infrastructure hosting your VPS ({{hostname}}).

Expected impact: brief connectivity interruption (usually under 5 minutes). Your data and configuration will not be affected.

We appreciate your patience as we keep our network fast and reliable.

— The NIK Hosting Team`,
    whatsappBody:
`Hi {{name}} 🛠️

Scheduled maintenance on your VPS ({{hostname}}) — expect a brief (<5 min) interruption. Your data stays safe.

Thanks for your patience! — NIK Hosting`,
  },
];

// Replace {{vars}} in a template string with actual values.
export function interpolate(text: string, vars: TemplateVars): string {
  return text
    .replace(/\{\{name\}\}/g, vars.name || "there")
    .replace(/\{\{plan\}\}/g, vars.plan || "VPS Plan")
    .replace(/\{\{amount\}\}/g, vars.amount || "—")
    .replace(/\{\{expiryDate\}\}/g, vars.expiryDate || "—")
    .replace(/\{\{hostname\}\}/g, vars.hostname || "your-server");
}

// Render a plain-text email body into simple branded HTML.
export function renderEmailHtml(body: string, subject: string): string {
  const paragraphs = body
    .split("\n\n")
    .map((p) => `<p style="margin:0 0 16px;line-height:1.6;color:#374151;font-size:15px;">${p.replace(/\n/g, "<br/>")}</p>`)
    .join("");

  return `<!DOCTYPE html>
<html><body style="margin:0;background:#f3f4f6;font-family:Inter,Arial,sans-serif;padding:24px;">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;">
    <div style="background:#FF6B00;padding:20px 28px;">
      <span style="color:#fff;font-size:18px;font-weight:700;">NIK<span style="color:#fff;opacity:0.85;">Hosting</span></span>
    </div>
    <div style="padding:28px;">
      <h1 style="margin:0 0 20px;font-size:18px;color:#111827;">${subject}</h1>
      ${paragraphs}
    </div>
    <div style="padding:18px 28px;background:#f9fafb;border-top:1px solid #f3f4f6;">
      <p style="margin:0;font-size:12px;color:#9ca3af;">NIK Hosting · High-Performance VPS Hosting · support@nikhosting.com</p>
    </div>
  </div>
</body></html>`;
}
