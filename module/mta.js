// Import Modules
import {
  MtAActorSheet
} from "./actor-sheet.js";
import {
  MtAItemSheet
} from "./item-sheet.js";
import {
  ItemMtA
} from "./item.js";
import {
  ActorMtA
} from "./actor.js";
import {
  DetectionModeTwillight
} from "./detection-mode.js";
import {
  DiceRollerDialogue
} from "./dialogue-diceRoller.js"
import { registerSystemSettings } from "./settings.js";
import * as templates from "./templates.js";
import * as migrations from "./migration.js";
import { MTA } from "./config.js";
import {
  TokenHotBar
} from "./token-macrobar.js";
import {
  TokenMTA
} from "./token.js"
import {
  TokenTwillightFilter
} from './shaders.js'
import { MTACombatTracker } from "./combat-tracker.js";
import { StorytellerScreen } from "./storyteller-screen.js";

/* -------------------------------------------- */
/*  Foundry VTT Initialization                  */
/* -------------------------------------------- */

Hooks.once("init", async function () {
  console.log(`Initializing Vampire the Requiem 2E System`);
  // CONFIG.debug.hooks = true
  /**
   * Set an initiative formula for the system
   * @type {String}
   */
  CONFIG.MTA = MTA;
  // Note: TinyMCE editor configuration was removed for Foundry v14 compatibility
  // (TinyMCE was dropped from core in v14; ProseMirror is now the only editor).

  CONFIG.Combat.initiative.formula = "1d10 + @derivedTraits.initiativeMod.final";

  CONFIG.Item.documentClass = ItemMtA;
  CONFIG.Actor.documentClass = ActorMtA;
  CONFIG.Token.objectClass = TokenMTA;
  CONFIG.ui.combat = MTACombatTracker;


  //---------------------------------------------------

  CONFIG.JournalEntry.noteIcons = { //Removed: Barrel, Castle, Coins, Fire, Hanging Sign, Pawprint, Statue, Sword, Temple, Waterfall, Windmill
    Airport: "systems/vampire-the-requiem-2e/icons/notes/airport.svg",
    Anchor: "icons/svg/anchor.svg",
    Bag: "systems/vampire-the-requiem-2e/icons/notes/bag.svg",
    Barracks: "systems/vampire-the-requiem-2e/icons/notes/barracks.svg",
    Book: "icons/svg/book.svg",
    Bridge: "systems/vampire-the-requiem-2e/icons/notes/bridge.svg",
    Cave: "icons/svg/cave.svg",
    Chest: "icons/svg/chest.svg",
    City: "systems/vampire-the-requiem-2e/icons/notes/city.svg",
    Computer: "systems/vampire-the-requiem-2e/icons/notes/computer.svg",
    House: "icons/svg/house.svg",
    Island: "systems/vampire-the-requiem-2e/icons/notes/island.svg",
    Key: "systems/vampire-the-requiem-2e/icons/notes/key.svg",
    Mountain: "icons/svg/mountain.svg",
    'Oak Tree': "icons/svg/oak.svg",
    Obelisk: "icons/svg/obelisk.svg",
    Pentagram: "systems/vampire-the-requiem-2e/icons/notes/pentagram.svg",
    Pin: "systems/vampire-the-requiem-2e/icons/notes/pin.svg",
    Portal: "systems/vampire-the-requiem-2e/icons/notes/portal.svg",
    Ruins: "icons/svg/ruins.svg",
    Shop: "systems/vampire-the-requiem-2e/icons/notes/shop.svg",
    Sign: "systems/vampire-the-requiem-2e/icons/notes/sign.svg",
    Skull: "icons/svg/skull.svg",
    Spell: "systems/vampire-the-requiem-2e/icons/notes/spell.svg",
    Spirit: "systems/vampire-the-requiem-2e/icons/notes/spirit.svg",
    Tankard: "icons/svg/tankard.svg",
    'Temple Gate': "systems/vampire-the-requiem-2e/icons/notes/temple-gate.svg",
    Totem: "systems/vampire-the-requiem-2e/icons/notes/totem.svg",
    Tower: "systems/vampire-the-requiem-2e/icons/notes/tower.svg",
    Trap: "icons/svg/trap.svg",
    Village: "icons/svg/village.svg"
  }
  //Updated: Bridge, City, Tower
  //Added: Island, Shop, Pin, Magic Portal, Spell, Computer, Bag, Pentagram, Temple Gate, Totem, Key, Airport, Barracks, Spirit

  // Register System Settings
  registerSystemSettings();

  // Register sheet application classes
  foundry.documents.collections.Actors.unregisterSheet("core", foundry.appv1.sheets.ActorSheet);
  foundry.documents.collections.Actors.registerSheet("cod2e", MtAActorSheet, {
    makeDefault: true
  });
  foundry.documents.collections.Items.unregisterSheet("core", foundry.appv1.sheets.ItemSheet);
  foundry.documents.collections.Items.registerSheet("cod2e", MtAItemSheet, {
    makeDefault: true
  });
  // Preload Handlebars Templates
  templates.preloadHandlebarsTemplates();
  templates.registerHandlebarsHelpers();

  game.socket.on('system.mta', (request, ack) => {
    if (request.type === 'cleanupSpellEffects' && game.user.isGM) {
      handleCleanUpSpellEffects(request.spellInstanceId);
    }
  });
});

