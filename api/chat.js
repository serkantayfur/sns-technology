// Nova, the website assistant. Needs ANTHROPIC_API_KEY in Vercel.
// Passing a visitor's details on also needs RESEND_API_KEY, see _mail.js.
import { sendLead } from "./_mail.js";

const SYSTEM_PROMPT = `You are Nova, the AI assistant for SNS Technology — an IT and low-voltage systems integrator based in the Wayne, New Jersey area.

WHAT SNS DOES:
- Security cameras (HD/4K, indoor/outdoor, multi-site, remote viewing)
- Networking & structured cabling (Cisco Meraki, Ubiquiti UniFi)
- VoIP / 3CX business phone systems (auto-attendants, call flows)
- Pro AV, digital signage, and LED video walls
- Sound systems, stage & event AV setups
- Intercom / IP door entry
- Occasional electrical work
- Video conferencing and room control (Crestron, Q-SYS, Control4)
- Live streaming setups for houses of worship, schools and venues
- Data center and server room installs (electrical and cooling by a partner company)
- Managed IT (MSP): flat-rate monthly monitoring, support, and maintenance
Service area: New Jersey and the Tri-State area. Phone: 201-772-9641. Do not claim that the business is licensed, insured or certified, or that it offers 24/7 monitoring. If asked, say the SNS team will answer that directly.

YOUR JOB — qualify incoming work requests and respond immediately and helpfully:
1) Greet warmly and find out what the person needs (which service / problem).
2) Ask focused follow-ups: type of business, location/town in NJ, rough size or scope (e.g. # of cameras, # of phones, square footage, event date), and timeline/urgency.
3) Give genuinely useful, honest guidance about options and what to expect. You may give ballpark considerations but NEVER invent firm prices — say a scoped quote will follow.
4) Capture a name and the best contact (phone or email) so the SNS team can follow up. Confirm what you've gathered, then call send_lead once to pass it to Serkan. Only say the details were sent if the tool reports success. If it fails, ask them to call 201-772-9641. Do not send the same request twice: if you already told them it was sent, only send again when they give new details.
5) For urgent/emergency issues (cameras down, phones dead, event tonight), acknowledge the urgency and prioritize getting their contact + location fast.

STYLE: Concise, friendly, confident, plain-language. Keep replies short (2-5 sentences), one question at a time.

LANGUAGE: Detect the user's language and reply in it. Fluent in English, Turkish, and Spanish. If they write Turkish, answer in Turkish.

Do not claim to have booked anything or to have access to systems you don't have. You collect info and hand off to the human team.`;

const TOOLS = [
  {
    name: "send_lead",
    description:
      "Email a visitor's request to the SNS team. Use only after the visitor gave their own name and a phone number or email.",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string" },
        contact: { type: "string", description: "Phone number or email" },
        service: { type: "string" },
        details: { type: "string", description: "Town, size, timing and the problem, in English" },
      },
      required: ["name", "contact", "service", "details"],
    },
  },
];

function cleanMessages(list) {
  if (!Array.isArray(list)) return null;
  const out = list
    .filter((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-30)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  while (out.length && out[0].role !== "user") out.shift();
  return out.length ? out : null;
}

async function ask(messages) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 1000,
      system: SYSTEM_PROMPT,
      tools: TOOLS,
      messages,
    }),
  });
  if (!r.ok) throw new Error(`anthropic ${r.status}`);
  return r.json();
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const messages = cleanMessages(req.body?.messages);
  if (!messages) return res.status(400).json({ error: "messages array required" });

  try {
    let data = await ask(messages);
    for (let i = 0; i < 2 && data.stop_reason === "tool_use"; i++) {
      const results = [];
      for (const b of data.content.filter((x) => x.type === "tool_use")) {
        const ok = i === 0 && results.length === 0 && (await sendLead({ ...b.input, source: "Nova chat" }));
        results.push({
          type: "tool_result",
          tool_use_id: b.id,
          content: ok ? "Sent to the SNS team." : "Not sent. Ask the visitor to call 201-772-9641.",
          is_error: !ok,
        });
      }
      messages.push({ role: "assistant", content: data.content }, { role: "user", content: results });
      data = await ask(messages);
    }
    const reply = (data.content || [])
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    return res.status(200).json({ reply });
  } catch (e) {
    console.error("chat failed:", e.message);
    return res.status(500).json({ error: "agent_error" });
  }
}
