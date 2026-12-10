(() => {
  "use strict";

  const input = document.getElementById("verification-code");
  const button = document.getElementById("verify-document");
  const message = document.getElementById("verification-message");
  const result = document.getElementById("verification-result");
  const config = window.WENDYAM_BACKEND || {};
  const configured = Boolean(config.supabaseUrl && config.supabaseAnonKey && window.supabase);
  const client = configured
    ? window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey)
    : null;

  function addRow(container, label, value) {
    const row = document.createElement("p");
    row.className = "verification-row";
    const name = document.createElement("strong");
    name.textContent = label + " : ";
    const content = document.createElement("span");
    content.textContent = value;
    row.append(name, content);
    container.append(row);
  }

  function showMessage(text, isError) {
    message.textContent = text;
    message.classList.toggle("is-error", Boolean(isError));
  }

  async function verify() {
    const reference = input.value.trim().toUpperCase().replace(/\s+/g, "");
    result.replaceChildren();
    result.hidden = true;
    if (!reference) {
      showMessage("Saisis le code imprimé sur le document.", true);
      return;
    }
    if (!client) {
      showMessage("Le registre Wendyam n’est pas encore configuré.", true);
      return;
    }

    button.disabled = true;
    showMessage("Vérification en cours…", false);
    try {
      const { data, error } = await client.rpc("verify_wendyam_document", { p_reference: reference });
      if (error) throw error;
      const record = Array.isArray(data) ? data[0] : data;
      if (!record) {
        showMessage("Code introuvable. Ne considère pas ce document comme un document Wendyam vérifié.", true);
        return;
      }

      const type = record.document_type === "invoice" ? "Facture" : "Reçu";
      const stage = record.stage === "articles" ? "Articles" : "Transport";
      const state = record.status === "paid" ? "Paiement confirmé par Wendyam"
        : record.status === "cancelled" ? "Document annulé"
        : "Facture émise — paiement non confirmé";
      result.classList.toggle("verification-invalid", record.status === "cancelled");
      const heading = document.createElement("h2");
      heading.textContent = record.status === "cancelled" ? "Document annulé" : "Document vérifié";
      result.append(heading);
      addRow(result, "Type", type + " des " + stage.toLowerCase());
      addRow(result, "Code", record.reference);
      addRow(result, "Montant", new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Number(record.amount)) + " FCFA");
      addRow(result, "Date", new Date(record.issued_at).toLocaleDateString("fr-FR"));
      if (record.mode === "group") addRow(result, "Document", "Groupe — " + record.party_count + " personnes");
      addRow(result, "Statut", state);
      result.hidden = false;
      showMessage("Vérification terminée.", false);
    } catch (_) {
      showMessage("La vérification n’a pas abouti. Réessaie avec une connexion Internet.", true);
    } finally {
      button.disabled = false;
    }
  }

  button.addEventListener("click", verify);
  input.addEventListener("keydown", event => { if (event.key === "Enter") verify(); });
  const reference = new URLSearchParams(window.location.search).get("ref");
  if (reference) {
    input.value = reference;
    if (configured) verify();
    else showMessage("Le registre Wendyam n’est pas encore configuré.", true);
  } else if (!configured) {
    showMessage("Le registre Wendyam n’est pas encore configuré.", true);
  } else {
    showMessage("Saisis le code ou scanne le QR code du document.", false);
  }
})();