/**
 * This function runs after game data has been requested and loaded from the servers, so entities exist
 */
Hooks.once("setup", function () {

  game.tooltip.TOOLTIP_ACTIVATION_MS = 0;// God, the default tooltip duration is awful. Does anyone prefer it?

  // Localize CONFIG objects once up-front
  const toLocalize = [
    "generalModifiers",
    "eph_physical",
    "eph_social",
    "eph_mental",
    "eph_general",
    "attributes",
    "attributes_physical",
    "attributes_social",
    "attributes_mental",
    "skills_physical",
    "skills_social",
    "skills_mental",
    "derivedTraits",
    "arcana",
    "arcana_gross",
    "arcana_subtle",
    "disciplines_common",
    "disciplines_unique",
    "vampire_traits",
    "rite_types",
    "changeling_traits",
    "werewolf_renown",
    "werewolf_traits",
    "demon_traits",
    "giftTypes",
    "attributes_physical_dream",
    "attributes_social_dream",
    "attributes_mental_dream",
    "hunter_traits",
    "mage_traits",
    "special_effects",
    "special_effects_descriptions",
    "localisation",
    "sineater_traits",
    "haunts_left",
    "haunts_right",
    "haunts",
    "mummy_traits",
    "damageTypes",
    "deviant_traits",
    "promethean_traits",
  ];

  // Exclude some from sorting where the default order matters
  const noSort = [
    "eph_physical",
    "eph_social",
    "eph_mental",
    "attributes",
    "attributes_physical",
    "attributes_social",
    "attributes_mental",
    "derivedTraits",
    "giftTypes",
    "attributes_physical_dream",
    "attributes_social_dream",
    "attributes_mental_dream",
    "sineater_traits",
    "haunts_left",
    "haunts_right",
    "haunts",
    "damageTypes"
  ];

  // Localize and sort CONFIG objects
  for (let o of toLocalize) {
    const localized = Object.entries(CONFIG.MTA[o]).map(e => {
      return [e[0], game.i18n.localize(e[1])];
    });
    if (!noSort.includes(o)) localized.sort((a, b) => a[1].localeCompare(b[1]));
    CONFIG.MTA[o] = localized.reduce((obj, e) => {
      obj[e[0]] = e[1];
      return obj;
    }, {});
  }

});

/**
 * Once the entire VTT framework is initialized, check to see if we should perform a data migration.
 * Small version changes (after the last dot) do not need a migration.
 */
