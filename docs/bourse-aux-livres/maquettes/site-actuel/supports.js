"use strict";

const params = new URLSearchParams(location.search);
const kinds = ["all", "livre", "dvd", "disque"];
const fold = value => String(value ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
const compact = value => fold(value).replace(/[^\p{L}\d]/gu, "");
const records = {
  amelie: { kind: "dvd", title: "Le Fabuleux Destin d’Amélie Poulain", artist: "Jean-Pierre Jeunet", info: "TF1 Vidéo · DVD vidéo · zone 2", code: "3384442032803", stock: 3 },
  daft: { kind: "disque", title: "Random Access Memories", artist: "Daft Punk", info: "Columbia · 2013 · double LP · vinyle", speed: "33⅓", code: "0888837168618", stock: 2 },
  piaf: { kind: "disque", title: "La Vie en rose", artist: "Édith Piaf", info: "Columbia · DF 3152 · 25 cm · gomme-laque", speed: "78", ref: "DF 3152", stock: 1 },
  blue: { kind: "disque", title: "Blue Monday", artist: "New Order", info: "Factory · FAC 73 · 30 cm · maxi vinyle", speed: "45", ref: "FAC 73", stock: 1 },
  sherlock: { kind: "dvd", title: "Sherlock — Saison 1", info: "Coffret · 2 DVD", stock: 0 }
};

function demoState() {
  try {
    return JSON.parse(localStorage.getItem("vpd-maquette-dvd-vinyles"));
  } catch {
    return null;
  }
}

function quantity(id, state) {
  const item = state?.items?.find(row => row.id === id);
  return state?.offline ? state.syncedStock?.[id] ?? records[id].stock : item?.stock ?? records[id].stock;
}

const tabs = [...document.querySelectorAll("[data-support-tab]")];
if (tabs.length) {
  const cards = [...document.querySelectorAll(".book-list > article")];
  for (const card of cards.filter(card => !card.dataset.support)) {
    const meta = card.querySelector(".book-card-meta span");
    if (meta) meta.textContent = "Livre · " + meta.textContent.trim();
  }
  const state = demoState();
  const inputs = [...document.querySelectorAll(".search-form input[name=query]")];
  const availability = [...document.querySelectorAll('input[name="availability"]')];
  let support = kinds.includes(params.get("support")) ? params.get("support") : "all";
  let query = params.get("q") || "";
  const speed = document.querySelector("#support-speed");
  speed.value = params.get("vitesse") || "";
  inputs.forEach(input => { input.value = query; });
  const activeAvailability = availability.find(input => input.value === params.get("stock"));
  if (activeAvailability) activeAvailability.checked = true;

  function update() {
    const checkedStock = availability.find(input => input.checked)?.value || "available";
    tabs.forEach(tab => tab.setAttribute("aria-pressed", String(tab.dataset.supportTab === support)));
    speed.closest("fieldset").hidden = support !== "disque";
    document.querySelector(".filter-group--genre").hidden = support !== "livre";
    const rare = document.querySelector(".rare-option");
    if (rare) rare.hidden = support !== "livre";
    document.querySelector(".external-block").hidden = support !== "livre";
    const next = availability.find(input => input.value === "next")?.closest("label");
    if (next) next.hidden = support === "dvd" || support === "disque";

    const url = new URLSearchParams();
    if (support !== "all") url.set("support", support);
    if (query) url.set("q", query);
    if (support === "disque" && speed.value) url.set("vitesse", speed.value);
    if (checkedStock !== "available") url.set("stock", checkedStock);
    history.replaceState(null, "", url.size ? "?" + url : location.pathname);

    let count = 0;
    for (const card of cards) {
      const kind = card.dataset.support || "livre";
      const id = card.dataset.demoId;
      const item = id ? records[id] : null;
      const stock = id ? quantity(id, state) : (card.querySelector(".availability.available") ? 1 : 0);
      if (item) {
        const label = card.querySelector("[data-stock-label]");
        label.textContent = stock ? stock + (stock > 1 ? " disponibles" : " disponible") : "Épuisé";
        label.closest(".availability").classList.toggle("available", stock > 0);
        const link = card.querySelector("a");
        link.href = "P28-Fiche-support.dc.html?edition=" + id + "&retour=" + encodeURIComponent(url.toString());
      }
      const codeMatches = item && query && [item.code, item.ref].some(code => code && compact(code) === compact(query));
      const found = !query || fold(card.textContent).includes(fold(query)) || codeMatches;
      const stockMatches = checkedStock === "all" || (checkedStock === "available" ? stock > 0 : kind === "livre" && !!card.querySelector(".availability.announced"));
      card.hidden = !found || !stockMatches || (support !== "all" && support !== kind) ||
        (support === "disque" && speed.value && item?.speed !== speed.value);
      if (!card.hidden) count += 1;
    }
    const label = document.querySelector(".section-count");
    label.textContent = count + (count === 1 ? " édition" : " éditions");
    document.querySelector(".support-empty").hidden = count !== 0;
    document.querySelector(".pagination").hidden = true;
  }

  for (const tab of tabs) tab.addEventListener("click", () => {
    support = tab.dataset.supportTab;
    speed.value = "";
    if ((support === "dvd" || support === "disque") && availability.find(input => input.checked)?.value === "next") {
      availability.find(input => input.value === "available").checked = true;
    }
    update();
  });
  document.querySelectorAll(".search-form").forEach(form => form.addEventListener("submit", event => {
    event.preventDefault();
    query = form.elements.query.value.trim();
    inputs.forEach(input => { input.value = query; });
    update();
  }));
  [...availability, speed].forEach(input => input.addEventListener("change", update));
  const panel = document.querySelector(".filters-panel");
  const trigger = panel.querySelector(".mobile-filter-trigger");
  const toggle = open => {
    panel.classList.toggle("filters-panel--mobile-open", open);
    trigger.setAttribute("aria-expanded", String(open));
  };
  trigger.addEventListener("click", () => toggle(trigger.getAttribute("aria-expanded") !== "true"));
  panel.querySelector(".mobile-filter-heading button").addEventListener("click", () => {
    toggle(false);
    trigger.focus();
  });
  document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click", () => {
    document.querySelector(".book-list").classList.toggle("book-grid", button.dataset.view === "grid");
    document.querySelectorAll("[data-view]").forEach(choice => {
      const selected = choice.dataset.view === button.dataset.view;
      choice.classList.toggle("view-option--active", selected);
      choice.setAttribute("aria-pressed", String(selected));
    });
  }));
  const focus = params.get("focus");
  update();
  if (focus) cards.find(card => card.dataset.demoId === focus && !card.hidden)?.querySelector("a").focus();
}

