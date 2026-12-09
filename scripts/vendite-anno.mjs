// Riepilogo delle vendite occasionali di un anno, da dare al commercialista.
// Legge da Stripe i pagamenti andati a buon fine (shop #chaoscore e BustaCraft) e scrive un CSV.
//
//   STRIPE_SECRET_KEY=sk_live_... node scripts/vendite-anno.mjs 2026
//
// La chiave la incolli tu nel terminale (non salvarla in nessun file).
// I pagamenti PayPal non passano da Stripe: il loro riepilogo si scarica da PayPal (Attività > Estratti conto).
import Stripe from "stripe";
import { writeFileSync } from "node:fs";

const year = Number(process.argv[2] || new Date().getFullYear());
if (!process.env.STRIPE_SECRET_KEY) { console.error("Manca STRIPE_SECRET_KEY"); process.exit(1); }
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const from = Math.floor(Date.UTC(year, 0, 1) / 1000), to = Math.floor(Date.UTC(year + 1, 0, 1) / 1000);
const rows = [["data", "ordine", "negozio", "cliente", "email", "prodotti", "importo_eur", "commissioni_stripe_eur", "netto_eur", "rimborsato_eur"]];
let gross = 0, fees = 0, refunded = 0, count = 0;

for await (const s of stripe.checkout.sessions.list({ created: { gte: from, lt: to }, limit: 100, expand: ["data.payment_intent.latest_charge.balance_transaction"] })) {
  if (s.payment_status !== "paid") continue;
  const charge = s.payment_intent?.latest_charge;
  const fee = charge?.balance_transaction?.fee || 0;
  const ref = charge?.amount_refunded || 0;
  const items = (await stripe.checkout.sessions.listLineItems(s.id, { limit: 50 })).data.map((l) => `${l.description}${l.quantity > 1 ? " x" + l.quantity : ""}`).join(" | ");
  const eur = (c) => (c / 100).toFixed(2).replace(".", ",");
  rows.push([
    new Date(s.created * 1000).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" }),
    s.id,
    s.metadata?.kind === "bustacraft" ? "BustaCraft" : "Shop #chaoscore",
    s.customer_details?.name || "",
    s.customer_details?.email || s.customer_email || "",
    items,
    eur(s.amount_total || 0), eur(fee), eur((s.amount_total || 0) - fee), eur(ref)
  ]);
  gross += s.amount_total || 0; fees += fee; refunded += ref; count++;
}

const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\n");
const file = `vendite-${year}.csv`;
writeFileSync(file, "﻿" + csv);
const e = (c) => (c / 100).toFixed(2).replace(".", ",") + " €";
console.log(`${year}: ${count} vendite · incassato ${e(gross)} · commissioni ${e(fees)} · rimborsi ${e(refunded)} · netto ${e(gross - fees - refunded)}`);
console.log(`Salvato in ${file} (si apre con Excel o Numbers)`);
