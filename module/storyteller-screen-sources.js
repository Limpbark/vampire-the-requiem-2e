/* =====================================================================
   STORYTELLER SCREEN — where its content comes from

   The screen shows ENTRIES: a rule, a weapon, a Condition, a character.
   They come from three places, put together by the Registry:

     1. The rule text file. Written rules are not part of this system.
        The Storyteller keeps them in a private file of their own and
        links it in the system settings ("Storyteller Screen: rule text
        file"). Without that file the screen still works, with the two
        sources below.
     2. The system's own Items: the Conditions and Weapons & Armor
        compendiums, plus Conditions and Tilts made in the world. An
        entry backed by an Item can be opened, dragged onto a sheet or
        given to a character. Where the rule text file describes the same
        thing (same name), its wording is shown and the Item stands
        behind it.
     3. The Actors the Storyteller adds to the Coterie board
        (storyteller-screen-coterie.js).

   ENTRY FIELDS   id, kind, title, board, group, summary; optional aka,
                  dots, pool, stats, body, more, order, page, ref;
                  uuid (the Item or Actor behind it).
   BLOCKS         items of body / more:  "paragraph"  { h }  { list }
                  { steps }  { mods }  { kv }  { table }  { results }
                  { note }
   INLINE MARKUP  **bold**  *italic*  `literal`  [[entry-id|label]]
   ===================================================================== */

export const SYSTEM_ID = "vampire-the-requiem-2e";

/* kind -> label shown on cards + colour family */
export const KINDS = {
  rule:      { label: "Rule",       family: "rule" },
  knowledge: { label: "Knowledge",  family: "knowledge" },
  action:    { label: "Action",     family: "rule" },
  weapon:    { label: "Weapon",     family: "gear" },
  armor:     { label: "Armor",      family: "gear" },
  gear:      { label: "Equipment",  family: "gear" },
  service:   { label: "Service",    family: "gear" },
  condition: { label: "Condition",  family: "condition" },
  tilt:      { label: "Tilt",       family: "tilt" },
  power:     { label: "Discipline", family: "discipline" },
  devotion:  { label: "Devotion",   family: "discipline" },
  ritual:    { label: "Ritual",     family: "discipline" },
  coil:      { label: "Coil",       family: "discipline" },
  merit:     { label: "Merit",      family: "merit" },
  clan:      { label: "Clan",       family: "kindred" },
  covenant:  { label: "Covenant",   family: "kindred" },
  character: { label: "Character",  family: "coterie" },
  trait:     { label: "Coterie",    family: "coterie" }
};

/* the same rule the rule text file's ids were made with:
   "cond-" + kebab(name), "weapon-" + kebab(name), … */