Hooks.once("ready", function () {
  // Determine whether a system migration is required and feasible
  const currentVersion = game.settings.get("vampire-the-requiem-2e", "systemMigrationVersion");
  const migrationVersion = game.system.version;
  console.log("MTA Current Version: " + currentVersion);
  let version_nums_current = currentVersion.split(".").map(x => +x);
  let version_nums_migration = migrationVersion.split(".").map(x => +x);
  //const NEEDS_MIGRATION_VERSION = 0.84;
  //const COMPATIBLE_MIGRATION_VERSION = 0.80;
  let needMigration = (version_nums_current[0] < version_nums_migration[0]) || (version_nums_current[0] === version_nums_migration[0] && version_nums_current[1] < version_nums_migration[1]) || (currentVersion === null);

  // Perform the migration
  if (game.user.isGM) {
    if (needMigration) {
      migrations.migrateWorld(version_nums_current, version_nums_migration);
    }
    else if (!migrations.compareVersion(version_nums_current, version_nums_migration) && (version_nums_current[0] !== version_nums_migration[0] || version_nums_current[1] !== version_nums_migration[1] || version_nums_current[2] !== version_nums_migration[2])) {
      game.settings.set("vampire-the-requiem-2e", "systemMigrationVersion", game.system.version);
      ui.notifications.info(`MtA System downgraded to version ${game.system.version}.`, { permanent: true });
    }
  }
  CONFIG.MTA.TOKENBAR = TokenHotBar.tokenHotbarInit();
  foundry.utils.debounce(createTokenBar, 200);

  // NEW STATUS EFFECTS & VISION MODES
  // v14 keys CONFIG.statusEffects by id (earlier versions used an array), and
  // the v12-era `label`/`icon` fields were retired in favour of `name`/`img`.
  const twillightStatus = {
    id: "twillight",
    name: "MTA.Effect.Twillight",
    img: "systems/vampire-the-requiem-2e/icons/statusEffects/twillight.svg"
  };
  if (Array.isArray(CONFIG.statusEffects)) CONFIG.statusEffects.push(twillightStatus);
  else CONFIG.statusEffects.twillight = twillightStatus;
  CONFIG.specialStatusEffects.TWILLIGHT = "twillight";

  CONFIG.Canvas.detectionModes.seeTwillight = new DetectionModeTwillight({
    id: "seeTwillight",
    label: "MTA.Detection.SeeTwillight",
    type: foundry.canvas.perception.DetectionMode.DETECTION_TYPES.SIGHT
  });
  CONFIG.Canvas.detectionModes.senseTwillight = new DetectionModeTwillight({
    id: "senseTwillight",
    label: "MTA.Detection.SenseTwillight",
    walls: false,
    type: foundry.canvas.perception.DetectionMode.DETECTION_TYPES.OTHER
  });

  CONFIG.Canvas.detectionModes.xray = new foundry.canvas.perception.DetectionModeDarkvision({
    id: "xray",
    label: "MTA.Detection.Xray",
    type: foundry.canvas.perception.DetectionMode.DETECTION_TYPES.SIGHT,
    walls: false
  });

  // Basic sight can't see Twillight
  const basicSight_canDetect = CONFIG.Canvas.detectionModes.basicSight._canDetect;
  CONFIG.Canvas.detectionModes.basicSight._canDetect = function (visionSource, target) {
    let isVisible = basicSight_canDetect(visionSource, target);
    const tgt = target?.document;
    if ((tgt instanceof TokenDocument) && tgt.hasStatusEffect(CONFIG.specialStatusEffects.TWILLIGHT)) isVisible = false;
    return isVisible;
  }

  // X-ray vision is the same as basic sight
  CONFIG.Canvas.detectionModes.xray._canDetect = CONFIG.Canvas.detectionModes.basicSight._canDetect;

  // Tremor feel can't see Twillight
  const feelTremor_canDetect = CONFIG.Canvas.detectionModes.feelTremor._canDetect;
  CONFIG.Canvas.detectionModes.feelTremor._canDetect = function (visionSource, target) {
    let isVisible = feelTremor_canDetect(visionSource, target);
    const tgt = target?.document;
    if ((tgt instanceof TokenDocument) && tgt.hasStatusEffect(CONFIG.specialStatusEffects.TWILLIGHT)) isVisible = false;
    return isVisible;
  }
  // -------------------------------------
  window.COFD = {
    DiceRollerDialogue,
    StorytellerScreen
  }


  /** Create a button in the sheet header for quickly linking and unlinking actors/tokens and seeing their status */
  Hooks.on("getMtAActorSheetHeaderButtons", (app, buttons) => {
    if (!(app instanceof foundry.appv1.sheets.ActorSheet)) return;

    const actor = app.document ?? app.actor ?? app.object;
    if (!actor || actor.pack) return;
    const pt = actor.prototypeToken;
    if (!pt) return;

    const isLinked = !!pt.actorLink;
    const icon = isLinked ? "fas fa-link" : "fas fa-unlink";
    const label = isLinked ? "Token linked" : "Token unlinked";

    buttons.unshift({
      class: "actor-link-toggle"/*  + (isLinked ? " linked" : '' )*/,
      icon,
      label,
      onclick: async (ev) => {
        ev?.preventDefault?.();
        const newVal = !actor.prototypeToken.actorLink;
        await actor.update({ "prototypeToken.actorLink": newVal });
        ui.notifications?.info(newVal ? "Prototype token is now linked." : "Prototype token is now unlinked.");
        const btn = ev?.currentTarget?.closest?.("button.header-button") ?? ev?.currentTarget;
        if (btn) {

          const i = btn.querySelector?.("i");
          if (i) {
            i.classList.toggle("fa-link", newVal);
            i.classList.toggle("fa-unlink", !newVal);
          }
          const newLabel = newVal ? "Token linked" : "Token unlinked";

          const iconEl = btn.querySelector("i");
          if (iconEl) {
            let textNode = iconEl.nextSibling;
            while (textNode && textNode.nodeType !== Node.TEXT_NODE) {
              textNode = textNode.nextSibling;
            }
            if (textNode) {
              textNode.textContent = newLabel;
            }
          }

          btn.title = newLabel;
          btn.setAttribute("aria-label", newLabel);
        }
        app.render({ force: true });
      }
    });
  });

});

