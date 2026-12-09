(() => {
  "use strict";

  const STORAGE_KEY = "wendyam-recus-v1";
  const makeId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const makePerson = () => ({ id: makeId(), name: "", phone: "", order: "", orderFee: "", amount: "" });
  const state = { receiptMode: "individual", selectedPersonId: "", people: [makePerson()] };
  const $ = id => document.getElementById(id);
  const el = {
    people: $("people-list"), add: $("add-person"), pickerWrap: $("person-picker-wrap"),
    picker: $("person-picker"), error: $("form-error"), pdf: $("pdf-download"),
    whatsapp: $("whatsapp-share"), clear: $("clear-form")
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
      if (Array.isArray(saved.people) && saved.people.length) {
        state.people = saved.people.slice(0, 60).map(person => ({
          id: String(person.id || makeId()), name: String(person.name || ""),
          phone: String(person.phone || ""), order: String(person.order || ""),
          orderFee: String(person.orderFee == null ? "" : person.orderFee),
          amount: String(person.amount || "")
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
    input.inputMode = key === "amount" || key === "orderFee" ? "decimal" : key === "phone" ? "tel" : "text";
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
        makeField(person, "orderFee", "Frais de commande (FCFA)", "0 si aucun", "text"),
        makeField(person, "amount", "Frais de transport (FCFA)", "Ex. 15 000", "text")
      );
      card.append(heading, fields);
      el.people.append(card);
    });
  }
  function personById(id) { return state.people.find(person => person.id === id) || state.people[0]; }
  function validationError(person) {
    if (!person.name.trim()) return "Saisis le nom de chaque personne.";
    const amount = parseAmount(person.amount);
    if (amount == null) return "Saisis le montant du transport.";
    if (!Number.isFinite(amount)) return "Vérifie le montant du transport.";
    const orderFee = parseAmount(person.orderFee);
    if (orderFee != null && !Number.isFinite(orderFee)) return "Vérifie les frais de commande.";
    return "";
  }
  function receiptPerson(person) {
    return { ...person, orderFee: parseAmount(person.orderFee) || 0, amount: parseAmount(person.amount) };
  }
  function personTotal(person) { return person.orderFee + person.amount; }
  function currentReceipt() {
    if (state.receiptMode === "individual") {
      const person = personById(state.selectedPersonId);
      const error = validationError(person);
      return error ? { error } : { mode: "individual", people: [receiptPerson(person)] };
    }
    for (const person of state.people) {
      const error = validationError(person);
      if (error) return { error: "Vérifie le nom et les frais de chaque personne." };
    }
    return { mode: "group", people: state.people.map(receiptPerson) };
  }
  function receiptText(receipt) {
    if (receipt.mode === "individual") {
      const person = receipt.people[0];
      return [
        "REÇU - WENDYAM IMPORT EXPORT",
        "Bonjour " + person.name + ",",
        "Commande : " + (person.order || "Non précisée"),
        "Frais de commande : " + formatMoney(person.orderFee),
        "Frais de transport : " + formatMoney(person.amount),
        "TOTAL À PAYER : " + formatMoney(personTotal(person)),
        "Merci pour votre confiance."
      ].join("\n");
    }
    const lines = ["REÇU DE GROUPE - WENDYAM IMPORT EXPORT", ""];
    receipt.people.forEach(person => {
      lines.push(person.name + " - " + (person.order || "Commande non précisée") +
        " - commande " + formatMoney(person.orderFee) + " - transport " + formatMoney(person.amount) +
        " - total " + formatMoney(personTotal(person)));
    });
    lines.push("", "Total du groupe : " + formatMoney(receipt.people.reduce((sum, person) => sum + personTotal(person), 0)));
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
    const receipt = currentReceipt();
    const valid = !receipt.error;
    el.pdf.disabled = !valid;
    el.pdf.textContent = state.receiptMode === "group" ? "Télécharger le PDF du groupe" : "Télécharger le reçu PDF";
    el.whatsapp.textContent = state.receiptMode === "group" ? "Partager le groupe sur WhatsApp" : "Partager sur WhatsApp";
    el.whatsapp.classList.toggle("is-disabled", !valid);
    el.whatsapp.setAttribute("aria-disabled", String(!valid));
    if (valid) {
      const person = receipt.mode === "individual" ? receipt.people[0] : null;
      const digits = person ? person.phone.replace(/\D/g, "") : "";
      el.whatsapp.href = "https://wa.me/" + digits + "?text=" + encodeURIComponent(receiptText(receipt));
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
    const logoSize = 86, sealSize = 100;
    commands.push("q " + logoSize + " 0 0 " + logoSize + " 465 735 cm /Logo Do Q");
    commands.push("q " + sealSize + " 0 0 " + sealSize + " 445 47 cm /Seal Do Q");
  }
  function pageHeader(commands, title, subtitle, palette) {
    pdfText(commands, 42, 793, 9, "WENDYAM IMPORT EXPORT", "F2", palette.green);
    pdfText(commands, 42, 761, 20, title, "F2", palette.ink);
    pdfText(commands, 42, 741, 9, subtitle, "F1", palette.muted);
    pdfLine(commands, 42, 722, 553, 722, palette.green, 1.2);
    drawBrandImages(commands);
  }
  function pageFooter(commands, pageIndex, pageCount, date, palette) {
    pdfText(commands, 42, 66, 8, "Cachet Wendyam Import Export", "F2", palette.green);
    pdfLine(commands, 42, 39, 553, 39, [0.86,0.89,0.87], 0.6);
    pdfText(commands, 42, 23, 7.5, "WENDYAM IMPORT EXPORT - Reçu établi le " + date, "F2", palette.muted);
    pdfText(commands, 520, 23, 7.5, (pageIndex + 1) + " / " + pageCount, "F1", palette.muted);
  }
  function createReceiptPages(receipt) {
    const pages = [];
    const palette = { green:[0.09,0.31,0.24], ink:[0.12,0.17,0.15], muted:[0.40,0.46,0.43], pale:[0.94,0.97,0.95] };
    const date = new Date().toLocaleDateString("fr-FR");
    if (receipt.mode === "individual") {
      const person = receipt.people[0], commands = [];
      pageHeader(commands, "Reçu individuel", "Établi le " + date, palette);
      pdfRect(commands, 42, 586, 511, 111, palette.pale);
      pdfText(commands, 58, 674, 8, "CLIENT", "F2", palette.green);
      pdfText(commands, 58, 651, 14, clippedText(person.name, 46), "F2", palette.ink);
      pdfText(commands, 58, 630, 9, "Téléphone : " + (person.phone || "Non renseigné"), "F1", palette.muted);
      pdfText(commands, 58, 609, 9, "Commande : " + clippedText(person.order || "Non précisée", 65), "F1", palette.muted);
      pdfText(commands, 58, 564, 9, "Frais de commande", "F1", palette.ink);
      const orderFee = formatMoney(person.orderFee);
      pdfText(commands, 535 - estimatedPdfWidth(orderFee, 9), 564, 9, orderFee, "F1", palette.ink);
      pdfText(commands, 58, 542, 9, "Frais de transport", "F1", palette.ink);
      const transport = formatMoney(person.amount);
      pdfText(commands, 535 - estimatedPdfWidth(transport, 9), 542, 9, transport, "F1", palette.ink);
      pdfLine(commands, 42, 520, 553, 520, [0.86,0.89,0.87], 0.7);
      pdfRect(commands, 42, 445, 511, 57, [0.92,0.96,0.93]);
      pdfText(commands, 58, 467, 11, "TOTAL À PAYER", "F2", palette.green);
      const amount = formatMoney(personTotal(person));
      pdfText(commands, 535 - estimatedPdfWidth(amount, 17), 464, 17, amount, "F2", palette.green);
      pageFooter(commands, 0, 1, date, palette);
      pages.push(commands.join("\n"));
      return pages;
    }

    const pageSize = 12;
    const pageCount = Math.ceil(receipt.people.length / pageSize);
    const groupTotal = receipt.people.reduce((sum, person) => sum + personTotal(person), 0);
    for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
      const commands = [];
      pageHeader(commands, "Reçu de groupe", receipt.people.length + " personnes - " + date, palette);
      const tableTop = 686, headerHeight = 32, rowHeight = 31, x = 42;
      const widths = [74,86,121,90,75,65];
      const labels = ["Nom", "Téléphone", "Article", "Frais commande", "Transport", "Total"];
      pdfRect(commands, x, tableTop - headerHeight, 511, headerHeight, palette.green);
      let left = x;
      labels.forEach((label, index) => {
        pdfText(commands, left + 4, tableTop - 20, 6.3, label, "F2", [1,1,1]);
        left += widths[index];
      });
      const entries = receipt.people.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
      entries.forEach((person, rowIndex) => {
        const rowTop = tableTop - headerHeight - rowIndex * rowHeight;
        const rowBottom = rowTop - rowHeight;
        if (rowIndex % 2 === 0) pdfRect(commands, x, rowBottom, 511, rowHeight, palette.pale);
        pdfLine(commands, x, rowBottom, x + 511, rowBottom, [0.86,0.89,0.87], 0.45);
        const values = [
          clippedText(person.name, 14), clippedText(person.phone || "-", 16),
          clippedText(person.order || "Non précisée", 22), formatMoney(person.orderFee),
          formatMoney(person.amount), formatMoney(personTotal(person))
        ];
        let columnX = x;
        values.forEach((value, columnIndex) => {
          const moneyColumn = columnIndex >= 3;
          const size = moneyColumn ? 6.3 : 7.2;
          const right = moneyColumn;
          const textX = right ? columnX + widths[columnIndex] - estimatedPdfWidth(value, size) - 6 : columnX + 6;
          pdfText(commands, textX, rowBottom + 11, size, value, columnIndex === 0 || columnIndex === 5 ? "F2" : "F1", columnIndex === 5 ? palette.green : palette.ink);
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
      pageFooter(commands, pageIndex, pageCount, date, palette);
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
  function buildPdfBytes(pages) {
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
    const receipt = currentReceipt();
    if (receipt.error) { el.error.textContent = receipt.error; el.error.hidden = false; return; }
    el.error.hidden = true;
    const bytes = buildPdfBytes(createReceiptPages(receipt));
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const link = document.createElement("a");
    const person = receipt.mode === "individual" ? receipt.people[0] : null;
    const slug = person ? person.name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "") : "groupe";
    link.href = url;
    link.download = "Wendyam-recu-" + (slug || "client") + ".pdf";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function updateErrorAfterAttempt() {
    const receipt = currentReceipt();
    el.error.textContent = receipt.error || "";
    el.error.hidden = !receipt.error;
  }
  function shareClick(event) {
    const receipt = currentReceipt();
    if (receipt.error) {
      event.preventDefault();
      el.error.textContent = receipt.error;
      el.error.hidden = false;
    }
  }

  safeLoad();
  if (!state.people.length) state.people = [makePerson()];
  if (!state.people.some(person => person.id === state.selectedPersonId)) state.selectedPersonId = state.people[0].id;
  renderPeople();
  render();

  document.querySelectorAll(".mode-button").forEach(button => button.addEventListener("click", () => {
    state.receiptMode = button.dataset.mode;
    el.error.hidden = true;
    render();
  }));
  el.people.addEventListener("input", event => {
    const input = event.target.closest("[data-field]");
    if (!input) return;
    const card = input.closest("[data-person-id]");
    const person = personById(card.dataset.personId);
    person[input.dataset.field] = input.value;
    el.error.hidden = true;
    renderPicker();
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
    state.people = [makePerson()];
    state.selectedPersonId = state.people[0].id;
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    el.error.hidden = true;
    renderPeople();
    render();
  });
})();
