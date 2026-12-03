// BustaCraft store and Busta Hub API: one function, the action in ?a= (the Hobby plan allows 12 functions).
//   GET  catalog                      prices and products (public)
//   POST stripe-checkout {items,email} -> Stripe Checkout URL (licences are created by the Stripe webhook)
//   POST paypal-create   {items,email} -> PayPal order id;  POST paypal-capture {orderID} -> licences
//   POST activate {code,machineId,machineName}   (login)  attaches the code to the account and this computer
//   GET  licenses?machine=ID                     (login)  owned products, codes and the signed licence file
//   POST request {product,message}               (login)  asks the owner to unlock a plugin for free
//   POST deactivate {machineId}                  (login)  frees this computer on the account's licences
//   GET  admin-requests / POST admin-decide {id,approve}  (owner only)
//   GET  downloads?platform=mac-arm64|mac-x64|win-x64|linux-x64  (login)  what Busta Hub installs
import {
  CATALOG, PLUGIN_IDS, productById, priceCart, expandProducts, signLicense, newLicenseCode,
  db, userFromRequest, isOwner, fulfilOrder, mailCodes
} from "./_lib/bustacraft.js";
import Stripe from "stripe";
import fs from "node:fs";
import path from "node:path";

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
      return send(res, 200, { ok: true, products: CATALOG });
    }

    if (action === "stripe-checkout" && req.method === "POST") {
      const { items, email } = req.body || {};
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
        metadata: { kind: "bustacraft", products: products.map((p) => p.id).join(",") }
      });
      return send(res, 200, { ok: true, url: session.url });
    }

    if (action === "paypal-create" && req.method === "POST") {
      const { items, email } = req.body || {};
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

    // ---------------------------------------------------------------- logged-in actions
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
        products: expandProducts(isOwner(user) ? ["total"] : licences.map((l) => l.product)),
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
      if (pending.length) return send(res, 200, { ok: true, already: true });
      await db("bc_unlock_requests", { method: "POST", body: JSON.stringify({ user_id: user.id, email: user.email, product, message: String(req.body?.message || "").slice(0, 500) }) });
      return send(res, 200, { ok: true });
    }

    if (action === "admin-requests") {
      if (!needUser()) return;
      if (!isOwner(user)) return send(res, 403, { ok: false, error: "Solo il proprietario" });
      const rows = await db("bc_unlock_requests?select=*&order=created_at.desc&limit=200");
      return send(res, 200, { ok: true, requests: rows });
    }

    if (action === "admin-decide" && req.method === "POST") {
      if (!needUser()) return;
      if (!isOwner(user)) return send(res, 403, { ok: false, error: "Solo il proprietario" });
      const { id, approve } = req.body || {};
      const [request] = await db(`bc_unlock_requests?id=eq.${encodeURIComponent(id)}&select=*`);
      if (!request || request.status !== "pending") return send(res, 404, { ok: false, error: "Richiesta non trovata" });
      let code = null;
      if (approve) {
        const [licence] = await db("bc_licenses", { method: "POST", body: JSON.stringify({ code: newLicenseCode(), product: request.product, email: request.email, user_id: request.user_id, source: "gift", order_ref: `request:${request.id}` }) });
        code = licence.code;
        await mailCodes(request.email, [licence], "Il tuo plugin BustaCraft è stato sbloccato");
      }
      await db(`bc_unlock_requests?id=eq.${request.id}`, { method: "PATCH", body: JSON.stringify({ status: approve ? "approved" : "rejected", license_code: code, decided_at: new Date().toISOString() }) });
      return send(res, 200, { ok: true, code });
    }

    if (action === "downloads") {
      if (!needUser()) return;
      const platform = String(req.query?.platform || "");
      const manifest = JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", "bustacraft", "hub-manifest.json"), "utf8"));
      const owned = new Set(expandProducts(isOwner(user) ? ["total"] : (await ownedLicences(user)).map((l) => l.product)));
      const packages = (manifest.packages || []).filter((p) => p.platform === platform && (!p.product || owned.has(p.product)));
      return send(res, 200, { ok: true, version: manifest.version, packages });
    }

    return send(res, 404, { ok: false, error: "Azione sconosciuta" });
  } catch (error) {
    return send(res, 500, { ok: false, error: error.message || "Errore" });
  }
}