Hooks.on("renderChatMessageHTML", (message, html) => {
  // Optionally collapse the description
  if (game.settings.get("vampire-the-requiem-2e", "autoCollapseItemDescription")) {
    const desc = html.querySelector(".card-description");
    if (desc) desc.style.display = "none";
  }

  // Blind rolls: our cards carry the pre-rendered roll in their content, so
  // core's private-roll masking does not apply and non-GMs are masked here.
  if (message.blind && !game.user.isGM) {
    html.querySelectorAll(".dice-formula").forEach(el => el.textContent = "???");
    html.querySelectorAll(".dice-tooltip").forEach(el => el.replaceChildren());
    html.querySelectorAll(".dice-total").forEach(el => {
      el.textContent = "?";
      el.classList.remove("exceptionalSuccess", "dramaticFailure");
    });
    html.querySelectorAll(".hunger-messy").forEach(el => el.remove());
    html.classList.add("hidden-message");
  }

  // The GM, the message author and owners of the speaking actor keep the
  // card's action buttons; everyone else has them hidden.
  const actor = game.actors.get(message.speaker?.actor);
  if (actor?.isOwner || game.user.isGM || message.isAuthor) return;

  html.querySelectorAll(".chat-card button[data-action]").forEach(btn => btn.style.display = "none");
});

Hooks.on("renderChatMessageHTML", (app, html, data) => ItemMtA.chatListeners(html));

// Dice roller chat card: optionally prepend the speaker's portrait or token
// image. Controlled by the "chatRollPortrait" client setting (Off/Portrait/Token).
// Only fires on our roll outputs (.vtr-roll from rollToChat, .attack-card from
// rollWithDamage) — not on every chat message.
Hooks.on("renderChatMessageHTML", (message, html, data) => {
  const mode = game.settings.get("vampire-the-requiem-2e", "chatRollPortrait");
  if (mode === "none") return;
  if (!html?.querySelector) return;
  if (html.querySelector(".vtr-chat-portrait")) return;

  const card = html.querySelector(".vtr-roll, .worldbuilding.chat-card.attack-card");
  if (!card) return;

  const speaker = message?.speaker;
  if (!speaker?.actor) return;
  const actor = game.actors.get(speaker.actor);
  if (!actor) return;

  let src;
  if (mode === "token") {
    const scene = speaker.scene ? game.scenes.get(speaker.scene) : null;
    const tokenDoc = scene?.tokens?.get(speaker.token);
    src = tokenDoc?.texture?.src
      ?? canvas.tokens?.get(speaker.token)?.document?.texture?.src
      ?? actor.prototypeToken?.texture?.src
      ?? actor.img;
  } else {
    src = actor.img;
  }
  if (!src) return;

  const img = document.createElement("img");
  img.className = "vtr-chat-portrait";
  img.src = src;
  img.alt = actor.name;
  img.title = actor.name;

  const host = html.querySelector(".message-content") ?? card.parentElement ?? card;
  host.insertBefore(img, host.firstChild);
});

// Roll chat-card background: paint the per-trait dice_bg_<x>.webp behind
// the card so the result card echoes the texture of the dice roller window
// that produced it. The URL is stamped onto the ChatMessage as a flag by
// rollToChat / rollWithDamage in module/dialogue-diceRoller.js.
//
// We stamp the class on the outer .message element rather than the inner
// .message-content because Foundry paints the visible diesel-blue body
// background on .message itself (default.css: `.chat-log .message {
// background: var(--background-message) }`). The dice card's children also
// use `margin: -5px` to bleed outside .message-content, so a texture on
// the inner element gets occluded by the parent's color in the bleed area.
// Painting on .message covers everything; the .message-header still paints
// its own darker gradient on top, so the header band stays distinct.
//
// Dimensions of the card are not changed — only the background paints
// differently. The CSS rule in styles/override.css (.message.vtr-textured-bg)
// handles sizing (background-size: cover) and contrast (a dark overlay so
// the dice icons and result text stay readable across colored textures).
Hooks.on("renderChatMessageHTML", (message, html, data) => {
  if (!html?.classList) return;
  const bgUrl = message?.flags?.["vampire-the-requiem-2e"]?.diceBgUrl;
  if (!bgUrl) return;
  html.classList.add("vtr-textured-bg");
  html.style.setProperty("--vtr-card-bg", `url("${bgUrl}")`);
});

