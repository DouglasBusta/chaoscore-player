(() => {
  const request = document.querySelector("#request");
  const change = document.querySelector("#change");
  const status = document.querySelector("#status");
  const { url, key } = window.lookAuthConfig;
  let access = "";
  const invalid = "Questo link è scaduto, è già stato usato o non è valido. Richiedi una nuova email.";
  function ask(message = "") {
    access = "";
    change.reset();
    change.hidden = true;
    request.hidden = false;
    status.textContent = message;
  }
  function auth(path, method, body, bearer) {
    return fetch(url + "/auth/v1/" + path, {
      method, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
      headers: { apikey: key, "Content-Type": "application/json", ...(bearer ? { Authorization: "Bearer " + bearer } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
  }
  request.onsubmit = async event => {
    event.preventDefault();
    const button = request.querySelector("button");
    button.disabled = true;
    try {
      const redirect = new URL("/reset-password.html", location.origin);
      const r = await auth("recover?redirect_to=" + encodeURIComponent(redirect.href), "POST", { email: request.elements.email.value.trim().toLowerCase() });
      if (r.status === 429) status.textContent = "Troppe richieste. Attendi prima di riprovare.";
      else if (!r.ok) status.textContent = "Invio temporaneamente non disponibile. Riprova tra poco.";
      else { request.reset(); status.textContent = "Se l’indirizzo è associato a un account, riceverai l’email. Apri il link più recente."; }
    } catch { status.textContent = "Connessione non disponibile. Riprova."; }
    finally { button.disabled = false; }
  };
  change.onsubmit = async event => {
    event.preventDefault();
    if (!access) return ask(invalid);
    if (change.elements.password.value !== change.elements.confirm.value) {
      status.textContent = "Le due password devono coincidere."; change.elements.confirm.focus(); return;
    }
    const button = change.querySelector("button");
    button.disabled = true;
    try {
      const r = await auth("user", "PUT", { password: change.elements.password.value }, access);
      if (r.status === 401 || r.status === 403) return ask(invalid);
      if (!r.ok) {
        status.textContent = r.status === 422 ? "Scegli una password diversa dalla precedente e di almeno 8 caratteri." : "Modifica non riuscita. Riprova.";
        return;
      }
      const used = access;
      access = "";
      change.reset(); change.hidden = true;
      status.textContent = "Password aggiornata. Ora puoi accedere a LookApp e BustaCraft con la nuova password.";
      await auth("logout?scope=local", "POST", null, used).catch(() => {});
    } catch { status.textContent = "Connessione interrotta. Verifica prima di riprovare."; }
    finally { button.disabled = false; }
  };
  async function start() {
    const fragment = new URLSearchParams(location.hash.slice(1));
    const query = new URLSearchParams(location.search);
    if (location.search || location.hash) history.replaceState(null, "", location.pathname);
    if (!fragment.size && !query.size) return ask();
    if (fragment.get("type") !== "recovery" || !fragment.get("access_token")) return ask(invalid);
    const candidate = fragment.get("access_token");
    try {
      const r = await auth("user", "GET", null, candidate);
      if (!r.ok) return ask(invalid);
      const user = await r.json();
      if (!user.id || !user.email) return ask(invalid);
      access = candidate; status.textContent = "Account verificato: " + user.email;
      change.hidden = false; change.elements.password.focus();
    } catch { ask("Verifica non disponibile. Riapri il link oppure richiedi una nuova email."); }
  }
  window.addEventListener("pagehide", () => { ask(); });
  start();
})();
