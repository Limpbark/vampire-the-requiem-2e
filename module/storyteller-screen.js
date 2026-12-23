/* =====================================================================
   STORYTELLER SCREEN — the window
   Boards (curated, glanceable) · Search (everything, ranked) ·
   Tray (what is in use right now: one preview + any number of pins) ·
   Dice (quick pools, rolled into the chat with the system's own dice).

   What the screen shows comes from storyteller-screen-sources.js (the
   Storyteller's private rule text file and the system's Items) and
   storyteller-screen-coterie.js (the Actors on the Coterie board).
   ===================================================================== */

import { DiceRollerDialogue } from "./dialogue-diceRoller.js";
import { SYSTEM_ID, KINDS, Registry, loadRuleFile, loadItemEntries, FALLBACK_BOARDS } from "./storyteller-screen-sources.js";
import { buildCoterie } from "./storyteller-screen-coterie.js";

const CARD_MIN = 300;           // narrowest a board card may get
const GAP = 12;
const TILE_MAX = 12;            // bigger catalogues get a full-width panel instead of a tile
const ROWS_BESIDE = 10;         // a longer index keeps its own full-width panel
const HEAD_ROOM = 56;           // where a group lands under the sticky bar after a jump
const NARROW = 1180;            // below this width the rail shrinks to its shortcut keys
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "="];
const WORLD_ITEM_TYPES = ["condition", "tilt"];

/* ------------------------------------------------------------------
   Data shared by every opening of the screen in this session
   ------------------------------------------------------------------ */
const DATA = { rules: null, rulesPath: null, items: null, loading: null };

function setting(key) {
  try { return game.settings.get(SYSTEM_ID, key); } catch (err) { return undefined; }
}

function coterieActors() {
  if (!game.user.isGM) return [];
  const ids = setting("storytellerScreenCoterie");
  return (Array.isArray(ids) ? ids : []).map(id => game.actors.get(id)).filter(Boolean);
}

async function loadData({ rules = false, items = false } = {}) {
  const path = String(setting("storytellerScreenRules") ?? "").trim();
  const jobs = [];
  if (rules || DATA.rules === null || DATA.rulesPath !== path) {
    DATA.rulesPath = path;
    jobs.push(loadRuleFile(path).then(r => { if (DATA.rulesPath === path) DATA.rules = r; }));
  }
  if (items || DATA.items === null) jobs.push(loadItemEntries().then(list => { DATA.items = list; }));
  if (!jobs.length) return;
  DATA.loading = Promise.all(jobs).catch(err => console.error("Storyteller Screen: could not load its content.", err));
  await DATA.loading;
  DATA.loading = null;
}

/* every entry the screen can show right now, and its boards */
function assemble() {
  const reg = new Registry();
  const rules = DATA.rules?.ok ? DATA.rules : null;
  reg.pageOffset = rules?.pageOffset ?? 0;
  if (rules) reg.add(rules.entries.map(e => ({ ...e })));
  for (const item of DATA.items ?? []) {
    const known = reg.byId[item.id];
    if (known) known.uuid = item.uuid;        // the rule text's wording, with the system's Item behind it
    else reg.add([{ ...item }]);
  }
  const boards = (rules?.boards?.length ? rules.boards : FALLBACK_BOARDS).map(b => ({ ...b }));
  if (game.user.isGM) boards.unshift(buildCoterie(reg, coterieActors()));
  boards.forEach((b, i) => { b.key = KEYS[i] || ""; });
  reg.boards = boards;
  return reg;
}

/* ------------------------------------------------------------------
   The window
   ------------------------------------------------------------------ */
export class StorytellerScreen extends foundry.applications.api.ApplicationV2 {

  static DEFAULT_OPTIONS = {
    id: "vtr-storyteller-screen",
    classes: ["vtr-screen-app"],
    window: { title: "Storyteller Screen", icon: "fa-solid fa-book-open", resizable: true },
    position: { width: 1280, height: 820 }
  };

  static _instance = null;

  /** May this user open the screen? The Storyteller always; players if the world setting allows. */
  static canOpen() {
    return game.user.isGM || setting("storytellerScreenAccess") !== "gm";
  }

  static open() {
    if (!StorytellerScreen.canOpen()) {
      ui.notifications?.warn("Only the Storyteller can open the Storyteller Screen in this world.");
      return null;
    }
    if (!StorytellerScreen._instance) {
      /* as large as fits beside the sidebar, so the chat stays in view */
      const room = window.innerWidth - 340;
      const width = Math.max(900, Math.min(1280, room - 80));
      const height = Math.max(520, Math.min(860, window.innerHeight - 100));
      StorytellerScreen._instance = new StorytellerScreen({
        position: {
          width, height,
          left: Math.max(10, Math.round((room - width) / 2)),
          top: Math.max(10, Math.round((window.innerHeight - height) / 2))
        }
      });
    }
    const app = StorytellerScreen._instance;
    /* opened to be used: the keyboard goes straight to the screen */
    app._vsOpening = app.render({ force: true }).then(() => {
      app.bringToFront?.();
      if (!app._vsRoot?.contains(document.activeElement)) app._vsRoot?.focus({ preventScroll: true });
    });
    return app;
  }

  /** Open the screen with one entry in its tray: what a card shown in the chat does when it is clicked. */
  static async show(id) {
    const app = StorytellerScreen.open();
    if (!app) return;
    await app._vsOpening;
    await app._vsReady;
    const view = app._vsView;
    if (!view) return;
    if (view.has(id)) view.open(id);
    else ui.notifications?.warn("That card is not on your Storyteller Screen.");
  }

  /** Something the screen shows has changed: read it again and redraw. */
  static async reload(what = {}) {
    if (DATA.rules === null && DATA.items === null && !StorytellerScreen._instance?._vsView) return;
    await loadData(what);
    StorytellerScreen._instance?._vsView?.refresh();
  }

  async _renderHTML(context, options) {
    if (!this._vsRoot) {
      this._vsRoot = document.createElement("div");
      this._vsRoot.className = "vtr-screen";
      this._vsRoot.tabIndex = -1;
      this._vsView = mountScreen(this._vsRoot);
      this._vsListen();
      this._vsReady = loadData().then(() => this._vsView?.refresh());
    }
    return this._vsRoot;
  }

  _replaceHTML(result, content, options) {
    if (result.parentElement !== content) content.replaceChildren(result);
  }

  /* keep the screen current while it is open */
  _vsListen() {
    const redraw = foundry.utils.debounce(() => this._vsView?.refresh(), 150);
    const reloadItems = foundry.utils.debounce(() => StorytellerScreen.reload({ items: true }), 300);
    const onBoard = (actor) => !!actor && game.user.isGM && (setting("storytellerScreenCoterie") ?? []).includes(actor.id);
    const itemChanged = (item) => {
      if (item.parent) { if (onBoard(item.parent)) redraw(); }
      else if (WORLD_ITEM_TYPES.includes(item.type)) reloadItems();
    };
    this._vsHooks = [
      ["updateActor", (actor) => { if (onBoard(actor)) redraw(); }],
      ["deleteActor", (actor) => { if (onBoard(actor)) redraw(); }],
      ["createActor", () => { if (game.user.isGM) redraw(); }],
      ["createItem", itemChanged],
      ["updateItem", itemChanged],
      ["deleteItem", itemChanged]
    ].map(([name, fn]) => [name, Hooks.on(name, fn)]);
  }

  _onClose(options) {
    super._onClose?.(options);
    (this._vsHooks ?? []).forEach(([name, id]) => Hooks.off(name, id));
    this._vsHooks = [];
    this._vsView?.destroy();
    this._vsView = null;
    this._vsRoot = null;
  }
}

/* ------------------------------------------------------------------
   The screen itself, living inside `root`
   ------------------------------------------------------------------ */