// Apply-Inspired-Condition button: the homebrewWillpower rule posts a chat
// card on an unaided exceptional success offering to apply the Inspired
// Condition. Pull it from the conditions compendium and embed it on the actor.
Hooks.on("renderChatMessageHTML", (app, html, data) => {
  const btn = html.querySelector?.(".vtr-apply-inspired");
  if (!btn || btn.dataset.bound === "1") return;
  btn.dataset.bound = "1";
  btn.addEventListener("click", async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const uuid = btn.dataset.actorUuid;
    const actor = uuid ? await fromUuid(uuid) : null;
    if (!actor) {
      ui.notifications?.warn("Could not find the actor for this chat card.");
      return;
    }
    if (!actor.isOwner) {
      ui.notifications?.warn(`You do not own ${actor.name}.`);
      return;
    }
    // Don't double-apply if Inspired is already on the sheet.
    const existing = actor.items.find(i => i.type === "condition" && i.name === "Inspired");
    if (existing) {
      ui.notifications?.info(`${actor.name} already has the Inspired Condition.`);
      btn.disabled = true;
      btn.innerHTML = `<i class="fas fa-check"></i> Already applied`;
      return;
    }
    const pack = game.packs.get("vampire-the-requiem-2e.conditions");
    if (!pack) {
      ui.notifications?.error("Conditions compendium not found.");
      return;
    }
    const idx = await pack.getIndex({ fields: ["name", "type"] });
    const entry = idx.find(e => e.name === "Inspired" && e.type === "condition");
    if (!entry) {
      ui.notifications?.error("Inspired entry not found in the Conditions compendium.");
      return;
    }
    const source = await pack.getDocument(entry._id);
    if (!source) return;
    await actor.createEmbeddedDocuments("Item", [source.toObject()]);
    ui.notifications?.info(`Applied Inspired Condition to ${actor.name}.`);
    btn.disabled = true;
    btn.innerHTML = `<i class="fas fa-check"></i> Inspired Condition applied`;
  });
});


/** Add the dice roller button **/
Hooks.on("renderChatInput", (chatApp, elements) => {
  // The button sits beside the message-visibility buttons. v13 exposed that
  // bar as "#roll-privacy"; v14 renamed roll modes to message modes, so fall
  // back to locating the bar by its buttons rather than by a fixed id.
  const modeButton = '[data-action="messageMode"], [data-action="rollMode"]';
  let root = elements["#roll-privacy"];
  if (!root) {
    for (const el of Object.values(elements)) {
      const found = el?.matches?.(modeButton) ? el : el?.querySelector?.(modeButton);
      if (found) { root = found.parentElement; break; }
    }
  }
  if (!root) return;

  if (!root.querySelector(".cofd-d10-roller")) {
    const btn = document.createElement("button");
    btn.classList.add("ui-control", "icon", "cofd-d10-roller");
    btn.setAttribute("data-tooltip", "Dice Roller");
    btn.setAttribute("data-tooltip-direction", "DOWN");

    btn.addEventListener("click", (event) => {
      event.preventDefault();
      let diceRoller = new DiceRollerDialogue({});
      diceRoller.render(true);
    });
    root.appendChild(btn);
  }

  // The Storyteller Screen opens from a second button beside the dice roller.
  if (StorytellerScreen.canOpen() && !root.querySelector(".vtr-screen-open")) {
    const screenBtn = document.createElement("button");
    screenBtn.type = "button";
    screenBtn.classList.add("ui-control", "icon", "fa-solid", "fa-book-open", "vtr-screen-open");
    screenBtn.setAttribute("data-tooltip", "Storyteller Screen");
    screenBtn.setAttribute("data-tooltip-direction", "DOWN");
    screenBtn.setAttribute("aria-label", "Storyteller Screen");

    screenBtn.addEventListener("click", (event) => {
      event.preventDefault();
      StorytellerScreen.open();
    });
    root.appendChild(screenBtn);
  }
});

/** Render coloured borders around characters based on their type */
/* Hooks.on("renderActorDirectory", (app, html, data) => {
  const actorListItems = html.querySelectorAll('.actor');

  actorListItems?.forEach(v => {
    const id = v.dataset.documentId;
    if(id){
      const actor = game.actors.get(id);
      if(actor){
        //Adds colored border to characters based on their type
        let characterType;
        switch (actor.type) {
          case "character": characterType = actor.system.characterType; break;
          case "simple_antagonist": characterType = actor.system.simpleAntagonistType; break;
          case "brief_nightmare": characterType = actor.system.briefNightmareType; break;
          case "ephemeral": characterType = actor.system.ephemeralType; break;
          default: characterType = null;
        }
        const color = game.user.isGM || actor.system.isTypeKnown ? CONFIG.MTA.typeColors[characterType] : CONFIG.MTA.typeColors["unknown"];
        v.querySelector('img').css("border", "1px solid " + color);
        //$(v).find('a').css("color", color);

      }
      else console.log("ERROR: invalid actor found.")
    }
  });
}); */


