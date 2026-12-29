"use strict";

const screen = document.querySelector("#ecran");
const announcement = document.querySelector("#annonce");
const assets = "../site-actuel/images/";
const storageKey = "vpd-maquette-dvd-vinyles";
const supports = { tous: "Tous", livre: "Livres", dvd: "DVD", disque: "Disques" };
const singular = { livre: "Livre", dvd: "DVD", disque: "Disque" };
const speeds = ["33⅓", "45", "78", "16⅔", "Autre", "Inconnue"];
const speedOptions = speeds.map(speed => [
  speed, ["Autre", "Inconnue"].includes(speed) ? speed : speed + " tours"
]);
const seed = [
  { id: "prince", kind: "livre", title: "Le Petit Prince", artist: "Antoine de Saint‑Exupéry", code: "9782070612758", info: "Gallimard Jeunesse", genre: "Jeunesse", cover: "couverture-1.svg", stock: 7, published: true },
  { id: "amelie", kind: "dvd", title: "Le Fabuleux Destin d’Amélie Poulain", artist: "Jean-Pierre Jeunet", code: "3384442032803", info: "DVD vidéo · TF1 Vidéo", details: "France · Zone 2 · Français", stock: 3, published: true },
  { id: "daft", kind: "disque", title: "Random Access Memories", artist: "Daft Punk", code: "0888837168618", ref: "88883716861", info: "Columbia · 2013", speed: "33⅓", diameter: "30", count: 2, material: "Vinyle", stock: 2, published: true },
  { id: "piaf", kind: "disque", title: "La Vie en rose", artist: "Édith Piaf", ref: "DF 3152", info: "Columbia · 25 cm", speed: "78", diameter: "25", material: "Gomme-laque", details: "Face B · Un refrain courait dans la rue", stock: 1, published: true },
  { id: "fables", kind: "livre", title: "Fables", artist: "Jean de La Fontaine", info: "Le Livre de Poche", genre: "Classiques", cover: "couverture-2.svg", stock: 4, published: true },
  { id: "blue", kind: "disque", title: "Blue Monday", artist: "New Order", ref: "FAC 73", info: "Factory · Royaume-Uni · 1983", speed: "45", diameter: "30", material: "Vinyle", stock: 1, published: true },
  { id: "blue-de", kind: "disque", title: "Blue Monday", artist: "New Order", ref: "FAC 73", info: "Factory · Allemagne · 1983", speed: "45", diameter: "30", material: "Vinyle", stock: 0, published: true },
  { id: "baschung", kind: "disque", title: "Fantaisie militaire", artist: "Alain Bashung", info: "Barclay", speed: "33⅓", diameter: "30", stock: 1, published: false },
  { id: "sherlock", kind: "dvd", title: "Sherlock — Saison 1", info: "Coffret · 2 DVD", count: 2, stock: 0, published: true }
];

const initial = {
  items: seed,
  operations: [],
  issues: [{ id: "exemple", title: "DVD remis sans code lisible", kind: "dvd", quantity: 1 }],
  pending: 0,
  offline: false,
  sequence: 1
};

function restored() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && Array.isArray(saved.items) && Array.isArray(saved.operations) && Array.isArray(saved.issues)) return saved;
  } catch {
    // Un aperçu ouvert en mode privé reste utilisable pendant la session.
  }
  return structuredClone(initial);
}

let state = restored();
let current = "catalogue";
let returnFocus;
let lastSale;
let cart = [];
let cartScans = [];
let memberCard = false;
let cashView = "panier";
let cashSearch = "";
let tri = { view: "lecteur", mode: "maintenant", note: "" };
let admin = { tab: "fiches", filter: "tous", item: "baschung", query: "", feedback: "" };

function save() {
  if (!state.offline) state.syncedStock = Object.fromEntries(state.items.map(item => [item.id, item.stock]));
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // La persistance n'est pas nécessaire pour parcourir la maquette.
  }
}

