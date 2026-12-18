import { receiptHtml } from "./sale.js";
// BustaCraft store + Busta Hub: catalogue, prices, signed licences, database and e-mail helpers.
// Files under api/_lib are not deployed as functions (Vercel ignores names starting with "_").
import crypto from "node:crypto";

export const SUPABASE_URL = "https://giixvsfwsguudrvvbmkj.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Ae2dmdo-KYyNxcVntZg_2Q_xkWq5Bzm";

// Prices in euro cents: "was" is shown struck through, "price" is what is paid.
export const CATALOG = [
  { id: "forge",     name: "BustaCraft Forge",      was: 3999, price: 2999, kind: "Synth" },
  { id: "choppalo",  name: "BustaCraft Choppalo",   was: 1999, price: 1499, kind: "Voice editor" },
  { id: "voiceless", name: "BustaCraft Voiceless",  was: 1999, price: 1499, kind: "Stem separator" },
  { id: "box",       name: "BustaCraft BoX",        was: 3999, price: 2999, kind: "Beatbox to MIDI" },
  { id: "granello",  name: "BustaCraft Granello",   was: 1999, price: 1499, kind: "Granular sampler" },
  { id: "flexon",    name: "BustaCraft Flexon",     was: 1999, price: 1499, kind: "FX pedalboard" },
  { id: "verbero",   name: "BustaCraft Verbero",    was: 1999, price: 1499, kind: "Reverb" },
  { id: "unecho",    name: "BustaCraft UnEcho",     was: 1999, price: 1499, kind: "De-reverb / de-noise" },
  { id: "atmosriser",name: "BustaCraft AtmosRiser", was: 1999, price: 1499, kind: "Riser designer" },
  { id: "diskbreak", name: "BustaCraft DiskBreak",  was: 1999, price: 1499, kind: "Stretch / stutter" },
  { id: "freakener", name: "BustaCraft Freakener",  was: 1999, price: 1499, kind: "Lo-fi tape" },
  { id: "bustop",    name: "BustaCraft Tape BuStop",was: 1999, price: 1499, kind: "Tape stop" },
  { id: "tremulo",   name: "BustaCraft Tremulo",    was: 1999, price: 1499, kind: "Tremolo" },
  { id: "kickbuster",name: "BustaCraft KickBuster", was: 1499, price: 670,  kind: "Kick pump / ducker" },
  { id: "uayyay",    name: "BustaCraft UaYYaY",     was: 1999, price: 1499, kind: "Talking bass filter" },
  { id: "deruin",    name: "BustaCraft DeRuin",     was: 1499, price: 799,  kind: "Declip · Declick · Deplosive · Debleed" },
  { id: "reconstructor", name: "BustaCraft ReConstructor", was: 1999, price: 999, kind: "Rebuilds breaks and holes" },
  { id: "boia",      name: "BustaCraft BOIA",       was: 1999, price: 1499, kind: "Analog saturation" },
  { id: "delaykid",  name: "BustaCraft DelayKid",   was: 1999, price: 1499, kind: "Echo / delay" },
  { id: "total",     name: "BustaCraft Total Bundle", was: 8999, price: 4999, kind: "Every plugin" },
  { id: "restoration", name: "BustaCraft Audio Restoration Bundle", was: 3999, price: 1999, kind: "DeRuin + UnEcho + ReConstructor", bundle: ["deruin", "unecho", "reconstructor"] },
  // free for every account, installed from Busta Hub: vocals + beat only, 320 kbps MP3
  { id: "voiceless-demo", name: "BustaCraft Voiceless Demo", was: 0, price: 0, kind: "Free demo", free: true }
];
// Christmas sale: the discounted "price" is valid until 8 January 2027 00:00 (Italy); from then on everything costs "was".
export const SALE_ENDS = Date.parse("2027-01-08T00:00:00+01:00");
export const saleOn = () => Date.now() < SALE_ENDS;
for (const p of CATALOG) {
  const sale = p.price;
  Object.defineProperty(p, "price", { enumerable: true, get: () => (p.free || saleOn() ? sale : p.was) });
}
export const FREE_IDS = CATALOG.filter((p) => p.free).map((p) => p.id);
export const PLUGIN_IDS = CATALOG.filter((p) => p.id !== "total" && !p.bundle && !p.free).map((p) => p.id);
export const productById = (id) => CATALOG.find((p) => p.id === id);

// The products a set of licences unlocks ("total" = every plugin).
export function expandProducts(products) {
  const set = new Set();
  for (const p of products) {
    if (p === "total") PLUGIN_IDS.forEach((id) => set.add(id));
    else if (productById(p)?.bundle) productById(p).bundle.forEach((id) => set.add(id)); // smaller bundles (Audio Restoration)
    else if (PLUGIN_IDS.includes(p) || FREE_IDS.includes(p)) set.add(p);
  }
  return [...set].sort();
}

// Cart from the browser -> checked items and the total the server will charge (never trust client prices).
export function priceCart(items) {
  if (!Array.isArray(items) || items.length === 0) throw new Error("Carrello vuoto");
  const ids = [...new Set(items.map((i) => String(i.id || i)))];
  const products = ids.map((id) => {
    const p = productById(id);
    if (!p || p.free) throw new Error(`Prodotto non valido: ${id}`);
    return p;
  });
  // The bundle already contains everything: buying it with single plugins only charges the bundle.
  let chosen = products.some((p) => p.id === "total") ? [productById("total")] : products;
  // a smaller bundle already contains its plugins: they are not charged twice
  const inBundles = new Set(chosen.filter((p) => p.bundle).flatMap((p) => p.bundle));
  chosen = chosen.filter((p) => p.bundle || !inBundles.has(p.id));
  return { products: chosen, totalCents: chosen.reduce((s, p) => s + p.price, 0) };
}