const createTokenBar = () => {
  const controlled = canvas.tokens.controlled;
  if (controlled.length) {
    CONFIG.MTA.TOKENBAR.tokens = controlled;
    CONFIG.MTA.TOKENBAR.render(true);
  }
  else {
    CONFIG.MTA.TOKENBAR.close();
  }
}

// A Vampire's or Ghoul's maximum Health follows Stamina (which includes
// Resilience) and Size by itself, so a new Discipline dot or an effect on an
// item does not wait for the calculate button. It runs only for the user who
// made the change, and stops as soon as the stored maximum matches.
function _vtrSyncMaxHealth(actor, userId) {
  if (userId !== game.user.id) return;
  if (actor?.type !== "character" || actor.system?.characterType !== "vampire") return;
  const derived = actor.system?.derivedTraits?.health?.final;
  if (!Number.isFinite(derived) || derived === actor.system?.health?.max) return;
  actor.calculateAndSetMaxHealth();
}
Hooks.on("updateActor", (actor, changed, options, userId) => _vtrSyncMaxHealth(actor, userId));
Hooks.on("createItem", (item, options, userId) => _vtrSyncMaxHealth(item.parent, userId));
Hooks.on("updateItem", (item, changed, options, userId) => _vtrSyncMaxHealth(item.parent, userId));
Hooks.on("deleteItem", (item, options, userId) => _vtrSyncMaxHealth(item.parent, userId));

Hooks.on("controlToken", foundry.utils.debounce(createTokenBar, 200));

Hooks.on("updateActor", foundry.utils.debounce(createTokenBar, 200));
Hooks.on("updateItem", foundry.utils.debounce(createTokenBar, 200));
Hooks.on("updateToken", foundry.utils.debounce(createTokenBar, 200));


Hooks.on("deleteItem", (item, options, userId) => {
  if (item.type !== "activeSpell") return;
  const spellInstanceId = item.system.spellInstanceId;
  if (!spellInstanceId) return;

  if (game.user.isGM) {
    handleCleanUpSpellEffects(spellInstanceId);
  }
  else {
    game.socket.emit("system.mta", {
      type: "cleanupSpellEffects",
      spellInstanceId
    });
  }
});

async function handleCleanUpSpellEffects(spellInstanceId) {
  if (!spellInstanceId) return;
  if (!game.user.isGM) return;
  for (let actor of game.actors.contents) {
    const toDelete = actor.items.filter(i =>
      i.type === "spellEffect"
      && i.system?.spellInstanceId
      && i.system?.spellInstanceId === spellInstanceId
    );
    if (toDelete.length) {
      await actor.deleteEmbeddedDocuments("Item", toDelete.map(i => i.id));
      ui.notifications.info(`Deleted spell ${toDelete.length} effects from ${actor.name}`);
    }
  }
}



// This override draws a specific shader for the Twillight condition

Hooks.on("drawToken", (token) => {
  configureTokenTwillightFilter(token, token.document.hasStatusEffect(CONFIG.specialStatusEffects.TWILLIGHT));
});

Hooks.on("applyTokenStatusEffect", (token, statusId, active) => {
  if (statusId === CONFIG.specialStatusEffects.TWILLIGHT) {
    canvas.perception.update({ refreshVision: true, refreshLighting: true }, true);
    configureTokenTwillightFilter(token, active);
  }
});

function configureTokenTwillightFilter(token, active) {
  if (!active) token.mesh.filters?.findSplice(filter => filter instanceof TokenTwillightFilter);
  else if (!token.mesh.filters?.some(filter => filter instanceof TokenTwillightFilter)) {
    const filter = TokenTwillightFilter.create();
    token.mesh.filters ??= [];
    token.mesh.filters.push(filter);
  }
}


// Add "cipherText" to rows for Angel ephemerals in the Combat Tracker
Hooks.on("renderCombatTracker", (app, html) => {
  const combat = app.viewed;
  if (!combat) return;

  for (const li of html.querySelectorAll(".combatant")) {
    const id = li.dataset.combatantId;
    const c = combat.combatants.get(id);

    const a = c?.actor;
    if (a?.system?.typeConf?.sheet?.cipherName) {
      li.classList.add("cipherText");
    } else {
      li.classList.remove("cipherText");
    }
  }
});