function mountScreen(root) {
  const isGM = game.user.isGM;
  let reg = assemble();

  root.innerHTML =
    '<header class="vs-topbar">' +
      '<div class="vs-brand">' +
        '<svg class="vs-brand-mark" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2c3.2 4.6 6.5 8.2 6.5 12.3A6.6 6.6 0 0 1 12 21a6.6 6.6 0 0 1-6.5-6.7C5.5 10.2 8.8 6.6 12 2z"/></svg>' +
        '<div class="vs-brand-name">Storyteller<small>Requiem 2E screen</small></div>' +
      '</div>' +
      '<label class="vs-search">' +
        '<svg class="vs-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>' +
        '<input class="vs-q" type="search" placeholder="Search rules, weapons, Conditions, Disciplines…  or type a number to roll" autocomplete="off" spellcheck="false" aria-label="Search the screen">' +
        '<span class="vs-search-hint"></span>' +
      '</label>' +
      '<div class="vs-top-actions"><button type="button" class="vs-tbtn" data-theme-toggle title="Switch between night and parchment themes"></button></div>' +
    '</header>' +
    '<div class="vs-shell">' +
      '<nav class="vs-rail" aria-label="Boards"></nav>' +
      '<main class="vs-board" tabindex="-1"></main>' +
      '<aside class="vs-tray" aria-label="In focus">' +
        '<div class="vs-tray-scroll"></div>' +
        '<section class="vs-dice" aria-label="Dice roller"></section>' +
      '</aside>' +
    '</div>';

  const $ = (sel, from) => (from || root).querySelector(sel);
  const $$ = (sel, from) => Array.from((from || root).querySelectorAll(sel));
  const boardEl = $(".vs-board"), railEl = $(".vs-rail"), trayEl = $(".vs-tray-scroll"), diceEl = $(".vs-dice");
  const qEl = $(".vs-q"), hintEl = $(".vs-search-hint"), themeBtn = $("[data-theme-toggle]");

  const ICON = {
    pin: '<svg class="vs-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3.5h6l-.8 6.3 3.3 3.2v1.5H6.5V13l3.3-3.2L9 3.5z"/><path d="M12 14.5V21"/></svg>',
    close: '<svg class="vs-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    fold: '<svg class="vs-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    book: '<svg class="vs-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z"/><path d="M5 17a3 3 0 0 1 3-3h11"/></svg>',
    d10: '<svg class="vs-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 3.5 9.5 6.5 20h11l3-10.5L12 2.5z"/><path d="M3.5 9.5h17M12 2.5 9 9.5 12 20l3-10.5-3-7"/></svg>',
    moon: '<svg class="vs-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.500 10.500z"/></svg>',
    sun: '<svg class="vs-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7"/></svg>',
    chat: '<svg class="vs-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11h-9l-5 4v-4H4V5z"/></svg>',
    open: '<svg class="vs-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>',
    people: '<svg class="vs-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.200-5.500 6.500-5.500s5.900 1.900 6.500 5.500"/><path d="M16 4.800a3.500 3.500 0 0 1 0 6.400M18.500 14.900c1.700.8 2.700 2.500 3 5.100"/></svg>'
  };

  const FAMILY_LABEL = {
    coterie: "Coterie", rule: "Rules", knowledge: "Knowledge", gear: "Equipment", condition: "Conditions", tilt: "Tilts",
    discipline: "Disciplines", merit: "Merits", kindred: "Kindred"
  };

  /* Redrawing a part of the screen throws away whatever was clicked in
     it. The keyboard must stay with the screen when that happens (else
     the next key would go to Foundry's own shortcuts), so focus is handed
     back: to the same box if there is one, otherwise to the screen. */
  function fill(el, html) {
    const was = document.activeElement;
    const had = !!was && was !== qEl && el.contains(was);
    const inPicker = had && was.matches("[data-picker-q]");
    el.innerHTML = html;
    if (!had) return;
    const again = inPicker ? $("[data-picker-q]", el) : null;
    if (again) {
      again.focus({ preventScroll: true });
      again.setSelectionRange(again.value.length, again.value.length);
    } else {
      root.focus({ preventScroll: true });
    }
  }

  /* ------------------------------------------------------------------
     State (what this user had open is remembered on this computer)
     ------------------------------------------------------------------ */
  let saved = setting("storytellerScreenState");
  if (!saved || typeof saved !== "object") saved = {};

  const state = {
    board: saved.board || reg.boards[0].id,
    theme: saved.theme === "light" ? "light" : "dark",
    pins: Array.isArray(saved.pins) ? saved.pins.filter(p => p && typeof p.id === "string") : [],
    recent: Array.isArray(saved.recent) ? saved.recent.filter(id => typeof id === "string") : [],
    folds: saved.folds && typeof saved.folds === "object" ? { ...saved.folds } : {},   // id -> true (out) / false (in)
    preview: null,
    previewFromSearch: false,
    query: "",
    family: null,
    results: [],
    rollCmd: null,
    active: 0,
    dice: { again: 10, rote: false, open: true },
    rolls: [],
    rolling: false,
    picker: false,
    pickerQuery: "",
    giveTo: ""
  };
  if (saved.dice && typeof saved.dice === "object") {
    if ([10, 9, 8, 0].includes(saved.dice.again)) state.dice.again = saved.dice.again;
    state.dice.rote = !!saved.dice.rote;
    state.dice.open = saved.dice.open !== false;
  }
  if (!boardById(state.board)) state.board = reg.boards[0].id;

  let saveTimer = 0;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        game.settings.set(SYSTEM_ID, "storytellerScreenState", {
          board: state.board, theme: state.theme, pins: state.pins,
          recent: state.recent, dice: state.dice, folds: state.folds
        });
      } catch (err) { /* the screen still works, it just forgets */ }
    }, 400);
  }

  function boardById(id) { return reg.boards.find(b => b.id === id) || null; }
  function familyOf(e) { return KINDS[e.kind] ? KINDS[e.kind].family : "rule"; }
  function kindLabel(e) { return KINDS[e.kind] ? KINDS[e.kind].label : e.kind; }
  function isPinned(id) { return state.pins.some(p => p.id === id); }

  /* ------------------------------------------------------------------
     Text rendering
     ------------------------------------------------------------------ */
  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, c => ESC[c]); }

  /* inline markup: [[id|label]] links, `literal`, **bold**, *italic* */
  function inline(s, noLinks) {
    let h = esc(s);
    h = h.replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (m, id, label) => {
      const e = reg.byId[id.trim()];
      const text = label != null ? label : (e ? esc(e.title) : id);
      return e && !noLinks ? '<a class="vs-xref" data-open="' + e.id + '">' + text + "</a>" : text;
    });
    h = h.replace(/`([^`]+)`/g, '<code class="vs-lit">$1</code>');
    h = h.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    h = h.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, "$1<em>$2</em>");
    h = h.replace(/•+/g, '<span class="vs-dots">$&</span>');   // dot ratings read as dots anywhere
    return h;
  }

  function signClass(v) {
    if (/^\s*[−–-]\s*\d/.test(v)) return " is-minus";
    if (/^\s*\+\s*\d/.test(v)) return " is-plus";
    return "";
  }
  const NUMERIC = /^[\s+−–—\-\d\/.,x×%•]+$/;

  function blocks(list) {
    if (!Array.isArray(list)) return "";
    return list.map(b => {
      if (typeof b === "string") return "<p>" + inline(b) + "</p>";
      if (!b || typeof b !== "object") return "";
      if (b.h) return '<div class="vs-bh">' + inline(b.h) + "</div>";
      if (b.list) return '<ul class="vs-blist">' + b.list.map(x => "<li>" + inline(x) + "</li>").join("") + "</ul>";
      if (b.steps) return '<ol class="vs-bsteps">' + b.steps.map(x => "<li>" + inline(x) + "</li>").join("") + "</ol>";
      if (b.mods) {
        return '<div class="vs-bmods">' + b.mods.map(r =>
          '<div><span class="vs-ml">' + inline(r[0]) + (r[2] ? "<small>" + inline(r[2]) + "</small>" : "") +
          '</span><span class="vs-mv' + signClass(String(r[1])) + '">' + inline(r[1]) + "</span></div>").join("") + "</div>";
      }
      if (b.kv) {
        return '<dl class="vs-bkv">' + b.kv.map(r =>
          "<div><dt" + (/^[•\s–\-to]+$/.test(r[0]) ? ' class="is-dots"' : "") + ">" + inline(r[0]) + "</dt><dd>" + inline(r[1]) + "</dd></div>").join("") + "</dl>";
      }
      if (b.table) {
        return '<div class="vs-btable-wrap"><table class="vs-btable"><thead><tr>' +
          b.table.cols.map(c => "<th>" + inline(c) + "</th>").join("") + "</tr></thead><tbody>" +
          b.table.rows.map(row =>
            "<tr>" + row.map(c => "<td" + (NUMERIC.test(c) ? ' class="vs-num"' : "") + ">" + inline(c) + "</td>").join("") + "</tr>").join("") +
          "</tbody></table></div>";
      }
      if (b.results) {
        const names = { dramatic: "Dramatic", failure: "Failure", success: "Success", exceptional: "Exceptional" };
        return '<dl class="vs-bresults">' + Object.keys(names).filter(key => b.results[key]).map(key =>
          '<div class="r-' + key + '"><dt>' + names[key] + "</dt><dd>" + inline(b.results[key]) + "</dd></div>").join("") + "</dl>";
      }
      if (b.note) return '<p class="vs-bnote">' + inline(b.note) + "</p>";
      return "";
    }).join("");
  }

  function poolHtml(p) {
    if (!p) return "";
    const h = esc(p)
      .replace(/\s+(?:vs\.?|versus)\s+/gi, ' <span class="vs-versus">vs</span> ')
      .replace(/ ([+−]) /g, " <i>$1</i> ");
    return '<div class="vs-pool">' + h + "</div>";
  }

  function statsHtml(e) {
    const stats = (e.stats || []).filter(r => r[1] !== "");   // a blank stays a blank cell in sheets, but makes no chip
    if (!stats.length) return "";
    return '<div class="vs-stats">' + stats.map(r => {
      const shown = String(r[1]).replace(/\[\[[^\]|]+\|([^\]]*)\]\]/g, "$1");      // a link counts by its label, not its markup
      return '<span class="vs-stat' + (shown.length > 24 ? " is-long" : "") + '"><i>' + esc(r[0]) + "</i><b>" + inline(r[1]) + "</b></span>";
    }).join("") + "</div>";
  }

  function dotsHtml(e) { return e.dots ? ' <span class="vs-dots">' + esc(e.dots) + "</span>" : ""; }
  function printedPage(e) { return e.page - reg.pageOffset; }

  /* ------------------------------------------------------------------
     The four parts: card, row, sheet, tray card
     ------------------------------------------------------------------ */
  function pinButton(id) {
    const on = isPinned(id);
    return '<button type="button" class="vs-iconbtn' + (on ? " is-on" : "") + '" data-pin="' + id + '" title="' + (on ? "Unpin" : "Pin to the tray") + '" aria-label="' + (on ? "Unpin" : "Pin") + '">' + ICON.pin + "</button>";
  }

  /* an entry with one of the system's Items behind it can be dragged onto a sheet */
  function dragAttrs(e) {
    return e.uuid ? ' draggable="true" data-drag="' + e.id + '" title="Drag onto a character sheet to give it"' : "";
  }

  /* Folding. A card on a board is folded in (title, dice pool, one-line
     gist) or folded out (the glance layer). The board layout sets which
     start out; whatever the Storyteller folds by hand is remembered. */
  let defaultOut = Object.create(null);
  function isOut(id) { return id in state.folds ? !!state.folds[id] : !!defaultOut[id]; }

  /* the summary without a leading copy of the dice pool, which the folded
     card already shows on its own line */
  function gist(e) {
    let s = e.summary;
    if (e.pool && s.indexOf(e.pool) === 0) {
      s = s.slice(e.pool.length).replace(/^[\s:;,.–—-]+/, "");
      s = s.charAt(0).toUpperCase() + s.slice(1);
    }
    return s || e.summary;
  }

  function sourceTag(e) {
    if (e.page) return "p." + printedPage(e);
    if (e.ref && e.ref.short) return e.ref.short;
    return e.uuid ? "item" : "screen";
  }

  /* glance layer: always rendered folded in; applyFolds opens the rest */
  function cardHtml(e) {
    const hasBody = e.body && e.body.length;
    return '<article class="vs-card is-folded fam-' + familyOf(e) + (hasBody ? " has-body" : "") + (state.preview === e.id ? " is-open" : "") +
      '" data-card="' + e.id + '" tabindex="0" aria-expanded="false">' +
      '<div class="vs-card-top"><h3 class="vs-card-title">' + esc(e.title) + dotsHtml(e) + "</h3>" + pinButton(e.id) +
      '<span class="vs-chev" aria-hidden="true">' + ICON.fold + "</span></div>" +
      poolHtml(e.pool) +
      '<p class="vs-card-sum">' + inline(gist(e), true) + "</p>" +
      '<div class="vs-card-body">' + statsHtml(e) +
      (hasBody ? '<div class="vs-blocks">' + blocks(e.body) + "</div>" : "") +
      '<div class="vs-card-foot"><button type="button" class="vs-more-flag" data-open="' + e.id + '" title="Read the full entry in the tray">' +
      (e.more ? "More inside ›" : "Open ›") + "</button>" +
      (canShow(e) ? '<button type="button" class="vs-more-flag vs-show-flag" data-show="' + e.id + '" title="' + SHOW_TIP + '">Show in chat</button>' : "") +
      '<span class="vs-pg">' + esc(sourceTag(e)) + "</span></div></div>" +
      "</article>";
  }

  /* density guard: a folded-out card that outgrows the glance budget is
     faded off and flagged, so no single rule can swamp a board */
  function checkClip(card) {
    const body = $(".vs-blocks", card);
    const clipped = !!body && body.scrollHeight > body.clientHeight + 4;
    card.classList.toggle("is-clipped", clipped);
    if (clipped) $(".vs-more-flag", card).textContent = "More inside ›";
  }

  function showFold(card, out) {
    card.classList.toggle("is-folded", !out);
    card.setAttribute("aria-expanded", out ? "true" : "false");
    if (out) checkClip(card);
  }

  function boardCards() { return $$(".vs-card[data-card]", boardEl); }

  function applyFolds() {
    boardCards().forEach(card => showFold(card, isOut(card.dataset.card)));
    syncFoldAll();
  }

  function remember(id, out) {
    if (out === !!defaultOut[id]) delete state.folds[id]; else state.folds[id] = out;
  }

  function setFold(id, out) {
    remember(id, out);
    boardCards().forEach(card => { if (card.dataset.card === id) showFold(card, out); });
    syncFoldAll(); fitTail(); save();
  }

  function foldAll() {
    const cards = boardCards();
    const out = !cards.some(card => !card.classList.contains("is-folded"));
    cards.forEach(card => { remember(card.dataset.card, out); showFold(card, out); });
    syncFoldAll(); fitTail(); updateCrumb(); save();
  }

  function syncFoldAll() {
    const btn = $("[data-foldall]", boardEl);
    if (!btn) return;
    const cards = boardCards();
    btn.hidden = !cards.length;
    btn.textContent = cards.some(card => !card.classList.contains("is-folded")) ? "Fold all in" : "Fold all out";
  }

  function rowHtml(e, opts) {
    opts = opts || {};
    const title = opts.mark ? opts.mark(e.title) : esc(e.title);
    /* not a <button>: some browsers will not let one be dragged */
    return '<div role="button" tabindex="0" class="vs-row fam-' + familyOf(e) + (state.preview === e.id ? " is-open" : "") + (opts.active ? " is-active" : "") + '" data-open="' + e.id + '"' +
      (opts.index != null ? ' data-index="' + opts.index + '"' : "") + dragAttrs(e) + ">" +
      (opts.kind ? '<span class="vs-kindtag">' + esc(kindLabel(e)) + "</span>" : "") +
      '<span class="vs-row-title">' + title + dotsHtml(e) + "</span>" +
      '<span class="vs-row-sum">' + inline(e.summary, true) + "</span></div>";
  }

  const ABBR = { Damage: "Dmg", Initiative: "Init", Strength: "Str", Availability: "Avail", Durability: "Dur", Structure: "Struct", "Die Bonus": "Bonus", "Blood Potency": "Potency" };
  const TEXT_COLS = { Special: 1, Example: 1, Coverage: 1, Skill: 1, Player: 1, Clan: 1, Covenant: 1, Conditions: 1 };

  function sheetHtml(group) {
    let cols = group.cols;
    if (!cols) {
      cols = [];
      group.entries.forEach(e => (e.stats || []).forEach(r => { if (cols.indexOf(r[0]) < 0) cols.push(r[0]); }));
    }
    return '<div class="vs-sheet"><table' + (group.even ? ' class="is-even"' : "") + "><thead><tr><th>" + esc(group.sheetLabel || "Type") + "</th>" +
      cols.map(c => c === "@summary" ? "<th>" + esc(group.summaryLabel || "Effect") + "</th>" : '<th title="' + esc(c) + '">' + esc(ABBR[c] || c) + "</th>").join("") +
      "</tr></thead><tbody>" +
      group.entries.map(e => {
        const m = {};
        (e.stats || []).forEach(r => { m[r[0]] = r[1]; });
        return '<tr data-open="' + e.id + '" class="' + (state.preview === e.id ? "is-open" : "") + '"' + dragAttrs(e) + '><td class="vs-name">' + esc(e.title) + "</td>" +
          cols.map(c => {
            if (c === "@summary") return '<td class="vs-txt">' + inline(e.summary, true) + "</td>";
            const v = m[c] == null ? "" : String(m[c]);
            const cls = TEXT_COLS[c] || v.length > 14 ? "vs-txt" : (/^\s*[−–-]\s*\d/.test(v) ? "vs-neg" : "");
            return '<td class="' + cls + '">' + (v ? inline(v, true) : '<span class="vs-blank">–</span>') + "</td>";
          }).join("") + "</tr>";
      }).join("") + "</tbody></table></div>";
  }

  /* where an entry comes from: a page of the Storyteller's own rulebook
     (opened there, if they have linked one), or another named source */
  function sourceHtml(e) {
    if (e.actor) return "";
    const page = e.page || (e.ref && e.ref.page) || 0;
    const label = e.page ? "Rulebook p. " + printedPage(e) : (e.ref ? e.ref.label : "");
    if (!label) return "";
    const pdf = page ? String(setting("storytellerScreenPdf") ?? "").trim() : "";
    if (!pdf) return '<span class="vs-booklink is-plain">' + ICON.book + esc(label) + "</span>";
    const href = (/^(https?:)?\/\//i.test(pdf) ? pdf : foundry.utils.getRoute(pdf)) + "#page=" + page;
    return '<a class="vs-booklink" href="' + esc(href) + '" target="_blank" rel="noopener" title="Open your rulebook at this page">' + ICON.book + esc(label) + "</a>";
  }

  /* A card can be shown to the table in the chat, except the Coterie's:
     what is on a character's sheet stays with the Storyteller. */
  const SHOW_TIP = "Post this card in the chat, for everyone at the table";
  function canShow(e) { return !!e && !e.actor && e.board !== "coterie"; }

  /* what can be done with an entry, and with the Item or Actor behind it */
  function actionsHtml(e) {
    if (e.actor) {
      return '<div class="vs-itembar"><button type="button" class="vs-btn" data-actor-open="' + e.id + '">' + ICON.open + "Open the character sheet</button></div>";
    }
    let h = "";
    if (e.uuid) h += '<button type="button" class="vs-btn" data-item-open="' + e.id + '" title="Open this ' + esc(kindLabel(e)) + ' as an Item">' + ICON.open + "Open item</button>";
    const pcs = e.uuid ? coterieActors() : [];
    if (isGM && pcs.length) {
      h += '<span class="vs-give"><label>Give to <select data-give-to>' +
        pcs.map(a => '<option value="' + esc(a.id) + '"' + (a.id === state.giveTo ? " selected" : "") + ">" + esc(a.name) + "</option>").join("") +
        '</select></label><button type="button" class="vs-btn is-strong" data-give="' + e.id + '">Give</button></span>';
    }
    return h ? '<div class="vs-itembar">' + h + "</div>" : "";
  }

  /* full layer: everything about one entry, shown in the tray */
  function trayCardHtml(e, o) {
    const b = boardById(e.board);
    const pinned = isPinned(e.id);
    return '<article class="vs-tcard fam-' + familyOf(e) + (o.preview ? " is-preview" : "") + (o.collapsed ? " is-collapsed" : "") + '" data-id="' + e.id + '">' +
      '<div class="vs-tcard-meta"><span class="vs-kindtag">' + esc(kindLabel(e)) + "</span>" +
      (b ? '<a class="vs-where" data-goto="' + esc(e.board + "::" + e.group) + '" title="Show on its board">' + esc(b.nav + " › " + e.group) + "</a>" : '<span class="vs-where is-plain">' + esc(e.group) + "</span>") +
      '<span class="vs-acts">' +
      /* in the card's top line, so it is in view however long the card is */
      (canShow(e) ? '<button type="button" class="vs-showbtn" data-show="' + e.id + '" title="' + SHOW_TIP + '">' + ICON.chat + "Show in chat</button>" : "") +
      (o.preview ? "" : '<button type="button" class="vs-iconbtn" data-fold="' + e.id + '" title="Collapse / expand" aria-label="Collapse or expand">' + ICON.fold + "</button>") +
      pinButton(e.id) +
      (o.preview ? '<button type="button" class="vs-iconbtn" data-close title="Close (Esc)" aria-label="Close">' + ICON.close + "</button>" : "") +
      "</span></div>" +
      "<h3" + (pinned ? ' data-fold="' + e.id + '"' : "") + ">" + esc(e.title) + dotsHtml(e) + "</h3>" +
      '<p class="vs-lead">' + inline(e.summary) + "</p>" +
      poolHtml(e.pool) + statsHtml(e) +
      (e.body && e.body.length ? '<div class="vs-blocks">' + blocks(e.body) + "</div>" : "") +
      (e.more && e.more.length ? '<div class="vs-blocks vs-more">' + blocks(e.more) + "</div>" : "") +
      actionsHtml(e) + sourceHtml(e) +
      "</article>";
  }

  /* ------------------------------------------------------------------
     Boards
     ------------------------------------------------------------------ */
  function sortKey(e) { return e.order != null ? e.order : 1000 + e._seq; }

  /* config groups first, then anything the data adds that config forgot */
  function groupsFor(board) {
    const byName = {}, order = [];
    const virtual = (board.groups || []).filter(cfg => cfg.match);
    reg.entries.forEach(e => {
      if (e.board !== board.id) return;
      let name = e.group;
      for (let i = 0; i < virtual.length; i++) if (e.id.indexOf(virtual[i].match) === 0) { name = virtual[i].name; break; }
      if (!byName[name]) { byName[name] = []; order.push(name); }
      byName[name].push(e);
    });
    const out = [];
    (board.groups || []).forEach(cfg => {
      let own = byName[cfg.name] || [];
      delete byName[cfg.name];
      if (cfg.ids) {
        /* borrowed entries: listed here as well as on their home board */
        const picked = cfg.ids.map(id => reg.byId[id]).filter(Boolean);
        own = own.filter(e => picked.indexOf(e) < 0).sort((a, b) => sortKey(a) - sortKey(b)).concat(picked);
      }
      if (own.length) out.push(makeGroup(cfg, own, board));
    });
    order.forEach(name => { if (byName[name]) out.push(makeGroup({ name }, byName[name], board)); });
    return out;
  }

  function makeGroup(cfg, entries, board) {
    entries = entries.slice();
    if (cfg.sort === "title") entries.sort((a, b) => a.title.localeCompare(b.title));
    else if (!cfg.ids) entries.sort((a, b) => sortKey(a) - sortKey(b));
    let mode = cfg.mode || (board && board.mode);
    if (!mode) {
      const allStat = entries.every(e => e.kind === "weapon" || e.kind === "armor");
      mode = allStat ? "sheet" : (entries.length > 9 ? "index" : "cards");
    }
    let lead = [];
    if (mode !== "cards") {
      const want = cfg.cards || [];
      lead = entries.filter(e => want.indexOf(e.id) >= 0 || (mode === "sheet" && e.kind === "rule"));
      entries = entries.filter(e => lead.indexOf(e) < 0);
      /* promoted cards appear in the order the config names them */
      lead.sort((a, b) => {
        const ia = want.indexOf(a.id), ib = want.indexOf(b.id);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      });
    }
    return { name: cfg.name, mode, cols: cfg.cols, even: cfg.even, sheetLabel: cfg.sheetLabel, summaryLabel: cfg.summaryLabel, entries, lead, open: cfg.open };
  }

  function colCount() {
    const w = boardEl.clientWidth - 40;
    return Math.max(1, Math.floor((w + GAP) / (CARD_MIN + GAP)));
  }
  let lastCols = 0;

  /* A masonry holds pre-rendered items (cards or tiles). The HTML waits in
     this store until layoutMasonry deals it into columns. */
  let masonryStore = [];
  function masonryHtml(items) {
    masonryStore.push(items);
    return '<div class="vs-masonry" data-m="' + (masonryStore.length - 1) + '"></div>';
  }
  function cardsMasonry(entries) { return masonryHtml(entries.map(cardHtml)); }

  /* deal each card into the currently shortest column */
  function layoutMasonry() {
    const n = colCount();
    lastCols = n;
    $$(".vs-masonry", boardEl).forEach(m => {
      const items = masonryStore[m.dataset.m] || [];
      m.innerHTML = "";
      const cols = [];
      for (let i = 0; i < n; i++) {
        const c = document.createElement("div");
        c.className = "vs-mcol";
        m.appendChild(c);
        cols.push(c);
      }
      items.forEach(itemHtml => {
        const t = document.createElement("template");
        t.innerHTML = itemHtml;
        let best = cols[0];
        for (let j = 1; j < cols.length; j++) if (cols[j].offsetHeight < best.offsetHeight) best = cols[j];
        best.appendChild(t.content.firstElementChild);
      });
    });
    /* cards were dealt folded in, so a card's place never depends on
       which cards happen to be out */
    applyFolds();
    fitTail();
  }

  function groupEl(i) { return $('[data-grp="' + i + '"]', boardEl); }

  /* where an element sits in the board's own scroll, whatever is around the window */
  function offsetInBoard(el) {
    return el.getBoundingClientRect().top - boardEl.getBoundingClientRect().top + boardEl.scrollTop;
  }
  function jumpTo(el) {
    boardEl.scrollTo({ top: Math.max(0, offsetInBoard(el) - HEAD_ROOM), behavior: "instant" });
  }
  /* bring `el` into view inside `box`, moving as little as possible */
  function reveal(box, el) {
    const b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
    if (r.top < b.top) box.scrollTop -= b.top - r.top + 8;
    else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom + 8;
  }

  /* Leave just enough room under the last group for it to scroll up to
     the sticky bar, so a jump always lands its target in the same place. */
  function fitTail() {
    boardEl.style.paddingBottom = "";
    if (state.query.trim()) return;
    if (!$(".vs-board-head", boardEl) || !groupNames.length) return;
    const base = parseFloat(getComputedStyle(boardEl).paddingBottom) || 0;
    let lowest = 0;
    for (let i = 0; i < groupNames.length; i++) {
      const el = groupEl(i);
      if (el) lowest = Math.max(lowest, offsetInBoard(el));
    }
    const need = (lowest - HEAD_ROOM) + boardEl.clientHeight - (boardEl.scrollHeight - base);
    if (need > base) boardEl.style.paddingBottom = Math.ceil(need) + "px";
  }

  /* Scrollspy: once the board is scrolled, the sticky bar names the group
     under it, so the Storyteller always knows where they are. */
  let groupNames = [];
  let lastJump = -1;            // tiles sit side by side: a jump names the one asked for
  function updateCrumb() {
    const head = $(".vs-board-head", boardEl);
    const crumb = $("[data-crumb]", boardEl);
    if (!head || !crumb) return;
    let name = "";
    if (boardEl.scrollTop > 30) {
      const line = head.getBoundingClientRect().bottom + 28;
      /* a group the Storyteller just jumped to wins while it still sits
         under the bar (tiles in other columns start at similar heights) */
      const jumped = lastJump >= 0 && groupEl(lastJump);
      const jt = jumped ? jumped.getBoundingClientRect().top : NaN;
      const held = jt <= line && jt >= line - 60;
      let at = held ? lastJump : -1;
      for (let i = 0, best = -Infinity; !held && i < groupNames.length; i++) {
        const el = groupEl(i);
        const top = el ? el.getBoundingClientRect().top : Infinity;
        if (top <= line && top > best) { best = top; at = i; }
      }
      if (at >= 0) name = groupNames[at];
    }
    crumb.textContent = name;
    head.classList.toggle("is-scrolled", !!name);
  }
  boardEl.addEventListener("scroll", updateCrumb, { passive: true });

  /* why a board may be shorter than expected: the rule text is the Storyteller's own file */
  function noticeHtml() {
    if (DATA.loading && DATA.rules === null) return '<div class="vs-notice">Reading the rule text…</div>';
    const rules = DATA.rules;
    if (!rules || rules.ok) return "";
    if (rules.missing) {
      return isGM
        ? '<div class="vs-notice"><b>No rule text is linked yet.</b> The screen shows the system’s own Conditions, weapons and armor' +
          ", and the characters you add to the Coterie board. To add your rules: export them from the Storyteller Screen app " +
          "(“Export rule text for Foundry”), upload the file it writes, then pick that file under " +
          "<i>Configure Settings › System › Storyteller Screen: rule text file</i>.</div>"
        : '<div class="vs-notice">The Storyteller has not linked any rule text yet, so only Conditions, weapons and armor are listed.</div>';
    }
    return isGM
      ? '<div class="vs-notice is-warning"><b>The rule text file could not be used.</b> ' + esc(rules.error || "") +
        " The screen shows the system’s own Conditions, weapons and armor meanwhile.</div>"
      : '<div class="vs-notice">The rule text could not be read just now, so only Conditions, weapons and armor are listed.</div>';
  }

  /* the Storyteller's choice of who is on the Coterie board */
  function pickerNorm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function pickerListHtml() {
    const on = (setting("storytellerScreenCoterie") ?? []).filter(id => game.actors.get(id));
    const want = pickerNorm(state.pickerQuery.trim());
    const all = game.actors.filter(a => a.type === "character");
    const rank = (a) => on.indexOf(a.id) >= 0 ? on.indexOf(a.id) : (a.hasPlayerOwner ? 1000 : 2000);
    const list = all
      .filter(a => !want || pickerNorm(a.name).indexOf(want) >= 0)
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
    if (!all.length) return '<p class="vs-picker-none">This world has no characters yet. Create one in the Actors tab first.</p>';
    if (!list.length) return '<p class="vs-picker-none">No character is called that.</p>';
    return list.slice(0, 150).map(a => {
      const owners = game.users.filter(u => !u.isGM && a.testUserPermission(u, "OWNER")).map(u => u.name).join(", ");
      const what = [owners ? "played by " + owners : "", a.system?.clan || ""].filter(Boolean).join(" · ");
      return '<label class="vs-pick"><input type="checkbox" data-pick="' + esc(a.id) + '"' + (on.indexOf(a.id) >= 0 ? " checked" : "") + ">" +
        "<span>" + esc(a.name) + "</span>" + (what ? "<small>" + esc(what) + "</small>" : "") + "</label>";
    }).join("") + (list.length > 150 ? '<p class="vs-picker-none">Showing the first 150. Type a name to find the rest.</p>' : "");
  }
  function pickerHtml() {
    return '<div class="vs-picker">' +
      '<div class="vs-picker-head"><b>Who is on this board?</b>' +
      '<input type="search" class="vs-picker-q" data-picker-q placeholder="Find a character…" value="' + esc(state.pickerQuery) + '" autocomplete="off" spellcheck="false" aria-label="Find a character">' +
      '<button type="button" class="vs-btn" data-picker-toggle>Done</button></div>' +
      '<div class="vs-picker-list">' + pickerListHtml() + "</div>" +
      '<p class="vs-picker-foot">Tick a character to add them. You can also drag one here from the Actors tab.</p></div>';
  }

  async function setCoterie(ids) {
    const clean = Array.from(new Set(ids)).filter(id => game.actors.get(id));
    await game.settings.set(SYSTEM_ID, "storytellerScreenCoterie", clean);
    refresh();
  }

  function renderBoard() {
    if (state.query.trim()) { renderResults(); return; }
    const board = boardById(state.board);
    const groups = groupsFor(board);
    const isCoterie = board.id === "coterie";
    masonryStore = [];
    defaultOut = Object.create(null);
    /* slim sticky bar (where am I?) + jump chips that scroll away (where can I go?) */
    groupNames = groups.map(g => g.name);
    lastJump = -1;
    let html = '<div class="vs-board-head"><h1 class="vs-board-title" data-top title="Back to the top of this board">' + esc(board.title) + "</h1>" +
      '<span class="vs-board-hint">' + esc(board.hint || "") + "</span>" +
      '<span class="vs-board-crumb" data-crumb></span>' +
      '<span class="vs-head-acts">' +
      (isCoterie && isGM ? '<button type="button" class="vs-chip is-action' + (state.picker ? " is-on" : "") + '" data-picker-toggle>' + ICON.people + "Choose characters</button>" : "") +
      '<button type="button" class="vs-chip vs-foldall" data-foldall hidden></button></span></div>' +
      noticeHtml() +
      (isCoterie && isGM && state.picker ? pickerHtml() : "") +
      (groups.length > 1 ? '<div class="vs-jump">' + groups.map((g, i) =>
        '<button type="button" class="vs-chip" data-jump="' + i + '">' + esc(g.name) + "</button>").join("") + "</div>" : "");

    if (!groups.length) {
      html += isCoterie
        ? '<div class="vs-empty"><p><b>No characters on this board yet.</b></p><p>Click “Choose characters” above, or drag a character here from the Actors tab.</p></div>'
        : '<div class="vs-empty"><p><b>Nothing on this board yet.</b></p><p>' + esc(board.empty || "Nothing has been written for it.") + "</p></div>";
    }
    /* board.tiles: catalogue groups become tiles dealt into columns, so
       e.g. all ten Disciplines are visible together */
    const cols = colCount();
    let tiles = [];
    const flushTiles = () => {
      if (!tiles.length) return;
      html += '<div class="vs-tiles">' + masonryHtml(tiles) + "</div>";
      tiles = [];
    };
    groups.forEach((g, i) => {
      /* group.open in the board layout: which cards start folded out */
      if (g.open) g.lead.concat(g.entries).forEach(e => {
        if (g.open === true || g.open.indexOf(e.id) >= 0) defaultOut[e.id] = true;
      });
      const count = g.entries.length + g.lead.length;
      const head = '<h2 class="vs-group-head">' + esc(g.name) + "<span>" + count + "</span></h2>";
      if (board.tiles && g.mode === "index" && !g.lead.length && g.entries.length <= TILE_MAX) {
        tiles.push('<section class="vs-tile" data-grp="' + i + '">' + head + '<div class="vs-rows">' +
          g.entries.map(e => rowHtml(e)).join("") + "</div></section>");
        return;
      }
      flushTiles();
      html += '<section class="vs-group" data-grp="' + i + '">' + head;
      const rows = g.mode === "index" && g.entries.length
        ? '<div class="vs-rows">' + g.entries.map(e => rowHtml(e)).join("") + "</div>" : "";
      if (rows && g.lead.length && g.lead.length < cols && g.entries.length <= ROWS_BESIDE) {
        /* the lead cards leave a column free: a short index takes it
           instead of sitting in a full-width panel underneath */
        html += masonryHtml(g.lead.map(cardHtml).concat(rows)) + "</section>";
        return;
      }
      if (g.lead.length) html += cardsMasonry(g.lead) + (g.entries.length ? '<div style="height:' + GAP + 'px"></div>' : "");
      if (g.mode === "cards") html += cardsMasonry(g.entries);
      else if (g.mode === "sheet" && g.entries.length) html += sheetHtml(g);
      else html += rows;
      html += "</section>";
    });
    flushTiles();
    fill(boardEl, html);
    layoutMasonry();
  }

  function renderRail() {
    railEl.className = "vs-rail" + (state.query.trim() ? " is-dimmed" : "");
    fill(railEl, reg.boards.map(b =>
      '<button type="button" class="vs-rail-item' + (b.id === state.board ? " is-active" : "") + '" data-board="' + b.id + '" title="' + esc(b.title) + '">' +
      "<kbd>" + esc(b.key || "·") + "</kbd><span>" + esc(b.nav) + "</span></button>").join("") +
      '<div class="vs-rail-foot">Click in the screen, then type to search.<br>Number keys switch boards.</div>');
  }

  function setBoard(id, groupName) {
    if (!boardById(id)) return;
    state.board = id;
    if (state.query) { state.query = ""; qEl.value = ""; state.family = null; }
    renderRail(); renderBoard(); renderHint();
    boardEl.scrollTo({ top: 0, behavior: "instant" });
    if (groupName) {
      const at = groupNames.indexOf(groupName);
      lastJump = at;
      const target = at < 0 ? null : groupEl(at);
      if (target) jumpTo(target);
    }
    updateCrumb();
    save();
  }

  /* ------------------------------------------------------------------
     Search
     ------------------------------------------------------------------ */
  function norm(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  }

  function flatten(list, out) {
    (Array.isArray(list) ? list : []).forEach(b => {
      if (typeof b === "string") { out.push(b); return; }
      if (!b || typeof b !== "object") return;
      Object.keys(b).forEach(key => {
        const v = b[key];
        if (typeof v === "string") out.push(v);
        else if (Array.isArray(v)) v.forEach(x => out.push(Array.isArray(x) ? x.join(" ") : x));
        else if (v && v.rows) { out.push(v.cols.join(" ")); v.rows.forEach(r => out.push(r.join(" "))); }
        else if (v && typeof v === "object") Object.keys(v).forEach(k2 => out.push(v[k2]));
      });
    });
    return out;
  }

  function buildIndex() {
    const rank = {};                      // rail position: the boards used most at the table come first
    reg.boards.forEach((b, i) => { rank[b.id] = i / reg.boards.length; });
    reg.entries.forEach(e => {
      const text = flatten(e.more, flatten(e.body, [])).join(" ")
        .replace(/\[\[[^\]|]+\|([^\]]*)\]\]/g, "$1").replace(/\[\[([^\]]+)\]\]/g, "$1");
      const t = norm(e.title);
      e._ix = {
        t, tw: t.split(" "),
        a: " " + norm((e.aka || []).join(" ")),
        al: (e.aka || []).map(norm),
        r: e.board in rank ? rank[e.board] : 1,
        s: " " + norm([e.summary, e.pool, e.group, kindLabel(e), (e.stats || []).map(r => r.join(" ")).join(" ")].join(" ")),
        b: " " + norm(text)
      };
    });
  }

  function editDistance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = [], cur = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length];
  }

  function scoreToken(ix, tok, fuzzy) {
    let s = 0, i, w;
    for (i = 0; i < ix.tw.length; i++) {
      w = ix.tw[i];
      if (w === tok) s = Math.max(s, 16);
      else if (w.indexOf(tok) === 0) s = Math.max(s, 12);
    }
    if (!s && tok.length >= 3 && ix.t.indexOf(tok) >= 0) s = 6;
    if (ix.a.indexOf(" " + tok) >= 0) s = Math.max(s, 9);
    if (ix.s.indexOf(" " + tok) >= 0) s = Math.max(s, 4);
    else if (tok.length >= 3 && ix.s.indexOf(tok) >= 0) s = Math.max(s, 2);
    if (!s && ix.b.indexOf(" " + tok) >= 0) s = 1.5;
    if (!s && fuzzy && tok.length >= 4) {
      const max = tok.length >= 7 ? 2 : 1;
      for (i = 0; i < ix.tw.length; i++) {
        if (editDistance(tok, ix.tw[i].slice(0, tok.length + 1), max) <= max ||
            editDistance(tok, ix.tw[i].slice(0, tok.length), max) <= max) { s = 5; break; }
      }
    }
    return s;
  }

  function search(query) {
    const q = norm(query);
    if (!q) return [];
    const toks = q.split(" ");
    // "politics 1", "status 3": a bare number may sharpen a search, never empty it
    const isNum = (t) => /^\d+$/.test(t);
    const words = toks.filter(t => !isNum(t));
    const qw = words.join(" ") || q;
    const run = (fuzzy) => {
      const hits = [];
      reg.entries.forEach(e => {
        let total = 0;
        for (let i = 0; i < toks.length; i++) {
          const s = scoreToken(e._ix, toks[i], fuzzy);
          if (!s) { if (words.length && isNum(toks[i])) continue; return; }
          total += s;
        }
        if (e._ix.t === q || e._ix.t === qw) total += 40;
        else if (e._ix.t.indexOf(q) === 0) total += 20;
        else if (e._ix.al.indexOf(qw) >= 0) total += 10;   // the query is one of its names
        total -= e._ix.tw.length * 0.3;
        total += (1 - e._ix.r) * 1.5;                       // equal hits fall in rail order
        hits.push({ e, score: total });
      });
      return hits;
    };
    let hits = run(false);
    if (!hits.length) hits = run(true);
    hits.sort((a, b) => b.score - a.score || a.e._seq - b.e._seq);
    return hits.map(h => h.e);
  }

  /* "7", "7 9a", "6 rote", "chance" typed in the search box roll dice */
  function parseRoll(query) {
    const toks = query.trim().toLowerCase().split(/\s+/);
    let n;
    const m = /^(\d{1,2})d?$/.exec(toks[0] || "");
    if (m) n = parseInt(m[1], 10);
    else if (toks[0] === "chance") n = 0;
    else return null;
    const cmd = { n, again: state.dice.again, rote: state.dice.rote };
    for (let i = 1; i < toks.length; i++) {
      const t = toks[i];
      if (/^(9|9a|9-again|9again)$/.test(t)) cmd.again = 9;
      else if (/^(8|8a|8-again|8again)$/.test(t)) cmd.again = 8;
      else if (/^(10|10a|10-again)$/.test(t)) cmd.again = 10;
      else if (/^(no|none|na)$/.test(t)) cmd.again = 0;
      else if (/^(rote|r)$/.test(t)) cmd.rote = true;
      else return null;
    }
    return cmd;
  }

  function rollLabel(cmd) {
    return (cmd.n < 1 ? "chance die" : cmd.n + (cmd.n === 1 ? " die" : " dice")) +
      (cmd.n >= 1 && cmd.again !== 10 ? (cmd.again ? " · " + cmd.again + "-again" : " · no rerolls") : "") +
      (cmd.n >= 1 && cmd.rote ? " · rote" : "");
  }

  function marker(query) {
    const toks = norm(query).split(" ").filter(Boolean).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (!toks.length) return esc;
    const re = new RegExp("(^|[^A-Za-z0-9])(" + toks.join("|") + ")", "gi");
    /* match on the raw title, escape piece by piece, so "&" can never be split */
    return (title) => {
      let out = "", last = 0, m;
      re.lastIndex = 0;
      while ((m = re.exec(title))) {
        const start = m.index + m[1].length;
        out += esc(title.slice(last, start)) + "<mark>" + esc(m[2]) + "</mark>";
        last = start + m[2].length;
        if (m[0].length === 0) re.lastIndex++;
      }
      return out + esc(title.slice(last));
    };
  }

  function visibleResults() {
    return state.family ? state.results.filter(e => familyOf(e) === state.family) : state.results;
  }

  function renderResults() {
    boardEl.style.paddingBottom = "";
    const list = visibleResults();
    const shown = list.slice(0, 60);
    const offset = state.rollCmd ? 1 : 0;
    const total = shown.length + offset;
    if (state.active >= total) state.active = Math.max(0, total - 1);

    const counts = {};
    state.results.forEach(e => { const f = familyOf(e); counts[f] = (counts[f] || 0) + 1; });
    let html = '<div class="vs-board-head"><h1 class="vs-board-title">Search</h1><span class="vs-board-hint">' +
      (state.results.length ? state.results.length + " match" + (state.results.length === 1 ? "" : "es") : "No matches") +
      " for “" + esc(state.query.trim()) + "”</span></div>";

    if (Object.keys(counts).length > 1) {
      html += '<div class="vs-filters"><button type="button" class="vs-chip' + (!state.family ? " is-on" : "") + '" data-family="">All<b>' + state.results.length + "</b></button>" +
        Object.keys(FAMILY_LABEL).filter(f => counts[f]).map(f =>
          '<button type="button" class="vs-chip' + (state.family === f ? " is-on" : "") + '" data-family="' + f + '">' + FAMILY_LABEL[f] + "<b>" + counts[f] + "</b></button>").join("") + "</div>";
    }

    html += '<div class="vs-results">';
    if (total) {
      const mark = marker(state.query);
      html += '<div class="vs-rows">';
      if (state.rollCmd) {
        html += '<button type="button" class="vs-row is-roll' + (state.active === 0 ? " is-active" : "") + '" data-rollcmd data-index="0">' +
          '<span class="vs-kindtag is-dice">Dice</span><span class="vs-row-title">Roll ' + esc(rollLabel(state.rollCmd)) + "</span>" +
          '<span class="vs-row-sum">Press Enter to roll · add “9a”, “8a”, “rote” or “no” to change the roll</span></button>';
      }
      html += shown.map((e, i) => rowHtml(e, { kind: true, mark, active: i + offset === state.active, index: i + offset })).join("");
      html += "</div>";
      if (list.length > shown.length) html += '<p class="vs-empty">Showing the best 60 of ' + list.length + ". Keep typing to narrow it down.</p>";
    } else {
      html += '<div class="vs-empty"><p><b>Nothing matches “' + esc(state.query.trim()) + "”.</b></p><p>Try a shorter word, or press Esc to go back to the board.</p></div>";
    }
    html += "</div>";
    fill(boardEl, html);
    const act = $(".vs-row.is-active", boardEl);
    if (act) reveal(boardEl, act);
  }

  function activeEntry() {
    const offset = state.rollCmd ? 1 : 0;
    if (state.rollCmd && state.active === 0) return null;
    return visibleResults()[state.active - offset] || null;
  }

  let previewTimer = 0;
  function previewActive(immediate) {
    clearTimeout(previewTimer);
    const go = () => {
      const e = activeEntry();
      if (e) open(e.id, { fromSearch: true });
      /* the highlighted result is a dice roll (or nothing): drop the
         preview search put there, never one the Storyteller opened */
      else if (state.preview && state.previewFromSearch) closePreview();
    };
    if (immediate) go(); else previewTimer = setTimeout(go, 110);
  }

  function onQuery() {
    const was = state.query.trim();
    state.query = qEl.value;
    const now = state.query.trim();
    if (!now) {
      state.results = []; state.rollCmd = null; state.family = null; state.active = 0;
      clearTimeout(previewTimer);
      if (was && state.preview && state.previewFromSearch) { addRecent(state.preview); state.previewFromSearch = false; save(); }
      renderRail(); renderBoard(); renderHint(); renderTray();
      return;
    }
    state.rollCmd = parseRoll(now);
    state.results = search(now);
    state.active = 0;
    if (state.family && !state.results.some(e => familyOf(e) === state.family)) state.family = null;
    if (!was) { renderRail(); boardEl.scrollTo({ top: 0, behavior: "instant" }); }
    renderResults(); renderHint();
    previewActive(false);
  }

  function clearSearch(blur) {
    if (qEl.value) { qEl.value = ""; onQuery(); }
    if (blur) { qEl.blur(); root.focus({ preventScroll: true }); }
  }

  function moveActive(delta) {
    const total = Math.min(60, visibleResults().length) + (state.rollCmd ? 1 : 0);
    if (!total) return;
    state.active = (state.active + delta + total) % total;
    renderResults();
    previewActive(true);
  }

  function renderHint() {
    hintEl.innerHTML = state.query.trim()
      ? "<kbd>↑↓</kbd><kbd>Enter</kbd><span>" + (state.rollCmd && state.active === 0 ? "roll" : "pin") + "</span><kbd>Esc</kbd>"
      : "<kbd>/</kbd>";
  }

  /* ------------------------------------------------------------------
     Tray: one preview slot + pins
     ------------------------------------------------------------------ */
  function addRecent(id) {
    state.recent = [id].concat(state.recent.filter(x => x !== id)).slice(0, 12);
  }

  function open(id, opts) {
    opts = opts || {};
    const e = reg.byId[id];
    if (!e) return;
    const pin = state.pins.find(p => p.id === id) || null;
    if (pin) {
      pin.collapsed = false;
      state.preview = null;
    } else {
      state.preview = id;
      state.previewFromSearch = !!opts.fromSearch;
    }
    if (!opts.fromSearch) addRecent(id);
    renderTray();
    if (pin) {
      const el = $$(".vs-tcard", trayEl).find(x => x.dataset.id === id);
      if (el) reveal(trayEl, el);
    } else {
      trayEl.scrollTop = 0;
    }
    syncMarks();
    save();
  }

  function closePreview() {
    state.preview = null;
    renderTray(); syncMarks();
  }

  function togglePin(id) {
    if (!reg.byId[id]) return;
    if (isPinned(id)) {
      state.pins = state.pins.filter(p => p.id !== id);
    } else {
      state.pins.unshift({ id, collapsed: false });
      if (state.preview === id) state.preview = null;
      addRecent(id);
    }
    renderTray(); syncMarks(); save();
  }

  function renderTray() {
    let html = "";
    const prev = state.preview && reg.byId[state.preview];
    const pins = state.pins.filter(p => reg.byId[p.id]);
    if (prev) {
      html += '<div class="vs-tray-label">Preview<button type="button" data-pin="' + prev.id + '">Pin to keep</button></div>' +
        trayCardHtml(prev, { preview: true });
    }
    if (pins.length) {
      html += '<div class="vs-tray-label">Pinned · ' + pins.length + '<button type="button" data-clear-pins>Unpin all</button></div>';
      pins.forEach(p => { html += trayCardHtml(reg.byId[p.id], { collapsed: p.collapsed }); });
    }
    if (!prev && !pins.length) {
      html += '<div class="vs-tray-empty"><h4>Nothing in focus</h4>' +
        "<p>Click a card to fold it out where it sits. Open or pin an entry to read it here in full: pins stay put while you move between boards.</p>" +
        '<div class="vs-keys">' +
        "<span><kbd>/</kbd> or just type</span><span>Search everything</span>" +
        "<span><kbd>↑</kbd> <kbd>↓</kbd></span><span>Step through results</span>" +
        "<span><kbd>Enter</kbd></span><span>Pin the highlighted result</span>" +
        "<span><kbd>Esc</kbd></span><span>Back to the board</span>" +
        "<span><kbd>1</kbd>–<kbd>0</kbd> <kbd>-</kbd> <kbd>=</kbd></span><span>Switch boards</span>" +
        "<span><kbd>7</kbd> <kbd>Enter</kbd></span><span>In search: roll 7 dice</span>" +
        "</div><p class=\"vs-keys-note\">The keys work once you have clicked inside the screen.</p></div>";
    }
    const recent = state.recent.filter(id => id !== state.preview && !isPinned(id) && reg.byId[id]).slice(0, 8);
    if (recent.length) {
      html += '<div class="vs-tray-label">Recent</div><div class="vs-recent">' + recent.map(id =>
        '<button type="button" class="vs-chip" data-open="' + id + '">' + esc(reg.byId[id].title) + "</button>").join("") + "</div>";
    }
    fill(trayEl, html);
  }

  /* keep board highlights in step with the tray without re-rendering */
  function syncMarks() {
    $$("[data-open]:not(.vs-xref):not(.vs-more-flag), .vs-card[data-card]", boardEl).forEach(el => {
      el.classList.toggle("is-open", (el.dataset.open || el.dataset.card) === state.preview);
    });
    $$("[data-pin]", boardEl).forEach(el => { el.classList.toggle("is-on", isPinned(el.dataset.pin)); });
  }

  /* ------------------------------------------------------------------
     Dice: a quick pool, rolled into the chat with the system's own dice
     ------------------------------------------------------------------ */
  const VERDICT = { dramatic: "Dramatic failure", failure: "Failure", success: "Success", exceptional: "Exceptional" };

  /* what the chat's dice showed, for the screen's own little readout */
  function readRoll(cmd, roll) {
    const chance = cmd.n < 1;
    const term = (roll.dice && roll.dice[0]) || (roll.terms && roll.terms[0]) || {};
    const dice = (term.results || []).map((x, i) => ({
      v: x.result,
      hit: x.active !== false && (x.success ?? (chance ? x.result === 10 : x.result >= 8)),
      extra: !chance && i >= cmd.n,
      gone: x.active === false,
      botch: chance && x.result === 1
    }));
    const successes = Math.max(0, Number(roll.total) || 0);
    const verdict = roll.dramaticFailure ? "dramatic" : (roll.exceptionalSuccess && !chance ? "exceptional" : (successes ? "success" : "failure"));
    return { cmd, dice, chance, successes, verdict };
  }

  async function roll(cmd) {
    if (state.rolling) return;
    state.rolling = true;
    const rollReturn = {};
    try {
      await DiceRollerDialogue.rollToChat({
        dicePool: cmd.n,
        tenAgain: cmd.again === 10, nineAgain: cmd.again === 9, eightAgain: cmd.again === 8,
        roteAction: cmd.n >= 1 && !!cmd.rote,
        flavor: "Quick roll: " + rollLabel(cmd),
        hungerDice: 0,
        rollReturn
      });
    } catch (err) {
      console.error("Storyteller Screen: the roll could not be made.", err);
      ui.notifications?.error("The roll could not be made.");
    }
    state.rolling = false;
    if (!rollReturn.roll) return;
    state.rolls.unshift(readRoll(cmd, rollReturn.roll));
    state.rolls = state.rolls.slice(0, 6);
    state.dice.open = true;
    renderDice(true);
    save();
  }

  function renderDice(fresh) {
    const d = state.dice, last = state.rolls[0];
    diceEl.className = "vs-dice" + (d.open ? "" : " is-closed");
    let pad = "";
    for (let n = 1; n <= 15; n++) pad += '<button type="button" data-roll="' + n + '" title="Roll ' + n + (n === 1 ? " die" : " dice") + ' into the chat">' + n + "</button>";
    pad += '<button type="button" class="is-chance" data-roll="0" title="Chance die: success only on a 10">Chance</button>';

    let out;
    if (last) {
      out = '<div class="vs-dice-faces' + (fresh ? " is-fresh" : "") + '">' + last.dice.map(x =>
        '<span class="vs-die' + (x.hit ? " is-hit" : "") + (x.extra ? " is-extra" : "") + (x.gone ? " is-gone" : "") + (x.botch ? " is-botch" : "") + '"' +
        (x.gone ? ' title="Rolled again"' : (x.extra ? ' title="An extra die"' : "")) + ">" + x.v + "</span>").join("") + "</div>" +
        '<div class="vs-dice-verdict v-' + last.verdict + '"><b>' + last.successes + "</b><span>" + VERDICT[last.verdict] + "</span></div>" +
        '<div class="vs-dice-log">' + esc(rollLabel(last.cmd)) +
        (state.rolls.length > 1 ? "   ·   earlier: " + state.rolls.slice(1).map(r => (r.chance ? "ch" : r.cmd.n + "d") + "→" + r.successes).join("  ") : "") + "</div>";
    } else {
      out = '<div class="vs-dice-idle">Click a pool size to roll it into the chat. 8+ succeeds; five successes is exceptional.</div>';
    }

    fill(diceEl,
      '<div class="vs-dice-head"><button type="button" class="vs-dice-title" data-dice-toggle title="Show or hide the roller">' + ICON.d10 + "Dice</button>" +
      '<div class="vs-dice-opts"><span class="vs-dice-optlabel">Again</span><div class="vs-seg">' +
      [10, 9, 8, 0].map(a =>
        '<button type="button" data-again="' + a + '" class="' + (d.again === a ? "is-on" : "") + '" title="' + (a ? a + "-again" : "No dice roll again") + '">' + (a || "off") + "</button>").join("") + "</div>" +
      '<button type="button" class="vs-toggle' + (d.rote ? " is-on" : "") + '" data-rote title="Rote action: re-roll each failed die once">Rote</button></div></div>' +
      '<div class="vs-dice-pad">' + pad + '</div><div class="vs-dice-out">' + out + "</div>");
  }

  /* ------------------------------------------------------------------
     The Items and Actors behind entries
     ------------------------------------------------------------------ */
  async function openItem(id) {
    const e = reg.byId[id];
    const item = e?.uuid ? await fromUuid(e.uuid) : null;
    if (!item) { ui.notifications?.warn("That Item could not be found."); return; }
    item.sheet?.render(true);
  }

  async function openActor(id) {
    const e = reg.byId[id];
    const actor = e?.actor ? await fromUuid(e.actor) : null;
    if (!actor) { ui.notifications?.warn("That character could not be found."); return; }
    actor.sheet?.render(true);
  }

  async function give(id, actorId) {
    const e = reg.byId[id];
    const actor = game.actors.get(actorId);
    if (!e?.uuid || !actor) return;
    const item = await fromUuid(e.uuid);
    if (!item) { ui.notifications?.warn("That Item could not be found."); return; }
    await actor.createEmbeddedDocuments("Item", [item.toObject()]);
    ui.notifications?.info(`${item.name} given to ${actor.name}.`);
  }

  /* ------------------------------------------------------------------
     Showing a card to the table: the same card, posted in the chat
     ------------------------------------------------------------------ */
  /* The card as the tray shows it, in the night look, with its deeper
     layer folded away so a long rule does not flood the chat. No icons
     or buttons travel with it: the links in its text and the line at
     its foot open the screen again (see the chat wiring at the end of
     this file), and an entry with an Item behind it carries Foundry's
     own link to that Item, which can be opened or dragged onto a sheet. */
  function chatCardHtml(e) {
    const b = boardById(e.board);
    const source = e.page ? "Rulebook p. " + printedPage(e) : (e.ref && e.ref.label ? e.ref.label : "");
    const item = e.uuid ? "@UUID[" + e.uuid + "]{" + String(e.title).replace(/[\[\]{}@]/g, "") + "}" : "";
    return '<div class="vtr-screen vs-chat" data-theme="dark"><article class="vs-tcard fam-' + familyOf(e) + '">' +
      '<div class="vs-tcard-meta"><span class="vs-kindtag">' + esc(kindLabel(e)) + "</span>" +
      '<span class="vs-where is-plain">' + esc((b ? b.nav + " › " : "") + e.group) + "</span></div>" +
      "<h3>" + esc(e.title) + dotsHtml(e) + "</h3>" +
      '<p class="vs-lead">' + inline(e.summary) + "</p>" +
      poolHtml(e.pool) + statsHtml(e) +
      (e.body && e.body.length ? '<div class="vs-blocks">' + blocks(e.body) + "</div>" : "") +
      (e.more && e.more.length ? '<details class="vs-chat-more"><summary>More inside</summary><div class="vs-blocks vs-more">' + blocks(e.more) + "</div></details>" : "") +
      '<div class="vs-chat-foot">' +
      (item ? '<span class="vs-chat-item"><i>Item</i>' + item + "</span>" : "") +
      (source ? '<span class="vs-chat-source">' + esc(source) + "</span>" : "") +
      '<a class="vs-chat-open" data-open="' + e.id + '">Open on the screen ›</a></div>' +
      "</article></div>";
  }

  let showing = false;
  async function showInChat(id) {
    const e = reg.byId[id];
    if (!canShow(e) || showing) return;
    showing = true;
    try {
      /* always for the whole table, whatever the chat's own visibility is set to */
      await ChatMessage.create({ author: game.user.id, speaker: { alias: game.user.name }, content: chatCardHtml(e) });
      ui.notifications?.info(`Shown in chat: ${e.title}`);
    } catch (err) {
      console.error("Storyteller Screen: could not post a card in the chat.", err);
      ui.notifications?.error("That card could not be posted in the chat.");
    } finally {
      showing = false;
    }
  }

  /* ------------------------------------------------------------------
     Theme
     ------------------------------------------------------------------ */
  function renderTheme() {
    root.dataset.theme = state.theme;
    themeBtn.innerHTML = state.theme === "dark" ? ICON.moon + "Night" : ICON.sun + "Parchment";
  }

  /* ------------------------------------------------------------------
     Events
     ------------------------------------------------------------------ */
  const ACTIONS = "[data-pin],[data-fold],[data-close],[data-clear-pins],[data-top],[data-foldall],[data-picker-toggle],[data-item-open],[data-actor-open],[data-give],[data-show],[data-card],[data-goto],[data-rollcmd],[data-open],[data-board],[data-jump],[data-family],[data-roll],[data-again],[data-rote],[data-dice-toggle],[data-theme-toggle]";

  root.addEventListener("click", (ev) => {
    const t = ev.target.closest(ACTIONS);
    if (!t || !root.contains(t)) return;
    const d = t.dataset;
    if ("pin" in d) { togglePin(d.pin); }
    else if ("top" in d) { boardEl.scrollTo({ top: 0 }); }
    else if ("foldall" in d) { foldAll(); }
    else if ("pickerToggle" in d) { state.picker = !state.picker; if (!state.picker) state.pickerQuery = ""; redrawBoard(); }
    else if ("itemOpen" in d) { openItem(d.itemOpen); }
    else if ("actorOpen" in d) { openActor(d.actorOpen); }
    else if ("give" in d) {
      const sel = t.closest(".vs-give")?.querySelector("select");
      if (sel?.value) { state.giveTo = sel.value; give(d.give, sel.value); }
    }
    else if ("show" in d) { showInChat(d.show); }
    else if ("card" in d) {
      /* a folded card opens wherever it is clicked; an open one folds from its title bar */
      const isIn = t.classList.contains("is-folded");
      if (isIn || ev.target.closest(".vs-card-top")) setFold(d.card, isIn);
    }
    else if ("fold" in d) {
      state.pins.forEach(p => { if (p.id === d.fold) p.collapsed = !p.collapsed; });
      renderTray(); save();
    }
    else if ("close" in d) { closePreview(); }
    else if ("clearPins" in d) { state.pins = []; renderTray(); syncMarks(); save(); }
    else if ("goto" in d) { const parts = d.goto.split("::"); setBoard(parts[0], parts[1]); }
    else if ("rollcmd" in d) { if (state.rollCmd) roll(state.rollCmd); }
    else if ("open" in d) {
      if (t.classList.contains("vs-row") && d.index != null) { state.active = parseInt(d.index, 10); renderResults(); }
      open(d.open);
    }
    else if ("board" in d) { setBoard(d.board); }
    else if ("jump" in d) {
      const g = groupEl(d.jump);
      lastJump = parseInt(d.jump, 10);
      if (g) jumpTo(g);
    }
    else if ("family" in d) { state.family = d.family || null; state.active = 0; renderResults(); previewActive(true); qEl.focus(); }
    else if ("roll" in d) { roll({ n: parseInt(d.roll, 10), again: state.dice.again, rote: state.dice.rote }); }
    else if ("again" in d) { state.dice.again = parseInt(d.again, 10); renderDice(); save(); }
    else if ("rote" in d) { state.dice.rote = !state.dice.rote; renderDice(); save(); }
    else if ("diceToggle" in d) { state.dice.open = !state.dice.open; renderDice(); save(); }
    else if ("themeToggle" in d) { state.theme = state.theme === "dark" ? "light" : "dark"; renderTheme(); save(); }
    if (t.tagName === "A" && !t.getAttribute("href")) ev.preventDefault();
  });

  /* a click anywhere in the screen gives it the keyboard (some browsers
     do not focus a button when it is clicked) */
  root.addEventListener("click", () => {
    if (!root.contains(document.activeElement)) root.focus({ preventScroll: true });
  });

  root.addEventListener("change", (ev) => {
    const t = ev.target;
    if (t.matches?.("[data-give-to]")) { state.giveTo = t.value; return; }
    if (t.matches?.("[data-pick]")) {
      const ids = (setting("storytellerScreenCoterie") ?? []).filter(id => id !== t.dataset.pick);
      if (t.checked) ids.push(t.dataset.pick);
      setCoterie(ids);
    }
  });

  root.addEventListener("input", (ev) => {
    const t = ev.target;
    if (t === qEl) { onQuery(); return; }
    if (t.matches?.("[data-picker-q]")) {
      state.pickerQuery = t.value;
      const list = $(".vs-picker-list", boardEl);
      if (list) fill(list, pickerListHtml());
    }
  });

  /* drag an entry onto a character sheet: it carries the system's Item */
  root.addEventListener("dragstart", (ev) => {
    const t = ev.target.closest?.("[data-drag]");
    const e = t && reg.byId[t.dataset.drag];
    if (!e?.uuid) return;
    ev.dataTransfer.setData("text/plain", JSON.stringify({ type: "Item", uuid: e.uuid }));
    ev.dataTransfer.effectAllowed = "copy";
  });

  /* drop a character from the Actors tab: they join the Coterie board */
  root.addEventListener("dragover", (ev) => { if (isGM) ev.preventDefault(); });
  root.addEventListener("drop", async (ev) => {
    if (!isGM) return;
    let data;
    try { data = JSON.parse(ev.dataTransfer.getData("text/plain")); } catch (err) { return; }
    if (data?.type !== "Actor" || !data.uuid) return;
    ev.preventDefault();
    const actor = await fromUuid(data.uuid);
    if (!actor || actor.pack || !game.actors.get(actor.id)) {
      ui.notifications?.warn("Only a character from this world's Actors tab can join the Coterie board.");
      return;
    }
    if (actor.type !== "character") {
      ui.notifications?.warn(`${actor.name} is not a full character, so cannot join the Coterie board.`);
      return;
    }
    const ids = (setting("storytellerScreenCoterie") ?? []).slice();
    if (!ids.includes(actor.id)) ids.push(actor.id);
    state.board = "coterie";
    await setCoterie(ids);
    ui.notifications?.info(`${actor.name} is on the Coterie board.`);
  });

  qEl.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown") { ev.preventDefault(); ev.stopPropagation(); moveActive(1); renderHint(); }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); ev.stopPropagation(); moveActive(-1); renderHint(); }
    else if (ev.key === "Enter") {
      ev.preventDefault(); ev.stopPropagation();
      if (!state.query.trim()) return;
      if (state.rollCmd && state.active === 0) { roll(state.rollCmd); qEl.select(); return; }
      const e = activeEntry();
      if (!e) return;
      clearTimeout(previewTimer);
      if (!isPinned(e.id)) togglePin(e.id); else open(e.id);
      clearSearch(true);
    }
    else if (ev.key === "Escape") {
      /* Esc first empties the search; only an already empty box lets it through to Foundry */
      if (qEl.value) { ev.preventDefault(); ev.stopPropagation(); clearSearch(true); }
    }
  });

  /* The keyboard belongs to the screen only while the pointer has been
     put inside it; keys it uses are kept from Foundry's own shortcuts. */
  root.addEventListener("keydown", (ev) => {
    const tag = ev.target.tagName;
    const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || ev.target.isContentEditable;
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k") { ev.preventDefault(); ev.stopPropagation(); qEl.focus(); qEl.select(); return; }
    if (typing || ev.ctrlKey || ev.metaKey || ev.altKey) return;

    if (ev.key === "Escape") {
      /* back to the board first, then close the card in view; only an Esc with nothing left to do is Foundry's */
      if (state.query.trim()) { ev.preventDefault(); ev.stopPropagation(); clearSearch(true); }
      else if (state.preview) { ev.preventDefault(); ev.stopPropagation(); closePreview(); }
      return;
    }
    if (ev.key === "/") { ev.preventDefault(); ev.stopPropagation(); qEl.focus(); qEl.select(); return; }
    if ((ev.key === "Enter" || ev.key === " ") && ev.target.classList && ev.target.classList.contains("vs-card")) {
      ev.preventDefault(); ev.stopPropagation(); setFold(ev.target.dataset.card, ev.target.classList.contains("is-folded")); return;
    }
    if ((ev.key === "Enter" || ev.key === " ") && ev.target.matches?.('.vs-row[role="button"]')) {
      ev.preventDefault(); ev.stopPropagation(); ev.target.click(); return;
    }
    /* the board keys never reach Foundry's hotbar, even one no board is on */
    if (KEYS.includes(ev.key)) {
      ev.preventDefault(); ev.stopPropagation();
      const board = reg.boards.find(b => b.key === ev.key);
      if (board) setBoard(board.id);
      return;
    }
    /* any letter starts a search: focus the box and let the key land in it */
    if (ev.key.length === 1 && /[a-z]/i.test(ev.key)) { ev.stopPropagation(); qEl.focus(); return; }
    /* every other key (Tab, Space, the arrows...) keeps its normal job in here
       but is not passed on, so it cannot set off one of Foundry's own shortcuts */
    ev.stopPropagation();
  });

  const observers = [];
  if (window.ResizeObserver) {
    const onBoard = new ResizeObserver(() => {
      if (state.query.trim()) return;
      if (colCount() !== lastCols) renderBoard(); else fitTail();
    });
    onBoard.observe(boardEl);
    const onRoot = new ResizeObserver(() => { root.classList.toggle("is-narrow", root.clientWidth < NARROW); });
    onRoot.observe(root);
    observers.push(onBoard, onRoot);
  }
  let alive = true;
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { if (alive && !state.query.trim()) layoutMasonry(); });
  }

  /* redraw the board where it stands (after a fold, a tick, a live change) */
  function redrawBoard() {
    const top = boardEl.scrollTop;
    const list = $(".vs-picker-list", boardEl);
    const listTop = list ? list.scrollTop : 0;
    renderBoard();
    boardEl.scrollTo({ top, behavior: "instant" });
    const again = $(".vs-picker-list", boardEl);
    if (again) again.scrollTop = listTop;
    updateCrumb();
  }

  /* the content changed (the rule text arrived, a sheet was edited, the
     coterie was chosen): rebuild everything, keep the Storyteller's place */
  function refresh() {
    if (!alive) return;
    reg = assemble();
    buildIndex();
    if (!boardById(state.board)) state.board = reg.boards[0].id;
    if (state.preview && !reg.byId[state.preview]) state.preview = null;
    renderRail();
    if (state.query.trim()) {
      state.results = search(state.query.trim());
      renderResults();
    } else {
      redrawBoard();
    }
    const trayTop = trayEl.scrollTop;
    renderTray();
    trayEl.scrollTop = trayTop;
    syncMarks();
  }

  function destroy() {
    alive = false;
    clearTimeout(saveTimer);
    clearTimeout(previewTimer);
    observers.forEach(o => o.disconnect());
  }

  /* ------------------------------------------------------------------
     Go
     ------------------------------------------------------------------ */
  buildIndex();
  renderTheme();
  renderRail();
  renderBoard();
  renderTray();
  renderDice();
  renderHint();

  return { refresh, destroy, state, search, open, setBoard, roll, has: (id) => !!reg.byId[id], show: showInChat };
}

/* ------------------------------------------------------------------
   Cards shown in the chat
   A card posted with "Show in chat" is plain text and links. Clicking a
   link in it, or the line at its foot, opens the screen at that entry.
   Someone who may not open the screen gets the card without those links.
   ------------------------------------------------------------------ */
Hooks.on("renderChatMessageHTML", (message, html) => {
  const el = html instanceof HTMLElement ? html : html?.[0];
  if (!el?.querySelector || StorytellerScreen.canOpen()) return;
  el.querySelectorAll(".vs-chat").forEach(card => card.classList.add("is-inert"));
});

Hooks.once("ready", () => {
  document.addEventListener("click", (ev) => {
    const link = ev.target?.closest?.(".vs-chat [data-open]");
    if (!link || link.closest(".vs-chat.is-inert")) return;
    ev.preventDefault();
    StorytellerScreen.show(link.dataset.open);
  });
});
