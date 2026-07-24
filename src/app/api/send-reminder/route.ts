export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getResend, FROM_EMAIL } from "@/lib/resend";
import { getAdminDb } from "@/lib/firebaseAdmin";
import {
  REMINDER_TEMPLATES,
  interpolate,
  renderEmailHtml,
  TemplateVars,
} from "@/lib/reminderTemplates";

interface Recipient {
  userId: string;
  name: string;
  email: string;
  phone?: string;
  vars: TemplateVars;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      templateId,
      recipients,
      channels,     // { email: boolean, whatsapp: boolean }
      sentBy,       // admin uid
      customSubject,
      customEmailBody,
    } = body as {
      templateId: string;
      recipients: Recipient[];
      channels: { email: boolean; whatsapp: boolean };
      sentBy: string;
      customSubject?: string;
      customEmailBody?: string;
    };

    if (!recipients?.length) {
      return NextResponse.json({ error: "No recipients selected" }, { status: 400 });
    }
    if (!channels?.email && !channels?.whatsapp) {
      return NextResponse.json({ error: "Select at least one channel" }, { status: 400 });
    }

    const template = REMINDER_TEMPLATES.find((t) => t.id === templateId);
    if (!template && !customEmailBody) {
      return NextResponse.json({ error: "Invalid template" }, { status: 400 });
    }

    const db = getAdminDb();
    const results: {
      userId: string;
      email: string;
      emailStatus: "sent" | "failed" | "skipped";
      error?: string;
    }[] = [];

    for (const r of recipients) {
      let emailStatus: "sent" | "failed" | "skipped" = "skipped";
      let errorMsg: string | undefined;

      // ----- EMAIL via Resend -----
      if (channels.email && r.email) {
        try {
          const subject = interpolate(customSubject || template!.subject, r.vars);
          const bodyText = interpolate(customEmailBody || template!.emailBody, r.vars);
          const html = renderEmailHtml(bodyText, subject);

          const { error } = await getResend().emails.send({
            from: FROM_EMAIL,
            to: r.email,
            subject,
            html,
          });

          if (error) {
            emailStatus = "failed";
            errorMsg = error.message;
          } else {
            emailStatus = "sent";
          }
        } catch (e) {
          emailStatus = "failed";
          errorMsg = e instanceof Error ? e.message : "Unknown error";
        }
      }

      // ----- Log to Firestore (WhatsApp is sent client-side via wa.me) -----
      const logRef = db.collection("reminders").doc();
      await logRef.set({
        id: logRef.id,
        userId: r.userId,
        userName: r.name,
        userEmail: r.email,
        userPhone: r.phone || null,
        templateId: templateId || "custom",
        templateName: template?.name || "Custom",
        channels,
        emailStatus,
        whatsappStatus: channels.whatsapp && r.phone ? "opened" : "skipped",
        error: errorMsg || null,
        sentBy: sentBy || null,
        sentAt: new Date().toISOString(),
      });

      results.push({ userId: r.userId, email: r.email, emailStatus, error: errorMsg });
    }

    const sent = results.filter((r) => r.emailStatus === "sent").length;
    const failed = results.filter((r) => r.emailStatus === "failed").length;

    return NextResponse.json({
      success: true,
      summary: { total: recipients.length, sent, failed },
      results,
    });
  } catch (err) {
    console.error("send-reminder error:", err);
    return NextResponse.json({ error: "Failed to send reminders" }, { status: 500 });
  }
}