/* -------------------------------------------- */
/*  Foundry v14 theme compatibility             */
/* -------------------------------------------- */

/**
 * Foundry v14 themes application windows independently of the core UI and may
 * render this system's (dark-designed) sheets and dialogs under the light
 * theme ("theme-light"), which makes their text unreadable on the dark
 * backgrounds. Force every system window (.mta-sheet) to use the dark theme so
 * the v14 theme CSS variables resolve to the intended (light-text) values.
 * @param {Node} node  A DOM node to inspect (and whose descendants are inspected).
 */
function _vtrForceDarkTheme(node) {
  if (!node || node.nodeType !== Node.ELEMENT_NODE) return;
  const fix = (el) => {
    if (el.classList.contains("mta-sheet") && el.classList.contains("theme-light")) {
      el.classList.replace("theme-light", "theme-dark");
    }
  };
  fix(node);
  node.querySelectorAll?.(".mta-sheet.theme-light").forEach(fix);
}

Hooks.once("ready", function () {
  _vtrForceDarkTheme(document.body);
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === "childList") r.addedNodes.forEach(_vtrForceDarkTheme);
      else if (r.type === "attributes") _vtrForceDarkTheme(r.target);
    }
  }).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class"]
  });

  // Roll cards show the dice graphic by default; clicking the dice row
  // reveals (or hides again) the underlying dice formula.
  document.body.addEventListener("click", (event) => {
    const dice = event.target.closest(".vtr-roll .dice-tooltip");
    if (dice) dice.closest(".vtr-roll")?.classList.toggle("show-formula");
  });

  // Hunger dice messy failure: open the full Frenzy resistance flow (dialog +
  // modifier + Gangrel cap + outcome card).
  document.body.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-vtr-frenzy]");
    if (!btn) return;
    const actor = game.actors.get(btn.dataset.actorId);
    if (!actor) { ui.notifications.warn("Frenzy resistance roll: actor not found."); return; }
    actor.rollFrenzy();
  });

  // Outcome-card buttons that apply a named Condition to an actor (Frenzy,
  // Lashing Out, Detachment cards all emit these). The recipient is, in order:
  // the controlled token's actor when data-vtr-apply-to="selected"; the actor
  // named by data-actor-uuid (which also reaches unlinked token actors, e.g.
  // an NPC on the losing side of a Predatory Aura clash); or the world actor
  // named by data-actor-id.
  document.body.addEventListener("click", async (event) => {
    const btn = event.target.closest("button[data-vtr-apply-condition]");
    if (!btn) return;
    let actor;
    if (btn.dataset.vtrApplyTo === "selected") {
      const tokens = canvas.tokens?.controlled ?? [];
      if (tokens.length !== 1) {
        ui.notifications.warn("Select exactly one token to receive the Condition.");
        return;
      }
      actor = tokens[0].actor;
    } else if (btn.dataset.actorUuid) {
      actor = await fromUuid(btn.dataset.actorUuid);
    } else {
      actor = game.actors.get(btn.dataset.actorId);
    }
    if (!actor) { ui.notifications.warn("Apply Condition: actor not found."); return; }
    if (!actor.isOwner) {
      ui.notifications.warn(`You do not own ${actor.name}. Ask their player or the Storyteller to apply the Condition.`);
      return;
    }
    actor.applyConditionByName(btn.dataset.vtrApplyCondition);
  });

  // "Apply to <vessel>" on a Feeding card: what being fed upon costs the
  // vessel, for when the feeder's player may not change that character.
  document.body.addEventListener("click", async (event) => {
    const btn = event.target.closest("button[data-vtr-vessel]");
    if (!btn) return;
    const doc = await fromUuid(btn.dataset.vtrVessel);
    const vessel = doc?.documentName === "Actor" ? doc : doc?.actor;
    if (!vessel) { ui.notifications.warn("Feeding: the vessel is no longer in the scene."); return; }
    if (!vessel.isOwner) {
      ui.notifications.warn(`Only ${vessel.name}'s player or the Storyteller can apply this.`);
      return;
    }
    btn.disabled = true;
    await vessel.sufferFeeding({ lethal: Number(btn.dataset.lethal) || 0, vitae: Number(btn.dataset.vitae) || 0 });
  });

  // Fight / Flight buttons on a Lashing Out card. The clash, including the
  // character it is addressed to, was stored in the card's message flags by
  // ActorMtA#rollLashingOut; resolveAuraDefender works out who answers.
  document.body.addEventListener("click", async (event) => {
    const btn = event.target.closest("button[data-vtr-aura-response]");
    if (!btn) return;
    const messageId = btn.closest("[data-message-id]")?.dataset.messageId;
    const clash = game.messages.get(messageId)?.flags?.["vampire-the-requiem-2e"]?.lashOut;
    if (!clash) { ui.notifications.warn("Predatory Aura: could not read the clash from this card."); return; }

    const { defender, problem } = await ActorMtA.resolveAuraDefender(clash);
    if (problem) { ui.notifications.warn(problem); return; }
    defender.respondToLashingOut(clash, btn.dataset.vtrAuraResponse === "flight" ? "flight" : "fight");
  });
});


