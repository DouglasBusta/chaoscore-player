import Stripe from "stripe";
import { checkoutExtras } from "./_lib/sale.js";
import { priceShopCart, tagsLeft, SHIPPING_CENTS, SHIPPING_NAME } from "./_lib/shop.js";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// GET  -> { ok, tagsLeft }   (the shop shows how many tags remain)
// POST -> Stripe Checkout for the #chaoscore shop (card), prices and stock checked here
export default async function handler(req, res) {
  if (!process.env.STRIPE_SECRET_KEY) {
    return res.status(500).json({ ok: false, error: "STRIPE_SECRET_KEY mancante su Vercel" });
  }

  if (req.method === "GET") {
    try {
      res.setHeader("Cache-Control", "s-maxage=20, stale-while-revalidate=60");
      return res.status(200).json({ ok: true, tagsLeft: await tagsLeft(stripe) });
    } catch (error) {
      return res.status(500).json({ ok: false, error: error.message });
    }
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ ok: false, error: "Metodo non consentito" });
  }

  try {
    const siteUrl = process.env.PUBLIC_SITE_URL || "https://lookapp.org";
    const { cart, customerEmail, customerName, orderText } = req.body || {};

    if (!customerEmail || !String(customerEmail).includes("@")) {
      return res.status(400).json({ ok: false, error: "Email cliente non valida" });
    }

    let priced;
    try {
      priced = priceShopCart(cart);
    } catch (error) {
      return res.status(400).json({ ok: false, error: error.message });
    }

    if (priced.tags > 0) {
      const left = await tagsLeft(stripe);
      if (left <= 0) return res.status(409).json({ ok: false, error: "I tag #chaoscore sono esauriti.", tagsLeft: 0 });
      if (priced.tags > left) return res.status(409).json({ ok: false, error: `Ne restano solo ${left}: abbassa la quantità.`, tagsLeft: left });
    }

    const lineItems = priced.items.map((item) => ({
      quantity: item.qty,
      price_data: { currency: "eur", unit_amount: item.cents, product_data: { name: item.name } }
    }));
    lineItems.push({
      quantity: 1,
      price_data: { currency: "eur", unit_amount: SHIPPING_CENTS, product_data: { name: SHIPPING_NAME } }
    });

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: customerEmail,
      line_items: lineItems,
      // an open checkout holds its tags: let it expire soon so they go back on sale
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      success_url: `${siteUrl}/shop/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/shop/cancel.html`,
      metadata: {
        kind: "shop",
        tags: String(priced.tags),
        customerName: String(customerName || "").slice(0, 200),
        orderPreview: String(orderText || "").slice(0, 450),
        regime: "vendita-occasionale"
      },
      ...checkoutExtras("physical")
    });

    return res.status(200).json({ ok: true, url: session.url });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      error: error && error.message ? error.message : "Errore creazione checkout Stripe"
    });
  }
}
