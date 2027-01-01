// Emails a website request to the SNS inbox through Resend.
// In Vercel, set RESEND_API_KEY. The sns-technology.com domain must be verified in Resend.
// Optional: LEAD_TO and LEAD_FROM change the addresses.
const line = (v, max) => String(v ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max);

export async function sendLead(input) {
  const name = line(input?.name, 120);
  const contact = line(input?.contact, 160);
  const service = line(input?.service, 120) || "Not given";
  const details = String(input?.details ?? "").trim().slice(0, 1500) || "Not given";
  const source = line(input?.source, 40);
  if (!name || !contact) return false;
  if (!process.env.RESEND_API_KEY) {
    console.error("lead not sent: RESEND_API_KEY is missing");
    return false;
  }

  const email = {
    from: process.env.LEAD_FROM || "SNS Website <website@sns-technology.com>",
    to: [process.env.LEAD_TO || "info@sns-technology.com"],
    subject: `New website request: ${service} (${name})`,
    text: `Name: ${name}\nContact: ${contact}\nService: ${service}\nFrom: ${source}\n\n${details}\n`,
  };
  if (/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(contact)) email.reply_to = contact;

  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
      body: JSON.stringify(email),
    });
    if (!r.ok) console.error("lead not sent: resend", r.status);
    return r.ok;
  } catch (e) {
    console.error("lead not sent:", e.message);
    return false;
  }
}
