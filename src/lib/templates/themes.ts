export interface EmailThemePreset {
  id: string;
  name: string;
  category: string;
  description: string;
  accent: string;
  subject: string;
  htmlContent: string;
  textContent: string;
}

const font = "font-family:Arial,Helvetica,sans-serif";
const paragraph = (copy: string) =>
  `<p style="margin:0 0 18px;font-size:15px;line-height:24px;">${copy}</p>`;
const button = (label: string, color: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="${color}" style="border-radius:8px;"><a href="{{cta_url}}" style="display:inline-block;padding:13px 20px;${font};font-size:14px;font-weight:bold;color:#ffffff;text-decoration:none;">${label}</a></td></tr></table>`;

function emailCard(heading: string, label: string, accent: string, tint: string, body: string) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f4f6fa" style="background:#f4f6fa;">
  <tr><td align="center" style="padding:26px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:560px;border:1px solid #e1e6ef;border-radius:16px;${font};color:#27344a;overflow-wrap:anywhere;">
      <tr><td bgcolor="${tint}" style="padding:24px;border-top:4px solid ${accent};border-radius:15px 15px 0 0;">
        <p style="margin:0 0 9px;color:${accent};font-size:12px;font-weight:bold;">${label}</p>
        <h1 style="margin:0;color:#101c32;font-size:28px;line-height:34px;letter-spacing:-0.5px;">${heading}</h1>
      </td></tr>
      <tr><td style="padding:24px;">${body}</td></tr>
    </table>
  </td></tr>
</table>`;
}

function receiptRow(label: string, value: string, total = false) {
  const style = total ? "font-size:17px;font-weight:bold;color:#166534;" : "font-size:14px;color:#334155;";
  return `<tr><th scope="row" align="left" style="padding:11px 10px;border-bottom:1px solid #dbe7df;${style}">${label}</th><td align="right" style="padding:11px 10px;border-bottom:1px solid #dbe7df;${style}">${value}</td></tr>`;
}

export const EMAIL_THEME_PRESETS: EmailThemePreset[] = [
  {
    id: "modern-welcome",
    name: "Modern Welcome",
    category: "Onboarding",
    description: "Blue welcome card with a workspace link",
    accent: "#2563eb",
    subject: "Welcome to {{company_name}}, {{name}}!",
    htmlContent: emailCard("Welcome aboard, {{name}}", "{{company_name}}", "#1d4ed8", "#edf3ff", paragraph("Thanks for joining <strong>{{company_name}}</strong>. Your account is ready.") + button("Open your workspace", "#1d4ed8") + `<p style="margin:20px 0 0;color:#53617a;font-size:13px;">Questions? Reply to this email.</p>`),
    textContent: `Welcome to {{company_name}}, {{name}}!\n\nThanks for joining {{company_name}}. Your account is ready.\n\nGet started: {{cta_url}}\n\nIf you have any questions, just reply to this email.`,
  },
  {
    id: "product-announcement",
    name: "Announcement",
    category: "Marketing",
    description: "Editorial update card with highlight bullets",
    accent: "#7c3aed",
    subject: "What's new in {{company_name}}: {{headline}}",
    htmlContent: emailCard("{{headline}}", "{{company_name}} · Product update", "#6d28d9", "#f4edff", paragraph("Hi {{name}}, here’s what we just shipped.") + `<ul style="margin:0 0 22px;padding:14px 16px 14px 38px;background:#faf7ff;border-radius:8px;font-size:15px;line-height:24px;"><li>{{highlight_1}}</li><li>{{highlight_2}}</li></ul>` + button("Learn more", "#6d28d9")),
    textContent: `{{headline}}\n\nHi {{name}}, here is what's new in {{company_name}}:\n- {{highlight_1}}\n- {{highlight_2}}\n\nLearn more: {{cta_url}}`,
  },
  {
    id: "newsletter-digest",
    name: "Newsletter Digest",
    category: "Newsletter",
    description: "Teal editorial layout with a featured story",
    accent: "#0d9488",
    subject: "{{company_name}} Digest — {{edition_title}}",
    htmlContent: emailCard("{{edition_title}}", "{{company_name}} Digest", "#0f766e", "#eaf8f5", paragraph("Hi {{name}},") + `<h2 style="margin:0 0 8px;padding-top:16px;border-top:1px solid #d4e5e2;font-size:19px;color:#0f554f;">{{section_title}}</h2>` + paragraph("{{section_body}}") + button("Read the full issue", "#0f766e")),
    textContent: `{{company_name}} Digest - {{edition_title}}\n\nHi {{name}},\n\n{{section_title}}\n{{section_body}}\n\nRead more: {{cta_url}}`,
  },
  {
    id: "security-alert",
    name: "Security Alert",
    category: "Transactional",
    description: "High-visibility alert box for account notices",
    accent: "#dc2626",
    subject: "Security notice for your {{company_name}} account",
    htmlContent: emailCard("Review your account activity", "{{company_name}} · Security notice", "#b91c1c", "#fff0ef", paragraph("Hi {{name}},") + paragraph("{{alert_details}}") + button("Review activity", "#b91c1c")),
    textContent: `Security Notice\n\nHi {{name}},\n\n{{alert_details}}\n\nReview activity: {{cta_url}}`,
  },
  {
    id: "receipt-summary",
    name: "Receipt / Summary",
    category: "Billing",
    description: "Structured summary table for orders or confirmations",
    accent: "#16a34a",
    subject: "Your {{company_name}} receipt ({{reference_id}})",
    htmlContent: emailCard("Payment confirmed", "{{company_name}} · Receipt", "#166534", "#edf8ef", paragraph("Hi {{name}}, thank you for your order.") + `<table width="100%" style="border-collapse:collapse;background:#f6fbf7;">${receiptRow("Reference", "{{reference_id}}")}${receiptRow("Item", "{{item_name}}")}${receiptRow("Total", "{{amount}}", true)}</table><p style="margin:18px 0 0;color:#53617a;font-size:13px;">Keep this email for your records.</p>`),
    textContent: `Payment Confirmed\n\nHi {{name}},\nReference: {{reference_id}}\nItem: {{item_name}}\nTotal: {{amount}}\n\nThank you for choosing {{company_name}}.`,
  },
  {
    id: "minimal-personal",
    name: "Minimal Personal",
    category: "Plain",
    description: "Clean, lightweight typography that reads like a 1-on-1 email",
    accent: "#3f3f46",
    subject: "Quick note for {{name}}",
    htmlContent: `<div style="max-width:560px;padding:20px 16px;${font};color:#243046;overflow-wrap:anywhere;">${paragraph("Hi {{name}},")}${paragraph("{{message_body}}")}<p style="margin:22px 0 0;font-size:15px;line-height:23px;">Best,<br><strong>{{sender_name}}</strong></p></div>`,
    textContent: `Hi {{name}},\n\n{{message_body}}\n\nBest,\n{{sender_name}}`,
  },
];
