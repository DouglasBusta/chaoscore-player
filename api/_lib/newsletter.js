// Newsletter "drop": an email to everyone who asked for it (user_metadata.newsletter === true, consent kept with
// its date), from drop@lookapp.org, when a new song or a shop drop comes out. Every email has its own unsubscribe link.
import crypto from "node:crypto";
import { SUPABASE_URL } from "./bustacraft.js";

const FROM = () => process.env.DROP_FROM_EMAIL || "Douglas Busta <drop@lookapp.org>";
const REPLY_TO = () => process.env.DROP_REPLY_TO || "prod.douglasbusta@gmail.com";
const SITE = () => process.env.PUBLIC_SITE_URL || "https://lookapp.org";

function serviceKey() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY mancante");
  return key;
}
async function admin(path, options = {}) {
  const key = serviceKey();
  const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/${path}`, {
    ...options, headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const text = await r.text();
  const data = text ? JSON.parse(text) : null;
  if (!r.ok) throw new Error(data?.msg || data?.message || `Supabase auth ${r.status}`);
  return data;
}

// unsubscribe links: signed per user, they never expire
const unsubKey = () => crypto.createHash("sha256").update("bc-unsubscribe|" + serviceKey()).digest();
export const unsubSig = (id) => crypto.createHmac("sha256", unsubKey()).update(String(id)).digest("base64url").slice(0, 32);
const unsubLink = (id) => `${SITE()}/api/bustacraft?a=unsubscribe&u=${id}&t=${unsubSig(id)}`;

export async function subscribers() {
  const out = [];
  for (let page = 1; page < 100; page++) {
    const d = await admin(`users?page=${page}&per_page=1000`);
    const users = d?.users || [];
    for (const u of users) {
      if (u.user_metadata?.newsletter === true && u.email && u.email_confirmed_at && !u.banned_until) out.push({ id: u.id, email: u.email });
    }
    if (users.length < 1000) break;
  }
  return out;
}

const esc = (s) => String(s || "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export function dropHtml({ title, text, link, linkLabel, image }, unsubscribe) {
  const paragraphs = esc(text).split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px;line-height:1.6">${p.replace(/\n/g, "<br>")}</p>`).join("");
  return `<div style="background:#070107;padding:28px 14px;font-family:Arial,Helvetica,sans-serif;color:#f4e9ec">
  <div style="max-width:520px;margin:0 auto;background:#14040b;border:1px solid #5a1424;border-radius:18px;padding:26px 24px">
    <div style="font-size:11px;letter-spacing:.24em;color:#ff5a76;text-transform:uppercase;margin-bottom:14px">Douglas Busta · drop</div>
    ${image ? `<img src="${esc(image)}" alt="" style="width:100%;border-radius:12px;margin:0 0 18px;display:block">` : ""}
    <h1 style="font-size:26px;line-height:1.15;margin:0 0 14px;color:#fff">${esc(title)}</h1>
    ${paragraphs}
    ${link ? `<p style="margin:22px 0 6px"><a href="${esc(link)}" style="display:inline-block;background:#ff2a4f;color:#fff;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:999px">${esc(linkLabel || "Ascolta ora")}</a></p>` : ""}
  </div>
  <p style="max-width:520px;margin:16px auto 0;font-size:11px;line-height:1.5;color:#9a7f86;text-align:center">
    Ricevi questa email perché l'hai chiesto sul tuo account di <a href="${SITE()}" style="color:#9a7f86">lookapp.org</a>.
    <a href="${unsubscribe}" style="color:#ff8aa0">Non voglio più ricevere queste email</a>.
  </p></div>`;
}

// sends in batches of 100 (Resend batch API); returns how many went out
export async function sendDrop(message, recipients) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY mancante");
  if (!message.subject || !message.title) throw new Error("Mancano oggetto o titolo");
  let sent = 0;
  for (let i = 0; i < recipients.length; i += 100) {
    const chunk = recipients.slice(i, i + 100).map((r) => {
      const unsubscribe = unsubLink(r.id);
      return {
        from: FROM(), to: [r.email], reply_to: REPLY_TO(), subject: message.subject,
        html: dropHtml(message, unsubscribe),
        text: `${message.title}\n\n${message.text || ""}\n\n${message.link || ""}\n\nPer non ricevere più queste email: ${unsubscribe}`,
        headers: { "List-Unsubscribe": `<${unsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
      };
    });
    const r = await fetch("https://api.resend.com/emails/batch", {
      method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(chunk)
    });
    if (!r.ok) throw new Error(`Invio fallito dopo ${sent} email (Resend ${r.status}: ${(await r.text()).slice(0, 200)})`);
    sent += chunk.length;
  }
  return sent;
}

export async function unsubscribe(id, sig) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id || "")) || sig !== unsubSig(id)) return false;
  const user = await admin(`users/${id}`);
  const meta = { ...(user?.user_metadata || {}), newsletter: false, newsletter_unsubscribed_at: new Date().toISOString() };
  await admin(`users/${id}`, { method: "PUT", body: JSON.stringify({ user_metadata: meta }) });
  return true;
}
