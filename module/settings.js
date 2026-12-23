import {
  TokenHealthColorSettingsDialogue
} from "./dialogue-tokenHealthColorSettings.js";
import { StorytellerScreen } from "./storyteller-screen.js";
export const registerSystemSettings = function () {

  game.settings.register("vampire-the-requiem-2e", "owodAttributeOrdering", {
    name: "OWOD Attribute/Skill Ordering",
    hint: "Change the attribute/skill ordering to be physical/social/mental.",
    scope: "client",
    config: true,
    default: true,
    type: Boolean,
    requiresReload: false
  });

  game.settings.register("vampire-the-requiem-2e", "autoCollapseItemDescription", {
    name: "Collapse Item Cards in Chat",
    hint: "Automatically collapse Item Card descriptions in the Chat Log",
    scope: "client",
    config: true,
    default: true,
    type: Boolean,
    onChange: s => {
      ui.chat.render();
    }
  });


  game.settings.register("vampire-the-requiem-2e", "showConditionsOnTokens", {
    name: "Show Conditions icons on Tokens",
    hint: "Determines whether Conditions are shown as status icons on Tokens for the user",
    scope: "client",
    config: true,
    default: true,
    type: Boolean,
    onChange: s => {
      //TODO:
    }
  });

  game.settings.register("vampire-the-requiem-2e", "showRollDifficulty", {
    name: "Show roll difficulty setting",
    hint: "Adds the option to change roll difficulty (target number) in the dice roller",
    scope: "world",
    config: true,
    default: false,
    type: Boolean,
    onChange: s => {

    }
  });

  game.settings.register("vampire-the-requiem-2e", "showRoteAdvancedActions", {
    name: "Show Rote/Advanced Action toggles",
    hint: "Adds the Rote Action and Advanced Action checkboxes to the dice roller. These are Chronicles of Darkness mechanics not present in Vampire: the Requiem 2E proper, so they are hidden by default.",
    scope: "world",
    config: true,
    default: false,
    type: Boolean
  });

  game.settings.register("vampire-the-requiem-2e", "chatRollPortrait", {
    name: "Show portrait on dice roller chat cards",
    hint: "Display the rolling character's portrait or token image at the top of dice roller and attack chat cards.",
    scope: "client",
    config: true,
    default: "none",
    type: String,
    choices: {
      "none": "Off",
      "portrait": "Character portrait",
      "token": "Token image"
    },
    onChange: () => ui.chat.render()
  });


  /** Homebrew rules */

  game.settings.register("vampire-the-requiem-2e", "lowerDefense", {
    name: "Homebrew rule: lower defense rating",
    hint: "Lowers defense values of characters to more reasonable values. Normal characters now calculate their defense rating only with the lowest of their Dexterity and Wits.",
    scope: "world",
    config: true,
    default: false,
    type: Boolean,
    requiresReload: true
  });

  game.settings.register("vampire-the-requiem-2e", "easierDramaticFailures", {
    name: "Homebrew rule: easier dramatic failures",
    hint: "A dramatic failure happens if you fail a roll, and the first dice rolled was a 1, regardless of how many dice were rolled.",
    scope: "world",
    config: true,
    default: false,
    type: Boolean,
    requiresReload: false
  });

  game.settings.register("vampire-the-requiem-2e", "phasesOfNight", {
    name: "Homebrew rule: Phases of Night",
    hint: "Adds a 'Phases of Night' ribbon to the character sheet's macro bar showing where the character is in the night (10 segments from ~6 PM through ~6 AM). Daysleep resets the marker to Early Dawn.",
    scope: "world",
    config: true,
    default: false,
    type: Boolean,
    onChange: () => {
      // Re-render every open character sheet so the ribbon shows/hides immediately.
      for (const app of Object.values(ui.windows)) {
        if (app?.actor?.type === "character") app.render(false);
      }
    }
  });

  game.settings.register("vampire-the-requiem-2e", "homebrewBlushOfLife", {
    name: "Homebrew rule: Blush of Life portrait swap",
    hint: "Blush of Life itself is always available: the icon on a Vampire's portrait spends 1 Vitae and lasts until it is clicked again, the character takes a daysleep, or the Phase of Night changes. With this setting on, an active Blush also swaps the sheet portrait to a player-supplied 'alive-looking' variant (token and canonical portrait are not touched); right-click the icon to pick that image.",
    scope: "world",
    config: true,
    default: false,
    type: Boolean,
    onChange: () => {
      for (const app of Object.values(ui.windows)) {
        if (app?.actor?.type === "character") app.render(false);
      }
    }
  });

  game.settings.register("vampire-the-requiem-2e", "autoVitaeSpend", {
    name: "Automatic Vitae spend",
    hint: "When a Vampire or Ghoul rolls a Discipline Power or Devotion that costs Vitae, prompt to deduct the cost from their Vitae pool. The amount is pre-filled (a best guess for free-text Discipline costs) and editable.",
    scope: "world",
    config: true,
    default: true,
    type: Boolean
  });

  game.settings.register("vampire-the-requiem-2e", "homebrewWillpower", {
    name: "Homebrew rule: alternative Willpower gain",
    hint: "Replaces the Anchor-based Willpower recovery with: Daysleep restores 1 Willpower (alongside the usual 1 Vitae spent); an unaided exceptional success posts a chat note granting the Inspired Condition (Willpower is claimed later by resolving the Condition; exceptional successes helped by the Willpower toggle do not count); and the shipped 'Story Achievement' macro refreshes all Willpower for a major milestone.",
    scope: "world",
    config: true,
    default: false,
    type: Boolean
  });

  game.settings.register("vampire-the-requiem-2e", "hungerDice", {
    name: "Homebrew rule: Hunger Dice",
    hint: "For Vampires and Ghouls, when a dice pool exceeds current Vitae the excess dice become Hunger dice (a 10 causes a messy success, a 1 on a failed roll causes a messy failure). The dice roller calculates and displays this automatically.",
    scope: "world",
    config: true,
    default: true,
    type: Boolean
  });

  /** Storyteller Screen */

  game.settings.register("vampire-the-requiem-2e", "storytellerScreenAccess", {
    name: "Storyteller Screen: who can open it",
    hint: "The Storyteller Screen opens from the book button under the chat box. Players never see its Coterie board, which is for the Storyteller only.",
    scope: "world",
    config: true,
    default: "all",
    type: String,
    choices: {
      "all": "Storyteller and players (players do not see the Coterie board)",
      "gm": "Storyteller only"
    },
    requiresReload: true
  });

  game.settings.register("vampire-the-requiem-2e", "storytellerScreenRules", {
    name: "Storyteller Screen: rule text file",
    hint: "The written rules are not part of this system. Pick your own rule text file here: the “storyteller-screen-rules.json” written by the Storyteller Screen app (“Export rule text for Foundry”), uploaded wherever you keep your private files. Left empty, the screen shows only the system's Conditions, weapons and armor, and your Coterie.",
    scope: "world",
    config: true,
    default: "",
    type: String,
    filePicker: "text",
    onChange: () => StorytellerScreen.reload({ rules: true })
  });

  game.settings.register("vampire-the-requiem-2e", "storytellerScreenPdf", {
    name: "Storyteller Screen: your rulebook (optional)",
    hint: "Pick your own PDF of the rulebook, and the page references on the screen (“Rulebook p. 172”) become links that open it at that page in a new tab.",
    scope: "world",
    config: true,
    default: "",
    type: String,
    filePicker: "text",
    onChange: () => StorytellerScreen.reload()
  });

  /** Not visible */

  // The characters on the Storyteller Screen's Coterie board (Actor ids).
  game.settings.register("vampire-the-requiem-2e", "storytellerScreenCoterie", {
    name: "Storyteller Screen: the coterie",
    scope: "world",
    config: false,
    type: Array,
    default: [],
    onChange: () => StorytellerScreen.reload()
  });

  // What each user had open on the Storyteller Screen: board, theme, pins, recent, folds, dice.
  game.settings.register("vampire-the-requiem-2e", "storytellerScreenState", {
    name: "Storyteller Screen: what was open",
    scope: "client",
    config: false,
    type: Object,
    default: {}
  });

  /**
 * Track the system version upon which point a migration was last applied
 */
  game.settings.register("vampire-the-requiem-2e", "systemMigrationVersion", {
    name: "System Migration Version",
    scope: "world",
    config: false,
    type: String,
    default: ""
  });

  game.settings.register('vampire-the-requiem-2e', 'tokenHealthColorHealthy', {
    name: 'Token health color (healthy)',
    scope: 'client',
    config: false,
    type: String,
    default: '#000000',
    onChange: value => {
    }
  });

  game.settings.register('vampire-the-requiem-2e', 'tokenHealthColorBashing', {
    name: 'Token health color (bashing)',
    scope: 'client',
    config: false,
    type: String,
    default: '#eaba0a',
    onChange: value => {
    }
  });

  game.settings.register('vampire-the-requiem-2e', 'tokenHealthColorLethal', {
    name: 'Token health color (lethal)',
    scope: 'client',
    config: false,
    type: String,
    default: '#d37313',
    onChange: value => {
    }
  });

  game.settings.register('vampire-the-requiem-2e', 'tokenHealthColorAggravated', {
    name: 'Token health color (aggravated)',
    scope: 'client',
    config: false,
    type: String,
    default: '#a52525',
    onChange: value => {
    }
  });

  // Define a settings submenu which handles advanced configuration needs
  game.settings.registerMenu("vampire-the-requiem-2e", "TokenHealthColorSettingsMenu", {
    name: "Token health color settings",
    label: "Token health color settings",
    hint: "Change the colors for the various damage types on token resource 'health' bars.",
    icon: "fas fa-bars",               // A Font Awesome icon used in the submenu button
    type: TokenHealthColorSettingsDialogue,   // A FormApplication subclass which should be created
    restricted: false                   // Restrict this submenu to gamemaster only?
  });

  game.settings.register('vampire-the-requiem-2e', 'tokenBarDamageValue', {
    name: 'Token bar damage',
    scope: 'client',
    config: false,
    type: Number,
    default: 1,
  });

  game.settings.register('vampire-the-requiem-2e', 'tokenBarDamageType', {
    name: 'Token bar damage type',
    scope: 'client',
    config: false,
    type: String,
    default: "bashing",
  });

  game.settings.register("vampire-the-requiem-2e", "showTokenBarConditions", {
    name: "Show conditions for selected tokens",
    scope: "client",
    default: false,
    type: Boolean
  });

  game.settings.register("vampire-the-requiem-2e", "showTokenBarTilts", {
    name: "Show tilts for selected tokens",
    scope: "client",
    default: false,
    type: Boolean
  });
};