const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);
const normalize = value => String(value ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
const compact = value => normalize(value).replace(/[^a-z0-9]/g, "");
const gtin = value => String(value ?? "").replace(/\D/g, "").padStart(13, "0");
const itemById = id => state.items.find(item => item.id === id);
const publicStock = item => state.offline ? (state.syncedStock?.[item.id] ?? item.stock) : item.stock;
const operations = (kind, title, quantity) => {
  state.operations.unshift({ kind, title, quantity, pending: state.offline });
  if (state.offline) state.pending += 1;
  save();
};
const articleCount = quantity => quantity + (quantity === 1 ? " article" : " articles");
const button = (action, label, value = "", style = "") =>
  '<button class="button ' + style + '" type="button" data-action="' + action + '" data-value="' + escape(value) + '">' + escape(label) + "</button>";
const tag = item => '<span class="kind">' + singular[item.kind] + (item.speed && item.speed !== "Inconnue" ? " · " + escape(item.speed) + " tours" : "") + "</span>";
const description = item => [item.artist, item.info].filter(Boolean).map(escape).join(" · ");
const selectOptions = (values, selected) => (Array.isArray(values) ? values : Object.entries(values)).map(([value, name]) =>
  '<option value="' + escape(value) + '"' + (value === selected ? " selected" : "") + ">" + escape(name) + "</option>").join("");

function matches(item, query) {
  const full = normalize(query);
  if (!full) return true;
  const text = normalize([item.title, item.artist, item.info, item.ref, item.id].join(" "));
  const code = compact(query);
  return full.split(/\s+/).every(word => text.includes(word)) ||
    Boolean(code && ((item.code && gtin(item.code) === gtin(code) && /^\d+$/.test(code)) ||
    (item.ref && compact(item.ref) === code) || compact(item.id) === code));
}

function art(item) {
  const image = item.cover ? '<img src="' + assets + item.cover + '" alt="">' : "";
  return '<span class="art ' + item.kind + '" aria-hidden="true">' + image + "</span>";
}

function shell(content) {
  return '<div class="site-header"><div class="wrap"><a class="brand" href="#catalogue">' +
    '<img src="' + assets + 'papillon_without_back.png" alt="">Bourse aux livres</a></div></div>' + content;
}

function readRoute() {
  const [route, opts] = (location.hash.slice(1) || "catalogue").split("?");
  return { route, params: new URLSearchParams(opts) };
}

function catalogue() {
  const { params } = readRoute();
  const support = params.has("support") && Object.hasOwn(supports, params.get("support")) ? params.get("support") : "tous";
  const speed = support === "disque" ? params.get("vitesse") || "" : "";
  const genre = support === "livre" ? params.get("genre") || "" : "";
  const availability = params.get("stock") === "tout" ? "tout" : "disponible";
  const listMode = params.get("vue") === "liste";
  const query = params.get("q") || "";
  const filters = '<label class="field">Disponibilité<select name="stock">' +
    selectOptions({ disponible: "Disponible maintenant", tout: "Toutes les fiches" }, availability) + "</select></label>" +
    (support === "disque" ? '<label class="field">Vitesse<select name="vitesse">' +
    selectOptions([["", "Toutes les vitesses"], ...speedOptions], speed) + "</select></label>" : "") +
    (support === "livre" ? '<label class="field">Genre<select name="genre">' +
    selectOptions({ "": "Tous les genres", Jeunesse: "Jeunesse", Classiques: "Classiques" }, genre) + "</select></label>" : "");
  screen.innerHTML = shell('<section class="intro"><div class="wrap"><h1>Rechercher dans le catalogue</h1>' +
    '<form class="search" data-form="catalogue"><label class="sr-only" for="recherche">Titre, auteur, artiste ou code</label>' +
    '<input id="recherche" name="q" type="search" value="' + escape(query) + '" placeholder="Un titre, un artiste, un code de vinyle…">' +
    '<button class="button primary">Rechercher</button></form></div></section>' +
    '<section class="wrap catalogue-content"><div class="catalogue-tools"><div class="row between">' +
    '<div class="segment" role="group" aria-label="Support">' +
    Object.entries(supports).map(([value, label]) => '<button type="button" data-support="' + value + '" aria-pressed="' +
      (support === value) + '">' + label + "</button>").join("") +
    '</div>' + button("view", listMode ? "Vue grille" : "Vue liste", listMode ? "" : "liste") +
    '</div><details class="filters"' + (speed || genre || availability === "tout" ? " open" : "") +
    '><summary>Filtres</summary><div class="row">' + filters + '</div></details></div>' +
    '<div id="resultats"></div></section>');
  renderResults(params);
}

function renderResults(params) {
  const support = params.get("support") || "tous";
  const results = state.items.filter(item => item.published &&
    (params.get("stock") === "tout" || publicStock(item) > 0) &&
    (support === "tous" || support === item.kind) &&
    (!params.get("vitesse") || item.speed === params.get("vitesse")) &&
    (!params.get("genre") || item.genre === params.get("genre")) &&
    matches(item, params.get("q")));
  const suffix = params.size ? "?" + params : "";
  const heading = results.length === 1 ? "1 résultat" : results.length + " résultats";
  document.querySelector("#resultats").innerHTML =
    '<h2 class="results-heading" aria-live="polite">' + heading + "</h2>" +
    (results.length ? '<ul class="cards' + (params.get("vue") === "liste" ? " list-view" : "") + '">' +
      results.map(item => '<li><a id="carte-' + item.id + '" data-article="' + item.id + '" class="card" href="#fiche/' +
        item.id + suffix + '">' + art(item) + '<div class="card-info">' + tag(item) +
        '<h3>' + escape(item.title) + '</h3><small>' + description(item) + '</small><span class="availability' +
        (publicStock(item) ? "" : " sold") + '">' + (publicStock(item) ? "Disponible" : "Épuisé") + "</span></div></a></li>").join("") + "</ul>" :
      '<div class="panel stack"><p>Aucune fiche ne correspond à cette recherche.</p><div class="row">' +
      button("broaden", "Voir tous les supports") + button("all-stock", "Inclure les fiches épuisées") + "</div></div>");
}

function setCatalogParam(key, value, redraw) {
  const { params } = readRoute();
  const field = document.querySelector("#recherche");
  if (field && key !== "q") {
    if (field.value.trim()) params.set("q", field.value.trim());
    else params.delete("q");
  }
  if (key === "support") {
    params.delete("vitesse");
    params.delete("genre");
  }
  if (value) params.set(key, value);
  else params.delete(key);
  history.replaceState(null, "", "#catalogue" + (params.size ? "?" + params : ""));
  if (redraw) catalogue();
  else renderResults(params);
}

function fiche(id, params) {
  const item = itemById(id);
  const back = "#catalogue" + (params.size ? "?" + params : "");
  if (!item || !item.published) {
    screen.innerHTML = shell('<div class="wrap catalogue-content stack"><h1>Fiche indisponible</h1><a href="' + back + '">Retour aux résultats</a></div>');
    return;
  }
  const fields = {
    "Édition": item.info, "Référence": item.ref, "Code-barres": item.code, "Diamètre": item.diameter ? item.diameter + " cm" : "",
    "Matière": item.material, "Nombre de disques": item.count, "Informations": item.details
  };
  const quantity = publicStock(item);
  screen.innerHTML = shell('<section class="wrap catalogue-content stack"><a href="' + back +
    '">← Retour aux résultats</a><div class="details-layout">' + art(item) + '<div class="stack">' + tag(item) +
    '<h1>' + escape(item.title) + '</h1><p class="muted">' + escape(item.artist) + '</p><p class="availability' +
    (quantity ? "" : " sold") + '">' + (quantity ? quantity + (quantity === 1 ? " exemplaire disponible" : " exemplaires disponibles") : "Épuisé") +
    '</p><p class="muted">Disponibilité indicative, mise à jour après synchronisation de la bourse.</p><dl class="specs">' +
    Object.entries(fields).filter(([, value]) => value).map(([name, value]) => "<dt>" + name + "</dt><dd>" + escape(value) + "</dd>").join("") +
    "</dl></div></div></section>");
}

const formHead = (name, title) => '<form class="stack" data-form="' + name + '"><h2>' + title + '</h2>';
const searchField = (name, label, value = "") => '<label class="field">' + label + '<input name="' + name + '" value="' +
  escape(value) + '" autocomplete="off"></label>';
const submit = label => '<button class="button primary">' + label + "</button>";
const choice = (items, action) => items.map(item =>
  '<button class="button" type="button" data-action="' + action + '" data-value="' + escape(item.id) + '">' +
  escape(item.title) + '<span class="choice-label">' + escape(singular[item.kind]) + (description(item) ? " · " + description(item) : "") +
  (item.speed && item.speed !== "Inconnue" ? " · " + escape(item.speed) + " tours" : "") + "</span></button>").join("");

function terrain(isCash, content, controls) {
  const mode = isCash ? "Caisse" : tri.mode === "prochaine" ? "Prochaine bourse" : "Disponible maintenant";
  const tone = isCash ? "cash" : tri.mode === "prochaine" ? "next" : "";
  const status = state.offline ? "Hors ligne · Stock du cache" : "En ligne";
  const demos = isCash ?
    [["panier", "Panier mixte"], ["inconnu", "Article inconnu remis"], ["dernier", "Stock insuffisant"]] :
    [["livre", "Livre reconnu"], ["dvd", "DVD inconnu avec code"], ["sans-code", "Disque sans code"], ["ambigu", "Plusieurs pressages"], ["panne", "Notice introuvable"]];
  screen.innerHTML = '<div class="wrap terrain-layout"><section class="device" aria-label="' + (isCash ? "Caisse" : "Scanette") +
    '"><header class="mode-bar ' + tone + ' row between"><h1>' + mode + '</h1><span class="mono">Bourse du 14 mars</span></header>' +
    '<div class="status-strip row between ' + (state.offline ? "offline" : "") + '"><span>' + status +
    '</span><span class="mono">' + (state.pending ? state.pending + " à synchroniser" : "À jour") + '</span></div>' +
    '<div class="device-body stack">' + content + '</div><div class="device-tools row">' + controls + '</div></section>' +
    '<aside class="panel demo stack"><h2>Scénarios de la maquette</h2><ul class="list">' +
    demos.map(([scenario, label]) => "<li>" + button("scenario", label, scenario) + "</li>").join("") +
    (isCash ? "<li>" + button("member", "Scanner une carte membre") + "</li>" : "") +
    '</ul><div class="rule stack">' + button("offline", state.offline ? "Rétablir la connexion" : "Simuler une coupure") +
    (isCash ? "" : button("mode", tri.mode === "prochaine" ? "Passer en Disponible maintenant" : "Essayer le mode Prochaine bourse")) +
    "</div></aside></div>";
}

function renderTri() {
  let content = "";
  let actions = button("tri-back", "Reprendre le scan");
  const article = itemById(tri.item);
  switch (tri.view) {
    case "lecteur":
      content = (tri.note ? '<p class="success" role="status">' + escape(tri.note) + "</p>" : "") +
        '<div class="reader"><span class="reader-frame" aria-hidden="true"></span><span>Scannez le code-barres</span></div>' +
        (tri.label ? '<div class="panel mono">Étiquette VPD · ' + escape(tri.label.toUpperCase()) + "</div>" : "");
      actions = button("tri-find", "Rechercher ou saisir", "", "primary") + button("summary", "Récapitulatif") +
        (tri.printId && !tri.label ? button("label", "Imprimer l’étiquette", tri.printId) : "");
      break;
    case "recherche": {
      const results = tri.query ? state.items.filter(item => matches(item, tri.query)).slice(0, 5) : [];
      content = formHead("tri-search", "Rechercher ou saisir") +
        searchField("query", "Titre, artiste, référence ou code", tri.query) +
        '<div class="row">' + submit("Rechercher") + "</div></form>" +
        (results.length ? '<div class="choices stack">' + choice(results, "tri-item") + "</div>" :
          tri.query ? '<p class="muted">Aucune fiche correspondante dans ' + (state.offline ? "le cache." : "le stock VPD.") + "</p>" : "");
      actions = button("new", "Créer une fiche") + actions;
      break;
    }
    case "choix":
      content = '<h2>Quel support avez-vous&nbsp;?</h2>' +
        (tri.code ? '<p class="muted mono">' + escape(tri.code) + "</p>" : "") +
        '<div class="choices stack">' + button("media", "DVD", "dvd") + button("media", "Disque", "disque") + "</div>";
      actions += button("set-aside", "Mettre de côté");
      break;
    case "notice":
      content = '<h2>Recherche de notice</h2><p class="muted mono">' + escape(tri.code) + "</p>" +
        (tri.suggestion ? '<div class="panel stack">' + tag(tri.suggestion) + '<h3>' + escape(tri.suggestion.title) +
          '</h3><p class="muted">Notice proposée par le Sudoc</p>' + button("suggestion", "Utiliser cette notice", "", "primary") + "</div>" :
          '<p class="muted" role="status">' + (tri.loading ? "Recherche de notice…" : "Aucune notice exploitable. Vous pouvez saisir la fiche.") + "</p>");
      actions = button("manual", "Saisir la fiche") + actions;
      break;
    case "fiche": {
      const draft = tri.suggestion || {};
      const isDisc = tri.kind === "disque";
      content = formHead("create", "Nouvelle fiche " + (isDisc ? "disque" : "DVD")) +
        '<label class="field">Titre<input name="title" value="' + escape(draft.title) + '" required></label>' +
        (isDisc ? searchField("artist", "Artiste") : "") +
        (tri.code ? '<p class="mono muted">Code-barres · ' + escape(tri.code) + "</p>" : "") +
        (isDisc ? '<label class="field">Vitesse<select name="speed">' + selectOptions(speedOptions, "Inconnue") + "</select></label>" : "") +
        '<details class="filters"><summary>Détails de l’édition</summary><div class="edit-fields">' +
        searchField("info", isDisc ? "Label" : "Distributeur") + searchField("ref", "Référence d’édition") +
        '<label class="field">Nombre de disques<input name="count" type="number" min="1" value="' + (draft.count || "") + '"></label>' +
        (isDisc ? '<label class="field">Diamètre<select name="diameter">' + selectOptions({ "": "Inconnu", 17: "17 cm", 25: "25 cm", 30: "30 cm", autre: "Autre" }, "") +
          '</select></label><label class="field">Matière<select name="material">' + selectOptions({ "": "Inconnue", Vinyle: "Vinyle", "Gomme-laque": "Gomme-laque", Autre: "Autre" }, "") +
          '</select></label>' + searchField("details", "Année, pays ou finition") : searchField("details", "Langues, sous-titres ou zone")) + "</div></details>" +
        '<p class="muted">Vérifiez que l’article est complet avant de l’ajouter.</p>' + submit("Créer et ajouter 1 exemplaire") + "</form>";
      actions += button("set-aside", "Mettre de côté");
      break;
    }
    case "reconnu":
      content = '<h2>' + (article.kind === "livre" ? "Livre reconnu" : "Article reconnu") + '</h2><div class="panel stack">' + tag(article) + "<h3>" + escape(article.title) +
        "</h3><p>" + description(article) + '</p><p class="muted">' + article.stock + " en stock" +
        (state.offline ? " · Données du cache" : "") + "</p></div><p>" + (article.kind === "livre" ?
          "Vérifiez l’état du livre avant de le garder." : "Vérifiez le disque, la pochette ou le boîtier et la complétude du coffret.") + "</p>";
      actions = button("tri-add", article.kind === "livre" ? "Garder" : "Ajouter 1 exemplaire", article.id, "primary") + button("set-aside", "Mettre de côté") +
        (article.stock ? button("tri-remove", "Retirer du stock") : "") + actions;
      break;
    case "retrait":
      content = formHead("tri-remove", "Retirer un exemplaire") + '<p>' + escape(article.title) +
        '</p><label class="field">Motif<input name="reason" required></label>' + submit("Confirmer le retrait") + "</form>";
      break;
    case "prochaine":
      content = '<h2>Prochaine bourse</h2><p class="warning">Les DVD et les disques sont triés en « Disponible maintenant » pendant le pilote.</p>';
      actions = button("set-aside", "Mettre de côté", "", "primary") + actions;
      break;
    case "recap": {
      const entries = state.operations.filter(op => op.kind === "Entrée");
      content = '<h2>Récapitulatif du tri</h2><div class="panel stack">' +
        Object.entries(singular).map(([kind, label]) => '<div class="row between"><span>' + label + '</span><strong>' +
          entries.filter(op => op.support === kind).length + '</strong></div>').join("") +
        '<p class="mono">' + state.operations.filter(op => op.kind === "Retrait").length + " retrait(s) · " +
        state.operations.filter(op => op.kind === "Annulation d’entrée").length + " annulation(s) · " +
        state.pending + ' à synchroniser</p></div>' +
        (entries.some(op => !op.undone && itemById(op.itemId)?.stock > 0) ? button("tri-undo", "Annuler la dernière entrée") : "");
      break;
    }
  }
  terrain(false, content, actions);
}

function renderCash() {
  let content;
  let actions = button("cash-find", "Rechercher ou saisir");
  if (cashView === "recherche") {
    const results = (cashSearch ? state.items.filter(item => matches(item, cashSearch)) : state.items).slice(0, 6);
    content = formHead("cash-search", "Ajouter un article") + searchField("query", "Titre, référence ou code", cashSearch) +
      submit("Rechercher") + '</form><div class="choices stack">' + choice(results, "cart-add") + '</div>';
    actions = button("cash-back", "Retour au panier") + button("issue", "Enregistrer un écart");
  } else if (cashView === "écart") {
    content = formHead("issue", "Article remis à rapprocher") + '<label class="field">Support<select name="kind">' +
      selectOptions({ dvd: "DVD", disque: "Disque" }, "dvd") + '</select></label><label class="field">Code ou courte description' +
      '<input name="title" required placeholder="Ex. DVD sans code lisible"></label>' + submit("Enregistrer un écart") + "</form>";
    actions = button("cash-back", "Retour au panier");
  } else if (cashView === "validé" && lastSale) {
    content = '<h2>Vente enregistrée</h2><p class="success">' + articleCount(lastSale.total) +
      (state.offline ? " · À synchroniser" : "") + '</p>' + (lastSale.issues.length ?
        '<p class="warning">Un écart de stock a été transmis à l’administration.</p>' : "");
    actions = button("cash-back", "Nouvelle vente", "", "primary") + button("sale-undo", "Annuler la vente");
  } else {
    content = '<h2>Vente en cours</h2>' + (memberCard ? '<p class="badge">Carte membre · Lignes livres</p>' : "") +
      (cart.length ? '<ul class="list">' + cart.map(line => {
      const item = itemById(line.id);
      return '<li class="list-row stack"><div class="row between"><div class="stack">' + tag(item) +
        "<h3>" + escape(item.title) + '</h3></div><strong>× ' + line.quantity + "</strong></div>" +
        (line.quantity > item.stock ? '<span class="warning">Stock insuffisant. La sortie sera à rapprocher.</span>' : "") + "</li>";
    }).join("") + '</ul><p class="mono">' + articleCount(cart.reduce((sum, line) => sum + line.quantity, 0)) +
      ' · Encaissement au comptoir</p>' : '<p class="muted">Scannez un article ou recherchez sa fiche.</p>');
    if (cart.length) actions = button("sale", "Valider", "", "primary") + button("cart-remove", "Retirer le dernier") + actions;
  }
  terrain(true, content, actions);
}

function renderAdmin() {
  const tabs = { fiches: "Catalogue", journal: "Journal", écarts: "Écarts à rapprocher" };
  let content;
  if (admin.tab === "journal") {
    content = '<div class="panel stack"><h2>Journal des mouvements</h2>' + (state.operations.length ?
      '<ul class="list">' + state.operations.map(op => '<li class="list-row row between"><div><strong>' + escape(op.title) +
        '</strong><br><small>' + op.kind + (op.pending ? " · À synchroniser" : "") + "</small></div><span class='mono'>" +
        (op.quantity > 0 ? "+" : "") + op.quantity + "</span></li>").join("") + "</ul>" :
      '<p class="muted">Validez un tri ou une vente pour voir les mouvements ici.</p>') + "</div>";
  } else if (admin.tab === "écarts") {
    content = '<div class="panel stack"><h2>Écarts à rapprocher</h2>' + (state.issues.length ?
      state.issues.map(issue => '<form class="stack rule" data-form="reconcile" data-id="' + issue.id + '"><strong>' + escape(issue.title) +
        '</strong><label class="field">Rattacher à une édition<select name="id" required><option value="">Choisir une fiche</option>' +
        selectOptions(Object.fromEntries(state.items.filter(item => item.kind === issue.kind && item.stock >= issue.quantity)
          .map(item => [item.id, item.title + (item.info ? " · " + item.info : "")])), "") +
        '</select></label><div class="row">' + submit("Rapprocher") + '</div></form>').join("") :
      '<p class="muted">Aucun écart en attente.</p>') + "</div>";
  } else {
    const item = itemById(admin.item);
    const matchesAdmin = state.items.filter(row => (admin.filter === "tous" || row.kind === admin.filter) && matches(row, admin.query));
    content = '<div class="admin-grid"><section class="panel stack"><h2>Le fonds</h2><form class="row" data-form="admin-search">' +
      '<label class="field">Support<select name="kind">' + selectOptions(supports, admin.filter) + "</select></label>" +
      searchField("query", "Titre, référence ou code", admin.query) + submit("Filtrer") +
      '</form><div class="choices stack">' + (matchesAdmin.length ? choice(matchesAdmin, "admin-item") :
      '<p class="muted">Aucune fiche correspondante.</p>') + '</div></section>' +
      '<section class="panel stack"><h2>Fiche de stock</h2>' + tag(item) + '<h3>' + escape(item.title) + '</h3><p class="muted">' +
      description(item) + '</p><div class="row between"><span>' + item.stock + ' en stock</span><span class="badge">' +
      (item.published ? "Publiée" : "Interne") + '</span></div><div class="row">' +
      button("publish", item.published ? "Masquer la fiche" : "Publier la fiche") + '</div>' +
      '<details class="filters rule"><summary>Modifier la fiche</summary><form class="stack" data-form="edition">' +
      '<label class="field">Titre<input name="title" value="' + escape(item.title) + '" required></label>' +
      searchField("info", "Information d’édition", item.info) + submit("Enregistrer la fiche") + "</form></details>" +
      '<details class="filters rule"><summary>Corriger la quantité</summary><form class="stack" data-form="stock">' +
      '<label class="field">Quantité relevée<input name="quantity" type="number" min="0" value="' + item.stock + '" required></label>' +
      '<label class="field">Motif<input name="reason" required></label>' + submit("Enregistrer la correction") + "</form></details></section></div>";
  }
  screen.innerHTML = shell('<section class="wrap admin-layout stack"><h1>Administration</h1><div class="segment admin-toolbar" role="group" aria-label="Vues d’administration">' +
    Object.entries(tabs).map(([id, label]) => '<button type="button" aria-pressed="' + (admin.tab === id) +
      '" data-action="admin-tab" data-value="' + id + '">' + label + (id === "écarts" ? " (" + state.issues.length + ")" : "") + "</button>").join("") +
    "</div>" + (admin.feedback ? '<p class="success" role="status">' + escape(admin.feedback) + "</p>" : "") + content + "</section>");
}

function render({ focus = false } = {}) {
  const { route, params } = readRoute();
  const name = route.split("/")[0];
  current = ["tri", "caisse", "admin", "fiche"].includes(name) ? name : "catalogue";
  for (const link of document.querySelectorAll("[data-screen]")) {
    if (link.dataset.screen === (current === "fiche" ? "catalogue" : current)) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (current === "tri") renderTri();
  else if (current === "caisse") renderCash();
  else if (current === "admin") renderAdmin();
  else if (current === "fiche") fiche(route.split("/")[1], params);
  else catalogue();
  if (focus) {
    const target = current === "catalogue" && returnFocus ? document.getElementById("carte-" + returnFocus) : null;
    if (target) target.focus();
    else {
      screen.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }
}

function openKnown(id) {
  const item = itemById(id);
  tri.view = tri.mode === "prochaine" && item.kind !== "livre" ? "prochaine" : "reconnu";
  tri.item = id;
}

function startNotice(kind) {
  tri.kind = kind;
  if (tri.mode === "prochaine") {
    tri.view = "prochaine";
    return;
  }
  if (!tri.code) {
    tri.view = "fiche";
    return;
  }
  tri.view = "notice";
  tri.suggestion = null;
  tri.loading = !state.offline;
  if (tri.loading) {
    const request = tri;
    const code = tri.code;
    setTimeout(() => {
      if (tri !== request || tri.view !== "notice" || tri.code !== code) return;
      tri.loading = false;
      if (kind === "dvd" && code === "3388337128879" && !state.offline) {
        tri.suggestion = { kind: "dvd", title: "Astérix et Obélix : Mission Cléopâtre", count: 1 };
      }
      if (current === "tri") renderTri();
    }, 750);
  }
}

function addStock(item) {
  item.stock += 1;
  operations("Entrée", item.title, 1);
  state.operations[0].itemId = item.id;
  state.operations[0].support = item.kind;
  save();
  tri.view = "lecteur";
  tri.note = "1 exemplaire ajouté · " + item.title;
  tri.printId = item.code ? "" : item.id;
  tri.label = "";
}

function addCart(id) {
  const row = cart.find(line => line.id === id);
  if (row) row.quantity += 1;
  else cart.push({ id, quantity: 1 });
  cartScans.push(id);
  cashView = "panier";
}

function issueFor(kind, title, quantity) {
  const issue = { id: "écart-" + state.sequence++, kind, title, quantity };
  state.issues.unshift(issue);
  return issue.id;
}

function sell() {
  lastSale = { total: 0, lines: [], issues: [] };
  for (const line of cart) {
    const item = itemById(line.id);
    const deducted = Math.min(line.quantity, item.stock);
    item.stock -= deducted;
    if (deducted < line.quantity) lastSale.issues.push(issueFor(item.kind, item.title, line.quantity - deducted));
    lastSale.lines.push({ id: item.id, deducted });
    lastSale.total += line.quantity;
    operations("Sortie", item.title, -deducted);
  }
  cart = [];
  cartScans = [];
  memberCard = false;
  cashView = "validé";
}

function demo(value) {
  if (current === "caisse") {
    cart = [];
    cartScans = [];
    if (value === "panier") for (const id of ["prince", "amelie", "daft"]) addCart(id);
    if (value === "inconnu") cashView = "écart";
    if (value === "dernier") {
      for (let index = 0; index <= itemById("piaf").stock; index += 1) addCart("piaf");
    }
    return;
  }
  tri = { view: "choix", mode: tri.mode, note: "" };
  if (value === "livre") openKnown("prince");
  if (value === "dvd") tri.code = "3388337128879";
  if (value === "panne") tri.code = "5021732741295";
  if (value === "sans-code" || value === "ambigu") {
    tri.view = "recherche";
    tri.query = value === "ambigu" ? "FAC 73" : "";
  }
}

function act(action, value) {
  switch (action) {
    case "scenario": demo(value); break;
    case "offline":
      if (!state.offline) save();
      state.offline = !state.offline;
      if (!state.offline) {
        state.pending = 0;
        for (const op of state.operations) op.pending = false;
      }
      save();
      break;
    case "mode": tri = { view: "lecteur", mode: tri.mode === "prochaine" ? "maintenant" : "prochaine" }; break;
    case "tri-back": tri = { view: "lecteur", mode: tri.mode }; break;
    case "tri-find": tri.view = "recherche"; break;
    case "new": tri.view = "choix"; tri.code = ""; tri.suggestion = null; break;
    case "media": startNotice(value); break;
    case "manual": tri.suggestion = null; tri.view = "fiche"; break;
    case "suggestion": tri.view = "fiche"; break;
    case "tri-item": openKnown(value); break;
    case "tri-add": addStock(itemById(value)); break;
    case "tri-remove": tri.view = "retrait"; break;
    case "set-aside": tri.view = "lecteur"; tri.note = "Article mis de côté"; break;
    case "summary": tri.view = "recap"; break;
    case "label": tri.label = value; break;
    case "tri-undo": {
      const entry = state.operations.find(op => op.kind === "Entrée" && !op.undone);
      const item = entry && itemById(entry.itemId);
      if (item && item.stock > 0) {
        item.stock -= 1;
        entry.undone = true;
        operations("Annulation d’entrée", item.title, -1);
      }
      break;
    }
    case "cash-find": cashView = "recherche"; break;
    case "cash-back": cashView = "panier"; break;
    case "cart-add": addCart(value); break;
    case "member": memberCard = true; cashView = "panier"; break;
    case "cart-remove": {
      const last = cart.find(line => line.id === cartScans.pop());
      if (last.quantity > 1) last.quantity -= 1;
      else cart = cart.filter(line => line !== last);
      break;
    }
    case "issue": cashView = "écart"; break;
    case "sale": sell(); break;
    case "sale-undo":
      for (const line of lastSale.lines) {
        const item = itemById(line.id);
        item.stock += line.deducted;
        operations("Annulation de vente", item.title, line.deducted);
      }
      state.issues = state.issues.filter(issue => !lastSale.issues.includes(issue.id));
      lastSale = null;
      cashView = "panier";
      save();
      break;
    case "admin-tab": admin.tab = value; admin.feedback = ""; break;
    case "admin-item": admin.item = value; admin.feedback = ""; break;
    case "publish": {
      const item = itemById(admin.item);
      item.published = !item.published;
      admin.feedback = item.published ? "La fiche est visible dans le catalogue public." : "La fiche est maintenant interne.";
      save();
      break;
    }
  }
  render();
  if (["scenario", "media", "tri-add", "sale", "sale-undo", "admin-tab", "summary", "tri-item", "tri-find", "manual", "suggestion"].includes(action)) {
    const heading = screen.querySelector(".device-body h2, .admin-layout h2") || screen;
    heading.setAttribute("tabindex", "-1");
    heading.focus({ preventScroll: true });
    if (action === "scenario") window.scrollTo(0, 0);
  }
}

screen.addEventListener("click", event => {
  const article = event.target.closest("[data-article]");
  if (article) returnFocus = article.dataset.article;
  const support = event.target.closest("[data-support]");
  if (support) {
    setCatalogParam("support", support.dataset.support, true);
    screen.querySelector('[data-support="' + support.dataset.support + '"]').focus();
    return;
  }
  const control = event.target.closest("[data-action]");
  if (!control) return;
  const { action, value } = control.dataset;
  if (action === "view") setCatalogParam("vue", value, true);
  else if (action === "broaden") setCatalogParam("support", "tous", true);
  else if (action === "all-stock") setCatalogParam("stock", "tout", true);
  else act(action, value);
});

screen.addEventListener("change", event => {
  if (current === "catalogue" && event.target.matches(".filters select")) setCatalogParam(event.target.name, event.target.value, false);
});

screen.addEventListener("submit", event => {
  const form = event.target;
  const kind = form.dataset.form;
  if (!kind) return;
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  if (kind === "catalogue") {
    setCatalogParam("q", data.q.trim(), false);
    return;
  }
  if (kind === "tri-search") {
    tri.query = data.query.trim();
    const known = state.items.find(item => item.code && gtin(item.code) === gtin(tri.query) && /^\d{12,13}$/.test(tri.query));
    if (known) openKnown(known.id);
    else if (/^\d{12,13}$/.test(tri.query)) {
      const valid = [...gtin(tri.query)].reverse().reduce((sum, digit, index) =>
        sum + Number(digit) * (index % 2 === 0 ? 1 : 3), 0) % 10 === 0;
      if (valid) {
        tri.code = gtin(tri.query);
        tri.view = "choix";
      } else {
        const input = form.elements.query;
        input.setCustomValidity("Le code-barres est invalide.");
        input.reportValidity();
        input.addEventListener("input", () => input.setCustomValidity(""), { once: true });
        return;
      }
    }
  } else if (kind === "create") {
    if (!data.title.trim()) {
      form.elements.title.setCustomValidity("Saisissez un titre.");
      form.elements.title.reportValidity();
      form.elements.title.addEventListener("input", () => form.elements.title.setCustomValidity(""), { once: true });
      return;
    }
    const item = { ...data, id: "vpd-" + String(state.sequence++).padStart(3, "0"), title: data.title.trim(),
      kind: tri.kind, code: tri.code, stock: 0, published: false };
    state.items.unshift(item);
    addStock(item);
  } else if (kind === "tri-remove") {
    const item = itemById(tri.item);
    if (item.stock > 0 && data.reason.trim()) {
      item.stock -= 1;
      operations("Retrait", item.title + " · " + data.reason.trim(), -1);
      tri.view = "lecteur";
      tri.note = "Exemplaire retiré · " + item.title;
    }
  } else if (kind === "cash-search") {
    cashSearch = data.query.trim();
  } else if (kind === "issue") {
    const issueId = issueFor(data.kind, data.title.trim(), 1);
    lastSale = { total: 1, lines: [], issues: [issueId] };
    operations("Sortie à rapprocher", data.title.trim(), 0);
    cashView = "validé";
  } else if (kind === "admin-search") {
    admin.filter = data.kind;
    admin.query = data.query.trim();
  } else if (kind === "edition") {
    const item = itemById(admin.item);
    if (!data.title.trim()) return;
    item.title = data.title.trim();
    item.info = data.info.trim();
    save();
    admin.feedback = "Fiche mise à jour.";
  } else if (kind === "stock") {
    const item = itemById(admin.item);
    const next = form.elements.quantity.valueAsNumber;
    const delta = next - item.stock;
    item.stock = next;
    operations("Correction", item.title + " · " + data.reason.trim(), delta);
    admin.feedback = "Quantité corrigée et motif ajouté au journal.";
  } else if (kind === "reconcile") {
    const item = itemById(data.id);
    const issue = state.issues.find(row => row.id === form.dataset.id);
    if (issue && item.stock >= issue.quantity) {
      item.stock -= issue.quantity;
      state.issues = state.issues.filter(row => row.id !== issue.id);
      if (lastSale?.issues.includes(issue.id)) lastSale.lines.push({ id: item.id, deducted: issue.quantity });
      operations("Rapprochement", item.title, -issue.quantity);
      admin.feedback = "Écart rapproché. Le stock est mis à jour.";
    }
  }
  announcement.textContent = current === "tri" ? tri.note || "" : "";
  render();
});

window.addEventListener("hashchange", () => render({ focus: true }));
render();
