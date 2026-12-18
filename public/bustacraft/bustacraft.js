// lookapp.org/bustacraft: catalogue, expanding product panels, cart, Stripe/PayPal checkout, account, free-unlock
// requests and the owner's approval panel. Prices come from the server (/api/bustacraft?a=catalog).
(() => {
  const API = "/api/bustacraft";
  const supa = window.lookAccount;

  // What each plugin does (the page of interest of every product).
  const INFO = {
    forge: ["Il synth wavetable di BustaCraft, con la chat BustAI che crea i suoni da una frase o da un audio trascinato.", ["Wavetable, warp, unison fino a 16 voci, MPE", "530 preset, phaser, chorus, delay, reverb, flanger", "BustAI: descrivi il suono o trascina un file e lo ricrea da zero", "Portamento e legato come Serum"]],
    choppalo: ["Fai l'editing con la voce: registri il ritmo con la bocca e Choppalo taglia e riordina il campione a tempo.", ["Riconoscimento dei fonemi con AI", "129 ritmiche pronte, quantize e tape stop", "Rendering diretto da trascinare nella DAW"]],
    voiceless: ["Separa un brano in voce, batteria, basso e resto, fino a 20 minuti, e divide la batteria pezzo per pezzo.", ["Stem di alta qualità con modelli AI", "Batteria divisa in cassa, rullante, hi-hat, piatti", "Export diretto nella cartella scelta"]],
    box: ["Fai beatbox e BoX lo trasforma in MIDI e suoni di batteria, uno per strumento.", ["Riconosce i suoni dal timbro della tua voce", "Una traccia per strumento in Ableton", "Groove, swing, quantize e groove di Ableton (.agr)"]],
    granello: ["Sampler granulare: trascina un campione e trasformalo in pad, texture e melodie.", ["Grani, densità, caos, intonazione", "16 step a tempo e modalità tastiera", "Inviluppo e filtro integrati"]],
    flexon: ["Una pedaliera di effetti da riordinare trascinando i pedali, con il generatore di catene.", ["Saturazione, ricampionatore, nastro, chorus, tremolo, reverse, delay, riverbero", "Preset con ricerca e preferiti", "EQ finale e LFO"]],
    verbero: ["Il riverbero di BustaCraft: 72 spazi originali e una curva di decadimento da disegnare.", ["Collezioni per voci, strumenti, batteria", "Decay design per banda ed EQ finale", "Ducking, gate, freeze"]],
    unecho: ["Togli riverbero e rumore da voci e strumenti registrati in casa.", ["De-reverb e de-noise separati", "36 sorgenti e 167 preset", "Analisi automatica dell'eco e del rumore"]],
    atmosriser: ["Da un frammento di audio crea riser, reverse reverb e transizioni pronte da trascinare.", ["Registra dalla DAW e genera il riser a tempo", "Effetti di crescita, spazio, apertura", "Export WAV da trascinare nella timeline"]],
    diskbreak: ["Stretch, stutter e varispeed in tre moduli da riordinare, guidati dall'inviluppo.", ["Stretch con grano e intonazione", "Stutter a tempo con probabilità", "Varispeed con wow, flutter, scratch"]],
    freakener: ["Il suono di una cassetta consumata e di un walkman che si inceppa.", ["Qualità del nastro, distorsione, rumore", "Wow e desync per banda", "Glitch e parassiti controllabili"]],
    bustop: ["Il tape stop e la ripartenza del nastro, a tempo con la DAW.", ["Tempo di frenata e di ripartenza", "Curva prima/lineare/dopo", "Total Control sulla velocità"]],
    tremulo: ["Il “fan-plugin” che stavi cercando, sarà come parlarci davanti e giocare con la velocità.<span class=\"en\" lang=\"en\">The “fan-plugin” you were looking for: like talking in front of a fan and playing with its speed.</span>", ["Forme d'onda, sync e Hz", "Groove, feel e accent a step", "Smooth, vintage e dinamica"]],
    kickbuster: ["Il pompaggio della cassa senza sidechain: la grancassa batte a tempo e la morsa schiaccia il volume come vuoi tu.<span class=\"en\" lang=\"en\">Kick pumping with no sidechain: the drum hits in time and the vise squeezes the volume the way you want.</span>", ["16 curve pronte, da ridisegnare con i nodi sullo schermo (aggiungi, sposta, piega)", "Due viste: animazione della cassa oppure schermo grande con onda e curva", "A tempo con la DAW o innescato dal sidechain", "Attacco, lunghezza, offset e banda solo sui bassi"]],
    uayyay: ["Il basso che parla: un solo pallino su uno schermo e il suono dice “uay” e “yay”.<span class=\"en\" lang=\"en\">The bass that talks: one dot on one screen and the sound says “uay” and “yay”.</span>", ["Una sola automazione (UaYYaY): “uay” nella metà bassa, “yay” nella metà alta", "Pallino X/Y: vocale e apertura della bocca", "Sette effetti in catena: grani, filtro armonico, vocale, accordo, dinamica a 3 bande, armoniche, drive", "Vista Avanzate: tutti gli effetti affiancati, con quello che fanno in tempo reale"]],
    deruin: ["Ripara le registrazioni rovinate: quattro strumenti di restauro in un plugin solo, ognuno si accende solo quando serve.<span class=\"en\" lang=\"en\">Repairs ruined recordings: four restoration tools in one plugin, each switched on only when you need it.</span>", ["DeDistortion: ricostruisce i picchi tagliati dal clipping", "Declick: toglie click, schiocchi di bocca e crepitii", "Deplosive: toglie i colpi d'aria di P e B senza svuotare la voce", "Debleed: toglie il suono rientrato nel microfono, preciso con il sidechain", "I moduli spenti non usano né CPU né memoria"]],
    reconstructor: ["Ripara gli stacchi nel beat: dove un suono si interrompe per un export o un taglio sbagliato, l'onda viene ricostruita e il buco non si sente più.<span class=\"en\" lang=\"en\">Repairs breaks in a beat: where a sound cuts out because of a bad export or edit, the wave is rebuilt and the hole is gone.</span>", ["Impara dal pezzo: ritrova lo stesso momento del loop e lo usa per ricostruire", "Senza ripetizioni continua l'onda dai due lati, rumore compreso", "Lascia stare le pause vere, i gate e le note staccate", "Mostra cosa ha ricostruito e da dove l'ha imparato"]],
    boia: ["Il distorsore di BustaCraft: cinque saturazioni analogiche, dal calore del nastro alla cattiveria di un pentodo spinto.<span class=\"en\" lang=\"en\">BustaCraft's distortion: five analog saturations, from the warmth of tape to the nastiness of a pushed pentode.</span>", ["Nastro, Console, Trasformatore, Valvola, Pentodo", "PUNISCI: +20 dB di drive in un colpo", "Auto: il volume resta uguale, cambia solo il colore", "Low Cut con Thump, Tono e High Cut", "Curva e armoniche che si vedono in tempo reale"]],
    delaykid: ["Il delay di BustaCraft: cinque macchine dell'eco in una, a tempo con il tuo progetto.<span class=\"en\" lang=\"en\">BustaCraft's delay: five echo machines in one, in time with your project.</span>", ["Digitale, Nastro, Secchio, Lo-Fi, Spazio", "Singolo, Doppio e Ping-Pong, con lo Swing", "Filtri, saturazione e wobble dentro il giro delle ripetizioni", "Ducking: le eco si abbassano mentre suoni"]],
    restoration: ["Tutto per salvare un audio rovinato, a meno della metà: DeRuin, UnEcho e ReConstructor insieme.<span class=\"en\" lang=\"en\">Everything to save ruined audio, for less than half: DeRuin, UnEcho and ReConstructor together.</span>", ["DeRuin: picchi tagliati, click, colpi d'aria, rientri nel microfono", "UnEcho: riverbero e rumore delle registrazioni in casa", "ReConstructor: stacchi e buchi nel beat ricostruiti", "Gli aggiornamenti dei tre plugin compresi"]],
  };

  // Plugins that are several plugins in one: a small red note on the card and in the panel.
  const MULTI = { deruin: "4 plug-in in 1!", unecho: "2 plug-in in 1!", restoration: "3 plugin per il restauro" };
  const multiHtml = (id) => MULTI[id] ? `<span class="multi">${MULTI[id]}</span>` : "";
  let catalog = [];
  const money = (cents) => (cents / 100).toFixed(2).replace(".", ",") + " €";
  const priceHtml = (p) => p.price < p.was
    ? `<span class="was">${money(p.was)}</span><span class="now">${money(p.price)}</span><span class="off">-${Math.round(100 - (p.price * 100) / p.was)}%</span>`
    : `<span class="now">${money(p.price)}</span>`; // sale over: one price only
  function escapeHtml(value) {
    return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  }
  const byId = (id) => catalog.find((p) => p.id === id);
  const $ = (s, root = document) => root.querySelector(s);

  // ---------------------------------------------------------------- cart (kept in this browser only)
  const store = {
    get() { try { return JSON.parse(localStorage.getItem("bc-cart") || "[]"); } catch { return []; } },
    set(v) { try { localStorage.setItem("bc-cart", JSON.stringify(v)); } catch { /* private mode: cart lives until reload */ } }
  };
  let cart = store.get();
  function setCart(next) {
    cart = [...new Set(next)].filter(byId);
    if (cart.includes("total")) cart = ["total"]; // the bundle already contains every plugin
    // smaller bundles: their plugins are already inside
    for (const b of catalog.filter((p) => p.bundle && cart.includes(p.id))) cart = cart.filter((id) => !b.bundle.includes(id));
    store.set(cart);
    renderCart();
  }
  function renderCart() {
    $("#cart-count").textContent = cart.length; $("#cart-count").toggleAttribute("data-zero", !cart.length);
    $("#cart-items").innerHTML = cart.map((id) => `<li><span>${byId(id)?.name}</span><span>${money(byId(id)?.price || 0)} <button type="button" data-remove="${id}" aria-label="Rimuovi">✕</button></span></li>`).join("") || "<li>Il carrello è vuoto</li>";
    $("#cart-total").textContent = money(cart.reduce((s, id) => s + (byId(id)?.price || 0), 0));
  }
  function openCart() {
    const panel = $("#cart");
    panel.classList.remove("hidden");
    $("#cart-button").setAttribute("aria-expanded", "true");
    if (!panel.contains(document.activeElement)) $("#cart-close").focus({ preventScroll: true });
    preparePayPal();
  }
  function closeCart() {
    $("#cart").classList.add("hidden");
    const opener = $("#cart-button");
    opener.setAttribute("aria-expanded", "false");
    opener.focus({ preventScroll: true });
  }
  function message(text, error = false) { const m = $("#cart-message"); m.textContent = text; m.classList.toggle("error", error); }

  // ---------------------------------------------------------------- catalogue and expanding panels
  function renderCatalog() {
    document.querySelectorAll("[data-price]").forEach((el) => { const p = byId(el.dataset.price); if (p) el.innerHTML = priceHtml(p); });
    // Order chosen by the visitor: as published (catalogue), alphabetical, or last updated first.
    const order = $("#plugin-order") ? $("#plugin-order").value : "pub";
    const shown = catalog.filter((p) => p.id !== "total").map((p, i) => ({ p, i }));
    if (order === "az") shown.sort((a, b) => a.p.name.localeCompare(b.p.name, "it", { sensitivity: "base" }) || a.i - b.i);
    if (order === "upd") shown.sort((a, b) => String(b.p.updated || "").localeCompare(String(a.p.updated || "")) || b.i - a.i);
    $("#plugin-grid").innerHTML = shown.map(({ p }) => `
      <button class="card" type="button" data-open="${p.id}">
        <img src="/bustacraft/covers/${p.id}.jpg?v=20261218c" alt="${p.name}" loading="lazy">
        <div class="meta"><h3>${p.name.replace("BustaCraft ", "")}</h3>${multiHtml(p.id)}<div class="kind">${p.kind}</div><div class="price">${priceHtml(p)}</div></div>
      </button>`).join("");
  }
  function closeDetail() { document.querySelector(".detail")?.remove(); document.querySelectorAll(".card.open").forEach((c) => c.classList.remove("open")); }
  function openDetail(id) {
    const card = document.querySelector(`[data-open="${id}"]`);
    const wasOpen = card.classList.contains("open");
    closeDetail();
    if (wasOpen) return;
    card.classList.add("open");
    const p = byId(id), [text, points] = INFO[id] || ["", []];
    const panel = document.createElement("div");
    panel.className = "detail";
    panel.innerHTML = `
      <button type="button" class="detail-close" data-close-detail aria-label="Chiudi"></button>
      <img src="/bustacraft/img/${id}.jpg?v=20261218c" alt="${p.name}">
      <div>
        <p class="sticker">${p.kind.toUpperCase()}</p>
        <h3 class="chrome">${p.name.replace("BustaCraft ", "").toUpperCase()}</h3>
        ${multiHtml(id)}
        <p>${text}</p><ul>${points.map((x) => `<li>${x}</li>`).join("")}</ul>
        <div class="price">${priceHtml(p)}</div>
        <div class="buy-row"><button class="key lime" type="button" data-add="${id}"><span class="ico-cart" aria-hidden="true"></span>Aggiungi al carrello</button><button class="key" type="button" data-buy="${id}">Acquista ora</button></div>
        ${id === "voiceless" ? `<div class="free-try"><a class="key" href="#hub">Prova la versione gratuita</a><p><b>Voiceless Demo è gratis</b> e si installa da Busta Hub: accedi e la trovi già pronta. Separa solo <b>voce e beat</b> ed esporta in <b>MP3 320 kbps</b>. Nella versione completa in più: stem semplici (batteria, melodia, basso, voce), stem complessi scegliendo gli strumenti ed export in WAV 24 bit.</p></div>` : ""}
        <button class="request" type="button" data-request="${id}">Chiedi di sbloccarlo gratis</button>
      </div>`;
    // The panel opens below the whole row of the card, taking the full width of the grid.
    const cards = [...document.querySelectorAll(".card")];
    let last = card;
    for (const c of cards) if (c.offsetTop === card.offsetTop) last = c;
    last.after(panel);
    panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // ---------------------------------------------------------------- payments
  // digital content delivered at once: the buyer must ask for it and accept losing the 14-day withdrawal (Codice del consumo art. 59)
  const consented = () => !!$("#cart-consent")?.checked;
  async function payCard() {
    const email = $("#cart-email").value.trim();
    if (!cart.length) return message("Il carrello è vuoto", true);
    if (!email.includes("@")) return message("Scrivi la tua email: lì arrivano i codici", true);
    if (!consented()) return message("Spunta la casella sul recesso: serve per ricevere subito i codici", true);
    message("Apro il pagamento sicuro...");
    const r = await fetch(`${API}?a=stripe-checkout`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: cart, email, consent: true }) });
    const d = await r.json().catch(() => ({}));
    if (!d.ok) return message(d.error || "Pagamento non disponibile", true);
    location.href = d.url;
  }
  let paypalReady = false;
  async function preparePayPal() {
    if (paypalReady) return;
    paypalReady = true;
    try {
      const config = await (await fetch("/api/paypal-config")).json();
      if (!config.clientId) return;
      await new Promise((ok, fail) => { const s = document.createElement("script"); s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(config.clientId)}&currency=EUR&intent=capture`; s.onload = ok; s.onerror = fail; document.head.appendChild(s); });
      window.paypal.Buttons({
        style: { layout: "horizontal", color: "silver", tagline: false, height: 42 },
        createOrder: async () => {
          const email = $("#cart-email").value.trim();
          if (!email.includes("@")) { message("Scrivi la tua email: lì arrivano i codici", true); throw new Error("email"); }
          if (!consented()) { message("Spunta la casella sul recesso: serve per ricevere subito i codici", true); throw new Error("consent"); }
          const d = await (await fetch(`${API}?a=paypal-create`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: cart, email, consent: true }) })).json();
          if (!d.ok) { message(d.error || "PayPal non disponibile", true); throw new Error(d.error); }
          return d.id;
        },
        onApprove: async ({ orderID }) => {
          message("Confermo il pagamento...");
          const d = await (await fetch(`${API}?a=paypal-capture`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderID }) })).json();
          if (!d.ok) return message(d.error || "Pagamento non completato", true);
          setCart([]);
          message("Pagamento riuscito! Ti abbiamo inviato i codici per email. Attivali in Busta Hub.");
        }
      }).render("#paypal-buttons");
    } catch { /* PayPal unavailable: the card payment remains */ }
  }

  // ---------------------------------------------------------------- account, codes, requests, owner panel
  async function token() { const { data } = await supa.auth.getSession(); return data.session?.access_token || null; }
  async function api(action, options = {}) {
    const t = await token();
    const r = await fetch(`${API}?a=${action}`, { ...options, headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) } });
    return r.json().catch(() => ({ ok: false, error: "Errore di rete" }));
  }
  function bindLookLogin(form, next, onLogin, message) {
    const email = form.elements.email;
    const signup = new URL("/auth", location.origin);
    signup.searchParams.set("mode", "signup");
    signup.searchParams.set("next", next);
    $(".fineprint a", form).href = signup.href;
    form.onsubmit = async event => {
      event.preventDefault();
      const emailLink = event.submitter?.value === "email-link";
      if (!email.reportValidity()) return;
      const submit = event.submitter;
      if (submit) submit.disabled = true;
      try {
        const address = email.value.trim().toLowerCase();
        if (emailLink) {
          const { error } = await supa.auth.signInWithOtp({ email: address, options: {
            shouldCreateUser: false, emailRedirectTo: new URL(next, location.origin).href
          } });
          if (error) throw error;
          message("Controlla la casella email del tuo account LookApp per accedere.");
        } else {
          const { error } = await supa.auth.signInWithPassword({ email: address, password: form.elements.password.value });
          if (error) throw error;
          await onLogin();
        }
      } catch (error) {
        message(error.code === "invalid_credentials" ? "Email o password non riconosciute. Se non ricordi la password premi \"Mandami un link per entrare\"." : error.message || "Accesso non disponibile.");
      } finally { if (submit) submit.disabled = false; }
    };
  }
  function showAccount() { $("#account").classList.remove("hidden"); renderAccount(); $("#account").scrollIntoView({ behavior: "smooth" }); }
  async function renderAccount(note = "") {
    const body = $("#account-body");
    const { data } = await supa.auth.getSession();
    if (!data.session) {
      body.innerHTML = `
        <p class="message" id="acc-msg"></p>`;
      const form = $("#look-login").content.firstElementChild.cloneNode(true);
      body.prepend(form);
      bindLookLogin(form, sharedRequest ? location.pathname + location.search : "/bustacraft/?account=1", () => renderAccount(), accMsg);
      $("#account-button .lbl").textContent = "Accedi";
      return;
    }
    $("#account-button .lbl").textContent = "Il mio account";
    const info = await api("licenses");
    body.innerHTML = `
      <p>Account: <b>${escapeHtml(data.session.user.email)}</b> <button class="key small" id="acc-logout" type="button">Esci</button></p>
      <h3>I miei codici</h3>
      <div class="codes">${(info.codes || []).map((c) => `<div><span>${byId(c.product)?.name || c.product}${c.source === "gift" ? " (regalo)" : ""}</span><code>${c.code}</code></div>`).join("") || "<p>Nessun codice ancora.</p>"}</div>
      <p class="message" id="acc-msg">${note}</p>
      <div id="owner-panel"></div>`;
    $("#acc-logout").onclick = async () => { await supa.auth.signOut(); renderAccount(); };
    if (info.owner) renderOwner();
    else if (sharedRequest) accMsg("Questa richiesta può essere consultata da Douglas.");
  }
  function accMsg(text, error = false) { const m = $("#acc-msg"); if (m) { m.textContent = text; m.classList.toggle("error", error); } }
  async function renderOwner() {
    const d = await api("admin-requests" + (sharedRequest ? "&id=" + encodeURIComponent(sharedRequest) : ""));
    if (!d.ok) return accMsg(d.error, true);
    $("#owner-panel").innerHTML = `<h3>Richieste di sblocco (solo tu le vedi)</h3>` + (d.requests.map((r) => `
      <div class="req"><div class="row"><b>${escapeHtml(r.email)}</b><span>${byId(r.product)?.name || r.product}</span><span class="sticker">${r.status}</span></div>
      ${r.message ? `<div>${escapeHtml(r.message)}</div>` : ""}
      ${r.status === "pending" ? `<div class="row"><button class="key lime small" data-decide="${r.id}" data-approve="1" type="button">Approva e sblocca</button><button class="key small" data-decide="${r.id}" data-approve="0" type="button">Rifiuta</button></div>` : r.license_code ? `<code>${r.license_code}</code>` : ""}</div>`).join("") || "<p>Nessuna richiesta.</p>");
    if (sharedRequest) $("#owner-panel").scrollIntoView({ block: "center" });
    renderNewsletter();
  }
  // newsletter "drop": a new song or a shop drop to everyone who asked for it (from drop@lookapp.org)
  async function renderNewsletter() {
    const box = document.createElement("div");
    box.className = "req newsletter";
    box.innerHTML = `<h3>Newsletter drop</h3>
      <p class="fineprint" id="nl-count">Conto gli iscritti...</p>
      <label class="field">Oggetto della mail<input name="subject" maxlength="150" placeholder="Nuovo pezzo: TITOLO"></label>
      <label class="field">Titolo<input name="title" maxlength="150" placeholder="TITOLO è fuori"></label>
      <label class="field">Testo<textarea name="text" rows="4" maxlength="4000" placeholder="Due righe sul pezzo..."></textarea></label>
      <label class="field">Link per ascoltare<input name="link" type="url" placeholder="https://..."></label>
      <label class="field">Scritta del tasto<input name="linkLabel" maxlength="40" placeholder="Ascolta ora"></label>
      <label class="field">Immagine (link, facoltativa)<input name="image" type="url" placeholder="https://.../copertina.jpg"></label>
      <div class="row"><button class="key small" type="button" data-nl="test">Manda una prova a me</button><button class="key lime small" type="button" data-nl="all" disabled>Invia a tutti</button></div>
      <p class="message" id="nl-msg"></p>`;
    $("#owner-panel").append(box);
    const count = await api("newsletter-count");
    $("#nl-count", box).textContent = count.ok ? `Iscritti alla newsletter: ${count.count}` : count.error;
    const read = () => Object.fromEntries(["subject", "title", "text", "link", "linkLabel", "image"].map((n) => [n, box.querySelector(`[name=${n}]`).value.trim()]));
    let tested = "";
    box.querySelectorAll("input, textarea").forEach((el) => el.addEventListener("input", () => { $("[data-nl=all]", box).disabled = JSON.stringify(read()) !== tested; }));
    box.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-nl]");
      if (!b) return;
      const m = read(), msg = $("#nl-msg", box), all = b.dataset.nl === "all";
      if (!m.subject || !m.title) { msg.textContent = "Servono almeno oggetto e titolo."; return; }
      if (all && !confirm(`Mandare "${m.subject}" a ${count.count || "tutti gli"} iscritti? Non si può annullare.`)) return;
      b.disabled = true; msg.textContent = all ? "Invio in corso..." : "Mando la prova...";
      const d = await api("newsletter-send", { method: "POST", body: JSON.stringify({ ...m, test: !all }) });
      b.disabled = false;
      if (!d.ok) { msg.textContent = d.error; return; }
      if (!all) { tested = JSON.stringify(m); $("[data-nl=all]", box).disabled = false; msg.textContent = "Prova inviata alla tua email: controllala, poi puoi inviare a tutti."; }
      else { msg.textContent = `Inviata a ${d.sent} iscritti.`; $("[data-nl=all]", box).disabled = true; tested = ""; }
    });
  }
  const params = new URLSearchParams(location.search);
  const sharedRequest = params.get("request");
  const creatingLinks = new Map();

  function openUnlock(product) {
    const dialog = $("#unlock-template").content.firstElementChild.cloneNode(true);
    const auth = $("#look-login").content.firstElementChild.cloneNode(true);
    auth.hidden = true;
    $(".unlock-share", dialog).before(auth);
    const share = $(".unlock-share", dialog);
    const status = $("[role=status]", dialog), retry = $(".unlock-retry", dialog);
    const field = $("input", share);
    $(".unlock-product", dialog).textContent = product.name;
    let revision = 0;
    dialog.addEventListener("look-session", prepare);
    document.body.append(dialog);
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    $(".cart-close", dialog).onclick = () => dialog.close();
    dialog.showModal();

    async function prepare() {
      const current = ++revision;
      share.hidden = true;
      field.value = "";
      retry.hidden = true;
      status.textContent = "Preparazione del link…";
      try {
        const { data: { session } } = await supa.auth.getSession();
        if (!dialog.open || revision !== current) return;
        auth.hidden = !!session;
        if (!session) { status.textContent = ""; auth.elements.email.focus(); return; }
        const key = session.user.id + "/" + product.id;
        if (!creatingLinks.has(key)) {
          creatingLinks.set(key, fetch(API + "?a=request", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
            body: JSON.stringify({ product: product.id })
          }).then(response => response.json()).finally(() => creatingLinks.delete(key)));
        }
        const result = await creatingLinks.get(key);
        if (!dialog.open || revision !== current) return;
        if (!result.ok || !result.requestId) throw new Error(result.error || "Richiesta non disponibile.");
        const link = new URL("/bustacraft/", location.origin);
        link.searchParams.set("request", result.requestId);
        field.value = link.href;
        share.hidden = false;
        status.textContent = "";
        $("button", share).focus();
      } catch (error) {
        if (!dialog.open || revision !== current) return;
        status.textContent = supa ? (error.message || "Connessione non disponibile.") : "Servizio di accesso non disponibile.";
        retry.hidden = false;
      }
    }
    bindLookLogin(auth, "/bustacraft/?product=" + encodeURIComponent(product.id), prepare, text => status.textContent = text);
    retry.onclick = prepare;
    $("button", share).onclick = async () => {
      try { await navigator.clipboard.writeText(field.value); status.textContent = "Link copiato."; }
      catch { field.focus(); field.select(); status.textContent = "Link selezionato. Usa il comando Copia."; }
    };
    prepare();
  }

  // ---------------------------------------------------------------- events
  document.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-close-detail],[data-open],[data-add],[data-buy],[data-remove],[data-close],[data-request],[data-decide],#cart-button,#account-button,#pay-card");
    if (!t) return;
    if (t.dataset.open) openDetail(t.dataset.open);
    else if (t.dataset.add) { setCart([...cart, t.dataset.add]); openCart(); }
    else if (t.dataset.buy) { setCart([t.dataset.buy]); openCart(); $("#cart-email").focus(); }
    else if (t.dataset.remove) setCart(cart.filter((id) => id !== t.dataset.remove));
    else if (t.hasAttribute("data-close-detail")) closeDetail();
    else if (t.dataset.close === "cart") closeCart();
    else if (t.dataset.close) $(`#${t.dataset.close}`).classList.add("hidden");
    else if (t.dataset.request) openUnlock(byId(t.dataset.request) || { id: t.dataset.request, name: "Total Bundle" });
    else if (t.dataset.decide) {
      t.disabled = true;
      const d = await api("admin-decide", { method: "POST", body: JSON.stringify({ id: t.dataset.decide, approve: t.dataset.approve === "1" }) });
      accMsg(d.ok ? (d.code ? `Approvata: codice ${d.code} inviato per email.` : "Rifiutata.") : d.error, !d.ok);
      renderOwner();
    }
    else if (t.id === "cart-button") $("#cart").classList.contains("hidden") ? openCart() : closeCart();
    else if (t.id === "account-button") showAccount();
    else if (t.id === "pay-card") payCard();
  });

  // Busta Hub download links (from the manifest).
  fetch("/bustacraft/hub-manifest.json", { cache: "no-cache" }).then((r) => r.json()).then((m) => {
    document.querySelectorAll("[data-hub]").forEach((a) => {
      const url = m.hub?.[a.dataset.hub];
      if (url) a.href = url; else { a.removeAttribute("href"); a.setAttribute("aria-disabled", "true"); a.title = "In arrivo"; a.style.opacity = .55; }
    });
  }).catch(() => {});

  fetch(`${API}?a=catalog`).then((r) => r.json()).then((d) => {
    catalog = (d.products || []).filter((p) => !p.free);
    const orderBox = $("#plugin-order");
    if (orderBox) {
      try { const saved = localStorage.getItem("bc-plugin-order"); if (["pub", "az", "upd"].includes(saved)) orderBox.value = saved; } catch (e) {}
      orderBox.onchange = () => { try { localStorage.setItem("bc-plugin-order", orderBox.value); } catch (e) {} renderCatalog(); };
    }
    renderCatalog(); renderCart();
    if (sharedRequest || params.has("account")) showAccount();
    else if (byId(params.get("product"))) openUnlock(byId(params.get("product")));
    const q = new URLSearchParams(location.search);
    if (q.get("paid")) { setCart([]); openCart(); message("Pagamento riuscito! Ti abbiamo inviato i codici per email. Attivali in Busta Hub."); }
    if (q.get("cancelled")) { openCart(); message("Pagamento annullato.", true); }
  }).catch(() => { $("#plugin-grid").innerHTML = "<p>Catalogo non disponibile, riprova tra poco.</p>"; });
  let activeUser;
  supa?.auth.onAuthStateChange((_event, session) => {
    const user = session?.user?.id || null;
    $("#account-button .lbl").textContent = user ? "Il mio account" : "Accedi";
    if (activeUser !== undefined && activeUser !== user) {
      setTimeout(() => {
        if (!$("#account").classList.contains("hidden")) renderAccount();
        $("dialog.unlock[open]")?.dispatchEvent(new Event("look-session"));
      }, 0);
    }
    activeUser = user;
  });
})();

// Christmas gift card: "Accedi per riceverlo" opens the same sign-in as the Accedi key in the top bar.
document.addEventListener("click", (event) => {
  if (!event.target.closest("[data-gift-login]")) return;
  document.getElementById("account-button")?.click();
});