const detail = document.querySelector("#support-detail-title");
if (detail) {
  const id = Object.hasOwn(records, params.get("edition")) ? params.get("edition") : "piaf";
  const item = records[id];
  const n = quantity(id, demoState());
  detail.textContent = item.title;
  document.querySelector("#support-detail-type").textContent = item.kind === "dvd" ? "DVD" : "Disque · " + item.speed + " tours";
  document.querySelector("#support-detail-artist").textContent = item.artist || "";
  document.querySelector("#support-detail-info").textContent = item.info;
  document.querySelector(".detail-support-art").className = "support-cover detail-support-art " + item.kind;
  document.querySelector("#support-detail-availability").textContent = n ?
    n + (n === 1 ? " exemplaire disponible" : " exemplaires disponibles") : "Épuisé";
  const back = new URLSearchParams(params.get("retour") || "");
  back.set("focus", id);
  document.querySelector("[data-back-catalogue]").href = "P04-Recherche.dc.html?" + back;
}

const admin = [...document.querySelectorAll("[data-admin-support]")];
if (admin.length) {
  const books = [...document.querySelectorAll(".catalogue-books-zone, .catalogue-add-zone")];
  const media = document.querySelector(".support-stock");
  const rows = [...media.querySelectorAll("[data-stock-support]")];
  for (const tab of admin) tab.addEventListener("click", () => {
    const support = tab.dataset.adminSupport;
    admin.forEach(button => button.setAttribute("aria-pressed", String(button === tab)));
    books.forEach(section => { section.hidden = support !== "livre" && (support !== "all" || section.classList.contains("catalogue-add-zone")); });
    media.hidden = support === "livre";
    rows.forEach(row => { row.hidden = support !== "all" && row.dataset.stockSupport !== support; });
  });
}
