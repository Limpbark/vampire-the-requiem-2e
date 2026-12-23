/* =====================================================================
   STORYTELLER SCREEN — the coterie

   The Coterie board is built from the Actors the Storyteller adds to it.
   Their sheets are read as they are right now, so Willpower, Health,
   Vitae and Conditions on the board are always current. Each character
   becomes ordinary entries, so they are searched, pinned and linked like
   everything else:

     pc-<name>            one card per character
     pc-pool-…            the rolls a table makes most, added up for each
                          character (POOLS below)
     pc-disc-…            who has which Discipline, and the powers it opens
     pc-skill-… pc-attr-… who has how many dots, for "do they know?" calls

   Only the Storyteller gets these entries; players never see the board.
   ===================================================================== */

import { kebab, clean, fit } from "./storyteller-screen-sources.js";

/* ------------------------------------------------------------------
   Traits, in sheet order
   ------------------------------------------------------------------ */
const ATTR = {
  intelligence: "Intelligence", wits: "Wits", resolve: "Resolve",
  strength: "Strength", dexterity: "Dexterity", stamina: "Stamina",
  presence: "Presence", manipulation: "Manipulation", composure: "Composure"
};
const ATTR_PATH = {
  intelligence: "attributes_mental", wits: "attributes_mental", resolve: "attributes_mental",
  strength: "attributes_physical", dexterity: "attributes_physical", stamina: "attributes_physical",
  presence: "attributes_social", manipulation: "attributes_social", composure: "attributes_social"
};
const ATTR_GRID = [["intelligence", "strength", "presence"], ["wits", "dexterity", "manipulation"], ["resolve", "stamina", "composure"]];

/* [board group, unskilled penalty, where the sheet keeps them, the Skills] */
const SKILL_GROUPS = [
  ["Mental Skills", 3, "skills_mental", ["academics", "computer", "crafts", "investigation", "medicine", "occult", "politics", "science"]],
  ["Physical Skills", 1, "skills_physical", ["athletics", "brawl", "drive", "firearms", "larceny", "stealth", "survival", "weaponry"]],
  ["Social Skills", 1, "skills_social", ["animal_ken", "empathy", "expression", "intimidation", "persuasion", "socialize", "streetwise", "subterfuge"]]
];
const SKILL = {};                 // key -> { name, penalty, group, path, sheetKey }
SKILL_GROUPS.forEach(g => {
  g[3].forEach(k => {
    SKILL[k] = {
      name: k.replace("_", " ").replace(/\b\w/g, c => c.toUpperCase()),
      penalty: g[1], group: g[0], path: g[2],
      sheetKey: k.replace(/_(\w)/g, (m, c) => c.toUpperCase())      // animal_ken -> animalKen
    };
  });
});
const traitName = (k) => ATTR[k] || SKILL[k].name;

/* ------------------------------------------------------------------
   Common pools: the rolls a table calls for most, worked out for every
   character. A term lists alternatives; each character uses whichever
   is best for them. `link` names the rule it follows, when the rule
   text file has it.
   ------------------------------------------------------------------ */
const POOLS = [
  { title: "Notice something", terms: [["wits"], ["composure"]], link: "rule-rolls-noticing", aka: ["perception", "spot", "hear", "awareness"] },
  { title: "Sense a lie", terms: [["wits"], ["empathy"]], link: "rule-rolls-people", aka: ["lie", "read someone", "motive"] },
  { title: "Examine a scene", terms: [["wits"], ["investigation"]], link: "rule-rolls-noticing", aka: ["search", "crime scene"] },
  { title: "Find a clue", terms: [["intelligence"], ["investigation"]], link: "action-investigating-a-scene", aka: ["clue", "puzzle"] },
  { title: "Research", terms: [["intelligence"], ["academics", "occult"]], link: "action-research", aka: ["library", "records", "lore"] },
  { title: "Loosen tongues", terms: [["presence"], ["socialize", "streetwise"]], link: "action-carousing", aka: ["carousing", "gossip", "rumors"] },
  { title: "Fast-talk", terms: [["manipulation"], ["subterfuge"]], link: "action-fast-talk", against: "Composure", aka: ["con", "bluff"] },
  { title: "Argue a point", terms: [["intelligence"], ["expression"]], link: "action-argument", against: "Resolve", aka: ["argument", "convince"] },
  { title: "Intimidate", terms: [["strength", "manipulation"], ["intimidation"]], link: "action-intimidation", against: "Composure", aka: ["threaten", "scare"] },
  { title: "Interrogate", terms: [["manipulation"], ["empathy", "intimidation"]], link: "action-interrogation", against: "Resolve", aka: ["question", "interview"] },
  { title: "Shadow someone", terms: [["wits"], ["stealth"]], link: "action-shadowing-a-mark", aka: ["tail", "follow"] },
  { title: "Sneak past", terms: [["dexterity"], ["stealth"]], link: "action-sneaking", aka: ["stealth", "hide"] },
  { title: "Pick a lock", terms: [["dexterity"], ["larceny"]], link: "rule-rolls-following", aka: ["lock", "break in", "security"] },
  { title: "Resist frenzy", terms: [["resolve"], ["composure"]], link: "rule-resisting-frenzy", aka: ["frenzy", "beast", "rage"] }
];

