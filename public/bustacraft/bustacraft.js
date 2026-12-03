// lookapp.org/bustacraft: catalogue, expanding product panels, cart, Stripe/PayPal checkout, account, free-unlock
// requests and the owner's approval panel. Prices come from the server (/api/bustacraft?a=catalog).
(() => {
  const API = "/api/bustacraft";
  const SUPABASE_URL = "https://giixvsfwsguudrvvbmkj.supabase.co";
  const SUPABASE_KEY = "sb_publishable_Ae2dmdo-KYyNxcVntZg_2Q_xkWq5Bzm";
  const supa = window.supabase?.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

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
    tremulo: ["Il “fan-plugin” che stavi cercando, sarà come parlarci davanti e giocare con la velocità.<span class=\"en\" lang=\"en\">The “fan-plugin” you were looking for: like talking in front of a fan and playing with its speed.</span>", ["Forme d'onda, sync e Hz", "Groove, feel e accent a step", "Smooth, vintage e dinamica"]]
  };

  let catalog = [];
  const money = (cents) => (cents / 100).toFixed(2).replace(".", ",") + " €";
  const priceHtml = (p) => `<span class="was">${money(p.was)}</span><span class="now">${money(p.price)}</span><span class="off">-${Math.round(100 - (p.price * 100) / p.was)}%</span>`;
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
    store.set(cart);
    renderCart();
  }
  function renderCart() {
    $("#cart-count").textContent = cart.length;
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
    $("#plugin-grid").innerHTML = catalog.filter((p) => p.id !== "total").map((p) => `
      <button class="card" type="button" data-open="${p.id}">
        <img src="/bustacraft/covers/${p.id}.jpg" alt="${p.name}" loading="lazy">
        <div class="meta"><h3>${p.name.replace("BustaCraft ", "")}</h3><div class="kind">${p.kind}</div><div class="price">${priceHtml(p)}</div></div>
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
      <img src="/bustacraft/img/${id}.jpg" alt="${p.name}">
      <div>
        <p class="sticker">${p.kind.toUpperCase()}</p>
        <h3 class="chrome">${p.name.replace("BustaCraft ", "").toUpperCase()}</h3>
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
  async function payCard() {
    const email = $("#cart-email").value.trim();
    if (!cart.length) return message("Il carrello è vuoto", true);
    if (!email.includes("@")) return message("Scrivi la tua email: lì arrivano i codici", true);
    message("Apro il pagamento sicuro...");
    const r = await fetch(`${API}?a=stripe-checkout`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: cart, email }) });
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
          const d = await (await fetch(`${API}?a=paypal-create`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: cart, email }) })).json();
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
  function showAccount() { $("#account").classList.remove("hidden"); renderAccount(); $("#account").scrollIntoView({ behavior: "smooth" }); }
  async function renderAccount(note = "") {
    const body = $("#account-body");
    const { data } = await supa.auth.getSession();
    if (!data.session) {
      body.innerHTML = `
        <p>Accedi o crea un account. Le richieste di sblocco e i plugin approvati saranno associati a questo account anche in Busta Hub.</p>
        <label class="field">Email<input id="acc-email" type="email" autocomplete="email"></label>
        <label class="field">Password<input id="acc-pass" type="password" autocomplete="current-password"></label>
        <div class="buy-row"><button class="key lime" id="acc-login" type="button">Accedi</button><button class="key" id="acc-signup" type="button">Crea account</button></div>
        <p class="message" id="acc-msg">${note}</p>`;
      const creds = () => ({ email: $("#acc-email").value.trim(), password: $("#acc-pass").value });
      $("#acc-login").onclick = async () => { const { error } = await supa.auth.signInWithPassword(creds()); error ? accMsg(error.message, true) : renderAccount(); };
      $("#acc-signup").onclick = async () => { const { error } = await supa.auth.signUp({ ...creds(), options: { emailRedirectTo: location.origin + "/bustacraft/" + location.search } }); error ? accMsg(error.message, true) : accMsg("Account creato. Se richiesto, conferma dall'email."); };
      $("#account-button").textContent = "Accedi";
      return;
    }
    $("#account-button").textContent = "Il mio account";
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
  }
  const params = new URLSearchParams(location.search);
  const sharedRequest = params.get("request");
  const creatingLinks = new Map();

  function openUnlock(product) {
    const dialog = $("#unlock-template").content.firstElementChild.cloneNode(true);
    const auth = $("form", dialog), share = $(".unlock-share", dialog);
    const status = $("[role=status]", dialog), retry = $(".unlock-retry", dialog);
    const field = $("input", share);
    $(".unlock-product", dialog).textContent = product.name;
    document.body.append(dialog);
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    $(".cart-close", dialog).onclick = () => dialog.close();
    dialog.showModal();

    async function prepare() {
      retry.hidden = true;
      status.textContent = "Preparazione del link…";
      try {
        const { data: { session } } = await supa.auth.getSession();
        if (!dialog.open) return;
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
        if (!dialog.open) return;
        if (!result.ok || !result.requestId) throw new Error(result.error || "Richiesta non disponibile.");
        const link = new URL("/bustacraft/", location.origin);
        link.searchParams.set("request", result.requestId);
        field.value = link.href;
        share.hidden = false;
        status.textContent = "";
        $("button", share).focus();
      } catch (error) {
        status.textContent = supa ? (error.message || "Connessione non disponibile.") : "Servizio di accesso non disponibile.";
        retry.hidden = false;
      }
    }
    auth.onsubmit = async event => {
      event.preventDefault();
      const buttons = [...auth.querySelectorAll("button")];
      if (buttons[0].disabled) return;
      buttons.forEach(button => button.disabled = true);
      try {
        const creds = { email: auth.elements.email.value.trim(), password: auth.elements.password.value };
        const registering = event.submitter?.value === "signup";
        const redirect = new URL("/bustacraft/", location.origin);
        redirect.searchParams.set("product", product.id);
        const result = registering ? await supa.auth.signUp({ ...creds, options: { emailRedirectTo: redirect.href } }) : await supa.auth.signInWithPassword(creds);
        if (result.error) throw result.error;
        if (!dialog.open) return;
        if (result.data.session) { $("#account-button").textContent = "Il mio account"; await prepare(); }
        else status.textContent = "Controlla la tua email e conferma la registrazione per continuare con questo prodotto.";
      } catch (error) { status.textContent = error.message || "Accesso non disponibile."; }
      finally { buttons.forEach(button => button.disabled = false); }
    };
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
  fetch("/bustacraft/hub-manifest.json").then((r) => r.json()).then((m) => {
    document.querySelectorAll("[data-hub]").forEach((a) => {
      const url = m.hub?.[a.dataset.hub];
      if (url) a.href = url; else { a.removeAttribute("href"); a.setAttribute("aria-disabled", "true"); a.title = "In arrivo"; a.style.opacity = .55; }
    });
  }).catch(() => {});

  fetch(`${API}?a=catalog`).then((r) => r.json()).then((d) => {
    catalog = (d.products || []).filter((p) => !p.free);
    renderCatalog(); renderCart();
    if (sharedRequest) showAccount();
    else if (byId(params.get("product"))) openUnlock(byId(params.get("product")));
    const q = new URLSearchParams(location.search);
    if (q.get("paid")) { setCart([]); openCart(); message("Pagamento riuscito! Ti abbiamo inviato i codici per email. Attivali in Busta Hub."); }
    if (q.get("cancelled")) { openCart(); message("Pagamento annullato.", true); }
  }).catch(() => { $("#plugin-grid").innerHTML = "<p>Catalogo non disponibile, riprova tra poco.</p>"; });
  supa?.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT" && !$("#account").classList.contains("hidden")) setTimeout(renderAccount, 0); });
  supa?.auth.getSession().then(({ data }) => { if (data.session) $("#account-button").textContent = "Il mio account"; });
})();
