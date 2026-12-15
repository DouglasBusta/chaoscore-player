// BustaCraft store and Busta Hub API: one function, the action in ?a= (the Hobby plan allows 12 functions).
//   GET  catalog                      prices and products (public)
//   POST stripe-checkout {items,email} -> Stripe Checkout URL (licences are created by the Stripe webhook)
//   POST paypal-create   {items,email} -> PayPal order id;  POST paypal-capture {orderID} -> licences
//   POST activate {code,machineId,machineName}   (login)  attaches the code to the account and this computer
//   GET  licenses?machine=ID                     (login)  owned products, codes and the signed licence file
//   POST request {product,message}               (login)  asks the owner to unlock a plugin for free
//   POST deactivate {machineId}                  (login)  frees this computer on the account's licences
//   GET  admin-requests / POST admin-decide {id,approve}  (owner only)
//   GET  downloads?platform=mac-arm64|mac-x64|win-x64|linux-x64  (login)  what Busta Hub installs, with signed links
//   GET  file?n=&e=&s=                                    signed link -> 302 to the private GitHub release file
//   GET  newsletter-count / POST newsletter-send {subject,title,text,link,linkLabel,image,test}  (owner only)
//   GET|POST unsubscribe?u=&t=                            signed link in every newsletter email
import {
  CATALOG, PLUGIN_IDS, FREE_IDS, productById, priceCart, expandProducts, signLicense, newLicenseCode,
  db, userFromRequest, isOwner, fulfilOrder, mailCodes
} from "./_lib/bustacraft.js";
import Stripe from "stripe";
import { checkoutExtras } from "./_lib/sale.js";
import crypto from "node:crypto";
import { PACKAGES, PACKAGES_VERSION } from "./_lib/packages.js";
import { subscribers, sendDrop, unsubscribe } from "./_lib/newsletter.js";