// ------------------------------------------------------------------------------------------ licences
// Code typed in Busta Hub: BC-XXXX-XXXX-XXXX-XXXX (no 0/O/1/I so it is easy to read aloud).
export function newLicenseCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(16);
  let s = "";
  for (let i = 0; i < 16; i++) s += alphabet[bytes[i] % alphabet.length];
  return `BC-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}`;
}

// The licence file the plugins check: RSA-2048 / SHA-256 (PKCS#1 v1.5) over a fixed text, so a copy for
// another account or another computer, or with one more product, fails the check.
export function signLicense({ email, machineId, products }) {
  const pem = (process.env.BC_LICENSE_PRIVATE_KEY || "").replace(/\\n/g, "\n");
  if (!pem.includes("PRIVATE KEY")) throw new Error("BC_LICENSE_PRIVATE_KEY mancante su Vercel");
  const issued = Math.floor(Date.now() / 1000);
  const list = expandProducts(products);
  const payload = `BCLIC1|${String(email).toLowerCase()}|${machineId}|${list.join(",")}|${issued}`;
  const signature = crypto.sign("sha256", Buffer.from(payload, "utf8"), pem).toString("base64");
  return { version: 1, email: String(email).toLowerCase(), machine: machineId, products: list, issued, payload, signature };
}

// ------------------------------------------------------------------------------------------ database
export async function db(path, options = {}) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY mancante");
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) throw new Error(data?.message || data?.hint || `Database ${response.status}`);
  return data;
}

// The logged-in user from a Supabase access token (Busta Hub and the site send it as Bearer).
export async function userFromRequest(req) {
  const auth = String(req.headers.authorization || "");
  if (!auth.startsWith("Bearer ")) return null;
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: auth }
  });
  if (!response.ok) return null;
  const user = await response.json();
  return user?.id ? user : null;
}

export function isOwner(user) {
  const owners = String(process.env.BC_ADMIN_EMAILS || process.env.ORDER_ADMIN_EMAIL || "")
    .toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  return !!user?.email && owners.includes(user.email.toLowerCase());
}

// The database records the order and all licences together. Retries reuse their original codes.
export async function fulfilOrder({ orderRef, email, productIds, amountCents, provider }) {
  const recipient = String(email || "").trim().toLowerCase();
  if (!recipient || !recipient.includes("@")) throw new Error("Email acquirente mancante");
  const rows = await db("rpc/bc_fulfil_order", {
    method: "POST",
    body: JSON.stringify({
      p_order_ref: orderRef,
      p_email: recipient,
      p_products: productIds,
      p_amount_cents: amountCents,
      p_provider: provider,
      p_codes: productIds.map(() => newLicenseCode())
    })
  });
  if (!rows.length) throw new Error("Nessuna licenza generata");
  const licences = rows.map(({ product, code }) => ({ product, code }));
  if (rows[0].email_sent_at) return { already: true, licences };

  const key = `bustacraft-order/${crypto.createHash("sha256").update(orderRef).digest("hex")}`;
  const receipt = amountCents > 0 ? receiptHtml({
    ref: orderRef, totalCents: amountCents, buyer: recipient,
    items: productIds.map((id) => ({ name: productById(id)?.name || id, qty: 1, cents: productById(id)?.price || 0 }))
  }) : "";
  await mailCodes(recipient, licences, "Grazie per l'acquisto", key, receipt);
  await db(`bc_orders?order_ref=eq.${encodeURIComponent(orderRef)}&email_sent_at=is.null`, {
    method: "PATCH",
    body: JSON.stringify({ email_sent_at: new Date().toISOString() })
  });
  return { licences };
}

export async function mailCodes(email, licences, title, idempotencyKey, receipt = "") {
  const key = process.env.RESEND_API_KEY;
  if (!key && idempotencyKey) throw new Error("RESEND_API_KEY mancante");
  if (!key) return;
  const from = process.env.ORDER_FROM_EMAIL || "BustaCraft <orders@lookapp.org>";
  const lines = licences.map((l) => `<tr><td style="padding:6px 12px">${productById(l.product)?.name || l.product}</td><td style="padding:6px 12px;font-family:monospace;font-size:16px"><b>${l.code}</b></td></tr>`).join("");
  const html = `<div style="font-family:Arial,sans-serif;background:#030b1a;color:#edf4ff;padding:24px">
    <h2 style="color:#a5ff28">${title}</h2>
    <p>Ecco i tuoi codici BustaCraft. Scarica <b>Busta Hub</b> da <a style="color:#55d5ff" href="https://lookapp.org/bustacraft">lookapp.org/bustacraft</a>, accedi con questa email e premi <b>Attiva codice</b>.</p>
    <table style="border-collapse:collapse;background:#08152b;border:1px solid #4663a2">${lines}</table>
    <p style="color:#b0c4e8;font-size:12px">Ogni codice funziona su 3 computer del tuo account.</p></div>${receipt ? `<div style="background:#fff;color:#111;padding:4px 24px 24px">${receipt}</div>` : ""}`;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {})
    },
    body: JSON.stringify({ from, to: [email], subject: "I tuoi codici BustaCraft", html })
  });
  if (!response.ok && idempotencyKey) throw new Error(`Invio dei codici fallito (Resend ${response.status})`);
}