/* the passive Disciplines are always on: their dots add to one trait */
const ALWAYS_ON = { Celerity: "Defense", Resilience: "Stamina", Vigor: "Strength" };

/* ------------------------------------------------------------------
   Helpers
   ------------------------------------------------------------------ */
const dots = (n) => n > 0 ? "•".repeat(n) : "";
const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const joinAnd = (list) => list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1];
const signed = (n) => { n = Number(n) || 0; return n < 0 ? "−" + Math.abs(n) : (n > 0 ? "+" + n : "0"); };
const DAMAGE_LETTER = { bashing: "B", lethal: "L", aggravated: "A" };

function editDistance(a, b) {
  let prev = [], cur, i, j;
  for (j = 0; j <= b.length; j++) prev[j] = j;
  for (i = 1; i <= a.length; i++) {
    cur = [i];
    for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/* a whole number of dots from a trait on the sheet ({ value, final }) */
function val(trait) {
  const n = Number(typeof trait === "object" && trait !== null ? (trait.final ?? trait.value) : trait);
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
}
/* the same, for traits that may be negative (a Defense modifier) */
function num(trait) {
  const n = Number(typeof trait === "object" && trait !== null ? (trait.final ?? trait.value) : trait);
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

function disciplineLabel(key) {
  const known = CONFIG.MTA?.disciplines_common?.[key] ?? CONFIG.MTA?.disciplines_unique?.[key];
  if (typeof known === "string" && known && !known.startsWith("MTA.")) return known;
  return key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^\w/, c => c.toUpperCase());
}

/* ------------------------------------------------------------------
   What a sheet says, as plain facts
   ------------------------------------------------------------------ */
export function factsFromActor(actor) {
  const sys = actor.system ?? {};
  const variant = String(sys.characterVariant || sys.characterType || "mortal");
  const isVampire = variant === "vampire";
  const hasBlood = isVampire || variant === "ghoul";

  const attrs = {};
  Object.keys(ATTR).forEach(k => { attrs[k] = val(sys[ATTR_PATH[k]]?.[k]); });

  const skills = {}, specialties = {};
  Object.keys(SKILL).forEach(k => {
    const t = sys[SKILL[k].path]?.[SKILL[k].sheetKey];
    skills[k] = val(t);
    const sp = (Array.isArray(t?.specialties) ? t.specialties : []).map(x => String(x ?? "").trim()).filter(Boolean);
    if (sp.length) specialties[k] = sp.join(", ");
  });

  const disciplines = [];
  ["disciplines_common", "disciplines_unique"].forEach(group => {
    Object.entries(sys[group] ?? {}).forEach(([key, t]) => { if (val(t)) disciplines.push({ name: disciplineLabel(key), dots: val(t) }); });
  });
  Object.values(sys.disciplines_own ?? {}).forEach(t => { if (val(t) && t?.label) disciplines.push({ name: String(t.label), dots: val(t) }); });

  const items = Array.from(actor.items ?? []);
  const ofType = (...types) => items.filter(i => types.includes(i.type));
  const names = (...types) => ofType(...types).map(i => String(i.name ?? "")).filter(Boolean);

  const h = sys.health ?? {};
  const max = val(h.max);
  const left = (x) => Number.isFinite(Number(x)) ? Math.min(max, Math.max(0, Number(x))) : max;
  const health = {
    max,
    aggravated: max - left(h.aggravated),
    lethal: Math.max(0, left(h.aggravated) - left(h.lethal)),
    bashing: Math.max(0, left(h.lethal) - left(h.value))
  };

  const d = sys.derivedTraits ?? {};
  const owners = (game.users?.contents ?? []).filter(u => !u.isGM && actor.testUserPermission?.(u, "OWNER")).map(u => u.name);

  return {
    uuid: actor.uuid,
    name: String(actor.name ?? "Unnamed"),
    player: owners.join(", "),
    variant, isVampire, hasBlood,
    clan: String(sys.clan ?? "").trim(),
    bloodline: String(sys.bloodline ?? "").trim(),
    covenant: String(sys.covenant ?? "").trim(),
    coterie: String(sys.faction ?? "").trim(),
    family: String(sys.family ?? "").trim(),
    attrs, skills, specialties, disciplines,
    powers: ofType("discipline_power").map(i => ({ name: String(i.name ?? ""), discipline: String(i.system?.discipline ?? ""), level: val(i.system?.level) })),
    devotions: names("devotion"),
    rites: names("rite"),
    coils: names("coil", "scale"),
    merits: ofType("merit").map(i => ({ name: String(i.name ?? ""), dots: val(i.system?.rating) })),
    conditions: names("condition"),
    tilts: names("tilt"),
    willpower: { value: val(sys.willpower?.value), max: val(sys.willpower?.max) },
    health,
    vitae: hasBlood ? { value: val(sys.vitae?.value), max: val(sys.vitae?.max) } : null,
    humanity: typeof actor.getHumanity === "function" ? actor.getHumanity() : val(isVampire ? sys.vampire_traits?.humanity : sys.integrity),
    bloodPotency: isVampire ? (typeof actor.getBloodPotency === "function" ? actor.getBloodPotency() : val(sys.vampire_traits?.bloodPotency)) : 0,
    derived: { defense: num(d.defense), initiative: num(d.initiativeMod), speed: num(d.speed), size: num(d.size), armor: num(d.armor), ballistic: num(d.ballistic) },
    attacks: ofType("melee", "firearm").map(i => {
      const s = i.system ?? {}, r = s.ranges ?? {};
      return {
        attack: String(i.name ?? ""),
        damage: String(num(s.damage)) + (DAMAGE_LETTER[s.damageType] ?? ""),
        initiative: signed(s.initiativeMod),
        notes: i.type === "firearm" ? "Ranges " + [r.short, r.medium, r.long].join("/") + ", clip " + (s.capacity ?? "?") : ""
      };
    }),
    armor: ofType("armor").map(i => String(i.name ?? "") + " (" + val(i.system?.rating) + "/" + val(i.system?.ballistic) + ")" + (i.system?.equipped ? ", worn" : "")),
    gear: ofType("equipment").map(i => String(i.name ?? "") + (Number(i.system?.quantity) > 1 ? " ×" + i.system.quantity : "")).filter(Boolean),
    banes: String(sys.banes ?? "").split(/\n+|;\s+/).map(s => s.trim()).filter(Boolean),
    touchstones: typeof actor.getVampireTouchstones === "function" ? (actor.getVampireTouchstones() ?? []) : [],
    aspirations: String(sys.aspirations ?? "").split(/\n+/).map(s => s.trim()).filter(Boolean),
    beats: val(sys.beats),
    experience: val(sys.experience)
  };
}

/* ------------------------------------------------------------------
   Build the board
   ------------------------------------------------------------------ */

/**
 * Add the coterie's entries to the registry and describe its board.
 * @param {Registry} reg     The registry, already holding the rule text and Items.
 * @param {Actor[]} actors   The Actors on the Coterie board, in order.
 * @returns {object}         The board, for the rail.
 */
export function buildCoterie(reg, actors) {
  const link = (id, label) => id && reg.byId[id] ? "[[" + id + "|" + clean(label) + "]]" : clean(label);

  /* the rules entry a player's wording means: exact title first, then a
     near miss ("Anonimity" is Anonymity), never a guess further off */
  function findEntry(name, test) {
    const want = norm(name);
    if (!want) return null;
    const pool = reg.entries.filter(test);
    const hit = pool.find(e => norm(e.title) === want);
    if (hit) return hit;
    if (want.length < 5) return null;
    let best = null, bestD = want.length >= 8 ? 3 : 2;
    pool.forEach(e => {
      const dist = editDistance(want, norm(e.title));
      if (dist < bestD) { best = e; bestD = dist; }
    });
    return best;
  }

  function add(e) {
    const id = e.id;
    let n = 2;
    while (reg.byId[e.id]) e.id = id + "-" + (n++);
    e.board = "coterie";
    reg.add([e]);
    return e;
  }

  /* one column per character: first names, or full names where two share one */
  const facts = actors.map(factsFromActor);
  const firsts = facts.map(c => c.name.split(/\s+/)[0]);
  const pcs = facts.map((c, i) => {
    let short = firsts.indexOf(firsts[i]) === firsts.lastIndexOf(firsts[i]) ? firsts[i] : c.name;
    if (facts.findIndex(x => x.name === c.name) !== i) short = c.name + " (" + (i + 1) + ")";
    return { c, name: c.name, short, attr: (k) => c.attrs[k] || 0, skill: (k) => c.skills[k] || 0 };
  });

  /* the dice a character rolls for a pool, and how that adds up */
  function poolFor(pc, p) {
    let total = 0, unskilled = false;
    const parts = [];
    p.terms.forEach(alts => {
      let best = null;
      alts.forEach(k => {
        const isSkill = !!SKILL[k];
        const n = isSkill ? pc.skill(k) : pc.attr(k);
        const eff = isSkill && !n ? -SKILL[k].penalty : n;
        if (!best || eff > best.eff) best = { k, n, eff, isSkill };
      });
      total += best.eff;
      if (best.isSkill && !best.n) { unskilled = true; parts.push("no " + traitName(best.k) + " (−" + SKILL[best.k].penalty + " unskilled)"); }
      else parts.push(traitName(best.k) + " " + best.n);
    });
    const shown = total < 1 ? "chance" : String(total);
    return {
      total,
      shown: shown + (unskilled ? " *unskilled*" : ""),
      how: parts.join(" + ") + " = **" + (total < 1 ? "chance die" : total) + "**"
    };
  }

  const disciplineGroups = Array.from(new Set(reg.entries.filter(e => e.board === "disciplines" && e.kind === "power").map(e => e.group)));

  /* one Discipline as the sheet has it: the screen's name for it, its
     dots, and the powers those dots open (linked to the rule text, or
     named from the powers on the sheet when there is none) */
  function disciplineInfo(d, c) {
    const group = disciplineGroups.find(g => norm(g) === norm(d.name) || editDistance(norm(g), norm(d.name)) <= 1) ?? null;
    const info = { name: group || clean(d.name), dots: d.dots, always: "", powers: [] };
    if (group) {
      reg.entries
        .filter(e => e.group === group && e.kind === "power" && e.dots && (/to/.test(e.dots) || e.dots.length <= d.dots))
        .forEach(e => {
          if (/\(persistent\)/i.test(e.title)) info.always = link(e.id, ALWAYS_ON[group] ? "+" + d.dots + " " + ALWAYS_ON[group] + ", always on" : "always on");
          else info.powers.push(link(e.id, e.title.replace(/^.*?:\s*/, "")));
        });
    } else {
      info.powers = c.powers.filter(p => norm(p.discipline) === norm(d.name)).sort((a, b) => a.level - b.level).map(p => clean(p.name));
    }
    return info;
  }

  function disciplinePowers(d, lead) {
    const text = [d.always, d.powers.join(", ")].filter(Boolean).join("; ");
    return text ? lead + text : "";
  }

  function meritLine(m) {
    const base = m.name.replace(/\s*\(.*$/, "").trim();
    const e = findEntry(base, x => x.kind === "merit");
    const label = e && norm(base) !== norm(e.title) ? e.title + m.name.slice(base.length) : m.name;
    return link(e && e.id, label) + (m.dots ? " " + dots(m.dots) : "");
  }

  /* the clan bane always applies; banes written on the sheet are linked
     to their rule where the wording matches one */
  function baneLines(c) {
    const lines = [], byId = {};
    const banes = reg.entries.filter(e => /^rule-(clan-)?bane-/.test(e.id));
    const clanBane = c.clan && reg.byId["rule-clan-bane-" + kebab(c.clan)];
    if (clanBane) lines.push(byId[clanBane.id] = { text: link(clanBane.id, clanBane.title) + " (clan bane)", notes: [] });
    c.banes.forEach(b => {
      const head = b.split(/[.:(]/)[0];
      const note = clean(b.slice(head.length).replace(/^[.:\s]+/, ""));
      const e = norm(head) ? banes.find(x => norm(x.title).indexOf(norm(head)) >= 0 || norm(head).indexOf(norm(x.title.replace(/^.*?:\s*/, ""))) >= 0) : null;
      if (!e) { lines.push({ text: clean(b), notes: [] }); return; }
      if (!byId[e.id]) lines.push(byId[e.id] = { text: link(e.id, e.title), notes: [] });
      if (note) byId[e.id].notes.push(note);
    });
    return lines.map(l => l.text + (l.notes.length ? " — *" + l.notes.join("; ") + "*" : ""));
  }

  function healthText(h, long) {
    const hurt = [];
    if (h.bashing) hurt.push(long ? h.bashing + " bashing" : h.bashing + "B");
    if (h.lethal) hurt.push(long ? h.lethal + " lethal" : h.lethal + "L");
    if (h.aggravated) hurt.push(long ? h.aggravated + " aggravated" : h.aggravated + "A");
    if (long) return h.max + (h.max === 1 ? " box" : " boxes") + (hurt.length ? ": " + hurt.join(", ") : ", unhurt");
    return String(h.max) + (hurt.length ? " · " + hurt.join(" ") : "");
  }

  function characterEntry(pc) {
    const c = pc.c;
    const clanE = c.clan && reg.byId["clan-" + kebab(c.clan)];
    const covE = c.covenant && (findEntry(c.covenant.replace(/^the\s+/i, ""), x => x.kind === "covenant") || findEntry("The " + c.covenant, x => x.kind === "covenant"));
    const kindWord = c.isVampire ? (c.clan || "No clan yet") : c.variant.charAt(0).toUpperCase() + c.variant.slice(1);

    /* the card: what they can roll. Disciplines first, then the
       Attributes and Skills every dice pool is built from */
    const discs = pc.discs = c.disciplines.map(d => disciplineInfo(d, c)).sort((a, b) => b.dots - a.dots);

    const summary = (discs.length ? discs.map(d => d.name + " " + dots(d.dots)).join(", ") : "No Discipline dots") + ". " +
      kindWord + (c.player ? ", played by " + c.player : "") + ".";

    const skillText = (k) => {
      const sp = c.specialties[k];
      return link("know-" + kebab(SKILL[k].name), SKILL[k].name) + " " + dots(pc.skill(k)) + (sp ? " (" + clean(sp) + ")" : "");
    };
    const body = [];
    if (discs.length) body.push({ kv: discs.map(d => [dots(d.dots), "**" + clean(d.name) + "**" + disciplinePowers(d, ": ")]) });
    else if (c.hasBlood) body.push({ note: "No Discipline dots on the sheet." });
    body.push({
      table: {
        cols: ["Mental", "Physical", "Social"],
        rows: ATTR_GRID.map(row => row.map(k => ATTR[k] + " " + dots(pc.attr(k))))
      }
    });
    body.push({
      kv: SKILL_GROUPS.map(g => {
        const have = g[3].filter(k => pc.skill(k)).sort((a, b) => pc.skill(b) - pc.skill(a));
        return [g[0].replace(/ Skills$/, ""), have.length ? have.map(skillText).join(", ") : "none"];
      })
    });

    /* the tray: how they are right now, the rest of what rolls need, then who they are */
    const more = [];
    const now = [];
    if (c.conditions.length) now.push(["Conditions", c.conditions.map(x => link("cond-" + kebab(x), x)).join(", ")]);
    if (c.tilts.length) now.push(["Tilts", c.tilts.map(x => link("tilt-" + kebab(x), x)).join(", ")]);
    now.push(["Willpower", c.willpower.value + " of " + c.willpower.max]);
    now.push(["Health", healthText(c.health, true)]);
    if (c.vitae) now.push(["Vitae", c.vitae.max ? c.vitae.value + " of " + c.vitae.max : String(c.vitae.value)]);
    if (c.beats) now.push(["Beats", String(c.beats)]);
    if (c.experience) now.push(["Experiences", String(c.experience)]);
    more.push({ h: "Right now" }, { kv: now });

    if (c.merits.length) more.push({ h: "Merits" }, { list: c.merits.map(meritLine) });
    const learned = []
      .concat(c.devotions.map(n => { const e = findEntry(n, x => x.kind === "devotion"); return link(e && e.id, n); }))
      .concat(c.rites.map(n => { const e = findEntry(n, x => x.kind === "ritual"); return link(e && e.id, n); }))
      .concat(c.coils.map(n => { const e = findEntry(n, x => x.kind === "coil"); return link(e && e.id, n); }));
    if (learned.length) more.push({ h: "Devotions, rituals & Coils" }, { list: learned });
    const banes = baneLines(c);
    if (banes.length) more.push({ h: "Banes" }, { list: banes });

    more.push({ h: "Combat" }, { kv: [["Defense", String(c.derived.defense)], ["Initiative", signed(c.derived.initiative)],
      ["Speed", String(c.derived.speed)], ["Size", String(c.derived.size)], ["Armor", c.derived.armor + "/" + c.derived.ballistic]] });
    if (c.attacks.length) {
      more.push({ table: { cols: ["Weapon", "Damage", "Initiative", "Notes"], rows: c.attacks.map(x => [clean(x.attack), x.damage, x.initiative, clean(x.notes)]) } });
    }
    const kit = c.armor.concat(c.gear);
    if (kit.length) more.push({ h: "Gear" }, { list: kit.map(clean) });

    /* who they are: what the player portrays them with */
    const about = [];
    if (c.bloodline) about.push(["Bloodline", clean(c.bloodline)]);
    if (c.covenant) about.push(["Covenant", covE ? link(covE.id, c.covenant) : clean(c.covenant)]);
    if (c.family) about.push(["Family", clean(c.family)]);
    if (c.coterie) about.push(["Coterie", clean(c.coterie)]);
    if (c.touchstones.length) {
      about.push(["Touchstones", c.touchstones.map(t => clean(t.name) + " (Humanity " + t.dot + (t.attached ? "" : ", detached") + ")").join("; ")]);
    }
    if (about.length) more.push({ h: "Who they are" }, { kv: about });
    if (c.aspirations.length) more.push({ h: "Aspirations" }, { list: c.aspirations.map(clean) });

    const aka = [c.player, c.clan, c.bloodline, c.covenant, c.coterie].concat(c.touchstones.map(t => t.name))
      .filter(Boolean).concat(["player character", "pc", "coterie"]);

    return add({
      id: "pc-" + (kebab(pc.name) || "character"), kind: "character", title: pc.name, group: "Characters",
      summary: fit(summary, 110),
      aka,
      stats: [
        ["Player", clean(c.player)],
        ["Clan", clanE ? link(clanE.id, c.clan) : clean(c.isVampire ? c.clan : kindWord)],
        ["Willpower", c.willpower.value + "/" + c.willpower.max],
        ["Health", healthText(c.health, false)],
        ["Vitae", c.vitae ? (c.vitae.max ? c.vitae.value + "/" + c.vitae.max : String(c.vitae.value)) : ""],
        ["Humanity", String(c.humanity)],
        ["Blood Potency", c.bloodPotency ? String(c.bloodPotency) : ""],
        ["Conditions", c.conditions.concat(c.tilts).map(clean).join(", ")]
      ],
      body,
      more,
      actor: c.uuid,
      ref: { label: "Open the character sheet", short: "sheet" }
    });
  }

  const ids = pcs.map(characterEntry).map(e => e.id);
  const columns = pcs.map(pc => pc.short);
  const cols = (valueOf) => pcs.map(pc => [pc.short, valueOf(pc)]);
  const sheetRef = { label: "Worked out from the character sheets", short: "sheets" };

  if (pcs.length) {
    POOLS.forEach((p, i) => {
      const res = pcs.map(pc => poolFor(pc, p));
      const order = pcs.map((pc, j) => j).sort((a, b) => res[b].total - res[a].total);
      const formula = p.terms.map(alts => alts.map(traitName).join(" or ")).join(" + ");
      const rule = reg.byId[p.link];
      add({
        id: "pc-pool-" + kebab(p.title), kind: "trait", title: p.title, group: "Common Pools", order: i,
        summary: fit(order.map(j => pcs[j].short + " " + res[j].shown).join(", ") + ".", 110),
        pool: formula + (p.against ? " − their " + p.against : ""),
        aka: (p.aka || []).concat(["coterie", "who is best"]),
        stats: cols(pc => res[pcs.indexOf(pc)].shown),
        body: [
          { kv: order.map(j => [clean(pcs[j].name), res[j].how]) },
          (p.against ? "Take away the target's " + p.against + " before rolling. " : "") +
            "A Skill with no dots costs −3 for Mental Skills and −1 for Physical or Social ones."
        ].concat(rule ? ["The rule: " + link(rule.id, rule.title) + "."] : []),
        ref: sheetRef
      });
    });

    SKILL_GROUPS.forEach(g => {
      g[3].forEach((k, i) => {
        const s = SKILL[k];
        const has = pcs.filter(pc => pc.skill(k)).sort((a, b) => b.skill(k) - a.skill(k));
        const spec = (pc) => { const x = pc.c.specialties[k]; return x ? " (" + clean(x) + ")" : ""; };
        const know = reg.byId["know-" + kebab(s.name)];
        add({
          id: "pc-skill-" + kebab(s.name), kind: "trait", title: s.name, group: g[0], order: i,
          summary: fit(has.length
            ? has.map(pc => pc.short + " " + dots(pc.skill(k)) + spec(pc)).join(", ") + (has.length < pcs.length ? ". Nobody else." : ".")
            : "Nobody in the coterie has " + s.name + ". Rolls without it take −" + s.penalty + ".", 110),
          aka: ["coterie", "who knows", "who has"],
          stats: cols(pc => { const sp = pc.c.specialties[k]; return dots(pc.skill(k)) + (sp ? " *" + clean(sp) + "*" : ""); }),
          body: [
            { kv: pcs.map(pc => [clean(pc.name), pc.skill(k) ? dots(pc.skill(k)) + spec(pc) : "none (rolls take −" + s.penalty + ")"]) }
          ].concat(know ? ["What each level of " + s.name + " knows: " + link(know.id, s.name) + "."] : []),
          ref: sheetRef
        });
      });
    });

    const discNames = [];
    pcs.forEach(pc => pc.discs.forEach(d => { if (discNames.indexOf(d.name) < 0) discNames.push(d.name); }));
    discNames.sort().forEach((name, i) => {
      const of = (pc) => pc.discs.find(d => d.name === name);
      const has = pcs.filter(of).sort((a, b) => of(b).dots - of(a).dots);
      add({
        id: "pc-disc-" + kebab(name), kind: "trait", title: name, group: "Disciplines", order: i,
        summary: fit(has.map(pc => pc.short + " " + dots(of(pc).dots)).join(", ") + (has.length < pcs.length ? ". Nobody else." : "."), 110),
        aka: ["coterie", "who has", "discipline", "power"],
        stats: cols(pc => of(pc) ? dots(of(pc).dots) : ""),
        body: [{ kv: has.map(pc => [clean(pc.name), dots(of(pc).dots) + disciplinePowers(of(pc), " ")]) }],
        ref: sheetRef
      });
    });

    const attrRule = reg.byId["rule-attributes"];
    Object.keys(ATTR).forEach((k, i) => {
      const by = pcs.slice().sort((a, b) => b.attr(k) - a.attr(k));
      add({
        id: "pc-attr-" + k, kind: "trait", title: ATTR[k], group: "Attributes", order: i,
        summary: fit(by.map(pc => pc.short + " " + dots(pc.attr(k))).join(", ") + ".", 110),
        aka: ["coterie", "attribute"],
        stats: cols(pc => dots(pc.attr(k))),
        body: [
          { kv: pcs.map(pc => [clean(pc.name), dots(pc.attr(k)) || "none"]) }
        ].concat(attrRule ? ["What the Attributes cover: " + link(attrRule.id, "Attributes") + "."] : []),
        ref: sheetRef
      });
    });
  }

  return {
    id: "coterie", nav: "Coterie", title: "The Coterie",
    hint: pcs.length ? "Read live from the character sheets" : "The players’ characters",
    groups: [
      { name: "At a Glance", mode: "sheet", sheetLabel: "Character",
        cols: ["Player", "Clan", "Willpower", "Health", "Vitae", "Humanity", "Blood Potency", "Conditions"], ids },
      { name: "Characters", mode: "cards" },
      { name: "Disciplines", mode: "sheet", sheetLabel: "Discipline", cols: columns, even: true },
      { name: "Common Pools", mode: "sheet", sheetLabel: "Roll", cols: columns, even: true },
      { name: "Mental Skills", mode: "sheet", sheetLabel: "Skill", cols: columns, even: true },
      { name: "Social Skills", mode: "sheet", sheetLabel: "Skill", cols: columns, even: true },
      { name: "Physical Skills", mode: "sheet", sheetLabel: "Skill", cols: columns, even: true },
      { name: "Attributes", mode: "sheet", sheetLabel: "Attribute", cols: columns, even: true }
    ]
  };
}
