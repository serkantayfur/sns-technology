// Receives the quote form and emails it to the SNS inbox.
import { sendLead } from "./_mail.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const body = req.body && typeof req.body === "object" ? req.body : {};
  // Hidden field: people never fill it in, spam bots do.
  if (body.website) return res.status(200).json({ ok: true });
  if (!String(body.name ?? "").trim() || !String(body.contact ?? "").trim())
    return res.status(400).json({ error: "name and contact required" });
  const ok = await sendLead({ ...body, source: "Quote form" });
  return ok ? res.status(200).json({ ok: true }) : res.status(502).json({ error: "not_sent" });
}
