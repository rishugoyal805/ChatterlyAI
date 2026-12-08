/**
 * Optional email delivery via Resend HTTP API when RESEND_API_KEY is configured.
 * Fails safely without throwing if no email provider is configured.
 */
export async function sendEmail({ to, subject, html, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !to) {
    return { sent: false, reason: "Email provider not configured" };
  }

  const from = process.env.EMAIL_FROM || "ChatterlyAI <onboarding@resend.dev>";

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: [to], subject, html, text }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error("Resend email failed:", res.status, errText);
      return { sent: false, reason: `Provider HTTP ${res.status}` };
    }
    return { sent: true };
  } catch (err) {
    console.error("Email send error:", err.message);
    return { sent: false, reason: err.message };
  }
}
