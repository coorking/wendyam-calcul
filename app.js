(() => {
  "use strict";

  const STORAGE_KEY = "wendyam-recus-v1";
  const backendConfig = window.WENDYAM_BACKEND || {};
  let registryClient = null;
  if (backendConfig.supabaseUrl && backendConfig.supabaseAnonKey && window.supabase) {
    try { registryClient = window.supabase.createClient(backendConfig.supabaseUrl, backendConfig.supabaseAnonKey); } catch (_) {}
  }
  const registryReady = Boolean(registryClient);
  let authUser = null;
  let isWendyamAdmin = false;
  let checkingAdmin = false;
  let authCheckVersion = 0;
  const makeId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const makePerson = () => ({ id: makeId(), name: "", phone: "", order: "", articleAmount: "", transportAmount: "", articlePaid: false, transportPaid: false });
  const state = { receiptMode: "individual", selectedPersonId: "", documentStage: "articles", documentType: "invoice", people: [makePerson()] };
  const $ = id => document.getElementById(id);
  const el = {
    people: $("people-list"), add: $("add-person"), pickerWrap: $("person-picker-wrap"),
    picker: $("person-picker"), error: $("form-error"), pdf: $("pdf-download"),
    whatsapp: $("whatsapp-share"), clear: $("clear-form"), hint: $("action-hint"),
    registryStatus: $("registry-status"), loginForm: $("admin-login-form"), email: $("admin-email"),
    password: $("admin-password"), login: $("admin-login"), forgotPassword: $("admin-forgot-password"),
    loginStatus: $("admin-login-status"), session: $("admin-session"),
    identity: $("admin-identity"), logout: $("admin-logout"),
    newPassword: $("new-admin-password"), confirmPassword: $("confirm-admin-password"),
    savePassword: $("save-admin-password"), passwordStatus: $("password-setup-status")
  };

  function parseAmount(raw) {
    const text = String(raw == null ? "" : raw).replace(/[\s\u202f\u00a0]/g, "").replace(",", ".").trim();
    if (!text) return null;
    const value = Number(text);
    return Number.isFinite(value) && value >= 0 ? value : NaN;
  }
  function formatMoney(value) {
    return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(value) + " FCFA";
  }
  function safeLoad() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!saved || typeof saved !== "object") return;
      if (["individual", "group"].includes(saved.receiptMode)) state.receiptMode = saved.receiptMode;
      if (["articles", "transport"].includes(saved.documentStage)) state.documentStage = saved.documentStage;
      if (["invoice", "receipt"].includes(saved.documentType)) state.documentType = saved.documentType;
      if (Array.isArray(saved.people) && saved.people.length) {
        state.people = saved.people.slice(0, 60).map(person => ({
          id: String(person.id || makeId()), name: String(person.name || ""),
          phone: String(person.phone || ""), order: String(person.order || ""),
          articleAmount: String(person.articleAmount == null ? (person.orderFee == null ? "" : person.orderFee) : person.articleAmount),
          transportAmount: String(person.transportAmount == null ? (person.amount == null ? "" : person.amount) : person.transportAmount),
          articlePaid: Boolean(person.articlePaid), transportPaid: Boolean(person.transportPaid)
        }));
      }
      if (typeof saved.selectedPersonId === "string") state.selectedPersonId = saved.selectedPersonId;
    } catch (_) {}
  }
  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
  }
  function makeField(person, key, labelText, placeholder, type, className) {
    const label = document.createElement("label");
    label.className = "field" + (className ? " " + className : "");
    const labelSpan = document.createElement("span");
    labelSpan.textContent = labelText;
    const input = document.createElement("input");
    input.type = type || "text";
    input.inputMode = key === "articleAmount" || key === "transportAmount" ? "decimal" : key === "phone" ? "tel" : "text";
    input.autocomplete = key === "phone" ? "tel" : "off";
    input.placeholder = placeholder;
    input.value = person[key];
    input.dataset.field = key;
    input.setAttribute("aria-label", labelText);
    label.append(labelSpan, input);
    return label;
  }
  function renderPeople() {
    el.people.replaceChildren();
    state.people.forEach((person, index) => {
      const card = document.createElement("section");
      card.className = "person-card";
      card.dataset.personId = person.id;
      const heading = document.createElement("div");
      heading.className = "person-heading";
      const title = document.createElement("h2");
      title.textContent = "Personne " + (index + 1);
      heading.append(title);
      if (state.people.length > 1) {
        const remove = document.createElement("button");
        remove.className = "remove-person";
        remove.type = "button";
        remove.dataset.remove = person.id;
        remove.setAttribute("aria-label", "Supprimer personne " + (index + 1));
        remove.textContent = "Supprimer";
        heading.append(remove);
      }
      const fields = document.createElement("div");
      fields.className = "person-fields";
      fields.append(
        makeField(person, "name", "Nom", "Ex. Awa", "text"),
        makeField(person, "phone", "Numéro WhatsApp", "Ex. +226 70 00 00 00", "tel"),
        makeField(person, "order", "Commande / article", "Ex. chaussures", "text", "field-order"),
        makeField(person, "articleAmount", "Montant total des articles (FCFA)", "À payer à la commande", "text"),
        makeField(person, "transportAmount", "Frais de transport (FCFA)", "À compléter à l’arrivée", "text")
      );
      const payments = document.createElement("div");
      payments.className = "payment-status";
      const paymentTitle = document.createElement("span");
      paymentTitle.className = "payment-title";
      paymentTitle.textContent = "Paiements reçus";
      payments.append(paymentTitle,
        makePaymentCheck(person, "articlePaid", "Articles payés", "articleAmount"),
        makePaymentCheck(person, "transportPaid", "Transport payé", "transportAmount"));
      card.append(heading, fields, payments);
      el.people.append(card);
    });
  }
  function makePaymentCheck(person, key, labelText, amountKey) {
    const label = document.createElement("label");
    label.className = "payment-check";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = Boolean(person[key]);
    input.disabled = parseAmount(person[amountKey]) == null || !Number.isFinite(parseAmount(person[amountKey])) || !isWendyamAdmin;
    input.title = isWendyamAdmin ? "" : "Seul un compte autorisé Wendyam peut confirmer un paiement.";
    input.dataset.payment = key;
    const text = document.createElement("span");
    text.textContent = labelText;
    label.append(input, text);
    return label;
  }
  function personById(id) { return state.people.find(person => person.id === id) || state.people[0]; }
  function validationError(person) {
    if (!person.name.trim()) return "Saisis le nom de chaque personne.";
    const amountKey = state.documentStage === "articles" ? "articleAmount" : "transportAmount";
    const amount = parseAmount(person[amountKey]);
    if (amount == null) return state.documentStage === "articles" ? "Saisis le montant total des articles." : "Saisis les frais de transport.";
    if (!Number.isFinite(amount)) return state.documentStage === "articles" ? "Vérifie le montant des articles." : "Vérifie les frais de transport.";
    const paidKey = state.documentStage === "articles" ? "articlePaid" : "transportPaid";
    if (state.documentType === "receipt" && !person[paidKey]) return state.documentStage === "articles" ? "Coche « Articles payés » avant de créer le reçu." : "Coche « Transport payé » avant de créer le reçu.";
    return "";
  }
  function documentPerson(person) {
    const amountKey = state.documentStage === "articles" ? "articleAmount" : "transportAmount";
    return { ...person, amount: parseAmount(person[amountKey]) };
  }
  function currentDocument() {
    const people = state.receiptMode === "individual" ? [personById(state.selectedPersonId)] : state.people;
    for (const person of people) {
      const error = validationError(person);
      if (error) return { error: state.receiptMode === "individual" ? error : "Vérifie les informations et les paiements de chaque personne." };
    }
    if (state.receiptMode === "individual") {
      return { mode: "individual", stage: state.documentStage, type: state.documentType, people: people.map(documentPerson) };
    }
    return { mode: "group", stage: state.documentStage, type: state.documentType, people: people.map(documentPerson) };
  }
  function documentLabel(stage, type) {
    return (type === "invoice" ? "Facture" : "Reçu") + (stage === "articles" ? " des articles" : " du transport");
  }
  function stageAmountLabel(stage) { return stage === "articles" ? "Montant total des articles" : "Frais de transport"; }
  function documentText(doc) {
    const head = documentLabel(doc.stage, doc.type).toLocaleUpperCase("fr-FR") + " - WENDYAM IMPORT EXPORT";
    if (doc.mode === "individual") {
      const person = doc.people[0], amountLabel = stageAmountLabel(doc.stage);
      return [
        head,
        "Bonjour " + person.name + ",",
        "Commande : " + (person.order || "Non précisée"),
        amountLabel + " : " + formatMoney(person.amount),
        doc.type === "receipt" ? "Paiement reçu. Merci pour votre confiance." : "Montant à régler pour cette étape."
      ].join("\n");
    }
    const lines = [head, ""];
    doc.people.forEach(person => {
      lines.push(person.name + " - " + (person.order || "Commande non précisée") + " - " + formatMoney(person.amount));
    });
    lines.push("", "Total du groupe : " + formatMoney(doc.people.reduce((sum, person) => sum + person.amount, 0)));
    return lines.join("\n");
  }
  function renderPicker() {
    el.picker.replaceChildren();
    state.people.forEach((person, index) => {
      const option = document.createElement("option");
      option.value = person.id;
      option.textContent = person.name.trim() || "Personne " + (index + 1);
      el.picker.append(option);
    });
    if (!state.people.some(person => person.id === state.selectedPersonId)) state.selectedPersonId = state.people[0].id;
    el.picker.value = state.selectedPersonId;
    el.pickerWrap.hidden = state.receiptMode !== "individual" || state.people.length < 2;
  }
  function renderActions() {
    const doc = currentDocument();
    const valid = !doc.error;
    const title = documentLabel(state.documentStage, state.documentType);
    const lowerTitle = title.toLocaleLowerCase("fr-FR");
    const article = state.documentType === "invoice" ? "la " + lowerTitle : "le " + lowerTitle;
    const canIssuePdf = registryReady && isWendyamAdmin && !checkingAdmin;
    el.pdf.disabled = !valid || !canIssuePdf;
    el.pdf.textContent = state.receiptMode === "group" ? "Télécharger " + article + " du groupe" : "Télécharger " + article + " en PDF";
    el.whatsapp.textContent = state.receiptMode === "group" ? "Partager le groupe sur WhatsApp" : "Partager sur WhatsApp";
    el.whatsapp.classList.toggle("is-disabled", !valid);
    el.whatsapp.setAttribute("aria-disabled", String(!valid));
    el.hint.textContent = !valid ? doc.error : !registryReady
      ? "Le registre de vérification doit être configuré avant de créer un PDF officiel."
      : checkingAdmin ? "Vérification des droits Wendyam en cours…"
      : !isWendyamAdmin ? "Connecte-toi avec un compte autorisé Wendyam pour créer le PDF officiel."
      : "Télécharge le PDF vérifiable ou partage le récapitulatif sur WhatsApp.";
    if (valid) {
      const person = doc.mode === "individual" ? doc.people[0] : null;
      const digits = person ? person.phone.replace(/\D/g, "") : "";
      el.whatsapp.href = "https://wa.me/" + digits + "?text=" + encodeURIComponent(documentText(doc));
    } else {
      el.whatsapp.href = "#";
    }
  }
  function render() {
    document.querySelectorAll(".mode-button").forEach(button => {
      const selected = button.dataset.mode === state.receiptMode;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    document.querySelectorAll(".stage-button").forEach(button => {
      const selected = button.dataset.stage === state.documentStage;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    document.querySelectorAll(".document-button").forEach(button => {
      const selected = button.dataset.documentType === state.documentType;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    renderPicker();
    renderActions();
    persist();
  }

  function pdfTextHex(value) {
    const special = { 0x20ac:128,0x201a:130,0x192:131,0x201e:132,0x2026:133,0x2020:134,0x2021:135,0x2c6:136,0x2030:137,0x160:138,0x2039:139,0x152:140,0x17d:142,0x2018:145,0x2019:146,0x201c:147,0x201d:148,0x2022:149,0x2013:150,0x2014:151,0x2dc:152,0x2122:153,0x161:154,0x203a:155,0x153:156,0x17e:158,0x178:159 };
    const text = String(value).replace(/[\u202f\u00a0]/g, " ");
    let hex = "";
    for (const character of text) {
      const point = character.codePointAt(0);
      let code = point <= 255 && !(point >= 128 && point <= 159) ? point : special[point];
      if (code == null) code = 63;
      hex += code.toString(16).padStart(2, "0");
    }
    return "<" + hex + ">";
  }
  function pdfText(commands, x, y, size, text, font, color) {
    const ink = color || [0.12,0.17,0.15];
    commands.push(ink[0].toFixed(3) + " " + ink[1].toFixed(3) + " " + ink[2].toFixed(3) +
      " rg BT /" + (font || "F1") + " " + size + " Tf " + x.toFixed(2) + " " + y.toFixed(2) +
      " Td " + pdfTextHex(text) + " Tj ET");
  }
  function pdfLine(commands, x1, y1, x2, y2, color, width) {
    const ink = color || [0.87,0.90,0.88];
    commands.push(ink[0].toFixed(3) + " " + ink[1].toFixed(3) + " " + ink[2].toFixed(3) +
      " RG " + (width || 0.7) + " w " + x1 + " " + y1 + " m " + x2 + " " + y2 + " l S");
  }
  function pdfRect(commands, x, y, width, height, color) {
    commands.push(color[0].toFixed(3) + " " + color[1].toFixed(3) + " " + color[2].toFixed(3) +
      " rg " + x + " " + y + " " + width + " " + height + " re f");
  }
  function estimatedPdfWidth(text, size) { return Array.from(String(text)).length * size * 0.5; }
  function clippedText(value, maximum) {
    const text = String(value || "").replace(/\s+/g, " ").trim();
    return text.length > maximum ? text.slice(0, maximum - 1) + "…" : text;
  }
  function drawBrandImages(commands) {
    const images = window.WENDYAM_BRAND_IMAGES;
    const logo = images.logo, seal = images.seal;
    const logoWidth = 136, logoHeight = logoWidth * logo.height / logo.width, sealSize = 100;
    commands.push("q " + logoWidth + " 0 0 " + logoHeight.toFixed(2) + " 417 739 cm /Logo Do Q");
    commands.push("q " + sealSize + " 0 0 " + sealSize + " 445 47 cm /Seal Do Q");
  }
  function drawVerificationBadge(commands, doc) {
    commands.push("q 72 0 0 72 42 86 cm /QR Do Q");
    pdfText(commands, 126, 143, 8.5, "DOCUMENT ENREGISTRE - " + doc.reference, "F2", [0.09,0.31,0.24]);
    pdfText(commands, 126, 127, 8, "Scanner pour verifier le statut Wendyam", "F1", [0.40,0.46,0.43]);
    pdfText(commands, 126, 112, 7.5, "Verification : " + doc.verifyUrl, "F1", [0.40,0.46,0.43]);
  }
  function pageHeader(commands, title, subtitle, palette) {
    pdfText(commands, 42, 793, 9, "WENDYAM IMPORT EXPORT", "F2", palette.green);
    pdfText(commands, 42, 761, 20, title, "F2", palette.ink);
    pdfText(commands, 42, 741, 9, subtitle, "F1", palette.muted);
    pdfLine(commands, 42, 722, 553, 722, palette.green, 1.2);
    drawBrandImages(commands);
  }
  function pageFooter(commands, pageIndex, pageCount, date, palette, type) {
    pdfText(commands, 42, 66, 8, "Cachet Wendyam Import Export", "F2", palette.green);
    pdfLine(commands, 42, 39, 553, 39, [0.86,0.89,0.87], 0.6);
    pdfText(commands, 42, 23, 7.5, "WENDYAM IMPORT EXPORT - " + (type === "invoice" ? "Facture établie" : "Reçu établi") + " le " + date, "F2", palette.muted);
    pdfText(commands, 520, 23, 7.5, (pageIndex + 1) + " / " + pageCount, "F1", palette.muted);
  }
  function createDocumentPages(doc) {
    const pages = [];
    const palette = { green:[0.09,0.31,0.24], ink:[0.12,0.17,0.15], muted:[0.40,0.46,0.43], pale:[0.94,0.97,0.95] };
    const date = new Date().toLocaleDateString("fr-FR");
    const title = documentLabel(doc.stage, doc.type);
    if (doc.mode === "individual") {
      const person = doc.people[0], commands = [];
      pageHeader(commands, title, "Établi le " + date, palette);
      pdfRect(commands, 42, 586, 511, 111, palette.pale);
      pdfText(commands, 58, 674, 10, "CLIENT", "F2", palette.green);
      pdfText(commands, 58, 649, 17, clippedText(person.name, 46), "F2", palette.ink);
      pdfText(commands, 58, 625, 11.5, "Téléphone : " + (person.phone || "Non renseigné"), "F1", palette.ink);
      pdfText(commands, 58, 601, 11.5, "Commande : " + clippedText(person.order || "Non précisée", 65), "F1", palette.ink);
      pdfText(commands, 42, 548, 10, stageAmountLabel(doc.stage), "F2", palette.ink);
      pdfRect(commands, 42, 473, 511, 57, [0.92,0.96,0.93]);
      pdfText(commands, 58, 495, 11, doc.type === "invoice" ? "MONTANT À PAYER" : "PAIEMENT REÇU", "F2", palette.green);
      const amount = formatMoney(person.amount);
      pdfText(commands, 535 - estimatedPdfWidth(amount, 17), 492, 17, amount, "F2", palette.green);
      drawVerificationBadge(commands, doc);
      pageFooter(commands, 0, 1, date, palette, doc.type);
      pages.push(commands.join("\n"));
      return pages;
    }

    const pageSize = 12;
    const pageCount = Math.max(1, Math.ceil(doc.people.length / pageSize));
    const groupTotal = doc.people.reduce((sum, person) => sum + person.amount, 0);
    for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
      const commands = [];
      pageHeader(commands, title + " de groupe", doc.people.length + " personnes - " + date, palette);
      const tableTop = 686, headerHeight = 30, rowHeight = 31, x = 42;
      const widths = [118,94,195,104];
      const labels = ["Nom", "Téléphone", "Commande", stageAmountLabel(doc.stage)];
      pdfRect(commands, x, tableTop - headerHeight, 511, headerHeight, palette.green);
      let left = x;
      labels.forEach((label, index) => {
        pdfText(commands, left + 6, tableTop - 19, index === 3 ? 8 : 8.5, label, "F2", [1,1,1]);
        left += widths[index];
      });
      const entries = doc.people.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
      entries.forEach((person, rowIndex) => {
        const rowTop = tableTop - headerHeight - rowIndex * rowHeight;
        const rowBottom = rowTop - rowHeight;
        if (rowIndex % 2 === 0) pdfRect(commands, x, rowBottom, 511, rowHeight, palette.pale);
        pdfLine(commands, x, rowBottom, x + 511, rowBottom, [0.86,0.89,0.87], 0.45);
        const values = [
          clippedText(person.name, 21), clippedText(person.phone || "-", 17),
          clippedText(person.order || "Non précisée", 34), formatMoney(person.amount)
        ];
        let columnX = x;
        values.forEach((value, columnIndex) => {
          const right = columnIndex === 3;
          const size = 8.5;
          const textX = right ? columnX + widths[columnIndex] - estimatedPdfWidth(value, size) - 6 : columnX + 6;
          pdfText(commands, textX, rowBottom + 11, size, value, columnIndex === 0 || right ? "F2" : "F1", right ? palette.green : palette.ink);
          columnX += widths[columnIndex];
        });
      });
      if (pageIndex === pageCount - 1) {
        const totalY = tableTop - headerHeight - entries.length * rowHeight - 32;
        pdfLine(commands, 332, totalY + 17, 553, totalY + 17, palette.green, 1);
        pdfText(commands, 344, totalY, 9.5, "TOTAL DU GROUPE", "F2", palette.ink);
        const amount = formatMoney(groupTotal);
        pdfText(commands, 545 - estimatedPdfWidth(amount, 11), totalY - 1, 11, amount, "F2", palette.green);
      } else {
        pdfText(commands, 42, 174, 8, "Suite à la page " + (pageIndex + 2), "F1", palette.muted);
      }
      drawVerificationBadge(commands, doc);
      pageFooter(commands, pageIndex, pageCount, date, palette, doc.type);
      pages.push(commands.join("\n"));
    }
    return pages;
  }
  function imageHex(image) {
    const binary = atob(image.base64);
    let hex = "";
    for (let index = 0; index < binary.length; index++) hex += binary.charCodeAt(index).toString(16).padStart(2, "0");
    return hex.toUpperCase();
  }
  function imageObject(image) {
    const data = imageHex(image);
    return "<< /Type /XObject /Subtype /Image /Width " + image.width + " /Height " + image.height +
      " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length " + (data.length + 1) +
      " >>\nstream\n" + data + ">\nendstream";
  }
  function buildPdfBytes(pages, qrImage) {
    const winAnsi = {128:8364,129:129,130:8218,131:402,132:8222,133:8230,134:8224,135:8225,136:710,137:8240,138:352,139:8249,140:338,141:141,142:381,143:143,144:144,145:8216,146:8217,147:8220,148:8221,149:8226,150:8211,151:8212,152:732,153:8482,154:353,155:8250,156:339,157:157,158:382,159:376};
    const mappings = [];
    for (let code = 0; code < 256; code++) mappings.push("<" + code.toString(16).padStart(2, "0").toUpperCase() + "> <" + (winAnsi[code] == null ? code : winAnsi[code]).toString(16).padStart(4, "0").toUpperCase() + ">");
    const cmap = ["/CIDInit /ProcSet findresource begin", "12 dict begin", "begincmap", "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def", "/CMapName /WinAnsiEncoding-UCS def", "/CMapType 2 def", "1 begincodespacerange", "<00> <FF>", "endcodespacerange"];
    for (let index = 0; index < mappings.length; index += 100) cmap.push(mappings.slice(index, index + 100).length + " beginbfchar", ...mappings.slice(index, index + 100), "endbfchar");
    cmap.push("endcmap", "CMapName currentdict /CMap defineresource pop", "end", "end");
    const cmapText = cmap.join("\n"), images = window.WENDYAM_BRAND_IMAGES;
    const objects = [null,
      "<< /Type /Catalog /Pages 2 0 R >>", "",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding /ToUnicode 5 0 R >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding /ToUnicode 5 0 R >>",
      "<< /Length " + cmapText.length + " >>\nstream\n" + cmapText + "\nendstream",
      imageObject(images.logo), imageObject(images.seal), imageObject(qrImage)
    ];
    const kids = [];
    pages.forEach(content => {
      const contentId = objects.length;
      objects.push("<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream");
      const pageId = objects.length;
      objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] " +
        "/Resources << /ProcSet [/PDF /Text /ImageC] /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Logo 6 0 R /Seal 7 0 R /QR 8 0 R >> >> " +
        "/Contents " + contentId + " 0 R >>");
      kids.push(pageId + " 0 R");
    });
    objects[2] = "<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + pages.length + " >>";
    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    for (let index = 1; index < objects.length; index++) {
      offsets[index] = pdf.length;
      pdf += index + " 0 obj\n" + objects[index] + "\nendobj\n";
    }
    const xref = pdf.length;
    pdf += "xref\n0 " + objects.length + "\n0000000000 65535 f \n";
    for (let index = 1; index < objects.length; index++) pdf += String(offsets[index]).padStart(10, "0") + " 00000 n \n";
    pdf += "trailer\n<< /Size " + objects.length + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF";
    return new TextEncoder().encode(pdf);
  }
  function makeReference() {
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return "WEN-" + Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
  }
  function makeVerificationUrl(reference) {
    const url = new URL("verifier.html", window.location.href);
    url.searchParams.set("ref", reference);
    return url.toString();
  }
  function makeQrImage(value) {
    if (typeof window.QRCode !== "function") throw new Error("QR indisponible");
    const host = document.createElement("div");
    host.style.position = "fixed";
    host.style.left = "-10000px";
    host.style.top = "0";
    document.body.append(host);
    try {
      new window.QRCode(host, {
        text: value, width: 280, height: 280, colorDark: "#102c60",
        colorLight: "#ffffff", correctLevel: window.QRCode.CorrectLevel.H
      });
      const canvas = host.querySelector("canvas");
      if (!canvas) throw new Error("QR canvas indisponible");
      return { base64: canvas.toDataURL("image/jpeg").split(",")[1], width: 280, height: 280 };
    } finally {
      host.remove();
    }
  }
  async function downloadPdf() {
    const doc = currentDocument();
    if (doc.error) { el.error.textContent = doc.error; el.error.hidden = false; return; }
    if (!registryReady || !isWendyamAdmin || !registryClient) {
      el.error.textContent = "Le registre Wendyam doit être configuré et un compte autorisé doit être connecté.";
      el.error.hidden = false;
      return;
    }
    el.error.hidden = true;
    el.pdf.disabled = true;
    const reference = makeReference();
    const verifyUrl = makeVerificationUrl(reference);
    let qrImage;
    try {
      qrImage = makeQrImage(verifyUrl);
    } catch (_) {
      el.error.textContent = "Le QR de vérification ne peut pas être créé. Vérifie la connexion Internet et réessaie.";
      el.error.hidden = false;
      renderActions();
      return;
    }
    const record = {
      reference,
      document_type: doc.type,
      stage: doc.stage,
      mode: doc.mode,
      amount: doc.people.reduce((sum, person) => sum + person.amount, 0),
      party_count: doc.people.length,
      status: doc.type === "receipt" ? "paid" : "to_pay",
      issued_by: authUser.id
    };
    try {
      el.registryStatus.textContent = "Enregistrement du document dans le registre Wendyam…";
      const { error } = await registryClient.from("wendyam_documents").insert(record);
      if (error) throw error;
      doc.reference = reference;
      doc.verifyUrl = verifyUrl;
      const bytes = buildPdfBytes(createDocumentPages(doc), qrImage);
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const link = document.createElement("a");
    const person = doc.mode === "individual" ? doc.people[0] : null;
    const slug = person ? person.name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "") : "groupe";
    const documentType = doc.type === "invoice" ? "facture" : "recu";
    link.href = url;
    link.download = "Wendyam-" + documentType + "-" + doc.stage + "-" + (slug || "client") + ".pdf";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (_) {
      el.error.textContent = "Impossible d'enregistrer le document. Aucun PDF officiel n'a été créé. Vérifie la connexion et réessaie.";
      el.error.hidden = false;
    } finally {
      renderActions();
    }
  }
  function renderAdminAccess() {
    if (!registryReady) {
      el.registryStatus.textContent = "Registre anti-fraude non configuré : les PDF officiels sont désactivés.";
      checkingAdmin = false;
    } else if (checkingAdmin) {
      el.registryStatus.textContent = "Vérification du compte Wendyam…";
    } else if (!authUser) {
      el.registryStatus.textContent = "Connecte-toi pour créer et enregistrer les factures et reçus.";
    } else if (!isWendyamAdmin) {
      el.registryStatus.textContent = "Ce compte n'est pas autorisé à émettre des documents Wendyam.";
    } else {
      el.registryStatus.textContent = "Compte Wendyam autorisé. Les documents créés seront vérifiables par QR.";
    }
    el.loginForm.hidden = Boolean(authUser);
    el.session.hidden = !authUser;
    el.identity.textContent = authUser ? authUser.email + (isWendyamAdmin ? " · Équipe Wendyam" : " · Sans autorisation") : "";
    el.login.disabled = !registryReady;
    el.forgotPassword.disabled = !registryReady;
    el.email.disabled = !registryReady;
    el.password.disabled = !registryReady;
  }
  async function checkAdmin(session) {
    const version = ++authCheckVersion;
    authUser = session && session.user ? session.user : null;
    isWendyamAdmin = false;
    checkingAdmin = Boolean(authUser && registryReady);
    renderAdminAccess();
    renderPeople();
    renderActions();
    if (authUser && registryClient) {
      try {
        const { data, error } = await registryClient.from("wendyam_admins").select("user_id").eq("user_id", authUser.id).maybeSingle();
        if (error) throw error;
        isWendyamAdmin = Boolean(data);
      } catch (_) {
        isWendyamAdmin = false;
      }
    }
    if (version !== authCheckVersion) return;
    checkingAdmin = false;
    renderAdminAccess();
    renderPeople();
    renderActions();
  }
  async function initializeRegistry() {
    if (!registryClient) {
      renderAdminAccess();
      renderPeople();
      renderActions();
      return;
    }
    renderAdminAccess();
    renderPeople();
    renderActions();
    try {
      const { data } = await registryClient.auth.getSession();
      await checkAdmin(data && data.session);
    } catch (_) {
      authUser = null;
      isWendyamAdmin = false;
      checkingAdmin = false;
      renderAdminAccess();
      renderPeople();
      renderActions();
    }
    registryClient.auth.onAuthStateChange((_event, session) => {
      Promise.resolve().then(() => checkAdmin(session));
    });
  }
  function updateErrorAfterAttempt() {
    const doc = currentDocument();
    el.error.textContent = doc.error || "";
    el.error.hidden = !doc.error;
  }
  function shareClick(event) {
    const doc = currentDocument();
    if (doc.error) {
      event.preventDefault();
      el.error.textContent = doc.error;
      el.error.hidden = false;
    }
  }
  function authErrorMessage(error) {
    const message = String(error && error.message || "");
    if (/invalid login credentials/i.test(message)) return "Adresse e-mail ou mot de passe incorrect. Si tu n’as pas encore choisi de mot de passe, utilise « Mot de passe oublié ? ».";
    if (/too many requests|rate limit|429/i.test(message)) return "Trop de tentatives ont été faites. Attends un peu avant de réessayer.";
    if (/failed to fetch|network|fetch/i.test(message)) return "Connexion au service impossible. Vérifie Internet puis réessaie.";
    return "Connexion impossible. Vérifie l’adresse e-mail et le mot de passe.";
  }

  safeLoad();
  if (!state.people.length) state.people = [makePerson()];
  if (!state.people.some(person => person.id === state.selectedPersonId)) state.selectedPersonId = state.people[0].id;
  renderPeople();
  render();
  initializeRegistry();

  el.login.addEventListener("click", async () => {
    if (!registryClient) return;
    el.loginStatus.textContent = "";
    el.loginStatus.classList.remove("is-error");
    el.login.disabled = true;
    try {
      const { error } = await registryClient.auth.signInWithPassword({ email: el.email.value.trim(), password: el.password.value });
      if (error) throw error;
    } catch (error) {
      el.loginStatus.textContent = authErrorMessage(error);
      el.loginStatus.classList.add("is-error");
      el.login.disabled = false;
    }
  });
  el.forgotPassword.addEventListener("click", async () => {
    if (!registryClient) return;
    const email = el.email.value.trim();
    if (!email) {
      el.loginStatus.textContent = "Saisis d’abord l’adresse e-mail du compte Wendyam.";
      el.loginStatus.classList.add("is-error");
      el.email.focus();
      return;
    }
    if (!el.email.checkValidity()) {
      el.email.reportValidity();
      return;
    }
    el.forgotPassword.disabled = true;
    el.loginStatus.classList.remove("is-error");
    el.loginStatus.textContent = "Envoi du lien de réinitialisation…";
    try {
      const redirectTo = new URL("set-password.html", new URL("./", window.location.href)).href;
      const { error } = await registryClient.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;
      el.loginStatus.textContent = "Si cette adresse correspond au compte Wendyam, un lien sera envoyé. Ouvre-le sur ce même appareil pour choisir ton mot de passe.";
    } catch (error) {
      const message = String(error && error.message || "");
      el.loginStatus.textContent = /too many requests|rate limit|429/i.test(message)
        ? "Trop de demandes ont été envoyées. Attends un peu avant de demander un autre lien."
        : "Impossible d’envoyer le lien pour le moment. Vérifie Internet et réessaie plus tard.";
      el.loginStatus.classList.add("is-error");
    } finally {
      el.forgotPassword.disabled = !registryReady;
    }
  });
  el.logout.addEventListener("click", async () => {
    if (registryClient) await registryClient.auth.signOut();
  });
  el.savePassword.addEventListener("click", async () => {
    if (!registryClient || !authUser) return;
    const newPassword = el.newPassword.value;
    if (newPassword.length < 8) {
      el.passwordStatus.textContent = "Choisis un mot de passe d’au moins 8 caractères.";
      return;
    }
    if (newPassword !== el.confirmPassword.value) {
      el.passwordStatus.textContent = "Les deux mots de passe ne correspondent pas.";
      return;
    }
    el.savePassword.disabled = true;
    el.passwordStatus.textContent = "Enregistrement du mot de passe…";
    try {
      const { error } = await registryClient.auth.updateUser({ password: newPassword });
      if (error) throw error;
      el.newPassword.value = "";
      el.confirmPassword.value = "";
      el.passwordStatus.textContent = "Mot de passe enregistré. Tu pourras te reconnecter avec celui-ci.";
    } catch (_) {
      el.passwordStatus.textContent = "Impossible d’enregistrer le mot de passe. Vérifie le lien reçu et réessaie.";
    } finally {
      el.savePassword.disabled = false;
    }
  });

  document.querySelectorAll(".mode-button").forEach(button => button.addEventListener("click", () => {
    state.receiptMode = button.dataset.mode;
    el.error.hidden = true;
    render();
  }));
  document.querySelectorAll(".stage-button").forEach(button => button.addEventListener("click", () => {
    state.documentStage = button.dataset.stage;
    el.error.hidden = true;
    render();
  }));
  document.querySelectorAll(".document-button").forEach(button => button.addEventListener("click", () => {
    state.documentType = button.dataset.documentType;
    el.error.hidden = true;
    render();
  }));
  el.people.addEventListener("input", event => {
    const input = event.target.closest("[data-field]");
    if (!input) return;
    const card = input.closest("[data-person-id]");
    const person = personById(card.dataset.personId);
    const oldValue = person[input.dataset.field];
    person[input.dataset.field] = input.value;
    const articleCheck = card.querySelector('[data-payment="articlePaid"]');
    const transportCheck = card.querySelector('[data-payment="transportPaid"]');
    if (input.dataset.field === "articleAmount" && oldValue !== input.value) person.articlePaid = false;
    if (input.dataset.field === "transportAmount" && oldValue !== input.value) person.transportPaid = false;
    const articleValue = parseAmount(person.articleAmount), transportValue = parseAmount(person.transportAmount);
    articleCheck.disabled = articleValue == null || !Number.isFinite(articleValue);
    transportCheck.disabled = transportValue == null || !Number.isFinite(transportValue);
    articleCheck.checked = person.articlePaid;
    transportCheck.checked = person.transportPaid;
    el.error.hidden = true;
    renderPicker();
    renderActions();
    persist();
  });
  el.people.addEventListener("change", event => {
    const input = event.target.closest("[data-payment]");
    if (!input) return;
    if (!isWendyamAdmin) {
      input.checked = false;
      el.error.textContent = "Seul un compte autorisé Wendyam peut confirmer un paiement.";
      el.error.hidden = false;
      return;
    }
    const card = input.closest("[data-person-id]");
    const person = personById(card.dataset.personId);
    person[input.dataset.payment] = input.checked;
    el.error.hidden = true;
    renderActions();
    persist();
  });
  el.people.addEventListener("click", event => {
    const button = event.target.closest("[data-remove]");
    if (!button) return;
    state.people = state.people.filter(person => person.id !== button.dataset.remove);
    if (!state.people.some(person => person.id === state.selectedPersonId)) state.selectedPersonId = state.people[0].id;
    el.error.hidden = true;
    renderPeople();
    render();
  });
  el.add.addEventListener("click", () => {
    const person = makePerson();
    state.people.push(person);
    renderPeople();
    render();
    const card = el.people.querySelector('[data-person-id="' + person.id + '"]');
    const nameInput = card && card.querySelector('[data-field="name"]');
    if (nameInput) nameInput.focus();
  });
  el.picker.addEventListener("change", () => {
    state.selectedPersonId = el.picker.value;
    el.error.hidden = true;
    renderActions();
    persist();
  });
  el.pdf.addEventListener("click", downloadPdf);
  el.whatsapp.addEventListener("click", shareClick);
  el.clear.addEventListener("click", () => {
    state.receiptMode = "individual";
    state.documentStage = "articles";
    state.documentType = "invoice";
    state.people = [makePerson()];
    state.selectedPersonId = state.people[0].id;
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    el.error.hidden = true;
    renderPeople();
    render();
  });
})();