export function kebab(s) {
  return String(s).toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/* text from a sheet or an Item is shown as written: only the screen's
   own markup is defused */
export function clean(s) {
  return String(s ?? "").replace(/`/g, "'").replace(/\[\[/g, "[").replace(/\]\]/g, "]").replace(/\|/g, "/").replace(/\*/g, "∗");
}

export function fit(s, max) {
  s = String(s);
  return s.length <= max ? s : s.slice(0, max - 1).replace(/[\s,;:.]+\S*$/, "") + "…";
}

/* ------------------------------------------------------------------
   The Registry: every entry the screen can show, by id
   ------------------------------------------------------------------ */
export class Registry {
  constructor() {
    this.entries = [];
    this.byId = Object.create(null);
    this.boards = [];
    this.pageOffset = 0;
  }

  add(list) {
    for (const e of list) {
      if (!e?.id) continue;
      e._seq = this.entries.length;
      this.entries.push(e);
      this.byId[e.id] = e;
    }
  }
}

/* ------------------------------------------------------------------
   1. The rule text file
   ------------------------------------------------------------------ */
const RULES_FORMAT = "vtr-storyteller-screen-rules";
const SAFE_ID = /^[a-z0-9][a-z0-9-]*$/i;

/**
 * Read the Storyteller's private rule text file.
 * @param {string} path  The path or address chosen in the system settings.
 * @returns {Promise<{ok: boolean, missing?: boolean, error?: string, entries?: object[], boards?: object[], pageOffset?: number, exported?: string}>}
 */
export async function loadRuleFile(path) {
  path = String(path ?? "").trim();
  if (!path) return { ok: false, missing: true };

  const url = /^(https?:)?\/\//i.test(path) ? path : foundry.utils.getRoute(path);
  let response;
  try {
    response = await fetch(url, { cache: "no-cache" });
  } catch (err) {
    try { response = await fetch(url); }
    catch (err2) { return { ok: false, error: "The file could not be reached. Check the address in the system settings." }; }
  }
  if (!response.ok) return { ok: false, error: `The file could not be opened (the server answered ${response.status}).` };

  let data;
  try { data = await response.json(); }
  catch (err) { return { ok: false, error: "The file could not be read. It should be the “storyteller-screen-rules.json” written by the Storyteller Screen app." }; }
  if (data?.format !== RULES_FORMAT || !Array.isArray(data.entries)) {
    return { ok: false, error: "This is not a Storyteller Screen rule text file. It should be the “storyteller-screen-rules.json” written by the Storyteller Screen app." };
  }

  const entries = data.entries.filter(e =>
    e && typeof e.id === "string" && SAFE_ID.test(e.id) && typeof e.title === "string" && KINDS[e.kind]
    && typeof e.board === "string" && e.kind !== "character" && e.kind !== "trait" && !e.id.startsWith("pc-"));
  entries.forEach(e => {
    e.summary = String(e.summary ?? "");
    e.group = String(e.group ?? "");
    delete e.uuid;                    // only this system decides which Item stands behind an entry
  });
  const boards = (Array.isArray(data.boards) ? data.boards : [])
    .filter(b => b && typeof b.id === "string" && SAFE_ID.test(b.id) && b.id !== "coterie");

  return { ok: true, entries, boards, pageOffset: Number(data.pageOffset) || 0, exported: String(data.exported ?? "") };
}

/* ------------------------------------------------------------------
   2. The system's own Items
   ------------------------------------------------------------------ */
const ITEM_SOURCES = [
  { pack: "conditions", types: ["condition", "tilt"] },
  { pack: "weapons-armor", types: ["melee", "firearm", "armor"] }
];
const WORLD_TYPES = ["condition", "tilt"];

const signed = (n) => { n = Number(n) || 0; return n < 0 ? "−" + Math.abs(n) : String(n); };
const availability = (n) => { n = Number(n) || 0; return n > 0 ? "•".repeat(Math.min(n, 5)) : "n/a"; };
const DAMAGE_LETTER = { bashing: "B", lethal: "L", aggravated: "A" };

/* an Item's description (HTML) as the screen's own blocks */
export function htmlToBlocks(html) {
  const doc = new DOMParser().parseFromString(String(html ?? ""), "text/html");
  const blocks = [];
  const inline = (node) => {
    let out = "";
    node.childNodes.forEach(child => {
      if (child.nodeType === Node.TEXT_NODE) { out += clean(child.textContent); return; }
      if (child.nodeType !== Node.ELEMENT_NODE) return;
      const tag = child.tagName;
      if (tag === "BR") { out += " "; return; }
      const inner = inline(child);
      if (!inner.trim()) { out += inner; return; }
      if (tag === "STRONG" || tag === "B") out += "**" + inner.trim() + "**" + (/\s$/.test(inner) ? " " : "");
      else if (tag === "EM" || tag === "I") out += "*" + inner.trim() + "*" + (/\s$/.test(inner) ? " " : "");
      else out += inner;
    });
    return out;
  };
  const text = (node) => inline(node).replace(/\s+/g, " ").trim();
  const walk = (parent) => {
    let loose = "";
    const flush = () => { const t = loose.replace(/\s+/g, " ").trim(); if (t) blocks.push(t); loose = ""; };
    parent.childNodes.forEach(child => {
      if (child.nodeType === Node.TEXT_NODE) { loose += clean(child.textContent); return; }
      if (child.nodeType !== Node.ELEMENT_NODE) return;
      const tag = child.tagName;
      if (/^H[1-6]$/.test(tag)) { flush(); const t = text(child).replace(/\*/g, ""); if (t) blocks.push({ h: t }); }
      else if (tag === "UL" || tag === "OL") {
        flush();
        const items = Array.from(child.children).filter(li => li.tagName === "LI").map(text).filter(Boolean);
        if (items.length) blocks.push(tag === "OL" ? { steps: items } : { list: items });
      }
      else if (tag === "TABLE") {
        flush();
        const rows = Array.from(child.querySelectorAll("tr")).map(tr => Array.from(tr.children).map(text));
        if (rows.length > 1) blocks.push({ table: { cols: rows[0], rows: rows.slice(1).filter(r => r.length === rows[0].length) } });
        else if (rows.length) blocks.push(rows[0].join(" · "));
      }
      else if (tag === "P" || tag === "BLOCKQUOTE") { flush(); const t = text(child); if (t) blocks.push(t); }
      else if (tag === "DIV" || tag === "SECTION" || tag === "ARTICLE") { flush(); walk(child); }
      else loose += inline(child);
    });
    flush();
  };
  walk(doc.body);
  return blocks;
}

/* the first sentence of an Item's description, without a leading copy of its name */
function gistOf(blocks, name) {
  const first = blocks.find(b => typeof b === "string") ?? "";
  let s = first.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*]+)\*/g, "$1");
  const lead = new RegExp("^" + String(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(\\s*\\([^)]*\\))?[\\s.:–—-]*", "i");
  s = s.replace(lead, "");
  const stop = s.search(/[.!?](\s|$)/);
  if (stop > 20) s = s.slice(0, stop + 1);
  s = s.charAt(0).toUpperCase() + s.slice(1);
  return fit(s, 110);
}

function coverage(c) {
  const parts = ["torso", "arms", "legs", "head"].filter(k => c?.[k]);
  const s = parts.join(", ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function entryFromItem(item) {
  const sys = item.system ?? {};
  const body = htmlToBlocks(sys.description);
  const base = { title: item.name, uuid: item.uuid, fromItem: true, body, aka: [] };
  const sum = gistOf(body, item.name);

  switch (item.type) {
    case "condition":
      return { ...base, id: "cond-" + kebab(item.name), kind: "condition", board: "conditions", group: "Conditions",
        summary: sum || (sys.isPersistent ? "A persistent Condition." : "A Condition."),
        stats: sys.isPersistent ? [["Type", "Persistent"]] : [] };
    case "tilt":
      return { ...base, id: "tilt-" + kebab(item.name), kind: "tilt", board: "conditions",
        group: sys.isEnvironmental ? "Environmental Tilts" : "Personal Tilts",
        summary: sum || "A Tilt.", stats: [] };
    case "melee": {
      const stats = [["Damage", String(Number(sys.damage) || 0) + (DAMAGE_LETTER[sys.damageType] ?? "")], ["Initiative", signed(sys.initiativeMod)],
        ["Strength", String(sys.strengthReq ?? "")], ["Size", String(sys.size ?? "")], ["Availability", availability(sys.availability)]];
      return { ...base, id: "weapon-" + kebab(item.name), kind: "weapon", board: "combat", group: "Melee Weapons",
        summary: stats.slice(0, 4).map(r => r[0] + " " + r[1]).join(" · "), stats };
    }
    case "firearm": {
      const r = sys.ranges ?? {};
      const stats = [["Damage", String(Number(sys.damage) || 0) + (DAMAGE_LETTER[sys.damageType] ?? "")], ["Ranges", [r.short, r.medium, r.long].join("/")],
        ["Clip", String(sys.capacity ?? "")], ["Initiative", signed(sys.initiativeMod)], ["Strength", String(sys.strengthReq ?? "")],
        ["Size", String(sys.size ?? "")], ["Availability", availability(sys.availability)]];
      return { ...base, id: "weapon-" + kebab(item.name), kind: "weapon", board: "combat", group: "Ranged Weapons",
        summary: stats.slice(0, 4).map(x => x[0] + " " + x[1]).join(" · "), stats };
    }
    case "armor": {
      const stats = [["Rating", (Number(sys.rating) || 0) + "/" + (Number(sys.ballistic) || 0)], ["Strength", String(sys.strengthReq ?? "")],
        ["Defense", signed(sys.defenseMod)], ["Speed", signed(sys.speedMod)], ["Availability", availability(sys.availability)],
        ["Coverage", coverage(sys.coverage)]];
      return { ...base, id: "armor-" + kebab(item.name), kind: "armor", board: "combat", group: "Armor",
        summary: "Armor " + (Number(sys.rating) || 0) + " general, " + (Number(sys.ballistic) || 0) + " ballistic · Strength " + (sys.strengthReq ?? "") , stats };
    }
  }
  return null;
}

/**
 * Entries for the system's Conditions, Tilts, weapons and armor.
 * A Condition or Tilt made in the world wins over the compendium's of the
 * same name, as it does when the system applies a Condition by name.
 * @returns {Promise<object[]>}
 */
export async function loadItemEntries() {
  const byId = new Map();
  const take = (item) => {
    const e = entryFromItem(item);
    if (e && SAFE_ID.test(e.id)) byId.set(e.id, e);
  };

  for (const src of ITEM_SOURCES) {
    const pack = game.packs?.get(`${SYSTEM_ID}.${src.pack}`);
    if (!pack) continue;
    try {
      const docs = await pack.getDocuments();
      docs.filter(d => src.types.includes(d.type))
        .sort((a, b) => a.name.localeCompare(b.name))
        .forEach(take);
    } catch (err) {
      console.warn(`Storyteller Screen: the ${src.pack} compendium could not be read.`, err);
    }
  }

  const mine = (game.items?.contents ?? [])
    .filter(i => WORLD_TYPES.includes(i.type) && (game.user.isGM || i.testUserPermission?.(game.user, "OBSERVER")))
    .sort((a, b) => a.name.localeCompare(b.name));
  mine.forEach(take);

  return Array.from(byId.values());
}

/* boards shown when no rule text file is linked: the system's Items only */
export const FALLBACK_BOARDS = [
  {
    id: "conditions", nav: "Conditions", title: "Conditions & Tilts",
    hint: "From the Conditions compendium",
    groups: [
      { name: "Conditions", mode: "index" },
      { name: "Personal Tilts", mode: "cards" },
      { name: "Environmental Tilts", mode: "cards" }
    ]
  },
  {
    id: "combat", nav: "Combat", title: "Weapons & Armor",
    hint: "From the Weapons & Armor compendium",
    groups: [
      { name: "Melee Weapons", mode: "sheet", sheetLabel: "Weapon", cols: ["Damage", "Initiative", "Strength", "Size", "Availability"] },
      { name: "Ranged Weapons", mode: "sheet", sheetLabel: "Weapon", cols: ["Damage", "Ranges", "Clip", "Initiative", "Strength", "Size", "Availability"] },
      { name: "Armor", mode: "sheet", sheetLabel: "Armor", cols: ["Rating", "Strength", "Defense", "Speed", "Availability", "Coverage"] }
    ]
  }
];
