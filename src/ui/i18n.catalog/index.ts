// i18n source catalog barrel. Assembles the authoritative English `en` object from
// the per-domain modules and exports the catalog public surface + the key-shape types
// (Leaves, EnTranslations, TranslationKey, ...). This file was src/ui/i18n.en.ts before
// the i18n.catalog domain split; importers resolve './i18n.catalog' to this index.

import { ITEM_SETS } from '../../sim/data';
import { worldEntityText as worldNames } from '../world_entity_i18n';
import { abilityStrings, classAbilityNames } from './abilities';
import { apiErrorStrings } from './api_error';
import { bossJournalStrings } from './boss_journal';
import { clueStrings } from './clues';
import { dungeonGuideStrings } from './dungeon_guides';
import { editorStrings } from './editor';
import { gameStrings } from './game';
import { guideStrings } from './guide';
import { hudStrings } from './hud';
import { hudChromeStrings } from './hud_chrome';
import { itemNames, itemStrings } from './items';
import { mergeEntities, mergeExtra, mergeStrings } from './merge';
import { questStrings } from './quests';
import { referralCardStrings } from './referral_cards';
import { seasonalStrings } from './seasonal';
import { shellStrings } from './shell';

export { abilityStrings, classAbilityNames } from './abilities';
export { apiErrorStrings } from './api_error';
export { bossJournalStrings } from './boss_journal';
export { clueStrings } from './clues';
export { dungeonGuideStrings } from './dungeon_guides';
export { editorStrings } from './editor';
export {
  gameStrings,
  gameStringsDeDE,
  gameStringsEnCA,
  gameStringsEs,
  gameStringsEsES,
  gameStringsFrCA,
  gameStringsFrFR,
  gameStringsItIT,
  gameStringsJaJP,
  gameStringsKoKR,
  gameStringsPtBR,
  gameStringsRuRU,
  gameStringsZhCN,
  gameStringsZhTW,
} from './game';
export { guideStrings } from './guide';
export { hudStrings } from './hud';
export { hudChromeStrings } from './hud_chrome';
export { itemNames, itemStrings } from './items';
export { mergeEntities, mergeExtra, mergeStrings } from './merge';
export { questStrings } from './quests';
export { seasonalStrings } from './seasonal';
// Re-export the catalog public surface (every name the old i18n.en.ts exported).
export { shellStrings } from './shell';

/** English entity text per item set: the set `name` plus one `bonus<pieces>`
 *  leaf for every tier the set actually authored. Keyed by the tier's PIECE
 *  COUNT rather than a fixed bonus2/bonus3/bonus4 triple, so a family with a
 *  different breakpoint (the WARFARE sets' 2/4/7) mints its own keys instead of
 *  silently reusing the 4-piece one. See ItemSetBonusField in entity_i18n.ts,
 *  which resolves the same field back to its count. */
type ItemSetEntityText = Record<string, { name: string } & Record<string, string>>;

const itemSetEntityText: ItemSetEntityText = Object.fromEntries(
  Object.values(ITEM_SETS)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((set) => {
      // Only tiers the set actually has: the leveling haste kits carry a single
      // 3-piece tier, so emitting a bonus2 row would bake in an id-fallback string.
      const bonuses: Record<string, string> = {};
      for (const bonus of [...set.bonuses].sort((a, b) => a.pieces - b.pieces)) {
        bonuses[`bonus${bonus.pieces}`] = bonus.text;
      }
      return [set.id, { name: set.name, ...bonuses }];
    }),
);

