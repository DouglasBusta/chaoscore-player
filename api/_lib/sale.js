// How LOOK APP sells for now: occasional sales by a private person (Douglas Busta), no VAT number.
// Shared by the Stripe checkouts (album shop and BustaCraft) and by the e-mails sent after payment.
// If the regime changes (e.g. partita IVA forfettaria) change the texts here and in /vendita.

export const SELLER = "Douglas Busta";
export const REGIME = "vendita-occasionale";
export const SALE_NOTE = `Vendita occasionale da privato (${SELLER}), senza partita IVA: operazione fuori campo IVA. Il prezzo indicato è il prezzo finale.`;
const TERMS = "Condizioni di vendita: lookapp.org/vendita";

// kind: "digital" (plugin codes, sent at once) or "physical" (tags, stickers, shipped)
export function checkoutExtras(kind) {
  const recesso = kind === "digital"
    ? "Contenuto digitale: i codici arrivano subito via email e, con la consegna, il diritto di recesso di 14 giorni non si applica più (lo hai accettato nel carrello)."
    : "Hai 14 giorni dalla consegna per il recesso.";
  return {
    billing_address_collection: "auto",
    custom_text: { submit: { message: `${SALE_NOTE} ${recesso} ${TERMS}` } },
    payment_intent_data: {
      description: `LOOK APP — ${kind === "digital" ? "plugin BustaCraft" : "shop #chaoscore"} (vendita occasionale)`,
      metadata: { regime: REGIME }
    }
  };
}

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const euro = (cents) => (cents / 100).toFixed(2).replace(".", ",") + " €";

// A plain receipt (ricevuta non fiscale) for the customer e-mail.
// items: [{ name, qty, cents }], ref: order reference, when: Date
export function receiptHtml({ ref, when = new Date(), items = [], totalCents, buyer = "" }) {
  const rows = items.map((i) => `<tr><td style="padding:4px 12px 4px 0">${esc(i.name)}${i.qty > 1 ? " × " + i.qty : ""}</td><td style="padding:4px 0;text-align:right">${euro(i.cents * (i.qty || 1))}</td></tr>`).join("");
  return `
    <div style="margin-top:22px;padding:16px;border:1px solid #ddd;border-radius:10px;font-family:Arial,sans-serif;font-size:14px">
      <p style="margin:0 0 8px"><strong>Ricevuta di vendita occasionale</strong> (documento non fiscale)</p>
      <p style="margin:0 0 4px">Venditore: ${esc(SELLER)} — privato senza partita IVA</p>
      ${buyer ? `<p style="margin:0 0 4px">Acquirente: ${esc(buyer)}</p>` : ""}
      <p style="margin:0 0 4px">Ordine: ${esc(ref)}</p>
      <p style="margin:0 0 10px">Data: ${when.toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}</p>
      <table style="border-collapse:collapse;width:100%">${rows}
        <tr><td style="padding:8px 12px 0 0;border-top:1px solid #ddd"><strong>Totale</strong></td><td style="padding:8px 0 0;border-top:1px solid #ddd;text-align:right"><strong>${euro(totalCents)}</strong></td></tr>
      </table>
      <p style="margin:10px 0 0;color:#555;font-size:12px">${esc(SALE_NOTE)} ${esc(TERMS)}</p>
    </div>`;
}

export function receiptText({ ref, when = new Date(), items = [], totalCents }) {
  return [
    "RICEVUTA DI VENDITA OCCASIONALE (documento non fiscale)",
    `Venditore: ${SELLER} — privato senza partita IVA`,
    `Ordine: ${ref}`,
    `Data: ${when.toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}`,
    ...items.map((i) => `- ${i.name}${i.qty > 1 ? " x" + i.qty : ""}: ${euro(i.cents * (i.qty || 1))}`),
    `Totale: ${euro(totalCents)}`,
    SALE_NOTE,
    TERMS
  ].join("\n");
}
