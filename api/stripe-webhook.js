import Stripe from "stripe";
import { Resend } from "resend";
import { receiptHtml, receiptText } from "./_lib/sale.js";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const resend = new Resend(process.env.RESEND_API_KEY);

async function readRawBody(req) {
  const chunks = [];

  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }

  return Buffer.concat(chunks);
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Metodo non consentito" });
  }

  if (!process.env.STRIPE_SECRET_KEY) {
    return res.status(500).json({ ok: false, error: "STRIPE_SECRET_KEY mancante" });
  }

  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(500).json({ ok: false, error: "STRIPE_WEBHOOK_SECRET mancante" });
  }

  if (!process.env.RESEND_API_KEY) {
    return res.status(500).json({ ok: false, error: "RESEND_API_KEY mancante" });
  }

  const signature = req.headers["stripe-signature"];
  const rawBody = await readRawBody(req);

  let event;

  try {
    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (error) {
    return res.status(400).json({
      ok: false,
      error: `Webhook Stripe non valido: ${error.message}`
    });
  }

  const session = event.data.object;
  const isBustaCraft = session.metadata?.kind === "bustacraft";
  if (event.type !== "checkout.session.completed"
      && !(isBustaCraft && event.type === "checkout.session.async_payment_succeeded")) {
    return res.status(200).json({ ok: true, ignored: event.type });
  }

  // BustaCraft plugins: licences + codes by e-mail (the album shop below is unchanged).
  if (isBustaCraft) {
    if (session.payment_status !== "paid") return res.status(200).json({ ok: true, pendingPayment: true });
    const { fulfilOrder, priceCart } = await import("./_lib/bustacraft.js");
    const { products, totalCents } = priceCart(String(session.metadata.products || "").split(","));
    if (session.currency !== "eur" || session.amount_total !== totalCents) {
      return res.status(400).json({ ok: false, error: "Importo non corrisponde al catalogo" });
    }
    const email = session.customer_details?.email || session.customer_email;
    await fulfilOrder({ orderRef: `stripe:${session.id}`, email, productIds: products.map((p) => p.id), amountCents: totalCents, provider: "stripe" });
    return res.status(200).json({ ok: true, bustacraft: true });
  }

  const adminEmail = process.env.ORDER_ADMIN_EMAIL || process.env.SHOP_ADMIN_EMAIL;
  const fromEmail =
    process.env.ORDER_FROM_EMAIL ||
    process.env.SHOP_FROM_EMAIL ||
    "LOOK APP SHOP <orders@lookapp.org>";

  const customerEmail = session.customer_details?.email || session.customer_email;
  const customerName =
    session.customer_details?.name ||
    session.metadata?.customerName ||
    "Cliente LOOK APP SHOP";

  const amountTotal = typeof session.amount_total === "number"
    ? (session.amount_total / 100).toFixed(2).replace(".", ",") + " €"
    : "Importo non disponibile";

  const orderPreview = (
    session.metadata?.orderPreview || "Dettagli ordine non disponibili in questa prima versione webhook."
  )
    .replaceAll("Pagamento non ancora effettuato.", "Pagamento ricevuto tramite Stripe.")
    .replaceAll("Pagamento in attesa di conferma Stripe.", "Pagamento ricevuto tramite Stripe.")
    .replaceAll("Checkout in modalità preview.", "Checkout completato tramite Stripe.")
    .replaceAll("Checkout in modalità sandbox Stripe.", "Checkout completato tramite Stripe.");

  const subjectAdmin = `Pagamento ricevuto LOOK APP SHOP — ${amountTotal}`;
  const subjectCustomer = `Pagamento confermato LOOK APP SHOP`;

  const adminHtml = `
    <h1>Pagamento ricevuto LOOK APP SHOP</h1>
    <p><strong>Importo:</strong> ${escapeHtml(amountTotal)}</p>
    <p><strong>Cliente:</strong> ${escapeHtml(customerName)}</p>
    <p><strong>Email cliente:</strong> ${escapeHtml(customerEmail)}</p>
    <p><strong>Stripe session:</strong> ${escapeHtml(session.id)}</p>
    <hr />
    <pre style="white-space:pre-wrap;font-family:Arial,sans-serif">${escapeHtml(orderPreview)}</pre>
  `;

  // plain receipt for an occasional sale (lines from Stripe, so they match what was paid)
  let items = [];
  try {
    const li = await stripe.checkout.sessions.listLineItems(session.id, { limit: 50 });
    items = li.data.map((l) => ({ name: l.description, qty: l.quantity || 1, cents: Math.round((l.amount_total || 0) / (l.quantity || 1)) }));
  } catch (e) {}
  const receiptData = { ref: session.id, when: new Date((session.created || Date.now() / 1000) * 1000), items, totalCents: session.amount_total || 0, buyer: customerName };

  const customerHtml = `
    <h1>Pagamento confermato</h1>
    <p>Ciao ${escapeHtml(customerName)},</p>
    <p>abbiamo ricevuto il pagamento per il tuo ordine LOOK APP SHOP.</p>
    <p><strong>Importo:</strong> ${escapeHtml(amountTotal)}</p>
    <p>Questa è una conferma automatica del tuo ordine.</p>
    ${receiptHtml(receiptData)}
  `;

  try {
    if (adminEmail) {
      await resend.emails.send({
        from: fromEmail,
        to: adminEmail,
        replyTo: customerEmail || undefined,
        subject: subjectAdmin,
        html: adminHtml,
        text: `Pagamento ricevuto LOOK APP SHOP\nImporto: ${amountTotal}\nCliente: ${customerName}\nEmail: ${customerEmail}\nStripe session: ${session.id}\n\n${orderPreview}`
      });
    }

    if (customerEmail) {
      await resend.emails.send({
        from: fromEmail,
        to: customerEmail,
        subject: subjectCustomer,
        html: customerHtml,
        text: `Pagamento confermato LOOK APP SHOP\nImporto: ${amountTotal}\nGrazie per il tuo ordine.\n\n${receiptText(receiptData)}`
      });
    }

    return res.status(200).json({ ok: true });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      error: error && error.message ? error.message : "Errore invio email post-pagamento"
    });
  }
}
