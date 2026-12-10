(() => {
  "use strict";

  const status = document.getElementById("auth-status");
  const form = document.getElementById("password-form");
  const password = document.getElementById("new-password");
  const confirmation = document.getElementById("confirm-password");
  const save = document.getElementById("save-password");
  const returnLink = document.getElementById("return-link");
  const config = window.WENDYAM_BACKEND || {};

  let client = null;
  let activeSession = false;
  if (config.supabaseUrl && config.supabaseAnonKey && window.supabase) {
    try {
      client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
    } catch (_) {}
  }

  function showSession(session) {
    activeSession = Boolean(session && session.user);
    form.hidden = !activeSession;
    if (activeSession) {
      status.textContent = "Lien valide. Choisis et confirme ton mot de passe.";
    } else {
      status.textContent = "Lien invalide ou expiré. Demande un nouveau lien de récupération.";
    }
  }

  async function initialize() {
    if (!client) {
      status.textContent = "La connexion sécurisée Wendyam est momentanément indisponible.";
      return;
    }
    client.auth.onAuthStateChange((_event, session) => showSession(session));
    try {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      showSession(data && data.session);
    } catch (_) {
      showSession(null);
    }
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!client || !activeSession) {
      status.textContent = "Le lien est expiré. Demande un nouveau lien de récupération.";
      return;
    }
    if (password.value.length < 8) {
      status.textContent = "Choisis un mot de passe d’au moins 8 caractères.";
      return;
    }
    if (password.value !== confirmation.value) {
      status.textContent = "Les deux mots de passe ne correspondent pas.";
      return;
    }

    save.disabled = true;
    status.textContent = "Enregistrement du mot de passe…";
    try {
      const { error } = await client.auth.updateUser({ password: password.value });
      if (error) throw error;
      password.value = "";
      confirmation.value = "";
      form.hidden = true;
      returnLink.hidden = false;
      status.textContent = "Mot de passe enregistré. Tu peux maintenant retourner à Wendyam.";
    } catch (_) {
      status.textContent = "Impossible d’enregistrer. Le lien est peut-être expiré; demande-en un nouveau.";
    } finally {
      save.disabled = false;
    }
  });

  initialize();
})();