// Plugin files live in a private GitHub release. Busta Hub gets links to ?a=file signed for 24 hours;
// that action swaps a valid link for GitHub's own short-lived download URL.
const PKG_REPO = "DouglasBusta/bustacraft-downloads", PKG_TAG = "packages-" + PACKAGES_VERSION;
const linkKey = () => {
  const secret = process.env.BC_LICENSE_PRIVATE_KEY || "";
  if (!secret.includes("PRIVATE KEY")) throw new Error("BC_LICENSE_PRIVATE_KEY mancante su Vercel"); // never sign with an empty key
  return crypto.createHash("sha256").update("bc-download|" + secret).digest();
};
const linkSig = (name, exp) => crypto.createHmac("sha256", linkKey()).update(`${name}|${exp}`).digest("base64url");
function signedLink(req, name) {
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600;
  const site = process.env.PUBLIC_SITE_URL || `https://${req.headers.host}`;
  return `${site}/api/bustacraft?a=file&n=${encodeURIComponent(name)}&e=${exp}&s=${linkSig(name, exp)}`;
}
let assetIds = null;
async function githubAsset(name) {
  const token = process.env.BC_GITHUB_TOKEN;
  if (!token) throw new Error("BC_GITHUB_TOKEN mancante su Vercel");
  const gh = (url, extra = {}) => fetch(url, { ...extra, headers: { Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28", ...(extra.headers || {}) } });
  if (!assetIds) {
    const r = await gh(`https://api.github.com/repos/${PKG_REPO}/releases/tags/${PKG_TAG}`);
    if (!r.ok) throw new Error(`Archivio download non raggiungibile (${r.status})`);
    const rel = await r.json(); assetIds = {};
    for (let page = 1; ; page++) {
      const list = await (await gh(`https://api.github.com/repos/${PKG_REPO}/releases/${rel.id}/assets?per_page=100&page=${page}`)).json();
      list.forEach((a) => { assetIds[a.name] = a.id; });
      if (list.length < 100) break;
    }
  }
  if (!assetIds[name]) return null;
  const r = await gh(`https://api.github.com/repos/${PKG_REPO}/releases/assets/${assetIds[name]}`, { headers: { Accept: "application/octet-stream" }, redirect: "manual" });
  return r.headers.get("location");
}

const PAYPAL_API = process.env.PAYPAL_ENV === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";

async function paypalToken() {
  const id = process.env.PAYPAL_CLIENT_ID, secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!id || !secret) throw new Error("PayPal non configurato");
  const r = await fetch(`${PAYPAL_API}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials"
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d?.error_description || "PayPal token error");
  return d.access_token;
}

const euro = (cents) => (cents / 100).toFixed(2);
const send = (res, status, body) => res.status(status).json(body);

async function ownedLicences(user) {
  // Licences attached to the account, plus the ones bought with its e-mail and not yet attached.
  const byUser = await db(`bc_licenses?user_id=eq.${user.id}&revoked=eq.false&select=*`);
  const byEmail = await db(`bc_licenses?email=eq.${encodeURIComponent(user.email.toLowerCase())}&user_id=is.null&revoked=eq.false&select=*`);
  return [...byUser, ...byEmail];
}

// Marks this computer on each licence (up to max_machines) and returns the products it may run.
async function productsForMachine(user, licences, machineId, machineName) {
  const products = [];
  for (const l of licences) {
    if (!l.user_id) await db(`bc_licenses?id=eq.${l.id}`, { method: "PATCH", body: JSON.stringify({ user_id: user.id }) });
    const acts = await db(`bc_activations?license_id=eq.${l.id}&select=machine_id`);
    const known = acts.some((a) => a.machine_id === machineId);
    if (!known && acts.length >= (l.max_machines || 3)) continue;
    if (known) await db(`bc_activations?license_id=eq.${l.id}&machine_id=eq.${encodeURIComponent(machineId)}`, { method: "PATCH", body: JSON.stringify({ last_seen: new Date().toISOString() }) });
    else await db("bc_activations", { method: "POST", body: JSON.stringify({ license_id: l.id, machine_id: machineId, machine_name: machineName || null }) });
    products.push(l.product);
  }
  return products;
}

export default async function handler(req, res) {
  const action = String(req.query?.a || "");
  try {
    if (action === "catalog") {
      // "updated" = newest package version of the product, for the "last updated" order on the site.
      const updated = {};
      for (const p of PACKAGES) if ((p.kind || "plugin") === "plugin" && String(p.version) > (updated[p.product] || "")) updated[p.product] = String(p.version);
      return send(res, 200, { ok: true, products: CATALOG.map((p) => ({ ...p, updated: updated[p.id] || "" })) });
    }

    if (action === "stripe-checkout" && req.method === "POST") {
      const { items, email, consent } = req.body || {};
      if (consent !== true) return send(res, 400, { ok: false, error: "Spunta la casella sul recesso per ricevere subito i codici." });
      if (!email || !String(email).includes("@")) return send(res, 400, { ok: false, error: "Email non valida" });
      const { products } = priceCart(items);
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
      const site = process.env.PUBLIC_SITE_URL || "https://lookapp.org";
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer_email: email,
        line_items: products.map((p) => ({ quantity: 1, price_data: { currency: "eur", unit_amount: p.price, product_data: { name: p.name } } })),
        success_url: `${site}/bustacraft/?paid=1&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${site}/bustacraft/?cancelled=1`,
        metadata: { kind: "bustacraft", products: products.map((p) => p.id).join(","), regime: "vendita-occasionale" },
        ...checkoutExtras("digital")
      });
      return send(res, 200, { ok: true, url: session.url });
    }

    if (action === "paypal-create" && req.method === "POST") {
      const { items, email, consent } = req.body || {};
      if (consent !== true) return send(res, 400, { ok: false, error: "Spunta la casella sul recesso per ricevere subito i codici." });
      if (!email || !String(email).includes("@")) return send(res, 400, { ok: false, error: "Email non valida" });
      const { products, totalCents } = priceCart(items);
      const customId = `bustacraft:${products.map((p) => p.id).join(",")}:${String(email).trim().toLowerCase()}`;
      if (customId.length > 127) {
        return send(res, 400, { ok: false, error: "Per questo carrello usa il pagamento con carta." });
      }
      const token = await paypalToken();
      const r = await fetch(`${PAYPAL_API}/v2/checkout/orders`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          intent: "CAPTURE",
          purchase_units: [{
            amount: { currency_code: "EUR", value: euro(totalCents) },
            description: "BustaCraft plugins",
            custom_id: customId
          }]
        })
      });
      const order = await r.json();
      if (!r.ok) throw new Error(order?.message || "PayPal order error");
      return send(res, 200, { ok: true, id: order.id });
    }

    if (action === "paypal-capture" && req.method === "POST") {
      const { orderID } = req.body || {};
      if (typeof orderID !== "string" || !/^[a-zA-Z0-9]+$/.test(orderID)) {
        return send(res, 400, { ok: false, error: "Ordine PayPal non valido" });
      }
      const token = await paypalToken();
      const orderUrl = `${PAYPAL_API}/v2/checkout/orders/${orderID}`;
      let r = await fetch(`${orderUrl}/capture`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }
      });
      let capture = await r.json();
      if (!r.ok && capture.details?.some((d) => d.issue === "ORDER_ALREADY_CAPTURED")) {
        // A previous attempt took the payment but could have failed to deliver the licences.
        r = await fetch(orderUrl, { headers: { Authorization: `Bearer ${token}` } });
        capture = await r.json();
      }
      if (!r.ok || capture.status !== "COMPLETED") throw new Error(capture?.message || "Pagamento PayPal non completato");
      const unit = capture.purchase_units?.[0];
      const paid = unit?.payments?.captures?.[0];
      const metadata = /^bustacraft:([^:]+):(.+)$/.exec(String(paid?.custom_id || unit?.custom_id || ""));
      if (!metadata || !metadata[2].includes("@")) throw new Error("Ordine PayPal non riconosciuto");
      const [, list, email] = metadata;
      const { products, totalCents } = priceCart(list.split(","));
      if (paid?.status !== "COMPLETED" || paid.amount?.currency_code !== "EUR"
          || Math.round(Number(paid.amount?.value || 0) * 100) !== totalCents) {
        throw new Error("Pagamento PayPal non corrisponde");
      }
      await fulfilOrder({ orderRef: `paypal:${orderID}`, email, productIds: products.map((p) => p.id), amountCents: totalCents, provider: "paypal" });
      return send(res, 200, { ok: true });
    }

    if (action === "file") {
      const name = String(req.query?.n || ""), exp = Number(req.query?.e || 0), sig = String(req.query?.s || "");
      const good = Buffer.from(linkSig(name, exp));
      if (!name || exp < Date.now() / 1000 || sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), good)) {
        return send(res, 403, { ok: false, error: "Link di download scaduto: riapri Busta Hub" });
      }
      const location = await githubAsset(name);
      if (!location) return send(res, 404, { ok: false, error: "File non trovato" });
      res.setHeader("Cache-Control", "no-store");
      return res.redirect(302, location);
    }

    // ---------------------------------------------------------------- logged-in actions
    if (action === "unsubscribe") {
      const ok = await unsubscribe(req.query?.u, String(req.query?.t || ""));
      if (req.method === "POST") return send(res, ok ? 200 : 400, { ok }); // one-click from the mail app
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.status(ok ? 200 : 400).send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Newsletter</title><body style="margin:0;background:#070107;color:#f4e9ec;font-family:Arial,sans-serif;display:grid;place-items:center;min-height:100vh;text-align:center;padding:24px">
<div><h1 style="font-size:24px">${ok ? "Fatto: niente più email." : "Link non valido."}</h1>
<p style="opacity:.7">${ok ? "Non riceverai più le email dei nuovi pezzi e dei drop. Puoi riattivarle dal tuo account." : "Prova a disiscriverti dal tuo account su lookapp.org."}</p>
<p><a style="color:#ff5a76" href="/account">Il mio account</a></p></div></body>`);
    }

    const user = await userFromRequest(req);
    const needUser = () => { if (!user) { send(res, 401, { ok: false, error: "Accedi al tuo account" }); return false; } return true; };

    if (action === "activate" && req.method === "POST") {
      if (!needUser()) return;
      const code = String(req.body?.code || "").trim().toUpperCase();
      const machineId = String(req.body?.machineId || "").slice(0, 200);
      if (!/^BC-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) return send(res, 400, { ok: false, error: "Codice non valido" });
      if (!machineId) return send(res, 400, { ok: false, error: "Computer non riconosciuto" });
      const [licence] = await db(`bc_licenses?code=eq.${code}&select=*`);
      if (!licence || licence.revoked) return send(res, 404, { ok: false, error: "Codice inesistente" });
      if (licence.user_id && licence.user_id !== user.id) return send(res, 403, { ok: false, error: "Codice già usato da un altro account" });
      const allowed = await productsForMachine(user, [licence], machineId, req.body?.machineName);
      if (!allowed.length) return send(res, 403, { ok: false, error: `Codice già attivo su ${licence.max_machines} computer` });
      const all = await productsForMachine(user, await ownedLicences(user), machineId, req.body?.machineName);
      return send(res, 200, { ok: true, activated: licence.product, license: signLicense({ email: user.email, machineId, products: all }) });
    }

    if (action === "licenses") {
      if (!needUser()) return;
      const machineId = String(req.query?.machine || "").slice(0, 200);
      const licences = await ownedLicences(user);
      const products = machineId ? await productsForMachine(user, licences, machineId, req.query?.name) : [];
      return send(res, 200, {
        ok: true,
        email: user.email,
        owner: isOwner(user),
        codes: licences.map((l) => ({ product: l.product, code: l.code, source: l.source })),
        products: expandProducts([...(isOwner(user) ? ["total"] : licences.map((l) => l.product)), ...FREE_IDS]),
        license: machineId ? signLicense({ email: user.email, machineId, products: isOwner(user) ? ["total"] : products }) : null
      });
    }

    // Frees this computer's slot on every licence of the account (Busta Hub > Settings > Licences).
    if (action === "deactivate" && req.method === "POST") {
      if (!needUser()) return;
      const machineId = String(req.body?.machineId || "").slice(0, 200);
      const licences = await db(`bc_licenses?user_id=eq.${user.id}&select=id`);
      for (const l of licences) await db(`bc_activations?license_id=eq.${l.id}&machine_id=eq.${encodeURIComponent(machineId)}`, { method: "DELETE" });
      return send(res, 200, { ok: true });
    }

    if (action === "request" && req.method === "POST") {
      if (!needUser()) return;
      const product = String(req.body?.product || "");
      if (!productById(product)) return send(res, 400, { ok: false, error: "Plugin non valido" });
      const pending = await db(`bc_unlock_requests?user_id=eq.${user.id}&product=eq.${product}&status=eq.pending&select=id`);
      if (pending.length) return send(res, 200, { ok: true, already: true, requestId: pending[0].id });
      const [created] = await db("bc_unlock_requests?select=id", { method: "POST", body: JSON.stringify({ user_id: user.id, email: user.email, product, message: String(req.body?.message || "").slice(0, 500) }) });
      return send(res, 200, { ok: true, requestId: created.id });
    }

    if (action === "admin-requests") {
      if (!needUser()) return;
      if (!isOwner(user)) return send(res, 403, { ok: false, error: "Solo il proprietario" });
      const id = req.query?.id;
      if (id && !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) return send(res, 400, { ok: false, error: "Link non valido" });
      const rows = await db(id ? `bc_unlock_requests?id=eq.${id}&select=*` : "bc_unlock_requests?select=*&order=created_at.desc&limit=200");
      return send(res, 200, { ok: true, requests: rows });
    }

    if (action === "admin-decide" && req.method === "POST") {
      if (!needUser()) return;
      if (!isOwner(user)) return send(res, 403, { ok: false, error: "Solo il proprietario" });
      const { id, approve } = req.body || {};
      const [request] = await db(`bc_unlock_requests?id=eq.${encodeURIComponent(id)}&select=*`);
      if (!request || request.status !== "pending") return send(res, 404, { ok: false, error: "Richiesta non trovata" });
      const pendingPath = `bc_unlock_requests?id=eq.${request.id}&status=eq.pending`;
      if (!approve) {
        const rejected = await db(pendingPath + "&license_code=is.null", { method: "PATCH", body: JSON.stringify({ status: "rejected", decided_at: new Date().toISOString() }) });
        return rejected.length ? send(res, 200, { ok: true }) : send(res, 409, { ok: false, error: "Approvazione già in corso" });
      }
      let code = request.license_code;
      if (!code) {
        const [reserved] = await db(pendingPath + "&license_code=is.null", { method: "PATCH", body: JSON.stringify({ license_code: newLicenseCode() }) });
        if (!reserved) return send(res, 409, { ok: false, error: "La richiesta è già in elaborazione" });
        code = reserved.license_code;
      }
      const gift = { code, product: request.product, email: request.email, user_id: request.user_id, source: "gift", order_ref: `request:${request.id}` };
      await db("bc_licenses?on_conflict=code", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(gift) });
      await mailCodes(request.email, [gift], "La tua richiesta BustaCraft è stata approvata", `gift-${request.id}`);
      await db(pendingPath, { method: "PATCH", body: JSON.stringify({ status: "approved", decided_at: new Date().toISOString() }) });
      return send(res, 200, { ok: true, code });
    }

    if (action === "newsletter-count") {
      if (!needUser()) return;
      if (!isOwner(user)) return send(res, 403, { ok: false, error: "Solo il proprietario" });
      return send(res, 200, { ok: true, count: (await subscribers()).length });
    }

    if (action === "newsletter-send" && req.method === "POST") {
      if (!needUser()) return;
      if (!isOwner(user)) return send(res, 403, { ok: false, error: "Solo il proprietario" });
      const b = req.body || {};
      const message = { subject: String(b.subject || "").slice(0, 150), title: String(b.title || "").slice(0, 150), text: String(b.text || "").slice(0, 4000),
        link: /^https:\/\//.test(String(b.link || "")) ? String(b.link) : "", linkLabel: String(b.linkLabel || "").slice(0, 40),
        image: /^https:\/\//.test(String(b.image || "")) ? String(b.image) : "" };
      // a test goes only to the owner; the real send to everyone who asked for it
      const list = b.test ? [{ id: user.id, email: user.email }] : await subscribers();
      const sent = await sendDrop(message, list);
      return send(res, 200, { ok: true, sent, test: !!b.test });
    }

    if (action === "downloads") {
      if (!needUser()) return;
      const platform = String(req.query?.platform || "");
      const owned = new Set(expandProducts([...(isOwner(user) ? ["total"] : (await ownedLicences(user)).map((l) => l.product)), ...FREE_IDS]));
      const packages = PACKAGES.filter((p) => p.platform === platform && owned.has(p.product)).map(({ assets, ...p }) =>
        assets.length > 1 ? { ...p, parts: assets.map((a) => signedLink(req, a)) } : { ...p, url: signedLink(req, assets[0]) });
      return send(res, 200, { ok: true, version: PACKAGES_VERSION, packages });
    }

    return send(res, 404, { ok: false, error: "Azione sconosciuta" });
  } catch (error) {
    return send(res, 500, { ok: false, error: error.message || "Errore" });
  }
}