type Prev = [never, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
type Join<K, P> = K extends string | number
  ? P extends string | number
    ? `${K}${'' extends P ? '' : '.'}${P}`
    : never
  : never;

export type Leaves<T, D extends number = 5> = [D] extends [never]
  ? never
  : T extends object
    ? { [K in keyof T]-?: Join<K, Leaves<T[K], Prev[D]>> }[keyof T]
    : '';

export const en = {
  referralCards: referralCardStrings,
  meta: { builtOn: 'Built {date}' },
  realmTypes: { normal: 'Normal', pvp: 'PvP', rp: 'RP', rpPvp: 'RP-PvP' },
  devCommand: {
    dialogLabel: 'Developer Command Center',
    kicker: 'Development tools',
    title: 'Command Center',
    subtitle: 'Authoritative test controls for the active world.',
    closeAria: 'Close developer commands',
    categoryNavAria: 'Developer command categories',
    categories: {
      player: 'Player',
      spawns: 'Spawns',
      inventory: 'Inventory',
      progress: 'Progress',
      travel: 'Travel',
      scenarios: 'Scenarios',
    },
    filterLabel: 'Filter commands',
    filterPlaceholder: 'Search this category',
    noMatches: 'No matching commands.',
    itemSearchPlaceholder: 'Search by name or id',
    itemResultsAria: 'Matching items',
    itemNoMatches: 'No items match.',
    itemMore: 'Showing {shown} of {total}. Keep typing to narrow.',
    itemChosen: 'Selected: {name}',
    itemUnknown: 'No item has that id.',
    itemHeroicTag: 'Heroic',
    kitCurrentSpec: 'Current spec',
    serverRequirement: 'Server cheats still require ALLOW_DEV_COMMANDS=1.',
    invalidValues: 'Choose valid values before running this command.',
    sent: 'Sent: {command}',
    run: 'Run',
    fields: {
      level: 'Level',
      mob: 'Mob',
      count: 'Count',
      item: 'Item',
      gold: 'Gold',
      quest: 'Quest',
      profession: 'Profession',
      amount: 'Amount',
      x: 'X',
      z: 'Z',
      dungeon: 'Dungeon',
      town: 'Town',
      difficulty: 'Difficulty',
      name: 'Name',
      spec: 'Spec',
      // Blank means every planted bed, which is what the farmgrow command
      // itself does without an argument; the action description says so.
      bed: 'Bed id (optional)',
    },
    difficulty: { normal: 'Normal', heroic: 'Heroic' },
    actions: {
      heal: { label: 'Restore health', description: 'Fill the health pool.' },
      resource: {
        label: 'Restore resource',
        description: 'Fill mana, rage, or energy.',
      },
      cooldowns: {
        label: 'Clear cooldowns',
        description: 'Reset ability, GCD, and potion timers.',
      },
      god: {
        label: 'Toggle god mode',
        description: 'Toggle invulnerability and boosted damage.',
      },
      revive: {
        label: 'Revive',
        description: 'Revive through the normal resurrection path.',
      },
      kill: { label: 'Kill player', description: 'Test death, ghost, and corpse flows.' },
      combatreset: {
        label: 'Reset combat',
        description: 'Clear combat state and hostile threat.',
      },
      level: { label: 'Set level', description: 'Set the current character level.' },
      spawn: { label: 'Spawn mob', description: 'Create a concrete mob near the player.' },
      killtarget: { label: 'Kill target', description: 'Kill the selected living mob.' },
      despawntarget: {
        label: 'Despawn target',
        description: 'Remove a selected mob created by this tool.',
      },
      despawnall: {
        label: 'Clear my spawns',
        description: 'Remove every mob spawned by this developer.',
      },
      give: { label: 'Give item', description: 'Add an item to the player inventory.' },
      kit: {
        label: 'Equip fresh-20 kit',
        description: 'Wear the pre-Sanctum level-20 preset for a spec, bags first. Gear only.',
      },
      biskit: {
        label: 'Equip BIS-20 kit',
        description:
          'Wear the strongest complete raid-parse loadout observed for a spec. Gear only.',
      },
      gold: { label: 'Add gold', description: 'Add gold to the current purse.' },
      quest: { label: 'Complete quest', description: 'Complete a specific quest by id.' },
      quests: {
        label: 'Complete active quests',
        description: 'Complete every quest in the current log.',
      },
      attune: {
        label: 'Unlock attunements',
        description: 'Mark all attunement requirements complete.',
      },
      gather: {
        label: 'Grant gathering skill',
        description: 'Increase a gathering profession.',
      },
      farmgrow: {
        label: 'Ripen crops',
        description:
          'Bring your planted crop beds to their ready time, or one bed by id. Nothing else changes: the outcome was rolled when you planted.',
      },
      teleport: { label: 'Teleport', description: 'Move to exact world coordinates.' },
      town: { label: 'Town hub', description: 'Teleport to a town hub by name.' },
      dungeon: {
        label: 'Enter dungeon',
        description: 'Enter a dungeon with dev gate bypass.',
      },
      raid: { label: 'Enter raid', description: 'Enter the Nythraxis arena directly.' },
      raidreset: {
        label: 'Reset raid lockout',
        description: 'Clear the current raid lockouts.',
      },
      bot: {
        label: 'Spawn social bot',
        description: 'Create a whisperable stationary player.',
      },
      lfgqueue: {
        label: 'Seed finder queue',
        description: 'Create a Dungeon Finder queue scenario.',
      },
      lfgraid: { label: 'Seed raid finder', description: 'Create a raid finder scenario.' },
      lfgboard: {
        label: 'Seed listing board',
        description: 'Create a premade listing scenario.',
      },
      hillwarn: {
        label: 'Hill countdown',
        description: 'Announce a hill now; it rises after the full warning.',
      },
      hillnow: { label: 'Raise hill now', description: 'Raise a hill at once and stand on it.' },
      hillrise: {
        label: 'Skip hill countdown',
        description: 'Raise the announced hill right away.',
      },
      hillend: { label: 'End hill', description: 'Make the current hill fall now.' },
    },
  },
  game: gameStrings,
  hudChrome: hudChromeStrings,
  // Rare gather events (Professions 2.0): the zone-broadcast lines
  // rendered from the id-based gatherRareEvent SimEvent; {finder} is the
  // harvester's player name and splices verbatim.
  gatherEvent: {
    pristineVein: '{finder} struck a pristine vein!',
    ancientHeartwood: '{finder} felled an ancient heartwood!',
    moonlitBloom: '{finder} discovered a moonlit bloom!',
    goldenHarvest: '{finder} reaped a golden harvest!',
  },
  apiError: apiErrorStrings,
  // Clue Scroll hunt titles and per-step riddles (src/ui/i18n.catalog/clues.ts).
  clues: clueStrings,
  // Seasonal events: names, trick-or-treat lines, tricks (src/ui/i18n.catalog/seasonal.ts).
  seasonal: seasonalStrings,
  // The dungeon lore guides' lines and dialog (src/ui/i18n.catalog/dungeon_guides.ts).
  dungeonGuide: dungeonGuideStrings,
  // The five-player dungeon boss guides (src/ui/i18n.catalog/boss_journal.ts).
  bossJournal: bossJournalStrings,
  guide: guideStrings,
  editor: editorStrings,
  // Cosmetic skin-select event overlay. Rarity names reuse itemUi.quality.*.
  skinEvent: {
    title: 'Cosmetic Cache',
    subtitle: 'You unlocked a {rank} reward — choose any skin at or below it.',
    optionAria: '{rank} skin {index}',
    locked: 'Locked',
    lockedHint: 'Requires a {rank} roll',
    unavailable: 'Coming soon',
    rolled: 'You rolled {rank}',
    previewHint: 'Drag to rotate',
    lockIn: 'Lock In',
    close: 'Close',
    unlocked: 'Cosmetic unlocked!',
    unequip: 'Unequip',
    previewOnly: 'Preview only — full unlock coming soon',
    // Combat Mech chroma names (skin-select preview).
    mech: {
      amber_crimson: 'Amber Crimson',
      crimson_amber: 'Crimson Amber',
      cyan_magenta: 'Cyan Magenta',
      magenta_cyan: 'Magenta Cyan',
      orange_steel: 'Orange Steel',
      steel_orange: 'Steel Orange',
      forest_pink: 'Forest Pink',
      pink_forest: 'Pink Forest',
      amethyst_silver: 'Amethyst Silver',
      ivory_copper: 'Ivory Copper',
      onyx_gold: 'Onyx Gold',
      imperial_crimson: 'Imperial Crimson',
      imperial_gold: 'Imperial Gold',
      vanguard_azure: 'Vanguard Azure',
      vanguard_chrome: 'Vanguard Chrome',
    },
  },
  nav: {
    home: 'Home',
    play: 'Play',
    stats: 'Statistics',
    about: 'About',
    highscores: 'High Scores',
    wiki: 'Wiki',
    news: 'News',
    download: 'Download',
    loginRegister: 'Login/Register',
    account: 'Account',
    logout: 'Logout',
    donate: 'Donate',
  },
  stats: {
    title: 'World Status',
    accountsCreated: 'Players',
    charactersCreated: 'Characters Created',
    playersOnline: 'Players Online',
    realmName: 'World Name',
  },
  footer: {
    copyright: '2026 World of ClaudeCraft',
    githubLink: 'https://github.com/levy-street/world-of-claudecraft',
    githubLabel: 'Open Source Project',
    whitepaper: 'Whitepaper',
    terms: 'Terms of Service',
    privacy: 'Privacy Policy',
    discordLabel: 'Join the Discord',
    // Studio name on the footer link to levystreet.com; a brand, kept verbatim in every locale.
    levyStreet: 'Levy Street',
    // Footer row linking the player guides (the /mmorpgs, /games-like and /browser
    // pages served beside the game). English page titles; the pages are English-only.
    guidesLabel: 'Player guides',
    guideFree: 'Free MMORPGs',
    guideGamesLikeWow: 'Games like WoW',
    guideBest: 'Best MMORPGs',
    guideNew: 'New MMORPGs',
    guideBrowser: 'Browser MMORPGs',
    guideGamesLikeDiablo: 'Games like Diablo',
  },
  settings: {
    languageLoading: 'Loading language...',
    languageLoadFailed: 'Could not load that language. Keeping your current language.',
    languageLoadUnavailable: 'That language is not available.',
  },
  highscores: {
    title: 'High Scores Leaderboard',
    desc: "Track the world's greatest champions and compare your progress.",
  },
  wiki: {
    title: 'Game Wiki & Guide',
    desc: 'Discover the secrets of the realm, class guides, and strategies.',
    cta: 'Browse the Wiki',
  },
  news: {
    title: 'News & Updates',
    desc: 'Read the latest patch notes, events, and community updates.',
    loading: 'Loading the latest updates…',
    error: "Couldn't load updates. Please try again later.",
    empty: 'No updates yet — check back soon.',
    prerelease: 'Pre-release',
    viewOnGithub: 'View on GitHub',
    new: 'New',
    viewAll: 'View all updates on GitHub',
  },
  download: {
    title: 'Download the desktop app',
    desc: 'Play on Windows, macOS, or Linux with the same account and characters.',
    macCta: 'Download for macOS',
    windowsCta: 'Download for Windows',
    linuxCta: 'Download for Linux',
    linuxHint: 'AppImage: make it executable, then run it. No install needed.',
    windowsPending: 'Windows build pending.',
  },
  comingSoon: {
    placeholder: 'Coming Soon...',
    featureComingSoon: 'This feature is coming soon to the world.',
  },
  mode: {
    onlineTitle: 'Play Online',
    onlineDesc:
      "Log in to the world. Your characters live on the server and you share the world with everyone else who's on.",
    onlineAria: 'Play Online: log in to the persistent shared world',
    offlineTitle: 'Play Offline',
    offlineDesc:
      'Instant single-player world in your browser. Nothing is saved: perfect for a quick brawl or testing.',
    offlineAria: 'Play Offline: start an instant local single-player session',
    tipTitle: 'TIP:',
    tipText: 'Game running slowly? Try disabling your ad blocker for this site.',
    serverOnline: 'Online',
    serverOffline: 'Offline',
    play: 'Play',
    playAria: 'Play World of ClaudeCraft',
    // The Play button while a first visit's game client downloads, then boots.
    playLoading: 'Loading',
    playStarting: 'Starting',
    serverLabel: 'Choose your world',
    serverAria: 'Select world: Online or Offline',
    serverOfflineSub: 'Instant local world',
  },
  auth: {
    enterRealm: 'Enter the World',
    username: 'Username',
    usernameError: 'Please enter your username.',
    usernamePlaceholder: 'Enter username',
    password: 'Password',
    passwordError: 'Please enter your password.',
    passwordPlaceholder: 'Enter password',
    email: 'Email',
    emailPlaceholder: 'you@example.com',
    emailError: 'Please enter a valid email address.',
    marketingOptIn: 'Email me game news and updates (optional)',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    logIn: 'Log In',
    createAccount: 'Create Account',
    back: 'Back',
    realmList: 'World List',
    loadingRealms: 'Loading worlds...',
    changeRealm: 'Change World',
    realm: 'World',
    newCharacter: 'New Character',
    appearance: 'Appearance',
    // The launcher turntable's loading placeholder (src/ui/preview_loading_silhouette.ts):
    // its status text while the 3D character is still loading.
    modelLoading: 'Loading character...',
    // The phone creator's one-time gesture hint beside the 3D model
    // (src/ui/preview_touch_hint.ts): two fingers spreading apart zoom the camera in.
    previewPinchHint: 'Pinch to zoom',
    // Modular character customization (every class): the body is composed
    // from parts, so these pick the parts and recolour skin/hair.
    customize: 'Customize',
    body: 'Body',
    genderMale: 'Male',
    genderFemale: 'Female',
    // The body pick as players see it: a body type, never a gender label.
    bodyTypeA: 'Type A',
    bodyTypeB: 'Type B',
    // WOC modular-head variants (src/render/characters/woc_head_catalog.ts
    // builds these keys as auth.wocHead.<slot>.<id>).
    wocHead: {
      hair: {
        swept: 'Swept',
        long: 'Long',
        mohawk: 'Mohawk',
        quiff: 'Cropped Quiff',
        undercut: 'Undercut',
        topknot: 'Topknot',
        shoulder: 'Shoulder Length',
        bald: 'Bald',
        waves: 'Waves',
        ponytail: 'High Ponytail',
        braid: 'Braid',
        bob: 'Bob',
        crown: 'Braided Crown',
        twins: 'Twin Braids',
        curls: 'Curly Updo',
      },
      beard: {
        none: 'Clean Shaven',
        moustache: 'Moustache',
        handlebar: 'Handlebar',
        goatee: 'Goatee',
        chin: 'Chin Beard',
        boxed: 'Boxed Beard',
        long: 'Long Beard',
        chops: 'Mutton Chops',
        chinstrap: 'Chinstrap',
      },
      nose: {
        default: 'Classic',
        broad: 'Broad',
        aquiline: 'Aquiline',
        button: 'Button',
        soft: 'Soft',
      },
      mouth: {
        default: 'Classic',
        full: 'Full',
        smirk: 'Smirk',
        relaxed: 'Relaxed',
        cupids_bow: "Cupid's Bow",
        narrow: 'Narrow',
        thin: 'Thin',
        rounded: 'Rounded',
      },
      brows: {
        default: 'Classic',
        slim: 'Slim',
        arched: 'Arched',
        soft: 'Soft',
        straight: 'Straight',
        relaxed: 'Relaxed',
        soft_arch: 'Soft Arch',
        rounded: 'Rounded',
      },
      ears: {
        default: 'Classic',
        large: 'Large',
        pointed: 'Pointed',
        round: 'Round',
      },
      eyes: {
        default: 'Classic',
        almond: 'Almond',
        hooded: 'Hooded',
      },
    },
    // The WOC face builder (src/ui/woc_head_builder.ts): its category menu,
    // section and slider labels, piercing presets and swatch names.
    wocBuilder: {
      cat: {
        bodyType: 'Body Type',
        skinTone: 'Skin Tone',
        face: 'Face',
        eyesBrows: 'Eyes and Brows',
        eyeColor: 'Eye Color',
        hairstyle: 'Hairstyle',
        facialHair: 'Facial Hair',
        hairColor: 'Hair Color',
        browColor: 'Eyebrow Color',
        piercings: 'Piercings',
      },
      section: {
        hair: 'Hairstyle',
        nose: 'Nose',
        mouth: 'Lips',
        brows: 'Brow Shape',
        ears: 'Ears',
        eyes: 'Eye Shape',
      },
      slider: {
        eyeSpacing: 'Eye Spacing',
        eyeSize: 'Eye Size',
        eyeTilt: 'Eye Tilt',
        browHeight: 'Brow Height',
        chinWidth: 'Chin Width',
        bodyScale: 'Body Size',
      },
      // The letter on each body-type tile. Decorative (the tile's label names
      // the type), and kept a Latin letter in every locale, like "Type A".
      bodyGlyph: {
        a: 'A',
        b: 'B',
      },
      piercing: {
        none: 'None',
        lobes: 'Lobes',
        ears: 'Full Ears',
        brow: 'Brow',
        nose: 'Nostril',
        septum: 'Septum',
        lip: 'Lip',
        full: 'Full Set',
      },
      skin: {
        porcelain: 'Porcelain',
        ivory: 'Ivory',
        rose: 'Rose',
        peach: 'Peach',
        fair: 'Fair',
        beige: 'Beige',
        sand: 'Sand',
        honey: 'Honey',
        olive: 'Olive',
        caramel: 'Caramel',
        tan: 'Tan',
        bronze: 'Bronze',
        chestnut: 'Chestnut',
        umber: 'Umber',
        mahogany: 'Mahogany',
        ebony: 'Ebony',
      },
      eye: {
        brown: 'Brown',
        darkBrown: 'Dark Brown',
        hazel: 'Hazel',
        amber: 'Amber',
        green: 'Green',
        teal: 'Teal',
        blue: 'Blue',
        paleBlue: 'Pale Blue',
        grey: 'Grey',
        violet: 'Violet',
      },
      hairColor: {
        platinum: 'Platinum',
        blonde: 'Blonde',
        golden: 'Golden',
        copper: 'Copper',
        red: 'Red',
        auburn: 'Auburn',
        lightBrown: 'Light Brown',
        brown: 'Brown',
        darkBrown: 'Dark Brown',
        black: 'Black',
        silver: 'Silver',
        white: 'White',
      },
      matchHair: 'Match Hair',
      resetDefault: 'Reset to Default',
      customColorAria: 'Pick a custom color',
      customSkinAria: 'Pick a custom skin tone',
    },
    hair: 'Hair',
    brows: 'Eyebrows',
    skinTone: 'Skin Tone',
    hairColor: 'Hair Color',
    lightness: 'Light / Dark',
    colorWheelAria: '{label} color wheel: drag to pick hue and saturation',
    lightnessAria: '{label} lightness',
    // Each colour row is a strip of preset swatches plus this one, which opens
    // the hue wheel for a colour no preset covers.
    customColor: 'Custom',
    // A preset swatch shows a colour and carries no text, so this is its
    // accessible name. Parameterised rather than one string per shade: colour
    // names do not survive translation cleanly and there are dozens of them.
    colorPresetAria: '{label} preset {n}',
    beard: 'Beard',
    // Face shaping. The six sliders each drive a PAIR of morph targets
    // (nose_up / nose_dn); the mouth is a crease in the face rather than a
    // separate part, so its variants are exclusive presets.
    face: 'Face',
    faceNose: 'Nose',
    faceEyes: 'Eye Size',
    faceJaw: 'Jaw',
    faceBrow: 'Brow',
    faceCheeks: 'Cheeks',
    faceChin: 'Chin',
    bodyShoulders: 'Shoulders',
    bodyChest: 'Chest',
    bodyHips: 'Hips',
    bodyHands: 'Hand Size',
    bodyElbows: 'Elbows',
    bodyKnees: 'Knees',
    bodyFeet: 'Feet',
    mouth: 'Mouth',
    mouthNeutral: 'Neutral',
    mouthLips: 'Full lips',
    mouthSmile: 'Smile',
    mouthFrown: 'Frown',
    mouthWide: 'Wide',
    mouthPout: 'Pout',
    mouthGrin: 'Grin',
    mouthOpen: 'Open',
    mouthAwe: 'Awe',
    // Ears and eyes became their own parts, so they can be swapped and
    // scaled; the smirk left the base mesh and became a slider.
    faceEars: 'Ears',
    faceSmirk: 'Smirk',
    eyeShape: 'Eye Shape',
    eyeColor: 'Eye Color',
    earShape: 'Ear Shape',
    lashes: 'Eyelashes',
    lashesOn: 'On',
    lashesOff: 'Off',
    lashColor: 'Eyelash Color',
    // The outfit colorway row: a strip of dye swatches for the worn armour
    // set. `classic` is the atlas as authored.
    outfit: 'Outfit Color',
    outfitClassic: 'Classic',
    outfitCrimson: 'Crimson',
    outfitEmber: 'Ember',
    outfitGold: 'Gold',
    outfitForest: 'Forest',
    outfitEmerald: 'Emerald',
    outfitTeal: 'Teal',
    outfitAzure: 'Azure',
    outfitRoyal: 'Royal Blue',
    outfitViolet: 'Violet',
    outfitMagenta: 'Magenta',
    outfitRose: 'Rose',
    outfitOnyx: 'Onyx',
    outfitIvory: 'Ivory',
    outfitGilded: 'Gilded',
    outfitBonewrought: 'Bonewrought',
    outfitObsidian: 'Obsidian',
    outfitVerdigris: 'Verdigris',
    outfitBloodforged: 'Bloodforged',
    // Makeup. Each row is a strip of colour swatches whose first entry is OFF,
    // so these names are the accessible label for a chip that shows a colour
    // rather than text.
    lipstick: 'Lipstick',
    blush: 'Blush',
    eyeshadow: 'Eyeshadow',
    makeupNone: 'None',
    shadeRose: 'Rose',
    shadeCoral: 'Coral',
    shadeRuby: 'Ruby',
    shadeBerry: 'Berry',
    shadePlum: 'Plum',
    shadeNude: 'Nude',
    shadePeach: 'Peach',
    shadeWarm: 'Warm',
    shadeMauve: 'Mauve',
    shadeSmoke: 'Smoke',
    shadeBronze: 'Bronze',
    shadeTeal: 'Teal',
    // Rolls everything EXCEPT the body, which the player has just chosen.
    randomize: 'Randomize Look',
    randomizeShort: 'Random',
    // Not part of the character: it shows the same character wearing the set's
    // helmet, so the face they are picking can be checked against it.
    helmPreview: 'Show Helmet',
    // The customizer's fourth category tab: the finishing pass (makeup,
    // jewellery, helm preview) rather than a body part. Body / Face / Hair
    // reuse the keys above.
    style: 'Style',
    // Restores the default look for the chosen body; the counterpart to
    // randomize above, and like it, it keeps the body selection.
    resetLook: 'Reset Look',
    resetShort: 'Reset',
    // The customizer's Share tab: every changeable feature serialized as a
    // named value in one line (the design code), exported and imported there.
    // The face builder uses the same word for its footer toggle button and as
    // the title of the Share page it opens (the face code), so keep it a verb
    // that reads on a button.
    shareTab: 'Share',
    designCode: 'Design code',
    designCodeHint:
      'Copy this code to save or share this look. Paste a code here and import it to load one.',
    copyCode: 'Copy code',
    importCode: 'Import',
    designCodeCopied: 'Design code copied.',
    designCodeCopyManual:
      'Automatic copy is blocked here. The code is selected, copy it with your keyboard.',
    designCodeImported: 'Design imported.',
    designCodeImportedPartial: 'Design imported. Values this version does not know were skipped.',
    designCodeErrEmpty: 'Paste a design code first.',
    designCodeErrHeader: 'That does not look like a design code.',
    designCodeErrVersion: 'That design code comes from a newer game version.',
    designCodeErrMalformed: 'That design code is damaged. Copy the whole code and try again.',
    browFlat: 'Flat',
    browArched: 'Arched',
    browThin: 'Thin',
    browBushy: 'Bushy',
    browWorried: 'Worried',
    browSharp: 'Sharp',
    browRound: 'Round',
    eyeRound: 'Round',
    eyeAlmond: 'Almond',
    eyeNarrow: 'Narrow',
    eyeWide: 'Wide',
    eyeSharp: 'Sharp',
    eyeDroopy: 'Droopy',
    eyeSleepy: 'Sleepy',
    eyeWideset: 'Wide-set',
    eyeCat: 'Cat',
    eyeDoe: 'Doe',
    earRound: 'Round',
    earPointed: 'Pointed',
    earSmall: 'Small',
    earWide: 'Wide',
    hairBald: 'Bald',
    hairBuzz: 'Buzz Cut',
    hairCrew: 'Clipper Cut',
    hairCrewcut: 'Textured Crew Cut',
    hairPixie: 'Pixie Cut',
    hairSweptpixie: 'Swept Pixie',
    hairQuiff: 'Brushed-Up Quiff',
    hairSidepart: 'Classic Side Part',
    hairMessy: 'Messy Short Spikes',
    hairCurlycap: 'Short Curly Cap',
    hairPompadour: 'Short Pompadour',
    hairSweptback: 'Medium Swept-Back',
    hairFauxhawk: 'Faux Hawk',
    hairMohawk: 'Full Mohawk',
    hairTopknot: 'Top Knot',
    hairWarriorbraid: 'Warrior Braid',
    hairHighbun: 'High Bun',
    hairLowbun: 'Low Bun',
    hairBraidcrown: 'Braided Crown',
    hairAfro: 'Rounded Afro',
    hairCurlyafro: 'Curly Afro',
    hairChinbob: 'Chin-Length Bob',
    hairBluntbangs: 'Blunt Bangs Bob',
    hairWavybob: 'Wavy Bob',
    hairAsymbob: 'Asymmetric Bob',
    hairCurtains: 'Curtain Middle Part',
    hairHighpony: 'High Ponytail',
    hairSidepony: 'Side Ponytail',
    hairHalfbun: 'Half-Up Bun',
    hairLayered: 'Shoulder-Length Layered',
    hairCurls: 'Loose Curls',
    hairLongwavy: 'Long Wavy',
    hairLongcenterpart: 'Long Center Part',
    hairLongpart: 'Long Straight Centre Part',
    hairMullet: 'Chunky Mullet',
    hairTwinbraids: 'Twin Braids',
    hairLowpony: 'Low Ponytail',
    hairFantasybraid: 'Fantasy Braid',
    beardNone: 'None',
    beardStubble: 'Stubble',
    beardScruff: 'Scruff',
    beardMutton: 'Mutton Chops',
    beardGoatee: 'Goatee',
    beardChinpuff: 'Chin Puff',
    beardStache: 'Moustache',
    beardHorseshoe: 'Horseshoe',
    beardShortbox: 'Boxed',
    beardFull: 'Full',
    beardVikingb: 'Braided',
    beardWizard: 'Wizard',
    beardStubbleBeard: 'Heavy Stubble',
    browNone: 'None',
    browSoft: 'Soft',
    browThick: 'Thick',
    browAngled: 'Angled',
    // "Piercings", not "Earrings": the set includes a nose ring, and the
    // fantasy sets carry face piercings too (see the note below).
    earrings: 'Piercings',
    jewelMaterial: 'Jewellery Material',
    jewelDefault: 'As Forged',
    jewelGold: 'Gold',
    jewelSilver: 'Silver',
    jewelBone: 'Bone',
    jewelIron: 'Iron',
    jewelCopper: 'Copper',
    jewelBronze: 'Bronze',
    jewelObsidian: 'Obsidian',
    jewelJade: 'Jade',
    jewelAmethyst: 'Amethyst',
    jewelRuby: 'Ruby',
    jewelPearl: 'Pearl',
    jewelTurquoise: 'Turquoise',
    earNone: 'None',
    earStud: 'Stud',
    earHoop: 'Hoop',
    // Fantasy jewellery. The last three sets also carry a face piercing, which
    // is why they are named for the whole look rather than for the earring.
    earBone: 'Bone Charm',
    earBonehoop: 'Bone Ring',
    earMoon: 'Moon Crescent',
    earMoonstar: 'Moonlit Star',
    earRunic: 'Rune Stone',
    earChain: 'Beaded Drop',
    earSeptum: 'Nose Ring',
    earWarden: "Warden's Iron",
    earCuff: 'Cuff',
    earFeather: 'Feather',
    class: 'Class',
    name: 'Name',
    chromaOption: 'Chroma {n}',
    noAccountPrompt: 'New to the world?',
    haveAccountPrompt: 'Already have an account?',
    characters: 'Characters:',
    createCharacter: 'Create Character',
    characterName: 'Character Name',
    characterNamePlaceholder: 'Character name',
    enterWorld: 'Enter World',
    offlineCharacter: 'Offline Character',
    create: 'Create',
    twoFactorLabel: 'Authentication code',
    twoFactorPlaceholder: '6-digit or recovery code',
    twoFactorHint: 'Enter the code from your authenticator app, or one of your recovery codes.',
    recovery: {
      title: 'Add a recovery email',
      body: 'Set an email address so you can recover your account. We only use it to confirm you own this account if you ever need to reset your password.',
      save: 'Save email',
      logOut: 'Log out',
      invalid: 'Please enter a valid email address.',
      failed: 'Could not save your email. Please try again.',
    },
  },
  wallet: {
    label: '$WOC Wallet',
    connect: 'Verify Wallet',
    connectTitle: 'Connect a Solana wallet',
    connectAria: 'Connect a Solana wallet',
    verify: 'Verify Wallet',
    verifyNew: 'Verify New Wallet',
    verifyTitle: 'Choose a wallet and sign once to verify ownership.',
    verifyAria: 'Choose a wallet and sign once to verify ownership',
    verifyAddressAria: 'Sign to verify wallet {address} for your account',
    appConnected: 'App Connected',
    connectApp: 'Connect App',
    connectAppTitle: 'Connect the wallet app on this browser',
    connectAppAria: 'Connect the wallet app on this browser',
    verifying: 'Verifying...',
    verifyingTitle: 'Wallet verification is in progress.',
    switch: 'Switch',
    switchTitle: 'Verify a different wallet',
    switchAria: 'Verify a different wallet',
    unlink: 'Unlink',
    unlinkTitle: 'Remove wallet verification from this account',
    unlinkAria: 'Remove wallet verification from this account',
    // The R11 re-auth prompt (src/ui/wallet_reauth_prompt.ts): changing or
    // removing a linked wallet asks for the account password first.
    reauthTitle: 'Confirm wallet change',
    reauthUnlinkTitle: 'Confirm wallet removal',
    reauthHelp: 'For your security, enter your account password to authorize this change.',
    reauthNoPassword:
      'This account signs in without a password. Set a password in account settings first, then try again.',
    reauthConfirm: 'Confirm',
    reauthCancel: 'Cancel',
    reauthClose: 'Close',
    signOut: 'Disconnect',
    signOutTitle: 'Disconnect the wallet app on this browser',
    signOutAria: 'Disconnect the wallet app on this browser',
    hide: 'Hide',
    hideTitle: 'Hide wallet row on this screen',
    hideAria: 'Hide wallet row on this screen',
    hiddenNotice: 'Wallet row hidden. Re-enable it in-game from Options > Interface.',
    linkedTitle: 'Wallet verified for your account. Click to manage the wallet app.',
    linkedDisconnectedTitle:
      'Wallet remains verified for your account. Reconnect to manage the wallet app.',
    linkedDisconnectedAria:
      'Wallet remains verified for your account. Reconnect to manage the wallet app.',
    linkTitle: 'Click to sign and link this wallet to your account.',
    connectedTitle: 'Connected. Log in to link this wallet to your account.',
    balanceTitle: 'Verified Solana wallet $WOC balance',
    balanceAria: 'Verified Solana wallet balance: {balance}',
    balancePreviewTitle: 'Connected wallet $WOC balance preview',
    balancePreviewAria:
      'Connected wallet balance preview: {balance}. Link the wallet to verify holder flair.',
    balanceAmount: '{amount} $WOC',
    bagConnect: 'Link wallet',
    bagLink: 'Verify wallet',
    bagReconnect: 'Reconnect wallet',
    connected: 'Connected: {address}',
    connectedWithBalance: 'Connected: {balance} - {address}',
    connectedLinked: 'Verified: {address}',
    connectedLinkedWithBalance: 'Verified: {balance} - {address}',
    helpDisconnected:
      'Verify a Solana wallet to enable holder flair and player-card badges. No transaction or SOL required.',
    helpLoginToLink: 'Connected {address}. Log in to link it to your account.',
    helpLoginToLinkWithBalance:
      'Connected {address} with {balance}. Log in to link it to your account.',
    helpReadyToLink:
      'Wallet selected: {address}. Sign once to verify holder flair and player cards.',
    helpReadyToLinkWithBalance:
      'Wallet selected: {address} with {balance}. Sign once to verify holder flair and player cards.',
    helpLinked: 'Holder perks are active. Wallet app connected on this browser.',
    helpLinkedWithBalance: 'Holder perks are active. Wallet app connected on this browser.',
    helpLinkedDisconnected:
      'Holder perks are active. Connect the app when you need to sign or spend.',
    helpLinkedDisconnectedWithBalance:
      'Holder perks are active. Connect the app when you need to sign or spend.',
    extensionHelp:
      'Choose an installed browser wallet, or open Reown AppKit for Phantom, Solflare, Backpack, and more.',
    mobileAppHelp:
      'Choose Phantom or Solflare. Your wallet app will ask for approval. Keep this game open and return to it when finished.',
    seekerAppHelp:
      'Continue with Seed Vault Wallet. Review the connection and verification requests in Seed Vault, then return to the game.',
    standaloneAppHelp:
      'Wallet connections are not available in the Home Screen app yet. Open World of ClaudeCraft in Safari or Chrome to use Phantom or Solflare.',
    openAppTitle: 'Continue in {wallet}',
    openAppHelp:
      'Open {wallet} to review this request. Keep this game tab open while the wallet app is active.',
    openAppButton: 'Open {wallet}',
    manualReturnBrowserHelp:
      'After approval, return to this game tab. If iOS opens another browser, close it and return to the original browser manually.',
    manualReturnStandaloneHelp:
      'After approval, return to World of ClaudeCraft from your Home Screen. If iOS opens a browser, close it and reopen the Home Screen app manually.',
    preparingAppButton: 'Preparing {wallet}...',
    walletAppUnavailable: '{wallet} could not be prepared. Close this window and try again.',
    flowConnect: 'Choose a wallet. Verification continues automatically.',
    flowSign: 'Sign the verification message in your wallet app. No transaction or SOL required.',
    flowVerify: 'Verifying wallet ownership...',
    linkFailed: 'Wallet verification failed.',
    verifyFailed: 'Wallet verification failed.',
    unlinkFailed: 'Could not unlink wallet.',
    browser: {
      eyebrow: 'Desktop wallet authorization',
      title: 'Connect a Solana Wallet',
      linkBody:
        'Choose a wallet extension in this browser. You will sign a verification message, then return to the desktop app.',
      paymentBody:
        'Choose the wallet linked to your account and approve the transaction in this browser.',
      stepUpBody:
        'Choose the wallet linked to your account and sign the $WOC Exchange authorization message. Signing is free and moves no funds.',
      extensionHelp:
        'No compatible wallet extension was found. Install or unlock Phantom, Solflare, or another Solana browser wallet, then retry.',
      safety: 'World of ClaudeCraft never asks for your recovery phrase or private key.',
      continueWith: 'Continue with {wallet}',
      reviewTitle: 'Review in your wallet',
      reviewBody: 'Follow the prompt from {wallet}. Keep this browser page open.',
      completeTitle: 'Wallet authorization complete',
      completeBody: 'You can return to the World of ClaudeCraft desktop app.',
      returnButton: 'Return to desktop app',
      failed: 'Wallet authorization failed or expired. Return to the desktop app and try again.',
      retry: 'Retry',
    },
    holder: '$WOC holder',
    holderTierTitle: '{tier} $WOC holder',
    holderTiers: {
      ember: { name: 'Ember', flavor: 'The spark is lit.' },
      coinbearer: { name: 'Coinbearer', flavor: 'First coin in the war chest.' },
      coppercrest: { name: 'Coppercrest', flavor: 'Coppers stacked, your name spoken.' },
      silverbound: { name: 'Silverbound', flavor: 'Bound in silver, building the bag.' },
      gilded: { name: 'Gilded', flavor: 'Gilded and grinning.' },
      vaultwarden: { name: 'Vaultwarden', flavor: 'Guarding a real vault now: 0.01% of all $WOC.' },
      whale: { name: 'Whale', flavor: 'The deep parts when you swim: 0.1% of supply.' },
      leviathan: { name: 'Leviathan', flavor: 'Markets feel you move: 1% of supply.' },
      tidelord: { name: 'Tidelord', flavor: 'The tide answers your call: 2% of supply.' },
      stormcaller: { name: 'Stormcaller', flavor: 'Storms gather at your name: 3% of supply.' },
      krakencrown: { name: 'Krakencrown', flavor: 'Crowned by the deep: 4% of supply.' },
      titanforged: { name: 'Titanforged', flavor: 'Forged among titans: 5% of supply.' },
      starhoard: { name: 'Starhoard', flavor: 'A hoard that bends starlight: 6% of supply.' },
      voidwarden: { name: 'Voidwarden', flavor: "Keeper at the void's edge: 7% of supply." },
      realmshaper: { name: 'Realmshaper', flavor: 'You reshape the realm: 8% of supply.' },
      worldforger: { name: 'Worldforger', flavor: 'Forging a world of your own: 9% of supply.' },
      worldbearer: {
        name: 'Worldbearer',
        flavor: 'You carry a piece of the world: 10% of supply.',
      },
      sovereign: { name: 'Sovereign', flavor: 'The realm bends the knee: the entire supply.' },
    },
  },
  playerCard: {
    shareButton: 'Share Player Card',
    title: 'Player Card',
    close: 'Close player card',
    loading: 'Forging your card...',
    poseGroup: 'Pose',
    poseHero: 'Hero',
    poseBattle: 'Battle',
    poseVictory: 'Victory',
    referralLinkLabel: 'Your referral link. Anyone who joins through it is credited to you:',
    referralLinkAria: 'Your referral link',
    renderFailed: 'Could not render your card. Try a different pose.',
    renderFailedStatus: 'Card render failed.',
    levelClass: 'Level {level} - {className}',
    topPercent: 'TOP {percent}%',
    realmSubtitle: '{realm} World',
    defaultRealm: 'World of ClaudeCraft',
    brandWordmark: 'WORLD OF CLAUDECRAFT',
    recruited: '{count} recruited',
    footerHandle: '@{handle}',
    footerHandleWithRecruits: '@{handle} - {recruited}',
    footerCta: 'Forge your legend: {siteUrl}',
    arenaStat: 'Arena',
    shareTierBit: ', {tier}-rank $WOC holder',
    shareText:
      "I'm forging my legend in World of ClaudeCraft: Level {level} {className}{tierBit}. Join my world:",
    nativeShareTitle: 'World of ClaudeCraft',
    fileNameFallback: 'player',
    actionShareX: 'Share to X',
    actionCopyReferral: 'Copy Referral Link',
    actionDownload: 'Download',
    actionShareNative: 'Share...',
    statusGenericError: 'Something went wrong.',
    statusStillRendering: 'Card is still rendering.',
    statusPublishing: 'Publishing card...',
    statusPublished: 'Card published. Share your referral link below.',
    statusOpenedXWithImage: 'Opened X. Paste the card image into the post.',
    statusOpenedXWithLink:
      'Opened X with your link. The card image appears after posting from a public domain.',
    statusReferralCopied: 'Referral link copied. Share it anywhere.',
    statusDownloaded: 'Card downloaded.',
    statusShareUnsupported: 'Sharing is not supported on this device.',
  },
  classes: {
    warrior: 'Warrior',
    paladin: 'Paladin',
    hunter: 'Hunter',
    rogue: 'Rogue',
    priest: 'Priest',
    shaman: 'Shaman',
    mage: 'Mage',
    warlock: 'Warlock',
    druid: 'Druid',
    warriorAria: 'Warrior class',
    paladinAria: 'Paladin class',
    hunterAria: 'Hunter class',
    rogueAria: 'Rogue class',
    priestAria: 'Priest class',
    shamanAria: 'Shaman class',
    mageAria: 'Mage class',
    warlockAria: 'Warlock class',
    druidAria: 'Druid class',
  },
  controls: {
    title: 'Controls Guide',
    movement: 'Movement',
    moveTurn: 'Move / Turn',
    strafe: 'Strafe Left/Right',
    jump: 'Jump',
    autorun: 'Toggle Autorun',
    combat: 'Combat & Interaction',
    target: 'Target Enemy',
    spells: 'Cast Spells',
    interact: 'Interact / Loot',
    nameplates: 'Toggle Nameplates',
    camera: 'Camera & Mouse',
    rightDrag: 'Right-Drag',
    leftDrag: 'Left-Drag',
    mouseWheel: 'Mouse Wheel',
    mouselook: 'Mouselook',
    orbit: 'Orbit Camera',
    zoom: 'Zoom',
    interfaces: 'Interfaces',
    charPane: 'Character Pane',
    spellbook: 'Spellbook',
    questLog: 'Quest Log',
    worldMap: 'World Map',
    bags: 'Bags Inventory',
    emoteWheel: 'Hold Emote Wheel',
    friends: 'Friends & Guild',
    chat: 'Open Chat',
  },
  // Delve / lockpicking sim-emitted player text. The deterministic core emits these
  // in English; sim_i18n.ts re-localizes them through t() against these keys.
  // Locale overlays are English-filled + marked pending by the i18n build until a
  // translation pass. ENGLISH ONLY here; never add per-locale blocks to this section.
  sim: {
    // Procedural Rift sim-emitted player text (src/sim/rift/runs.ts). Same model
    // as sim.delve below: the sim emits English, sim_i18n.ts re-localizes. The
    // {name} value is the generated floor name (spliced verbatim, like build names).
    rift: {
      allUnstable: 'All rifts are unstable right now. Try again soon.',
      enterFloor: 'You step through the rift into {name}.',
      descendFloor: 'You descend deeper into {name}.',
      stepBack: 'You step back through the rift.',
      pylonLit: 'A rune pylon flares to life ({lit}/{total}).',
      wayDownOpens: 'The way down tears open.',
      exitOpens: 'The rift shudders. A way home tears open behind the fallen.',
      // The Buried Hoard (a treasure map's vault) keeps its own entry and clear lines.
      hoardEnter: 'You climb down into {name}.',
      hoardExitOpens: 'The hoard is yours. Return to the entrance to climb out.',
      hoardStepBack: 'You climb back out through the hoard entrance.',
      hoardNotYours: 'This hoard was dug up by another party.',
      hoardEntrantsFull: 'This hoard has already admitted five adventurers.',
      portalOpens: 'A {tier}-rank rift tears open in {zone}!',
      portalSealed: 'The {tier}-rank rift in {zone} has been sealed.',
      portalCollapses: 'The {tier}-rank rift in {zone} collapses.',
      lootRecoveryNotice:
        "The rift's entrance will hold a while yet: should your party fall, you may still walk back for what you earned.",
      levelGate: 'Only adventurers of level {level} or higher may enter this rift.',
      deadEntry: 'You cannot enter a rift while dead.',
      deadEntryCombat:
        'Your party is still in combat. The dead may re-enter once the fighting stops.',
      iceGoalLit: 'The frost sigil blazes. The way stirs.',
      socketsShut: 'The sockets grind shut. The way stirs.',
      seqProgress: 'The runes answer in turn ({step}/{total}).',
      seqReset: 'The runes go dark. Begin again.',
      gateOpen: 'The gate grinds open.',
      orbSealed: 'The orb is sealed by the ritual below.',
      orbWakes: "The pentagram's flame gutters out. Something wakes on the altar.",
      orbOpensGate: 'The Blood Orb flares. The gates of the temple grind open.',
      alreadyCleared: 'This rift has already been cleared by {names}.',
      raceLost: 'The rift has already been cleared by {names}. Your run ends.',
      raceWorldWin: '{names} won the {tier}-rank Rift race in {seconds}s!',
      raceWinBanner: 'Rift Race Won - {seconds}s',
      raceLostBanner: 'Rift Already Cleared',
      forgeUpgraded: 'Rift upgrade completed for {name}.',
      forgeEnchanted: 'Rift enchant completed for {name}.',
      forgeSocketed: 'Rift gem socketed for {name}.',
      forgeGemReplaced: 'Rift gem replaced for {name}: {gem} destroyed.',
      // Boss lethal death-zone detonation log lines (src/sim/mob/locomotion.ts).
      // Each fires at the moment a telegraphed zone expires. Emitted in English
      // by the sim; re-localized via the sim.rift.detonate* rules in sim_i18n.ts.
      detonateGlacialGrave: 'Glacial Grave detonates!',
      detonateAbsoluteZero: 'Absolute Zero erupts!',
      detonateMagmaWell: 'Magma Well erupts!',
      detonateCoreMeltdown: 'Core Meltdown detonates!',
      detonateVenomPool: 'Venom Pool erupts!',
      detonateBroodmothersMark: "Broodmother's Mark detonates!",
      detonateSoulGrave: 'Soul Grave detonates!',
      detonateDeathSentence: 'Death Sentence falls!',
      detonateEarthshatter: 'Earthshatter detonates!',
      detonateFinalJudgment: 'Final Judgment lands!',
      detonateVoidRift: 'Void Rift detonates!',
      detonateArcaneAnnihilation: 'Arcane Annihilation erupts!',
      detonateLightningRod: 'Lightning Rod strikes!',
      detonateStormcallersWrath: "Stormcaller's Wrath erupts!",
      detonateAbyssalMaw: 'Abyssal Maw closes!',
      detonateCrushingDepth: 'Crushing Depth crushes!',
      // Rift and Buried Hoard boss yells (MobTemplate.yells + the bigCast /
      // deathZoneCast / deathZoneStrike .yell lines in src/sim/content/rift/mobs.ts).
      // The sim emits the English as yell-channel chat; src/ui/rift_text_i18n.ts
      // re-localizes it by exact text. Key = boss short id + the content slot.
      yell: {
        mushroomEngage: 'The spores will have you.',
        mushroomSummon: 'Grow, my little ones!',
        moleEngage: 'The ground is mine.',
        moleSummon: 'Down you come!',
        batEngage: 'Screeeee!',
        batSummon: 'To me, my flock!',
        mimicEngage: 'Hungry... so hungry.',
        mimicSummon: 'More gold, more gold!',
        frostBigCast: 'The white wind rises.',
        frostDeathZoneCast: 'The frost claims you.',
        frostDeathZoneStrike: 'Nothing survives the deep cold.',
        frostEngage: 'The cold takes all things in the end.',
        frostEnrage: 'FREEZE!',
        emberBigCast: 'BURN.',
        emberDeathZoneCast: 'The magma rises.',
        emberDeathZoneStrike: 'THE FORGE CONSUMES ALL.',
        emberEngage: 'The forge hungers.',
        emberSummon: 'Rise from the slag!',
        emberEnrage: 'ASH AND CINDER!',
        venomBigCast: 'Drown in venom!',
        venomDeathZoneCast: 'Drown in poison.',
        venomDeathZoneStrike: 'YOU CANNOT FLEE MY CHILDREN.',
        venomEngage: 'My children are always hungry.',
        venomSummon: 'Feast, little ones!',
        necroBigCast: 'Your souls are forfeit.',
        necroDeathZoneCast: 'Your soul is forfeit.',
        necroDeathZoneStrike: 'DEATH CLAIMS ALL.',
        necroEngage: 'Death is only the beginning.',
        necroSummon: 'Rise!',
        bruteBigCast: 'I BREAK YOU!',
        bruteDeathZoneCast: 'THE EARTH SHATTERS.',
        bruteDeathZoneStrike: 'YOU FALL HERE.',
        bruteEngage: 'I will crush you!',
        bruteEnrage: 'RAAAGH!',
        arcaneBigCast: 'Witness true power.',
        arcaneDeathZoneCast: 'Reality tears.',
        arcaneDeathZoneStrike: 'ANNIHILATED.',
        arcaneEngage: 'You should not have come.',
        arcaneEnrage: 'KNEEL!',
        stormBigCast: 'The sky answers!',
        stormDeathZoneCast: 'The sky answers your call.',
        stormDeathZoneStrike: 'THE STORM DEVOURS.',
        stormEngage: 'The storm answers to me!',
        stormEnrage: 'THE SKY FALLS!',
        tideDeathZoneCast: 'The deep takes you.',
        tideDeathZoneStrike: 'DRAWN INTO THE ABYSS.',
        tideEngage: 'The deep claims you.',
        tideSummon: 'Rise from the depths!',
        ritualistBigCast: 'The pact is sealed in fire!',
        ritualistEngage: 'You trespass on bound ground.',
        ritualistSummon: 'Answer me, things below!',
        pitlordBigCast: 'THE PIT CLAIMS YOU.',
        pitlordEngage: 'Kneel, or burn.',
        pitlordEnrage: 'THE CITADEL DEVOURS!',
      },
      // Generated rift and Buried Hoard place names (src/sim/rift/rift_gen.ts
      // generateRiftPlan / generateRiftFloor, src/sim/content/rift/infernal_citadel.ts).
      // The sim composes English from a theme name, a noun, a suffix and a depth;
      // src/ui/rift_text_i18n.ts parses that grammar and rebuilds it from these keys.
      place: {
        hoardFloor: '{theme} Buried Hoard',
        sanctumFloor: '{theme} Sanctum: Depth {depth}',
        reachesFloor: '{theme} Reaches: Depth {depth}',
        upgradedFloor: '{title}: {theme} Depth {depth}',
        hoardPlan: 'The Buried {noun} Hoard',
        riftPlan: 'The {noun} {suffix}',
        citadelPlan: 'The {noun} Citadel',
        infernalCitadel: 'The Infernal Citadel',
        hoardEntrance: 'Buried Hoard entrance',
        // Theme names, keyed by RiftTheme.id (themes.ts, cave_themes.ts) plus the
        // authored Infernal Citadel.
        theme: {
          frost: 'Frostbound',
          ember: 'Emberforge',
          venom: 'Venomweald',
          bone: 'Boneyard',
          brute: 'Warcamp',
          void: 'Voidscar',
          storm: 'Stormspire',
          tide: 'Sunken',
          spore: 'Spore Hollow',
          burrow: 'Deep Burrow',
          roost: 'Bat Roost',
          mimic: 'False Vault',
          infernal: 'Infernal Citadel',
        },
        // RiftTheme.nouns plus INFERNAL_NOUNS, keyed by the lowercased English noun.
        noun: {
          rime: 'Rime',
          hoarfrost: 'Hoarfrost',
          glacier: 'Glacier',
          frost: 'Frost',
          ember: 'Ember',
          cinder: 'Cinder',
          magma: 'Magma',
          ash: 'Ash',
          venom: 'Venom',
          thorn: 'Thorn',
          bramble: 'Bramble',
          spider: 'Spider',
          bone: 'Bone',
          marrow: 'Marrow',
          ossuary: 'Ossuary',
          grave: 'Grave',
          war: 'War',
          skull: 'Skull',
          iron: 'Iron',
          blood: 'Blood',
          void: 'Void',
          shadow: 'Shadow',
          umbral: 'Umbral',
          dusk: 'Dusk',
          storm: 'Storm',
          tempest: 'Tempest',
          thunder: 'Thunder',
          gale: 'Gale',
          sunken: 'Sunken',
          abyssal: 'Abyssal',
          drowned: 'Drowned',
          tide: 'Tide',
          spore: 'Spore',
          toadstool: 'Toadstool',
          mould: 'Mould',
          mycelium: 'Mycelium',
          burrow: 'Burrow',
          tunnel: 'Tunnel',
          delve: 'Delve',
          loam: 'Loam',
          roost: 'Roost',
          echo: 'Echo',
          guano: 'Guano',
          hollow: 'Hollow',
          coffer: 'Coffer',
          strongbox: 'Strongbox',
          tithe: 'Tithe',
          gilt: 'Gilt',
          brimstone: 'Brimstone',
          pitfire: 'Pitfire',
          pactbound: 'Pactbound',
        },
        // RIFT_SUFFIXES (rift_gen.ts), keyed by the lowercased English suffix.
        suffix: {
          abyss: 'Abyss',
          depths: 'Depths',
          descent: 'Descent',
          hollow: 'Hollow',
          labyrinth: 'Labyrinth',
          warren: 'Warren',
          sanctum: 'Sanctum',
          rift: 'Rift',
        },
      },
    },
    delve: {
      cannotEnterNow: 'You cannot enter a delve right now.',
      leaveDungeonFirst: 'Leave the dungeon first.',
      leaveArenaFirst: 'Leave the arena first.',
      alreadyInDelve: 'You are already in a delve.',
      whileTrading: 'You cannot enter a delve while trading.',
      duringDuel: 'You cannot enter a delve during a duel.',
      duringArena: 'You cannot enter a delve during an arena match.',
      unknownTier: 'Unknown delve tier.',
      levelRequired: 'You must be level {level} to enter {name}.',
      levelRequiredTier: 'You must be level {level} to enter {name} on {tier}.',
      partyTooLarge:
        '{name} is meant for solo or duo delves. Parties of {max} or more may not enter.',
      instancesBusy: 'All instances of {name} are busy. Try again soon.',
      runFailed: '{name} run failed.',
      complete: '{name} complete.',
      mechanismOpen:
        'A mechanism clicks open nearby. A passage opens to the north. Find the exit portal ahead.',
      raiseDead: '{name} begins Raise Dead.',
      graveFalters: 'The grave rite falters.',
      doorAlreadyOpen: 'The door is already open.',
      companionRankUp: '{name} reaches rank {rank}.',
      bossChest:
        'The boss falls. A warded reliquary chest rises on the dais. Pick its lock to claim your spoils.',
      drownedLitanyReliquaryRise:
        'Sister Nhalia falls silent. The Drowned Reliquary rises from the blackwater. Approach it to begin the rite.',
      riteSequenceReady: 'The shrines fall dark. Repeat the sequence.',
      riteSequencePlaying: 'The shrines replay the rite. Wait.',
      riteCorrect: 'A soft chime answers your touch.',
      riteWrong: 'A harsh bell crack. Black water splashes at your feet.',
      riteReliquaryOpen: 'The Drowned Reliquary opens.',
      riteReliquaryLocked: 'Complete the shrine rite to open the reliquary.',
      riteReliquaryEmpty: 'The reliquary is empty.',
      surfaceStairs: 'A stairway to the surface opens. Press F at the stairs to leave.',
      moduleEnter: '{name}: {objective}',
      objectiveClearRoom: 'Clear the room.',
      objectiveDefeatBoss: 'Defeat the boss.',
      objectiveShrine: 'Kneel at the shrine.',
      noVotive: 'You have no Pact to choose right now.',
      votiveNotOnOffer: 'That Pact is not on offer.',
      noRekindle: 'You cannot Rekindle again this descent.',
      giftOnly: 'This Pact is a gift: it can only be taken.',
      betRefused: 'That Pact cannot be bet.',
      betHeld: 'A Pact won on a bet can only be taken or bet again.',
      forgeCold: 'The forge is cold for you until the next rest floor.',
      forgeNeedsFour: 'The forge asks for three Pacts to burn, and one more to copy.',
      forgeRefuses: 'The forge cannot strike that deal.',
      shrineUsed: 'You have already knelt at this shrine.',
      shrineEmpty: 'The shrine has nothing to offer you.',
      altarAsleep: 'The altar stays dark for you. Finish a descent to earn First Light.',
      shrineNotOnOffer: 'That is not on offer at the shrine.',
      endlessDeeper: 'The descent does not end here. The floor gives way to deeper halls.',
      dailySolo: 'The Daily Descent is a solo run. Leave your party to enter.',
      weeklySolo: 'The Weekly Descent is a solo run. Leave your party to enter.',
      savedSolo: 'A saved descent is a solo run. Leave your party to continue it.',
      noSavedRun: 'You have no saved descent here.',
      saveRestOnly: 'You can only save a solo descent on a rest floor.',
      descentSaved: 'Your descent is saved. Continue it at the delve board.',
      riftRestCandle: 'You rest and light a Candle.',
      tombstoneHint: 'A tombstone passage opens to the north when the room is cleared.',
      tombstoneOpen:
        'A sealed tombstone passage grinds open to the north. Walk into it to continue.',
      tombstoneInto: 'You pass through the tombstone into {name}.',
      bellRopeShock: 'The bell rope snaps taut. Drowned Cantors reel from the shock.',
      eggSacBurst: 'The egg-sac bursts. Spiderlings skitter free across the baptistry rim.',
      baptistryEggs: 'The baptistry falls quiet. Spider egg-sacs cling wetly to the rim.',
      baptistrySpidersSealed: 'You should try to destroy the spider sacs.',
      puzzleSealed: 'You need to open the seal by applying pressure somewhere in the room.',
      ropesSealed: 'You should try pulling the bell ropes.',
      baptistryWave: 'Something stirs in the black baptistry water.',
      chestEmpty: 'The chest is empty.',
      notInDelve: 'You are not in a delve.',
      cannotInteract: 'You cannot interact with that.',
      tooFar: 'You are too far away.',
      graveSilent: 'The grave is silent for now.',
      doorLocked: 'The door is locked.',
      strikeWall: 'Strike the wall to break through.',
      nothingHappens: 'Nothing happens.',
      unknownCompanion: 'Unknown companion.',
      companionMaxRank: 'This companion is already fully upgraded.',
      companionMarksRequired: 'You need {marks} Delve Marks to upgrade {name}.',
      cannotAffordCompanionUpgrade: 'You cannot afford this upgrade.',
      // ONE producer emits this exact English today, matched to this key by
      // the one anchored rule in sim_i18n.ts: the delve Marks shop
      // (delves/runs.ts delveBuyShopItem). The NPC vendor's proficiency row
      // gate used to be the second producer, but R22 retired that deny
      // (items.ts buyItem no longer refuses on proficiency; the row renders
      // an advisory instead). The sentence stays generic because the matcher
      // keys on the TEXT: a delve-flavored reword is safe now, but re-check
      // the emitter census first, the way this comment failed to be.
      shopItemLocked: 'You have not unlocked that item yet.',
      shopMarksRequired: 'You need {marks} Delve Marks to buy {name}.',
      shopSealPremiumOnly:
        "This seal yields only to a master's hand. Only the Premium ante can open it.",
      passageSealed: 'The passage is sealed.',
      enemiesRemain: 'Clear the remaining enemies first.',
      moveCloserPassage: 'Move closer to the passage.',
      moveCloserChest: 'Move closer to the chest.',
      moveCloserReliquary: 'Move closer to the reliquary.',
      nothingToTake: 'There is nothing left to take.',
      wayOutNotOpen: 'The way out is not yet open.',
      moveCloserStairs: 'Move closer to the stairs.',
      nhaliaCantorShield: 'Cantors, hold the note!',
      nhaliaBlackwaterMark: '{name} marks {player} with Blackwater!',
    },
    // The faction quartermaster refusal (src/sim/items.ts, the faction-price
    // arm of a vendor purchase). The sim emits English; sim_i18n.ts matches it
    // and localizes {currency} through hudChrome.currencies.
    factionVendor: {
      currencyRequired: 'You need {amount} {currency} to purchase that.',
    },
    lockpick: {
      lockYields: 'The lock yields! {tier} spoils.',
      tierPremium: 'Premium',
      tierMedium: 'Medium',
      tierLow: 'Modest',
      alreadyInProgress: 'Someone is already working the lock.',
      cannotPickThat: 'You cannot pick that.',
      chooseAnte: 'Choose 1, 2, or 3 picks.',
      noAttempt: 'No lock attempt in progress.',
      notYours: 'That is not your lock.',
      toolSlips: 'That tool slips off this lock.',
      lockJammed: 'The lock is jammed beyond picking. Clear the delve again for another attempt.',
      lastPickSnaps:
        'The last pick snaps. The lock jams. The chest is lost unless you clear the delve again.',
    },
  },
  // Lockpicking minigame ("Tumbler's Path") panel chrome. Rendered through t()
  // from hud.ts; the pure lockpick_panel.ts view returns stable discriminators
  // (tier / action / step result) that hud maps to these keys.
  lockpickUi: {
    pickTitle: 'Pick the Lock',
    cofferTitle: 'Bountiful Coffer',
    cache: '{tier} Cache',
    pickBlurb:
      'A richer cache is sealed behind more locks. Easier locks give you more tries and more time; a failed try resets the lock until your tries run out.',
    cofferBlurb:
      "This seal yields only to a master's hand: the Hard, Premium path alone can open it. Solve all three locks for the signature prize.",
    pagesAria: '{count} locks',
    tries: '{count} tries',
    triesOne: '1 try',
    perMove: '{seconds}s / move',
    seconds: '{seconds}s',
    boardTitle: "Tumbler's Path: {tier} cache",
    closeAria: 'Close',
    withdrawAria: 'Withdraw',
    timerAria: 'Time remaining',
    lockOf: 'Lock {page}/{total}',
    lockOfAria: 'Lock {page} of {total}',
    triesOf: 'Tries {tries}/{total}',
    triesOfAria: '{tries} of {total} tries left',
    ward: 'Ward {col} / {total}',
    depthKeys: 'Hotkeys set pick depth (Q/W/E/A/Z), not the ward number.',
    withdraw: 'Withdraw (Esc)',
    action: {
      hardSet: 'Hard Set',
      set: 'Set',
      steady: 'Steady',
      ease: 'Ease',
      drop: 'Drop',
    },
    feedback: {
      advanced: 'The pin gives...',
      slip: 'A ward bites, the pick slips!',
      bind: 'The tumbler binds: wrong depth!',
      trap: 'A false ward snaps shut, the lock jams!',
      retry: 'The lock resets. Line up a fresh attempt.',
      pageCleared: 'A tumbler bank falls. The next lock turns up.',
      success: 'The bolt throws, the cache is yours!',
      fail: "The lock seizes. It won't budge again.",
    },
    summary: {
      success: 'Lock sprung, {tier} cache claimed.',
      successGeneric: 'Lock sprung, the cache is claimed.',
      fail: 'The lock is ruined. Clear the delve again for another attempt.',
      abandoned: 'You ease the picks back out. The lock waits.',
    },
  },
  // The Drowned Reliquary Rite difficulty popup (rite_window.ts), shown when a
  // player approaches the risen reliquary. Rendered through t() keys.
  delveRiteUi: {
    title: 'The Drowned Reliquary Rite',
    blurb:
      'The shrines will light in order. Repeat the sequence by activating each shrine in turn. A wrong touch fails the attempt and replays the sequence, a flawless attempt earns the richest spoils, and running out of tries opens the reliquary on its meanest. Choose how the rite tests you.',
    easy: 'Easy',
    medium: 'Medium',
    hard: 'Hard',
    guideWatch: 'After you choose, the four shrines light up one at a time. Memorize the order.',
    guideRepeat:
      'When the shrines fall dark, walk to each shrine and press F (Interact) in that same order.',
    guideStakes:
      'A wrong shrine splashes you with blackwater and costs a try. Complete the sequence to open the reliquary.',
    showsTimes: 'Sequence shown {count} times',
    showsOnce: 'Sequence shown once',
    symbols: '{count} symbols',
    tries: '{count} tries',
    reward: {
      easy: 'Modest spoils',
      medium: 'Rich spoils',
      hard: 'Premium spoils',
    },
    closeAria: 'Close',
  },
  // Delve UI chrome + companion/boss/lore flavor (board, run tracker, completion
  // summary, affixes, module/objective labels). Rendered through t() from hud.ts.
  // {playerName} / {className} interpolate at render time.
  heroicShop: {
    // The Heroic Quartermaster window: title/price/buy reuse the vendor and
    // delve-shop keys; only the marks-specific strings live here.
    balance: 'Heroic Marks: {count}',
    buyAria: 'Buy {item} for {marks} Heroic Marks',
    // Confirm dialog gating each purchase: marks purchases record no buyback,
    // so a mis-tap would be unrefundable without it.
    buyConfirmTitle: 'Confirm Purchase',
    buyConfirmBody: 'Buy {item} for {marks} Heroic Marks? Marks purchases cannot be refunded.',
    buyConfirmAccept: 'Buy',
    buyConfirmCancel: 'Cancel',
  },
  crucibleShop: {
    // The Crucible Quartermaster window (Ignivar raid sigil redemption):
    // title/close reuse the vendor keys; only the sigil-specific strings live
    // here. {list} is the viewer's held sigils with counts; {sigil} is the
    // one token a row costs.
    // The gossip-dialog row label: its OWN copy (never "Browse Goods"), since
    // a redemption counter is not a goods grid.
    browse: 'Redeem Sigils',
    browseAria: 'Redeem Crucible sigils with {name}',
    // The zero-rows arm of the shop grid; unreachable while every class has
    // sets, but a silently empty panel is the worse failure mode.
    empty: 'No set pieces are redeemable for your class.',
    balance: 'Your sigils: {list}',
    // One held-sigil entry inside {list}: the window composes each through
    // this key and joins them with formatList, so a locale can reorder the
    // count and name and keep its own list punctuation (the
    // hudChrome.enchanting.replaceConfirmCostItem pattern).
    balanceEntry: '{name} x{count}',
    noSigils: 'You hold no Crucible sigils.',
    price: '1 {sigil}',
    buyAria: 'Redeem {sigil} for {item}',
    // Confirm dialog gating each redemption: a consumed sigil records no
    // buyback, so a mis-tap would be unrefundable without it.
    buyConfirmTitle: 'Confirm Redemption',
    buyConfirmBody: 'Redeem your {sigil} for {item}? A consumed sigil cannot be refunded.',
    buyConfirmAccept: 'Redeem',
    buyConfirmCancel: 'Cancel',
  },
  // The Card Master window (Card Duel minigame): queue join/leave affordance
  // plus the in-match hand strip + round-score panel.
  cardDuel: {
    title: 'Card Duel',
    close: 'Close',
    join: 'Join Queue',
    joinAria: 'Join the Card Duel queue',
    leave: 'Leave Queue',
    leaveAria: 'Leave the Card Duel queue',
    forfeit: 'Forfeit',
    forfeitAria: 'Forfeit the Card Duel',
    queued: 'Waiting for an opponent...',
    unavailable: 'Card Duel requires another player online.',
    vsOpponent: 'vs {name}',
    round: 'Round score: {mine} - {theirs}',
    counts: 'Deck: {deck} · Discard: {discard}',
    playCardAria: 'Play the {value} card',
    waitingOnOpponent: "Waiting on your opponent's card...",
    yourTurn: 'Play a card',
  },
  delveUi: {
    board: {
      title: 'Delve Board',
      enter: 'Enter Delve',
      enterAria: 'Enter {delve} on {tier} difficulty',
      openDelve: 'Collapsed Reliquary',
      openDelveAria: 'Open Delve Board from {name}',
      marks: 'Delve Marks: {count}',
      minLevel: 'Requires Level {level}',
      partyTooLarge: 'Solo or duo only ({max} players max)',
      tier: {
        normal: 'Normal',
        heroic: 'Heroic',
      },
      // A Descent's rank, D (easiest) to S: {rank} is the letter.
      rank: 'Rank {rank}',
      rankLabel: 'Descent rank',
      tierLabel: 'Difficulty',
      // {stats} is the enemy health and damage change ("+40%"), {affixes} the affixes
      // awake from the first floor, {copper} the descent copper multiplier, {tier}
      // the tier the rank plays on (Normal or Heroic: its floors, level gate and rewards).
      rankLine:
        'Rank {rank}: enemies {stats} health and damage, {affixes} affixes awake from the start, {copper}x copper. Plays as {tier}.',
      companion: {
        pick: 'Choose a companion',
        tessa: 'Acolyte Tessa',
        edda: 'Edda Reedhand',
        rank: 'Rank {rank}',
        boon: 'Heals the party between fights. Rank 3 revives a fallen ally once per run.',
        upgrade: 'Upgrade to Rank {rank} ({marks} Marks)',
        upgradeAria: 'Upgrade {name} to rank {rank} for {marks} Delve Marks',
        maxRank: 'Fully upgraded',
      },
      tabDelve: 'Delve',
      tabShop: 'Shop',
      // The board's run-type pick: the classic fixed run or the roguelike descent.
      mode: {
        label: 'Run type',
        standard: 'Standard delve',
        descent: 'Descent',
        standardSummary:
          '{count} rooms, then the finale. No Pacts, shrine or elite, and a second death ends the run.',
        // The Daily: a descent on the day's shared seed, solo, with a daily board.
        daily: 'Daily',
        // The Weekly: the same with a week's seed and a rule twist.
        weekly: 'Weekly',
      },
    },
    shop: {
      price: '{marks} Marks',
      buy: 'Buy',
      buyAria: 'Buy {item} for {marks} Delve Marks',
      reqHeroic: 'Requires a Heroic clear',
      reqClears: 'Requires {count} clears',
      empty: 'Nothing in stock.',
      // Confirm dialog gating each purchase: marks purchases record no buyback,
      // so a mis-tap would be unrefundable without it.
      buyConfirmTitle: 'Confirm Purchase',
      buyConfirmBody: 'Buy {item} for {marks} Delve Marks? Marks purchases cannot be refunded.',
      buyConfirmAccept: 'Buy',
      buyConfirmCancel: 'Cancel',
    },
    tracker: {
      title: 'Delve',
      objective: 'Objective',
      module: 'Module {current} of {total}',
      affix: 'Affixes',
      complete: 'Complete',
      marks: 'Delve Marks: {count}',
      exitHintOpen: 'Walk into the tombstone passage (north)',
      exitHintLocked: 'Clear trash mobs to open the passage north',
      // A descent's boss floor: only the boss stands between the party and the passage.
      exitHintBoss: 'Defeat the boss to open the passage north',
      riteChoose: 'Approach the Drowned Reliquary and press F to begin the rite',
      ritePlayback: 'Watch the shrines: memorize the order they light up',
      riteInput: 'Press F at each shrine in the order they lit ({current}/{total})',
      riteOpen: 'The reliquary is open: press F on it to claim your spoils',
    },
    objective: {
      kill_boss: 'Slay {boss}',
      recover_artifact: 'Recover the burial ledger',
      clear_room: 'Clear the room',
      shrine: 'Kneel at the Wayside Shrine, then go on',
      // A rest floor: a Pact offer, a free Candle and a full heal on entry.
      rest: 'Rest: seal a Pact and light a Candle, then go on',
    },
    summary: {
      title: 'Delve Complete',
      marks: '{count} Delve Marks earned',
      loreUnlock: 'Lore unlocked: {title}',
    },
    death: {
      warning: 'One more death will end this delve run.',
    },
    run: {
      failed: 'The delve run has failed. You are returned to Brother Halven.',
    },
    // The roguelike descent (docs/prd/delves-roguelike.md). The votive / resonance /
    // omen / unlock names and descriptions mirror src/sim/content/delves/votives.ts
    // word for word (pinned by tests/delve_votives.test.ts).
    descent: {
      title: 'The Descent',
      floorLine: 'Floor {current} of {total}: {kind}',
      // {floor} counts every floor of the descent, its own and the Endless ones.
      endlessFloorLine: 'Floor {floor}: {kind}',
      kind: {
        combat: 'Fight',
        elite: 'Elite',
        shrine: 'Shrine',
        boss: 'Boss',
        rest: 'Rest',
        finale: 'Finale',
      },
      next: 'Next: {kind}',
      pathAria: 'Descent map: floor {current} of {total}',
      depth: 'Enemies here: +{levels} levels, +{pct} health and damage',
      depthStats: 'Enemies here: level {level}, +{pct} health and damage',
      affixesPending: 'Affixes still to wake: {count}',
      candles: 'Candles: {count}',
      candlesAlly: '{name}: {count} Candles',
      candlesTip:
        'A Candle lets you rise again at the floor entrance after a death. With none left, your next death ends the descent for your party.',
      eliteMarks: 'Banked Marks: {count}',
      eliteMarksTip:
        'Delve Marks the elite floor banked for you. Finish the descent to collect them. A wipe or an abandon still pays them within the daily three full clears, but uses one of those three.',
      votivesLabel: 'Pacts',
      stacked: '{count}× {name}',
      cardHeld: '{name} (held: {count})',
      omenLabel: 'Omen',
      resonanceLabel: 'Resonance',
      abandon: 'Abandon Descent',
      abandonTitle: 'Abandon the descent?',
      abandonBody:
        'You keep the XP and copper each floor banked. Banked elite Marks are paid within the daily three full clears and use one of those three. Your Pacts, your Omen and the finale chest are lost.',
      abandonConfirm: 'Abandon',
      abandonCancel: 'Keep Going',
      pickTitle: 'Seal a Pact',
      // On a face-up Votive that fits the build (descent_view.ts votiveSynergyLines).
      // {held} is how many copies the player holds and {count} the total with this
      // one; the stat lines after synergyStack are what all the copies give together.
      synergyStack: 'Stacks with the {held} you hold. With this one:',
      synergyStackPlain: 'Stacks with the {held} you hold: this makes {count}.',
      // {name} is a Resonance name, such as Ember Resonance.
      synergyResonance: 'Your third of this Vow: wakes {name}.',
      synergyResonanceStack: 'Adds a stack of {name}.',
      // The banner over the screen when a Votive is claimed; the card name follows.
      claimKicker: 'Pact sealed',
      // The tracker's Votive damage line (votive_tally.ts): {amount} is the damage the
      // Votives added since the first one, {pct} their share of all the player's damage.
      votiveDamageLine: 'Pact damage: {amount} ({pct} of yours)',
      votiveDamageTip:
        'Damage your Pacts added this run: their own hits, such as Fiz Echo, Conflagration and Wildfire Wax spreads, and the extra from bonuses that depend on the fight. Pacts that only raise a stat are not counted.',
      // A held Votive's tooltip: the damage its own hits dealt this run.
      votiveCardDamage: 'This run: {amount} damage',
      cardChip: '{tier} · {vow}',
      luckLine: 'Luck {luck}',
      luckLineMax: 'Luck {luck} (max)',
      live: {
        header: 'Right now:',
        headerCopies: 'Right now, from {count} copies:',
      },
      stat: {
        g_meleeDmgPct: '{v} more damage from attacks and abilities',
        g_spellDmgPct: '{v} more spell damage',
        g_critDmgPhysPct: 'Critical attacks deal {total} of a normal hit ({v} more)',
        g_critDmgSpellPct: 'Critical spells deal {total} of a normal hit ({v} more)',
        g_critDmgHealPct: 'Critical heals heal {total} of a normal heal ({v} more)',
        g_healPct: '{v} more healing done',
        g_manaPct: '{v} more maximum mana',
        g_dotDmgPct: '{v} more damage over time',
        g_meleeHastePct: 'Attacks {v} faster',
        g_spellHastePct: 'Casts {v} faster',
        g_petDmgPct: 'Your pet deals {v} more damage',
        g_onKillSpeedPct: '{v} movement speed for 6 sec after a kill',
        g_extraAttackPct: '{v} chance for an extra attack',
        g_castPushbackReduction: '{v} less cast pushback when hit',
        g_absorbPct: 'Your shields absorb {v} more',
        g_threatPct: '{v} more threat',
        g_secondWindPctPerSec: 'Below 35% health, regain {v} of your maximum health every second',
        g_manaRegenPct: '{v} more mana regeneration',
        g_hotHealPct: 'Your heals over time heal {v} more',
        s_crit: '{v} critical strike chance',
        s_maxHpPct: '{v} maximum health',
        s_armorPct: '{v} armor',
        s_dodge: '{v} dodge chance',
        s_staPct: '{v} Stamina',
        s_strPct: '{v} Strength',
        s_agiPct: '{v} Agility',
        s_intPct: '{v} Intellect',
        s_apPct: '{v} attack power',
        aoeCut: 'You take {v} less damage from area attacks',
        bracing: 'After a Candle respawn, take 50% less damage for {v} sec',
        bulwarkPct: 'A shield worth {v} of your maximum health every 15 sec',
        candleCap: 'You can hold {v} more Candles',
        candleChance: '{v} chance to gain a Candle on each floor you clear without dying',
        candleSpentPct: '{v} more damage ({n} Candles spent)',
        candles: 'Gave {v} Candles when lit',
        ccCut: 'Stuns, fears and incapacitates on you last {v} less',
        cdrPct: 'Cooldowns {v} shorter',
        chainPct: 'Spell hits jump to a nearby enemy for {v} of the damage',
        coinToss: '{v} chance to gain 1 Luck on each floor cleared',
        comet: 'Every {n} yards you move, your next hit deals {v} more damage',
        consumablePct:
          'Potions, food, bandages and abilities heal you {v} more, and health buys {v} more mana',
        costCut: 'Your abilities cost {v} less',
        critBurnPct: 'Critical hits burn for {v} of the hit over 4 sec',
        critCdrSec: 'Critical hits take {v} sec off your cooldowns (once a second)',
        critPer6Luck: '{v} critical strike chance (from {n} Luck)',
        crown: '{v} more Luck',
        cutPerLuck: 'You take {v} less damage (from {n} Luck)',
        depthBurnPct: 'Your hits burn for another {v} of the hit over 4 sec ({n} floors cleared)',
        dmgPerLuck: '{v} more damage (from {n} Luck)',
        dmgPerSpeed: '{v} more damage (from {n} movement speed)',
        dodgeHealPct: 'Dodging or parrying heals {v} of your maximum health',
        dodgePerSpeed: '{v} dodge chance (from {n} movement speed)',
        dotEchoChance: '{v} chance for a damage over time tick to strike again for half its damage',
        dotEchoSure: 'Every damage over time tick strikes again for {a} of its damage',
        dotEchoPast:
          'Every damage over time tick strikes again for {a} of its damage, with a {v} chance for {b} instead',
        dotSpread:
          'When an enemy dies, your damage over time effects spread at full duration to every enemy within {v} yards',
        dotSpreadBoost:
          'When an enemy dies, your damage over time effects spread at full duration to every enemy within {v} yards, dealing {d} more damage',
        drift: '{v} cast-while-moving charges',
        echoChance: '{v} chance for a hit to echo for half its damage',
        echoSure: 'Every hit echoes for {a} of its damage',
        echoPast: 'Every hit echoes for {a} of its damage, with a {v} chance for {b} instead',
        eliteBanePct: '{v} more damage to elites and bosses',
        eliteKillPct: '{v} more damage ({n} elites killed)',
        eliteMarksBonus: '{v} more Delve Marks from the elite floor',
        emberCritBlast:
          'With 5 or more Ember Pacts, critical strikes explode for {v} of the hit ({n} held)',
        emberResBurnPct:
          'Critical strikes burn for another {v} of the hit over 4 sec ({n} Ember Resonances)',
        emberResPct: '{v} more damage ({n} Ember Resonances)',
        everwick: '{v} Candles every 5 floors cleared',
        executePct: '{v} more damage to enemies below 30% health',
        extraCards: '{v} more cards in every Pact offer',
        finishCopperPct: '{v} more copper for finishing the descent',
        finishMarks: '{v} more Delve Marks for finishing the descent',
        finishXpPct: '{v} more XP for finishing the descent',
        firstHitCut: 'The first hit from each enemy deals {v} less',
        firstHitPct: '{v} more damage on your first hit against each enemy',
        flicker: 'After you move {v} yards, the next hit on you deals no damage',
        floorCdrSec: 'Clearing a floor takes {v} sec off your cooldowns',
        floorCopperBonus: '{v} more copper from cleared floors',
        floorHealPct: 'Clearing a fight floor restores {v} of your health and mana',
        floorRestorePerLuck:
          'Clearing a fight floor restores {v} of your health and mana (from {n} Luck)',
        floorShieldPct: 'A shield worth {v} of your maximum health on each new floor',
        floorXpBonus: '{v} more XP from cleared floors',
        fullHpPct: '{v} more damage to enemies at full health',
        gamblerTaken: 'You take {v} more damage',
        gutter: '{v} emergency shields per floor when you drop below 25% health',
        hazardCut: 'You take {v} less damage from hazards and affixes',
        hoard: 'Gave {v} B tier Pacts when sealed',
        jackpot: '{v} cards in every offer roll their tier twice',
        killExplodePct: "Kills explode for {v} of the enemy's maximum health",
        killFreeCastSec: 'For {v} sec after a kill, your abilities cost nothing',
        killRestorePct: 'Kills restore {v} of your health and mana',
        killSpeedPct: '{v} movement speed for 10 sec after a kill',
        killStackPct: 'Up to {v} more damage after 5 kills on a floor',
        lantern: 'A guaranteed critical hit every {v} sec',
        ledger: 'Each B tier or better Pact you seal gives {v} Luck',
        leechPct: 'Heal for {v} of the damage you deal',
        lootChance: '{v} chance for ordinary kills to drop triple copper',
        lowHpGuard:
          '{n} per floor: dropping below 50% health makes you immune for 2 sec and heals {v} of your maximum health',
        luck: '{v} Luck',
        luckPerSpeed: '{v} Luck (from {n} movement speed)',
        martyr: 'Survive {v} killing blows with no Candles left',
        missingHpCap: 'Up to {v} more damage as you lose health',
        movingRegen: 'Regain {v} of your maximum health every second while moving',
        nextOfferSmall: 'Made {v} offers smaller',
        oocRegenPct: 'Out of combat, regain {v} of your maximum health every second',
        oocStride: '{v} more movement speed out of combat',
        overflowCap: 'Overhealing on yourself becomes a shield, up to {v} of your maximum health',
        overhealStrike: '{v} of your overhealing strikes the nearest enemy',
        perCandleDmg: '{v} more damage ({n} Candles held)',
        perCandleHp: '{v} maximum health ({n} Candles held)',
        perEmberPct: '{v} more damage ({n} Ember Pacts held)',
        perFloorHp: '{v} maximum health ({n} floors cleared)',
        perFloorPct: '{v} more damage ({n} floors cleared)',
        perFloorShield:
          'Each floor starts with a shield of {v} of your maximum health ({n} floors cleared)',
        perGraceHeal: '{v} more healing done ({n} Grace Pacts held)',
        phoenix: 'Rise where you fell, immune to damage for {v} sec',
        pressureExplodePct:
          "Kills explode for {v} of the enemy's maximum health ({n} Abyssal Pressure)",
        pressurePct: '{v} more damage ({n} Abyssal Pressure)',
        pressureSeal: "Abyssal Pressure's extra enemy damage is {v} weaker",
        pyreDealt: '{v} more damage',
        pyreTaken: 'You take {v} more damage',
        radiantPct: 'Your heals strike a nearby enemy for {v} of the healing',
        rerolls: 'Gave {v} Rekindles when lit',
        respawnBonus: 'Candle respawns restore {v} more health and mana',
        restLuck: 'Resting at a shrine gives {v} Luck',
        restOffer: 'Resting at a shrine gives {v} B tier Pact offers',
        slowCut: 'Slows and roots on you last {v} less',
        snakeEyes: 'At 20 Luck or more, offers show {v} more cards',
        speedPerLuck: '{v} movement speed (from {n} Luck)',
        stillPct: '{v} more damage after standing still for 2 sec',
        stride: '{v} movement speed',
        thornPct: 'Enemies that hit you take {v} of the damage back',
        trailPct:
          'Enemies within 4 yards burn for {v} of your attack power or intellect every second',
        vengeful: 'Hits over 15% of your health strike back for {v} of the damage',
        vigilCap: 'In a long fight, take up to {v} less damage (1% more every 5 sec)',
        vigilWard: 'A ward absorbs the next hit on you in full, every {v} sec',
        vsDottedPct: '{v} more damage to enemies with your damage over time on them',
        wardResShield: 'A shield of {v} of your maximum health every 15 sec ({n} Ward Resonances)',
        wayfarer: 'Every 100 yards travelled restores {v} of your health and mana',
        wheel: '{v} cards in every offer are tier A or better',
        wickstorm: 'Every 3rd cast deals {v} more damage, and its damage over time effect keeps it',
        windWard: 'Being hit shakes off slows and roots, once every {v} sec',
      },
      luckTip:
        'Every Pact card rolls its tier from your Luck, so more Luck means more A and S cards, S up to 15% a card. Floors you clear help too. Luck also makes gear drop more often and more often blue, and some Pacts grow with it. You start each descent at 1 and can reach 40 at most. Each card now: {odds}.',
      oddsEntry: '{tier} {pct}',
      pickPending: '{count} more offers waiting',
      rekindle: 'Rekindle',
      later: 'Decide Later',
      ban: 'Ban',
      banAria: 'Ban {name}: it will not be offered again this descent ({count} bans left)',
      bansLeft: 'Bans {count}',
      revealAll: 'Reveal All',
      faceDown: 'Face-down Pact: select it to reveal',
      rekindleAria:
        'Rekindle: replace these three Pacts with three new ones ({count} left this descent)',
      cardAria: '{name}, tier {tier} {vow} Pact: {description}',
      shrineTitle: 'Wayside Shrine',
      shrineSub: 'Rest, or take an Omen for a richer finish.',
      shrineCardAria: '{name}: {description}',
      rest: {
        name: 'Rest',
        desc: 'Restore your health and mana, and relight a Candle if all of yours have gone out.',
      },
      vow: {
        ember: 'Ember',
        ward: 'Ward',
        grace: 'Grace',
        fortune: 'Fortune',
      },
      tier: {
        d: 'D',
        c: 'C',
        b: 'B',
        a: 'A',
        s: 'S',
      },
      banner: {
        floor: 'Floor {current}: {kind}',
        offer: 'A Pact awaits',
        resonance: '{vow} Resonance',
        unlock: 'Descent unlock: {name}',
      },
      log: {
        floorCleared: 'Floor {current} cleared: +{xp} XP, +{money} banked.',
        // The run's Votive recap when it ends (votive_tally.ts): {pct} is the Votive
        // share of all the player's damage; the second line names the top Votive.
        votiveRecap: 'Your Pacts added {amount} damage this run, {pct} of yours.',
        votiveRecapTop: 'Top Pact: {name}, {amount} damage of its own.',
        floorClearedElite:
          'Floor {current} cleared: +{xp} XP, +{money} banked. The elite falls, and {count} Delve Marks are banked for the finish.',
        affixAdded: 'The delve stirs: {affix} wakes.',
        candleSelf: 'Your Candle gutters out. Candles left: {count}.',
        candleAlly: "{name}'s Candle gutters out. Candles left: {count}.",
        votiveSelf: 'You seal {name}.',
        votiveAlly: '{player} seals {name}.',
        resonanceSelf: 'Your {vow} Resonance wakes: {description}',
        resonanceAlly: "{player}'s {vow} Resonance wakes.",
        restSelf: 'You rest at the shrine.',
        restAlly: '{player} rests at the shrine.',
        omenSelf: 'You accept an Omen: {name}.',
        omenAlly: '{player} accepts an Omen: {name}.',
        unlock: 'Descent unlock earned: {name}. {description}',
        settled: '{count} banked Delve Marks paid.',
        failedOn: 'The descent ends on floor {current} of {total}.',
      },
      board: {
        schedule: '{count} floors: {kinds}',
        deepest: 'Deepest descent: {count} floors',
        deepestNone: 'You have not descended yet.',
        unlocksTitle: 'Descent Unlocks',
        unlockLocked: 'Locked',
        unlockEarned: 'Earned',
      },
      votive: {
        vot_whetted_wick: {
          name: 'Whetted Wick',
          desc: 'Your physical abilities deal 6% more damage.',
        },
        vot_kindled_verse: {
          name: 'Kindled Verse',
          desc: 'Your spells deal 6% more damage.',
        },
        vot_keen_flame: {
          name: 'Keen Flame',
          desc: 'Gain 3% critical strike chance.',
        },
        vot_bright_brand: {
          name: 'Bright Brand',
          desc: 'Your physical abilities deal 10% more damage, and you gain 2% critical strike chance.',
        },
        vot_bright_psalm: {
          name: 'Bright Psalm',
          desc: 'Your spells deal 10% more damage, and you gain 2% critical strike chance.',
        },
        vot_searing_wick: {
          name: 'Searing Wick',
          desc: 'Your critical strikes deal an extra 15% of a normal hit: from 200% to 215% for attacks and abilities, and from 150% to 165% for spells.',
        },
        vot_pyre_heart: {
          name: 'Pyre Heart',
          desc: 'Your abilities and spells deal 12% more damage.',
        },
        vot_ember_tithe: {
          name: 'Ember Tithe',
          desc: 'Heal for 15% of the damage you and your pet deal to enemies in the descent.',
        },
        vot_tallow_skin: {
          name: 'Tallow Skin',
          desc: 'Gain 6% maximum health.',
        },
        vot_iron_wick: {
          name: 'Iron Wick',
          desc: 'Gain 12% armor.',
        },
        vot_steady_flame: {
          name: 'Steady Flame',
          desc: 'Gain 3% dodge chance.',
        },
        vot_warded_vigil: {
          name: 'Warded Vigil',
          desc: 'Gain 10% maximum health and 10% armor.',
        },
        vot_spare_candle: {
          name: 'Spare Candle',
          desc: 'Gain a Candle, up to your Candle cap. A Candle lets you rise again after a death.',
        },
        vot_unguttering_flame: {
          name: 'Unguttering Flame',
          desc: 'Gain 15% maximum health and 5% dodge chance.',
        },
        vot_last_light: {
          name: 'Last Light',
          desc: 'Gain a Candle, and rising from a Candle restores your full health and mana instead of half.',
        },
        vot_mending_wax: {
          name: 'Mending Wax',
          desc: 'Clearing a fight floor restores 20% of your maximum health and mana.',
        },
        vot_soft_glow: {
          name: 'Soft Glow',
          desc: 'Your healing spells heal for 10% more.',
        },
        vot_gilded_wick: {
          name: 'Gilded Wick',
          desc: 'Finish this descent to earn 1 extra Delve Mark (within the daily three full clears).',
        },
        vot_warm_hands: {
          name: 'Warm Hands',
          desc: 'Your healing spells heal for 15% more, and you gain 10% maximum mana.',
        },
        vot_relit_wick: {
          name: 'Relit Wick',
          desc: 'Gain 10% stamina, and clearing a fight floor restores 10% of your maximum health and mana.',
        },
        vot_sanctified_wax: {
          name: 'Sanctified Wax',
          desc: 'Your healing spells heal for 10% more, and clearing a fight floor restores 35% of your maximum health and mana.',
        },
        vot_golden_censer: {
          name: 'Golden Censer',
          desc: 'Finish this descent to earn 2 extra Delve Marks (within the daily three full clears) and double the copper from the finish.',
        },
        vot_pitch_wick: {
          name: 'Pitch Wick',
          desc: 'Your damage over time effects deal 8% more damage.',
        },
        vot_slow_burn: {
          name: 'Slow Burn',
          desc: 'Your damage over time effects deal 10% more damage.',
        },
        vot_seething_tallow: {
          name: 'Seething Tallow',
          desc: 'Your damage over time effects deal 25% more damage.',
        },
        vot_everburning_pitch: {
          name: 'Everburning Pitch',
          desc: 'Your damage over time effects deal 50% more damage, and each tick has a 20% chance to strike again for 50% of its damage. Chance past 100% adds another strike.',
        },
        vot_quickmatch: {
          name: 'Quickmatch',
          desc: 'Your auto-attacks are 5% faster.',
        },
        vot_fleet_verse: {
          name: 'Fleet Verse',
          desc: 'Gain 5% spell haste.',
        },
        vot_beast_brand: {
          name: 'Beast Brand',
          desc: 'Your pet deals 10% more damage.',
        },
        vot_tempered_taper: {
          name: 'Tempered Taper',
          desc: 'Gain 5% strength and 5% agility.',
        },
        vot_lamp_oil_mind: {
          name: 'Lamp-Oil Mind',
          desc: 'Gain 6% intellect.',
        },
        vot_first_spark: {
          name: 'First Spark',
          desc: 'Your first hit on each enemy deals 25% more damage.',
        },
        vot_snuffers_mercy: {
          name: "Snuffer's Mercy",
          desc: 'Deal 15% more damage to enemies below 30% health.',
        },
        vot_cinder_step: {
          name: 'Cinder Step',
          desc: 'Killing an enemy grants 20% movement speed for 10 sec.',
        },
        vot_sparkcatch: {
          name: 'Sparkcatch',
          desc: 'Your critical strikes leave a burn that deals 10% of the hit over 4 sec.',
        },
        vot_twin_swing: {
          name: 'Twin Swing',
          desc: 'Your auto-attacks have a 10% chance to swing again.',
        },
        vot_smoldering_hex: {
          name: 'Smoldering Hex',
          desc: 'Your damage over time effects deal 15% more damage, and you gain 2% critical strike chance.',
        },
        vot_wildfire_wax: {
          name: 'Wildfire Wax',
          desc: 'When an enemy dies with your damage over time effects on it, all of them spread at full duration to every enemy within 8 yards, refreshing any already there. Each extra copy adds 4 yards and makes the spread effects deal 10% more damage.',
        },
        vot_packfire: {
          name: 'Packfire',
          desc: 'Your pet deals 15% more damage, and you deal 4% more damage.',
        },
        vot_rising_heat: {
          name: 'Rising Heat',
          desc: 'Each kill on a floor grants 2% more damage, up to 5 stacks. The stacks clear when you leave the floor.',
        },
        vot_molten_edge: {
          name: 'Molten Edge',
          desc: 'Your physical critical strikes deal an extra 20% of a normal hit.',
        },
        vot_white_psalm: {
          name: 'White Psalm',
          desc: 'Your spell critical strikes deal an extra 20% of a normal hit.',
        },
        vot_elites_bane: {
          name: "Elite's Bane",
          desc: 'Deal 15% more damage to elites and bosses.',
        },
        vot_spark_cascade: {
          name: 'Spark Cascade',
          desc: 'Each critical strike cuts your active cooldowns by 1 sec, at most once per second.',
        },
        vot_ember_chain: {
          name: 'Ember Chain',
          desc: 'Your direct damage spells arc to one more enemy within 6 yards for 25% of the damage.',
        },
        vot_conflagration: {
          name: 'Conflagration',
          desc: 'Enemies you kill explode, dealing 25% of their maximum health as fire damage to enemies within 10 yards.',
        },
        vot_living_pyre: {
          name: 'Living Fury',
          desc: 'Deal 5% more damage for each Ember Pact you hold. With 5 or more, your critical strikes explode for 6% of the hit per Ember Pact to enemies within 5 yards.',
        },
        vot_bonfire_stance: {
          name: 'Bonfire Stance',
          desc: 'After standing still for 2 sec, deal 15% more damage until you move.',
        },
        vot_echo_flame: {
          name: 'Fiz Echo',
          desc: 'Any damage you deal, including damage over time, area damage and your pet, has a 50% chance to strike again for 50% of the damage. Chance past 100% adds another echo.',
        },
        vot_blood_and_wax: {
          name: 'Blood and Wax',
          desc: 'Deal 1% more damage for every 1% of health you are missing, up to 50%.',
        },
        vot_kindled_pact: {
          name: 'Kindled Pact',
          desc: 'Each Ember Resonance stack also makes you deal 5% more damage, and makes your critical strikes burn the target for another 10% of the hit over 4 sec.',
        },
        vot_crown_of_cinders: {
          name: 'Crown of Cinders',
          desc: 'Deal 5% more damage for every elite you have killed this descent, counting the ones you killed before you lit it.',
        },
        vot_lantern_strike: {
          name: 'Lantern Strike',
          desc: 'Every 5 sec in combat, your next hit is a guaranteed critical strike. More copies make it 1 sec sooner each, down to every 1 sec.',
        },
        vot_pyrebound: {
          name: 'Pyrebound',
          desc: 'Deal 20% more damage, but take 10% more damage.',
        },
        vot_inferno_heart: {
          name: 'Inferno Heart',
          desc: 'Your abilities and spells cost 15% less and deal 6% more damage. Warlocks also get back 15% of the Condemnation that Sentence uses.',
        },
        vot_whetstone_ash: {
          name: 'Whetstone Ash',
          desc: 'Gain 5% attack power.',
        },
        vot_inkwax: {
          name: 'Inkwax',
          desc: 'Your spells deal 5% more damage, and you gain 2% spell haste.',
        },
        vot_ashen_focus: {
          name: 'Ashen Focus',
          desc: 'Gain 2% critical strike chance, and your critical strikes deal an extra 5% of a normal hit.',
        },
        vot_fuse_wick: {
          name: 'Fuse Wick',
          desc: 'Your cooldowns recover 6% faster. More copies multiply, never past twice as fast.',
        },
        vot_opening_salvo: {
          name: 'Opening Salvo',
          desc: 'Deal 20% more damage to enemies at full health.',
        },
        vot_festering_mark: {
          name: 'Festering Mark',
          desc: 'Deal 8% more damage to enemies carrying your damage over time effect.',
        },
        vot_ember_debt: {
          name: 'Ember Debt',
          desc: 'Each Candle you spend this descent makes you deal 6% more damage for the rest of the run.',
        },
        vot_depthfire: {
          name: 'Depthfire',
          desc: 'Deal 2% more damage for every floor cleared this descent, Endless floors included. Every 5th floor cleared also makes your hits burn for another 5% of the hit over 4 sec.',
        },
        vot_abyss_eater: {
          name: 'Abyss Eater',
          desc: 'Deal 10% more damage for each stack of Abyssal Pressure on the floor. With any Pressure, enemies you kill explode for 10% of their maximum health per stack to enemies within 6 yards.',
        },
        vot_wickstorm: {
          name: 'Wickstorm',
          desc: 'Every 3rd ability or spell you cast deals double damage, and a damage over time effect it applies keeps the bonus for its whole duration. Each extra copy adds another 100%.',
        },
        vot_waxen_hide: {
          name: 'Waxen Hide',
          desc: 'Gain 8% stamina.',
        },
        vot_thick_tallow: {
          name: 'Thick Tallow',
          desc: 'Gain 8% armor and 2% dodge chance.',
        },
        vot_steady_hands: {
          name: 'Steady Hands',
          desc: 'Damage pushes your casts back 50% less. More copies multiply.',
        },
        vot_bulwark_taper: {
          name: 'Bulwark Taper',
          desc: 'Your absorb shields are 10% stronger.',
        },
        vot_ironwax_grip: {
          name: 'Ironwax Grip',
          desc: 'Gain 4% strength and 6% armor.',
        },
        vot_hearthwatch: {
          name: 'Hearthwatch',
          desc: 'Out of combat in the descent, regain 5% of your maximum health every second.',
        },
        vot_pilot_light: {
          name: 'Pilot Light',
          desc: 'Entering a floor grants a shield that absorbs 10% of your maximum health for 10 sec.',
        },
        vot_tallow_guard: {
          name: 'Tallow Guard',
          desc: 'The first hit each enemy lands on you deals 30% less damage.',
        },
        vot_cold_wax: {
          name: 'Cold Wax',
          desc: 'Slows and roots on you last 25% shorter.',
        },
        vot_sentinel_wick: {
          name: 'Sentinel Wick',
          desc: 'Gain 5% maximum health, and you generate 20% more threat.',
        },
        vot_hardening_shell: {
          name: 'Hardening Shell',
          desc: 'Once per floor, dropping below 50% health makes you immune to damage for 2 sec and heals you for 25% of your maximum health.',
        },
        vot_guttering_guard: {
          name: 'Guttering Guard',
          desc: 'Once per floor, a hit that drops you below 25% health grants a shield that absorbs 20% of your maximum health for 6 sec.',
        },
        vot_thornwick: {
          name: 'Thornwick',
          desc: 'Enemies that strike you in melee take 6% of that damage back as fire damage.',
        },
        vot_candlemaker: {
          name: 'Candlemaker',
          desc: 'Clearing a floor without dying on it has a 25% chance to give you a Candle.',
        },
        vot_unbowed: {
          name: 'Unbowed',
          desc: 'Stuns, fears and incapacitates on you last 25% shorter.',
        },
        vot_ash_ward: {
          name: 'Ash Ward',
          desc: 'Your absorb shields are 15% stronger, and you gain 6% maximum health.',
        },
        vot_sealed_flame: {
          name: 'Sealed Flame',
          desc: 'Take 20% less damage from area effects.',
        },
        vot_long_vigil: {
          name: 'Long Vigil',
          desc: 'Every 3 sec in combat, take 1% less damage, up to 8%. Leaving combat resets it.',
        },
        vot_light_feet: {
          name: 'Light Feet',
          desc: 'Dodging or parrying an attack heals you for 5% of your maximum health.',
        },
        vot_last_gasp: {
          name: 'Last Gasp',
          desc: 'Below 35% health, regain 2% of your maximum health every second.',
        },
        vot_unbroken_vigil: {
          name: 'Unbroken Vigil',
          desc: 'Every 8 sec, a ward absorbs the next hit on you in full. More copies make it 1 sec sooner each, down to every 4 sec.',
        },
        vot_martyrs_candle: {
          name: "Martyr's Candle",
          desc: 'Once per descent, a killing blow while you have no Candles leaves you at 1 health and immune to damage for 5 sec.',
        },
        vot_twin_wicks: {
          name: 'Twin Wicks',
          desc: 'You can hold one more Candle, and you gain a Candle now.',
        },
        vot_phoenix_rise: {
          name: 'Phoenix Rise',
          desc: 'Rising from a Candle happens where you fell, with 5 sec of immunity to damage.',
        },
        vot_bastion_flame: {
          name: 'Bastion Flame',
          desc: 'Gain 20% maximum health, but deal 5% less damage.',
        },
        vot_ironheart_pact: {
          name: 'Ironheart Pact',
          desc: 'Each Ward Resonance stack gives you a shield that absorbs 10% of your maximum health every 15 sec.',
        },
        vot_renewing_bulwark: {
          name: 'Renewing Bulwark',
          desc: 'Every 15 sec, gain a shield that absorbs 10% of your maximum health.',
        },
        vot_vengeful_ward: {
          name: 'Vengeful Ward',
          desc: 'A hit that takes more than 15% of your maximum health deals half of that damage back to the attacker.',
        },
        vot_hallowed_bulwark: {
          name: 'Hallowed Bulwark',
          desc: 'Gain 12% maximum health, 15% armor and 5% dodge chance.',
        },
        vot_undying_ember: {
          name: 'Undying Ember',
          desc: 'Each Candle you hold grants 8% maximum health and 3% more damage.',
        },
        vot_tallow_pane: {
          name: 'Tallow Pane',
          desc: 'Gain 5% maximum health and 4% armor.',
        },
        vot_deep_breath: {
          name: 'Deep Breath',
          desc: 'Rising from a Candle restores 15% more health and mana.',
        },
        vot_pressure_seal: {
          name: 'Pressure Seal',
          desc: "Abyssal Pressure's extra enemy damage is 25% weaker against you.",
        },
        vot_long_exhale: {
          name: 'Long Exhale',
          desc: 'Clearing a fight floor restores 30% of your maximum health and mana.',
        },
        vot_abyssal_hide: {
          name: 'Abyssal Hide',
          desc: 'Each floor you clear grants 1.5% maximum health for the rest of the run.',
        },
        vot_pressure_diver: {
          name: 'Pressure Diver',
          desc: 'Deal 8% more damage for each stack of Abyssal Pressure on the floor.',
        },
        vot_lantern_hoard: {
          name: 'Lantern Hoard',
          desc: 'Gain 3 Luck.',
        },
        vot_drowned_crown: {
          name: 'Drowned Crown',
          desc: 'Deal 12% more damage for each stack of Abyssal Pressure on the floor. With any Pressure, enemies you kill explode for 15% of their maximum health per stack to enemies within 6 yards.',
        },
        vot_deepward_shell: {
          name: 'Deepward Shell',
          desc: 'Each floor starts with a shield that absorbs 3% of your maximum health for every floor cleared this descent.',
        },
        vot_riftheart: {
          name: 'Riftheart',
          desc: 'Deal 3% more damage for every floor cleared this descent, Endless floors included.',
        },
        vot_last_lantern: {
          name: 'Last Lantern',
          desc: 'Gain a Candle now. Clearing a fight floor restores 25% of your maximum health and mana.',
        },
        vot_stoneset: {
          name: 'Stoneset',
          desc: 'Gain 12% armor and 6% maximum health.',
        },
        vot_bracing_wick: {
          name: 'Bracing Wick',
          desc: 'After rising from a Candle, take 50% less damage for 8 sec. More copies add 4 sec each.',
        },
        vot_iron_lung: {
          name: 'Lead Lung',
          desc: 'Affix and hazard damage, such as Bad Air and Blackwater, hurts you 35% less.',
        },
        vot_second_skin: {
          name: 'Second Skin',
          desc: 'Each floor you clear grants 1% maximum health for the rest of the run.',
        },
        vot_wardens_oath: {
          name: "Warden's Oath",
          desc: 'Gain 20% maximum health, and you generate 30% more threat.',
        },
        vot_depthbound_ward: {
          name: 'Dubbed Ward',
          desc: 'Each floor starts with a shield that absorbs 1% of your maximum health for every floor cleared this descent.',
        },
        vot_everwick: {
          name: 'Everwick',
          desc: 'Gain a Candle now, and every 5th floor you clear gives you another.',
        },
        vot_quiet_breath: {
          name: 'Quiet Breath',
          desc: 'Your mana regeneration is 20% faster.',
        },
        vot_kind_ember: {
          name: 'Kind Ember',
          desc: 'Your heal over time effects heal for 10% more.',
        },
        vot_copper_wick: {
          name: 'Copper Wick',
          desc: 'Fight floors bank 50% more copper.',
        },
        vot_scholars_taper: {
          name: "Scholar's Taper",
          desc: 'Fight floors bank 25% more experience.',
        },
        vot_lucky_drip: {
          name: 'Lucky Drip',
          desc: 'Ordinary enemies you kill have a 15% chance to drop triple copper.',
        },
        vot_mending_breath: {
          name: 'Mending Breath',
          desc: 'Killing an enemy restores 5% of your maximum health and mana.',
        },
        vot_gentle_light: {
          name: 'Gentle Light',
          desc: 'Your critical heals heal for an extra 20% of a normal heal.',
        },
        vot_wellspring: {
          name: 'Wellspring',
          desc: 'Clearing a floor cuts all your cooldowns by 30 sec.',
        },
        vot_lamplighters_purse: {
          name: "Lamplighter's Purse",
          desc: 'The elite floor banks 1 extra Delve Mark for the finish.',
        },
        vot_fortunes_wick: {
          name: 'Dual Fortune',
          desc: 'Every later Pact offer shows one more card, up to 8.',
        },
        vot_overflow: {
          name: 'Overflow',
          desc: 'Overhealing on yourself becomes a shield, up to 10% of your maximum health.',
        },
        vot_rekindler: {
          name: 'Rekindler',
          desc: 'Gain one more Rekindle this descent.',
        },
        vot_tidewax: {
          name: 'Tidewax',
          desc: 'Gain 25% maximum mana. For 4 sec after a kill, your abilities cost no mana, rage, energy or Focus.',
        },
        vot_shrine_blessing: {
          name: 'Shrine Blessing',
          desc: 'Each rest floor also gives you a B tier Pact offer.',
        },
        vot_golden_hour: {
          name: 'Golden Hour',
          desc: 'Finish this descent for 100% more clear experience and 2 extra Delve Marks (within the daily three full clears). Each extra copy pays its Marks past that limit.',
        },
        vot_endless_wick: {
          name: 'Endless Wick',
          desc: 'Clearing a fight floor restores 100% of your maximum health and mana.',
        },
        vot_votive_hoard: {
          name: 'Pact Hoard',
          desc: 'Gain a random B tier Pact of your leading Vow right away.',
        },
        vot_strong_brew: {
          name: 'Strong Brew',
          desc: 'Potions, food, abilities and bandages heal you for 50% more in the descent. Mana you buy with health is raised by 50% too.',
        },
        vot_grace_ascendant: {
          name: 'Grace Ascendant',
          desc: 'For each Grace Pact you hold, heal for 10% more. Half of your overhealing strikes the nearest enemy as holy damage.',
        },
        vot_radiant_overflow: {
          name: 'Radiant Overflow',
          desc: '15% of the healing you do also strikes the nearest enemy as holy damage.',
        },
        vot_four_leaf_taper: {
          name: 'Four-Leaf Taper',
          desc: 'Gain 1 Luck.',
        },
        vot_loaded_wick: {
          name: 'Loaded Wick',
          desc: 'Gain 3 Luck, but your next Pact offer shows only 2 cards.',
        },
        vot_coin_toss: {
          name: 'Coin Toss',
          desc: 'Each floor you clear has a 50% chance to give you 1 Luck.',
        },
        vot_charmed_wax: {
          name: 'Charmed Wax',
          desc: 'Gain 1 Luck, and 1% critical strike chance for every 6 Luck you have.',
        },
        vot_second_glance: {
          name: 'Second Glance',
          desc: 'Gain 1 Luck and one more Rekindle this descent.',
        },
        vot_gamblers_taper: {
          name: "Gambler's Taper",
          desc: 'Gain 3 Luck, but take 5% more damage.',
        },
        vot_fortunes_favor: {
          name: "Fortune's Favor",
          desc: 'Deal 0.5% more damage for every point of Luck you have.',
        },
        vot_charmed_hide: {
          name: 'Charmed Hide',
          desc: 'Take 0.25% less damage for every point of Luck you have, up to 20%.',
        },
        vot_wishing_well: {
          name: 'Wishing Well',
          desc: 'Each rest floor gives you 2 Luck.',
        },
        vot_snake_eyes: {
          name: 'Snake Eyes',
          desc: 'Gain 1 Luck. While you have 20 Luck or more, Pact offers show one more card.',
        },
        vot_jackpot: {
          name: 'Jackpot',
          desc: 'One card in every Pact offer rolls its tier twice and keeps the better. Each copy you hold does this for one more card.',
        },
        vot_golden_thread: {
          name: 'Golden Thread',
          desc: 'Gain 5 Luck.',
        },
        vot_fates_ledger: {
          name: "Fate's Ledger",
          desc: 'Each B tier or better Pact you pick gives you 1 Luck.',
        },
        vot_ladys_grace: {
          name: 'Eerie Grace',
          desc: 'Clearing a floor restores 1% of your maximum health and mana for every point of Luck you have.',
        },
        vot_fortunes_crown: {
          name: "Fortune's Crown",
          desc: 'Your Luck counts double, up to the cap of 40. Each more copy adds another multiple.',
        },
        vot_wheel_of_fate: {
          name: 'Wheel of Fate',
          desc: 'Gain 3 Luck, and one card in every Pact offer is A tier or better.',
        },
        vot_quickflame: {
          name: 'Quickflame',
          desc: 'Gain 3% movement speed, and deal 2% more damage.',
        },
        vot_running_ember: {
          name: 'Running Ember',
          desc: 'Gain 4% movement speed and 3% critical strike chance.',
        },
        vot_momentum_wick: {
          name: 'Momentum Wick',
          desc: 'Gain 5% movement speed, and deal 0.5% more damage for every 1% of Pact movement speed you have.',
        },
        vot_comet_trail: {
          name: 'Comet Trail',
          desc: 'Gain 10% movement speed. Every 20 yards you move charges a Comet: your next hit deals 100% more damage.',
        },
        vot_blazing_path: {
          name: 'Blazing Path',
          desc: 'Gain 10% movement speed. You leave a trail of fire wherever you go. Every second, in or out of combat, it burns enemies within 4 yards for 10% of your attack power or intellect.',
        },
        vot_fleet_foot: {
          name: 'Fleet Foot',
          desc: 'Gain 3% movement speed and 2% dodge chance.',
        },
        vot_slipstream: {
          name: 'Slipstream',
          desc: 'Gain 4% movement speed, and slows and roots on you last 20% shorter.',
        },
        vot_untouchable_wax: {
          name: 'Untouchable Wax',
          desc: 'Gain 6% movement speed, and 1% dodge chance for every 5% of Pact movement speed you have.',
        },
        vot_wind_ward: {
          name: 'Wind Ward',
          desc: 'Gain 8% movement speed. Taking a hit breaks slows and roots on you, at most every 10 sec.',
        },
        vot_flicker: {
          name: 'Flicker',
          desc: 'Gain 10% movement speed. After you move 10 yards, the next hit on you deals no damage.',
        },
        vot_light_step: {
          name: 'Light Step',
          desc: 'Gain 3% movement speed, and your mana regeneration is 10% faster.',
        },
        vot_pilgrims_pace: {
          name: "Pilgrim's Pace",
          desc: 'Gain 5% movement speed, and 15% more out of combat in the descent.',
        },
        vot_runners_breath: {
          name: "Runner's Breath",
          desc: 'Gain 5% movement speed, and regain 2% of your maximum health every second while moving.',
        },
        vot_swiftwater: {
          name: 'Swiftwater',
          desc: 'Gain 7% movement speed, and clearing a fight floor restores 25% of your maximum health and mana.',
        },
        vot_wayfarers_grace: {
          name: "Wayfarer's Grace",
          desc: 'Gain 10% movement speed, and every 100 yards you travel restores 15% of your maximum health and mana.',
        },
        vot_quicksilver_coin: {
          name: 'Quicksilver Coin',
          desc: 'Gain 4% movement speed and 1 Luck.',
        },
        vot_fortune_runner: {
          name: 'Fortune Runner',
          desc: 'Gain 1% movement speed for every 4 Luck you have, up to 15%.',
        },
        vot_rabbits_foot: {
          name: "Rabbit's Foot",
          desc: 'Gain 6% movement speed and 3 Luck.',
        },
        vot_gilded_wings: {
          name: 'Gilded Wings',
          desc: 'Gain 10% movement speed, and 1 Luck for every 5% of Pact movement speed you have.',
        },
        vot_drifting_wick: {
          name: 'Drifting Wick',
          desc: 'Gain 5% movement speed and a charge that lets one cast or channel finish while you move, recharging every 10 sec. More copies add a charge and recharge 2 sec faster each, down to 5 sec.',
        },
        vot_walking_flame: {
          name: 'Walking Flame',
          desc: 'Gain 5% movement speed, and every cast and channel finishes while you move.',
        },
      },
      resonance: {
        ember: {
          name: 'Ember Resonance',
          desc: 'Your critical strikes deal an extra 10% of a normal hit: from 200% to 210% for attacks and abilities, and from 150% to 160% for spells.',
        },
        ward: {
          name: 'Ward Resonance',
          desc: 'Gain 5% maximum health and a Candle (2 at most).',
        },
        grace: {
          name: 'Grace Resonance',
          desc: 'Your healing spells heal for 5% more, and clearing a fight floor restores 25% of your maximum health and mana.',
        },
        fortune: {
          name: 'Fortune Resonance',
          desc: 'Gain 2 Luck.',
        },
      },
      omen: {
        omen_thin_blood: {
          name: 'Thin Blood',
          desc: 'You have 15% less maximum health. Finish the descent for 2 extra Delve Marks (within the daily three full clears).',
        },
        omen_rusted_mail: {
          name: 'Rusted Mail',
          desc: 'You have 30% less armor. Finish the descent for 2 extra Delve Marks (within the daily three full clears).',
        },
        omen_heavy_hands: {
          name: 'Heavy Hands',
          desc: 'Your abilities, spells and healing are 10% weaker. Finish the descent for 2 extra Delve Marks (within the daily three full clears) and 50% more clear XP.',
        },
        omen_snuffed_wick: {
          name: 'Snuffed Wick',
          desc: 'Every Candle you hold goes out. Until you gain another, your next death ends the descent for your whole party. Finish it for 3 extra Delve Marks (within the daily three full clears).',
        },
      },
      unlock: {
        kindling: {
          name: 'Kindling',
          desc: 'Clear an elite floor: once per descent, Rekindle a Pact offer for three new choices.',
        },
        first_light: {
          name: 'First Light',
          desc: 'Finish a descent: Cursed Altars wake on some rest floors, trading an S Pact for a curse.',
        },
        candlewatch: {
          name: 'Candlewatch',
          desc: 'Finish 5 descents: begin every descent with a Pact offer.',
        },
        hallowed_ground: {
          name: 'Hallowed Ground',
          desc: 'Finish a Heroic descent: Ember Tithe and Last Light join the Pact pool.',
        },
      },
      shrineName: 'Wayside Shrine',
    },
    npc: {
      halven: {
        greeting:
          'The reliquary below has shifted again. We hear chanting through the floor after midnight, and Acolyte Tessa swears the burial ledgers are changing their own ink. If you have courage enough, {playerName}, take a candle and go below. Do not trust every voice you hear down there. Some of them knew your name before you were born.',
      },
      halvenMarsh: {
        greeting:
          'The trail led north to the marsh, {playerName}. Another reliquary sings under the black water, and the drowned dead answer the bells. Acolyte Edda knows these reeds better than I do, stay close to her lantern. Choose your tier, and I will hold the rope until you return.',
      },
    },
    intro: {
      normal:
        'The stairwell is cold and dark. Broken saint-stones litter the descent, and a soft bell note hangs in the damp air. Acolyte Tessa whispers, "The reliquary should not be open this far. Stay close, {playerName}."',
      heroic:
        'The doors groan shut behind you. Names scrape across the stone like fingernails. Tessa\'s candle burns blue. "They are not calling the dead now, {playerName}. They are answering something."',
      litanyNormal:
        'Reed-choked stairs drop beneath Fenbridge. Edda Reedhand lifts her lantern. "The marsh remembers every name they drowned, {playerName}. Stay in the light."',
      litanyHeroic:
        'Blackwater laps the causeway stones. Edda\'s flame gutters green. "They are singing again below, {playerName}. Do not answer the choir."',
    },
    module: {
      reliquary_sunken_ossuary:
        'Water seeps through burial shelves, carrying old ash in silver-black streams.',
      reliquary_bell_niche: 'Dozens of handbells hang in silence, each tied with funeral cloth.',
      reliquary_saintless_hall: 'Statues with faces chiseled away with careful hatred.',
      reliquary_finale: 'The buried bell tolls once beneath your boots.',
      litany_sluice: 'Moss-choked sluice gates drip blackwater into the old choir crypt.',
      litany_ledger: 'Ledger islands rise from flooded channels, ink bleeding into the marsh.',
      litany_ring: 'A reliquary ring loops around a sealed central font of black water.',
      litany_baptistry: 'A sinkhole baptistry yawns beneath cracked saint-stones and egg-sacs.',
      litany_choir_loft: 'Fanning choir lofts echo with rope-hung bells that never quite stop.',
      litany_causeway: 'A Y-split causeway forks over waist-deep fen water.',
      litany_apse: "The drowned apse opens onto Sister Nhalia's altar island.",
    },
    moduleName: {
      reliquary_sunken_ossuary: 'The Sunken Ossuary',
      reliquary_bell_niche: 'The Bell Niche',
      reliquary_saintless_hall: 'The Saintless Hall',
      reliquary_finale: 'The Bell-Buried Chamber',
      litany_sluice: 'The Crescent Sluice',
      litany_ledger: 'The Island Ledger',
      litany_ring: 'The Ring Reliquary',
      litany_baptistry: 'The Sinkhole Baptistry',
      litany_choir_loft: 'The Reedsong Gallery',
      litany_causeway: 'The Y-Split Causeway',
      litany_apse: 'The Drowned Apse',
    },
    object: {
      sluice_valve: 'Sluice Valve',
      grave_tablet: 'Grave Tablet',
      corpse_candle: 'Corpse-Candle',
      bell_rope: 'Bell Rope',
    },
    companion: {
      barkLine: '{name}: {line}',
      tessa: {
        run_start: 'I have my candle and my ledger, {playerName}. Lead on.',
        ally_revive: "Up now. Tonight's ledger does not carry your name.",
        combat_start: 'Keep your footing, {playerName}. The dead are restless here.',
        low_hp: 'Breathe. I still have prayers left for you.',
        trap_spotted: 'Hold. Something in the floor remembers footsteps.',
        boss_pull: 'That bell knows your weight, {playerName}. Do not kneel.',
        completion: 'The ledger can rest another night. Well done.',
        rank: {
          1: 'Chapel Novice',
          2: 'Candle-Bearer',
          3: 'Reliquary Acolyte',
          4: 'Gravecall Witness',
          5: 'Chapel Warden',
        },
      },
      edda: {
        run_start: 'Keep to the plank-line, {playerName}. The silt takes the proud-footed.',
        ally_revive: 'Up, now. The marsh does not get you today.',
        combat_start: 'Mind the blackwater, {playerName}. The marsh listens.',
        low_hp: 'Steady. My lantern is not out yet.',
        trap_spotted: 'Wait. The reeds are wrong here.',
        boss_pull: 'That canticle knows your name, {playerName}. Do not sing back.',
        completion: 'The fen can swallow its secrets for one more night.',
        rank: {
          1: 'Lantern-Bearer',
          2: 'Reed-Watcher',
          3: 'Fenbridge Acolyte',
        },
      },
    },
    boss: {
      varric: {
        bell: {
          emote: 'Deacon Vandric grips the buried bell with both hands!',
          log: 'Deacon Vandric begins to toll the burial bell.',
          warning: 'Move away from Deacon Vandric!',
          impact: "The bell's toll cracks the chamber floor!",
          lesson: 'Bell Toll: a ground slam every twelve seconds. Move out before it lands.',
        },
        raise: {
          emote: 'Deacon Vandric calls names from the broken graves!',
          log: 'Deacon Vandric begins Raise Dead.',
          warning: 'Stop the grave rite!',
          object: 'The cracked grave shudders with stolen breath.',
          interrupt_ok: 'The grave rite falters.',
          interrupt_fail: "The dead answer Deacon Vandric's call!",
          lesson: 'Interrupt the cracked grave within five seconds or the dead rise to his call.',
        },
        pull: 'You step on hallowed dust with unclean purpose. Kneel, and be counted.',
        intro: 'No soul is lost. Only misplaced.',
        mid60: 'Deacon Vandric reads names from the ledger with shaking triumph.',
        mid30: 'The burial bell answers every name he speaks.',
        defeat: 'No... I had the names... I had them all...',
      },
    },
    lore: {
      eastbrook_ledger:
        "A water-stained page from Eastbrook's burial ledger. Names crossed out and rewritten in a hand that is not human.",
      first_collapse:
        'Chapel records note the first sinkage: saint-stones cracked, shelves tilted, and a bell-note heard from below ground.',
      gravecaller_mark:
        "A sigil scraped into coffin wood, not Morthen's seal, but an older gravecaller mark predating the Hollow Crypt.",
      bell_below:
        'Tessa\'s margin note: "There is a second bell under the reliquary. It tolls for the misplaced, not the dead."',
      tessa_note:
        'Folded scrap in Tessa\'s script: "If the ledgers change while we are below, trust the candle, not the voices."',
    },
    affix: {
      restless_graves: 'Restless Graves',
      bad_air: 'Bad Air',
      candleblind: 'Candleblind',
      old_mechanisms: 'Old Mechanisms',
      flooded_paths: 'Flooded Paths',
      grave_tax: 'Grave Tax',
      unstable_roof: 'Unstable Roof',
      cult_remnants: 'Cult Remnants',
      high_water: 'High Water',
      lively_choir: 'Lively Choir',
      belligerent_dead: 'Belligerent Dead',
      bolstered: 'Bolstered',
      savage: 'Savage',
      swift: 'Swift',
      horde: 'Horde',
      tyrant: 'Tyrant',
      relentless: 'Relentless',
    },
    affixDesc: {
      restless_graves:
        'When an ordinary enemy dies, a Reliquary Bonewalker claws out of the ground 3 seconds later.',
      bad_air:
        'Every 8 seconds the foul air poisons you for 6 Nature damage over 4 seconds. Shrine floors are clear.',
      candleblind: 'The dark hides you: enemies notice you only within 65% of their usual range.',
      high_water: 'Blackwater pools and the Blackwater marks hit 35% harder.',
      lively_choir:
        'The Drowned Litany boss calls 2 extra Choir Thralls at each Cantor phase and at the final bell.',
      belligerent_dead: 'Grave-silt Bulwarks have 10% more health.',
      bolstered: 'Enemies have 20% more health.',
      savage: 'Enemies hit 15% harder.',
      swift: 'Enemies move 15% faster.',
      horde: 'Ordinary enemies have 15% more health and hit 10% harder.',
      tyrant: 'Bosses and elites have 25% more health and their mechanics hit 15% harder.',
      relentless: 'Bosses and elites hit 15% harder and move 10% faster.',
    },
    blessing: {
      chapel_candle: 'Chapel Candle: safer run, one fewer Mark on completion.',
    },
    chest: {
      flavor: 'The dead have surrendered what they can spare.',
    },
  },
  yumi: {
    bracket3: 'Yumi 3v3',
    bracket5: 'Yumi 5v5',
    queue: {
      join: 'You join the Protect Yumi queue. Guard your familiar…',
      leave: 'You leave the Protect Yumi queue.',
      teamLeave: 'Your team leaves the Protect Yumi queue.',
    },
    error: {
      partyTooBig3: 'Protect Yumi 3v3 allows a party of up to three.',
      partyTooBig5: 'Protect Yumi 5v5 allows a party of up to five.',
    },
    log: {
      start: 'Protect Yumi! Defend your familiar and hunt theirs.',
    },
    hud: {
      title: 'PROTECT YUMI',
      getReady: 'Get ready…',
      teleportIn: 'Yumis move in {s}',
      suddenDeath: 'SUDDEN DEATH',
      yourYumi: 'Your Yumi',
      enemyYumi: 'Enemy Yumi',
      aria: 'Your Yumi at {mine} of {max} health, enemy Yumi at {theirs}.',
      collapse: 'Collapse the Protect Yumi bars',
      expand: 'Expand the Protect Yumi bars',
    },
    respawn: {
      title: 'DOWNED!',
    },
    banner: {
      sudden: 'SUDDEN DEATH! The Yumis hold their ground!',
      teleport: 'The Yumis teleport!',
    },
    end: {
      win: 'VICTORY! Yumi is safe!',
      loss: 'DEFEAT! Your Yumi has fallen.',
    },
  },
  fiesta: {
    bracket: 'Fiesta',
    banner: {
      wave: 'WAVE {wave}/{total} — CHOOSE AN AUGMENT!',
      augmentGained: 'Augment gained: {name}!',
      powerup: '{name}!',
    },
    log: {
      augmentGained: 'You gain the {name} augment!',
      allyAugment: '{player} chose the {name} augment.',
      welcome: 'Welcome to the 2v2 FIESTA! Score takedowns, grab augments, survive the ring!',
      go: 'FIESTA — GO!',
      over: 'FIESTA OVER! What a party. Returning to the world…',
      powerup: '{player} grabbed {name}!',
    },
    category: {
      offense: 'Offense',
      defense: 'Defense',
      sustain: 'Sustain',
      mobility: 'Mobility',
      utility: 'Utility',
    },
    pending: {
      label: 'Augment ready — pick it on your next death!',
    },
    powerup: {
      pow_speed_demon: { name: 'Speed Demon' },
      pow_colossus: { name: 'Colossus' },
      pow_moon_boots: { name: 'Moon Boots' },
      pow_berserker: { name: 'Berserker' },
    },
    queue: {
      join: 'You join the 2v2 Fiesta queue. Get ready to PARTY…',
      leave: 'You leave the 2v2 Fiesta queue.',
      teamLeave: 'Your team leaves the 2v2 Fiesta queue.',
    },
    error: {
      leaderOnly: 'Only the party leader may queue your team for {label}.',
      premadeTwo: 'A {label} premade requires a party of exactly two.',
      noAugment: 'You have no augment to choose right now.',
      notOnOffer: 'That augment is not on offer.',
    },
    score: {
      title: 'FIESTA',
      toWin: 'First to {n}',
      aria: 'Fiesta score: your team {mine}, enemy team {theirs}, first to {limit} wins.',
    },
    respawn: {
      title: 'DOWNED!',
      sub: 'Back in the fight in…',
    },
    end: {
      win: 'FIESTA WON! 🎉 What a party!',
      loss: 'FIESTA LOST! Run it back!',
      draw: 'FIESTA DRAW! Too close to call!',
    },
    augment: {
      choose: 'Choose an Augment',
      cardAria: '{name} ({category}) - {description}',
      aug_brutality: { name: 'Brutality', desc: 'Your physical strikes hit 15% harder.' },
      aug_spellfire: { name: 'Grimfire', desc: 'Your spells deal 15% more damage.' },
      aug_toughness: { name: 'Toughness', desc: 'Gain 12% maximum health.' },
      aug_keen_eye: { name: 'Keen Eye', desc: 'Gain 8% critical strike chance.' },
      aug_fleetfoot: { name: 'Fleetfoot', desc: 'Move 15% faster. Run them down — or run away.' },
      aug_ironhide: { name: 'Ironhide', desc: 'Gain 250 armor and 5% dodge.' },
      aug_mending: { name: 'Mending', desc: 'Your healing is 20% more potent.' },
      aug_warlords_might: {
        name: "Warlord's Might",
        desc: '+25% physical damage and +10% crit. Become the threat.',
      },
      aug_arcane_surge: {
        name: 'Arcane Surge',
        desc: '+25% spell damage and +10% crit. Light them up.',
      },
      aug_vampirism: {
        name: 'Vampirism',
        desc: 'Heal for 15% of all damage you deal. Sustain through chaos.',
      },
      aug_juggernaut: {
        name: 'Juggernaut',
        desc: '+20% maximum health and +400 armor. Immovable.',
      },
      aug_bloodhunter: {
        name: 'Bloodhunter',
        desc: '+18% damage of all kinds and +12% move speed.',
      },
      aug_lightwell: {
        name: 'Gravelight',
        desc: '+30% healing and +15% maximum health. Anchor your team.',
      },
      aug_bounty_hunter: {
        name: 'Bounty Hunter',
        desc: 'Your kills are worth +1 bonus team point. Close the gap fast.',
      },
      aug_apex_predator: {
        name: 'Apex Predator',
        desc: '+40% physical damage, +15% crit, heal for 12% of damage dealt.',
      },
      aug_archmage: {
        name: 'Archmage',
        desc: '+45% spell damage, +15% crit, +15% maximum health.',
      },
      aug_unkillable: {
        name: 'Unkillable',
        desc: '+40% maximum health, +600 armor, heal for 10% of damage dealt.',
      },
      aug_overdrive: {
        name: 'Overdrive',
        desc: '+30% all damage, +20% crit, +20% move speed. FIESTA!',
      },
      aug_avatar: {
        name: 'Avatar of War',
        desc: '+25% all damage, +25% maximum health, +300 armor. Walk it down.',
      },
      aug_ascendant: {
        name: 'Ascendant',
        desc: '+45% healing, +25% spell damage, +20% maximum health.',
      },
    },
    tier: {
      silver: 'Silver',
      gold: 'Gold',
      prismatic: 'Prismatic',
    },
    word: {
      kill: 'TAKEDOWN!',
      firstblood: 'FIRST BLOOD!',
      doublekill: 'DOUBLE KILL!',
      shutdown: 'SHUTDOWN!',
      spree: '{n}× SPREE!',
      revived: 'BACK IN!',
      ringclose: 'RING CLOSING!',
      wave: 'AUGMENTS!',
      dodge: 'DODGE!',
    },
  },
  ...shellStrings.en,
  ...hudStrings.en,
  ...abilityStrings.en,
  ...questStrings.en,
  ...itemStrings.en,
  ...classAbilityNames.en,
  ...itemNames.en,
  ...worldNames.en,
  ...mergeStrings.en,
  entities: {
    ...itemNames.en.entities,
    ...worldNames.en.entities,
    abilities: { ...itemNames.en.entities.abilities, ...mergeExtra.en.abilities },
    items: {
      ...itemNames.en.entities.items,
      ...mergeEntities.en.items,
      ...mergeExtra.en.items,
      // Delve items, Collapsed Reliquary loot and Marks vendor stock.
      reliquary_plate_chest: { name: 'Reliquary Guard Hauberk' },
      reliquary_leather_chest: { name: 'Dustwarden Jerkin' },
      reliquary_cloth_chest: { name: 'Shroud of the Reliquary' },
      reliquary_legs: { name: 'Vaultbound Legwraps' },
      reliquary_helm: { name: 'Ossuary Watch Helm' },
      reliquary_shoulder: { name: 'Crumbled Spaulders' },
      reliquary_gloves_rog: { name: 'Bonewarden Grips' },
      deacon_reliquary_helm: { name: "Deacon's Reliquary Helm" },
      varric_shadow_cowl: { name: "Vandric's Shadow Cowl" },
      siltguard_helm: { name: 'Siltguard Helm' },
      bulwark_rusted_pauldrons: { name: 'Bulwark-Rusted Pauldrons' },
      nhalias_bell_maul: { name: "Nhalia's Bell-Maul" },
      reedstalker_jerkin: { name: 'Reedstalker Jerkin' },
      mirejaw_fang_knife: { name: 'Mirejaw Fang-Knife' },
      widow_silk_hood: { name: 'Widow-Silk Hood' },
      cantors_drowned_sash: { name: "Cantor's Drowned Sash" },
      corpse_candle_focus: { name: 'Corpse-Candle Focus' },
      nhalias_litany_rod: { name: "Nhalia's Litany Rod" },
      blackwater_vanguard_chest: { name: 'Blackwater Vanguard Chestguard' },
      siltstep_leggings: { name: 'Siltstep Leggings' },
      sunken_reliquary_hood: { name: 'Sunken Reliquary Hood' },
      litany_legs: { name: 'Silt-Walker Greaves' },
      litany_shoulder: { name: 'Blackwater Drift Mantle' },
      litany_gloves_rog: { name: 'Reed-Bound Handwraps' },
      litany_plate_chest: { name: 'Sump-Warden Cuirass' },
      litany_leather_chest: { name: 'Silt-Deep Vestment' },
      litany_cloth_chest: { name: 'Choir-Drowned Raiment' },
      litany_helm: { name: "Reliquant's Drowned Cowl" },
      sister_nhalia_choir_plate: { name: "Sister Nhalia's Choir-Forged Plate" },
      drowned_choir_fang: { name: 'Drowned Choir-Fang' },
      the_codfather: { name: 'The Codfather' },
      runed_bone_shard: { name: 'Runed Bone Shard' },
      grave_sir_aldren: { name: 'Grave of Captain Aldren' },
      grave_high_priest_malric: { name: 'Grave of High Priest Malric' },
      grave_captain_voss: { name: 'Grave of Royal Assassin Voss' },
      ancient_crypt_door: { name: 'Ancient Crypt Door' },
      captains_crest: { name: 'Crypt Keystone Upper' },
      priests_sigil: { name: 'Crypt Keystone Lower' },
      royal_seal: { name: 'Ancient Diary' },
      crypt_keystone: { name: 'Crypt Keystone' },
      crypt_ritual_circle: { name: 'Ritual Circle' },
      kings_signet: { name: "King's Signet" },
      event_skin_token: { name: 'Mysterious Cosmetic Cache' },
      emissary_cache: { name: "Emissary's Cache" },
      // World PvP trophy (src/sim/pvp/world_pvp_spoils.ts); each looted copy
      // reads as "<name>'s Skull" (hudChrome.worldPvp.skullName).
      pvp_trophy_skull: { name: 'Trophy Skull' },
      // The World PvP Skull Bag (src/sim/pvp/skull_bag.ts), sold for honor.
      pvp_skull_bag: { name: 'Skull Bag' },
      // Clue Scrolls (world quests, Stage 3): the scroll and the casket it buries.
      clue_scroll: { name: 'Clue Scroll' },
      treasure_casket: { name: 'Treasure Casket' },
      heroic_mark: { name: 'Heroic Mark' },
      // Lantern Hall's contract currency (content/guild_contracts.ts).
      lantern_seal: { name: 'Lantern Seal' },
      // ...and the guild's war horse its quartermaster sells for them.
      reins_lantern_hall_destrier: { name: 'Reins of the Lantern Hall Destrier' },
      wyrmfall_core: { name: 'Wyrmfall Core' },
      sundered_essence: { name: 'Sundered Essence' },
      makers_ember: { name: "Maker's Ember" },
      eastbrook_buckler: { name: 'Eastbrook Buckler' },
      eastbrook_greatsword: { name: 'Eastbrook Greatsword' },
      highwatch_greatsword: { name: 'Highwatch Greatsword' },
      highwatch_wallshield: { name: 'Highwatch Wallshield' },
      morthens_cryptforged_hauberk: { name: "Morthen's Cryptforged Hauberk" },
      shadowpulse_handwraps: { name: 'Shadowpulse Handwraps' },
      bonechill_striders: { name: 'Bonechill Striders' },
      mistcallers_fang: { name: "Mistcaller's Fang" },
      tidebound_spaulders: { name: 'Tidebound Spaulders' },
      sash_of_the_sunken_court: { name: 'Sash of the Sunken Court' },
      lunar_tide_greatstaff: { name: 'Lunar Tide Greatstaff' },
      tidewoven_trousers: { name: 'Tidewoven Trousers' },
      choirmothers_casque: { name: "Choirmother's Casque" },
      gravewyrm_cleaver: { name: 'Gravewyrm Cleaver' },
      shroud_of_the_gravewyrm: { name: 'Shroud of the Gravewyrm' },
      sanctum_prowlers_grips: { name: "Sanctum Prowler's Grips" },
      scepter_of_the_deathless_court: { name: 'Scepter of the Deathless Court' },
      deathless_warguard_legmail: { name: 'Deathless Warguard Legmail' },
      soulrend_diadem: { name: 'Soulrend Diadem' },
      scourgehide_carapace: { name: 'Scourgehide Carapace' },
      cryptplate_helm: { name: 'Cryptplate Helm' },
      shadowpulse_slippers: { name: 'Shadowpulse Slippers' },
      bonechill_cord: { name: 'Bonechill Cord' },
      mistforged_pauldrons: { name: 'Fogforged Pauldrons' },
      tideguard_faceguard: { name: 'Tideguard Faceguard' },
      sunken_court_mantle: { name: 'Sunken Court Mantle' },
      lunar_choir_leggings: { name: 'Lunar Choir Leggings' },
      choir_blessed_spaulders: { name: 'Choir-Blessed Spaulders' },
      tideworn_warboots: { name: 'Tideworn Warboots' },
      gravewyrm_claws: { name: 'Gravewyrm Claws' },
      gravescale_girdle: { name: 'Gravescale Girdle' },
      wyrmchoir_handwraps: { name: 'Wyrmchoir Handwraps' },
      basin_stalkers_tunic: { name: "Basin Stalker's Tunic" },
      verdant_heart_vestment: { name: 'Verdant-Heart Vestment' },
      sunbone_ritual_hauberk: { name: 'Sunbone Ritual Hauberk' },
      greatfang_of_the_basin: { name: 'Greatfang of the Basin' },
      sunbone_oracles_crown: { name: "Sunbone Oracle's Crown" },
      bloodmane_war_legguards: { name: 'Bloodmane War-Legguards' },
      deathless_greatblade: { name: 'Deathless Greatblade' },
      soulforged_warplate: { name: 'Soulforged Warplate' },
      stormcallers_focus: { name: "Stormcaller's Focus" },
      seal_of_the_nine_oaths: { name: 'Seal of the Nine Oaths' },
      nielas_coldlight_band: { name: "Niela's Coldlight Band" },
      sutils_gambit: { name: "Sutil's Gambit" },
      oath_of_the_round_table: { name: 'Oath of the Round Table' },
      zyzzs_deathless_signet: { name: "Zyzz's Deathless Signet" },
      architects_cornerstone: { name: "The Architect's Cornerstone" },
      swiftfang_talisman: { name: 'Swiftfang Talisman' },
      yumis_keepsake_locket: { name: "Yumi's Keepsake Locket" },
      zense_meridian: { name: 'Zense Meridian' },
      medallion_of_endless_profit: { name: 'Medallion of Endless Profit' },
      deathless_heartwood: { name: 'Heartwood of the Deathless Crown' },
      kingsbane_last_oath: { name: 'Thronebane, Last Oath of Thornpeak' },
      crownforged_dreadhelm: { name: 'Bonewrought Dreadhelm' },
      crownforged_warspaulders: { name: 'Bonewrought Warspaulders' },
      nighttalon_crown: { name: 'Direfang Crown' },
      nighttalon_shoulderguards: { name: 'Direfang Shoulderguards' },
      soulflame_cowl: { name: 'Wraithfire Cowl' },
      soulflame_mantle: { name: 'Wraithfire Mantle' },
      stormcallers_crown: { name: 'Galecall Crown' },
      stormcallers_spaulders: { name: 'Galecall Spaulders' },
      // Nythraxis raid (normal): the offhand-slot + two-hander epics.
      bonewrought_greatsword: { name: 'Bonewrought Greatsword' },
      direfang_greatblade: { name: 'Direfang Greatblade' },
      bonewrought_bulwark: { name: 'Bonewrought Bulwark' },
      wraithfire_orb: { name: 'Wraithfire Orb' },
      unknown_alien_weaponry: { name: 'Unknown Alien Weaponry' },
      alien_armor_plate: { name: 'Alien Armor Plate' },
      amber_crimson_armor_plate: { name: 'Amber Crimson' },
      crimson_amber_armor_plate: { name: 'Crimson Amber' },
      cyan_magenta_armor_plate: { name: 'Cyan Magenta' },
      magenta_cyan_armor_plate: { name: 'Magenta Cyan' },
      orange_steel_armor_plate: { name: 'Orange Steel' },
      steel_orange_armor_plate: { name: 'Steel Orange' },
      forest_pink_armor_plate: { name: 'Forest Pink' },
      pink_forest_armor_plate: { name: 'Pink Forest' },
      amethyst_silver_armor_plate: { name: 'Amethyst Silver' },
      ivory_copper_armor_plate: { name: 'Ivory Copper' },
      onyx_gold_armor_plate: { name: 'Onyx Gold' },
      imperial_crimson_armor_plate: { name: 'Imperial Crimson' },
      imperial_gold_armor_plate: { name: 'Imperial Gold' },
      vanguard_azure_armor_plate: { name: 'Vanguard Azure' },
      vanguard_chrome_armor_plate: { name: 'Vanguard Chrome' },
      // Thunzharr, the Waking Peak (world boss): epic Tier-2 set gloves and belts
      crownforged_gauntlets: { name: 'Bonewrought Gauntlets' },
      nighttalon_grips: { name: 'Direfang Grips' },
      soulflame_gloves: { name: 'Wraithfire Gloves' },
      stormcallers_handguards: { name: 'Galecall Handguards' },
      crownforged_girdle: { name: 'Bonewrought Girdle' },
      nighttalon_waistband: { name: 'Direfang Waistband' },
      soulflame_cord: { name: 'Wraithfire Cord' },
      stormcallers_waistguard: { name: 'Galecall Waistguard' },
      // The stablemaster's riding-skill service entry (buyItem delegates to
      // learnRiding; never lands in the bags).
      riding_training: { name: 'Riding Training' },
      // Collectible mount reins (boss drops; src/sim/mounts.ts mountOwned).
      // reins_valorsteed is the one bought from the stablemaster, not looted.
      reins_valorsteed: { name: 'Reins of the Valorsteed' },
      reins_grag_bear: { name: 'Reins of the Goliath Grag-Bear' },
      reins_stalkglider_snail: { name: 'Reins of the Moss-Shell Stalk-Glider' },
      reins_aether_hover_cycle: { name: 'Ignition Key: Aether-Jouster Hover-Cycle' },
      reins_shadowjump_toad: { name: 'Reins of Kama-Kage the Shadow-Jump Toad' },
      reins_stormfeather_griffin: { name: 'Reins of the Sky-Reach Stormfeather' },
      reins_thunderstrut_gobbler: { name: 'Reins of Thunderstrut the Grand Gobbler' },
      reins_riftbound_boulder: { name: 'Bindstone of the Riftbound Boulder' },
      // Ignivar raid legendary drops (Varkhul the Forgefather); dev-give-only
      // until the raid loot pass wires them.
      varkhul_forgebreaker: { name: 'Forgebreaker, Engine of Varkhul' },
      varkhul_emberward: { name: 'Emberward, Bulwark of Varkhul' },
      // The trinket slot's items (src/sim/content/trinkets.ts TRINKET_ITEMS).
      bastion_sigil: { name: 'Bastion Sigil' },
      mooring_stone: { name: 'Mooring Stone' },
      menders_hourglass: { name: "Mender's Hourglass" },
      wellspring_seed: { name: 'Wellspring Seed' },
      paired_talons: { name: 'Paired Talons' },
      hunters_tally: { name: "Hunter's Tally" },
      stormjar: { name: 'Stormjar' },
      echoing_lens: { name: 'Echoing Lens' },
      gamblers_die: { name: "Gambler's Die" },
      sundered_prism: { name: 'Sundered Prism' },
      wayfarers_lodestone: { name: "Wayfarer's Lodestone" },
      medallion_of_defiance: { name: 'Medallion of Defiance' },
      duelists_brand: { name: "Duelist's Brand" },
      // The Crucible of the Last Spring raid trinkets (Ignivar and Varkhul).
      forgefathers_temper: { name: "Forgefather's Temper" },
      kindling_orb: { name: 'Kindling Orb' },
      molten_fletching: { name: 'Molten Fletching' },
      last_flame_lantern: { name: 'Last Flame Lantern' },
      heart_of_the_crucible: { name: 'Heart of the Crucible' },
      // The Sunken Bastion's heroic Gaoler Ossick.
      gaolers_iron_key: { name: "Gaoler's Iron Key" },
      // The Wildheart Basin's heroic Fanglord Beastmaster and Gorgebloom.
      fanglords_whistle: { name: "Fanglord's Whistle" },
      gorgebloom_seedpod: { name: 'Gorgebloom Seedpod' },
      // The Gravewyrm Sanctum's heroic Korgath, Velkhar and Korzul.
      foremans_last_link: { name: "Foreman's Last Link" },
      phial_of_the_tithe: { name: 'Phial of the Tithe' },
      quenchwater_flask: { name: 'Quenchwater Flask' },
      // Faction Quartermaster vendor items
      rift_watchers_band: { name: "Rift Watcher's Band" },
      rift_surveyors_satchel: { name: "Rift Surveyor's Satchel" },
      riftwalkers_tunic: { name: "Riftwalker's Tunic" },
      riftwarden_voidblade: { name: "Riftwarden's Voidblade" },
      champion_rift_band: { name: "Champion's Rift Band" },
      order_prayer_beads: { name: 'Order Prayer Beads' },
      vestments_of_the_acolyte: { name: 'Vestments of the Acolyte' },
      templar_dawn_shield: { name: "Templar's Dawn Shield" },
      dawnkeeper_consecrated_mace: { name: "Dawnkeeper's Consecrated Mace" },
      champion_dawn_medallion: { name: "Champion's Dawn Medallion" },
      automaton_cog_ring: { name: 'Automaton Cog Ring' },
      clockwork_tinkers_pack: { name: "Clockwork Tinker's Pack" },
      artificers_welding_cowl: { name: "Artificer's Welding Cowl" },
      forgemaster_crag_cleaver: { name: "Forgemaster's Crag Cleaver" },
      champion_forged_loop: { name: "Champion's Forged Loop" },
      // Faction ladder rework (world-quest reputation): the periphery rows
      // and the four learned formulas, docs/design/factions.md.
      tidewatchers_locket: { name: "Tidewatcher's Locket" },
      riftwalkers_cord: { name: "Riftwalker's Cord" },
      riftwalkers_treads: { name: "Riftwalker's Treads" },
      formula_riftwalkers_grace: { name: "Formula: Riftwalker's Grace" },
      riftwardens_pendant: { name: "Riftwarden's Pendant" },
      acolytes_signet: { name: "Acolyte's Signet" },
      cord_of_the_dawn: { name: 'Cord of the Dawn' },
      dawnlit_slippers: { name: 'Dawnlit Slippers' },
      formula_dawnfire_etching: { name: 'Formula: Dawnfire Etching' },
      formula_dawns_benediction: { name: "Formula: Dawn's Benediction" },
      champions_dawn_loop: { name: "Champion's Dawn Loop" },
      dawnkeepers_circle: { name: "Dawnkeeper's Circle" },
      cogwork_choker: { name: 'Cogwork Choker' },
      forgemasters_girdle: { name: "Forgemaster's Girdle" },
      forgemasters_sabatons: { name: "Forgemaster's Sabatons" },
      formula_piston_drive: { name: 'Formula: Piston Drive' },
      forgewall_gorget: { name: 'Forgewall Gorget' },
    },
    itemSets: itemSetEntityText,
    mobs: {
      ...worldNames.en.entities.mobs,
      ...mergeEntities.en.mobs,
      ...mergeExtra.en.mobs,
      water_elemental: { name: 'Water Elemental' },
      graveguard: { name: 'Graveguard' },
      necromancy_skeletal_warrior: { name: 'Skeletal Warrior' },
      necromancy_bone_mage: { name: 'Bone Mage' },
      necromancy_gravewing: { name: 'Gravewing' },
    },
    npcs: { ...worldNames.en.entities.npcs, ...mergeExtra.en.npcs },
    quests: {
      ...worldNames.en.entities.quests,
      ...mergeEntities.en.quests,
      ...mergeExtra.en.quests,
    },
    dungeons: { ...worldNames.en.entities.dungeons, ...mergeExtra.en.dungeons },
    delves: { ...worldNames.en.entities.delves },
    letters: { ...worldNames.en.entities.letters },
  },
};

// The authoritative en shape. The generated dense table
// (the per-locale slices under src/ui/i18n.resolved.generated/) types every locale
// ": EnTranslations" so tsc still red-fails any missing or renamed key.
export type EnTranslations = typeof en;

// TranslationKey is the build-generated flat literal union of every dotted leaf
// path in `en` (./translation_keys.generated.ts, emitted by scripts/i18n_build.mjs;
// regenerate with `npm run i18n:gen`). It replaced the recursive computation
// `Leaves<typeof en, 6>`: the recursive union normalized to thousands of string
// literals plus 85 template-literal patterns (from the four Record-over-id entity
// subtrees: abilities, item sets, quest objectives, zone POIs), whose
// literal-times-pattern subsumption checks exceed TypeScript 7's native-compiler
// work budget (TS2590; issue #1868 is the durable evidence trail), and the
// patterns accepted ANY entity id, so a typo'd id type-checked. The generated
// union keeps every legal key, rejects typo'd entity ids (strictly stronger
// checking), and roughly halves tsc wall time. The sparse overlays stay typed
// `Partial<Record<TranslationKey, string>>`, so TranslationKey still reaches
// every overlay key. Leaves above stays exported for compatibility; it has no
// other instantiations repo-wide.
export type TranslationKey = import('./translation_keys.generated').TranslationKeyFlat;
export type InterpolationValue = string | number;
export type InterpolationValues = Record<string, InterpolationValue>;

// Deep-partial of the authoritative en shape. Non-English locales are dense
// ": typeof en" objects today; they are later relaxed to DeepPartial overlays.
export type DeepPartial<T> = T extends object ? { [P in keyof T]?: DeepPartial<T[P]> } : T;