/* -------------------------------------------- */
/*  Custom pause icon                           */
/* -------------------------------------------- */
/* Foundry v13 rendered pause as <aside id="pause"> (an AppV1 Application)
   and fired `renderPause`. v14 swapped it for a <game-pause> custom element
   that lives in the DOM at all times and just toggles visibility, so the old
   hook never fires. This installer:
     1. Looks for either #pause or <game-pause>.
     2. Hides whatever default content Foundry put inside.
     3. Injects our two-layer icon (rotating Pause_Border + static
        Pause_Overlay).
   It's run once on ready, again on every pauseGame toggle, and a
   MutationObserver re-runs it if Foundry re-renders the pause element. */

function _vtrInstallPauseIcon() {
  const root = document.getElementById("pause") || document.querySelector("game-pause");
  if (!root) return false;
  if (root.querySelector(".vtr-pause-icon")) return true;

  // Hide Foundry's default content (logo img + caption text) without
  // removing it, so any other module that expects it to be there still
  // finds it.
  for (const child of Array.from(root.children)) {
    if (!child.classList || !child.classList.contains("vtr-pause-icon")) {
      child.style.display = "none";
    }
  }

  const wrapper = document.createElement("div");
  wrapper.className = "vtr-pause-icon";

  const border = document.createElement("img");
  border.className = "vtr-pause-border";
  border.src = "systems/vampire-the-requiem-2e/ui/Pause_Border.webp";
  border.alt = "";

  const overlay = document.createElement("img");
  overlay.className = "vtr-pause-overlay";
  overlay.src = "systems/vampire-the-requiem-2e/ui/Pause_Overlay.webp";
  overlay.alt = "";

  wrapper.appendChild(border);
  wrapper.appendChild(overlay);
  root.prepend(wrapper);
  return true;
}

Hooks.once("ready", () => {
  _vtrInstallPauseIcon();

  // Cover both v13 and v14 render hooks plus the always-fires state toggle.
  Hooks.on("renderPause", () => requestAnimationFrame(_vtrInstallPauseIcon));
  Hooks.on("renderGamePause", () => requestAnimationFrame(_vtrInstallPauseIcon));
  Hooks.on("pauseGame", () => requestAnimationFrame(_vtrInstallPauseIcon));

  // Safety net: if the pause element is replaced/repopulated by core, the
  // observer reinstalls our icon. If the element isn't in the DOM yet (e.g.
  // setup screen), watch body for it to appear and then attach.
  const attachInnerObserver = (root) => {
    const obs = new MutationObserver(() => {
      if (!root.querySelector(".vtr-pause-icon")) _vtrInstallPauseIcon();
    });
    obs.observe(root, { childList: true });
  };
  const root = document.getElementById("pause") || document.querySelector("game-pause");
  if (root) {
    attachInnerObserver(root);
  } else {
    const bodyObs = new MutationObserver(() => {
      const r = document.getElementById("pause") || document.querySelector("game-pause");
      if (r) {
        bodyObs.disconnect();
        _vtrInstallPauseIcon();
        attachInnerObserver(r);
      }
    });
    bodyObs.observe(document.body, { childList: true, subtree: true });
  }
});

/* -------------------------------------------- */
/*  Dice So Nice integration                    */
/* -------------------------------------------- */

// Register a crimson "Hunger" colourset so Hunger dice (homebrew) are visually
// distinct in the Dice So Nice 3D animation, matching the chat card. The roll
// builder tags the Hunger term with `options.appearance = { colorset: "vtr-hunger" }`.
Hooks.once("diceSoNiceReady", (dice3d) => {
  dice3d.addColorset({
    name: "vtr-hunger",
    description: "Hunger (Vampire the Requiem 2E)",
    category: "Vampire the Requiem 2E",
    foreground: "#ffffff",
    background: "#c8102e",
    edge: "#7a0a18",
    outline: "#3a0008",
    texture: "none",
    material: "plastic",
    font: "auto",
    fontScale: {},
    visibility: "visible"
  }, "default");
});






