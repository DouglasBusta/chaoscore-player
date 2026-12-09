// LOOK APP SHOP (#chaoscore physical products): catalog, shipping and the NFC tag stock.
// Prices are decided here, never by the browser.
import { db } from "./bustacraft.js";

export const SHIPPING_CENTS = 300;
export const SHIPPING_NAME = "Spedizione Italia";

export const CATALOG = {
  "nfc-chaoscore-tag": { name: "NFC #chaoscore tag", cents: 499, available: true },
  "chaoscore-sticker-pack": { name: "#chaoscore sticker pack", cents: 499, available: false },
  "chaoscore-bundle": { name: "#chaoscore bundle", cents: 2499, available: false }
};

export const TAG_ID = "nfc-chaoscore-tag";
// Tags left when the counter started (Douglas, 09/12/2026: "ne rimarranno una 50ina").
// Every paid order after STOCK_SINCE, and every Stripe checkout still open, takes from it.
export const TAG_STOCK = Number(process.env.SHOP_TAG_STOCK || 50);
const STOCK_SINCE = Date.parse("2026-12-09T00:00:00+01:00");

// "- NFC #chaoscore tag × 2 = €9,98" lines of the order summary written by /shop
export function cartFromPreview(preview) {
  const items = [];
  for (const line of String(preview || "").split("\n")) {
    const m = line.match(/^-\s*(.+?)\s*[×x]\s*(\d+)\s*=/);
    if (!m) continue;
    const id = Object.keys(CATALOG).find((k) => CATALOG[k].name.toLowerCase() === m[1].trim().toLowerCase());
    if (!id) throw new Error(`Prodotto non valido: ${m[1]}`);
    items.push({ id, qty: Number(m[2]) });
  }
  return items;
}

// -> { items: [{id,name,cents,qty}], tags, productsCents, totalCents }
export function priceShopCart(cart) {
  if (!Array.isArray(cart) || !cart.length) throw new Error("Carrello vuoto");
  const merged = new Map();
  for (const it of cart) {
    const p = CATALOG[it?.id];
    if (!p) throw new Error(`Prodotto non valido: ${it?.id}`);
    if (!p.available) throw new Error(`${p.name} non è ancora disponibile`);
    const qty = Math.floor(Number(it.qty || 1));
    if (!(qty >= 1 && qty <= 50)) throw new Error("Quantità non valida");
    merged.set(it.id, (merged.get(it.id) || 0) + qty);
  }
  const items = [...merged].map(([id, qty]) => ({ id, name: CATALOG[id].name, cents: CATALOG[id].cents, qty }));
  const productsCents = items.reduce((s, i) => s + i.cents * i.qty, 0);
  return { items, tags: merged.get(TAG_ID) || 0, productsCents, totalCents: productsCents + SHIPPING_CENTS };
}

// Tags already sold or held by an open Stripe checkout.
export async function tagsTaken(stripe) {
  let taken = 0;
  const since = Math.floor(STOCK_SINCE / 1000);
  for await (const s of stripe.checkout.sessions.list({ created: { gte: since }, limit: 100 })) {
    if (s.metadata?.kind !== "shop") continue;
    if (s.payment_status === "paid" || s.status === "open") taken += Number(s.metadata.tags || 0);
  }
  // PayPal orders (saved by /api/paypal-capture-order in the `orders` table)
  try {
    const rows = await db(`orders?select=order_preview,payment_status,updated_at&payment_status=eq.COMPLETED&updated_at=gte.${new Date(STOCK_SINCE).toISOString()}`);
    for (const r of rows || []) {
      try { taken += cartFromPreview(r.order_preview).filter((i) => i.id === TAG_ID).reduce((s, i) => s + i.qty, 0); } catch (e) {}
    }
  } catch (e) {
    console.error("PayPal orders not readable for the tag stock:", e.message);
  }
  return taken;
}

export async function tagsLeft(stripe) {
  return Math.max(0, TAG_STOCK - await tagsTaken(stripe));
}
