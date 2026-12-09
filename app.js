(() => {
  "use strict";
  const STORAGE_KEY = "fret-partage-v1";
  const state = {
    mode: "air", currency: "XOF", airRate: "", seaRate: "", receiptMode: "individual", receiptPersonKey: "", demo: false,
    airFactor: "6000", seaFactor: "1000", extraCost: "0", valueRate: "0", allocation: "units",
    parcels: [{ member: "", phone: "", description: "", value: "", weight: "", volume: "" }]
  };
  const $ = id => document.getElementById(id);
  const el = {
    list: $("parcel-list"), rate: $("rate"), factor: $("factor"), rateLabel: $("rate-label"),
    rateCurrency: $("rate-currency"), factorLabel: $("factor-label"), factorUnit: $("factor-unit"),
    formula: $("formula-hint"), extra: $("extra-cost"), valueRate: $("value-rate"),
    allocation: $("allocation"), currency: $("currency"), error: $("form-error"),
    status: $("calculation-status"), total: $("group-total"), people: $("people-count"),
    unitsLabel: $("units-label"), units: $("units-total"), warning: $("rate-warning"),
    parcelCount: $("parcel-count"), results: $("member-results"), copy: $("copy-summary"),
    whatsapp: $("whatsapp-share"), pdf: $("pdf-download"), feedback: $("copy-feedback"),
    receiptPerson: $("receipt-person"), receiptPersonWrap: $("receipt-person-wrap")
  };
  const rateKey = () => state.mode === "air" ? "airRate" : "seaRate";
  const factorKey = () => state.mode === "air" ? "airFactor" : "seaFactor";

  function parseAmount(raw) {
    const text = String(raw == null ? "" : raw).trim().replace(/[\s\u202f\u00a0]/g, "").replace(",", ".");
    if (!text) return 0;
    const number = Number(text);
    return Number.isFinite(number) ? number : NaN;
  }
  function formatMoney(value) {
    const digits = state.currency === "XOF" ? 0 : 2;
    return new Intl.NumberFormat("fr-FR", { style: "currency", currency: state.currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
  }
  function formatNumber(value) {
    return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(value);
  }
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }
  function persist() {
    try { const saved = { ...state }; delete saved.demo; localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch (_) {}
  }
  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!saved || typeof saved !== "object") return;
      if (["air", "sea"].includes(saved.mode)) state.mode = saved.mode;
      if (["individual", "group"].includes(saved.receiptMode)) state.receiptMode = saved.receiptMode;
      if (typeof saved.receiptPersonKey === "string") state.receiptPersonKey = saved.receiptPersonKey;
      if (["XOF", "EUR", "USD"].includes(saved.currency)) state.currency = saved.currency;
      ["airRate", "seaRate", "airFactor", "seaFactor", "extraCost", "valueRate"].forEach(k => { if (typeof saved[k] === "string") state[k] = saved[k]; });
      if (["units", "value", "equal"].includes(saved.allocation)) state.allocation = saved.allocation;
      if (Array.isArray(saved.parcels)) state.parcels = saved.parcels.slice(0, 100).map(p => ({
        member: String(p.member || ""), phone: String(p.phone || ""), description: String(p.description || ""),
        value: String(p.value || ""), weight: String(p.weight || ""), volume: String(p.volume || "")
      }));
    } catch (_) {}
  }
  function renderRows() {
    el.list.replaceChildren();
    if (!state.parcels.length) state.parcels.push({ member: "", phone: "", description: "", value: "", weight: "", volume: "" });
    const fields = [
      ["member", "field-member", "Nom de la personne", "Ex. Awa", false],
      ["phone", "field-phone", "Numéro WhatsApp", "Ex. +226 70 00 00 00", false],
      ["description", "field-description", "Commande ou article", "Ex. chaussures", false],
      ["value", "field-value", "Prix des articles", "Ex. 20 000", true],
      ["weight", "field-weight", "Poids du colis en kg", "Ex. 2,5", true],
      ["volume", "field-volume", "Volume du colis en CBM", "Ex. 0,03", true]
    ];
    state.parcels.forEach((parcel, index) => {
      const row = document.createElement("div");
      row.className = "parcel-row";
      row.dataset.index = String(index);
      fields.forEach(([key, className, label, placeholder, decimal]) => {
        const cell = document.createElement("label");
        cell.className = "field-cell " + className;
        const input = document.createElement("input");
        input.type = "text"; input.inputMode = key === "phone" ? "tel" : decimal ? "decimal" : "text";
        input.autocomplete = "off"; input.placeholder = placeholder;
        input.setAttribute("aria-label", label + ", colis " + (index + 1));
        input.dataset.field = key; input.value = parcel[key];
        cell.append(input); row.append(cell);
      });
      const remove = document.createElement("button");
      remove.type = "button"; remove.className = "remove-row";
      remove.setAttribute("aria-label", "Supprimer le colis " + (index + 1));
      remove.title = "Supprimer ce colis"; remove.dataset.remove = String(index); remove.textContent = "×";
      row.append(remove); el.list.append(row);
    });
  }
  function renderMode() {
    document.querySelectorAll(".mode-button").forEach(button => {
      const selected = button.dataset.mode === state.mode;
      button.classList.toggle("selected", selected); button.setAttribute("aria-pressed", String(selected));
    });
    const air = state.mode === "air";
    el.rateLabel.textContent = air ? "Prix du transport par kg" : "Prix du transport par CBM";
    el.rate.placeholder = air ? "Ex. 4 500" : "Ex. 250 000";
    if (el.rate.value !== state[rateKey()]) el.rate.value = state[rateKey()];
    el.factorLabel.textContent = air ? "Volume en cm³ pour 1 kg" : "Poids en kg pour 1 CBM";
    el.factorUnit.textContent = air ? "cm³/kg" : "kg/CBM";
    if (el.factor.value !== state[factorKey()]) el.factor.value = state[factorKey()];
    el.formula.textContent = air
      ? "En avion, le calcul compare le poids réel et le poids calculé avec la taille du colis. Il garde le plus grand."
      : "En bateau, le calcul compare le volume et son équivalent en poids. Il garde le plus grand.";
    el.unitsLabel.textContent = air ? "Poids taxable" : "Volume facturable";
  }
  function activeParcels() {
    return state.parcels.map((p, index) => ({ ...p, index })).filter(p =>
      [p.value, p.weight, p.volume].some(v => String(v).trim() !== "")
    );
  }
  function roundedShares(values, scale) {
    const exact = values.map(v => Math.max(0, v) * scale);
    const rounded = exact.map(v => Math.floor(v));
    const target = Math.round(exact.reduce((a, b) => a + b, 0));
    const fractions = exact.map((v, i) => ({ i, fraction: v - Math.floor(v) })).sort((a, b) => b.fraction - a.fraction || a.i - b.i);
    for (let n = target - rounded.reduce((a, b) => a + b, 0), i = 0; n > 0 && i < fractions.length; n--, i++) rounded[fractions[i].i]++;
    return rounded.map(v => v / scale);
  }
  function split(total, weights) {
    if (!weights.length) return [];
    const actual = weights.reduce((a, b) => a + b, 0) > 0 ? weights : weights.map(() => 1);
    const sum = actual.reduce((a, b) => a + b, 0);
    return actual.map(v => total * v / sum);
  }
  function calculate() {
    const rows = activeParcels(), errors = [];
    const parsed = rows.map(row => {
      const value = parseAmount(row.value), weight = parseAmount(row.weight), volume = parseAmount(row.volume);
      [["valeur", value], ["poids", weight], ["CBM", volume]].forEach(([name, v]) => {
        if (!Number.isFinite(v) || v < 0) errors.push("Vérifiez la " + name + " du colis " + (row.index + 1) + ".");
      });
      if (!row.member.trim()) errors.push("Indiquez le nom du membre pour le colis " + (row.index + 1) + ".");
      return { ...row, value, weight, volume };
    });
    const rate = parseAmount(state[rateKey()]), factor = parseAmount(state[factorKey()]);
    const extras = parseAmount(state.extraCost), percent = parseAmount(state.valueRate);
    if (!Number.isFinite(rate) || rate < 0) errors.push("Le tarif de transport doit être positif ou zéro.");
    if (!Number.isFinite(factor) || factor <= 0) errors.push("Le diviseur ou l’équivalence doit être supérieur à zéro.");
    if (!Number.isFinite(extras) || extras < 0) errors.push("Les frais de groupe doivent être positifs ou zéro.");
    if (!Number.isFinite(percent) || percent < 0) errors.push("Le taux sur la valeur doit être positif ou zéro.");
    const people = new Map(); let totalUnits = 0;
    if (!errors.length) parsed.forEach(row => {
      const units = state.mode === "air" ? Math.max(row.weight, row.volume * 1000000 / factor) : Math.max(row.volume, row.weight / factor);
      totalUnits += units;
      const key = row.member.trim().normalize("NFKC").toLocaleLowerCase("fr");
      if (!people.has(key)) people.set(key, { key, name: row.member.trim(), phone: "", orders: [], value: 0, units: 0, count: 0 });
      const p = people.get(key); p.value += row.value; p.units += units; p.count++;
      const phone = String(row.phone || "").trim();
      if (phone && p.phone && phone.replace(/\D/g, "") !== p.phone.replace(/\D/g, "") && !p.phoneConflict) {
        errors.push("Le numéro de téléphone ne correspond pas pour " + p.name + ". Utilisez le même numéro pour tous ses colis.");
        p.phoneConflict = true;
      } else if (phone && !p.phone) p.phone = phone;
      const description = String(row.description || "").trim();
      if (description && !p.orders.some(order => order.toLocaleLowerCase("fr") === description.toLocaleLowerCase("fr"))) p.orders.push(description);
    });
    const list = [...people.values()];
    list.forEach(person => { person.description = person.orders.join(", "); });
    const goods = list.map(p => p.value);
    const freight = list.map(p => p.units * (Number.isFinite(rate) ? rate : 0));
    const valueFees = list.map(p => p.value * (Number.isFinite(percent) ? percent / 100 : 0));
    const weights = list.map(p => state.allocation === "equal" ? 1 : state.allocation === "value" ? p.value : p.units);
    const extraShares = split(Number.isFinite(extras) ? extras : 0, weights);
    const scale = state.currency === "XOF" ? 1 : 100;
    const goodsRound = roundedShares(goods, scale), freightRound = roundedShares(freight, scale);
    const valueRound = roundedShares(valueFees, scale), extraRound = roundedShares(extraShares, scale);
    list.forEach((p, i) => {
      p.goods = goodsRound[i] || 0; p.freight = freightRound[i] || 0;
      p.valueFee = valueRound[i] || 0; p.extraFee = extraRound[i] || 0;
      p.total = p.goods + p.freight + p.valueFee + p.extraFee;
    });
    return {
      rows: parsed, people: list, errors, totalUnits,
      freightTotal: freight.reduce((a, b) => a + b, 0),
      total: list.reduce((a, p) => a + p.total, 0),
      hasUnits: totalUnits > 0, valid: errors.length === 0
    };
  }
  function shareText(result) {
    const unit = state.mode === "air" ? "kg pris en compte" : "CBM pris en compte";
    const lines = [
      "RÉPARTITION DU FRET — " + (state.mode === "air" ? "AÉRIEN" : "MARITIME"),
      "Total du groupe : " + formatMoney(result.total),
      "Fret estimé : " + formatMoney(result.freightTotal),
      "Mesure utilisée : " + formatNumber(result.totalUnits) + " " + unit,
      ""
    ];
    if (result.hasUnits && parseAmount(state[rateKey()]) === 0) lines.splice(1, 0, "ATTENTION : tarif de transport manquant, total partiel.");
    result.people.forEach(p => {
      lines.push(p.name + " — " + formatMoney(p.total));
      if (p.phone) lines.push("  Téléphone : " + p.phone);
      if (p.description) lines.push("  Commande : " + p.description);
      lines.push("  Articles " + formatMoney(p.goods) + " · fret " + formatMoney(p.freight) +
        " · frais sur valeur " + formatMoney(p.valueFee) + " · autres frais " + formatMoney(p.extraFee));
    });
    lines.push("", "Estimation selon les tarifs et dimensions saisis.");
    return lines.join("\n");
  }
  function individualShareText(person) {
    const lines = [
      "REÇU WENDYAM IMPORT EXPORT",
      "Bonjour " + person.name + ",",
      "Commande : " + (person.description || "non précisée"),
      "Prix des articles : " + formatMoney(person.goods),
      "Frais de transport : " + formatMoney(person.freight),
      "Frais en plus : " + formatMoney(person.valueFee + person.extraFee),
      "TOTAL À PAYER : " + formatMoney(person.total),
      "Transport " + (state.mode === "air" ? "aérien" : "maritime") + " · estimation Wendyam Calcul."
    ];
    return lines.join("\n");
  }
  function renderReceiptControls(result) {
    const valid = result.valid && result.people.length > 0;
    document.querySelectorAll(".receipt-mode-button").forEach(button => {
      const selected = button.dataset.receiptMode === state.receiptMode;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    el.receiptPerson.replaceChildren();
    let selected = null;
    if (valid) {
      selected = result.people.find(person => person.key === state.receiptPersonKey) || result.people[0];
      state.receiptPersonKey = selected.key;
      result.people.forEach(person => {
        const option = document.createElement("option");
        option.value = person.key;
        option.textContent = person.name + " — " + formatMoney(person.total);
        el.receiptPerson.append(option);
      });
      el.receiptPerson.value = selected.key;
    }
    el.receiptPerson.disabled = !valid;
    el.receiptPersonWrap.hidden = state.receiptMode !== "individual" || !valid;
    el.pdf.querySelector("span").textContent = state.receiptMode === "group" ? "Télécharger le PDF du groupe" : "Télécharger le PDF individuel";
    el.whatsapp.querySelector("span").textContent = state.receiptMode === "group" ? "Préparer le partage au groupe" : "Préparer le reçu sur WhatsApp";
    return selected;
  }
  function renderResults(result) {
    const hasRows = result.rows.length > 0;
    el.error.hidden = !result.errors.length; el.error.textContent = result.errors[0] || "";
    const noRate = hasRows && result.valid && result.hasUnits && parseAmount(state[rateKey()]) === 0;
    el.status.textContent = result.errors.length ? "À vérifier" : noRate ? "Estimation partielle" : hasRows ? "Répartition calculée" : "En attente des colis";
    el.total.textContent = hasRows && result.valid ? formatMoney(result.total) : "—";
    el.people.textContent = result.valid ? String(result.people.length) : "—";
    el.units.textContent = hasRows && result.valid ? formatNumber(result.totalUnits) + (state.mode === "air" ? " kg" : " CBM") : "—";
    el.parcelCount.textContent = result.rows.length + (result.rows.length === 1 ? " colis" : " colis");
    el.warning.hidden = !noRate;
    el.warning.textContent = state.mode === "air" ? "Ajoutez le tarif par kg taxable pour inclure le transport aérien." : "Ajoutez le tarif par CBM facturable pour inclure le transport maritime.";
    if (!result.valid || !result.people.length) {
      el.results.innerHTML = '<div class="empty-state"><span class="empty-icon" aria-hidden="true">▱</span><p>' +
        (result.valid ? "Ajoutez un colis pour voir la répartition." : "Corrigez les champs signalés pour afficher les montants.") + '</p></div>';
      el.copy.disabled = true; el.pdf.disabled = true; el.whatsapp.classList.add("is-disabled"); el.whatsapp.setAttribute("aria-disabled", "true"); el.whatsapp.href = "#";
      renderReceiptControls(result);
      return;
    }
    el.results.innerHTML = result.people.map(p =>
      '<div class="member-row"><div class="member-main"><div class="member-name">' + escapeHtml(p.name) +
      '</div><div class="member-details">' + (p.phone ? escapeHtml(p.phone) + ' · ' : "") +
      (p.description ? escapeHtml(p.description) + ' · ' : "") + 'Articles ' + escapeHtml(formatMoney(p.goods)) + ' · transport ' +
      escapeHtml(formatMoney(p.freight)) + ' · frais en plus ' + escapeHtml(formatMoney(p.valueFee + p.extraFee)) +
      '</div></div><div class="member-amount">' + escapeHtml(formatMoney(p.total)) + '</div></div>'
    ).join("");
    el.copy.disabled = false; el.pdf.disabled = false; el.whatsapp.classList.remove("is-disabled"); el.whatsapp.setAttribute("aria-disabled", "false");
    const person = renderReceiptControls(result);
    const message = state.receiptMode === "group" ? shareText(result) : individualShareText(person);
    const phone = state.receiptMode === "individual" && person.phone ? person.phone.replace(/\D/g, "") : "";
    el.whatsapp.href = "https://wa.me/" + phone + "?text=" + encodeURIComponent(message);
  }
  function render() {
    renderMode(); el.currency.value = state.currency; el.rateCurrency.textContent = state.currency;
    document.querySelectorAll(".currency-unit").forEach(node => { node.textContent = state.currency; });
    renderResults(calculate()); persist(); el.feedback.textContent = "";
  }
  function addParcel(parcel) {
    state.parcels.push(Object.assign({ member: "", phone: "", description: "", value: "", weight: "", volume: "" }, parcel || {}));
    renderRows(); render(); el.list.querySelectorAll("[data-field='member']")[state.parcels.length - 1].focus();
  }
  async function copySummary() {
    const result = calculate(); if (!result.valid || !result.people.length) return;
    try {
      await navigator.clipboard.writeText(shareText(result)); el.feedback.textContent = "Récapitulatif copié.";
    } catch (_) {
      const box = document.createElement("textarea"); box.value = shareText(result);
      box.style.position = "fixed"; box.style.opacity = "0"; document.body.append(box); box.select();
      const ok = document.execCommand("copy"); box.remove();
      el.feedback.textContent = ok ? "Récapitulatif copié." : "Copie impossible sur cet appareil.";
    }
  }
  function pdfTextHex(value) {
    const special = {
      "€":128,"‚":130,"ƒ":131,"„":132,"…":133,"†":134,"‡":135,"ˆ":136,"‰":137,
      "Š":138,"‹":139,"Œ":140,"Ž":142,"‘":145,"’":146,"“":147,"”":148,"•":149,
      "–":150,"—":151,"˜":152,"™":153,"š":154,"›":155,"œ":156,"ž":158,"Ÿ":159
    };
    const text = String(value).replace(/[\u202f\u00a0]/g, " ");
    let hex = "";
    for (const character of text) {
      let code = special[character] == null ? character.codePointAt(0) : special[character];
      if (code > 255 || (code >= 128 && code <= 159 && special[character] == null)) code = 63;
      hex += code.toString(16).padStart(2, "0");
    }
    return "<" + hex + ">";
  }
  function pdfText(commands, x, y, size, text, font, color) {
    const ink = color || [0.12,0.19,0.17];
    commands.push(ink[0].toFixed(3) + " " + ink[1].toFixed(3) + " " + ink[2].toFixed(3) +
      " rg BT /" + (font || "F1") + " " + size + " Tf " + x.toFixed(2) + " " + y.toFixed(2) +
      " Td " + pdfTextHex(text) + " Tj ET");
  }
  function pdfLine(commands, x1, y1, x2, y2, color, width) {
    const ink = color || [0.88,0.91,0.88];
    commands.push(ink[0].toFixed(3) + " " + ink[1].toFixed(3) + " " + ink[2].toFixed(3) +
      " RG " + (width || 0.7) + " w " + x1 + " " + y1 + " m " + x2 + " " + y2 + " l S");
  }
  function pdfRect(commands, x, y, width, height, color) {
    commands.push(color[0].toFixed(3) + " " + color[1].toFixed(3) + " " + color[2].toFixed(3) +
      " rg " + x + " " + y + " " + width + " " + height + " re f");
  }
  function pdfEllipse(commands, cx, cy, rx, ry, color, lineWidth) {
    const k = 0.55228475;
    commands.push(color[0].toFixed(3) + " " + color[1].toFixed(3) + " " + color[2].toFixed(3) +
      " RG " + lineWidth + " w " +
      (cx+rx) + " " + cy + " m " +
      (cx+rx) + " " + (cy+k*ry) + " " + (cx+k*rx) + " " + (cy+ry) + " " + cx + " " + (cy+ry) + " c " +
      (cx-k*rx) + " " + (cy+ry) + " " + (cx-rx) + " " + (cy+k*ry) + " " + (cx-rx) + " " + cy + " c " +
      (cx-rx) + " " + (cy-k*ry) + " " + (cx-k*rx) + " " + (cy-ry) + " " + cx + " " + (cy-ry) + " c " +
      (cx+k*rx) + " " + (cy-ry) + " " + (cx+rx) + " " + (cy-k*ry) + " " + (cx+rx) + " " + cy + " c S");
  }
  function estimatedPdfWidth(text, size) {
    return Array.from(String(text)).length * size * 0.5;
  }
  function clippedText(value, maximum) {
    const text = String(value || "").replace(/\s+/g, " ").trim();
    return text.length > maximum ? text.slice(0, maximum - 1) + "…" : text;
  }
  function drawBrandImages(commands) {
    const images = window.WENDYAM_BRAND_IMAGES;
    const logo = images.logo, seal = images.seal;
    const logoWidth = 142, logoHeight = logoWidth * logo.height / logo.width;
    commands.push("q " + logoWidth + " 0 0 " + logoHeight + " 411 751 cm /Logo Do Q");
    commands.push("q 108 0 0 108 439 48 cm /Seal Do Q");
  }
  function receiptPageHeader(commands, title, subtitle, palette) {
    const green = palette.green, ink = palette.ink, muted = palette.muted;
    pdfText(commands, 42, 792, 9, "WENDYAM CALCUL", "F2", green);
    pdfText(commands, 42, 764, 20, title, "F2", ink);
    pdfText(commands, 42, 744, 9, subtitle, "F1", muted);
    pdfLine(commands, 42, 730, 553, 730, green, 1.4);
    drawBrandImages(commands);
  }
  function createReceiptPdfPages(result, person) {
    const pages = [];
    const palette = { green: [0.09,0.25,0.52], ink: [0.10,0.16,0.26], muted: [0.40,0.46,0.54], pale: [0.95,0.97,0.99] };
    const date = new Date().toLocaleDateString("fr-FR");
    const modeLabel = state.mode === "air" ? "Transport aérien" : "Transport maritime";
    const lastPageFooter = (commands, index, count) => {
      pdfLine(commands, 42, 39, 553, 39, [0.86,0.89,0.93], 0.6);
      pdfText(commands, 42, 25, 7.5, "WENDYAM IMPORT EXPORT · Reçu établi le " + date, "F2", palette.green);
      pdfText(commands, 500, 25, 7.5, (index + 1) + " / " + count, "F1", palette.muted);
    };

    if (state.receiptMode === "individual") {
      if (!person) return [];
      const commands = [];
      receiptPageHeader(commands, "Reçu individuel", modeLabel + " · Établi le " + date, palette);
      pdfRect(commands, 42, 598, 511, 103, palette.pale);
      pdfText(commands, 58, 678, 8, "CLIENT", "F2", palette.green);
      pdfText(commands, 58, 656, 12, clippedText(person.name, 48), "F2", palette.ink);
      pdfText(commands, 58, 637, 9, "Téléphone : " + (person.phone || "Non renseigné"), "F1", palette.muted);
      pdfText(commands, 58, 617, 9, "Commande : " + clippedText(person.description || "Non précisée", 70), "F1", palette.muted);
      pdfText(commands, 42, 566, 11, "Détail du montant", "F2", palette.ink);
      const rows = [
        ["Prix des articles", formatMoney(person.goods), false],
        ["Frais de transport", formatMoney(person.freight), false],
        ["Frais sur le prix des articles", formatMoney(person.valueFee), false],
        ["Autres frais partagés", formatMoney(person.extraFee), false],
        ["TOTAL À PAYER", formatMoney(person.total), true]
      ];
      let top = 546;
      const rowHeight = 40;
      rows.forEach((row, index) => {
        const bottom = top - rowHeight;
        if (row[2]) pdfRect(commands, 42, bottom, 511, rowHeight, [0.91,0.95,0.92]);
        else if (index % 2 === 0) pdfRect(commands, 42, bottom, 511, rowHeight, palette.pale);
        pdfLine(commands, 42, bottom, 553, bottom, [0.86,0.89,0.93], 0.55);
        pdfText(commands, 56, bottom + 14, row[2] ? 11 : 9, row[0], row[2] ? "F2" : "F1", row[2] ? palette.green : palette.ink);
        const size = row[2] ? 13 : 10;
        pdfText(commands, 539 - estimatedPdfWidth(row[1], size), bottom + 13, size, row[1], "F2", row[2] ? palette.green : palette.ink);
        top = bottom;
      });
      pdfText(commands, 42, 305, 8.5, "Colis enregistrés : " + person.count + " · Mesure facturée : " + formatNumber(person.units) + (state.mode === "air" ? " kg" : " CBM"), "F1", palette.muted);
      pdfText(commands, 42, 282, 8.5, state.demo ? "EXEMPLE — DONNÉES FICTIVES · Ce reçu montre le format du document." : "Ce reçu présente une estimation selon les tarifs et informations saisis.", "F1", palette.muted);
      pdfText(commands, 42, 66, 8.5, "Cachet Wendyam Import Export", "F2", palette.green);
      lastPageFooter(commands, 0, 1);
      pages.push(commands.join("\n"));
      return pages;
    }

    const pageSize = 14;
    const pageCount = Math.ceil(result.people.length / pageSize);
    for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
      const commands = [];
      receiptPageHeader(commands, "Reçu de groupage", modeLabel + " · Établi le " + date, palette);
      if (pageIndex === 0) {
        pdfText(commands, 42, 710, 8.5,
          (state.demo ? "EXEMPLE — DONNÉES FICTIVES · " : "") + result.people.length + (result.people.length === 1 ? " personne" : " personnes") + " · " + result.rows.length + " colis · " + formatNumber(result.totalUnits) + (state.mode === "air" ? " kg" : " CBM") + " retenus",
          "F1", palette.muted);
      }
      const tableTop = pageIndex === 0 ? 686 : 708;
      const headerHeight = 28, rowHeight = 32, x = 42;
      const widths = [77,74,91,64,68,56,81];
      const labels = ["Nom", "Téléphone", "Commande", "Articles", "Transport", "Frais +", "À payer"];
      pdfRect(commands, x, tableTop - headerHeight, 511, headerHeight, palette.green);
      let left = x;
      labels.forEach((label, index) => {
        pdfText(commands, left + 5, tableTop - 18, 6.8, label, "F2", [1,1,1]);
        left += widths[index];
      });
      const entries = result.people.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
      entries.forEach((entry, rowIndex) => {
        const rowTop = tableTop - headerHeight - rowIndex * rowHeight;
        const rowBottom = rowTop - rowHeight;
        if (rowIndex % 2 === 0) pdfRect(commands, x, rowBottom, 511, rowHeight, palette.pale);
        pdfLine(commands, x, rowBottom, x + 511, rowBottom, [0.86,0.89,0.93], 0.45);
        const values = [
          clippedText(entry.name, 15), clippedText(entry.phone || "—", 18), clippedText(entry.description || "—", 25),
          formatMoney(entry.goods), formatMoney(entry.freight), formatMoney(entry.valueFee + entry.extraFee), formatMoney(entry.total)
        ];
        let columnX = x;
        values.forEach((value, columnIndex) => {
          const size = columnIndex === 1 ? 5.8 : columnIndex < 3 ? 6.8 : 6.2;
          const bold = columnIndex === 0 || columnIndex === 6;
          const rightAlign = columnIndex >= 3;
          const textWidth = estimatedPdfWidth(value, size);
          const textX = rightAlign ? columnX + widths[columnIndex] - textWidth - 4 : columnX + 5;
          pdfText(commands, textX, rowBottom + 12, size, value, bold ? "F2" : "F1", columnIndex === 6 ? palette.green : palette.ink);
          columnX += widths[columnIndex];
        });
      });
      if (pageIndex === pageCount - 1) {
        const totalY = tableTop - headerHeight - entries.length * rowHeight - 29;
        pdfLine(commands, 332, totalY + 17, 553, totalY + 17, palette.green, 1.1);
        pdfText(commands, 349, totalY, 10, "TOTAL DU GROUPE", "F2", palette.ink);
        const amount = formatMoney(result.total);
        pdfText(commands, 545 - estimatedPdfWidth(amount, 12), totalY - 1, 12, amount, "F2", palette.green);
        pdfText(commands, 42, totalY - 23, 8, "Estimation selon les tarifs saisis. Taxes et droits de douane non inclus.", "F1", palette.muted);
      } else {
        pdfText(commands, 42, 82, 8, "Suite à la page " + (pageIndex + 2), "F1", palette.muted);
      }
      pdfText(commands, 42, 66, 8.5, "Cachet Wendyam Import Export", "F2", palette.green);
      lastPageFooter(commands, pageIndex, pageCount);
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
  function buildReceiptPdfBytes(pages) {
    const winAnsiSpecial = {128:8364,129:129,130:8218,131:402,132:8222,133:8230,134:8224,135:8225,136:710,137:8240,138:352,139:8249,140:338,141:141,142:381,143:143,144:144,145:8216,146:8217,147:8220,148:8221,149:8226,150:8211,151:8212,152:732,153:8482,154:353,155:8250,156:339,157:157,158:382,159:376};
    const mappings = [];
    for (let code = 0; code < 256; code++) mappings.push("<" + code.toString(16).padStart(2, "0").toUpperCase() + "> <" + (winAnsiSpecial[code] == null ? code : winAnsiSpecial[code]).toString(16).padStart(4, "0").toUpperCase() + ">");
    const cmap = ["/CIDInit /ProcSet findresource begin", "12 dict begin", "begincmap", "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def", "/CMapName /WinAnsiEncoding-UCS def", "/CMapType 2 def", "1 begincodespacerange", "<00> <FF>", "endcodespacerange"];
    for (let index = 0; index < mappings.length; index += 100) cmap.push(mappings.slice(index, index + 100).length + " beginbfchar", ...mappings.slice(index, index + 100), "endbfchar");
    cmap.push("endcmap", "CMapName currentdict /CMap defineresource pop", "end", "end");
    const cmapText = cmap.join("\n");
    const images = window.WENDYAM_BRAND_IMAGES;
    const objects = [null,
      "<< /Type /Catalog /Pages 2 0 R >>", "",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding /ToUnicode 5 0 R >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding /ToUnicode 5 0 R >>",
      "<< /Length " + cmapText.length + " >>\nstream\n" + cmapText + "\nendstream",
      imageObject(images.logo), imageObject(images.seal)
    ];
    const kids = [];
    pages.forEach(content => {
      const contentId = objects.length;
      objects.push("<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream");
      const pageId = objects.length;
      objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] " +
        "/Resources << /ProcSet [/PDF /Text /ImageC] /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Logo 6 0 R /Seal 7 0 R >> >> " +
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
  function downloadPdf() {
    const result = calculate();
    if (!result.valid || !result.people.length) return;
    const person = state.receiptMode === "individual" ? result.people.find(entry => entry.key === state.receiptPersonKey) || result.people[0] : null;
    const bytes = buildReceiptPdfBytes(createReceiptPdfPages(result, person));
    const blob = new Blob([bytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const slug = person ? person.name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "") : "groupe";
    link.download = "Wendyam-recu-" + (slug || "client") + ".pdf";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    el.feedback.textContent = state.receiptMode === "group" ? "Reçu du groupe téléchargé." : "Reçu individuel téléchargé.";
  }
  function clearCalculation() {
    Object.assign(state, { mode: "air", currency: "XOF", airRate: "", seaRate: "", airFactor: "6000",
      seaFactor: "1000", extraCost: "0", valueRate: "0", allocation: "units", receiptMode: "individual", receiptPersonKey: "", demo: false,
      parcels: [{ member: "", phone: "", description: "", value: "", weight: "", volume: "" }] });
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    el.extra.value = state.extraCost; el.valueRate.value = state.valueRate; el.allocation.value = state.allocation;
    renderRows(); render();
  }
  function loadExample() {
    Object.assign(state, { mode: "air", currency: "XOF", airRate: "4500", seaRate: "", demo: true,
      airFactor: "6000", seaFactor: "1000", extraCost: "2500", valueRate: "1.5", allocation: "units",
      parcels: [
        { member: "Aïcha", phone: "+226 70 00 00 01", description: "Chaussures", value: "18000", weight: "3.2", volume: "0.018" },
        { member: "Boubacar", phone: "+226 70 00 00 02", description: "Petit appareil", value: "24500", weight: "4.1", volume: "0.022" },
        { member: "Mariama", phone: "+226 70 00 00 03", description: "Vêtements", value: "12000", weight: "1.7", volume: "0.008" },
        { member: "Aïcha", phone: "+226 70 00 00 01", description: "Sac à main", value: "9500", weight: "1.4", volume: "0.009" }
      ] });
    el.extra.value = state.extraCost; el.valueRate.value = state.valueRate; el.allocation.value = state.allocation;
    renderRows(); render();
  }

  loadState();
  el.extra.value = state.extraCost; el.valueRate.value = state.valueRate; el.allocation.value = state.allocation;
  renderRows(); render();
  $("add-parcel").addEventListener("click", () => addParcel());
  document.querySelectorAll(".receipt-mode-button").forEach(button => button.addEventListener("click", () => {
    state.receiptMode = button.dataset.receiptMode; render();
  }));
  el.receiptPerson.addEventListener("change", () => { state.receiptPersonKey = el.receiptPerson.value; render(); });
  el.list.addEventListener("input", event => {
    const input = event.target.closest("[data-field]"); if (!input) return;
    const row = input.closest(".parcel-row"); state.demo = false; state.parcels[Number(row.dataset.index)][input.dataset.field] = input.value; render();
  });
  el.list.addEventListener("click", event => {
    const button = event.target.closest("[data-remove]"); if (!button) return;
    state.parcels.splice(Number(button.dataset.remove), 1); renderRows(); render();
  });
  document.querySelectorAll(".mode-button").forEach(button => button.addEventListener("click", () => { state.demo = false; state.mode = button.dataset.mode; render(); }));
  el.rate.addEventListener("input", () => { state.demo = false; state[rateKey()] = el.rate.value; render(); });
  el.factor.addEventListener("input", () => { state.demo = false; state[factorKey()] = el.factor.value; render(); });
  el.extra.addEventListener("input", () => { state.demo = false; state.extraCost = el.extra.value; render(); });
  el.valueRate.addEventListener("input", () => { state.demo = false; state.valueRate = el.valueRate.value; render(); });
  el.allocation.addEventListener("change", () => { state.allocation = el.allocation.value; render(); });
  el.currency.addEventListener("change", () => { state.currency = el.currency.value; render(); });
  el.copy.addEventListener("click", copySummary);
  el.pdf.addEventListener("click", downloadPdf);
  $("load-example").addEventListener("click", loadExample);
  $("reset").addEventListener("click", clearCalculation);
})();
