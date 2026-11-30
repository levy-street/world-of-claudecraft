import { courierStrings } from './courier';
// i18n source catalog - in-game HUD chrome strings that were previously hard-coded
// at their call sites (emote wheel/editor, swing timer, rest indicator, mobile
// controls, minimap/compass/clock widgets, DPS/HPS meters formatting). English
// values only; the locale translations live in src/ui/i18n.locales/<lang>.ts
// (the runtime-authoritative overlays), filled by the maintainer at release.
//
// Assembled into `en` by ./index.ts under the `hudChrome` namespace. Kept as its
// own module (no per-locale blocks) so new chrome keys are an English-only add.

import { armoryCollectionStrings, armorySkinStrings } from './armory';
import { cosmeticsStrings } from './cosmetics';
import { guildHallStrings } from './guild_hall';
import { professionTrainerStrings } from './profession_trainers';
import { weeklyRewardStrings } from './weekly_rewards';

export const hudChromeStrings = {
  courier: courierStrings,
  adventureGuide: {
    title: 'Adventure Guide',
    eyebrow: 'The expedition ledger',
    intro: 'Discover the world. Know your enemy. Choose your next adventure.',
    dungeons: 'Dungeons',
    raids: 'Raids',
    delves: 'Delves',
    search: 'Search adventures',
    eligible: 'My level',
    catalogueCount: '{count} adventures',
    catalogueCountPlural: { one: '{count} adventure', other: '{count} adventures' },
    empty: 'No adventures match these filters.',
    reset: 'Clear filters',
    delve: 'Delve',
    delveTravel:
      'Enter at the delve entrance. Choose your tier at the local board; automatic matchmaking is not available.',
    dungeonTravel: 'Explore the encounters below, then choose a group or travel to the entrance.',
    raidTravel: 'Gather your raid, review the encounters and check your lockout before entering.',
    soloTravel: 'A solo adventure. Travel to the entrance to begin.',
    browseOnly: 'Travel to entrance',
    findGroup: 'Find a group',
    inspectLoot: 'Loot preview',
    lootClass: 'Class',
    lootSpec: 'Specialization',
    allSpecs: 'All specializations',
    allClasses: 'All classes',
    lootHint:
      "Usable gear with the selected specialization's stat affinity. General rewards remain visible. Drop chances use the full loot table.",
    lootEmpty: 'No equipment matches this class and specialization.',
    fullTableRoll: 'One item from the full loot table',
    encountersCount: '{count} encounters',
    tiers: 'Available tiers: {tiers}',
  },
  expeditions: {
    bell: 'Open Groups: {count} notifications',
    bellCount: {
      one: 'Open Groups: {count} notification',
      other: 'Open Groups: {count} notifications',
    },
    alerts: 'Alerts',
    groups: 'Groups',
    rewards: 'Rewards',
    sections: 'Expedition sections',
    noAlerts: 'No expedition alerts need your attention.',
    findGroup: 'Find a Group',
    recruitPlayers: 'Recruit Players',
    recruitIntro: 'Choose your dungeon and group goal. Review your listing, then publish it.',
    recruitDungeon: 'Dungeon',
    recruitDifficulty: 'Difficulty',
    recruitPreview: 'Listing preview',
    recruitPublish: 'Publish Group',
    recruitPublishing: 'Publishing your group...',
    recruitBeforeEntry:
      'You can recruit before entering the dungeon. Publishing does not teleport your group.',
    recruitUnconfirmed:
      'Your listing has not been confirmed. Check your connection or chat messages, then try again.',
    recruitLoading: 'Loading your recruitment options...',
    recruitAlreadyOpen: 'Your recruitment is already open. Manage your group instead.',
    recruitExistingRun: 'You already have an expedition. Manage its recruitment from Your Group.',
    recruitLeaveQueue: 'Leave the matchmaking queue before publishing your own group.',
    recruitFinishProposal: 'Respond to your matchmaking invitation before publishing a group.',
    recruitCancelRequests: 'Withdraw your pending join requests before publishing your own group.',
    recruitNoActivities: 'No dungeons have room for your group at its current levels.',
    recruitNoRoles: 'No compatible roles are available for your character.',
    recruitInvalidNote: 'Use up to 120 characters without control characters in your note.',
    manageRecruitment: 'Manage Recruitment',
    formingGroup: 'Forming Group',
    groupGathering: 'Your group is forming. Gather at the dungeon entrance when ready.',
    groupChooseDungeon: 'Choose a dungeon for your group, then recruit any missing players.',
    waitForLeader: 'Your group leader can choose a dungeon and open recruitment.',
    recruitmentNext: 'Recruitment is open. Gather your group at the dungeon entrance when ready.',
    findGroupNext: 'You are not in a group. Find one to start an expedition.',
    awaitingReply: 'Waiting for replies from {count} groups.',
    requestSent: 'Request sent. Waiting for the group leader to respond.',
    readyToTravel: 'Your group is ready. Travel to the dungeon when you are ready.',
    groupRecruiting: 'Your expedition is in progress. Recruitment is open.',
    groupInProgress: 'Your expedition is in progress.',
    title: 'Open Expeditions',
    entryTitle: 'Run solo or open your group?',
    entryBody: 'Start now. You can open your group later at any time.',
    solo: 'Run Solo',
    open: 'Open Group',
    closeRecruitment: 'Close Recruitment',
    travel: 'Travel to Group',
    request: '{name} wants to join as {role}.',
    level: 'Level {level}',
    accept: 'Accept',
    decline: 'Decline',
    acceptPlayer: 'Accept Player',
    declinePlayer: 'Decline Player',
    chooseRole: 'Your role',
    send: 'Send Request',
    confirmRequest: 'Confirm Request',
    chooseRoleAction: 'Choose Role',
    cancel: 'Cancel',
    pending: 'Request pending',
    join: 'Request to Join',
    leader: 'Led by {name}',
    members: '{current}/{total} players',
    progress: '{defeated}/{total} bosses defeated',
    needed: 'Suggested roles: {roles}',
    close: 'Close',
    empty: 'No open expeditions right now.',
    finder: 'Open Dungeon Finder',
    groupsCount: 'Open groups: {count}',
    requestsCount: 'Join requests: {count}',
    yourGroup: 'Your group',
    otherGroups: 'Other groups',
    manageGroup: 'Your expedition and join requests',
    browseGroups: 'Choose a group to help',
    noCurrentGroup: 'You are not in an expedition.',
    noCurrentGroupHint: 'Enter a dungeon or request to join a group.',
    recruitmentOpen: 'Recruitment open',
    recruitmentClosed: 'Recruitment closed',
    groupRoster: 'Group members',
    noRequests: 'No pending join requests.',
    requestsCombat: 'Requests are waiting. Review them after combat.',
    expires: 'Expires in {time}',
    waiting: 'Waiting for {name} to respond.',
    outcomeAccepted: '{name} accepted your request. Use Travel to Group when ready.',
    outcomeDeclined: '{name} declined your request.',
    outcomeExpired: 'Your request expired. You can send a new request.',
    outcomeCancelled: 'You cancelled your request.',
    outcomeClosed: 'That group is no longer accepting your request.',
    editDetails: 'Edit Group Details',
    purpose: 'Group goal',
    purposeFirstTime: 'First time',
    purposeRelaxed: 'Relaxed run',
    purposeClear: 'Complete the dungeon',
    purposeNeedsHelp: 'Need help',
    note: 'Short note (optional, up to 120 characters)',
    saveDetails: 'Save Details',
    available: 'Available to Help',
    stopHelping: 'Stop Helper Alerts',
    helperRoles: 'Roles you offer',
    helperOn: 'Helper alerts are on. You still choose which group to join.',
    helperPaused: 'Helper alerts pause while you are grouped, queued or have a pending request.',
    helperFound: '{count} compatible groups are looking for help.',
    viewGroups: 'View Groups',
    sound: 'Play a sound for new groups and applications',
    shop: 'Queue Point Shop',
    backToGroups: 'Back to Groups',
    shopIntro: 'A reward for every helping hand',
    shopDescription: 'Spend the points you earn helping other players complete their expeditions.',
    shopCollection: 'Bell Collection',
    shopOwned: 'In your collection',
    shopLocked: 'Available to unlock',
    shopRules: 'How to earn points',
    pendingRequests: 'Your pending requests: {count}/5',
    multiApplyHint: 'Request up to five groups. Joining one withdraws your other requests.',
    multiApplyLimit: 'You already have five pending requests. Cancel one to request another group.',
    points: 'Queue Points: {count}',
    dailyPoints: 'Earned today: {earned}/{cap}',
    rewardRules:
      'Helpers earn 5 points per qualifying boss and 10 for completion, paid when they complete the dungeon. Deal, heal or take effective damage worth at least 1% of each boss health to qualify. Each boss and completion pays once per dungeon difficulty per day, up to 60 points per day. Joining or waiting at the entrance gives no points.',
    rewardScope:
      'Bell finishes are permanent cosmetics for this character. They do not change gameplay.',
    bronze: 'Bronze bell',
    silver: 'Silver bell',
    gold: 'Gold bell',
    price: '{count} Queue Points',
    buy: 'Buy and Equip',
    equip: 'Equip',
    equipped: 'Equipped',
    defaultBell: 'Use Default Bell',
    dismiss: 'Dismiss',
  },
  framePresets: {
    apply: 'Apply',
    pickerLabel: 'Frame Presets: {name}',
    overwrite: 'Overwrite Preset',
    overwriteBody: 'Replace the saved preset "{name}" with your current layout?',
    current: 'Current Layout',
    new: 'New Preset',
    empty: 'No saved presets',
    deleteNamed: 'Delete {name}',
    deleteBody: 'Delete the frame preset "{name}"?',

    title: 'Frame Presets',
    name: 'Preset Name',
    slot: 'Preset {slot}',
    remove: 'Delete',
    saved: 'Done.',
    failed: 'Could not save or load the preset.',
  },
  frameMenus: {
    hide: 'Hide Frame',
    units: 'Unit Frames',
    bars: 'Action Bars',
    trackers: 'Trackers',
    auras: 'Auras',
    combat: 'Combat Displays',
    other: 'Other HUD Elements',
    options: 'Frame Options',
    allOptions: 'All Frame Options',
    independentTarget: 'Lock Target of Target to Target',
  },
  focusTargets: {
    showEmpty: 'Show Empty Focus Frames',
    assignHint: 'Select a target. Press {key} or click {button}.',
    assignClickHint: 'Select a target. Click {button}.',
    ally: 'Ally',
    enemy: 'Enemy',
    unset: 'Unset Focus',
    frame1: 'Focus 1',
    frame2: 'Focus 2',
    frame3: 'Focus 3',
    assign: 'Set focus {slot}',
    target: 'Target focus {slot}',
  },
  professionTrainers: professionTrainerStrings,
  weeklyRewards: weeklyRewardStrings,
  guildHall: guildHallStrings,
  // The scheduled ferries (Eastbrook to Moonrest, Wickharbor to Wyrmwatch;
  // src/ui/hud/transport/):
  // the timetable panel near the docked ship and the sailing line aboard.
  // {dest} is the destination town's localized POI label; {time} a m:ss
  // countdown.
  ferry: {
    regionLabel: 'Ferry timetable',
    departsIn: 'The ferry to {dest} departs in {time}',
    castingOff: 'The ferry to {dest} is casting off',
    boardHint: 'Stand on its deck when it sails. The crossing is free.',
    sailing: 'Sailing to {dest}',
    portLabel: '{port} ferry to {dest}',
    portTitle: '{port} ferry port',
    destination: 'Destination: {dest}',
    boardNow: 'Board now',
    arrivesIn: 'Ferry arrives in {time}',
    scheduleUnavailable: 'Ferry timetable unavailable.',
  },
  materialStackSelectionUnavailable: 'That material selection is no longer available.',
  // The Shardpike bar: the second action bar the Mirefen world boss's level-spread
  // mechanic is reached through (src/ui/hud/shardpike/). Three verbs on a quest tool, not
  // abilities, so they have no spellbook entry to borrow a name or a tooltip from.
  //
  // Every number in these tooltips is a {placeholder} the bar resolves from the sim's own
  // constants (src/sim/lance_balance_core.ts). A literal here would read correctly on the
  // day it was written and quietly lie after the first retune.
  //
  // The thrust window's placeholder is {seconds}, NOT {window}: a `{`-wrapped bare
  // `window` is indistinguishable from a browser-global reach to the src/ui host-purity
  // sweep (UI_HOST_VALUE_RE in tests/architecture.test.ts), and it flags this catalog plus
  // every resolved locale bundle the key lands in.
  shardpike: {
    braceLabel: 'Couch the Shardpike',
    braceTooltip:
      'Plant the butt and hold the point up. Your strafe keys are the balance stick: the beam drifts on its own, and every slam he lands kicks it. Hold it off the rails for {set} seconds to set the pike. Needs solid ground, and not from the saddle.',
    thrustLabel: 'Barrowglass Thrust',
    thrustTooltip:
      'Drive the set pike through the eye for {damage} damage. Nothing scales it: not your level, not your attack power, not the pike. Blinds the Foreman and strips Barrowhide, so every other weapon in the mire finally bites. Only a set pike can deliver it, within {reach} yards, and the window lasts {seconds} seconds.',
    // The brace tooltip once the turn keys and the on-screen keycaps lean too (the strafe
    // keys alone left players who had bound Q/E to the action bar with no stick at all).
    braceTooltipLean:
      'Plant the butt and hold the point up. Lean with your strafe or turn keys, or hold the two keys above the beam: each pushes the marker toward its side. The beam drifts on its own, and every slam he lands kicks it. Keep it off the rails for {set} seconds to set the pike. Needs solid ground, and not from the saddle.',
    releaseLabel: 'Ground the Shardpike',
    releaseTooltip:
      'Lower the pike and step out of the brace, the same as jumping. You lose the set but pay no penalty: you can couch it again right away. Only a thrust, a fumble, a broken stance or a missed window rests the pike, for {rest} seconds.',
    // Why a greyed verb is greyed (src/ui/hud/shardpike/shardpike_tooltip.ts). Deliberately
    // clock-free: the hover card is resolved once when the pointer arrives and never
    // refreshed, so a number in here would freeze while the one on the icon kept ticking.
    // Each one names the fix rather than only the obstacle, since a player reading it is
    // mid-fight and looking for the next press.
    whyResting:
      'The pike is being re-set after a thrust, a fumble, a broken stance or a missed window. Wait out the timer on the icon.',
    whyAlreadyCouched: 'The pike is already couched. Ground it before you re-set.',
    whyNotSet: 'The pike is not set. Couch it and hold it steady first.',
    whyNothingCouched: 'Nothing to ground: the pike is not couched.',
    beamLabel: 'Shardpike balance',
    beamStatus: 'Pike balance {balance}, set {set} percent.',
    beamDanger: 'Pike balance {balance}, about to fumble.',
    // The loud one-line prompt (src/ui/hud/shardpike/shardpike_prompt_view.ts). Exactly one
    // shows at a time, so each has to stand alone: name the action, name the target, and
    // where a clock is the reason for waiting, show the clock. Written as commands, because
    // a player reading this is mid-fight and looking for an instruction, not a description.
    promptStrike: 'STRIKE THE EYE now, {seconds}s',
    promptHoldSteady: 'Hold the pike steady with your strafe keys',
    promptCatchIt: 'Catch it, the pike is going over',
    promptEyeOut: 'The eye is out, {seconds}s: hit him with everything',
    promptSealed: 'His eye is shut. It opens again in {seconds}s',
    promptResetting: 'Re-setting the pike, {seconds}s',
    promptCloser: 'Get within reach of the Foreman, {yards} yards out',
    promptBrace: 'Couch the Shardpike, then hold it steady',
    promptFindBoss: "Skerrit's Shardpike: put out the Foreman's eye with it",
    promptFindBossMuster: "The muster's Shardpike: put out the Foreman's eye with it",
    // Beside the muster's weapon rack with no pike in hand (shardpike_prompt_view.ts):
    // the interact key when one is bound, the click alone when none is, the tap on touch.
    promptTakePike: 'Press {key} or click the rack to take a Shardpike',
    promptTakePikeClick: 'Click the rack to take a Shardpike',
    promptTakePikeTap: 'Tap the rack to take a Shardpike',
    // A level 20 at the rack (src/sim/muster_pike.ts MUSTER_PIKE_MAX_LEVEL): the pikes are
    // the low levels' job, so the prompt says so instead of offering one.
    promptPikeLevelCap: 'The muster lends its pikes only to level {level} or lower',
    promptHoldSteadyLean: 'Hold the pike steady: lean with {left} and {right}',
    // The two press-and-hold keycaps above the beam (shardpike_lean_view.ts): their
    // accessible names, with the bound key when there is one.
    leanLeft: 'Lean left',
    leanRight: 'Lean right',
    leanLeftKey: 'Lean left ({key})',
    leanRightKey: 'Lean right ({key})',
    promptTally: '{count} put out',
    promptLabel: 'Shardpike instruction',
    blindBanner: 'BARROWHIDE BROKEN',
    // The drill yard's effigy, the Straw Foreman (src/sim/muster_effigy.ts): the same
    // ladder with the lantern in its eye as the target, and the banner a landed thrust
    // raises there (the lesson the whole yard exists to teach).
    effigyBanner: 'BLINDED! NOW THE WHOLE RAID HITS HARD',
    promptStrikeLantern: 'STRIKE THE LANTERN now, {seconds}s',
    promptLanternOut: 'The lantern is out, {seconds}s: hit it with your own weapon',
    promptCloserEffigy: 'Get within reach of the Straw Foreman, {yards} yards out',
  },
  vehicle: {
    title: 'North Watch Cannon',
    objective: 'Defend the north watch',
    lastKeepTitle: 'The Last Keep Cannon',
    lastKeepObjective: 'Defend the approach to The Last Keep',
    cannonball: 'Cannonball',
    grapeshot: 'Grapeshot',
    incendiary: 'Incendiary Shot',
    integrity: 'Cannon integrity',
    exit: 'Leave cannon',
    wave: 'Wave {wave}/{total}',
    endlessWave: 'Endless wave {wave} (round {round})',
    resultWaves: 'Waves held: {waves}.',
    enemies: 'Enemies remaining: {count}',
    countdown: 'Prepare: {seconds}',
    hint: 'Choose a shot, then click the ground to fire.',
    aim: 'Click to fire. Right click or Escape cancels aiming.',
    sapperWarning: 'Sapper incoming! Stop the explosive carrier before it reaches the line.',
    chargeWarning: 'Commander orders a charge! All surviving enemies move faster.',
    armorHint: 'Break the silver shields with Cannonball, then use Incendiary Shot.',
    exposedHint: 'Broken armor: Incendiary Shot deals double damage.',
    barrelHint: 'Shoot the marked powder barrels when enemies gather around them.',
    barrelRules:
      'Direct hits ignite powder barrels: {damage} damage within {radius} yards, with chain explosions.',
    armorRules:
      'Armored troops take {reduction} less damage until Cannonball breaks their armor. Broken armor takes {bonus} more fire damage.',
    shake: 'Camera shake',
    gold: 'Gold medal',
    silver: 'Silver medal',
    bronze: 'Bronze medal',
    failed: 'Defense failed',
    result: '{medal}: integrity {integrity}, accuracy {accuracy}.',
    medalRules:
      'Gold: at least {goldIntegrity} integrity and {goldAccuracy} accuracy. Silver: {silverIntegrity} and {silverAccuracy}. Any other victory earns Bronze. Enemy or barrel hits count; each shot counts once. Medals grant no extra money.',
    shotDamage: 'Deal {damage} damage to each enemy within {radius} yards of the impact.',
    shotSlow: 'Slow enemies hit by {amount} for {seconds} sec.',
    shotBurn:
      'Leave fire for {seconds} sec, dealing {damage} damage each second to enemies standing in it.',
    shotTiming:
      'Cooldown: {cooldown} sec. Impact after {flight} sec. All shots share {recovery} sec recovery.',
    shotRules:
      'Aim inside the marked field. No mana cost. Damage does not scale with gear or talents.',
  },
  warlock: {
    doomLabel: 'Condemnation',
    fateThreadsLabel: 'Fate Threads',
    // The doom meter's per-frame move/lock strings retired with its private
    // mover: the frame rides the shared interfaceUnlock chrome now, and its
    // name chip reuses doomLabel above (the mechanic's own in-game name).
    doomEmptyStatus: '{value} of {max} Condemnation.',
    doomStatus: '{value} of {max} Condemnation; {remaining}.',
    fateThreadsStatus: '{value} of {max} Fate Threads.',
    fateThreadsConsumeReady:
      'Three Fate Threads: Consume can weave them into additional Condemnation.',
    fateThreadsSentenceReady:
      'Three Fate Threads: Sentence can consume them for 18% increased damage.',
  },
  priest: {
    gloomtitheLabel: 'Gloomtithe',
    bombLabel: 'Tithe Bomb',
    gloomtitheStatus: '{value} of {max} Gloomtithe',
    bombStatus: '{value} of {max} Tithe Bomb charges',
    bombReady: 'Ready',
    chargeCount: '{value} / {max}',
    gloomtitheTooltip:
      'Gloomtithe: up to 5 spendable charges. Void Rupture consumes 3; Vampiric Touch consumes 2 for 30% more damage; Call Tithefiend consumes your bank. Generating charges also fills Tithe Bomb, even while this bank is full.',
    bombTooltip:
      'Tithe Bomb: generate 20 Gloomtithe to prepare one bomb. Spending Gloomtithe does not add progress. Progress lasts between fights. Dying or starting a raid boss resets it. A completed cast consumes the bomb; cancelling keeps it.',
  },
  procOverlay: {
    soulFragmentsMeter: 'Soul Fragments',
    ruinMeter: 'Wrack',
    ruinStatus: '{value} of {max} Wrack',
  },
  // Combo Points meter (#combo-row): the 0-5 pip row next to the player frame
  // for the energy-resource classes. Kept NON-WORDY (no run of four-plus
  // lowercase after stripping {tokens}) so an English-filled non-Latin locale
  // does not trip the M16 untranslated-leak guard, the same convention as
  // unitFrame below. The live "N of max" valuetext reuses the generic
  // auraEffect.resourceCount status pattern rather than a second wordy key.
  comboMeter: {
    label: 'CP',
  },
  spectate: {
    banner: 'Spectating {name}',
  },
  // The realm message of the day (/motd, server/realm_motd.ts): the chat line
  // every player sees at login and whenever an admin changes it ({text} is the
  // admin's message, spliced verbatim), plus the admin's command feedback.
  realmMotd: {
    line: 'Message of the day: {text}',
    updated: 'Message of the day updated.',
    cleared: 'Message of the day cleared.',
    none: 'No message of the day is set.',
    usage: 'Usage: /motd "<message>" to set it, /motd clear to remove it.',
    tooLong: 'The message of the day is limited to {max} characters.',
    saveFailed: 'The message of the day could not be saved and will not survive a restart.',
  },
  // Raid/party ready-check prompt (the leader ran /ready). The buttons answer the
  // yes/no prompt; the outcome is announced in chat by the sim.
  readyCheck: {
    title: 'Ready Check',
    close: 'Close',
    prompt: '{name} has started a ready check. Are you ready?',
    ready: 'Ready',
    notReady: 'Not Ready',
    status: 'Ready: {ready}/{total}',
    waiting: 'Waiting for responses...',
    memberReady: '{name} is ready.',
    memberNotReady: '{name} is not ready.',
    memberPending: '{name} has not responded yet.',
    result: 'Ready check: {ready} ready, {notReady} not ready, {noResponse} no response.',
    notInPartyError: 'You must be in a party to start a ready check.',
    inProgressError: 'A ready check is already in progress.',
  },
  pullTimer: {
    start: 'Pull in {seconds} sec!',
    cancel: 'Pull cancelled.',
    countdown: '{seconds}',
    pull: 'PULL!',
  },
  // WoW-style death loop overlay (release -> ghost run -> resurrect). The release
  // button and "You have died." title reuse the hud.core.* keys; these are the
  // ghost-state additions shown once the spirit has been released.
  death: {
    resurrectAtCorpse: 'Resurrect at Corpse',
    // The death screen's PvP Resurrect button (src/sim/pvp/pvp_resurrect.ts): shown
    // only after a death a hostile player had a hand in, outside instances.
    pvpResurrect: 'PvP Resurrect',
    pvpResurrectTitle:
      "Revive at the nearest graveyard at full health, without a new Keeper's Toll.",
    // The button and the panel line while the PvP Resurrect wait runs, then once it
    // is over ({seconds} is a durationText value from PVP_RESURRECT_WAIT_SECONDS).
    pvpResurrectWaitButton: 'PvP Resurrect ({seconds})',
    pvpResurrectWaitNote:
      'You can PvP Resurrect in {seconds}: you will rise at the nearest graveyard.',
    pvpResurrectReadyNote: 'PvP Resurrect is ready: you will rise at the nearest graveyard.',
    // RETIRED in place: the ghost prompt's Pale Keeper button is gone (the ghost
    // talks to the Keeper instead). The key stays, already filled in all 20
    // locales, per the hud.core.mobileTarget retired-but-translated precedent.
    resurrectAtHealer: "The Pale Keeper (Keeper's Toll)",
    // The standing top-of-screen line for the whole ghost run (#ghost-hint).
    // WORDY by M16, so the five non-Latin overlays carry real fills.
    ghostHint: 'Run to the location of your death or talk to the Pale Keeper to revive',
    spiritHealerAlive: 'The Pale Keeper watches over the dead. You are still among the living.',
    // The Pale Keeper's two-step revive (keeper_revive_dialog_core.ts). Step one is
    // the Keeper's dialogue, opened by talking to it; step two is the confirmation
    // Revive Me opens. Both are worded for whether the Toll lands on this character:
    // a levelled hero is never told a waiver exists, a newcomer is told the Toll
    // exists but that they are spared it. The corpse run stays one-tap: it carries
    // no penalty, so a confirm there would only add friction. The four bodies are
    // WORDY by M16, so the five non-Latin overlays carry real fills.
    keeperTalkTitle: 'The Pale Keeper',
    keeperTalkBody:
      "I can raise you where you stand, but my Toll comes with it: the Keeper's Toll reduces all of your attributes by 75%, for up to 10 minutes at higher levels. Walking your spirit back to where you fell revives you with no penalty.",
    keeperTalkSparedBody:
      'I can raise you where you stand. My Toll would normally come with it, a weakening of all you are for a time, but you are new to this world, so I will spare you it. Walking your spirit back to where you fell revives you with no penalty either way.',
    keeperTalkAccept: 'Revive Me',
    keeperTalkLeave: 'Leave',
    healerConfirmTitle: "Accept the Keeper's Toll?",
    // RETIRED in place: the single confirm's body, superseded by the two level-aware
    // bodies below (the hud.core.mobileTarget retired-but-translated precedent).
    healerConfirmBody:
      "The Pale Keeper will revive you here, but the Keeper's Toll reduces all of your attributes by 75%, for up to 10 minutes at higher levels. Walking your spirit back to your corpse revives you with no penalty.",
    keeperConfirmBody:
      "Are you sure? The Pale Keeper will revive you, but you will be weaker for it: the Keeper's Toll reduces all of your attributes by 75% until it fades, up to 10 minutes at higher levels.",
    keeperConfirmSparedTitle: 'Let the Keeper raise you?',
    keeperConfirmSparedBody:
      "Are you sure? The Pale Keeper will revive you here. You are below level 10, so the Keeper's Toll will not weaken you this time.",
    healerConfirmAccept: 'Revive Me',
    healerConfirmCancel: 'Cancel',
  },
  // The note over the 3D view while a WebGL context restore holds the world
  // draw (src/ui/graphics_restore_note_controller.ts): the browser lost and
  // gave back the graphics context, and the visible scene is being prepared
  // again. A status line, not a warning: the HUD stays live under it.
  graphicsRestore: {
    note: 'Restoring graphics',
  },
  // Wiki launcher (#mm-wiki, the Esc-menu row, the mobile More tray). The
  // button label reuses nav.wiki; these are the confirm dialog's strings
  // (confirm-first so a mid-fight tap never opens the browser by accident).
  wiki: {
    confirmTitle: 'Open the Wiki?',
    confirmBody:
      'This opens the World of ClaudeCraft wiki in your browser. The game keeps running.',
    confirmOpen: 'Open Wiki',
    confirmCancel: 'Cancel',
  },
  // Countdown-to-graveyard recovery. Stable event phases/reasons come from the
  // authoritative sim; new semantics use new keys so stale safe-spot translations
  // cannot be shown while locale fills catch up.
  unstuck: {
    menuButton: 'Unstuck',
    help: 'Recovery: /unstuck starts a stationary countdown to move you to a nearby reachable safe spot.',
    helpAtGraveyard:
      "Recovery: /unstuck starts a stationary countdown, then sends your spirit to the nearest graveyard. Returning through the Pale Keeper requires The Keeper's Toll.",
    // v0.32.1: Unstuck no longer kills, and charges Unstuck Sickness instead of routing
    // through the Pale Keeper. New key, because the shipped locale rows for the one above
    // still promise the old outcome.
    helpUnstuckSickness:
      'Recovery: /unstuck starts a stationary countdown, then moves you to the nearest graveyard, reviving you if you had fallen. It leaves you with Unstuck Sickness for up to 5 minutes.',
    // v0.44.0: the first use in an hour is free and only a repeat inside the window
    // charges the sickness. New key for the same reason again: the shipped rows above
    // promise a charge on every use.
    helpUnstuckWindow:
      'Recovery: /unstuck starts a stationary countdown, then moves you to the nearest graveyard, reviving you if you had fallen. The first use in an hour is free. Use it again within an hour of the last and it leaves you with Unstuck Sickness for up to 5 minutes.',
    started:
      'Unstuck in {seconds} seconds. Moving, fighting, taking damage, or starting another action cancels it.',
    countdown: 'Unstuck: {seconds}',
    completed: 'Moved to the nearest reachable safe spot.',
    completedAtGraveyard:
      "Your spirit has returned to the nearest graveyard. Speak to the Pale Keeper to accept The Keeper's Toll.",
    revivedAtGraveyard:
      "You have been returned to the nearest graveyard and revived. The Keeper's Toll weighs on you.",
    // The two v0.32.1 outcomes. Separate keys from the two above for the same reason as
    // helpUnstuckSickness: the shipped translations there name The Keeper's Toll.
    movedToGraveyard:
      'You have been moved to the nearest graveyard. Unstuck Sickness weighs on you.',
    revivedAtGraveyardUnstuck:
      'You have been moved to the nearest graveyard and revived. Unstuck Sickness weighs on you.',
    // v0.44.0: the same two outcomes when no sickness was charged (the first use in an
    // hour). They warn about the repeat instead of announcing a debuff that never landed.
    movedToGraveyardFree:
      'You have been moved to the nearest graveyard. Using Unstuck again within the hour will leave you with Unstuck Sickness.',
    revivedAtGraveyardFree:
      'You have been moved to the nearest graveyard and revived. Using Unstuck again within the hour will leave you with Unstuck Sickness.',
    cancelledMoved: 'Unstuck cancelled because you moved.',
    cancelledDamaged: 'Unstuck cancelled because you took damage.',
    cancelledCombat: 'Unstuck cancelled because you entered combat.',
    cancelledBusy: 'Unstuck cancelled because you started another action.',
    cancelledState: 'Unstuck cancelled because your state changed.',
    cancelledDisconnected: 'Unstuck cancelled because you disconnected.',
    noSafePosition: 'No reachable safe spot was found nearby. You were not moved.',
    alreadyActive: 'Unstuck is already counting down.',
    alreadySafe: 'You are already in a safe, reachable position.',
    cooldown: 'Unstuck will be ready in {seconds} seconds.',
    dead: 'You cannot use Unstuck while dead or in spirit form.',
    combat: 'You cannot use Unstuck during combat.',
    controlled: 'You cannot use Unstuck while movement is impaired.',
    standStill: 'Stand still on solid ground before using Unstuck.',
    standStillAnywhere: 'Stand still before using Unstuck.',
    busy: 'Finish your current action before using Unstuck.',
    unavailable: 'Unstuck is unavailable in your current state.',
  },
  // Floating combat text self-notes (proc consume labels, absorb readout).
  fct: {
    absorbed: 'Absorbed ({amount})',
    cheap: 'Cheap!',
  },
  // Overhead emote display names (wheel tooltips/labels, editor items, overhead
  // bubble text). Source ids/order mirror OVERHEAD_EMOTES in world_api.ts.
  emotes: {
    wave: 'Wave',
    laugh: 'LOL',
    question: 'Bro?',
    cheer: 'Cheer',
    dance: 'Dance',
    point: 'Point',
    flex: 'Flex',
    salute: 'Salute',
    cry: 'Cry',
    bow: 'Bow',
    clap: 'Clap',
    roar: 'Roar',
    kneel: 'Kneel',
  },
  emoteWheel: {
    edit: 'Edit',
    label: 'Emotes',
  },
  emoteEditor: {
    title: 'Emotes',
    done: 'Done',
    close: 'Close emotes',
  },
  dailyRewards: {
    title: 'Daily Rewards',
    close: 'Close daily rewards',
    loading: 'Loading daily rewards...',
    error: 'Could not load daily rewards.',
    disabled:
      'Daily Rewards is currently disabled. We will announce updates to this feature in the Discord channel.',
    intro:
      'Hold enough WOC in your verified wallet to unlock daily rewards. Earn points with one daily spin and rotating tasks, then climb the daily leaderboard for a share of the prize pool.',
    disclaimer:
      'WOC price can move quickly. We recommend holding more than the $20 USD minimum so normal price swings do not lock you out. This is not financial advice.',
    prize: 'Prize Pool',
    reset: 'Reset',
    endsIn: 'Ends in {time}',
    remainingLessThanMinute: '<1m',
    remainingMinutes: '{minutes}m',
    remainingHoursMinutes: '{hours}h {minutes}m',
    remainingDaysHours: '{days}d {hours}h',
    score: 'Score',
    walletValue: 'Wallet Value (WOC)',
    // Intl already spells the currency; no code appended.
    usd: '{amount}',
    sol: '{amount} SOL',
    unknown: 'Unknown',
    spinTitle: 'Daily Spin',
    spinDialogTitle: 'Daily Reward Spin',
    spinClose: 'Close daily spin',
    spinReady: 'One spin is ready.',
    spinClaimed: 'Claimed: +{points} points.',
    spinResult: '+{points} points',
    spinButton: 'Spin',
    tasks: 'Tasks',
    taskMultiplier: 'x{multiplier} multiplier',
    oneVsOneExcluded: '1v1 matches do not grant daily reward points.',
    pointsGained: '{points} daily rewards points gained.',
    showChestButton: 'Show Chest',
    hideChestButton: 'Hide Chest',
    hideChestConfirmTitle: 'Hide Daily Rewards Chest?',
    hideChestConfirmBody:
      'This removes the chest shortcut from your HUD. Rewards, eligibility, and this panel stay available; you can bring the shortcut back from Options.',
    hideChestConfirmOk: 'Hide Chest',
    hideChestConfirmCancel: 'Cancel',
    leaderboard: 'Daily Leaderboard',
    totalPlayer: '{count} player today',
    totalPlayers: '{count} players today',
    history: 'Past Winners',
    noLeaders: 'No points yet.',
    noHistory: 'No payouts yet.',
    walletConnectTitle: 'Verify Wallet',
    walletConnectBody: 'Verify a Solana wallet with WOC to unlock daily rewards.',
    walletConnectButton: 'Verify Wallet',
    walletHoldTitle: 'Hold WOC',
    walletHoldBody: 'Hold at least {amount} USD in WOC to unlock daily rewards.',
    walletPriceBody: 'WOC pricing is unavailable right now. Check back shortly.',
    reason: {
      eligible: 'Rewards unlocked.',
      no_wallet: 'Connect a wallet with at least $20 USD in WOC.',
      under_minimum: 'Wallet is below the $20 USD WOC minimum.',
      price_unavailable: 'WOC price is unavailable, rewards are temporarily locked.',
      banned: 'You are banned from Daily Rewards. Reason: {reason}',
      bannedUntil:
        'You are banned from Daily Rewards for another {remaining}. Access returns {until}. Reason: {reason}',
    },
  },
  // The trade window's $WOC arm (docs/prd/woc/p2p-woc-trade.md): selling a
  // staged item to the player you are trading with, for $WOC.
  trade: {
    // The neutral end of a trade session, for when the business the window
    // existed for concluded elsewhere. Its sibling (hud.logs.tradeCancelled)
    // lives in the hud catalog; this one is here because hud_chrome is the
    // en-only domain, and a completed sale should not wait on twenty locale
    // blocks to stop calling itself cancelled.
    windowClosed: 'Trade window closed.',
    // The bags-side offer-quantity prompt (click a splittable stack while a
    // trade is open): the bank withdraw prompt's trade twin, so the prompt
    // copy mirrors hudChrome.bank.withdrawQuantity*, its step buttons reuse
    // hudChrome.bank.quantityStep*Aria, and the cancel reuses
    // itemUi.vendor.sellQuantityCancel. The hint rides under
    // itemUi.tooltip.clickTradeOffer on the stacks that get the prompt.
    offerQuantityHint: 'You will be asked how many to offer',
    offerQuantityTitle: 'Offer {item}',
    offerQuantityInput: 'Quantity to offer',
    offerQuantityConfirm: 'Offer',
    offerQuantityAll: 'Offer all',
    // The remove prompt (click an offered row in the trade window): the same
    // chrome as the offer prompt, counting units to take OFF the line.
    offerRemoveTitle: 'Remove {item}',
    offerRemoveInput: 'Quantity to remove',
    offerRemove: 'Remove',
    offerRemoveAll: 'Remove all',
    woc: {
      tabGold: 'Gold',
      tabWoc: '$WOC',
      // The currency switch's own accessible name (a group of two toggles),
      // never one toggle's label for the pair; and why the $WOC toggle is
      // off on the gold face (true for every cause the model refuses on).
      modesLabel: 'Payment currency',
      tabWocHint:
        'Paying in $WOC is available when your side of the table is empty and no gold is offered.',
      priceLabel: 'Price in USD',
      pricePlaceholder: '0.00',
      equivalent: 'About {tokens} $WOC at the current rate',
      // The compose face is the BUYER's (offering $WOC buys what the other
      // side staged), so its lines speak to the buyer; the seller's net rides
      // netLine on the review and waiting faces, where the seller commits.
      variableWarning:
        'The $WOC amount is a preview, not a fixed price. The exact number is set by a fresh quote when you pay.',
      feeLine: 'Exchange fee {fee}, taken out of the price.',
      netLine: 'You receive {net}',
      netLineBuyer: 'The seller receives {net}',
      sendOffer: 'Offer $WOC',
      offerSent: 'Offer sent. It expires in 10 minutes unless {name} accepts.',
      // The real expiry from the wire, when the server sends one.
      offerSentUntil: 'Offer sent. It expires at {time} unless {name} accepts.',
      incomingAccept: '{name} offers {price} for your items.',
      // Role-neutral: it renders on the buyer's compose face and on BOTH
      // review faces.
      notInstant:
        'A $WOC sale is not instant. The item moves into escrow once both sides accept, and reaches the buyer once payment is verified.',
      blockDisabled: 'The $WOC Exchange is not available on this realm.',
      blockNoWallet: 'Link and verify a wallet to sell items for $WOC.',
      blockPartnerUnknown: 'Checking whether that player can accept $WOC...',
      blockRecipientNoWallet: 'That player must connect a wallet to accept $WOC payments.',
      // Offering $WOC means you are BUYING: items go one way, $WOC the other.
      // These say so, rather than leaving a disabled button unexplained.
      hintClearYourItems: 'Remove your own items: a $WOC offer buys what they are selling.',
      hintAwaitTheirItems: 'Waiting for them to offer something that can be sold for $WOC.',
      // Role-neutral: the same key reads on the buyer's compose face (about
      // the seller's table) and the seller's accept face.
      hintOneItem:
        'A $WOC deal covers exactly one item. Only the item being sold can be on the table.',
      hintEnterPrice: 'Enter a price in USD.',
      hintAcceptNeedsItem: 'Add the item you are selling before accepting.',
      // The staged copy is a snapshot: after unlocking in the bags the item
      // has to be re-staged for the trade to see the change, so the hint names
      // that step (the R10 dead end).
      hintAcceptLocked:
        'That item is locked. Unlock it in your bags, then remove it from the trade and add it again.',
      hintGoldOffered: 'Remove your gold offer first: a trade is gold or $WOC, not both.',
      // The count rides the plurals base wocTradeIneligible; this sentence
      // says WHY (the exchange lock predicate's arms).
      ineligibleReason:
        'Soulbound, quest, and locked items, and items outside the Exchange categories, cannot be sold for $WOC.',
      incomingTitle: '$WOC offer from {name}',
      incomingBody: '{name} offers to sell you {item} for {price}.',
      // The formatter already spells the currency in every locale (US$,
      // USD, $US), so the key adds no code of its own.
      moneyUsd: '{usd}',
      // One template for both figures, so a locale orders and spaces them.
      moneyLine: '{usd} (~ {tokens} $WOC)',
      waitingOther: 'Offer accepted. Waiting for the other player to accept.',
      payNow: 'Pay {usd}',
      awaitingPayment: 'Waiting for payment confirmation...',
      paying: 'Confirm the payment in your wallet...',
      // A directed sale hands the copy straight into the online buyer's bags;
      // Ravenpost mail is the fallback (offline, or bags full).
      settled: 'Paid. Your item is in your bags, or arrives by Ravenpost mail if they were full.',
      settledSeller: 'Paid. The item was delivered to the buyer.',
      accept: 'Accept offer',
      accepted: 'Offer accepted. Your item is held until payment is verified.',
      decline: 'Decline',
      withdraw: 'Withdraw offer',
      hintInsufficientBalance: 'That is more $WOC than your connected wallet holds.',
      statusAwaitingBuyer: 'Waiting for the buyer to pay.',
      statusPayingBuyer: 'Confirming your payment on the network...',
      statusPayingSeller: "The buyer's payment is confirming on the network...",
      // A settlement parked under an operator verdict is neither confirming
      // nor decided: its own sentence per side, and no spinner.
      statusReviewBuyer: 'Your payment is under review.',
      statusReviewSeller: "The buyer's payment is under review.",
      paidSeller: 'You have received a payment of {price} for your {item}.',
      paidBuyer: 'You have sent a payment of {price} for {item}.',
      // The honest ends of a deal that DID NOT sell (the H13 fix: a closed
      // listing used to render as settled and print the paid line).
      closedCancelled: 'This sale was cancelled. The item returns to the seller by Ravenpost mail.',
      closedSuspended:
        'This sale was suspended by a Game Master. The item returns to the seller by Ravenpost mail.',
      closedUnpaid:
        'This sale ended without payment. The item returns to the seller by Ravenpost mail.',
      closedUnpaidBuyer:
        'This sale ended without your payment. The item returns to the seller by Ravenpost mail; not paying an accepted deal earns a Marketplace strike.',
      // The seller's way out of an incoming offer and of an unpaid directed
      // sale (the dead wiring H13 named).
      cancelSale: 'Cancel sale',
      // The seller's cancel answered cancel-pending (a buyer holds the
      // purchase window): the face records it instead of re-offering Cancel.
      cancelPendingSeller:
        'Cancel requested. The sale ends on its own unless the buyer pays first.',
      youDeclined: 'You declined the offer.',
      youWithdrew: 'You withdrew your offer.',
      // A resolve that raced the other side (or a double tap): the trade
      // arm's own words, not the bid-bond copy the shared code maps to.
      offerNotPending: 'This offer is no longer pending.',
      // What the OTHER side sees when a standing offer stops standing.
      offerDeclined: 'The $WOC offer was declined.',
      offerWithdrawn: 'The $WOC offer was withdrawn.',
      offerExpired: 'The $WOC offer expired.',
      // Informed waiting: when the offer lapses, and what closing the window
      // mid-deal does and does not end.
      offerExpiresAt: 'Offer expires at {time}.',
      offerStandsUntil:
        'Your $WOC offer still stands until {time}. Trade with the seller again to finish the deal if they accept.',
      dealAwaitsPayment:
        'Your $WOC purchase is still unpaid. Trade with the seller again to pay; the deal expires on its own if you do not, and not paying earns a Marketplace strike.',
      // Close-time lines for the states the buyer arms above did not cover:
      // the seller whose copy stays escrowed, and either side mid-payment.
      closeSellerHold:
        "Your item stays held for the buyer's payment. Cancel the sale from the Exchange's Activity tab if you change your mind.",
      closePaymentContinuesBuyer:
        'Your payment is still being confirmed. Delivery completes on its own.',
      closePaymentContinuesSeller:
        "The buyer's payment is still being confirmed. The sale completes on its own.",
      // The p2p commitment disclosure (the auction arm's bidBindingNote,
      // for the buyer whose accept escrows the copy): shown before the
      // shared Accept and again on the pay face.
      p2pBindingNote:
        'Once both sides accept, payment is due within {duration}, or within the shorter window that opens when you press Pay. Not paying earns a Marketplace strike.',
      p2pBindingNoteUntimed:
        'Once both sides accept, payment is due shortly after, or within the shorter window that opens when you press Pay. Not paying earns a Marketplace strike.',
      // The claim's own deadline, once Pay was pressed (Not now keeps it
      // running): the figure the pay and quote faces show from then on.
      p2pPaymentDueAt: 'Payment is due by {time}. Not paying earns a Marketplace strike.',
      // The lapsed staged quote, in this arm's words: there is no request
      // control here, the way back is Not now, then Pay.
      quoteExpiredTrade: 'The quote expired. Press Not now, then Pay again for a fresh one.',
      // Announced (and kept in the log) when the review face appears, so a
      // screen reader hears the figures the face was built to show.
      quoteStaged: 'Payment quote ready for {usd}: {tokens} $WOC, valid until {time}.',
      // Decided money whose delivery has not finished: its own sentence, so
      // "confirming on the network" never describes a confirmed payment and
      // "on its way by mail" never predates the delivery.
      paymentConfirmed:
        'Payment confirmed. Your item arrives in your bags, or by Ravenpost mail if they are full, once delivery completes.',
      statusConfirmedBuyer: 'Payment confirmed. Delivery is completing...',
      statusConfirmedSeller: 'Payment confirmed. The sale is completing...',
      // The courtesy floor hint (the server's refusal stays the authority).
      hintBelowMin: 'The Exchange minimum price is {usd}.',
    },
  },
  wocStore: {
    subscription: {
      title: 'Game subscription',
      monthlyTitle: 'Monthly membership',
      annualTitle: '12-month membership bundle',
      annualPrice: '{price} for 12 months, paid upfront',
      annualTerms:
        'Renews yearly at the same price. Pay with fiat through Stripe. Cancel in billing settings.',
      annualMount:
        'Unlocks the Nightwing Chimaera mount for every character on your account, with its soulbound reins sent by mail to the character that buys it. One per account, and it stays yours after membership ends.',
      trialTerms:
        'Try membership free for {days} days, once per account. A payment method is required. You will be charged {price} when the trial ends unless you cancel.',
      startTrial: 'Start 7-day free trial',
      checkoutClosed:
        'This checkout has closed without an outstanding reward. Choose a membership plan again to start a new checkout.',
      annualClaim: 'Collect bundle mount',
      annualPending:
        'Return to the purchasing character after payment to collect the bundle mount. If payment is processing or the trial is active, try again after the paid charge.',
      annualDelivered: 'Your bundle mount key has been delivered by mail.',
      tokenTitle: 'Tradable membership token',
      tokenPrice: '{price} for 30 days',
      benefitsTitle: 'Active membership benefits',
      benefitBank: "Access your other characters' banks at any banker.",
      benefitSlots: 'Unlock 10 additional character slots.',
      benefitArmour:
        'Claim Rare soulbound armour and the Staff of Changing. Their stats adapt to your class and specialisation, always 5 item levels above your character level. Wear all 7 armour pieces for 20% more XP.',
      benefitBag: 'Equip an extra bag in your membership bag slot.',
      benefitTax: 'Pay half the normal auction house tax.',
      benefitExpiry:
        'When membership ends, additional character slots, gear benefits and the extra bag slot lock until renewal. Your bag and items stay safe, with excess items kept as overflow. Your base character slots remain playable.',
      tokenTerms:
        '{price} once for 30 days. Delivered by mail to this character. Redeem it to add membership time, or sell it at the auction house.',
      tokenBuy: 'Buy membership token',
      tokenClaim: 'Collect purchased token',
      tokenPending:
        'After payment, return to this character and collect your token. If payment is still processing, try again shortly.',
      tokenDelivered: 'Your token has been delivered by mail.',
      price: '{price} per month',
      terms: 'Renews monthly. Pay with fiat through Stripe. Cancel in billing settings.',
      subscribe: 'Subscribe',
      // Stacking (src/ui/store_subscription_offers.ts): a live member pays now and the period
      // is added onto the end of their current membership.
      addMonth: 'Add 1 month',
      addYear: 'Add 12 months',
      stackTerms:
        'Paid now. The time is added to the end of your current membership, then it renews on this plan.',
      stackCapped:
        'You can hold up to 2 years of membership at once. Try again closer to your renewal date.',
      stackUnavailable: 'Adding membership time is unavailable right now. Try again shortly.',
      billingBlocked:
        'Update your payment details in Manage subscription before adding membership time.',
      renewsOn: 'Renews on {date}',
      endsOn: 'Membership ends on {date}',
      manage: 'Manage subscription',
      ending: 'Cancels at the end of the billing period',
      error: 'Could not open billing. Allow popups and try again.',
      status: {
        none: 'Not subscribed',
        incomplete: 'Payment incomplete',
        incomplete_expired: 'Checkout expired',
        trialing: 'Trial',
        active: 'Active',
        past_due: 'Payment overdue',
        canceled: 'Canceled',
        unpaid: 'Unpaid',
        paused: 'Paused',
      },
    },
    title: 'WOC Store',
    close: 'Close WOC Store',
    tabsLabel: 'WOC Store sections',
    storeTab: 'Cosmetic Store',
    membershipsTab: 'Memberships',
    membershipsUnavailable: 'Memberships are unavailable right now. Try again shortly.',
    // The store's Machine Stable strip (content/mount_skins.ts): account-wide
    // mount skins sold for Claudium; wearing one is the Cosmetics window's job.
    mountsEyebrow: 'Account Mount Skins',
    mountsTitle: 'Machine Stable',
    mountBuyAria: 'Purchase {item}',
    mountSkinType: 'Mount skin',
    // The mount skin inspect panel (src/ui/mount_inspect_controller.ts): a live preview of
    // the player's own character riding the skin, opened from a store card or
    // the Cosmetics window, so nobody buys a look they have not seen.
    mountInspectAria: 'Preview {item}',
    mountRideIt: 'Ride it',
    mountOnly: 'Mount only',
    mountBuy: 'Purchase Mount Skin',
    mountScopeLine: 'Account-wide skin. Worn by one character at a time.',
    loading: 'Loading WOC Store...',
    error: 'The WOC Store is unavailable right now. Please try again shortly.',
    balance: 'Claudium Balance',
    buyClaudium: 'Purchase Claudium',
    owned: 'Owned',
    needMoreTitle: 'More Claudium Required',
    needMoreBody: 'You need {shortfall} more Claudium to purchase {item}.',
    cancel: 'Cancel',
    confirmTitle: 'Confirm Cosmetic Purchase',
    confirmBody: 'Purchase {item} for {cost} Claudium?',
    confirmPurchase: 'Purchase',
    priceChanged:
      'The price changed before the purchase completed. Review the refreshed price and confirm again.',
    // Season 1 Armory (weapon skins). English copy comes from the dedicated
    // Armory i18n catalog; the sim registry remains mechanical and locale-free.
    armoryEyebrow: 'Season 1',
    armoryTitle: 'The Armory',
    armoryBody:
      'Limited weapon skins from the Season 1 Armory. Account-wide, purely cosmetic, and shown to everyone around you.',
    wallet: {
      title: 'Solana wallet',
      unlinked:
        'Connect a wallet app, then sign once to link its public address to your WoC account. We never receive your recovery phrase or private key.',
      connectedUnlinked:
        'The wallet app is connected to this browser, but its public address is not linked to your WoC account yet.',
      linkedDisconnected:
        'Your public address is linked. Reconnect that wallet app when you want to pay with SOL or WOC.',
      linkedConnected: 'Your linked wallet app is connected and ready for SOL or WOC purchases.',
      mismatched:
        'A different wallet is connected. Verify it to replace the linked address, or reconnect the linked wallet.',
      connect: 'Connect wallet',
      verify: 'Verify and link',
      reconnect: 'Reconnect wallet',
      manage: 'Manage wallet',
    },
    collectionLine: '{collection} Collection',
    collections: armoryCollectionStrings,
    skins: armorySkinStrings,
    seasonOne: 'Season 1',
    // The rotating promo card above chat (src/ui/store_promo_card.ts). The
    // Refer a Friend advert takes its title from the referralCards namespace.
    membershipPromo: {
      open: 'Membership in the WOC Store',
      close: 'Close membership promotion',
      eyebrow: 'Account perks',
      title: 'Membership',
      cta: 'Join now',
    },
    referralPromo: {
      close: 'Close Refer a Friend promotion',
      eyebrow: 'Adventure together',
      cta: 'Invite friends',
    },
    rarity: {
      uncommon: 'Uncommon',
      rare: 'Rare',
      epic: 'Epic',
      legendary: 'Legendary',
    },
    wtype: {
      sword: 'Sword',
      axe: 'Axe',
      mace: 'Mace',
      dagger: 'Dagger',
      staff: 'Staff',
      wand: 'Wand',
      bow: 'Bow',
      crossbow: 'Crossbow',
      polearm: 'Polearm',
    },
    badge: {
      flagship: 'Flagship',
      hero: 'Hero',
    },
    inspectAria: 'Inspect {item}',
    viewModeLabel: 'Preview mode',
    tryOn: 'Try it on',
    weaponOnly: 'Weapon only',
    sceneLabel: 'Scene lighting',
    scene: {
      day: 'Day',
      dusk: 'Dusk',
      night: 'Night',
    },
    lore: 'Lore',
    buySkin: 'Purchase Skin',
    unavailable: 'Unavailable',
    applied: 'Applied',
    apply: 'Apply Skin',
    detach: 'Detach Skin',
    equipHint: 'Equip a {type} to apply this skin.',
    // Strongbox Charters: the Claudium path to bank slots. Per CHARACTER, never
    // account-wide, and never a capacity gold cannot also reach: the bursar
    // sells the same slots. Display names live here because the sim registry
    // (src/sim/content/storage_charters.ts) is deliberately name-free.
    charter: {
      eyebrow: 'Strongbox',
      title: 'Strongbox Charters',
      scope:
        'A charter expands the bank of this character only. The bursar sells the same slots for gold.',
      grant: 'Adds {slots} bank slots',
      buy: 'Purchase Charter',
      buyAria: 'Purchase {item}',
      confirmTitle: 'Confirm Charter Purchase',
      confirmBody: 'Purchase {item} for {cost} Claudium?',
      resultContext: '{item} ({sku}): {message}',
      granted: 'The charter was applied. The bank of this character is larger now.',
      alreadyGranted: 'This charter is already on this character. You were not charged again.',
      applyDeferred:
        'Payment complete. The slots apply automatically the next time this character logs in.',
      grantUnresolved:
        'Payment complete, but the slots could not be applied yet. The purchase is recorded and support can finish it for you.',
      inProgress: 'A purchase for this character is still being completed. Try again in a moment.',
      doesNotFit: 'The bank of this character cannot fit the full grant of this charter.',
      notPurchasable: 'This charter cannot be purchased right now.',
      noRoom: 'The bank of this character has no room left for a charter.',
      noCharterFits: 'No charter fits the room left in the bank of this character.',
      // The hidden-charter silence-breaker: the fit gates drop charters one
      // by one, so a list can render some rungs while hiding others, and even
      // the fit-unknown arm renders it when the refusal prune hid rows. (Wordy
      // value, M16: the five non-Latin fills land in this same change.)
      someHiddenByFit:
        'Charters too large for the room left in the bank of this character are not shown.',
      outage:
        'The purchase could not be confirmed. Try again with this button and you will not be charged twice. Reloading the game first can lose that protection.',
      outageStale:
        'Return to the Store and use the same Purchase Charter action again. You will not be charged twice. Reloading the game first can lose that protection.',
      failed: 'The purchase could not be completed.',
      names: {
        strongbox_charter_1: 'Lesser Strongbox Charter',
        strongbox_charter_2: 'Greater Strongbox Charter',
        strongbox_charter_3: 'Grand Strongbox Charter',
        strongbox_charter_complete: 'Complete Strongbox Charter',
      },
    },
  },
  // CLAUDIUM: a server-authoritative soft currency. The game renders only what the
  // economy service returns (balance, SKU credits, prices, store costs); it
  // computes nothing. One-way: buy with money, spend on cosmetics, never cashes out.
  claudium: {
    title: 'Claudium',
    open: 'Open Claudium',
    close: 'Close Claudium',
    loading: 'Loading Claudium...',
    balanceLabel: 'Balance',
    balanceUnit: '{amount} Claudium',
    solBalance: 'SOL: {amount}',
    usdcBalance: 'USDC: {amount}',
    wocBalance: 'WOC: {amount}',
    unavailable:
      'The Claudium store is unavailable right now. Your balance and purchases are unaffected; please check back shortly.',
    disclosure:
      'Claudium is a one-way soft currency: buy it with money and spend it on cosmetics. It cannot be redeemed, transferred, or cashed out.',
    buyTitle: 'Buy Claudium',
    railLabel: 'Payment method',
    railStripe: 'Card',
    railSol: 'SOL',
    railUsdc: 'USDC',
    railWoc: 'WOC',
    railWocDiscount: '{percent}% off',
    railWocUnavailable: 'WOC pricing is unavailable right now.',
    railNativeUnavailable: 'Crypto off.',
    amountLabel: 'Amount',
    showAmounts: 'Show all Claudium amounts',
    hideAmounts: 'Hide extra Claudium amounts',
    skuRow: '{usd} for {claudium} Claudium',
    // The pack price in the chosen crypto rail: the amount is a localized
    // number and the ticker is a template token, never a glued suffix (the
    // usd_text.ts rule for the USD arm, applied to the token arms).
    priceSol: '{amount} SOL',
    priceUsdc: '{amount} USDC',
    priceWoc: '{amount} WOC',
    buyButton: 'Buy',
    buyUnavailable: 'Purchasing is unavailable right now.',
    storeTitle: 'Cosmetic Store',
    storeEmpty: 'No cosmetics are available right now.',
    storeCost: '{amount} Claudium',
    spendButton: 'Redeem',
    kindCosmetic: 'Cosmetic',
    kindSkin: 'Skin',
    kindItem: 'Item',
    checkoutTitle: 'Complete purchase',
    checkoutClose: 'Close checkout',
    checkoutLoading: 'Loading checkout...',
    checkoutPending: 'Transaction in progress. Confirm in your wallet and keep this panel open.',
    checkoutPendingButton: 'Processing',
    checkoutFailed: 'Checkout could not be loaded. Please try again.',
    checkoutUnavailable: 'That Claudium purchase is not available right now.',
    checkoutWalletRequired: 'Connect a Solana wallet before buying Claudium with crypto.',
    checkoutWalletUnsupported: 'This wallet cannot sign and send Solana transactions.',
    checkoutNotSettled:
      'The transaction was sent but Claudium was not credited yet. Please try again shortly.',
  },
  theme: {
    preset: 'UI Theme',
    customColors: 'Custom Colors',
    reset: 'Reset',
    presets: {
      classic: 'Classic Gold',
      fancyGold: 'Fancy Gold (WIP)',
      midnight: 'Midnight',
      parchment: 'Parchment',
      highContrast: 'High Contrast',
    },
    knob: {
      accent: 'Accent',
      border: 'Border',
      panel: 'Frame',
      text: 'Text',
      textMuted: 'Muted Text',
      hp: 'Health',
      mana: 'Mana',
      rage: 'Rage',
      energy: 'Energy',
    },
  },
  // On-screen quest tracker. The "(N)" count beside a collapsed deed/Reliquary
  // header (the number is spliced in via formatNumber), the bare "4 / 8" value
  // column the quest tracker's counted objective rows carry opposite their
  // label, plus the header button's state-aware hover/title hint (Collapse
  // while expanded, Expand while collapsed).
  questTracker: {
    count: '({count})',
    // Both numbers arrive already localized; a locale that writes the fraction
    // tight ("4/8") drops the spaces here.
    objectiveValue: '{current} / {total}',
    collapseHint: 'Collapse quest tracker',
    expandHint: 'Expand quest tracker',
    // The tracker's own section for active world quests (quest_tracker_controller.ts).
    worldQuests: 'World Quests',
    worldQuestsCollapseHint: 'Collapse world quests',
    worldQuestsExpandHint: 'Expand world quests',
  },
  interfaceTabs: {
    general: 'General',
    frames: 'Frames',
    chat: 'Chat',
    combat: 'Combat',
  },
  chatTimestamps: {
    show: 'Show Chat Timestamps',
    format: 'Timestamp Format',
    clock12h: '12-hour',
    clock24h: '24-hour',
    note: 'Prefixes each new chat line with the time it arrived, e.g. [14:32]. Only affects messages received while the option is on.',
  },
  chatWindow: {
    move: 'Drag to move the chat window',
    resize: 'Drag to resize the chat window',
    reset: 'Reset Chat Window',
    resetAction: 'Reset',
    note: 'Drag the chat tab strip to move the window, or the corner grip to resize it. Reset returns it to the default position and size.',
  },
  chatQuota: {
    // {seconds} is an already-localized duration phrase, for example "3 seconds".
    limitReached: 'General chat limit reached. Try again in {seconds}.',
    pending: 'Your previous General chat message is still sending. Try again in a moment.',
    unavailable: 'General chat is temporarily unavailable. Try again shortly.',
  },
  swing: {
    ready: 'Swing',
    seconds: '{seconds}s',
  },
  // WoW-style underwater breath mirror bar (src/ui/breath_bar.ts).
  breath: {
    label: 'Breath',
    drowning: 'Drowning!',
  },
  rest: {
    resting: 'Resting',
    // the portrait's zZz while standing in a rest area (an inn, a house), out of combat
    restArea: 'Resting: you are in a rest area and gain rested experience here.',
  },
  paladin: {
    devotion: 'Devotion',
    devotionValue: 'Devotion {value} of {max}',
    devotionAscensionCharges: 'Devotion {value} of {max}. Ascension {charges} charges.',
    devotionAscensionLast: 'Devotion {value} of {max}. Ascension final charge.',
    ascensionLastAnnouncement: 'Ascension final charge',
    ascensionSpenderAria: 'Action slot {slot}: {ability}. Consumes one Ascension charge.',
  },
  // The Spell Power / Attack Power contribution appended to an ability tooltip's
  // base damage, e.g. "66 to 74 (+29)". Punctuation + a formatted number only (no
  // words), so it is locale-neutral and an English-only add.
  abilityScaling: {
    bonus: '(+{value})',
  },
  // Accessible group names for the unit frames (#player-frame and #target-frame are
  // role="group" wrappers over a portrait, name, level, and health/resource bars).
  // Kept short, non-prose labels so they read cleanly as screen-reader group names
  // (and stay non-wordy so an English-filled non-Latin locale does not trip the
  // untranslated-leak guard); the maintainer translates them per locale at release.
  // targetLabel reads as the unit you have marked as your current target (faction
  // neutral: it labels friendly and hostile targets alike).
  unitFrame: {
    playerLabel: 'Your Hero',
    targetLabel: 'Your Mark',
    // targetAnnounce is the polite #target-live announcement spoken once when the player's
    // target CHANGES; {name} is the new target's display name. Kept NON-WORDY
    // (no run of four-plus lowercase after stripping {name}) so an English-filled non-Latin
    // locale does not trip the M16 untranslated-leak guard: "Target" would FAIL it ("arget"
    // is a five-letter run), so this reuses the frame's own term for the target ("Mark", from
    // targetLabel above), which a screen-reader user already hears as the target frame's name.
    targetAnnounce: 'Mark {name}',
    // Names the optional region showing who the current target is targeting.
    targetOfTargetLabel: 'Target of Target',
    // partyLabel names the #party-frames region (a group of tappable / focusable
    // party member buttons, each named by its visible member name). Kept short and
    // non-wordy (no run of four+ lowercase) so an English-filled non-Latin locale
    // does not trip the untranslated-leak guard; "Band" reads as your group of
    // companions, parallel to playerLabel / targetLabel.
    partyLabel: 'Your Band',
    // petLabel names the #pet-frame region (the hunter/warlock/mage pet's health
    // strip under the player frame, which doubles as a button that selects the
    // pet). Kept NON-WORDY (no run of four+ lowercase) so an English-filled
    // non-Latin locale does not trip the M16 untranslated-leak guard, parallel to
    // playerLabel / targetLabel / partyLabel above.
    petLabel: 'Your Pet',
    // partyChip is the caption on the mobile-only collapse chip that stands in for the
    // expanded party stack (the member frames) on the touch HUD: tap it
    // to reveal the stack, tap again to collapse. A distinct key from the chat channel
    // "Party" (a different render sink: a disclosure header, not a channel tab), so a
    // locale can name the two independently. WORDY by M16 ("Party" to "arty", a four-
    // plus consecutive-lowercase run survives), so the five non-Latin overlays
    // (zh_CN/zh_TW/ja_JP/ko_KR/ru_RU) carry real fills and the Latin overlays stay
    // pending, exactly like partyGroup below.
    partyChip: 'Party',
    // partyGroup is the visually-hidden raid-group cue appended to a raid party row's
    // accessible name (e.g. "Group 1"), so a screen reader conveys which raid group a
    // member sits in. {n} is the group number (formatNumber). UNLIKE the labels above
    // this one is WORDY by the M16 rule (a four-plus consecutive-lowercase run survives
    // stripping {n}: "Group" to "roup"), so an English-filled non-Latin locale WOULD trip
    // the untranslated-leak guard: the five non-Latin overlays (zh_CN/zh_TW/ja_JP/ko_KR/
    // ru_RU) carry real fills, the Latin overlays stay pending. Title Case does not help
    // (M16 is per-word consecutive-lowercase, not word count).
    partyGroup: 'Group {n}',
    // The unit suffixes appended to an aura's compact remaining-duration label on the
    // buff/debuff strips (e.g. "20s", "5m", "1h", "2d"). The auras core (auras_view.ts)
    // renders them via the injected durationUnits() dep so an in-game language switch
    // lands next tick. Single chars (non-wordy: no four-plus consecutive-lowercase run),
    // so an English-filled non-Latin overlay does not trip the M16 untranslated-leak
    // guard; the maintainer localizes at release.
    durationUnitSeconds: 's',
    durationUnitMinutes: 'm',
    durationUnitHours: 'h',
    durationUnitDays: 'd',
    // The badge label on the player's own buff row (#buff-bar) when the LOW graphics
    // preset's aura cap (auraVisibleCap, src/game/ui_tier_knobs.ts) has shed {n} cosmetic
    // buff icons past the cap (docs/design/graphics-settings-fairness.md: hiding a buff
    // ICON removes no actionable information, the aura stays active either way). {n} is
    // the shed count (formatNumber). Kept NON-WORDY (a bare "+" plus a number, no
    // four-plus consecutive-lowercase run) so an English-filled non-Latin locale does not
    // trip the M16 untranslated-leak guard.
    buffOverflowLabel: '+{n}',
  },
  // Character sheet (#char-window) accessible names. modelPreview names the role=img 3D
  // turntable HOST distinctly from the title's level/class subtitle (the canvas pixels
  // stay OUT of a11y scope). Like partyGroup this label is WORDY by M16
  // ("Character"/"Model"/"Preview" each carry a four-plus consecutive-lowercase run), so
  // the same five non-Latin overlays carry real fills and the Latin overlays stay
  // pending; Title Case does not make it non-wordy.
  character: {
    modelPreview: 'Character Model Preview',
  },
  // Skip links: the first focusable elements on both game entries, a keyboard /
  // screen-reader shortcut to the main HUD and the chat log (mirrors the src/guide
  // .guide-skip precedent). English-only control labels (the hud_chrome exception);
  // Title Case keeps them non-wordy (no run of four+ lowercase) so an English-filled
  // non-Latin locale does not trip the untranslated-leak guard, like the labels above.
  skipLinks: {
    mainHud: 'Skip to Main HUD',
    chat: 'Skip to Chat',
  },
  // A scripted cinematic's skip hint (src/ui/cinematic_overlay.ts; the first is
  // the Masterless Strength's death): the keyboard's, the touch screen's (a
  // quick burst of taps) and the gamepad's.
  cinematic: {
    skipKey: 'Esc: skip',
    skipTouch: 'Tap four times: skip',
    skipPad: 'B or Start: skip',
  },
  // On-screen / mobile control labels and their accessible names. char/bags/music
  // reuse existing keys (hud.keybinds.actions.*, hud.options.music) at the call site.
  mobile: {
    jump: 'Jump',
    leaderboard: 'Ranks',
    dailyRewards: 'Store',
    // The Exchange launcher's own short label (it borrowed the Browse tab's).
    wocMarket: 'Exchange',
    deeds: 'Deeds',
    mounts: 'Mounts',
    professions: 'Professions',
    reliquary: 'Reliquary',
    lootExplorer: 'Loot Explorer',
    journal: 'Journal',
    nameplates: 'Names',
    haptics: 'Haptics',
    hapticsOff: 'Haptics Off',
    toggleHaptics: 'Toggle haptics',
    // The v0.22.0 base's touch-hotbar paging button ("Skills", #mobile-hotbar-page):
    // superseded by the paged action ring below, whose page toggle owns ability
    // paging on touch. The keys stay (already filled in all 20 locales) per the
    // hud.core.mobileTarget precedent for retired-but-translated chrome keys.
    hotbarPage: 'Skills',
    hotbarPageAria: 'Show next set of skills',
    // Paged mobile action ring (Phase 1 of the mobile combat HUD rework): the
    // ring container's accessible name, the page-cycle toggle's accessible name,
    // and the page indicator text painted on the toggle. The per-button
    // aria labels reuse abilityUi.actionBar.slotAria/emptySlotAria/attackName via
    // the shared action_bar_view core, so no per-slot key lives here.
    actionRing: 'Combat actions',
    actionPageToggle: 'Switch action page',
    // The bare page number ("1"/"2", painted big and gold over the swap-arrows
    // glyph) rather than "Page 1 of 2": the toggle button already carries the
    // full "Switch action page" accessible name via actionPageToggle above, so
    // the indicator span only needs to be legible at a glance, not restate the
    // count in words. "{page}" is token-only, so it is exempt from the M16
    // non-Latin-fill requirement.
    actionPageIndicator: '{page}',
    // The radial action gesture (Phase 2): each ring button carries a centre tap
    // plus four flick directions, and a hold reveals the four petals. The petal
    // overlay's accessible name, the centre cancel target's name, and the four
    // direction names the petals' slot aria is built from ("Action slot Up:
    // Fireball"). The direction words are the accessible label a screen reader
    // reads for a control the player picks by direction, not by index, so they
    // are real user-facing strings rather than dev text.
    actionRadial: 'Action directions',
    actionRadialCancel: 'Cancel action',
    radialCenter: 'Centre',
    radialUp: 'Up',
    radialRight: 'Right',
    radialDown: 'Down',
    radialLeft: 'Left',
    // The consumables seat (Phase 3): the ring's 5th arc position, showing the
    // first carried consumable. A tap uses it; a hold or a leftward swipe opens
    // the row of everything else being carried. One key names three things that
    // must agree: the row overlay's accessible name, the seat's own slot label
    // (so a screen reader reads "Consumables: Healing Potion" rather than a slot
    // number the player never sees), and the group a sticky-mode menu belongs to.
    // WORDY by M16, so the five non-Latin overlays carry real fills.
    consumableSeat: 'Consumables',
    // RETIRED in place: the same control's copy while it was named "Menus" and a
    // bare tap opened chat. Both facts changed, so the four keys below were
    // SUPERSEDED by the quickActions* set rather than reworded (the
    // corpseHarvest.harvestTooltip precedent: an in-place reword leaves every
    // locale's reviewed fill answering the old sentence). The keys stay, already
    // filled, per the hud.core.mobileTarget retired-but-translated precedent.
    menuControl: 'Menus',
    menuControlAria:
      'Menus. Tap to open chat, or hold and swipe right for mounts, map, bags and more.',
    menuControlAriaTap:
      'Menus. Tap to open the menu row: mounts, map, bags and more. Tap again for chat.',
    menuLabel: 'Menu',
    // Quick Actions: ONE seat replacing the five-button row (Chat, Social,
    // Quests, Settings, More) that sat at top-left, further from either thumb
    // than anything else in the HUD. quickActions names both the control and the
    // strip it opens; quickActionsAria is the control's own accessible name,
    // which has to TEACH the gesture because a touch device has no hover to
    // discover it with. The ten strip items reuse the accessible names their own
    // buttons already carry, and the live caption reuses those buttons' label
    // keys, so no per-item key lives here. All four are WORDY by M16, so the five
    // non-Latin overlays carry real fills.
    quickActions: 'Quick Actions',
    quickActionsAria:
      'Quick Actions. Tap to open the row of mount, chat, map, bags and more, or hold and swipe right to pick one.',
    // The SAME control under settings.touchTapMenus, where the row is opened and
    // chosen from with separate taps rather than one gesture, so the swipe
    // sentence above would teach something the control does not do;
    // menu_control_controller.ts swaps the name when the setting flips.
    quickActionsAriaTap:
      'Quick Actions. Tap to open the row of mount, chat, map, bags and more, then tap an item. Tap the control again to close.',
    quickActionsLabel: 'Actions',
    // The touch stance control: ONE circle on the button row wearing the stance
    // (or paladin devotion aura) the player is in, with every other known stance
    // on the radial's four directions. stanceRadial names the petal overlay;
    // the two anchor names are the control's OWN accessible name and have to
    // teach the gesture, because a touch device has no hover to discover it
    // with. {stance} is the worn stance's own ability name, already localized by
    // its own key, so no stance name lives here. Both anchor names are WORDY by
    // M16, so the five non-Latin overlays carry real fills.
    stanceRadial: 'Stances',
    stanceAnchorAria: 'Stance: {stance}. Tap to open the stance ring, then pick another stance.',
    stanceAnchorEmptyAria: 'No stance. Tap to open the stance ring, then pick a stance.',
    // The top-band quest strip (Phase 5): the touch replacement for the
    // right-anchored quest tracker, showing ONE quest with all of its objectives
    // instead of a list that grew into the action ring. questStripAria is the
    // strip's accessible name and has to say what activating it DOES, because
    // the visible chevrons are a hint rather than buttons; questStripAriaSingle
    // drops the position when there is nothing to cycle to. The objective lines
    // reuse questUi.detail.objectiveProgress and the "(Complete)" marker reuses
    // questUi.tracker.complete, so no key for either lives here.
    // questStripCounter is token-only and so exempt from the M16 non-Latin fill
    // requirement; the two aria strings and questStripMore are WORDY, so the
    // five non-Latin overlays carry real fills.
    questStripAria: 'Tracked quest {position} of {total}: {title}. Activate for the next quest.',
    questStripAriaSingle: 'Tracked quest: {title}',
    questStripCounter: '{position}/{total}',
    questStripMore: '+{count} more',
    // Target swap (#mobile-target-cycle, replacing the old Target Closest
    // button): a crosshair-icon secondary button that cycles the hostile
    // target via the Tab-target path (acquire-nearest now lives on the ring's
    // attack toggle itself), kept visually distinct from the ring's primary
    // attack toggle. targetCycle is the accessible name/title;
    // targetCycleShort is the tiny on-button caption (space is tight at the
    // button's 44-60px width, so it stays one word).
    targetCycle: 'Swap target',
    targetCycleShort: 'Target',
    // Phase 4: a small touch-only label on each bar-assigned spellbook row,
    // naming which mobile action-ring page (Phase 1) the ability's bar slot
    // falls on. "Page {page}" is not wordy (one word plus a token), so it is
    // exempt from the M16 non-Latin-fill requirement.
    spellbookPageLabel: 'Page {page}',
    // The mobile chat composer's keyboard-dismiss chevron (#chat-dismiss): a
    // down-chevron button that blurs the chat input so the on-screen keyboard drops
    // WITHOUT closing chat (the log + composer stay at their resting seat). Its
    // accessible name; WORDY by M16 ("Hide" plus "keyboard", each a four-plus
    // consecutive-lowercase run), so the five non-Latin overlays carry real fills and
    // the Latin overlays stay pending, exactly like the other wordy chrome labels.
    hideKeyboard: 'Hide keyboard',
    // The mobile chat composer's placeholder. The desktop hud.core.chatPlaceholder
    // packs the full slash-command legend (/s, /w, /r, ...), which overflows the
    // compact touch composer strip, so the touch HUD shows this short prompt instead
    // (activeChatPlaceholder branches on the mobile layout). Carries the same "!"
    // community-commands hint as the desktop placeholder (issue #1230): mobile has
    // no hover for a tooltip, so the always-visible placeholder is the one surface
    // both platforms share. WORDY by M16 ("something" is a four-plus
    // consecutive-lowercase run), so the five non-Latin overlays carry real fills
    // and the Latin overlays stay pending.
    chatPlaceholder: 'Say something... (! for community commands)',
    // The More tray's Edit control (#mobile-bar-editor), which opens the bar
    // editor. Touch-only: desktop binds by dragging onto the visible bars, so the
    // control never appears there. barEditor is the tiny on-button caption (the
    // tray's buttons are narrow, so it stays two short words); barEditorAria is
    // the spoken name. Both WORDY by M16, so the five non-Latin overlays carry
    // real fills.
    barEditor: 'Edit Bars',
    barEditorAria: 'Edit the action bar layout',
  },
  // The touch bar editor overlay (Phase 4.5): one action-ring page exploded into
  // a grid of 4 buttons by 5 directions, with page tabs. It is the ONLY way to
  // bind a slot on touch, so its copy has to TEACH the two-tap language (place,
  // then swap) that replaces the long-press drag it retires. Every value here is
  // WORDY by M16 except pageTab (one short word plus a token), so the rest
  // carry the five non-Latin fills.
  barEditor: {
    title: 'Edit Action Bar',
    close: 'Close bar editor',
    // The tab strip's own group name, distinct from the per-tab names below.
    pages: 'Action bar pages',
    pageTab: 'Page {page}',
    buttonHeader: 'Button {button}',
    // A cell is named by the control it belongs to and the direction the player
    // flicks to reach it, never by a slot number touch never shows.
    cellAria: 'Button {button}, {direction}: {action}',
    emptyCellAria: 'Button {button}, {direction}: empty',
    hint: 'Tap a slot, then another, to swap them.',
    armed: 'Tap a slot to place {name}.',
    picked: 'Tap another slot to swap with {name}.',
    locked: 'Action bars are locked in Interface options.',
    // The Clear toggle: touch's only way to EMPTY a slot, since the desktop
    // clear is shift plus right-click.
    clear: 'Clear',
    clearAria: 'Clear a slot',
    clearArmed: 'Tap a slot to clear it.',
  },
  // The live ferry notes (tutorial_greeting_view.ts /
  // tutorial_greeting_window.ts): the town-bell homecoming, the island
  // welcome from Ferryman Odo, and the close button they share.
  tutorialGreeting: {
    eastbrookGuidanceNote:
      'Welcome to Eastbrook! Marshal Redbrook has work for you in the town square. Turn on golden guidance to find him and follow Wolves at the Door, or explore on your own. You can change this later in Options, Interface, Combat.',
    guidanceOn: 'Turn guidance on',
    guidanceOff: 'Turn guidance off',
    guidanceSetting: 'Eastbrook golden guidance',
    bellHomeNote:
      'Back from the shore already? That was the ferry bell you rang. Its twin hangs right beside you on the quay: ring it any time and the crossing will carry you back to the Proving Shore. No harm done either way.',
    // Ferryman Odo's island welcome, shown once for a character's first
    // arrival: the greeting ferry lands beside his pier.
    // Deliberately short (CX: the old note was a wall of text at the exact
    // moment a new player wants to look at the world). It says where they
    // are and who to talk to; the coach card, the golden trail and the
    // floating bubble carry the rest, in place, as they need it.
    islandArrivalNote:
      'Welcome to the Proving Shore. Warden Tam is waiting just up the strand: go and see him. When you would rather be off, ring the bell beside my pier and it will carry you across to the vale at any time.',
    noteClose: 'Understood',
  },
  // New-adventurer tutorial copy for the touch interface. The default tutorial
  // bodies (hud.tutorial.*Body) reference keyboard/mouse ("W/A/S/D", "press F"),
  // which is wrong on a phone whose only controls are the on-screen sticks and
  // the Use / More action buttons. These touch variants are swapped in when the
  // mobile-touch interface is active (see tutorial_copy.ts). English-only add, so
  // they live here in the hud_chrome domain rather than the constrained `hud` one.
  tutorial: {
    // "movement stick", not "left stick": left-handed mode swaps the two thumb
    // sticks (and the stick can float to wherever you touch), so a fixed side is
    // wrong for that layout.
    moveBodyTouch:
      'Use the movement stick to move and drag the screen to look around. Take a few steps to begin.',
    talkBodyTouch:
      'Stand close to Marshal Redbrook and tap the Use button to speak, then accept his task.',
    returnBodyTouch:
      'Your task is done. Return to Marshal Redbrook and tap the Use button to turn it in.',
    doneBodyTouch:
      'You have the basics, {name}. The Vale is yours to explore. Tap More, then Quests, to review your quest log anytime. Good hunting.',
    // Appended to the slay-step body (hud.tutorial.slayBody) so first-time players
    // learn HOW to fight, not just what to fight: playtesters reported the wolf
    // step never explains targeting. Keyboard/mouse points at the actual bound
    // target key (Tab by default, see src/game/keybinds.ts) and a click; the
    // touch variant taps instead, matching the other *Touch keys in this block.
    // English-only add, WORDY by M16, so the five non-Latin overlays carry real
    // fills below.
    slayTargetHint:
      'New to combat? Press {targetKey} or click a wolf to target it, then use an action bar ability to attack it.',
    slayTargetHintTouch:
      'New to combat? Tap a wolf to target it, then tap an action bar ability to attack it.',
    // Shown as a short bulleted list under the closing "done" card so a brand-new
    // player has somewhere to go right after the last tutorial step, instead of
    // being dropped into the open world with no pointer (see tutorial.ts).
    nextTipsTitle: 'Where to next',
    nextTipQuestLog: 'Open your Quest Log ({key}) to find your next task nearby.',
    nextTipMap: 'Check the World Map ({key}) to see where quests are waiting.',
    nextTipSocial: 'Open Social ({key}) to find a group for tougher fights.',
  },
  // The Proving Shore movement bootcamp (src/ui/bootcamp.ts): the coachmark
  // that meets a fresh arrival at the Gauntlet and walks them through it in
  // running order: talk to Warden Tam, hold forward down lane 1, turn with
  // the turn key and walk the south lane, swing the view with the mouse and
  // strafe the last lane, then hand the run to Overseer Pell. Three copy
  // arms per step: keyboard/mouse (default), touch, and gamepad, chosen by
  // the live input-hint mode (src/game/input_hint_mode.ts). WORDY by M16, so
  // the five non-Latin overlays carry real fills.
  bootcamp: {
    title: 'First Steps',
    talkTitle: 'Speak to Warden Tam',
    talkBody:
      'Warden Tam keeps the Gauntlet gate just ahead. Walk up to him until his name shows, then press {interactKey}, or left-click him, to talk: he will set you the run.',
    talkBodyTouch:
      'Warden Tam keeps the Gauntlet gate just ahead. Walk up to him until his name shows, then tap him, or tap the Use button, to talk: he will set you the run.',
    talkBodyPad:
      'Warden Tam keeps the Gauntlet gate just ahead. Walk up to him until his name shows, then press your interact button to talk: he will set you the run.',
    forwardTitle: 'Walk the first lane',
    forwardBody: 'Step into the lane beside Tam and hold {forwardKey} to walk it west to its flag.',
    forwardBodyTouch:
      'Step into the lane beside Tam and push the movement stick up to walk it west to its flag.',
    forwardBodyPad:
      'Step into the lane beside Tam and push the left stick up to walk it west to its flag.',
    turnwalkTitle: 'Turn, then walk',
    turnwalkBody:
      'Flag one down. Hold {turnKey} to rotate on the spot until you face down the walled lane heading south, then hold {forwardKey} again and walk it to the second flag.',
    turnwalkBodyTouch:
      'Flag one down. Drag a finger across the world (not the movement stick) to turn until you face down the walled lane heading south, then push the stick up and walk it to the second flag.',
    turnwalkBodyPad:
      'Flag one down. Push the right stick to turn until you face down the walled lane heading south, then push the left stick up and walk it to the second flag.',
    // Lane 3's corner, taught with the SAME shape as lane 2's: turn to face
    // the lane, THEN walk it. One idiom for both corners, and the same
    // sentence on keyboard, touch and pad, so nobody has to learn the course
    // twice (the playtest ruling). Only the hand differs: left here, right
    // there.
    strafeTitle: 'Turn, then walk',
    strafeBody:
      'One corner left. Hold {turnLeftKey} to rotate on the spot until you face down the last lane, then hold {forwardKey} again and walk it until the red flag is behind you.',
    strafeBodyTouch:
      'One corner left. Drag a finger across the world (not the movement stick) to turn until you face down the last lane, then push the stick up and walk it until the red flag is behind you.',
    strafeBodyPad:
      'One corner left. Push the right stick to turn until you face down the last lane, then push the left stick up and walk it until the red flag is behind you.',
    cameraTitle: 'Swing the camera',
    cameraBody:
      'One last lesson before you hand the run in: hold the right mouse button and drag to swing the camera all the way around you. Knowing what stands behind you wins fights.',
    cameraBodyTouch:
      'One last lesson before you hand the run in: drag a finger across the world to swing the camera all the way around you. Knowing what stands behind you wins fights.',
    cameraBodyPad:
      'One last lesson before you hand the run in: push the right stick to swing the camera all the way around you. Knowing what stands behind you wins fights.',
    courseProgress: 'Flag {current} of {total}',
    doneTitle: 'Run complete',
    doneBody:
      'That is everything your legs need to know. Overseer Pell stands beside the red flag: press {interactKey} on him, or left-click him, to hand your run in and take your first reward.',
    doneBodyTouch:
      'That is everything your legs need to know. Overseer Pell stands beside the red flag: tap him to hand your run in and take your first reward.',
    doneBodyPad:
      'That is everything your legs need to know. Overseer Pell stands beside the red flag: press your interact button on him to hand your run in and take your first reward.',
    // The rail coach: the same card, generic three-state copy for every
    // island quest after the Gauntlet (walk to the giver, do the task,
    // return to the turn-in), so the helper persists the whole relay. {npc}
    // splices the localized NPC name; the active card is titled with the
    // quest's own localized name by the overlay. WORDY by M16, so the five
    // non-Latin overlays carry real fills.
    coachNextTitle: 'Next: {npc}',
    coachNextBody:
      'Follow the golden trail to {npc}. Walk up until the name shows, then press {interactKey}, or left-click them, to take your next task.',
    coachNextBodyTouch:
      'Follow the golden trail to {npc}. Walk up until the name shows, then tap them, or tap the Use button, to take your next task.',
    coachNextBodyPad:
      'Follow the golden trail to {npc}. Walk up until the name shows, then press your interact button to take your next task.',
    coachTaskBody:
      'Follow the golden trail to your task. The tracker on the right keeps the tally, and {mapKey} opens the map if you lose the way.',
    coachTaskBodyTouch:
      'Follow the golden trail to your task. The tracker on the right keeps the tally, and the map button shows the way if you lose it.',
    coachTaskBodyPad:
      'Follow the golden trail to your task. The tracker on the right keeps the tally, and your map button shows the way if you lose it.',
    coachReadyTitle: 'Task complete',
    // "Head to", never "Return to": on the rail every hand-in NPC is the NEXT
    // station, someone the player has not met yet, so "return" reads as a
    // place they have already been and sends new players backward.
    coachReadyBody:
      'Head to {npc} and press {interactKey}, or left-click them, to hand it in and take your reward.',
    coachReadyBodyTouch: 'Head to {npc} and tap them to hand it in and take your reward.',
    coachReadyBodyPad:
      'Head to {npc} and press your interact button to hand it in and take your reward.',
    // Per-quest mechanic lessons replacing the generic task/ready bodies
    // (bootcamp_view.ts COACH_ACTIVE_OVERRIDES / COACH_READY_OVERRIDES):
    // targeting and the swing for Strike True, the pickup press for the
    // Wreck Line, and the buckle-on for the pouch before Maren's hand-in.
    // WORDY by M16, so the five non-Latin overlays carry real fills.
    taskStrikeTrueBody:
      'Walk up to a straw effigy and left-click it to make it your target: its name appears at the top of your screen. Then press {attackKey} to start swinging. That first button is your plain attack, not a spell. Keep striking until one gives out.',
    taskStrikeTrueBodyTouch:
      'Walk up to a straw effigy and tap it to make it your target. Then tap the first button on the action bar to swing. Keep striking until one gives out.',
    taskStrikeTrueBodyPad:
      'Walk up to a straw effigy and press your target button to make it your target. Then press your first action button to swing. Keep striking until one gives out.',
    // The ability drill (q_ps_hone_the_edge): the yard's second lesson, and
    // the one that stops a graduate leaving the island auto-attacking.
    // {ability} is the localized name of THIS class's own attack and
    // {abilityKey} the key it sits on, both derived from the live kit, so
    // the card never tells a mage to press 1.
    taskHoneBody:
      'Left-click an effigy to target it, then press {abilityKey} to use {ability}. That is your own, not a plain swing. Land it three times.',
    taskHoneBodyTouch:
      'Tap an effigy to target it, then tap {ability} on the action bar. That is your own, not a plain swing. Land it three times.',
    taskHoneBodyPad:
      'Target an effigy, then press the action button holding {ability}. That is your own, not a plain swing. Land it three times.',
    // The death lesson (q_ps_the_long_walk). Three bodies, because the
    // lesson has three moments and a single static card would be wrong for
    // two of them: walk to the stone, release the spirit, walk back. The
    // copy names the literal buttons the death screen shows.
    taskLongWalkBody:
      'Press {bagsKey} to open your bags, then left-click the Passing Stone. It lays you down where you stand. Nothing here can hurt you, and this costs you nothing.',
    taskLongWalkBodyTouch:
      'Open your bags and tap the Passing Stone. It lays you down where you stand. Nothing here can hurt you, and this costs you nothing.',
    taskLongWalkBodyPad:
      'Open your bags and choose the Passing Stone. It lays you down where you stand. Nothing here can hurt you, and this costs you nothing.',
    // Dead, spirit not yet released.
    taskLongWalkDeadBody:
      'You have died, and you have lost nothing: no items, no coin, no experience. Step 1 of 2: click the Release Spirit button in the middle of your screen. You will rise as a ghost at the graveyard behind the camp.',
    taskLongWalkDeadBodyTouch:
      'You have died, and you have lost nothing: no items, no coin, no experience. Step 1 of 2: tap the Release Spirit button in the middle of your screen. You will rise as a ghost at the graveyard behind the camp.',
    taskLongWalkDeadBodyPad:
      'You have died, and you have lost nothing: no items, no coin, no experience. Step 1 of 2: choose Release Spirit in the middle of your screen. You will rise as a ghost at the graveyard behind the camp.',
    // A ghost walking back to the body.
    taskLongWalkGhostBody:
      'Step 2 of 2: you are a spirit, and nothing can touch you. Your body is the marker on your minimap. Walk to it. When you get close, a Resurrect at Corpse button appears: click it and you are alive again, with no penalty at all. That walk is ALWAYS free, and it is how you come back every time you die.',
    taskLongWalkGhostBodyTouch:
      'Step 2 of 2: you are a spirit, and nothing can touch you. Your body is the marker on your minimap. Walk to it. When you get close, a Resurrect at Corpse button appears: tap it and you are alive again, with no penalty at all. That walk is ALWAYS free, and it is how you come back every time you die.',
    taskLongWalkGhostBodyPad:
      'Step 2 of 2: you are a spirit, and nothing can touch you. Your body is the marker on your minimap. Walk to it. When you get close, a Resurrect at Corpse button appears: choose it and you are alive again, with no penalty at all. That walk is ALWAYS free, and it is how you come back every time you die.',
    taskShellBody:
      'The scuttlers pinch back. Left-click one to make it your target, then press {abilityKey} for {ability}, and keep attacking. If too many attack you at once, retreat back up the path: they give up the chase quickly, and your health returns while you rest.',
    taskShellBodyTouch:
      'The scuttlers pinch back. Tap one to target it, then tap {ability} on the action bar. If too many attack you at once, retreat back up the path: they give up the chase quickly, and your health returns while you rest.',
    taskShellBodyPad:
      'The scuttlers pinch back. Target one, then press the action button holding {ability}. If too many attack you at once, retreat back up the path: they give up the chase quickly, and your health returns while you rest.',
    // Caster arms (mage, warlock, priest, druid): their first real button is
    // the slot-2 spell, so the combat lessons teach the second button and
    // speak of casting. WORDY by M16, so the five non-Latin overlays carry
    // fills.
    taskStrikeTrueBodyCaster:
      'Walk up to a straw effigy and left-click it to make it your target: its name appears at the top of your screen. Then press {attackKey}, or click the second button on the action bar, to cast your spell. Keep casting until one gives out.',
    taskStrikeTrueBodyCasterTouch:
      'Walk up to a straw effigy and tap it to make it your target. Then tap the second button on the action bar to cast your spell. Keep casting until one gives out.',
    taskStrikeTrueBodyCasterPad:
      'Walk up to a straw effigy and press your target button to make it your target. Then press your second action button to cast your spell. Keep casting until one gives out.',
    taskShellBodyCaster:
      'The scuttlers pinch back. Left-click one to make it your target, then press {abilityKey} for {ability}, and keep casting from range. If too many attack you at once, retreat back up the path: they give up the chase quickly, and your health returns while you rest.',
    taskShellBodyCasterTouch:
      'The scuttlers pinch back. Tap one to target it, then tap {ability} on the action bar, and keep casting from range. If too many attack you at once, retreat back up the path: they give up the chase quickly, and your health returns while you rest.',
    taskShellBodyCasterPad:
      'The scuttlers pinch back. Target one, then press the action button holding {ability}, and keep casting from range. If too many attack you at once, retreat back up the path: they give up the chase quickly, and your health returns while you rest.',
    // The pearl detour (q_ps_mother_of_pearl): using a bag item at a marked
    // spot, a real fight, and looting a quest prize off the corpse. WORDY by
    // M16, so the five non-Latin overlays carry fills.
    taskPearlBody:
      "Follow the golden trail to the tide pool at the strand's west end. Standing at the water's edge, press {bagsKey} to open your bags and left-click the Briny Lure to call him up. Fight him as you fought the scuttlers, and when he falls, press {interactKey} on his shell to claim the Lustrous Pearl.",
    taskPearlBodyTouch:
      "Follow the golden trail to the tide pool at the strand's west end. Standing at the water's edge, open your bags and tap the Briny Lure to call him up. Fight him as you fought the scuttlers, and when he falls, tap his shell to claim the Lustrous Pearl.",
    taskPearlBodyPad:
      "Follow the golden trail to the tide pool at the strand's west end. Standing at the water's edge, open your bags and choose the Briny Lure to call him up. Fight him as you fought the scuttlers, and when he falls, press your interact button on his shell to claim the Lustrous Pearl.",
    taskWreckLineBody:
      'The castaway crates line the path toward Dawnrest Camp. Walk up to one until its name shows, then press {interactKey}, or left-click the crate, to pick it up. Six fill the haul.',
    taskWreckLineBodyTouch:
      'The castaway crates line the path toward Dawnrest Camp. Walk up to one until its name shows, then tap the crate, or tap the Use button, to pick it up. Six fill the haul.',
    taskWreckLineBodyPad:
      'The castaway crates line the path toward Dawnrest Camp. Walk up to one until its name shows, then press your interact button to pick it up. Six fill the haul.',
    taskPouchBody:
      'Press {interactKey} on {npc}, or left-click them, to open the stall, then left-click the Linen Pouch to buy it.',
    taskPouchBodyTouch: 'Tap {npc} to open the stall, then tap the Linen Pouch to buy it.',
    taskPouchBodyPad:
      'Press your interact button on {npc} to open the stall, then choose the Linen Pouch to buy it.',
    readyPouchBody:
      'Pouch bought. Press {bagsKey} to open your bags and left-click the Linen Pouch to buckle it into a free bag loop. Then head to {npc} and press {interactKey} to show it off.',
    readyPouchBodyTouch:
      'Pouch bought. Open your bags and tap the Linen Pouch to buckle it into a free bag loop. Then head to {npc} and tap them to show it off.',
    readyPouchBodyPad:
      'Pouch bought. Open your bags and choose the Linen Pouch to buckle it into a free bag loop. Then head to {npc} and press your interact button to show it off.',
    // The floating interact bubble over the coach's current target
    // (bootcamp.ts + coach_prompt_view.ts): one keycap chip plus one short
    // verb, readable without reading the card. Deliberately terse.
    promptTalk: 'Talk',
    promptTurnIn: 'Turn in quest',
    promptPickUp: 'Pick up',
    // The pearl on Mister Crabs' shell: name the prize, so a new player knows
    // the corpse still owes them something (CX).
    promptLootPearl: 'Loot the pearl',
    promptRead: 'Read',
    promptRing: 'Ring',
    promptHold: 'Hold',
    // The kill lessons' first half: click or tap the quarry, or use the pad's
    // target cycle, to make it your target.
    promptSelect: 'Select',
    promptAttack: 'Attack',
    // The ability drill's second half: the press it wants is the class's own
    // button, not the swing the previous lesson taught.
    promptUseAbility: 'Use ability',
    // The death lesson's rite: kneeling at the Passing Stone.
    promptKneel: 'Kneel',
    // Screen-anchored asks: the lessons whose answer is a press on the
    // interface rather than a place in the world. With the coach card gone
    // these ARE the instruction, so each names its own press.
    promptAccessInterface: 'Access interface',
    promptMoveToTarget: 'Move to {target}',
    promptSelectItem: 'Select {item}',
    promptOpenBags: 'Open your bags',
    promptCharacterSheet: 'Open your character sheet',
    promptLookAround: 'Hold right-click and drag to look around',
    promptJump: 'Jump',
    promptSummon: 'Summon',
    // The ring equip lesson (bootcamp_view.ts ringCardPlan): the pearl
    // quest's reward sits in the bags, and these two cards walk wearing it
    // and admiring it. WORDY by M16, so the five non-Latin overlays carry
    // fills.
    ringEquipTitle: 'Wear your prize',
    ringEquipBody:
      'You have been given the Mother of Pearl, and a reward does nothing sitting in a bag. Step 1 of 2: press {bagsKey} to open your bags, then left-click the ring to put it on.',
    ringEquipBodyTouch:
      'You have been given the Mother of Pearl, and a reward does nothing sitting in a bag. Step 1 of 2: open your bags and tap the ring to put it on.',
    ringEquipBodyPad:
      'You have been given the Mother of Pearl, and a reward does nothing sitting in a bag. Step 1 of 2: open your bags and choose the ring to put it on.',
    ringAdmireTitle: 'Look at you',
    ringAdmireBody:
      'Step 2 of 2: press {charKey} to open your character sheet. That screen shows everything you are wearing and the stats it gives you, and the ring is now on your hand. Check it whenever you pick up new gear.',
    ringAdmireBodyTouch:
      'Step 2 of 2: open your character sheet from the menu. That screen shows everything you are wearing and the stats it gives you, and the ring is now on your hand. Check it whenever you pick up new gear.',
    ringAdmireBodyPad:
      'Step 2 of 2: open your character sheet from the menu. That screen shows everything you are wearing and the stats it gives you, and the ring is now on your hand. Check it whenever you pick up new gear.',
    // The word between sequenced keycap chips ("D then W"): press order made
    // explicit, the playtest ask.
    keycapThen: 'then',
    // Ferryman Odo's guiding voice: the CAPTION rows the coach card shows
    // while the (English) VO clip plays. Each row mirrors one
    // scripts/voices/extra_lines.mjs guide__odo__* line; reword the two
    // together. WORDY by M16, so the five non-Latin overlays carry fills.
    voiceArrival:
      'Easy ashore, friend. See the golden path at your feet? It knows the way better than I do. Follow it.',
    voiceFirstFlag: 'That is one flag down. Keep those legs moving, only two to go.',
    voiceRunDone: 'A clean run, that. Overseer Pell holds your reward, go claim it.',
    voiceStationDoneA: 'Fine work. On to the next, the path is already lit for you.',
    voiceStationDoneB: 'You are getting the hang of this, no mistake.',
    voiceVeerOff: 'Hold up, friend, that is the wrong way. The golden path is behind you.',
    voiceGraduate:
      'The bell is rung for you. Eastbrook waits across the water, and you are ready for it.',
    // The closing card once Ferryman Odo has the last hand-in: ring home.
    bellTitle: 'Ring the bell',
    bellBody:
      'Your crossing is earned. Walk to the ferry bell beside the pier and press {interactKey}, or left-click it, to sail for Eastbrook.',
    bellBodyTouch:
      'Your crossing is earned. Walk to the ferry bell beside the pier and tap it to sail for Eastbrook.',
    bellBodyPad:
      'Your crossing is earned. Walk to the ferry bell beside the pier and press your interact button on it to sail for Eastbrook.',
  },
  // Minimap / compass / clock / coordinate widget tooltips and accessible names.
  widgets: {
    clockTitle: 'Local time - click to toggle 12/24-hour',
    worldCoordinates: 'World coordinates',
    coordinates: 'Coordinates',
    heading: 'Heading',
    minimapZoom: 'Minimap zoom',
  },
  nativeUpdate: {
    title: 'Update Available',
    body: 'A new version of World of ClaudeCraft is available. Update now for the latest fixes and improvements.',
    bodyWithVersion:
      'Version {version} of World of ClaudeCraft is available. Update now for the latest fixes and improvements.',
    notNow: 'Not now',
    update: 'Update',
  },
  // The visible OTA gate (src/ui/ota_update_overlay.ts + net/ota_update_gate):
  // in-app bundle downloads, distinct from the store-update prompt above.
  otaUpdate: {
    title: 'Game Update',
    downloading: 'Downloading update: {percent}',
    applying: 'Update downloaded. Restarting the game to apply it.',
    incompatible:
      'An update is required to play. It will be applied as soon as it finishes downloading.',
    // RETIRED from the overlay (the OTA dialog is deliberately
    // non-dismissable) but kept on purpose: deleting an English leaf whose
    // translations are already filled would force edits across every
    // i18n.locales overlay, which contributors must never touch. Do not
    // "clean this up"; the maintainer prunes retired keys at release.
    continueAnyway: 'Continue without updating',
    progressLabel: 'Update download progress',
  },
  // First-run camera-mode prompt (issue #1727): a one-shot modal on the first world
  // entry in a browser, offering Classic vs Mouse Camera. The mouse option title
  // reuses hud.options.mouseCamera; these are the surrounding strings. The setting
  // stays changeable later under Esc, Key Bindings.
  cameraPrompt: {
    title: 'Choose Your Camera',
    intro: 'Pick how the camera follows your character.',
    mouseDesc: 'Move the mouse to turn the camera without holding a button.',
    classicTitle: 'Classic Camera',
    classicDesc: 'Hold right-click and move the mouse to turn the camera.',
    changeLater: 'You can change this later under Esc, Key Bindings.',
    confirm: 'Confirm',
  },
  // Cast-bar progressbar accessible names (the visible spell name + seconds-left
  // text are the live status; these name which bar is which). One for the player's
  // own cast (#castbar) and one for the target/boss cast (#tf-castbar).
  castBar: {
    playerAria: 'Your Cast Bar',
    targetAria: 'Unit Cast Bar',
  },
  // Leaderboard window chrome: the close-control accessible label only. The board's
  // title / subtitle / column / loading / empty / retry strings live in the game.ts
  // catalog (game.leaderboard.*); this is the one control label the inline window
  // lacked an accessible name for.
  leaderboard: {
    close: 'Close',
    // High-score board tabs: the per-character board and the per-guild board.
    tabsLabel: 'High-score boards',
    tabPlayers: 'Players',
    tabGuilds: 'Guilds',
    tabDevs: 'Developers',
    // Guild-board column headers + the guild-tab empty state.
    guildName: 'Guild',
    members: 'Members',
    topLevel: 'Top',
    guildXp: 'Total XP',
    guildEmpty: 'No ranked guilds yet.',
    // Developer-board column headers + the dev-tab empty state. Contributors are
    // ranked by how many pull requests they have had merged into the open-source
    // repo (not raw commits: see hudChrome.devBadge.flavors.* for why).
    devName: 'Contributor',
    devTierCol: 'Badge',
    mergedPrs: 'Merged PRs',
    devEmpty: 'No ranked contributors yet.',
    // World Quests tab: the medal world quests' public ladders (best attempt
    // per character). One chip per scoreboard, then rank / name / medal and
    // the board's own number (waves held, seconds, or points).
    tabWorldQuests: 'World Quests',
    wqBoardsLabel: 'World quest scoreboards',
    wqMedal: 'Medal',
    wqWaves: 'Waves held',
    wqTime: 'Time',
    gliderCourseNames: {
      downs: 'Coastal Circuit',
      valleys: 'Valley Circuit',
      switchbacks: 'Ridge Switchbacks',
    },
    gliderDaily: '{course}: Today',
    gliderLifetime: '{course}: All time',
    gliderStart: 'Fly this course',
    gliderRankings: 'Glider course records',
    gliderPersonalRules:
      'Your offline records, saved with this character. Pass every ring in order. Daily records reset each day.',
    gliderRules:
      'Fastest complete flight wins. Pass every ring. Daily records reset with the realm. Records refresh within 30 seconds.',
    wqPoints: 'Score',
    wqSeconds: '{seconds}s',
    wqNoMedal: 'None',
    wqMedals: { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' },
    wqEmpty: 'No scores on this board yet. Finish the world quest to claim a spot.',
    // The top-three podium every tab shows on its first page: its list label and
    // the stand-in name on a place nobody holds yet.
    podiumLabel: 'Top three',
    unclaimed: 'Unclaimed',
    // The prestige star's tooltip on a ladder row and on a podium card: one key
    // with the rank interpolated, never a translated word glued to a number.
    prestigeTitle: 'Prestige {rank}',
  },
  // The World Quest rankings window (world_quest_leaderboard_window.ts): a
  // card per medal world quest, the top-three podium, the rest of the ladder,
  // and the viewer's own best pinned at the bottom. Column headers, the
  // loading / error / empty lines, and the medal names reuse the leaderboard keys.
  wqLadder: {
    title: 'World Quest Rankings',
    subtitle: 'The best attempt of every hero, one ladder per medal world quest.',
    close: 'Close World Quest Rankings',
    rankedBy: {
      waves: 'Ranked by waves held',
      seconds: 'Ranked by fastest time',
      points: 'Ranked by highest score',
    },
    rankedByMedal: {
      waves: 'Ranked by medal, then waves held',
      seconds: 'Ranked by medal, then fastest time',
      points: 'Ranked by medal, then highest score',
    },
    podiumLabel: 'Top three',
    unclaimed: 'Unclaimed',
    totalOne: 'One hero ranked',
    totalMany: '{count} heroes ranked',
    selfLabel: 'Your best',
    selfRank: 'Rank {rank}',
    selfNone: 'You have no score on this board yet. Finish the world quest to join the ladder.',
  },
  // Guild pledge board (docs/prd/guild-pledge-board.md): shared strings for the
  // guild high-score tab's pledge affordances AND the social window's Pledges
  // tab, so the two surfaces can never word the same state differently. Wordy
  // values (M16) ship their five non-Latin fills in the same change.
  pledge: {
    // The per-guild recruiting status on the board: set by the Guild Master
    // (setGuildPledgeSettings), defaults to accepting.
    open: 'Accepting pledges',
    closed: 'Not accepting pledges',
    // Level floor chip beside the status when the guild set one (> 1).
    minLevel: 'Level {level}+',
    // The board row's action button, and the chip shown once the viewer's own
    // pledge stands with this guild.
    action: 'Pledge',
    actionTitle: 'Pledge to {guild}',
    pledged: 'Pledged',
    yourGuild: 'Your guild',
    // The social window's officer tab: title, empty state, decision buttons.
    tab: 'Pledges',
    // The tab label while pledges are waiting ({count} pre-formatted).
    tabWithCount: 'Pledges ({count})',
    empty: 'No one has pledged to your guild yet.',
    accept: 'Accept',
    acceptTitle: "Accept {name}'s pledge",
    reject: 'Decline',
    rejectTitle: "Decline {name}'s pledge",
    // The recruiting settings editor (Guild Master + officers): the accepting
    // toggle, the level floor, and the free-text note shown on the board.
    settings: 'Recruitment',
    acceptingLabel: 'Accept pledges',
    minLevelLabel: 'Minimum level',
    noteLabel: 'Board note',
    notePlaceholder: 'Tell aspiring members what your guild is looking for',
    save: 'Save',
    // Guild board categories (src/sim/guild_board_category.ts): the
    // new-player-friendly opt-in in the same editor, and its helper line.
    newPlayerFriendlyLabel: 'New player friendly',
    newPlayerFriendlyHint: "Shown on the recruits' board at the Proving Shore signpost.",
    // The unguilded viewer's own standing pledge (social window guild tab).
    yourPledge: 'Your pledge: {guild}',
    since: 'Pledged {date}',
    withdraw: 'Withdraw pledge',
  },
  // Guild-rank editor (social window): the ranks tab, editable/viewer intro,
  // table headers, permission column labels and their hover help, row controls,
  // validation notices, remove confirmation, and the roster's promote/demote
  // hovers, which name the rank a click moves the member to. Wordy values (M16)
  // ship their five non-Latin fills in the same change.
  guildRanks: {
    tab: 'Ranks',
    introEdit:
      'Name your guild ranks and choose what each one may do. Changes apply to everyone holding the rank once you save.',
    introView: 'Each rank title and what it may do. Only the Guild Master can change them.',
    colRank: 'Rank',
    colTitle: 'Title',
    colMembers: 'Members',
    colActions: 'Order',
    // An untitled custom rank reads as its ladder position (the Guild Master
    // is rank 0), the way a guild ledger numbers its seats.
    numbered: 'Rank {n}',
    perm: {
      invite: 'Invite',
      remove: 'Remove',
      promote: 'Promote',
      bank: 'Guild Bank',
      officerChat: 'Officer Chat',
      motd: 'Billboard',
      events: 'Calendar',
    },
    // Column-header hovers: what each permission lets a rank do.
    permHint: {
      invite: 'Invite players to the guild and answer their pledges.',
      remove: 'Remove members who hold a lower rank.',
      promote: 'Promote and demote members who hold a lower rank, up to one rank below their own.',
      bank: 'Deposit and withdraw copper and items in the guild bank. Every member can view it.',
      officerChat: 'Read and speak in officer chat.',
      motd: 'Edit the guild billboard.',
      events: 'Add and remove guild calendar events.',
    },
    // Accessible names for the per-row controls ({rank} is the row's label).
    titleLabel: 'Title for {rank}',
    permLabel: '{perm} for {rank}',
    leaderLocked: 'The Guild Master always holds every permission.',
    add: 'Add Rank',
    save: 'Save Ranks',
    moveUp: 'Move {rank} up',
    moveDown: 'Move {rank} down',
    remove: 'Remove {rank}',
    full: 'A guild can have at most {max} ranks.',
    invalidTitle:
      'Rank titles use letters, numbers, spaces, apostrophes, and hyphens, up to {max} characters.',
    removeConfirm: 'Members holding {rank} will become {fallback}. Remove this rank?',
    removeAccept: 'Remove Rank',
    // Roster row hovers for the promote / demote buttons.
    promoteTo: 'Promote {name} to {rank}',
    demoteTo: 'Demote {name} to {rank}',
  },
  // Raid-lockout badge on the minimap rim + its hover/tap panel: the title, the
  // accessible label, the "all ready" line, and the unlock-countdown templates
  // (digits run through formatNumber; the units reorder per locale).
  raidLockout: {
    title: 'Raid Lockouts',
    allReady: 'All raids ready',
    daysHours: '{d}d {h}h',
    hoursMinutes: '{h}h {m}m',
    minutes: '{m}m',
    lessThanMinute: '<1m',
    // Entry-denied toast, enriched client-side with the live unlock countdown
    // ({raid} = the localized raid name, {time} = the formatted countdown).
    lockedToast: 'You are locked to {raid}. Unlocks in {time}.',
    // Display name for a heroic-difficulty lockout row ({name} = dungeon name).
    heroicName: 'Heroic {name}',
    // Entry-denied toast for a heroic daily lockout when no live countdown is
    // mirrored yet ({name} = dungeon name).
    heroicLocked: 'You are locked to Heroic {name}.',
    // A duel refused inside a raid that forbids them (src/sim/social/duel.ts; the
    // Smith's Heart, {name} = the raid's localized name). Wordy (M16): non-Latin
    // fills in the overlays.
    noDuel: 'You cannot duel in {name}.',
    // Display name for one boss of a per-boss raid lockout (the Smith's Heart:
    // src/sim/raid_boss_lockout_id.ts). {raid} = the raid's name, {boss} = the
    // boss page's name as the Adventure Journal titles it.
    bossName: '{raid}: {boss}',
    // The same boss's Heroic lock (Normal and Heroic save apart).
    bossNameHeroic: '{raid}: {boss} (Heroic)',
    // The sim's line (and loot refusal) for a raider saved to a per-boss raid
    // boss this week: the boss still falls, it just pays them nothing.
    bossSavedNoLoot: 'You have already defeated this boss this week, so it holds no loot for you.',
  },
  // The anti-boost kill XP rule (src/sim/progression/anti_boost_xp.ts): the
  // sim's once-per-run line when a group member 5 or more levels above an
  // instance mob turns off kill experience ({levels} = that gap). Wordy (M16):
  // non-Latin fills in the overlays.
  antiBoost: {
    noKillXp:
      'A group member is {levels} or more levels above these enemies, so kills here give no experience.',
  },
  // The practice DPS tracker (src/ui/hud/practice/): the compact readout that
  // appears while the player targets or hits a training dummy. It reads the
  // Damage Meters' own encounter ledger, so its numbers are the meters' numbers
  // for the local player; the per-second unit reuses hudChrome.meters.perSecond.
  practiceDps: {
    // Fallback header when no dummy name is known; normally the header is the
    // localized dummy name (entities.mobs.<id>.name).
    title: 'Practice Dummy',
    // The big live number. {value} is a compacted damage-per-second figure.
    liveDps: '{value} DPS',
    liveLabel: 'This run',
    // Shown while the player targets a dummy with no run in progress.
    prompt: 'Attack the dummy to start a run',
    // Sub-header above the finished-run list (newest first).
    previous: 'Previous runs',
    // {index} is 1-based, newest first ("Run 1" is the most recent).
    runLabel: 'Run {index}',
    // {total} is compacted total damage, {time} a pre-built "Xm Ys" duration.
    runSummary: '{total} in {time}',
  },
  // Drillmaster Hale's guided practice coaching (src/ui/hud/practice/
  // hub_lesson_controller.ts): the hub's own damage-meters lesson, plus the
  // optional healing one for druid/shaman/paladin/priest. One line at a
  // time, beside a real control (a keybind, a tab, a row, the history
  // arrow), never a wall of text. Wordy (M16): the five non-Latin fills
  // land in this same change.
  talkingHead: {
    label: 'Dialogue',
  },
  hubLesson: {
    target: 'Target the dummy to begin.',
    openWindow: 'Open {meters}.',
    // Touch has no keyboard shortcut: the real path is the labels the actual
    // touch controls carry (hudChrome.mobile.quickActionsLabel "Actions",
    // hud.core.mobileMore "More", hud.keybinds.actions.meters "Damage
    // Meters"), not a guessed "Menu" name for the anchor.
    openWindowTouch: 'Open {menu} → {more} → {meters}.',
    // Neutral fallback for a track this file forgets to override (never
    // shown in practice: every real step below resolves through the
    // track-specific pair instead).
    openTab: 'Switch to the right tab.',
    openTabDamage: 'Switch to the Damage tab.',
    openTabHealing: 'Switch to the Healing tab.',
    act: 'Land a hit to start the measurement.',
    actDamage: 'Attack the dummy to start the measurement.',
    actHealing: 'Cast a heal on the dummy to start the measurement.',
    // Shown only when the resolved heal exists but sits on no action-bar
    // slot: names the real fix (the Spellbook), never glows an unrelated
    // slot (see hub_lesson_controller.ts healChip()).
    addToBar: 'Add your heal to your action bar from your Spellbook, then cast it on the dummy.',
    readRow: 'Read your row, then press Continue.',
    readRowDamage:
      'Total is all your damage this run. DPS is damage per second over the run. Watch your row, then Continue.',
    readRowHealing:
      'Total counts health restored; healing past full health adds zero. HPS is health restored per second over the run. Read your row, then Continue.',
    findRun: 'Use the meter arrows to return to your practice run.',
    addAttackToBar:
      'Add your attack from your Spellbook to the action bar, then use it on the dummy.',
    ackContinue: 'Continue',
    viewBreakdown: 'Hover, focus, or hold your row for the per-ability split.',
    endRun: 'Turn off Attack and stop casting. After 5 seconds without a hit, this run ends.',
    endHealingRun: 'Stop healing for 5 seconds to finish this run, then you can replay the lesson.',
    inspectHistory: 'Use the history arrow to look back at that finished run.',
    compareAgain:
      'Return to Current with the right arrow, then attack the same dummy for about the same time.',
    reviewComparison:
      'Use the arrows to compare Total, DPS, and duration with your first run. Return to this run, then Done.',
    ackDone: 'Done',
    replay: 'Lesson complete. Practice freely, or replay these instructions.',
    replayAction: 'Practice again',
    // The world-anchored bubble over the dummy while the ask is to target
    // it (no keycap: a click or a target-cycle press has no single fixed
    // key worth naming, like the Proving Shore coach's own "select" ask).
    replayTarget: 'Target it again',
  },
  // The dungeon objectives tracker (src/ui/hud/dungeon/dungeon_tracker_*). Its
  // names come from the dungeon and mob entity keys, its counts from
  // questTracker.objectiveValue and its Heroic chip from finder.heroic. Its own
  // strings: the touch strip page's title on a heroic run, which joins two of
  // those ("The Hollow Crypt (Heroic)"), and the plate's finished state. That
  // one is NOT questUi.tracker.complete: it says a DUNGEON RUN is complete, and
  // a gendered locale agrees the quest word with "quest". Wordy (M16): the
  // five non-Latin fills land in this same change.
  dungeonTracker: {
    heroicTitle: '{name} ({difficulty})',
    complete: 'Complete',
  },
  // In-rift HUD tracker (issue #2655): floor position + a live "closes in"
  // countdown on the rift's backing world event. Digits run through
  // formatNumber; the clock templates are pre-built mm:ss / h:mm:ss so the
  // separator stays a plain colon, like every other HUD clock (vcup, finder).
  riftTracker: {
    title: 'Rift',
    // A Buried Hoard (a treasure map's vault) replaces the floor line with its goal.
    hoardTitle: 'Buried Hoard',
    hoardGoal: 'Defeat the hoard keeper',
    // Once the keeper falls the goal becomes the reward chest it leaves, then rests.
    hoardChestGoal: 'Open the hoard chest',
    hoardClaimedGoal: 'The hoard is yours',
    // {current}/{total} are 1-based floor numbers (e.g. "Floor 2 of 5").
    floor: 'Floor {current} of {total}',
    // {time} is a pre-built clock string (see clockMs/clockHms below). This is
    // about the overworld ENTRANCE closing to new parties, not the run ending:
    // an in-progress group keeps playing out past this deadline.
    closesIn: 'Closes in {time}',
    clockMs: '{minutes}:{seconds}',
    clockHms: '{hours}:{minutes}:{seconds}',
  },
  // The Last Keep interior map (the castle floor plan the minimap / world map
  // show inside the instance). The title composes the localized dungeon name
  // (entities.dungeons.the_last_keep.name, via dungeonDisplayName) with the
  // story the player currently stands on.
  lastkeepMap: {
    title: '{keep}: {story}',
    story: {
      undercroft: 'The Undercroft',
      state: 'The State Floor',
      residence: 'The Residence',
      tower: 'The Watch Tower',
    },
  },
  // Dawnhold Castle interior map (the Evergarden garden palace), same shape:
  // the title composes the localized dungeon name
  // (entities.dungeons.dawnhold_castle.name) with the current story.
  dawnholdMap: {
    title: '{keep}: {story}',
    story: {
      ground: 'The Garden Floor',
      solar: 'The Solar',
    },
  },
  // Eight-point compass abbreviations as drawn on the heading strip. Each locale
  // overrides with its own established compass abbreviations (e.g. West = "O" in
  // Spanish, "O" in French/Italian/Portuguese, "З" in Russian).
  compass: {
    N: 'N',
    NE: 'NE',
    E: 'E',
    SE: 'SE',
    S: 'S',
    SW: 'SW',
    W: 'W',
    NW: 'NW',
  },
  // DPS/HPS/threat meter number + unit formatting (the digits themselves go
  // through formatNumber; these carry the localizable unit/parenthesization).
  meters: {
    perSecond: '{value}/s',
    // Compact number units for the meters and the practice tracker: 12.3k, 1.2m.
    thousands: '{value}k',
    millions: '{value}m',
    perSecondRow: '{total} ({rate})',
    minutesSeconds: '{m}m {s}s',
    seconds: '{s}s',
    // Shown alongside the empty state so a first-time viewer understands the
    // panel is not broken: rows populate once party combat starts, and the
    // segment closes itself a few seconds after the fight ends.
    autoShowHint:
      'Rows appear automatically once your party deals damage or healing, and this segment closes a few seconds after combat ends.',
    // Threat tab subtitle when no engaged mob has a live hate table left (the
    // fight is over). The bars are damage dealt to {name}, not hate, and saying
    // so is the point: a frozen damage readout under a "Threat" heading is what
    // players read as the meter having stopped updating.
    threatFallback: 'No live threat: showing damage to {name}',
    // Threat tab subtitle when the engaged mob died or left mid-segment but DID
    // have a live hate table on this segment: these are still real threat
    // numbers, just latched at the last moment they were readable, not
    // recalculated from damage. Distinct from threatFallback above (which has
    // no threat numbers to show at all) so a tank who watched their threat
    // climb past a boss's health does not read the kill as having erased it.
    threatFrozen: 'Final threat vs {name}',
    // Hover breakdown for one bar: a header line, then one row per ability. On
    // the threat tab each contributor (member or pet) has its own bar, so the
    // panel is narrowed to that contributor's abilities.
    breakdownSummary: '{tab}: {value}',
    breakdownRow: '{value} ({percent})',
    breakdownOther: 'Other ({count})',
    targetsHeader: 'Targets',
    percent: '{value}%',
    petAbility: '{pet}: {ability}',
    melee: 'Melee',
    // Each meter panel is movable (drag its title bar) and resizable (drag the
    // corner grip), and the Healing / Threat meters can leave the tabbed window
    // for one of their own.
    move: 'Drag to move this meter',
    resize: 'Drag to resize this meter',
    dock: 'Dock this meter back into the meters window',
    // Right-click menu on a meter tab's name. {meter} is the meter's own label
    // ("Healing", "Threat"), so the row reads as the action on that meter.
    separate: 'Separate {meter}',
    regroup: 'Regroup {meter}',

    // Settings button & quick menu
    settingsTitle: 'Details / Meter Settings',
    optionsEngineBadge: 'WoC Details! Engine',
    resetDefaults: 'Reset to Defaults',
    closeSettings: 'Close',
    densityCompact: 'Density: Compact (16px)',
    densityStandard: 'Density: Standard (20px)',
    bgGlass: 'Background: Glass (76%)',
    bgSolid: 'Background: Solid (98%)',
    bgMinimal: 'Background: Minimal (45%)',
    numDetailed: 'Numbers: Detailed',
    numCompact: 'Numbers: Abbreviated (k/M)',
    raidTotalsOn: 'Header group total: Yes',
    raidTotalsOff: 'Header group total: No',

    // Options dialog sidebar tabs
    tabGeneral: 'Window & Background',
    tabGeneralDesc: 'Opacity, scale, lock',
    tabBars: 'Bars & Textures',
    tabBarsDesc: 'Height, spacing, animation',
    tabText: 'Text & Typography',
    tabTextDesc: 'Fonts, k/M, DPS, rank',
    tabHeader: 'Header & Title',
    tabHeaderDesc: 'Group total, title bar',
    tabCombat: 'Combat & Limits',
    tabCombatDesc: 'Max rows, shields',
    tabPresets: 'Quick Themes',
    tabPresetsDesc: 'One-click presets',
    tabProfiles: 'Profiles & Import',
    tabProfilesDesc: 'Export, import, and profiles',

    // Tab 1: General (Window & Background)
    groupWindow: 'Window Appearance & Background',
    bgMode: 'Background Mode',
    bgModeDesc: 'Visual styling for the meter panel.',
    optGlass: 'Glass (Blur)',
    optGlassDesc: 'Frosted blur effect',
    optSolid: 'Solid',
    optSolidDesc: 'Dark high-contrast panel',
    optMinimal: 'Minimal',
    optMinimalDesc: 'Faint translucent',
    optTransparent: 'Transparent',
    optTransparentDesc: 'No background, bars only',
    bgOpacity: 'Background Opacity',
    bgOpacityDesc: 'Opacity percentage for the window background.',
    windowScale: 'Window Scale',
    windowScaleDesc: 'Increase or decrease the overall meter scale.',
    lockPosition: 'Lock Position',
    lockPositionDesc: 'Lock the window to prevent accidental dragging or resizing in combat.',

    // Tab 2: Bars & Textures
    groupBars: 'Bar Geometry & Texture',
    barHeight: 'Bar Height',
    barHeightDesc: 'Vertical thickness of each combat row (14px compact to 26px spacious).',
    barSpacing: 'Bar Spacing',
    barSpacingDesc: 'Vertical pixel gap between adjacent rows.',
    barTexture: 'Bar Texture',
    barTextureDesc: 'Visual finish and shading over the class color.',
    texSpecular: 'Glossy (Specular)',
    texSpecularDesc: 'Top highlight reflection with bevel',
    texSmooth: 'Smooth (Flat)',
    texSmoothDesc: 'Clean flat class color',
    texGradient: 'Gradient',
    texGradientDesc: 'Smooth horizontal color gradient',
    barAnimation: 'Smooth Bar Animation',
    barAnimationDesc: 'Fluidly interpolates bar growth and decay in real time.',
    alwaysShowMe: 'Always Show Me',
    alwaysShowMeDesc: 'Pins your player bar to the bottom if ranked outside visible rows.',

    // Tab 3: Text & Typography
    groupText: 'Text Formatting & Telemetry',
    numFormat: 'Number Format',
    numFormatDesc: 'Display style for totals.',
    optNumCompact: 'Abbreviated (k / M)',
    optNumCompactDesc: 'Example: 145.2k, 1.2M',
    optNumDetailed: 'Full Detailed',
    optNumDetailedDesc: 'Example: 145,200, 1,240,500',
    optNumDamageDps: 'Damage | DPS',
    optNumDamageDpsDesc: 'Example: 239.2k | 18.4k (clean telemetry bar)',
    showDps: 'Show Rate per Second (DPS / HPS)',
    showDpsDesc: 'Shows damage or healing rate per second on each bar.',
    showPercent: 'Show Percentage (%)',
    showPercentDesc: 'Shows percent contribution of total group output.',
    showRank: 'Show Rank (#1, #2...)',
    showRankDesc: 'Shows ordinal rank number beside the name.',
    showClassIcon: 'Show Class Icon',
    showClassIconDesc: 'Displays class or role icon next to each player.',
    groupFont: 'Combat Typography (Font Family)',

    // Tab 4: Header & Title
    groupHeader: 'Header Customization',
    showTitleBar: 'Show Title Bar',
    showTitleBarDesc: 'Displays top bar with combat segment name and controls.',
    showRaidTotals: 'Group Summary in Subtitle',
    showRaidTotalsDesc: 'Displays cumulative group DPS/HPS in the header subtitle.',

    // Tab 5: Combat & Limits
    groupCombat: 'Combat Rules & Limits',
    maxRows: 'Maximum Visible Rows',
    maxRowsDesc: 'Simultaneous bars (0 = unlimited, auto-fit to window height).',
    autoRows: ' (Auto)',
    barsUnit: ' bars',
    includeShields: 'Count Absorbs as Healing',
    includeShieldsDesc: 'Adds absorbed shield damage (Psalm of Warding, etc.) to Healing meter.',

    // Tab 6: Presets
    groupPresets: 'One-Click Quick Themes',
    applyPreset: 'Apply Theme',
    presetDetailsName: 'Modern Glass',
    presetDetailsDesc:
      'Frosted blur background, specular glossy bars, abbreviated numbers, and full telemetry.',
    presetDetailsBadge: 'Recommended',
    presetClassicName: 'Classic Solid',
    presetClassicDesc:
      'Dark high-contrast solid panel, flat class bars, uncompressed detailed numbers in classic layout.',
    presetClassicBadge: 'Classic',
    presetMinimalName: 'Pure Minimal',
    presetMinimalDesc:
      'Nearly transparent background, compact 16px bars without gaps, direct text without percentages.',
    presetMinimalBadge: 'Clean',
    presetRaidName: 'Raid Focus',
    presetRaidDesc:
      'Designed for raids: compact 18px density, 10-bar limit, visible group total, and pinned player bar.',
    presetRaidBadge: 'Raid',
    presetProGradientName: 'Pro Gradient',
    presetProGradientDesc:
      'Floating transparent panel, horizontal gradient bars, spec icons, and Damage | DPS telemetry.',
    presetProGradientBadge: 'Pro',

    // Tab 7: Profiles & Import/Export
    groupManageProfiles: 'Profile Management',
    activeProfile: 'Active Profile',
    activeProfileDesc: 'Select or manage independent profiles for different gameplay scenarios.',
    saveAs: 'Save As...',
    duplicate: 'Duplicate',
    deleteProfile: 'Delete',
    cannotDeleteDefault: 'The Default profile cannot be deleted',
    promptNewProfile: 'Name of the new profile:',
    profileCopySuffix: ' (Copy)',
    groupExport: 'Export Current Profile',
    exportDesc: 'Encoded profile string of your current configuration. Copy it to share or backup.',
    copyString: 'Copy Profile String',
    copiedFeedback: 'Copied to clipboard!',
    groupImport: 'Import Profile',
    importDesc: 'Paste a profile string (!WoC-Details:... or JSON) to apply and save.',
    importPlaceholder: 'Paste profile string here (!WoC-Details:...)',
    importNamePlaceholder: 'Profile name (optional)',
    importApply: 'Import & Apply',
    errEmptyProfile: 'Please paste a profile string.',
    errInvalidProfile: 'Error: Invalid or corrupt profile string.',
    importSuccess: 'Profile "{name}" imported successfully!',
    reportSent: 'Report copied and sent to chat',
    reportNoData: 'No data recorded.',
    noDetailedData: 'No detailed data',
    // The ability drill-down subtitle. Effective is the healing that landed;
    // the overheal percent is its share of total output (effective + overheal).
    // Wordy (M16): the five non-Latin fills land in this same change.
    detailHealSubtitle:
      'Effective: {effective} | Overheal: {overheal} ({overhealPercent}) | Hits: {hits} ({critPercent} crit)',
    detailHitSubtitle:
      'Hits: {hits} | Crits: {crits} ({critPercent}) | Average: {average} | Min/Max: {min} / {max}',
    noDeathEvents: 'No events logged before death',
    killedBy: 'Killed by {killer} ({ability})',
    lethalHit: 'Lethal Hit',
    recentCombatEvents: 'Last {count} combat events',
    backComparison: 'Comparison',
    comparisonNeedTwo: 'At least 2 fights are required to compare',
    backTimeline: 'Timeline',
    timelineCombatEvents: 'Combat events: {count}',
    backDev: 'Balance / Dev',
    balanceAbilitiesCount: 'Logged abilities: {count}',
    targetSubtitle: 'Target: {target}',
    noTargetData: 'No player data for this target',
  },
  // The optional "who applied this" tooltip line (showAuraCaster setting), shared
  // by the buff bar, debuff bar, and target strip so all three read identically.
  // Wordy (M16): the five non-Latin fills land in this same change.
  auraTooltip: {
    caster: 'Cast by {name}',
  },
  // The six aura tracks (src/ui/hud/aura_tracks/): bars of the auras YOU have
  // out, one frame per question. All wordy (M16): the five non-Latin fills land
  // in this same change.
  auraTracks: {
    defensives: 'Defensive Cooldowns',
    self: 'My Buffs',
    power: 'Offensive Cooldowns',
    utility: 'Movement and Stealth',
    friendly: 'My Buffs on Allies',
    shields: 'My Shields',
    // One row. {aura} is the ability, {unit} the ally carrying it; a row on
    // yourself uses selfRow instead and spends no width on your own name.
    row: '{aura} on {unit}',
    selfRow: '{aura}',
    // Shown instead of a countdown on a MODE row (stealth, travel form): the
    // sim's long duration there is anti-expiry, not a timer.
    mode: 'on',
    overflow: '{count} more not shown',
  },
  // The Target dots frame (#target-dots): the multi-target tracker for every
  // debuff the local player has out, one bar row each. All wordy (M16): the five
  // non-Latin fills land in this same change.
  targetDots: {
    // Accessible name of the frame itself (role="group").
    title: 'Target Dots',
    // One row: {aura} is the debuff you cast, {target} the enemy carrying it.
    // The order puts the ability first because that is what a player scans for;
    // a locale that needs the reverse order swaps the placeholders here.
    row: '{aura} on {target}',
    // Shown when more of your dots are running than the row cap can list. The
    // target frame strip remains the complete list, which the note names.
    overflow: '{count} more not shown',
  },
  targetAuras: {
    title: 'Target Auras',
    keybindLabel: 'Target Buffs and Debuffs',
    all: 'All',
    debuffs: 'Debuffs',
    buffs: 'Buffs',
    unlock: 'Move target aura window',
    lock: 'Lock target aura window',
    close: 'Close target aura window',
    configureRows: 'Configure target auras',
    fewerRows: 'Prefer fewer aura rows',
    moreRows: 'Prefer more aura rows',
    visibleRows: 'Preferred aura rows: {count}',
    showSources: 'Show aura sources',
    hideSources: 'Hide aura sources',
    ownAura: 'Your aura',
    opacity: 'Aura opacity: {percent}',
  },
  // Pet action bar disabled-state tooltips: the feed/heal-pet button stays
  // visible (never hidden) while it cannot currently be used, so a hunter
  // sees WHY instead of a button that looks broken.
  petFeed: {
    disabledFullHp: 'Pet is at full health',
    disabledNoFood: 'No food in your bags will heal your pet',
  },
  // Key Bindings panel action labels that the in-file BIND_ACTION_LABEL_KEYS map
  // (hud.ts) routes through t(). Kept here (not the constrained `hud` catalog
  // domain) so they are an English-only add.
  keybinds: {
    emoteWheel: 'Emote Wheel',
    targetFriendly: 'Target Nearest Friendly',
    targetFriendlyNext: 'Cycle Friendly Target',
    // The backward half of the Tab cycle (Shift+Tab by default); the forward
    // half is the `hud` catalog's existing `target` row. Worded as a CYCLE, not
    // as "previous enemy", so it cannot read as a classic last-target memory:
    // this bind walks the same ordered list backwards, it remembers nothing.
    targetPrev: 'Cycle Target Backward',
    // Discord is a brand name; it stays identical across locales.
    discord: 'Discord',
    bgFlag: 'Battleground Flag Action',
    // The friendly half of the `hud` catalog's existing `nameplates` row: that
    // key (V) hides every mob nameplate, this one (Ctrl+V) hides only the
    // friendly ones and leaves the enemies you are fighting alone.
    friendlyNameplates: 'Toggle Friendly Nameplates',
    sheathe: 'Sheathe/Unsheathe Weapon',
    // Hides the whole HUD for a clean screenshot or video (Alt+Z by default).
    hideInterface: 'Hide Interface',
    // Swimming: Jump swims up, this swims down.
    dive: 'Swim Down',
    // Pet bar (Ctrl+1..5 by default) key-binding rows + category header.
    categoryPet: 'Pet',
    petAttack: 'Pet: Attack',
    petStop: 'Pet: Stop',
    petTaunt: 'Pet: Taunt',
    petDefensive: 'Pet: Defensive',
    petAggressive: 'Pet: Aggressive',
    // Selects your own pet as your current target (the pet frame's click, on a key).
    // "Mark" is this catalog's own term for the target (unitFrame.targetLabel,
    // targetAnnounce), which also keeps the value NON-WORDY for the M16 guard.
    targetPet: 'Pet: Mark',
    // The party target hotkeys (F1..F10 by default): yourself, then the party
    // frame rows top to bottom. Wordy (M16): the five non-Latin fills land in
    // this same change.
    targetSelf: 'Target Self',
    targetParty1: 'Target Party Member 1',
    targetParty2: 'Target Party Member 2',
    targetParty3: 'Target Party Member 3',
    targetParty4: 'Target Party Member 4',
    targetParty5: 'Target Party Member 5',
    targetParty6: 'Target Party Member 6',
    targetParty7: 'Target Party Member 7',
    targetParty8: 'Target Party Member 8',
    targetParty9: 'Target Party Member 9',
    // Rideable mounts: the Z toggle (opens the stable while nothing is picked).
    mount: 'Mount / Dismount',
    // Mouse buttons are bindable pseudo-keys (src/game/mouse_binds.ts). The note
    // sits under the Key Bindings header so the capture prompt does not have to
    // spell it out. M3, M4, and M5 are the on-screen keycap labels, so they stay
    // identical across locales. Wordy (M16): the five non-Latin fills land in
    // this same change.
    mouseHint:
      'Mouse buttons work too: press the middle button (M3) or a thumb button (M4, M5) while binding. Left and right stay reserved for the camera, click to move, and clicking things in the world.',
    // The wheel is a pair of bindable pseudo-keys too (src/game/wheel_binds.ts):
    // the two zoom rows below hold it by default. Wordy (M16): the five
    // non-Latin fills land in this same change.
    zoomIn: 'Zoom Camera In',
    zoomOut: 'Zoom Camera Out',
    wheelHint:
      'The mouse wheel binds too: roll it up or down while binding, with Ctrl, Alt, or Shift held if you like. Zoom Camera In and Out sit on the bare wheel by default; move them to a chord such as Ctrl+wheel to free the wheel for abilities.',
    // A wheel notch has no release, so bind() refuses it on a held action.
    wheelHeldRefused:
      'A wheel notch cannot drive a held action such as movement. Pick a key or a mouse button for it.',
  },
  // On-bar action-bar key-binding mode (issue #1238): the Key Bindings menu's
  // single "Edit action bar keys" entry (replacing the wall of per-slot rebind
  // rows) plus the on-bar banner it opens. Wordy (M16): the five non-Latin
  // fills land in this same change, except `done`, which is short enough to
  // stay pending like an ordinary contributor add.
  actionBar: {
    editKeys: 'Edit action bar keys',
    editKeysHint: 'Click a slot on the action bar, then press a key to bind it.',
    bannerHint: 'Click a slot, then press a key to bind it. Click Done when finished.',
    bannerCapturing: 'Press a key to bind this slot...',
    boundToKey: 'Bound to {key}.',
    reset: 'Reset',
    done: 'Done',
    cancel: 'Cancel',
    // The small plus/minus buttons at the end of the primary bar: plus reveals
    // the next optional row (secondary, then third), minus hides the topmost
    // visible one. Same settings as the Interface options checkboxes.
    showExtraBar: 'Show Another Action Bar',
    hideExtraBar: 'Hide an Action Bar',
    // The are-you-sure prompt shown when a captured key is already bound
    // elsewhere: a key lives on one action at a time, so accepting UNBINDS the
    // other one. {key} is the key label, {other} the action losing it, and
    // {action} the one gaining it.
    conflictTitle: 'Key Already Bound',
    conflictBody: '{key} is already bound to {other}. Binding it to {action} will unbind {other}.',
    conflictAccept: 'Rebind Anyway',
    resetConfirmTitle: 'Reset action bar keys?',
    resetConfirmBody:
      'The first bar returns to its default keys. The second and third bars become unbound. This cannot be undone.',
  },
  // The character sheet's mount picker (mount_picker.ts; the old Mounts window
  // is retired, its keys stay per the retired-but-translated chrome precedent).
  // Names and descriptions come from the reference cards
  // (src/sim/content/mounts.ts carries the canonical English names for the sim
  // side); clickManage is the bag tooltip hint on a collected reins item.
  mounts: {
    title: 'Mounts',
    close: 'Close',
    select: 'Select',
    selected: 'Selected',
    riding: 'Riding',
    mount: 'Mount',
    dismount: 'Dismount',
    // Reins are usable items: the bag tooltip tells the player to use them. There
    // is no per-mount level gate and no picker, so the old requiresLevel /
    // pickFirst / keybindHint lines went with them.
    useToRide:
      "Use to wear this appearance and summon your mount. Keep this item in any character's bags or bank to share the appearance across your account. Riding training determines speed.",
    // The empty state, shown when the player owns no mount yet: a heading plus
    // how to earn a first one (the stablemaster's riding lessons) and the rarer
    // boss-drop mounts.
    emptyTitle: 'No mounts collected',
    emptyStableHint:
      'Reach level 20 and take riding lessons with Stablemaster Marla at the Highwatch Stables, west of Highwatch.',
    emptyDropHint: 'Rarer mounts drop from heroic dungeon bosses and Rift completions.',
    clickManage: 'Click to choose your mount',
    rarity_common: 'Common',
    rarity_rare: 'Rare',
    rarity_epic: 'Epic',
    spec_speed: '+{pct}% extra mobility',
    name_valorsteed: 'Valorsteed',
    name_grag_bear: 'Goliath Grag-Bear',
    name_stalkglider_snail: 'Moss-Shell Stalk-Glider',
    name_aether_hover_cycle: 'Aether-Jouster Hover-Cycle',
    name_shadowjump_toad: 'Kama-Kage the Shadow-Jump Toad',
    name_stormfeather_griffin: 'Sky-Reach Stormfeather',
    name_thunderstrut_gobbler: 'Thunderstrut the Grand Gobbler',
    name_goblin_rocket_sled: 'Goblin Rocket Sled',
    name_rallycart_rxt: 'Rallycart RXT',
    name_terrorspark_groundshaker: 'Dreadspark Groundshaker',
    name_referral_tank: 'Friendship Tank',
    name_referral_raptor: 'Friendship Raptor',
    name_drakemaw_raptor: 'Drakemaw Raptor',
    name_avian_strider: 'Viridian Valestrider',
    name_mech_bird: 'Cluckwork Mech Bird',
    name_lanternback_troll: 'Grumbol the Lanternback',
    name_lantern_hall_destrier: 'Lantern Hall Destrier',
    name_quarryheart_charger: 'Quarryheart Charger',
    name_chimeglass_tortoise: 'Tolliver the Chimeglass',
    name_rickshaw_mount: 'Bonebound Rickshaw',
    name_emberbristle_broom: 'Emberbristle Broom',
    name_wobbles_slime: 'Wobbles the Slime',
    name_nightwing_chimera: 'Nightwing Chimaera',
    desc_valorsteed: 'A hardy, sure-footed steed with a leather saddle.',
    desc_grag_bear: 'A hardy, sure-footed bear fitted with a heavy saddle.',
    desc_stalkglider_snail: 'A hearty, slow-burning snail with a mossy shell.',
    desc_aether_hover_cycle:
      'A powerful magitech bike designed for swift, low-hovering combat traversal.',
    desc_shadowjump_toad:
      'A massive, sure-footed giant toad, trained in lightning-fast shadowed bounds that cover any terrain.',
    desc_stormfeather_griffin:
      'A regal storm griffin that stalks the ground on rune-shod talons, wings furled.',
    desc_thunderstrut_gobbler:
      'A colossal storm-hatched gobbler that struts down from the Waking Peak, tail fanned like a thunderhead.',
    desc_goblin_rocket_sled:
      'A dangerously overbuilt goblin sled propelled by twin rockets and excellent bad judgment.',
    desc_rallycart_rxt: 'A pint-sized rally machine that provides enhanced travel speed.',
    desc_rallycart_skin: 'A tiny rally car with a mighty roar.',
    desc_wobbles_slime:
      'A big blue slime broken to the saddle. It hops instead of walking, wobbles under its rider, and carries bubbles drifting up through its jelly.',
    desc_terrorspark_groundshaker:
      'A compact armored engine with heavy tracks, a deep-bore cannon, and a saddle built for fearless pilots.',
    desc_referral_tank: 'Former referral stamp card reward.',
    desc_referral_raptor: 'Earned by helping your first bound friend complete a stamp card.',
    desc_drakemaw_raptor:
      'A saddle-broken brood raptor from the Drakemaw Caldera, all sinew and sprint, still smelling faintly of ash.',
    desc_avian_strider:
      'A towering saddle-bird whose heavy talons and folded wings turn every journey into a thundering sprint.',
    desc_mech_bird:
      'A hand-built clockwork war chicken that sprints on snapping servos, wind-up key still turning.',
    desc_lanternback_troll:
      'A hill troll broken to the yoke by lamplighters, carrying an iron throne across his shoulders with a storm lantern burning on either arm.',
    desc_lantern_hall_destrier:
      "Lantern Hall's war horse, barded in oak and iron under the guild's blue, with two storm lanterns swinging from his saddle to light the road home.",
    desc_quarryheart_charger:
      "A war-steed of the Smith's Heart: quarry-stone plates hung over a body of living fire, its heart beating white-hot behind gold ribs, ice-crystal horns on its brow and a mane of wind crackling with lightning.",
    desc_nightwing_chimera:
      'A twin-headed dusk wyvern from the ancient boughs, perched on taloned hind legs at rest and skimming above the ground on arcane-etched wings.',
    desc_chimeglass_tortoise:
      'A salt-flat tortoise who has outwalked three generations of caravans. Tinkers ground him spectacles from storm-glass and hung a bronze bell at his throat, so the road hears him long before it sees him.',
    desc_rickshaw_mount:
      'A rattling bone-cart with a bony grunt harnessed to the shafts, hauling you along at a dead run.',
    desc_emberbristle_broom:
      'A harvest broom bound with orange ribbon that hovers a hand above the ground, shedding embers from its bristles. A permanent reward from Gourdlight Eve.',
  },
  // The riding lesson at the Highwatch stables (q_riding_lessons): Stablemaster
  // Marla lends the player a training Valorsteed for the paddock race. Finishing
  // the course succeeds the lesson. Sim-side gameplay lives in
  // src/sim/mounts_training.ts. mountPrompt is retained for the legacy command;
  // the current flow starts on the glowing race platform.
  mountTraining: {
    mountPrompt: 'Press {key} to mount the training Valorsteed.',
    // Shown once the riding lesson is turned in and the reward reins land in the
    // bags. It must teach the ITEM, not a keybind: summoning your own mount is a
    // bag / action-bar click now.
    ownedMountPrompt: 'Choose your mount in Cosmetics. Use Mount / Dismount to ride.',
    ridePrompt: 'Follow the glowing marker to the start line, then press Start Race.',
    begin: 'Begin Lesson',
    success: 'You have tamed the Valorsteed.',
    returnToMarla: 'Return to Marla at the stables to buy your Valorsteed reins for 10g.',
  },
  // The show-jumping race in the stables paddock (src/sim/mount_race.ts): ride to
  // the glowing platform and press Start Race, watch the countdown, then clear
  // every jump (in any order) and ride back through the arch in time. countdown/
  // go are the center-screen count; startButton is the button; start/finished/
  // timeout are the banners; timeLeft is the bottom strip's only text.
  // {seconds} is a formatNumber-rendered count.
  mountRace: {
    startButton: 'Start Race',
    cancelButton: 'Cancel Race',
    go: 'GO!',
    start: 'Go! Clear every jump, then ride back through the arch.',
    toFinish: 'Ride back through the arch!',
    finished: 'Finished in {seconds}s!',
    timeout: 'Race Failed',
    progress: 'Gates {n} of {total}',
    timeLeft: '{seconds}s',
  },
  // The Vale Cup boarball minigame (docs/prd/vale-cup.md): the queue window,
  // the persistent indicator button, the in-match score strip, and the event
  // banners / log lines. Nation names are SHORT proper names; sport ability
  // names/descriptions localize through the entity catalog
  // (i18n.catalog/abilities.ts), not here.
  // Thornhollow Fields, the 5v5 capture-the-flag battleground: the queue window, the
  // in-match scoreboard strip, and the event banners/log lines.
  // The merged PvP window's chrome: the launcher (one button for Thornhollow Fields and
  // the arenas) and the tab-strip bracket labels.
  pvp: {
    // Icon-button hover: the initialism alone (the window names its own tabs;
    // the long form overflowed the tooltip).
    launcherTitle: 'PvP',
    mobileLabel: 'PvP',
    bracket1v1: '1v1',
    bracket2v2: '2v2',
  },
  bg: {
    title: 'Thornhollow Fields',
    // The one-paragraph pitch above the queue button: what the place is, then
    // what the match is. Kept to two sentences so the panel never scrolls.
    blurb:
      'Two ruined keeps face each other across a walled hollow in the shadow of Thornpeak: Crimson to the south, Azure to the north, and the older Ruin Courtyard between them that neither has ever held. Five a side, one banner each, and the first to carry three of theirs home takes the field.',
    modeTag: '5v5 Capture the Flag',
    offlineNote: 'Thornhollow Fields is syncing. The queue opens once the realm answers.',
    ratingSummary: 'Rating. {wins} wins / {losses} losses / {draws} draws',
    careerCaptures: 'Career captures: {count}',
    enterQueue: 'Enter the Queue',
    enterQueueParty: 'Enter the Queue (party of {count})',
    leaveQueue: 'Leave Queue',
    searching: 'Searching. {count}/{size} in queue.',
    queuedParty: 'Party of {count}.',
    queueNote:
      'Two teams of five. Steal the enemy banner and run it to your keep. First to 3 captures wins. Group up to 5 and queue together; grab Sprint Runes and weave the cover to lose your pursuers.',
    matchInProgress: 'Battle in progress. {crimson}:{azure}.',
    ladderAllTime: 'Ladder. All-Time',
    noRanked: 'No champions ranked yet. Be the first.',
    // The live section above the all-time board: rated champions connected
    // right now, best first (the arena tabs' hud.arena.ladderOnline twin).
    ladderOnline: 'Ladder. Online Now',
    noChallengers: 'No champions online right now. Be the first.',
    playerLevelClassTitle: '{name}. Level {level} {className}',
    // The live rows carry no level (they are drawn from the connected roster,
    // not the stored board), so they get their own name + class title.
    playerClassTitle: '{name}. {className}',
    // the in-match scoreboard strip
    crimson: 'Crimson',
    azure: 'Azure',
    yourTeamTitle: 'Your team',
    clock: '{minutes}:{seconds}',
    formUp: 'Form up: {seconds}',
    firstTo: 'First to {caps} captures',
    flagState: {
      home: 'Flag at the keep',
      carried: 'Flag stolen!',
      dropped: 'Flag on the ground',
    },
    respawnIn: 'Next wave: respawning in {seconds}',
    // the frozen post-match result screen (state 'ended')
    resultVictory: 'Victory!',
    resultDefeat: 'Defeat',
    resultDraw: 'Draw',
    leavingIn: 'Leaving the battleground in {seconds}',
    // the top-right kill feed (and its combat-log twin lines)
    killFeed: '{killer} felled {victim}',
    killFeedFallen: '{victim} has fallen',
    // event banners + combat-log lines (hud.handleEvents)
    foundBanner: 'Battle found. You fight for the {team}!',
    countdownBanner: 'Thornhollow Fields begins in {seconds}',
    startBanner: 'Capture the flag!',
    flagTakenLog: '{name} has taken the {team} flag!',
    flagDroppedLog: 'The {team} flag was dropped.',
    flagReturnedLog: 'The {team} flag was returned.',
    // The authored-map flag rehearsal (src/sim/social/map_objectives_run.ts) logs
    // a sim line per flag call, matched in src/ui/sim_i18n.ts. Taken, captured
    // and the clock's return reuse the three lines above; these two name the
    // player who dropped or returned the flag.
    flagDroppedByLog: '{name} dropped the {team} flag.',
    flagReturnedByLog: '{name} returned the {team} flag.',
    // The two flag objects' names (entityDisplayName, src/ui/entity_display_core.ts),
    // for the battleground's flags and the authored-map rehearsal's alike.
    flagNameCrimson: 'Crimson Flag',
    flagNameAzure: 'Azure Flag',
    // The touch-host confirm for the voluntary flag drop (a long press is also the
    // tooltip-peek gesture, so this cancel is the one that must not fire by accident).
    dropFlagConfirmTitle: 'Drop the flag?',
    dropFlagConfirmBody:
      'You are carrying the enemy flag. Dropping it leaves it on the ground, where either team can reach it.',
    dropFlagConfirmAccept: 'Drop the flag',
    // Across-screen banner variants (separate sink, separate length budget)
    boardToggleLabel: 'Match scoreboard. Press Enter to pin the full board open.',
    levelRequirement: 'You must reach level {level} to unlock queueing for this battleground.',
    board: {
      kills: 'Kills',
      assists: 'Assists',
      deaths: 'Deaths',
      captures: 'Captures',
    },
    flagTakenBanner: 'The {takers} have taken the {team} flag!',
    flagReturnedBanner: 'The {team} flag was returned!',
    capturedTeamBanner: 'The {takers} have captured the {team} flag! {crimson}:{azure}',
    capturedLog: '{name} captured the {team} flag. Score {crimson}:{azure}.',
    // SUPERSEDED, retained: the end moment used to be one long banner sentence.
    // It now rides the same across-screen banner family as the flag calls above
    // but as a big one-word verdict (resultVictory / resultDefeat / resultDraw,
    // reused from the scoreboard) over the secondary lines below. These three
    // keys stay in `en` because their translations are already shipped in the
    // maintainer-owned overlays, which a contributor never edits to delete a row.
    victoryBanner: 'Victory! Thornhollow Fields {crimson}:{azure}. Rating {rating} ({delta})',
    defeatBanner: 'Defeat. Thornhollow Fields {crimson}:{azure}. Rating {rating} ({delta})',
    drawBanner: 'Thornhollow Fields draw {crimson}:{azure}. Rating {rating} ({delta})',
    // The verdict banner's first secondary line: the score and the rating swing.
    endBannerDetail: 'Thornhollow Fields {crimson}:{azure}. Rating {rating} ({delta})',
    endLog: 'Thornhollow Fields ended {crimson}:{azure}. Rating {rating} ({delta}).',
    // Why the match ended, when it was not simply played to the capture target.
    // A timer ending used to read exactly like a played-out one.
    endedTimer: 'Time expired',
    endedForfeit: 'The match was forfeited',
    endedTimerLog: 'The match clock ran out; the higher score took the field.',
    endedForfeitLog: 'The match was forfeited.',
    // The first Thornhollow Fields win of each UTC day pays bonus Honor. ONE key
    // for both sinks (the standing invitation chip on the queue panel and the
    // verdict banner's bonus line): the sentence is identical, and a second key
    // would make every locale translate the same string twice. The log line is
    // its own key because it is past tense.
    firstWinBonusLine: 'First win of the day: +{honor} Honor',
    firstWinBonusLog: 'First win of the day: you gain {honor} bonus Honor.',
    // The weekly Double Honor event chip ({mult} is the event multiplier,
    // formatted). One key for the one surface; the calendar row below carries
    // its own longer copy. Scoped copy on purpose: the event doubles
    // Thornhollow Fields honor only, never arena or Fiesta honor.
    doubleHonorLine:
      'Double Honor Weekend: Thornhollow Fields Honor pays {mult}x today, and a played-out loss pays like a win',
    // Remaining-time calls, announced to the whole field (BG_TIME_WARNINGS).
    timeWarningMinutes: '{minutes} minutes remain',
    timeWarningOneMinute: 'One minute remains',
    timeWarningMinutesLog: '{minutes} minutes remain in the battle.',
    timeWarningOneMinuteLog: 'One minute remains in the battle.',
    // Landmark names written onto the M-key map's atlas plate. Each names a
    // rectangle the authored field itself declares, so they are the place names
    // a player calls out, not decoration: short proper nouns, painted on canvas
    // at plate-build time (battleground_map_painter). Each keep name titles its
    // whole END of the field (the keep plus the chamber in front of it), which
    // is the one name a player calls that ground by.
    map: {
      crimsonKeep: 'Crimson Keep',
      azureKeep: 'Azure Keep',
      ruinCourtyard: 'The Ruin Courtyard',
      graveyard: 'Graveyard',
    },
  },
  options: {
    spellTooltipOnHover: 'Spell Tooltips on Hover',
    clickMoveLeft: 'Left Click',
    clickMoveRight: 'Right Click',
    // Running client version + build id, shown as small secondary text at the foot
    // of the settings menu so players can confirm their build without closing it.
    version: 'v{version} ({build})',
    // The Game Menu row (and its sub-view title) that holds the three on-screen
    // overlay panels: Auras, Cooldown Manager and Performance Overlay.
    overlays: 'Overlays',
    // Adaptive browser-effects tier control (Graphics panel). Auto detects the
    // browser engine/version + device; the rest pin the CSS-effects tier.
    browserEffects: 'Browser Effects',
    browserEffectsAuto: 'Auto',
    browserEffectsFull: 'Full',
    browserEffectsReduced: 'Reduced',
    browserEffectsMinimal: 'Minimal',
    browserEffectsNote:
      'Auto tones down heavy CSS effects (blur, glow, background motion) based on your browser and device. Lower it manually if the interface feels sluggish.',
    // Renderer-bound graphics draft and its single apply/recovery action.
    graphicsApply: 'Apply Graphics',
    graphicsApplying: 'Applying graphics settings...',
    graphicsApplied: 'Graphics settings applied.',
    graphicsSaved: 'Graphics settings saved. The active renderer already matches them.',
    graphicsFailed: 'Graphics could not be applied. Your previous settings are still active.',
    graphicsRetry: 'Retry Graphics',
    graphicsFatal: 'Graphics recovery failed. Reload the game to continue.',
    graphicsReload: 'Reload Game',
    graphicsDraftChanged: 'Graphics changes are ready to apply.',
    // Graphics panel card titles (the wide two-column card form), the
    // per-system dial labels the hud.options block does not already carry,
    // and the notes under the dials.
    gfxSectionQuality: 'Quality',
    gfxSectionWorld: 'World Detail',
    gfxSectionLighting: 'Lighting & Effects',
    gfxSectionCamera: 'Camera',
    gfxSectionDisplay: 'Display',
    gfxSectionSystem: 'System',
    gfxSectionTouch: 'Touch Controls',
    gfxViewDistance: 'View Distance',
    gfxWaterQuality: 'Water Quality',
    gfxCharacterDetail: 'Character Detail',
    gfxAmbientOcclusion: 'Ambient Occlusion',
    gfxBloom: 'Bloom',
    gfxAntiAliasing: 'Anti-Aliasing',
    gfxDynamicLights: 'Dynamic Lights',
    gfxGhostFade: 'Camera Ghost',
    gfxGhostFadeDithered: 'Dithered',
    gfxGhostFadeSmooth: 'Smooth',
    gfxParticleEffects: 'Particle Effects',
    gfxHalf: 'Half',
    gfxCustomNote:
      'Changing a dial switches the quality preset to Advanced: a custom mix built on the High-quality base, starting from the levels shown for your current preset.',
    gfxEffectsNote:
      'Ambient Occlusion and Bloom ride the post-processing chain: with Effects & Lighting on Low the chain is off and they have no effect. Anti-Aliasing keeps working there, on a cheaper edge filter built into the final image pass.',
    // Interface Mode control (Graphics panel): desktop keyboard/mouse vs the
    // on-screen touch controls. Auto detects the device; the rest force one.
    interfaceMode: 'Interface Mode',
    interfaceModeAuto: 'Auto',
    interfaceModeDesktop: 'Desktop',
    interfaceModeTouch: 'Touch',
    interfaceModeNote:
      'Auto picks desktop or touch controls from your device. Choose Desktop to force keyboard and mouse (useful on a tablet with a keyboard), or Touch for the on-screen controls.',
    // Audio panel slider for the environment bus (wind, birds, rain, water,
    // dungeon air, campfires, forges), separate from the Sound Effects slider.
    ambienceVolume: 'Ambience Volume',
    // Audio panel toggle for the per-footfall step clips (off by default).
    footstepSounds: 'Footstep Sounds',
    // Audio panel toggle for the discrete interface and feedback cues (loot, level,
    // quest, whisper, and the combat miss/dodge/parry beeps; on by default). Off
    // silences just those without touching the SFX volume or the world sounds.
    interfaceSounds: 'Interface and Feedback Sounds',
    // Toggle for the OSRS-style click-feedback marker: entity targets and
    // click-to-move destinations (on by default).
    clickFeedback: 'Click Marker',
    // Keybind panel toggle: pointer-lock the canvas during a camera drag so the
    // cursor cannot leave the window (hit the screen edge or slip to a second
    // monitor) while rotating. On by default.
    lockCursorOnRotate: 'Lock Cursor While Rotating',
    keybindHelpLockCursorOnRotate:
      'Keeps the mouse cursor inside the window while you drag to rotate the camera, so it cannot reach the screen edge or move to another monitor. Turn off if you prefer a free cursor.',
    // Keybind panel toggle: request the camera-drag pointer lock with raw
    // (unadjusted) mouse input. On by default.
    rawMouseInput: 'Raw Mouse Input',
    keybindHelpRawMouseInput:
      'Reads mouse movement straight from the device while you drag to rotate the camera, skipping your system pointer speed and acceleration for steadier turning. Turn off to use your system mouse settings instead. Works only with Lock Cursor While Rotating on, and not on every browser or system.',
    showWalletOnCharacterScreen: 'Show Wallet on Character Screen',
    showWalletOnPlayerCard: 'Show Wallet on Player Card',
    // Interface panel twin of the character sheet's privacy eye: the same
    // per-device settings.showPlaytime preference, discoverable from Options.
    showPlaytime: 'Show Time Played on Character Screen',
    // Desktop-app only Interface row (the row renders only when the installed
    // shell exposes the GPU preference over the bridge). The stored shell field
    // is the inverse opt-out; the note carries the next-launch caveat, because
    // the shell picks its adapter at startup and cannot switch a live session
    // (both values are wordy, M16: the five non-Latin fills land in this same
    // change).
    forceHighPerfGpu: 'Use the Dedicated Gaming GPU',
    forceHighPerfGpuNote:
      'On by default: the desktop app asks this computer for its dedicated gaming GPU. Turn this off if the game will not start, opens to a black screen, or the laptop display goes blank. Takes effect the next time the game starts.',
    // Graphics System card, two rows: the shader warm-up worker (auto follows
    // the GPU backend) and, right under it, the Linux graphics backend row
    // (desktop app, Linux only; the shell applies it at the next launch).
    // Wordy values, M16: the five non-Latin fills land in this same change.
    shaderWarm: 'Shader Warm-up Worker',
    shaderWarmAuto: 'Auto',
    shaderWarmOff: 'Off',
    shaderWarmOn: 'On',
    shaderWarmNote:
      'Pre-warm shader cache in the background to prevent in-game stuttering. Auto: Enabled only when supported by your graphics system. (Recommended). On: Forced everywhere. May worsen performance on some setups. Off: Disabled.',
    // Graphics System card: the frame rate ceiling. The rate is a divisor of the
    // measured display refresh, so the status line under the buttons states
    // the rate actually obtained. Wordy values, M16: the five non-Latin fills
    // land in this same change.
    frameRateCap: 'Frame Rate Limit',
    frameRateCapAuto: 'Auto',
    frameRateCapDisplay: 'Display',
    frameRateCapSixty: '60',
    frameRateCapThirty: '30',
    frameRateCapNote:
      'Limits how many images the game draws each second. On a computer that cannot keep up with its display, a lower limit gives a steadier picture and keeps the computer cooler. The limit follows your display, so the real rate can differ a little from the number. Auto lowers the limit only when this computer cannot keep up with its display, then keeps it steady. (Recommended). Display: no limit.',
    frameRateCapStatusPaced: 'Drawing {fps} images per second on a {hz} Hz display.',
    frameRateCapStatusUnpaced: 'Limiting to {fps} images per second.',
    frameRateCapStatusInert:
      'This display already runs at or under this limit, so the limit changes nothing.',
    gpuBackend: 'Graphics Backend',
    gpuBackendAuto: 'Auto',
    gpuBackendVulkan: 'Vulkan',
    gpuBackendOpenGL: 'OpenGL (slow)',
    gpuBackendNote:
      "Auto picks the best option for you. Vulkan is faster and recommended for most players. OpenGL is slower, but can help if Vulkan doesn't work properly. Takes effect the next time the game starts.",
    // The status line under the buttons: what this launch is ACTUALLY running.
    // Two whole sentences rather than one plus an appended parenthesis, so a
    // translator can move the aside where their language wants it. The backend
    // name is a placeholder, never concatenated.
    gpuBackendActive: 'Currently using {backend}.',
    gpuBackendActiveUnavailable: 'Currently using {backend} (unable to enable Vulkan).',
    // Auto held at OpenGL by the shell's GPU policy (electron/gpu_backend_policy.cjs):
    // the player is told why they are not on Vulkan, and that it is theirs to pick.
    gpuBackendActiveAutoCapped:
      'Currently using {backend}. Auto does not try Vulkan on this graphics card yet; pick Vulkan to try it.',
    // The shell refused the write (its own prefs write failed, or it rejected
    // the value): the stored choice never moved, so the sentence says what the
    // NEXT start will use rather than what was just clicked. Wordy value, M16:
    // the five non-Latin fills land in this same change.
    gpuBackendSaveFailed: 'The choice could not be saved. The next start keeps {backend}.',
    // What the player calls each backend in that line. Kept apart from the
    // picker labels on purpose: the OpenGL button reads "OpenGL (slow)", and
    // "Currently using OpenGL (slow) (unable to enable Vulkan)" would not do.
    gpuBackendActiveNameVulkan: 'Vulkan',
    gpuBackendActiveNameOpenGL: 'OpenGL',
    // The restart strip (src/ui/restart_strip_painter.ts): a setting that only applies at
    // the next launch of the desktop shell changed, so the panel offers the restart
    // Apply cannot stand in for. Wordy values, M16: the five non-Latin fills land in
    // this same change.
    restartPending: 'Some changes take effect after a restart.',
    restartGame: 'Restart Game',
    restartInProgress: 'Restarting the game...',
    restartFailed: 'The game could not restart itself. Quit and start it again.',
    // Interface panel toggle: publish the current zone to Discord as an
    // activity (desktop app only, on by default).
    discordPresence: 'Discord Rich Presence',
    discordPresenceNote:
      'Shows the zone you are in and how long you have been playing this session as your Discord activity, and anyone who can see your Discord profile can see both. Only the zone name, your session time, and the game are shared, never your character, your account, or who you are playing with. Needs the Discord app running on this computer.',
    // Interface panel toggle: nameplate glyph/outline, inspect block, player
    // card, and the Developers leaderboard tab (on by default).
    showDevBadges: 'Show Developer Badges',
    // Interface panel toggle: render your own overhead nameplate the way other
    // players see it (on by default).
    showOwnNameplate: 'Show My Nameplate',
    // Interface panel toggle: render other players' overhead nameplates (on by
    // default); off declutters crowded hubs, the current target stays visible.
    showPlayerNameplates: 'Show Player Nameplates',
    // Interface panel toggle: render a cosmetic buddy follower's nameplate,
    // name only, never a health bar (off by default: a buddy cannot be
    // attacked and has no health worth showing).
    showPetNames: 'Show Pet Names',
    // Interface panel: global HUD zoom slider, and the mirror of the landing
    // page's high-contrast backdrop toggle.
    uiScale: 'UI Scale',
    // Interface panel sliders: scale just the player / target unit frame
    // (wordy, M16: the five non-Latin fills land in the same change as each).
    playerFrameScale: 'Player Frame Scale',
    targetFrameScale: 'Target Frame Scale',
    // Interface panel toggle: anchor the player's own buff row to the movable
    // player frame (the debuff row then slides up beside the minimap) instead
    // of the classic two-row top-right corner (wordy, M16: the five non-Latin
    // fills land in this same change).
    // Interface panel choice rows: the health text mode printed on your own unit
    // frame and on the target (plus target-of-target) frame, the same table the
    // party frames use (wordy, M16: the five non-Latin fills land in this same
    // change).
    playerHealthText: 'Player Health Text',
    targetHealthText: 'Target Health Text',
    aurasOnPlayerFrame: 'Buffs on the Player Frame',
    // Interface panel toggle, disabled unless aurasOnPlayerFrame is on: flips
    // the anchored buff row to the other side of the player frame (wordy, M16:
    // the five non-Latin fills land in this same change).
    auraBarBelowFrame: 'Buffs Below the Player Frame',
    // Interface panel toggle: hangs the target frame's buff/debuff strip below
    // the frame instead of above it (wordy, M16: the five non-Latin fills land
    // in this same change).
    targetAurasBelowFrame: 'Target Auras Below the Frame',
    // Interface panel toggle: bypass the Low graphics preset's buff-icon cap so
    // every active buff always renders, at the cap's per-frame cost (wordy,
    // M16: the five non-Latin fills land in this same change).
    alwaysShowAllBuffs: 'Always Show All Buffs',
    // Interface panel toggle: append a "Cast by <name>" line to every buff/debuff
    // tooltip, so several casters' copies of the same aura (two paladins'
    // Blessings, two druids' Briarguards) are told apart at a glance. Off by
    // default (wordy, M16: the five non-Latin fills land in this same change).
    showAuraCaster: 'Show Aura Caster in Tooltips',
    highContrastBackground: 'High-Contrast Background',
    // Interface panel toggle: also engage auto-attack when using an offensive
    // ability, so white swings start without a separate Attack press (on by default).
    startAttackOnAbility: 'Auto-Attack on Ability Use',
    // Interface panel toggle: disengage auto-attack whenever the target
    // switches, instead of the classic default of carrying the swing over to
    // the new target (off by default; issue #1358).
    stopAutoAttackOnTargetSwitch: 'Stop Auto-Attack on Target Switch',
    // Interface panel toggle: loot corpses by walking past them (off by default).
    walkByAutoloot: 'Walk-by Autoloot',
    groundReticle: 'Ground-Targeting Reticle',
    // Interface panel toggle: Clique-style mouseover casting of friendly abilities
    // on the hovered unit frame, the party/raid rows and the target-of-target
    // frame alike (on by default).
    mouseoverCast: 'Mouseover Cast on Unit Frames',
    // Combat-tab toggle (off by default: ground left-clicks clear the target,
    // the classic behavior). On keeps the target on a ground left-click so
    // click-to-move repositioning does not deselect.
    stickyTarget: 'Keep Target on Ground Click',
    // Interface > Combat toggle (on by default) for the ADVISORY dungeon
    // alerts: the tip panel that explains a mechanic (over the action bar on
    // desktop, upper centre on touch, so the copy names no position). The
    // note says what turning it off does NOT hide (the prompts a player acts
    // on, and everything outside this panel). Both values are wordy (M16): the
    // five non-Latin fills land in this same change.
    showDungeonHints: 'Dungeon mechanic hints',
    showDungeonHintsNote:
      'Shows the tip panel that explains a dungeon mechanic and what to do about it. Turning this off hides only those tips: ground warnings, cast bars and debuffs stay. Prompts you act on always show: a cage to break out of, a chain to break, an object to use.',
    // Interface panel toggle + the item-tooltip lines it reveals (off by default).
    showItemLevel: 'Show Item Level',
    // Interface panel toggle for the on-screen Reliquary tracker (on by
    // default); shares the persisted switch with the eye toggle inside The
    // Reliquary window.
    showReliquaryTracker: 'Show Reliquary Tracker',
    // Interface panel toggle (on by default): confirm before a vendor sale of
    // anything beyond true junk. Off restores the classic one-click instant
    // sale for every item (wordy, M16: the five non-Latin fills land in the
    // same change).
    confirmVendorSell: 'Confirm Before Selling',
    confirmVendorSellNote:
      'Turning this off sells items with a single click and no confirmation, so a shifted bag slot could vendor the wrong item.',
    // Interface panel choice row under the toggle: the lowest item quality a
    // vendor sale still confirms for; anything below sells instantly (wordy,
    // M16: the five non-Latin fills land in the same change).
    confirmVendorSellMinQuality: 'Confirm Sales From Quality',
    confirmVendorSellMinQualityNote:
      'Items below this quality sell with a single click; a mis-sold item can still be bought back from the vendor.',
    // Successor of confirmVendorSellMinQualityNote, which now has no consumer
    // and keeps its reviewed overlay rows: plain gray junk no longer records a
    // buyback row (items.ts skipsVendorBuyback), so the old promise was false
    // for exactly the items this threshold always sells instantly.
    confirmVendorSellMinQualityNoteGray:
      'Items below this quality sell with a single click. A mis-sold item can be bought back from the vendor, except unsigned gray items.',
    itemLevelLine: 'Item Level {level}',
    itemScoreLine: 'Score {score}',
    // Interface panel toggle that reveals the optional second action bar row (off
    // by default). The abilities bound to its slots stay castable via their keybinds.
    showSecondaryActionBar: 'Show Secondary Action Bar',
    // Enabled only while the secondary row is visible. Slots remain reachable
    // through keybinds and the mobile action-ring pages while this row is hidden.
    showThirdActionBar: 'Show Third Action Bar',
    combineActionBars: 'Combine Action Bars',
    // Interface panel toggle (off by default): strips the black background,
    // border, and keybind label from action-bar slots with no ability or item
    // bound, so an unlearned class's bar reads clean instead of a wall of empty
    // squares. Bound slots (and the fixed Attack button) are unaffected, so the
    // slot layout used to arrange buffs/consumables on the extra rows holds.
    hideUnusedActionSlots: 'Hide Unused Action Slots',
    // Interface panel toggle (off by default) that locks the action bar slots
    // against drag-to-move, drag-to-replace, and clear so an accidental
    // click-and-drag mid-fight can't disturb a slot. Abilities still fire from
    // keybinds and clicks while locked.
    lockActionBars: 'Lock Action Bars',
    // Interface panel toggle for the classic "target of target" mini-frame (off by
    // default): a small unit frame under the target frame showing who your target
    // is targeting.
    showTargetOfTarget: 'Show Target of Target',
    // Interface panel toggle (off by default) for the current target's (and
    // target-of-target's) own melee/ranged swing timer, under the target
    // frame. Independent of showTargetOfTarget (the portrait mini-frame).
    showTargetSwingTimer: 'Show Target Swing Timer',
    // Interface > Combat: the "Style of Enemy Highlight" group heading and its
    // four independent checkboxes (all off by default, any mix allowed), each
    // adding one cue for a hostile current target.
    enemyHighlightStyle: 'Style of Enemy Highlight',
    enemyHighlightEdgeArrow: 'Screen-Edge Arrow Off-Camera',
    enemyHighlightNameplate: 'Big Framed Target Nameplate',
    enemyHighlightOverhead: 'Floating Marker Overhead',
    enemyHighlightReticle: 'Heavier Hostile Reticle',
    // The distance printed beside the screen-edge arrow, in yards.
    enemyHighlightDistance: '{yards} yd',
    // Interface panel toggle for the pet health strip under the player frame (on by
    // default; it only appears while you actually have a pet). Phrased from the
    // frame's own accessible name (unitFrame.petLabel) so the value stays NON-WORDY
    // for the M16 guard.
    showPetFrame: 'Show Your Pet',
    // Interface > Frames toggle (off by default): lifts the player's resource bar
    // (mana, energy, rage) out of the player frame into a frame of its own. The
    // two sliders under it size that frame and show only while it is detached.
    playerFrameResourceDetached: 'Detach Resource Bar',
    playerFrameResourceWidth: 'Resource Bar Width',
    playerFrameResourceHeight: 'Resource Bar Height',
    // Interface > Frames slider: how solid the King of the Hill bar's panel is
    // behind its text (the text itself never fades).
    hillBarOpacity: 'King of the Hill Background Opacity',
    // A pixel-size slider readout, e.g. "232 px".
    pixelsValue: '{value} px',
    // Interface > Combat toggles (both on by default) for the two dot-tracking
    // surfaces. Both show only the LOCAL player's OWN debuffs, on every class:
    // the icon row on an enemy's nameplate, and the standalone Target dots frame
    // that tracks them across every enemy at once. Wordy (M16): the five
    // non-Latin fills land in this same change.
    showNameplateDots: 'Show My Dots on Nameplates',
    // The slider under that toggle: how large the nameplate dot row draws, 100%
    // (plate-native) to 300%. Wordy (M16): the five non-Latin fills land in this
    // same change.
    nameplateDotScale: 'Nameplate Dot Size',
    // Interface > Combat (on by default), beside the dot tracker: the enemy
    // offensive/defensive tracker, a hostile player's tracked cooldowns (the PvP
    // medallion once used, defensives, offensives) as an icon row above their name,
    // plus its size slider. Wordy (M16): the five non-Latin fills land in this same
    // change.
    showNameplateCooldowns: 'Offensive/Defensive Tracker',
    nameplateCooldownScale: 'Offensive/Defensive Tracker Size',
    showTargetDots: 'Show Target Dots',
    // Interface > Combat rows for the six aura tracks. All wordy (M16): the five
    // non-Latin fills land in this same change.
    showDefensivesTrack: 'Show Defensive Cooldowns',
    showSelfBuffTrack: 'Show My Buffs',
    showOffensiveTrack: 'Show Offensive Cooldowns',
    showUtilityTrack: 'Show Movement and Stealth',
    showUtilityModes: 'Include Stealth and Travel Modes',
    showFriendlyTrack: 'Show My Buffs on Allies',
    showShieldTrack: 'Show My Shields',
    // Interface > Combat opt-out of the vivid floating combat text (school colours,
    // fan-out, crit and big-hit emphasis) back to the classic white and gold.
    classicCombatText: 'Classic Combat Text',
    // Graphics-panel opt-in (default off) for the interactive wake/ripple
    // simulation on water surfaces; bubbles and splash particles do not key
    // off it. It sits in the Display card beside Weather because it costs
    // GPU passes, not because it is a comfort toggle.
    waterRipples: 'Water Ripples (Wakes)',
    // Graphics-panel switch (default on) for the spell visual effects that
    // players and their pets cast in the 3D world. Off keeps everything an
    // enemy casts, area telegraph rings, crowd-control bands and cast bars.
    spellEffects: 'Spell Effects',
    // Camera card opt-in (default off): the over-the-shoulder Action Cam, plus
    // the shoulder slider (full left .. center .. full right) that only shows
    // while it is on. The slider readout: {pct} is a formatted percent.
    actionCam: 'Action Cam',
    actionCamShoulder: 'Action Cam Shoulder',
    actionCamShoulderLeft: 'Left {pct}',
    actionCamShoulderRight: 'Right {pct}',
    actionCamShoulderCenter: 'Center',
    // Interface panel picker for the opt-in first-person camera, which takes
    // over only at the closest zoom (scroll all the way in). The three choices:
    // off, first person that still shows your body below the head, and first
    // person with your character hidden entirely.
    firstPersonMode: 'First Person (Fully Zoomed In)',
    firstPersonOff: 'Off',
    firstPersonBody: 'Show Body',
    firstPersonNoBody: 'No Body',
    // Interface panel toggle for the fixed Attack button in the first action-bar
    // slot (on by default). Off frees that slot for a normal action (drag one in;
    // its key then casts it). Right-clicking the Attack button flips this off too.
    showAttackButton: 'Show Attack Button',
    showDailyRewardsChest: 'Show Daily Rewards Chest',
    // Touch-only Graphics panel toggles (mobile combat HUD rework, phase 2).
    // Camera joystick: hidden and off by default, swipe-look on open gameplay
    // space is the primary camera path; this opts into the dedicated stick.
    mobileCameraJoystick: 'Camera joystick',
    // Mirrors the touch layout (movement joystick right, camera joystick left)
    // for left-thumb-dominant players; the same setting as the Key Bindings
    // panel's leftHandedTouch row, surfaced again here alongside the joystick.
    mobileLeftHanded: 'Left-handed layout',
    touchPreciseAim: 'Precise Ground Targeting',
    touchPreciseAimNote:
      'Aim before casting ground spells. Turn off to cast instantly at the suggested point.',
    // Touch accessibility toggle (off by default): every gesture menu opens on a
    // tap instead of a swipe or a hold. The note below is the row's description.
    touchTapMenus: 'Tap menus',
    touchTapMenusNote:
      'Open the action, consumable and menu controls with a tap instead of a swipe. Tap an item to use it, tap the control again for its usual action, or tap outside to close.',
  },
  // Choice-row talents (the rows tab in the talents window). The row OPTION
  // names/descriptions are sim content (English source, localized with the
  // talent-copy batch); only the chrome lives here. defaultLoadout is the
  // loadout dropdown button's label while no saved build is active.
  talentRows: {
    tab: 'Choices',
    defaultLoadout: 'Default Loadout',
    // Badge on a row option whose mechanic is not implemented yet (empty
    // effect): the pill renders disabled so nobody picks a no-op talent.
    // Wordy (M16): filled in the five non-Latin locales in this change.
    comingSoon: 'Coming soon',
    readoutSummary: 'Talents: {head}, {spent}/{total} rows selected.',
  },
  abilityError: {
    shieldRequired: 'You must have a shield equipped.',
  },
  // Specialization screen: the detail rows shown under the selected spec's card
  // (role/description come from the spec itself; these label the extra facts).
  // Wordy leaves (M16): filled in the five non-Latin locales in this change.
  specPanel: {
    primaryAttr: 'Primary attribute',
    complexity: 'Complexity',
    complexityLow: 'Low',
    complexityMedium: 'Medium',
    complexityHigh: 'High',
    exampleAbilities: 'Example abilities',
    // Label for what a spec gets just for being picked (spec_baselines.ts plus
    // spec_output_tuning.ts), which otherwise never surfaces anywhere.
    specBonus: 'Specialization bonus',
    healing: 'healing',
    absorption: 'absorption',
    physicalAbilityDamage: 'melee and ranged ability damage',
    primaryHealingBonus: 'Increases primary healing by {pct} after other healing bonuses.',
    viewTalents: 'View talents',
    selectSpec: 'Select specialization',
    specUnlockBanner: 'Specialization Unlocked!',
    specUnlockHint: 'Press N to choose your specialization.',
  },
  // Controller / gamepad options panel (Options > Controller). Player-facing
  // chrome, so every label is a key here; the live numbers run through
  // formatNumber. The button names themselves (A / LB / D-pad, etc.) stay as
  // hardware glyphs in gamepad_map and need no translation.
  controller: {
    title: 'Controller',
    device: 'Connected Device',
    deviceConnected: 'Connected',
    deviceDisconnected: 'No controller detected',
    glyphStyle: 'Button Labels',
    glyphStyleAuto: 'Auto',
    glyphStyleXbox: 'Xbox',
    glyphStylePlayStation: 'PlayStation',
    glyphStyleNintendo: 'Nintendo',
    enable: 'Enable Controller',
    invertY: 'Invert Camera (Y)',
    deadzone: 'Stick Deadzone',
    cameraSpeed: 'Camera Speed',
    reticleSpeed: 'Reticle Speed',
    vibration: 'Vibration',
    buttons: 'Button Layout',
    resetButtons: 'Reset Button Layout',
    menuAction: 'Game Menu',
    confirmAction: 'Confirm / Select',
    zoomIn: 'Zoom In',
    zoomOut: 'Zoom Out',
    help: 'Left stick moves, right stick looks. Open a window to use the on-screen pointer.',
    // Cross hotbar: the trigger-modifier hotbar. The trigger and button names
    // shown beside each row are hardware glyphs from gamepad_map, so only the
    // chrome around them is keyed here.
    crossHotbar: 'Cross Hotbar',
    crossHotbarEnable: 'Enable Cross Hotbar',
    crossHotbarExpand: 'Double Cross Hotbar',
    crossHotbarHelp:
      'Hold a trigger to light eight action-bar slots on the d-pad and face buttons. Tap the other trigger to swap to the second set.',
    crossHotbarResetLayout: 'Reset Cross Hotbar',
    crossHotbarPosition: '{trigger} + {button}',
    crossHotbarOwnsButtons:
      'The triggers modify the cross hotbar while it is on. D-pad directions remain editable here for menus and movement.',
    cancelAction: 'Cancel / Back',
    subcommandsAction: 'Subcommands / Map',
    cycleHudAction: 'Cycle Interface',
    cycleSetAction: 'Change Hotbar Set',
    crossHotbarDisplay: 'Bar Display',
    crossHotbarDisplayFull: 'Full',
    crossHotbarDisplayCompact: 'Compact',
    crossHotbarDisplayMinimal: 'Only While Held',
    crossHotbarArrangeChord: '{bumper} + {button}',
    crossHotbarCarrying: 'Carrying {action}: confirm on a cell to place it, cancel to put it back.',
    // The button words stay generic (confirm / cancel): both are rebindable and
    // brand-dependent, and the chord that leaves the mode is the one the player
    // just pressed to enter it, so the line names what each press DOES instead.
    crossHotbarEditHint:
      'Arranging · d-pad moves · confirm picks up and places · cancel clears a cell',
    crossHotbarEditHelp:
      'Hold the left bumper and press the top face button to arrange the bar with the controller.',
    // The pad hint strip and the micro-menu legend: a controller's replacement
    // for the keyboard's implicit key knowledge. The glyph beside each label is
    // a hardware name from gamepad_map, so only the action words are keyed.
  },
  // Performance overlay (the customizable in-game stats panel + its Options
  // sub-view). Player-facing, so every label is a key here; the live numbers in
  // the overlay run through formatNumber and these unit strings. Distinct from
  // the older dev `?perf` trace output, which stays English like console.*. The real-DOM
  // `?diagnostics=1` panel below is localized because its chrome is user-visible.
  perf: {
    // The sub-view now holds more than the overlay (the desktop shell's System
    // Report section sits under it), so the view is "Performance" and the
    // overlay controls carry their own section heading inside it.
    title: 'Performance',
    overlaySection: 'Performance Overlay',
    enable: 'Show Performance Overlay',
    description: 'Choose which stats to show, where the overlay sits, and how it looks.',
    sectionPosition: 'Position',
    sectionAppearance: 'Appearance',
    sectionStats: 'Stats',
    positionX: 'Horizontal',
    positionY: 'Vertical',
    resetPosition: 'Reset Position',
    dragHint: 'Drag the overlay to move it, or use the sliders below.',
    opacity: 'Background Opacity',
    solidBg: 'Solid Background',
    fontScale: 'Text Size',
    textColor: 'Text Color',
    bgColor: 'Background Color',
    colorTheme: 'Color Theme',
    graph: 'Frame-Time Graph',
    thresholds: 'Color-Coded Warnings',
    presetsLabel: 'Quick Presets',
    presetMinimal: 'Minimal',
    presetStandard: 'Standard',
    presetEverything: 'Everything',
    // Category subheads the Stats toggles are grouped under (mirrors the metric
    // registry's groups: frame/timing, network, renderer, system).
    groups: {
      frame: 'Frame & Timing',
      network: 'Network',
      renderer: 'Renderer',
      system: 'System',
      input: 'Input',
    },
    // Short metric labels shown in the overlay's left column and the Stats toggles.
    labels: {
      fps: 'FPS',
      frameTime: 'Frame Time',
      fps1Low: '1% Low',
      fps01Low: '0.1% Low',
      ping: 'Ping',
      jitter: 'Jitter',
      predLead: 'Prediction Lead',
      snapshot: 'Snapshot Rate',
      serverTick: 'Server Tick Rate',
      connection: 'Connection',
      drawCalls: 'Draw Calls',
      triangles: 'Triangles',
      geometries: 'Geometries',
      textures: 'Textures',
      programs: 'Shaders',
      renderScale: 'Render Scale',
      gpu: 'GPU',
      memory: 'Memory',
      hitches: 'Hitches',
      entities: 'Entities',
      apm: 'APM',
    },
    // Color-theme preset names (also the swatches' accessible names).
    themes: {
      gold: 'Gold',
      frost: 'Frost',
      ember: 'Ember',
      jade: 'Jade',
      crimson: 'Crimson',
      mono: 'Mono',
    },
    // Value units, the digits are spliced in via formatNumber at the call site.
    units: {
      ms: '{value} ms',
      mb: '{value} MB',
      memPair: '{used} / {limit} MB',
      hz: '{value} Hz',
    },
    // Inline status badges shown when the relevant condition is active.
    badges: {
      backgrounded: 'Backgrounded',
      offline: 'Offline',
    },
    diagnostics: {
      panelAria: 'World of ClaudeCraft performance diagnostics',
      title: 'ClaudeCraft Performance Doctor',
      subtitle: 'A game-specific scan with evidence and code-level fixes.',
      aria: {
        liveMeasurements: 'Live performance measurements',
        scanProgress: 'Diagnostic scan progress',
        findings: 'Ranked diagnostic findings',
      },
      controls: {
        minimize: 'Minimize',
        expand: 'Expand',
        start: 'Start 15-second scan',
        refreshCensus: 'Refresh scene census',
        copyReport: 'Copy clear report',
        downloadReport: 'Download report',
        scanning: 'Scanning...',
        scanAnother: 'Scan another area',
        reportLogged: 'Report logged to console',
        copied: 'Copied',
        copyBlocked: 'Copy blocked: report logged',
        retestLowGraphics: 'Retest on Low graphics',
      },
      instruction:
        'For the best signal, enter Play Offline, move through the slow area, rotate the camera, and trigger the effect that stutters while the scan is running.',
      status: {
        pausedHiddenRestart:
          'Scan paused while this tab is hidden. It will restart when you return.',
        restoredRestart: 'Tab restored. Restarting a clean 15-second active-gameplay capture.',
        worldLoaded: 'World loaded. Waiting for the first playable frame.',
        pausedHiddenContinue:
          'Scan paused while this tab is hidden. Return to the game to continue.',
        collectingRemaining: {
          one: 'Collecting active gameplay: {seconds} second remaining',
          other: 'Collecting active gameplay: {seconds} seconds remaining',
        },
        waitingFrames: 'Waiting for representative gameplay frames: {current}/{minimum}',
        collectingNow: 'Collecting active gameplay: move through the problem area now.',
        ready: 'Ready to scan. Press Start and reproduce the slowdown.',
        waitingWorld:
          'Waiting for the game world. Choose Play Offline or enter an online character.',
      },
      metrics: {
        waitingRenderer: 'renderer: waiting',
        waitingCensus: 'scene census: waiting',
        waitingHitch: 'hitch attribution: armed on world entry',
        recent: 'recent  {fps} FPS | p95 {p95} ms | >50 ms {longFrames}',
        render: 'render  submit {submit} ms | world {world} ms | entities {entities} ms',
        scene: 'scene   {calls} calls | {triangles} tris | {views} views',
        hitches: 'hitches {hitches} | shaders {shaders} | uploads {uploads} | views {views}',
        hitchesBuild: 'zone builds {zoneBuilds} | off-frame {offFrame} | gc {gc}',
        gpu: 'GPU     {renderer}',
        waitingValue: 'waiting',
      },
      scoreHeadline: '{score}/100: {headline}',
      healthyNoFindings:
        'No actionable threshold fired. If a short hitch still bothers you, rerun the scan along the exact movement path that triggers it.',
      findingMeta: '{severity} | {confidence} confidence',
      sections: {
        evidence: 'Evidence',
        tryNow: 'Try now',
        codeFix: 'Code fix',
        source: 'Relevant source',
      },
      severity: {
        critical: 'CRITICAL',
        warning: 'WARNING',
        info: 'INFO',
      },
      confidence: {
        high: 'high',
        medium: 'medium',
        low: 'low',
      },
      diagnosis: {
        noProblemTitle: 'No material performance problem detected',
        summary: {
          findings: {
            one: '{findings} actionable finding from the last 10 seconds at {fps} FPS and {p95} frame p95.',
            other:
              '{findings} actionable findings from the last 10 seconds at {fps} FPS and {p95} frame p95.',
          },
          healthy:
            'The last 10 seconds held {fps} FPS with a {p95} frame p95. No game, browser, GPU, memory, asset, or network threshold fired.',
        },
        titles: {
          hardwareAcceleration: 'Software rendering is active',
          integratedGpu: 'The game is using the integrated GPU',
          highDpi: 'High resolution rendering is expensive here',
          forcedHighGraphics: 'Forced high graphics is reducing performance',
          lowMemory: 'Available device memory is low',
          browserStalls: 'Browser or extension stalls were detected',
          heapPressure: 'Browser memory pressure was detected',
          contextLoss: 'The graphics context was reset',
          gpuSubmit: 'GPU submission is the main frame bottleneck',
          sceneDraw: 'Scene draw cost exceeds the active graphics budget',
          shadowPass: 'The shadow pass uses a large share of draw calls',
          rendererWorld: 'World renderer updates are CPU-bound',
          rendererEntities: 'Entity view updates are CPU-bound',
          rendererNameplates: 'Nameplate painting is expensive',
          simCpu: 'Simulation work is consuming the frame',
          hudCpu: 'HUD updates are consuming the frame',
          eventCpu: 'Event processing is consuming the frame',
          shaderCompile: 'Shaders are compiling during gameplay',
          textureUpload: 'Texture uploads are causing gameplay hitches',
          zoneBuild: 'Zone streaming builds are causing hitches',
          viewCreate: 'Entity view creation is causing hitches',
          gcHitch: 'Garbage collections are running inside long frames',
          offFrameHitch: 'Long frames come from work outside the render callback',
          otherHitch: 'Unattributed long frames remain',
          assetStartup: 'Game startup is delayed by asset work',
          longTasks: 'Long browser tasks are blocking frames',
          networkLatency: 'Network delivery is delaying visible response',
          snapshotApply: 'Snapshot processing is blocking the client',
          generic: 'Performance rule {rule} needs attention',
        },
        causes: {
          environment:
            'A detected browser, GPU, memory, or device setting can limit performance before the game renders a frame.',
          graphics:
            'Measured graphics work is above the active frame or scene budget for this capture.',
          cpu: 'A measured CPU phase is taking enough main-thread time to miss the frame budget.',
          loading:
            'Resource preparation or first-use work happened on a visible gameplay or startup path.',
          network:
            'Network delivery or client snapshot processing is delaying the latest playable state.',
        },
        evidence: {
          environment: 'The environment rule {rule} matched this device and browser.',
          gpuSubmit: 'WebGL submission p95 is {submit}, or {share} of renderer p95.',
          frame: 'The recent window measured {fps} FPS with a {p95} frame p95.',
          sceneCalls: 'The scene uses {calls} draw calls against a target of {target}.',
          sceneTriangles: 'The scene submits {triangles} triangles against a target of {target}.',
          sceneCategory:
            'Scene category {category} contributes {calls} calls and {triangles} measured triangles.',
          censusNeeded: 'Refresh the scene census to identify the leading render category.',
          shadow:
            'The shadow pass submits {calls} calls, {share} of the baseline, and {triangles} triangles.',
          cpuPhase: 'Measured phase {phase} has a p95 of {p95}.',
          hitch: '{count} of {total} recorded hitches matched cause {cause}.',
          assets: 'The preload gate waited {wait} for {tasks} registered tasks.',
          failedAssets: 'Failed asset groups: {groups}.',
          longTasks: '{count} long tasks were measured, with p95 {p95} and maximum {max}.',
          network:
            'Snapshot interval is {interval}, latest age is {age}, and input echo p95 is {echo}.',
          snapshot: 'Snapshot parse and apply p95 is {work}; network gap p95 is {gap}.',
          generic: 'Diagnostic rule {rule} matched this capture.',
        },
        tryNow: {
          environment:
            'Correct the detected environment setting, restart, and repeat the same scan.',
          graphics: 'Retest the same camera path on Low graphics to confirm graphics pressure.',
          cpu: 'Repeat the scan while idle and while moving to isolate the CPU phase.',
          loading: 'Repeat the same route or first-use action to confirm when the hitch occurs.',
          network: 'Compare Play Offline with the same movement and camera path.',
        },
        codeFix: {
          environment:
            'Keep the detected fallback path within the shared graphics and memory budgets.',
          graphics:
            'Use the existing render budget, instancing, material sharing, LOD, and hidden-work skips.',
          cpu: 'Profile the named phase, remove repeated work and allocations, and preserve gameplay behavior.',
          loading:
            'Preload, pool, or spread the identified first-use work through the existing startup and streaming budgets.',
          network:
            'Reduce delivery or snapshot processing cost without weakening the authoritative server model.',
        },
      },
      report: {
        title: 'World of ClaudeCraft performance diagnosis',
        statusLine: 'Status: {status} ({score}/100)',
        capturedLine: 'Captured: {captured}',
        topFindingLine: 'Top finding: {finding}',
        summaryLine: 'Summary: {summary}',
        gpuLine: 'GPU: {gpu}',
        graphicsLine: 'Graphics: {tier}, render scale {scale}',
        recentLine:
          'Recent: {fps} FPS, p95 {p95}, {longFrames} frames over 50 ms, {frames} measured frames',
        resultHeading: 'Result',
        noThreshold: 'No actionable threshold fired in this capture.',
        findingHeading: '{index}. {title}',
        findingMeta: 'Severity: {severity}. Confidence: {confidence}.',
        rawSnapshotHeading: 'Raw snapshot',
        notAvailable: 'not available',
        status: {
          critical: 'critical',
          needsAttention: 'needs attention',
          healthy: 'healthy',
        },
      },
    },
  },
  // Options > Cooldown Manager (src/ui/hud/cooldown_manager/): floating,
  // non-clickable buttons for the spells the player picks, in groups.
  cooldownManager: {
    title: 'Cooldown Manager',
    intro:
      'Floating buttons for the spells you pick. They cannot be clicked: each one shows its cooldown, dims while you cannot cast it, and lights up when it is ready.',
    generalTitle: 'General',
    enabled: 'Show Cooldown Manager',
    idleOpacity: 'Opacity While Not Ready',
    combatOnly: 'Sounds Only in Combat',
    dragHint:
      'While this menu is open, every group shows on screen and you can drag it to move it.',
    addSingle: 'Add Single Button',
    addGrid: 'Add Button Group',
    addLine: 'Add Line of Spells',
    groupsFull: 'You have the most groups allowed. Delete one to add another.',
    noGroups: 'Add a single button, a group of buttons or a line of spells to get started.',
    groupSingle: 'Single Button {index}',
    groupGrid: 'Button Group {index}',
    groupLine: 'Line of Spells {index}',
    groupName: 'Group Name',
    spellCount: '{count} / {max} spells',
    orientation: 'Orientation',
    horizontal: 'Horizontal',
    vertical: 'Vertical',
    columns: '# Columns',
    rows: '# Rows',
    direction: 'Icon Direction',
    dirRight: 'Right',
    dirLeft: 'Left',
    dirDown: 'Down',
    dirUp: 'Up',
    iconSize: 'Icon Size',
    iconPadding: 'Icon Padding',
    opacity: 'Opacity',
    visCombat: 'In Combat',
    visHiddenHint: 'A hidden group still plays its sounds and lights your action bar.',
    showWhile: 'Show While',
    showOutOfCombat: 'Out of Combat',
    showIn: 'Show In',
    showInWorld: 'Open World',
    showInInstances: 'Instances',
    placeHint:
      'Instances are dungeons, raids, delves, rifts, battlegrounds, the arena and any other instanced area. Outside the places you tick, the group is hidden and silent.',
    groupOffHint: 'With no place ticked, this group never shows and never plays its sounds.',
    showTimer: 'Show Timer',
    positionX: 'Horizontal Position',
    positionY: 'Vertical Position',
    resetPosition: 'Reset to Default Position',
    deleteGroup: 'Delete Group',
    deleteGroupAria: 'Delete {group}',
    trackedTitle: 'Tracked Spells',
    trackedHint:
      'Drag a spell onto a group, or select it to choose its group and alerts. A button follows its spell when it changes into another one, and lights up when it does.',
    search: 'Search spells',
    searchPlaceholder: 'Search',
    notDisplayed: 'Not Displayed',
    otherSpells: 'Other Spells',
    otherSpellsHint:
      'Spells from your other specializations, talent choices and higher levels. Place one now and its button appears once you know it.',
    notKnown: '{spell} (not known yet)',
    aurasTitle: 'Procs, Engines and Buffs',
    aurasHint:
      'Engine resources and their stacks, procs, and the buffs your spells put on you. Anything else that has been on you shows up here too.',
    auraFallback: 'Aura',
    alertStacks: 'Alert at Stacks',
    alertStacksAny: 'On gain',
    alertStacksHint:
      'The button lights, pulses and chimes once the aura reaches this many stacks. On gain means as soon as it appears.',
    auraSoundHint: 'Plays when the aura comes up, or when it reaches your stack goal.',
    emptySection: 'Drop a spell here.',
    spellsEmpty: 'You do not know any spells yet.',
    selectSpell: 'Select {spell}',
    group: 'Group',
    groupFullOption: '{group} (full)',
    notInGroupHint: 'Put this spell in a group to show its button.',
    moveEarlier: 'Move {spell} earlier',
    moveLater: 'Move {spell} later',
    glowWhenReady: 'Light Up When Ready',
    glowWhenReadyHint: 'Brightens and outlines the button while the spell can be cast.',
    hotbarGlow: 'Hotbar Glow',
    hotbarGlowHint: 'Also lights this spell on your action bar while it is ready.',
    showButtonWhen: 'Show Button When',
    showReady: 'Ready',
    showNotReady: 'Not Ready',
    notReadyHint: 'Not ready means on cooldown, or not usable right now.',
    auraShowWhen: 'Show Button While the Aura Is',
    auraActive: 'Active',
    auraMissing: 'Missing',
    neverShownHint: 'With neither ticked, the button never shows, but its sound still plays.',
    reminderHint:
      'Buff reminder: the button lights up while this aura is missing and hides once you have it.',
    glowWhileMissing: 'Light Up While Missing',
    reminderGlowHint: 'Brightens, outlines and pulses the button while the aura is missing.',
    reminderSoundHint: 'Plays when the aura drops off.',
    sound: 'Ready Sound',
    soundHint:
      'Plays when the spell becomes ready, or when its button changes into another spell while ready.',
  },
  auraOverlay: {
    title: 'Auras',
    currentClass: 'Current class: {class}',
    previewHint: 'Use Setup Positions to move an aura without covering the menu.',
    noProcs: 'No supported proc is available for this character.',
    enabled: 'Show Aura',
    icon: 'Spell Icon',
    arcs: 'Side Crescents',
    groundRing: 'Ground Ring',
    groundRingSpellOrder: 'Ground Ring: Spell Order',
    crescentsSpellOrder: 'Side Crescents: Spell Order',
    size: 'Size',
    iconSize: 'Icon Size',
    crescentBlockSize: 'Crescent Block Size',
    groundRingBlockSize: 'Ground Ring Block Size',
    opacity: 'Opacity',
    color: 'Color',
    allOn: 'All On',
    allOff: 'All Off',
    reposition: 'Setup Positions',
    positioning: 'Positioning: {aura}',
    selectAura: 'Aura',
    done: 'Done',
    moveLeft: 'Move Left',
    moveUp: 'Move Up',
    moveDown: 'Move Down',
    moveRight: 'Move Right',
    moveEarlier: 'Move spell inward',
    moveLater: 'Move spell outward',
    screenPosition: 'Screen Position',
    spellOrder: 'Spell Order',
    reset: 'Reset Position',
    spellPosition: 'Spell order {position} / {count}',
    // The watchlist picker: any known spell that puts a buff on you can be given
    // its own aura vision, on top of the curated class procs above.
    watchlist: 'Watched Spells',
    watchlistHint:
      'Pick any spell that buffs you to give it its own aura. Picked spells get a full card below, with their own icon, color, position and ground ring.',
    watchlistEmpty: 'No other spell in your spellbook puts a buff on you.',
    watchlistWatch: 'Watch {spell}',
    watchlistUnwatch: 'Stop watching {spell}',
    watchlistCount: '{count} watched',
    // Sound cues attachable to any proc (src/game/aura_cue_catalog.ts). Named for
    // what the player hears, not for the class or proc, since any cue can go on
    // any spell.
    sound: 'Alert Sound',
    soundNone: 'No sound',
    soundVolume: 'Sound Volume',
    soundPreview: 'Play',
    soundPreviewAria: 'Preview the {sound} alert sound',
    soundHint:
      'A sound plays each time this spell procs. Turn the icon, crescents and ground ring off to have the sound alone announce it.',
    // The alternative notification channels a proc can be routed to, alongside or
    // instead of the on-screen aura.
    readyGlow: 'Hotbar Glow',
    readyGlowHint: 'Lights this spell on your action bar while its buff is up.',
    reticleTick: 'Reticle Tick',
    reticleTickHint: 'Adds a mark near the centre of the screen that lights when this spell procs.',
    haptic: 'Rumble',
    hapticNone: 'Off',
    hapticHint:
      'Vibrates a connected controller, or your phone. Ignored where the device has no haptics.',
    haptics: {
      tap: 'Tap',
      double: 'Double',
      long: 'Long',
    },
    cues: {
      softChime: 'Soft Chime',
      musicBox: 'Music Box',
      glassPing: 'Glass Ping',
      waterDrop: 'Water Drop',
      bubblePop: 'Bubble Pop',
      hardBell: 'Hard Bell',
      templeGong: 'Temple Gong',
      anvilStrike: 'Anvil Strike',
      coinDrop: 'Coin Drop',
      swordDraw: 'Sword Draw',
      blaringHorn: 'Blaring Horn',
      carKlaxon: 'Car Klaxon',
      sonarPing: 'Sonar Ping',
      electricZap: 'Electric Zap',
      catMeow: 'Cat Meow',
      owlHoot: 'Owl Hoot',
      wolfHowl: 'Wolf Howl',
      frogCroak: 'Frog Croak',
      windWhoosh: 'Wind Whoosh',
      steamHiss: 'Steam Hiss',
    },
    procs: {
      revenge: 'Revenge!',
      battleTrance: 'Battle Trance',
      overpowerCharge: 'Redhand Empowerment',
      suddenDeath: 'Sudden Death',
      victoryRush: "Victor's Surge",
      enrage: 'Mayhem: Enraged',
      heatingUp: 'Heating Up',
      arcaneCharge: 'Arcane Charges',
      aetherRush: 'Aether Rush',
    },
  },
  playerCard: {
    showWalletBadge: 'Show wallet badge',
  },
  // Landing-page (start screen) accessibility controls.
  landing: {
    // Footer toggle: swap the moving trailer for a static high-contrast backdrop.
    highContrast: 'High Contrast',
    highContrastAria:
      'Toggle high-contrast background: disables the moving trailer so start-screen text stays legible',
    // Dismissible advisory shown at boot to a player on a browser outside the
    // supported set (Chrome, Firefox, Safari); never shown in the desktop app or
    // a native mobile shell (issue #2266). Purely advisory: it never blocks play.
    browserSupport: {
      title: 'Heads up: unsupported browser',
      body: 'You may see reduced performance in this browser. For the best experience, get the desktop app for Windows, macOS, or Linux. Prefer playing in a browser? Chrome performs best, and Firefox and Safari are also supported.',
      getDesktopApp: 'Get the desktop app',
      continueInBrowser: 'Continue in browser',
      dismissAria: 'Dismiss the unsupported browser notice',
    },
  },
  warfare: {
    honorAmount: '{amount} Honor',
    dualPrice: '{money} + {honor}',
    balance: 'Honor: {amount}',
    honorFloat: '+{amount} Honor',
    // The reason-naming variant of the float above (src/ui/honor_float_view.ts):
    // the per-kill / per-assist drip says which one just paid.
    honorFloatReason: '+{amount} Honor ({reason})',
    honorGain: 'You gain {amount} Honor ({reason}).',
    notEnoughHonor: 'Not enough Honor.',
    reasons: {
      arenaWin: 'Arena victory',
      // Paid for a ranked loss and for a draw alike, so the line names the bout
      // rather than the result (the same reading as battlegroundComplete below).
      arenaComplete: 'Arena bout fought',
      fiestaKill: 'Fiesta takedown',
      fiestaComplete: 'Fiesta completed',
      fiestaWin: 'Fiesta victory',
      battlegroundWin: 'Thornhollow Fields victory',
      battlegroundFirstWin: 'first Thornhollow Fields win today',
      battlegroundComplete: 'Thornhollow Fields battle fought',
      battlegroundKill: 'honorable kill',
      battlegroundAssist: 'killing blow assisted',
      worldKill: 'world kill',
      worldAssist: 'world kill assisted',
      hillHold: 'holding the hill',
      // The day's Honor world quests (src/sim/world_quest_honor_slots.ts).
      worldQuest: 'world quest',
    },
    // Short labels for the floating text over your own character. Kept apart from
    // `reasons` above, which are mid-sentence fragments for the chat line.
    floatReasons: {
      kill: 'Kill',
      assist: 'Assist',
      firstWin: 'First Win',
      hill: 'Hill',
    },
  },
  // The World PvP tab of the merged PvP window (src/ui/hud/world_pvp/): the
  // /pvp flag toggle, its stakes, and the character's world record. Every
  // number is a resolved value from src/sim/pvp/world_pvp_rules.ts, never a
  // literal in the copy, so a retune never strands the text.
  worldPvp: {
    rewardTitles:
      'Earn permanent titles after {thresholds} of played time with World PvP on in the open world or in PvP instances. Logout, death, PvE instances and sanctuaries pause the timer. Switching off resets it.',
    rewardPaused: 'Current PvP streak: {time} played (paused in a sanctuary)',
    rewardPausedDead: 'Current PvP streak: {time} played (paused while dead)',
    rewardPausedInstance: 'Current PvP streak: {time} played (paused inside PvE instances)',
    rewardProgress: 'Current PvP streak: {time} played',
    tab: 'World PvP',
    title: 'World PvP',
    blurb:
      'Raise your flag to fight other flagged players anywhere in the open world. Defeat one and take a share of their purse, plus Honor toward Warfare gear. Battlegrounds and Arenas still pay more.',
    statusOn: 'Your PvP flag is up. Flagged players can attack you.',
    statusOff: 'Your PvP flag is down. You cannot attack or be attacked in the open world.',
    // The flag-down line is only true where the flag decides fights, so
    // free-for-all ground gets its own: standing there is the consent.
    statusOffFfa:
      'Your PvP flag is down, but on free-for-all ground you can still attack and be attacked.',
    statusDisarming: 'Your flag drops in {time}, or when your current fight ends.',
    // The second line of the status card: what the ground under the player says
    // (src/sim/pvp/world_pvp_zones.ts), or the realm line when the kill switch
    // is set, which outranks every zone.
    zoneSanctuary: 'Sanctuary: no world PvP here.',
    zoneContested: 'Contested ground: only flagged players fight here.',
    zoneFfa: 'Free-for-all ground: everyone here is fair game.',
    realmDisabled: 'World PvP is disabled on this realm.',
    // The stakes list, in reading order: where you can fight, what raises your
    // flag for you, what a kill moves, and how to put the flag back down.
    groundSanctuary:
      'The Proving Shore is the only sanctuary: you cannot enable World PvP or fight other players there.',
    groundContested: 'Everywhere else is contested: only two flagged players can fight.',
    groundFfa:
      'The Drakelands, the Frostveil Reach and the Amberfall use normal PvP flags. Entering an active King of the Hill circle enables your flag.',
    groupLine:
      'Party and raid members are never hostile to each other. Guildmates outside your group can fight.',
    markLine:
      'Entering an active hill circle enables World PvP. Leaving the circle keeps your flag up.',
    aidLine: 'Healing, shielding or buffing a flagged player in a world fight raises your flag.',
    stakeLine: 'The loser pays {cap} or {percent} of their purse, whichever is less.',
    spoilsLine:
      "When both of you are flagged, the killing blow's gold drops on the body with the loser's skull.",
    // One looted trophy skull (src/sim/pvp/world_pvp_spoils.ts): {name} is the
    // defeated player's name, carried on the copy.
    skullName: "{name}'s Skull",
    noStakeLine: 'Unflagged players cannot be attacked in the open world.',
    noTakeLine:
      'An unflagged fighter takes no gold either: it only moves between two flagged players.',
    honorLine: '{honor} Honor per kill, split between everyone who helped.',
    splitLine: 'A clean 1v1 pays the whole pot; helpers and their healers share it.',
    repeatLine:
      'Repeat kills of one player pay {second}, then {third}, then nothing; the count clears {reset} after the first kill.',
    greyLine: 'Players more than {levels} levels below you pay nothing.',
    disarmLine:
      'Switching off takes {minutes} minutes and waits until you leave the active hill and combat ends.',
    record: 'Record: {kills} kills, {deaths} deaths',
    enable: 'Enable World PvP',
    disable: 'Disable World PvP',
    keepUp: 'Keep Flag Up',
    confirmBody:
      'Other flagged players will be able to attack you anywhere and take up to {cap} from your purse when they win. You can switch off again, but it takes {minutes} minutes.',
    confirmAccept: 'Raise Flag',
    confirmCancel: 'Cancel',
    levelReq: 'Requires level {level}.',
    pending: 'Waiting for your PvP status from the realm.',
    commandHint: 'Chat: /pvp toggles the flag, /pvp on and /pvp off set it.',
  },
  // King of the Hill (src/ui/hud/hill/): the in-zone bar over the announced or
  // standing hill. Every number is a resolved value from src/sim/pvp/hill_rules.ts.
  hill: {
    title: 'King of the Hill',
    rising: 'The hill has not risen yet',
    heldYou: 'Your group holds the hill',
    heldOther: 'Another group holds the hill',
    heldNone: 'Nobody holds the hill',
    counts: 'Inside: you {yours}, holder {theirs}',
    countsUnheld: 'Inside: you {yours}, largest rival {theirs}',
    countsHolding: 'Inside: you {yours}, rival {theirs}',
    contestYou: 'Taking the hill: {seconds} of {total}',
    contestOther: 'Losing the hill: {seconds} of {total}',
    // The clock while its group is inside but not leading (src/sim/pvp/hill_rules.ts
    // hillProgressStep): a rival only pauses a capture, it never resets it. Short,
    // so the line fits the one-line track; the counts row above names the rival.
    contestYouPaused: 'Paused: {seconds} of {total}',
    contestOtherPaused: 'Rival paused: {seconds} of {total}',
    contestNone: 'Hold a majority inside for {total} to take it',
    inside: 'You are inside the circle',
    distance: '{yards} yd to the circle',
    rises: 'Rises in {minutes}',
    falls: 'Falls in {minutes}',
    pvpEntry: 'Entering the active circle enables World PvP.',
    pvpBanner: 'PvP',
    // The King of the Hill announcer (src/sim/pvp/hill_bounty.ts): League of
    // Legends' kill streak calls, shown to everyone in the hill's zone. {name}
    // and {killer}/{victim} are character names, spliced verbatim.
    callout: {
      killingSpree: '{name} is on a Killing Spree!',
      rampage: '{name} is on a Rampage!',
      unstoppable: '{name} is Unstoppable!',
      dominating: '{name} is Dominating!',
      godlike: '{name} is Godlike!',
      legendary: '{name} is Legendary!',
      shutDown: '{killer} has shut down {victim}!',
    },
    standingRaid: 'Raid members do not count: only parties can hold the hill',
  },
  // The World PvP Skull Bag (src/sim/pvp/skull_bag.ts): the sub-inventory pane
  // docked in the bags window (src/ui/hud/skull_bag/), its bag hint and its
  // item tooltip line.
  skullBag: {
    title: 'Skull Bag',
    // {count} is the number of skulls held.
    total: 'Skulls: {count}',
    close: 'Close the Skull Bag',
    clickOpen: 'Click to open',
    notCarried: 'Carry the Skull Bag in your bags to store or take skulls.',
    empty: 'Empty. While you carry the bag, skulls you loot go straight in.',
    // A row of skulls whose victim was never recorded.
    unrecorded: 'Trophy Skull',
    // {count} is the number of plain skulls carried in the bags.
    store: 'Store carried skulls ({count})',
    storeNone: 'No skulls to store',
    takeOne: 'Take 1',
    takeAll: 'Take all',
    // {item} is the row's skull name ("Bet's Skull" or "Trophy Skull").
    takeOneAria: 'Take 1: {item}',
    takeAllAria: 'Take all: {item}',
    tooltip:
      'Holds any number of Trophy Skulls without using bag space. While it is in your bags, skulls you loot go straight in. Click it in your bags to store or take skulls.',
  },
  // The WARFARE quartermaster's sectioned honor shop (#warfare-window,
  // src/ui/hud/vendor/warfare_vendor_window.ts). Only the SECTIONING strings
  // live here: the honor price, the honor balance, the panel title, the close
  // label and the confirm dialog's title/accept/cancel are all reused from
  // hudChrome.warfare, itemUi.vendor and heroicShop rather than duplicated.
  warfareShop: {
    // The gossip row that opens this window. A flagged NPC keeps its ordinary
    // goods row too (selling and buyback still have to be reachable), so this
    // row carries its OWN label and accessible name rather than a second
    // "Browse Goods" the player cannot tell apart.
    gossipOption: 'Browse Warfare Sets',
    gossipOptionAria: 'Browse the Warfare set shop offered by {name}',
    jewelry: 'Jewelry',
    weapons: 'Weapons',
    // Honor goods with nothing to wear (the World PvP Skull Bag).
    goods: 'Goods',
    // Group headings: Warfare Season 2 (the viewer's class sets and weapons)
    // listed above the Season 1 entry tier (warfare_vendor_window.ts).
    groupSeason2: 'Warfare Season 2: Vanguard',
    groupEntry: 'Warfare Season 1',
    // Direct buddy unlocks. Their own heading so a
    // companion never reads as a set piece the collection count is waiting on.
    companions: 'Companions',
    companionPurchase:
      'Permanently unlocks this buddy and summons it immediately. No item is added to your bags.',
    companionOwnedAria: '{item}, already collected or awaiting reveal',
    // Marks a piece the viewer already wears or carries. The tile still sells.
    owned: 'Owned',
    // The buy tile's accessible name, as ONE key per arm rather than a base name
    // with an "owned" fragment concatenated on: an aria-label REPLACES the
    // button's content, so the marker has to sit inside a sentence a translator
    // can reorder.
    buyAria: 'Buy {item} for {honor}',
    buyOwnedAria: 'Buy {item} for {honor}, already owned',
    // Honor purchases record no buyback, so a mis-tap is unrefundable: the
    // confirm gate matches the Heroic Marks shop's, whose title, accept and
    // cancel labels are currency-neutral and reused verbatim.
    buyConfirmBody: 'Buy {item} for {honor}? Honor purchases cannot be refunded.',
    // Season 1 rows sell for gold (WARFARE_SEASON1_PRICE_COPPER); still
    // soulbound with no sell value, so the same no-refund rule.
    buyConfirmBodyGold: 'Buy {item} for {price}? This purchase cannot be refunded.',
  },
  // Character sheet showcase layout: the four titled stat-panel headings under
  // the primary attribute tiles (a 2x2 block: Offense beside Spell, Defense
  // beside Ratings). Stat NAMES themselves reuse itemUi.stats.* / the
  // statInfo.names.* labels below; only these group headings are new here.
  // Spell holds the caster stats (Spell Power, Healing Power, Spell Crit);
  // Ratings holds the gear ratings that feed both the weapon and spell sides.
  charSheet: {
    offense: 'Offense',
    spell: 'Spell',
    defense: 'Defense',
    ratings: 'Ratings',
    // The average item level of the worn gear (gear_score_view.ts), shown above
    // the Offense panel and under the inspect window's model stage.
    gearScore: 'Gearscore',
    // The lifetime "Time Played" line at the foot of the sheet (the same
    // running total the /playtime chat command reports). The value composes
    // the two coarsest units from the plurals.playtime* fragments through
    // playtimeParts ({major}/{minor} arrive pre-localized), so a locale can
    // reorder or drop the separator.
    playtimeLabel: 'Time Played',
    playtimeParts: '{major}, {minor}',
    playtimeUnderMinute: 'Less than a minute',
    // Shown in place of the value while the eye toggle conceals it
    // (screenshot/stream privacy; the total keeps accruing).
    playtimeHidden: 'Hidden',
    showPlaytimeAria: 'Show time played',
    hidePlaytimeAria: 'Hide time played',
  },
  charSidebar: {
    label: 'Character details',
    subtitle: 'Level {level} {className} . {archetype} . Hobby: {hobby}',
    subtitleNoHobby: 'Level {level} {className} . {archetype}',
    stats: 'Stats',
    progression: 'Progression',
    skills: 'Skills',
    reputation: 'Reputation',
    currencies: 'Currencies',
    // The sheet's bottom tab strip: the paperdoll tab and the skills tab read
    // as Character and Professions there (stats/skills keep their ids).
    character: 'Character',
    professions: 'Professions',
    gathering: 'Gathering',
    crafting: 'Crafting',
    openProfessions: 'Open Professions',
  },
  // The Currencies tab (src/ui/hud/currencies/): every spendable balance that
  // is not coin. The faction rows stay pending until the World Quests scope's
  // Stage 2 chooses the currency model.
  // The treasure map window (src/ui/hud/treasure/): the parchment a read map
  // opens, and the faction-currency offer to raise it a rarity.
  treasureMap: {
    close: 'Close treasure map',
    zone: 'Somewhere in {zone}',
    hint: 'Find the ground this map shows, stand on the X, and use the map again to dig. A buried hoard opens for you and your party.',
    upgradeNote:
      "Redrawing it as a {rarity} map takes {inks} Cartographer's Ink (you hold {held}). The faction quartermasters sell it.",
    upgradeMaxed: 'No cartographer could better this map.',
    inkPickerTitle: "Use Cartographer's Ink on which map?",
    inkPickerHeld: "You hold {held} Cartographer's Ink.",
    inkPickerRead: 'Being followed: its X lies in {zone}. The X stays put.',
    inkPickerUnread: 'Unread ({count} held)',
    inkPickerCost: 'Redraw to {rarity}: {inks} ink',
    inkPickerCancel: 'Cancel',
    rarity: {
      common: 'Common',
      rare: 'Rare',
      epic: 'Epic',
      legendary: 'Legendary',
    },
  },
  currencies: {
    intro: 'None of these take bag space. Coin stays in your bag as always.',
    activities: 'Activities',
    factions: 'Factions',
    honor: 'Honor',
    delveMark: 'Delve Mark',
    wocToken: 'WoC Token',
    heroicMarkNote: 'Heroic dungeons . spend at the heroic quartermaster',
    // Every Honor source a player can reach, the day's Honor world quests
    // included (src/sim/world_quest_honor_slots.ts).
    honorNote: 'Battlegrounds, the arena, and world quests',
    delveMarkNote: 'Delves completed',
    wocTokenNote: 'Linked wallet balance',
    walletNotLinked: 'No wallet linked',
    wocPreview: 'Preview balance, not yet verified',
    lifetime: 'Lifetime {amount}',
    factionPending: 'Faction currency: pending Stage 2',
    riftWatchMark: 'Rift Watch Mark',
    riftWatchMarkNote: 'World Quests in Rift Watch zones',
    churchOrderCrest: 'Order Crest',
    churchOrderCrestNote: 'World Quests in Church Order zones',
    automatonCog: 'Automaton Cog',
    automatonCogNote: 'World Quests in Automaton zones',
  },
  // The world quest hover card (src/ui/hud/map/world_quest_tooltip_view.ts) and the
  // plain reward texts world_quest_view.ts builds for the screen-reader summary.
  worldQuestTooltip: {
    factionLine: 'Faction: {faction}',
    timeRemaining: 'Time remaining:',
    standingAmount: '{amount} {faction}',
    currencyAmount: '{amount} {currency}',
    standingReward: '+{amount} {faction} Standing',
    currencyReward: '+{amount} {currency}',
  },
  // The world quest entry banner (src/ui/hud/quest/world_quest_banner_view.ts):
  // the smaller line under the quest name when a world quest becomes active.
  worldQuestBanner: {
    subtitle: 'World Quest',
  },
  // The Reputation tab (src/ui/hud/reputation/). Faction and tier names are
  // PROVISIONAL: the World Quests scope leaves the final names to narrative.
  reputation: {
    intro:
      'All three factions progress at once: every world quest counts toward the faction of its zone.',
    faction: {
      rift_watch: 'Rift Watch',
      church_order: 'Church Order',
      automatons: 'Automatons',
    },
    hub: {
      rift_watch: 'Drifthaven',
      church_order: 'Brother Aldric',
      automatons: 'Wyrmwatch',
    },
    hubLine: '{hub} . {zone}',
    tier: {
      unknown: 'Unknown',
      recognized: 'Recognized',
      trusted: 'Trusted',
      proven: 'Proven',
      vanguard: 'Vanguard',
      champion: 'Champion',
    },
    factionTitle: {
      rift_watch: {
        unknown: 'Outsider',
        recognized: 'Watcher',
        trusted: 'Riftwalker',
        proven: 'Warden',
        vanguard: 'Riftwarden',
        champion: 'Champion',
      },
      church_order: {
        unknown: 'Outsider',
        recognized: 'Acolyte',
        trusted: 'Keeper',
        proven: 'Templar',
        vanguard: 'Dawnkeeper',
        champion: 'Champion',
      },
      automatons: {
        unknown: 'Outsider',
        recognized: 'Operator',
        trusted: 'Mechanist',
        proven: 'Artificer',
        vanguard: 'Forgemaster',
        champion: 'Champion',
      },
    },
    progress: '{current} / {next}',
    next: 'Next: {tier}',
    maxed: 'Highest standing reached',
    cappedByLevel: 'Standing pauses at {tier} until level 16',
    today: 'Today',
    questsDone: 'World quests completed',
    questsDoneValue: '{done} / {total}',
    resetsIn: 'Board',
    resetsUnknown: 'No board today',
    title: 'Faction title',
    titleLine: '{faction} . {tier}',
    legend: 'Standing tiers',
    // The authoritative purchase refusal on a standing-gated vendor row
    // (src/sim/items.ts buyItem), re-localized by identity in sim_i18n.ts.
    vendorGate: 'Requires {tier} with {faction}.',
    // The standing receipt a world quest turn-in or a finished clue hunt logs
    // (src/sim/world_quests.ts, src/sim/clue_scrolls.ts), re-localized in sim_i18n.ts.
    standingGained: '+{amount} {faction} Standing.',
    // The tier-reached celebration (src/ui/hud/reputation/): the plate, its
    // faction-title subtext, and the durable gold chat line.
    tierReachedBanner: 'Now {tier} with the {faction}',
    tierReachedSubtext: 'Faction title: {title}',
    tierReachedLine: 'You are now {tier} with the {faction}. Your faction title is now {title}.',
  },
  questLog: {
    completed: 'Completed',
    zoneSummary: '{count} ({ready} ready)',
    shiftHint: 'Shift-click a quest to link it in chat.',
  },
  // Character-screen stat tooltips (hover a stat on the C panel). The stat NAMES
  // reuse itemUi.stats.*; only these descriptions / effect lines / notes are new.
  // The breakdown numbers are recomputed live from the player's current stats
  // (src/ui/stat_tooltip.ts) and spliced in via formatNumber at the call site, so
  // the {value}/{level} placeholders carry no baked formatting.
  statInfo: {
    // Header above a primary stat's live breakdown, e.g. "From your 22 Agility:".
    fromYour: 'From your {value} {stat}:',
    // Stat NAMES otherwise reuse itemUi.stats.*; Spell Power is a character-sheet
    // only stat (no item carries a labeled Spell Power line), so its label lives
    // here in the English-only HUD-chrome domain rather than the fully-translated
    // item-stats catalog.
    names: {
      spellPower: 'Spell Power',
      healPower: 'Healing Power',
      // The spell and heal crit pool, shown beside the weapon Crit Chance.
      spellCrit: 'Spell Crit',
      critRating: 'Crit Rating',
      hasteRating: 'Haste Rating',
      parry: 'Parry',
      hitRating: 'Hit Rating',
      warfare: 'Warfare',
    },
    warfareValue: '+{increase}% dealt / -{reduction}% taken',
    desc: {
      str: 'Increases your attack power, so your weapon strikes land harder.',
      agi: 'Sharpens your reflexes and aim, improving several of your combat stats.',
      sta: 'Toughens your body, raising your maximum health and how quickly you recover health while resting.',
      int: "Expands a spellcaster's mana pool and improves their chance to land a spell critical strike.",
      spi: "Quickens how fast a spellcaster's mana returns. Most of it flows while resting, out of combat, and a portion keeps returning even in combat.",
      armor:
        'Softens incoming physical blows. The reduction is greater against lower-level attackers and is capped at 75%.',
      attackPower: 'Powers your weapon attacks. Every 14 attack power adds 1 damage per second.',
      spellPower:
        'Increases the damage of your spells and the strength of your heals. Each point of Intellect grants a little Spell Power, on top of any from gear or buffs.',
      healPower:
        'Increases the healing of your heals and heal-over-time effects, and the size of your absorb shields. It is your Spell Power plus the Healing Power from your gear and set bonuses, which adds to healing but never to damage.',
      dps: "Your estimated weapon damage per second, combining your weapon's damage and speed with your attack power.",
      critChance: 'Your chance for an attack to strike critically, dealing double damage.',
      spellCrit:
        'Your chance for a spell or heal to strike critically, dealing 150% damage or healing. Spells and heals roll this instead of Crit Chance: Intellect raises only this chance, while crit rating, talents, and set bonuses raise both.',
      dodge: 'Your chance to completely avoid an incoming melee attack, taking no damage.',
      critRating:
        'Crit rating from your gear and set bonuses, raising the critical strike chance of both your attacks and your spells. Every 20 rating grants exactly 1% crit.',
      hasteRating:
        'Haste rating from your gear and set bonuses, speeding up your attacks and spellcasting. Every 20 rating grants exactly 1% haste.',
      parry:
        'Your chance to fully parry a frontal melee attack, taking no damage. A blow from behind cannot be parried.',
      hitRating:
        'Hit rating from your gear and set bonuses, reducing how often your attacks miss and your spells are resisted, especially against higher-level enemies. Every 10 rating grants exactly 1% hit.',
      warfare:
        'Increases damage dealt to players by {increase}% and reduces damage taken from players by {reduction}%.',
      // The same line once honor gear grants WARFARE Vitality (a sibling key, not a
      // new placeholder on the translated one above).
      warfareWithHealth:
        'Increases damage dealt to players by {increase}% and reduces damage taken from players by {reduction}%. Also raises your maximum health by {health}% everywhere except dungeons, raids, delves and rifts.',
    },
    // One line per derived effect a stat contributes. {value} is a live number.
    effects: {
      attackPower: '+{value} Attack Power',
      rangedAttackPower: '+{value} Ranged Attack Power',
      critPct: '+{value}% Critical Strike',
      dodgePct: '+{value}% Dodge',
      armor: '+{value} Armor',
      maxHealth: '+{value} Maximum Health',
      maxMana: '+{value} Maximum Mana',
      spellCritPct: '+{value}% Spell Critical Strike',
      healthRegen: 'About {value} health every 5 sec while resting',
      manaRegen: 'About {value} mana every 5 sec while resting',
      manaRegenCombat: 'About {value} mana every 5 sec in combat',
      damageReduction: 'Damage reduction against a level {level} attacker: {value}%',
      dpsFromAp: 'Adds {value} damage per second to your attacks',
    },
    notes: {
      minorForClass: 'Of little benefit to your class.',
      baseChance: 'Includes a 5% base chance shared by all adventurers.',
      dpsApprox: 'An estimate, it excludes critical strikes and ability damage.',
    },
    // The upstream "where this stat comes from" breakdown: a header plus one line
    // per origin. Every {value} is a live number; buff lines splice in the active
    // aura's localized name. The talents line gathers everything not itemized
    // above (talent bonuses, item-set bonuses, druid form bonuses) so the lines
    // always add up to the stat shown on the sheet.
    sources: {
      header: 'Made up of:',
      base: 'Base: {value}',
      attributes: 'From your attributes: {value}',
      fromAttribute: 'From {stat}: {value}',
      gear: 'Equipped gear: {value}',
      buff: '{name}: {value}',
      talents: 'Talents and effects: {value}',
    },
  },
  // Default name pre-filled into the Save-Build-As dialog, e.g. "Build 3".
  talents: {
    defaultBuildName: 'Build {n}',
    // The gear-capturing save entry, beside the plain one in the loadout menu.
    newBuildWithGear: 'New Build (save gear too)',
    // Applying a loadout that captured gear. Counts come from the text-free
    // loadoutGearResult event, so the sim carries none of this copy.
    gearRestored: 'Restored {n} gear pieces from this build.',
    gearNotHeld: "You no longer have {n} of this build's saved pieces.",
    gearCopyGone: '{n} saved pieces were not the copy this build pinned.',
    gearTakenByOtherSlot: '{n} saved pieces need another copy you do not have.',
  },
  // One-off chat-log tips shown at HUD bootstrap. The /join command tokens stay
  // literal (they are commands); the surrounding prose localizes.
  tips: {
    joinChannels: 'Tip: type /join world or /join lfg to chat with players across the world.',
  },
  // Item-set (tier set) tooltip block. The set name and per-tier bonus text come
  // from content/item_sets.ts via entity_i18n; these two are the surrounding
  // chrome, with `name`/`bonus` spliced in already-localized.
  // Tooltip tag appended to the quality/kind line of a Heroic upgraded drop variant
  // (content/heroic_variants.ts), e.g. "Epic Armor [HEROIC]". The variant shares the
  // base item's name; this tag is the only heroic marker, shown in gold.
  itemHeroicTag: '[HEROIC]',
  // The bare "Heroic" word as a STANDALONE accessible name (no brackets): the
  // market Browse row's heroic star uses it for its aria-label, where the
  // bracketed tag above is tooltip-line chrome, not a label a screen reader
  // should read as "left-bracket HEROIC right-bracket".
  itemHeroicLabel: 'Heroic',
  // Tooltip marker for a soulbound item (bound to its owner: cannot be traded, mailed,
  // listed, sold, or destroyed). Currency-like reward tokens (Heroic Marks) carry this.
  itemSoulbound: 'Soulbound',
  // Tooltip marker for a unique-equipped item (every legendary): a character can wear
  // at most one copy of it at a time (src/sim/equipment_rules.ts isUniqueEquipped).
  itemUniqueEquipped: 'Unique-Equipped',
  // Tooltip marker for a Masterwrought piece (the crafted-apex tier): unlike the
  // one-copy rule above this is a COUNTED family, so the tag names the budget the
  // whole family shares. {count} is the sim's own MASTERWROUGHT_EQUIP_CAP, passed
  // in rather than written into the copy so the number cannot drift from the rule
  // (src/sim/equipment_rules.ts masterwroughtConflictSlot).
  itemMasterwrought: 'Unique-Equipped: Masterwrought ({count})',
  // The Masterwrought cap-visibility family (phase 14): the character sheet's
  // slots readout and worn-piece mark, plus the tooltip cap-state lines. Every
  // number ({used}/{cap}) interpolates from the sim's own cap walk
  // (src/ui/masterwrought_cap_view.ts over MASTERWROUGHT_EQUIP_CAP), never a
  // literal in copy, the itemMasterwrought rule above.
  masterwrought: {
    slotsLabel: 'Masterwrought slots:',
    slotsValue: '{used} / {cap}',
    pieceMark: 'Masterwrought',
    tooltipWorn: 'Occupies a Masterwrought slot ({used} of {cap} in use).',
    // The legendary SUB-cap, shown only on a legendary-effective Masterwrought
    // copy (the promotion's own output), because that is the only copy the
    // rule can refuse. {cap} interpolates MASTERWROUGHT_LEGENDARY_CAP, so the
    // number cannot drift from src/sim/equipment_rules.ts; the refusal line it
    // pre-empts is error.masterwroughtLegendary in src/ui/sim_i18n.ts.
    tooltipLegendaryLimit: 'Only {cap} legendary Masterwrought piece can be worn.',
    // "your": this line renders on bag/vendor/market hovers AND on the
    // inspect window's peer items, where an unowned reading ("all 2 slots"
    // = the inspected character's) was the natural parse. The count is
    // always the VIEWER's (masterwroughtTooltipLines reads this.sim
    // .equipment), so the copy says so.
    tooltipAtCap: 'All {cap} of your Masterwrought slots are in use.',
  },
  itemSet: {
    header: '{name} ({have}/{total})',
    bonusLine: '({pieces}) {bonus}',
  },
  // Legendary weapon "chance on action" procs, rendered in the item tooltip from
  // the ItemDef.weaponProcs data (see src/ui/weapon_proc_view.ts). One trigger
  // line wraps the joined effect fragments below it.
  itemProc: {
    onMeleeHit: 'Chance on hit ({chance}%): {effect}',
    onSpellDamage: 'Chance on your damaging spells ({chance}%): {effect}',
    onHeal: 'Chance on your heals ({chance}%): {effect}',
    chainArc:
      'blasts the target with a {school} {name} ({damage}) that leaps to {jumps} nearby foes for decaying damage',
    attackSlow: 'and slows the target attack speed by {pct}% for {duration} sec',
    dot: 'festers {name}, a {school} damage-over-time dealing {total} over {duration} sec',
    hot: 'blooms {name}, a heal-over-time restoring {total} over {duration} sec',
  },
  // Trinkets (src/sim/content/trinkets.ts, src/sim/combat/trinkets.ts): the item
  // tooltip's green Equip and Use lines (src/ui/trinket_tooltip_view.ts) and the
  // Gambler's Die fortune notice. Every number is a resolved value for the viewer;
  // {cooldown} is cooldownMinutes or cooldownSeconds.
  trinkets: {
    equipLine: 'Equip: {effect}',
    // A power-scaled amount: its base, then what the viewer's power adds.
    scaled: '{base} (+{bonus})',
    useLine: 'Use: {effect} ({cooldown} cooldown)',
    cooldownMinutes: '{minutes} min',
    cooldownSeconds: '{seconds} sec',
    // The Gambler's Die notice: {item} is the die's name, {fortune} the rolled
    // fortune (an aura name, or snakeEyes below).
    gambleResult: '{item}: {fortune}!',
    snakeEyes: 'Snake Eyes',
    // The action-bar hover's sub-line for the worn trinket, in place of the
    // bag count (item_bags_line_core.ts): it is used where it is worn.
    equippedLine: 'Equipped',
    // The item tooltip's note under the Use line (combat/trinkets.ts
    // onTrinketEquipped); {seconds} is TRINKET_EQUIP_LOCKOUT. Wordy (M16):
    // filled in es and the five non-Latin locales in this change.
    equipLockout:
      'Equipping it starts a {seconds} sec cooldown on its use, or the cooldown left on the trinket it replaces if that is longer.',
    equip: {
      lastStand:
        'Taking damage while below {threshold}% health grants a shield that absorbs {absorb} damage ({absorbPct}% of your maximum health) for {duration} sec. Can occur once every {icd} sec.',
      hourglass:
        'Overhealing from your direct heals is stored in the hourglass, up to {cap} ({capPct}% of your maximum health). Stored healing fades {fade} sec after it last grew.',
      twinStrike:
        'Your auto-attack hits have a {chance}% chance to make an extra main-hand melee swing. Can occur once every {icd} sec.',
      tally:
        'Your auto-attack critical hits and your killing blows each add a tally mark, up to {max}. Marks last {duration} sec, refreshed whenever you gain one.',
      storm:
        'Each spell you cast adds a charge, up to {max}. Charges last {duration} sec, refreshed whenever you gain one.',
      heat: 'Your melee and ranged weapon hits each add a heat stack, up to {max}. Heat lasts {duration} sec, refreshed whenever you gain a stack.',
      ignite:
        'Your melee and ranged weapon critical hits set the target alight, dealing {tick} Fire damage every {every} sec for {duration} sec. A new critical hit refreshes it. Damage increases with Attack Power or Ranged Attack Power, whichever is higher.',
      guardHeat:
        'Each attack you parry, dodge or block adds a heat stack, up to {max}. Heat lasts {duration} sec, refreshed whenever you gain a stack.',
      // Barrowstone Heart (Balgath, combat/balgath_trinkets.ts); {icd} is a formatted
      // cooldown ("3 min").
      stoneHeart:
        'When a hit would kill you, you turn to stone for {statue} sec instead: you take no damage and cannot move or act, then return with {restore} health ({restorePct}% of your maximum health). Can occur once every {icd}. Never in duels or arena matches, which end at the killing blow.',
    },
    // A damage range; `scaled` above appends what the viewer's power adds.
    range: '{min} to {max}',
    use: {
      retaliate:
        'For {duration} sec, an enemy that hits you directly takes Physical damage equal to {pct}% of the health that hit took from you. Periodic damage does not trigger it.',
      anchor:
        'For {duration} sec, take {reduction}% less damage but move at {speed}% speed. Removes stuns, roots, slows, fears, polymorphs, silences, blinds, hexes, disarms and incapacitating effects on you, and you ignore new ones and knockbacks while it lasts.',
      hourglass:
        'Turn all stored healing into a shield on the party member within {range} yd with the lowest health percentage, you included. The shield lasts {duration} sec. Requires stored healing.',
      wellspring:
        'Heal you and party members within {radius} yd for {tick} every {every} sec for {duration} sec. Healing increases with Healing Power.',
      bleedEdge:
        'For {duration} sec, your auto-attack hits apply Talon Wound, which deals {tick} Physical damage per stack every {every} sec for {bleedDuration} sec and stacks up to {stacks} times. Damage increases with Attack Power.',
      tallyStrike:
        'Spend all tally marks to strike your target within {range} yd for {perMark} Physical damage per mark ({max} at {maxMarks} marks). Damage increases with Attack Power. Requires a tally mark.',
      stormjar:
        'Release all charges as a bolt at your target within {range} yd that jumps to up to {extra} more enemies within {jumpRange} yd. Each enemy takes {perCharge} Nature damage per charge ({max} at {maxCharges} charges). Damage increases with Spell Power. Requires a charge.',
      echo: 'For {duration} sec, your next {casts} direct heals or direct non-Physical damage hits repeat for {pct}% of their amount.',
      gamble:
        'Roll one of four fortunes for {duration} sec: {keenEdge} (deal {keenPct}% more damage), {luckyStreak} (heal {heal} over the duration), {gildedGuard} (a shield that absorbs {absorb} damage), or {snakeEyes} (no effect, but this cooldown is halved).',
      blink: 'Step {yards} yd forward, then take {reduction}% less damage for {guard} sec.',
      sprint:
        'Increase your movement speed by {speed}% for {duration} sec. Does not stack with other speed increases.',
      defiance:
        'Remove all stuns, roots, slows, fears, polymorphs, silences, blinds, hexes, disarms and incapacitating effects on you. Usable while stunned.',
      brand:
        'Brand an enemy player within {range} yd, reducing the healing they receive by {cut}% for {duration} sec.',
      temper:
        'Spend all heat stacks to temper your weapon for {duration} sec. Your melee and ranged weapon hits deal {damage} extra Fire damage, increased by {perHeat}% for each heat stack spent (up to {maxBonus}% at {maxHeat} stacks). Each killing blow adds {killExtend} sec, up to {maxDuration} sec in total. Damage increases with Attack Power or Ranged Attack Power, whichever is higher.',
      kindlingOrb:
        'Summon an ember orb beside you for {duration} sec. Each spell you cast at an enemy makes it fire a bolt at that enemy for {damage} Fire damage. Damage increases with Spell Power.',
      pierce:
        'For {duration} sec, your auto-attacks, shots and physical abilities (not bleeds) also strike the enemy nearest your target within {reach} yd for {share}% of the damage dealt.',
      lantern:
        'Set a lantern at your feet for {duration} sec. A direct heal from anyone on you or a party member within {radius} yd of it also heals the most wounded other party member in its light for {share}% of the heal.',
      shackle:
        'Chain your target within {range} yd in place for {duration} sec. A creature immune to control, such as a boss, is slowed by {slow}% instead, unless it is also immune to slows.',
      spiritPack:
        'Call a spirit jaguar to fight beside you for {duration} sec. It runs to your target and bites it for {min} to {max} Physical damage every {every} sec, switching to any other enemy you target. With no enemy targeted it attacks the enemy nearest you within {range} yd. Damage increases with Attack Power or Ranged Attack Power, whichever is higher, fixed when it is called. Requires an enemy target within {range} yd.',
      seedburst:
        'Plant a seed on your target within {range} yd. After {delay} sec it bursts where the target stands, or where it died, dealing {damage} Nature damage to each enemy within {radius} yd, or {bonus}% more ({empowered}) if the target died first. Damage increases with Spell Power, fixed when it is planted. The seed withers if you die before it bursts.',
      tether:
        'Chain yourself to a friendly player within {range} yd for {duration} sec. {share}% of the damage that would reach their health is dealt to you instead. Ends early if you die. Requires a friendly player target other than you.',
      harvest:
        'For {duration} sec, each hostile creature that dies within {radius} yd of you restores {pct}% of your maximum health ({health}) and {pct}% of your maximum mana.',
      quench:
        'Your next {hits} melee or ranged weapon hits within {duration} sec deal {damage} extra Frost damage. The last of them also quenches the target, slowing its attacks by {slow}% for {slowDuration} sec. Unused hits are lost when it ends. Damage increases with Attack Power or Ranged Attack Power, whichever is higher.',
      heartNova:
        'Spend all heat stacks on a fire nova that deals {perHeat} Fire damage per stack ({max} at {maxHeat} stacks) to each enemy within {radius} yd and taunts every creature it hits. Damage increases with Attack Power. Requires a heat stack.',
      // Balgath's trinkets (combat/balgath_trinkets.ts).
      foremanShape:
        'Take the Shape of the Foreman for {duration} sec: you become the one-eyed cyclops and fight with your fists, keeping every ability and its damage. You gain {armorPct}% armor and cannot be knocked back. Dismounts you.',
      musterStandard:
        'Plant a Muster Standard at your feet. For {duration} sec, {soldiers} muster soldiers march at your side and fight your target in melee, each hitting every {every} sec for {damage} Physical damage. They attack only your target, and only once it is already in combat. Each has {hpPct}% of your maximum health. Left more than {leash} yd behind, they rejoin you at once. They leave when the standard falls or when you die. Damage increases with Attack Power or Ranged Attack Power, whichever is higher, set when you plant it.',
      gutteredGlare:
        'Channel for {duration} sec: a beam {length} yd long bursts from you the way you face and deals {tick} Arcane damage every {every} sec to up to {max} enemies in its path ({total} to each over the full channel). Turn to sweep it; moving or casting ends it. Damage increases with Spell Power.',
      grapnel:
        'Hook a party or raid member within {range} yd that you can see and haul them through the air to your side, healing them for {heal} when they land. It cannot pull enemies, or allies in a vehicle, on a ship, turned to stone or held by an effect that cannot be broken. Healing increases with Healing Power.',
    },
  },
  // Quest-link sharing: the chat-link affordance and its sim-emitted notices
  // (re-localized through the hud-local localizeErrorText/localizeSystemText arms).
  questShare: {
    notShareable: "This quest can't be shared.",
    notInSharerParty: "You must be in {name}'s party to accept that quest.",
    accepted: '{name} accepted your shared quest.',
    dialogTitle: 'Shared Quest',
    viewOnlyHint: "Join the sharer's party to accept this quest.",
    alreadyOn: "You're already on this quest.",
    alreadyDone: "You've already completed this quest.",
    ineligible: "You don't meet the requirements for this quest.",
    noQuestSelected: 'Select a quest in your log to share.',
    linkTitle: 'Shift-click to link this quest in chat.',
  },
  itemShare: {
    linkHint: 'Shift-click to link this item in chat.',
  },
  // CLDR-categorized count strings resolved through tPlural(base, count) in
  // src/ui/i18n.ts: it selects the active locale's cardinal category (one / few /
  // many / other) via Intl.PluralRules and looks up the matching leaf, so e.g.
  // Russian renders the correct 1 / 2-4 / 5+ form instead of a binary one/other.
  // English only ever selects `one`/`other`; `few`/`many` mirror `other` here and
  // carry the real distinct forms only in the locales that need them (ru_RU). The
  // count is auto-supplied as {count}. Keep all four categories present per base.
  plurals: {
    // The Item history prompt's rolled-off line (item_history_view.ts): how
    // many earlier hands fell off the bounded owner chain.
    itemHistoryEarlierHidden: {
      one: '{count} earlier transfer is not shown.',
      few: '{count} earlier transfers are not shown.',
      many: '{count} earlier transfers are not shown.',
      other: '{count} earlier transfers are not shown.',
    },
    // The signpost guild board's live count line ({count} pre-formatted): a
    // screen reader hears how many guilds a read (or a filter flip) produced.
    guildBoardShown: {
      one: '{count} guild shown',
      few: '{count} guilds shown',
      many: '{count} guilds shown',
      other: '{count} guilds shown',
    },
    // The commission board's crafter's-record counts (Masterwrought phase
    // 14): lifetime masterworks crafted and legendaries forged, off the
    // accepter's deed stat counters.
    commissionMasterworks: {
      one: '{count} masterwork',
      few: '{count} masterworks',
      many: '{count} masterworks',
      other: '{count} masterworks',
    },
    commissionLegendaries: {
      one: '{count} legendary',
      few: '{count} legendaries',
      many: '{count} legendaries',
      other: '{count} legendaries',
    },
    guildMembers: {
      one: 'your guild rank is {rank}; {count} member',
      few: 'your guild rank is {rank}; {count} members',
      many: 'your guild rank is {rank}; {count} members',
      other: 'your guild rank is {rank}; {count} members',
    },
    wocMarketSellChoose: {
      one: 'Choose from {count} item',
      few: 'Choose from {count} items',
      many: 'Choose from {count} items',
      other: 'Choose from {count} items',
    },
    wocTradeIneligible: {
      one: '{count} staged item cannot be sold for $WOC.',
      few: '{count} staged items cannot be sold for $WOC.',
      many: '{count} staged items cannot be sold for $WOC.',
      other: '{count} staged items cannot be sold for $WOC.',
    },
    finderPartySize: {
      one: '{count} player',
      few: '{count} players',
      many: '{count} players',
      other: '{count} players',
    },
    characterCount: {
      one: '{count} character',
      few: '{count} characters',
      many: '{count} characters',
      other: '{count} characters',
    },
    secondsRemaining: {
      one: '{count} second remaining',
      few: '{count} seconds remaining',
      many: '{count} seconds remaining',
      other: '{count} seconds remaining',
    },
    // The native-tooltip text on the buff-bar overflow badge (hudChrome.unitFrame.
    // buffOverflowLabel): {count} buffs are active but past the low-tier cap, so their
    // icon is hidden. Read tPlural('hudChrome.plurals.buffsHidden', count).
    buffsHidden: {
      one: '{count} more buff is active but hidden on this graphics preset',
      few: '{count} more buffs are active but hidden on this graphics preset',
      many: '{count} more buffs are active but hidden on this graphics preset',
      other: '{count} more buffs are active but hidden on this graphics preset',
    },
    // Unit fragments for the character sheet's Time Played line ({count} is
    // pre-formatted through formatNumber at the call site).
    playtimeDays: {
      one: '{count} day',
      few: '{count} days',
      many: '{count} days',
      other: '{count} days',
    },
    playtimeHours: {
      one: '{count} hour',
      few: '{count} hours',
      many: '{count} hours',
      other: '{count} hours',
    },
    playtimeMinutes: {
      one: '{count} minute',
      few: '{count} minutes',
      many: '{count} minutes',
      other: '{count} minutes',
    },
    playersOnline: {
      one: 'Who: {count} player online on {realm}.',
      few: 'Who: {count} players online on {realm}.',
      many: 'Who: {count} players online on {realm}.',
      other: 'Who: {count} players online on {realm}.',
    },
    playersMatching: {
      one: 'Who: {count} player matching "{query}" on {realm}.',
      few: 'Who: {count} players matching "{query}" on {realm}.',
      many: 'Who: {count} players matching "{query}" on {realm}.',
      other: 'Who: {count} players matching "{query}" on {realm}.',
    },
    // The on-join back-credit pass, one line for the whole seed rather than a
    // toast per relic or per deed. The reliquary and deeds summaries are
    // siblings and always move together; both went CLDR here so count 1 reads
    // "1 relic" / "1 deed" instead of the old hardcoded plural.
    reliquaryRetroSummary: {
      one: 'Your reliquary catches up: {count} relic catalogued.',
      few: 'Your reliquary catches up: {count} relics catalogued.',
      many: 'Your reliquary catches up: {count} relics catalogued.',
      other: 'Your reliquary catches up: {count} relics catalogued.',
    },
    // Reliquary search / filter result count, announced through the window's
    // SR-only live region (the narrowed list itself is a silent paragraph swap).
    // Count-neutral on purpose: this one line serves the page grid (relics), the
    // shelf list (pages), and Overview (recent finds plus nearly-complete rows),
    // so naming any single noun would be wrong on two of the three surfaces.
    reliquarySearchResults: {
      one: '{count} result.',
      few: '{count} results.',
      many: '{count} results.',
      other: '{count} results.',
    },
    // How many relics a nearly-complete page still wants. Count-neutral in
    // English (the row already names the page and shows the pair), but CLDR so
    // a locale that inflects the noun can say it properly.
    reliquaryToGo: {
      one: '{count} to go',
      few: '{count} to go',
      many: '{count} to go',
      other: '{count} to go',
    },
    // How many times an owned relic has been taken from the world, on its own
    // tooltip line and folded into the cell's aria label. English really does
    // inflect here ("1 time" / "2 times"), unlike the count-neutral pair above.
    // The two aria bases spell the WHOLE sentence rather than stitching the
    // tooltip line onto a label fragment: clause order and the punctuation
    // between clauses are the translator's to choose. Their clear number rides
    // a separate {clears} slot because tPlural owns {count} and selects on it,
    // and the number whose noun inflects is the obtain count, not the clear.
    reliquaryObtainedTimes: {
      one: 'Obtained {count} time',
      few: 'Obtained {count} times',
      many: 'Obtained {count} times',
      other: 'Obtained {count} times',
    },
    reliquaryCellOwnedObtainedAria: {
      one: '{name}, catalogued, obtained {count} time',
      few: '{name}, catalogued, obtained {count} times',
      many: '{name}, catalogued, obtained {count} times',
      other: '{name}, catalogued, obtained {count} times',
    },
    reliquaryCellOwnedClearsObtainedAria: {
      one: '{name}, catalogued, first found on clear {clears}, obtained {count} time',
      few: '{name}, catalogued, first found on clear {clears}, obtained {count} times',
      many: '{name}, catalogued, first found on clear {clears}, obtained {count} times',
      other: '{name}, catalogued, first found on clear {clears}, obtained {count} times',
    },
    deedsRetroSummary: {
      one: 'Your chronicle catches up: {count} deed recorded.',
      few: 'Your chronicle catches up: {count} deeds recorded.',
      many: 'Your chronicle catches up: {count} deeds recorded.',
      other: 'Your chronicle catches up: {count} deeds recorded.',
    },
  },
  // "Report a Bug" options sub-view (online only). Captures realm/character/
  // position/screenshot plus a free-text description and posts to the server.
  bugReport: {
    menuButton: 'Report a Bug',
    online: 'Online',
    realm: 'World',
    character: 'Character',
    position: 'Position',
    unknown: 'Unknown',
    description: 'What went wrong?',
    descriptionPlaceholder: 'Describe the bug: what you did, what you expected, and what happened.',
    includeScreenshot: 'Include Screenshot',
    screenshotAlt: 'Screenshot of the current view attached to this bug report',
    submit: 'Send Report',
    submitted: 'Bug report sent. Thank you!',
    submittedNoShot: 'Bug report sent, but the screenshot was too large to include.',
    describeFirst: 'Please describe the bug before sending.',
    tooLarge: 'That report is too large to send. Try again without the screenshot.',
    rateLimited: "You've sent several reports recently. Please wait a bit before sending another.",
    failed: 'Could not send the bug report. Please try again.',
  },
  // The System Report section at the foot of Options > Performance
  // (src/ui/host_diag_section_controller.ts), desktop shell only. Deliberately
  // small: one sentence, one button, one status line. Nothing is uploaded,
  // which the sentence says outright, because the section's whole job is asking
  // a player to hand over a description of their own computer.
  hostDiag: {
    title: 'System Report',
    intro:
      'Collects details about this computer, including the programs using the most processor and memory, into a file that helps diagnose performance problems. Nothing is sent: the file stays on your computer.',
    create: 'Generate system report',
    running: 'Collecting system details...',
    saved: 'Report saved as {fileName}.',
    // Defensive twin of the line above, for a shell that saved a file without
    // naming it back: never expected, and better than an empty file name.
    savedNoName: 'Report saved.',
    failed: 'The report could not be created. Please try again.',
  },
  // Character window (paperdoll) controls.
  paperdoll: {
    trinketSlot: 'Trinket',
    unequipAria: 'Unequip {item}',
    unequipHint: 'Click ×, right-click, or drag to bags to unequip',
    // The helmet-visibility eye on the head socket: each string is the action
    // the press performs (so the shown-state button says "Hide helmet").
    hideHelmAria: 'Hide helmet',
    showHelmAria: 'Show helmet',
  },
  // Home-page account portal (the logged-in "Account" nav tab). Lives here in the
  // English-only hud_chrome domain so an English-only PR compiles; translations
  // live in the overlays like any other hudChrome.* key.
  account: {
    title: 'Account',
    loggedOutPrompt: 'Log in to manage your account.',
    memberSince: 'Member since {date}',
    sectionSettings: 'Account Settings',
    sectionWallet: '$WOC Wallet',
    sectionCharacters: 'Characters',
    sectionDanger: 'Danger Zone',
    // Change password
    changePassword: 'Change Password',
    currentPassword: 'Current password',
    newPassword: 'New password',
    confirmNewPassword: 'Confirm new password',
    savePassword: 'Update Password',
    passwordChanged: 'Password updated. Other devices have been signed out.',
    errCurrentRequired: 'Enter your current password.',
    errPasswordShort: 'New password must be at least 6 characters.',
    errPasswordLong: 'New password must be at most 128 characters.',
    errPasswordUnchanged: 'New password must be different from the current one.',
    errPasswordConfirm: 'New passwords do not match.',
    // Set a Password (Apple/Discord-provisioned accounts with no password yet)
    setPasswordTitle: 'Set a Password',
    setPasswordHint:
      'This account was created with Sign in with Apple or Discord and has no password yet. Set one to sign in on other devices, such as the Mac and Windows desktop apps, or the web, and to link additional sign-in methods.',
    setPasswordSubmit: 'Set Password',
    passwordSet: 'Password set. You can now sign in with your username and password anywhere.',
    // Email
    emailLabel: 'Email (optional)',
    emailHint: 'Used only for account recovery. Use Change Email below to update it.',
    saveEmail: 'Save Email',
    emailSaved: 'Email saved.',
    errEmailInvalid: 'Enter a valid email address.',
    // Server-side (REST) failures, re-localized via main.ts userFacingApiError.
    errCurrentPassword: 'Your current password is incorrect.',
    errUsernameMatch: 'That username does not match your account.',
    errPasswordIncorrect: 'Your password is incorrect.',
    errCharactersOnline: 'Log out all of your characters before deactivating.',
    deactivatedLocked: 'This account has been deactivated. Contact an admin to restore it.',
    // Characters
    charactersSummary: 'Manage your characters and enter the world.',
    charactersCount: 'Characters: {count}',
    goToCharacters: 'View Characters',
    // Wallet
    walletSummary: 'Verify a Solana wallet to show holder flair on your player card.',
    manageWallet: 'Manage Wallet',
    // Deactivate
    deactivate: 'Deactivate Account',
    deactivateWarning:
      'Deactivation locks your account and signs you out everywhere. Contact an admin to restore it. Confirm by re-entering your username and password.',
    confirmUsername: 'Type your username to confirm',
    confirmPassword: 'Password',
    deactivateConfirm: 'Deactivate My Account',
    deactivated: 'Your account has been deactivated.',
    // Log out
    logOut: 'Log Out',
    logOutSummary: 'Sign out of this device.',
    // Security section (two-factor, verified email change, data export).
    sectionSecurity: 'Security',
    // Change email (verified, two-step)
    changeEmailTitle: 'Change Email',
    changeEmailHint:
      'We email a confirmation link to the new address and a notice to the old one. Your email only changes once you open the link.',
    changeEmailNew: 'New email',
    changeEmailSubmit: 'Send Confirmation Link',
    changeEmailSent: 'Check your inbox: open the link we sent to confirm your new email.',
    errEmailUnchanged: 'That is already your email address.',
    // Two-factor (TOTP)
    twoFactorTitle: 'Two-Factor Authentication',
    twoFactorStatusOn: 'Two-factor authentication is ON for your account.',
    twoFactorStatusOff: 'Add an authenticator app for stronger account security.',
    twoFactorSetupBtn: 'Set Up Two-Factor',
    twoFactorBeginHint: 'Enter your password to begin setup.',
    twoFactorBegin: 'Begin Setup',
    twoFactorScanHint:
      'Add this key to your authenticator app (Google Authenticator, Authy, 1Password, and similar), then enter the 6-digit code it shows.',
    twoFactorSecretLabel: 'Setup key',
    twoFactorOpenApp: 'Open in authenticator app',
    twoFactorCodeLabel: '6-digit code',
    twoFactorVerifyBtn: 'Verify and Enable',
    twoFactorEnabledMsg: 'Two-factor authentication is now on.',
    twoFactorRecoveryTitle: 'Save your recovery codes',
    twoFactorRecoveryHint:
      'Each code works once. Store them somewhere safe: they are the only way back in if you lose your authenticator app.',
    twoFactorDownloadCodes: 'Download Codes',
    // Recovery-codes download file (plain text): formatRecoveryCodesFile in
    // src/ui/two_factor_setup.ts builds the downloadable file from these.
    recoveryCodesFileHeader: '{brand} recovery codes',
    recoveryCodesFileAccount: 'Account: {username}',
    recoveryCodesFileHint:
      'Each code can be used once if you lose access to your authenticator app.',
    recoveryCodesFileWarn: 'Keep this file somewhere safe and private.',
    twoFactorDone: 'Done',
    twoFactorDisableHint:
      'Enter your password to turn two-factor off. Your recovery codes will be discarded.',
    twoFactorDisableBtn: 'Turn Off Two-Factor',
    twoFactorDisabledMsg: 'Two-factor authentication is off.',
    errTwoFactorCode: 'That code is not valid, try again.',
    errTwoFactorState: 'Two-factor setup is not in the expected state. Reload and try again.',
    // Data export (GDPR)
    exportTitle: 'Export My Data',
    exportHint:
      'Download a copy of your account and characters as a JSON file. We also email you a confirmation.',
    exportBtn: 'Download My Data',
    exportDone: 'Your data was downloaded. We emailed you a confirmation.',
    exportFailed: 'Could not export your data. Try again in a moment.',
  },
  // Master loot: the leader-only loot-method control in the party panel, the
  // assignment prompt shown to the master looter, and the sim-emitted log lines
  // re-localized through the hud matchers (localizeLootText/System/Error).
  masterLoot: {
    title: 'Master Loot',
    enableLabel: 'Master loot',
    enableAria: 'Enable master loot',
    looterLabel: 'Master looter',
    leaderOption: 'Party leader',
    thresholdLabel: 'Threshold',
    thresholdUncommon: 'Uncommon and up',
    thresholdRare: 'Rare and up',
    thresholdEpic: 'Epic and up',
    assignPrompt: 'Assign {item}',
    assignAria: 'Assign {item} to {name}',
    rollButton: 'Roll',
    selectAll: 'Select all',
    methodMaster: 'Loot method set to Master Loot. Master Looter: {name}.',
    methodGroup: 'Loot method set to Group Loot.',
    assigned: '{looter} assigned {item} to {target}.',
    unassigned: '{item} was not assigned and is free for all.',
    leaderOnly: 'Only the party leader can change the loot method.',
    rollingFor: 'Rolling for {item}.',
    looterChanged: 'Master Looter is now {name}.',
    thresholdSet: 'Loot threshold set to {threshold}.',
    summaryMaster: 'Loot Settings: Master Loot, Master Looter {name}, threshold {threshold}.',
    summaryGroup: 'Loot Settings: Group Loot.',
  },
  // Per-corpse focus picker (#1142): the checkbox list of tagged components on a
  // harvestable corpse, shown alongside loot. Concentrating on fewer checked
  // components yields a higher tier per component than spreading across all of
  // them (professions/gathering.ts resolveCorpseFocusHarvest).
  corpseHarvest: {
    title: 'Harvest',
    harvestButton: 'Harvest',
    // Loot-window legibility reword: states the once-per-corpse,
    // first-come claim rule and that harvesting leaves the loot untouched.
    // Successor to the retired harvestButtonTooltip; a new key because the old
    // one carried reviewed fills in every locale (in-place rewords go stale).
    harvestTooltip:
      'Gathers the checked components. Each corpse can be harvested once, first come. Does not take the loot.',
    // #2514 reword. The retired concentrateHint said "Fewer CHOSEN components
    // yield a higher tier each", which the new rule makes false in both
    // directions: checking one more unmapped row lowers nothing, and checking
    // one fewer of them raises nothing. The tier tracks what the harvest TAKES,
    // which is the rows that can pay, so the sentence says that instead. A new
    // key rather than an in-place edit, the harvestTooltip precedent above:
    // rewording a key in place leaves every locale's reviewed fill silently
    // answering the old sentence.
    yieldTierHint: 'The fewer components a harvest takes, the higher the tier of each.',
    // #2509: a selection naming nothing but carried-but-unmapped families
    // (tags with no harvest item wired to them) would spend the single-use
    // corpse for nothing, so the command refuses it and the picker says why,
    // in place: a disabled button's tooltip is unreachable. Claw, tusk,
    // gills and horn shipped that way when this key landed; #2905 mapped the
    // first two and Masterwrought Phase 11m the last two, so no shipped
    // template can surface this line today. The key stays live as the
    // defensive arm for any future unmapped tag, exercised through the
    // retagged fixtures of tests/helpers/unmapped_family.ts.
    nothingSelectedYields: 'Nothing you selected can be harvested from this corpse.',
    alreadyHarvested: 'This corpse has already been harvested.',
    componentAria: 'Harvest {component}',
    // #2514: the same carried-but-unmapped shape, on a corpse that ALSO
    // carries a family that pays. The row stays offered (the corpse does
    // carry it) and checking it is free, so this marks it rather than
    // explaining a refusal. The four families #2509 names above wore this
    // mark until #2905 and Phase 11m mapped them; no shipped row wears it
    // today, and the key stays live for any future unmapped tag.
    //
    // Two keys, and the aria one takes the visible mark as a SECOND
    // placeholder rather than restating it. Never concatenated, and it also
    // makes WCAG 2.2 SC 2.5.3 (Label in Name) structural: the accessible name
    // contains the text the row shows, in every locale, instead of depending on
    // each translator happening to reuse their own phrasing across two
    // independent strings. Keep {note} as a placeholder if this is reworded.
    componentNoYield: 'nothing yet',
    componentAriaNoYield: 'Harvest {component}: {note}',
    components: {
      hide: 'Hide',
      fang: 'Fang',
      silk: 'Silk',
      venomSac: 'Venom Sac',
      gills: 'Gills',
      claw: 'Claw',
      horn: 'Horn',
      tusk: 'Tusk',
      meat: 'Meat',
      cloth: 'Cloth',
    },
    // Intentional Gathering PR3, corpse-status-contract.md: the corpse
    // popup's harvest section now shows the ONE remembered global preference
    // plus its live status against THIS body (denial, reservation,
    // concentration benefit) and a Change entry into the shared preference
    // picker, replacing the per-tag checkbox section above. The keys above
    // stay live for Town Focus (which reuses the components map) and for the
    // retired-picker's own defensive arms; nothing above is removed.
    preferenceLabel: 'Harvest preference: {preference}',
    changeButton: 'Change',
    // Live placeholders off the real admission constants
    // (sim/professions/harvest_admission.ts HARVEST_CAST_SECONDS/
    // HARVEST_PRIORITY_SECONDS), never a hardcoded duration; the painter
    // resolves both through formatNumber. States the real rules (a timed
    // cast, the kit requirement, the once-per-corpse claim, the kill-credit
    // priority window, and that ordinary loot is untouched) rather than
    // promising a specific material: All is a real preference choice too.
    harvestActionTooltip:
      'Harvests with your current preference over {seconds} seconds. Requires a Field Kit. Each body can be harvested once. The killer and their party have priority for {prioritySeconds} seconds. Dropped loot stays available.',
    checkingStatus: 'Checking harvest status...',
    statusUnavailable: 'Harvest status is not available right now.',
    harvestStarting: 'Starting harvest...',
    // Never a quantity/specimen promise: gathers what the body carries, not a
    // guaranteed amount of it.
    allBenefit: 'Gathers every available material from this body.',
    focusBenefit: 'Focuses the harvest on {material}.',
    tierBonusHint: 'Focuses the harvest on {material}: +{tierBonus} tier over All materials.',
    denial: {
      actorDead: 'You must be alive to harvest.',
      actorInCombat: 'You cannot harvest while in combat.',
      actorBusy: 'You are already busy.',
      corpseInvalid: 'This corpse can no longer be harvested.',
      wrongWorld: 'This corpse is not in your world.',
      outOfRange: 'Move closer to harvest this body.',
      noFieldKit: 'You need a Field Kit to harvest.',
      reservedSelf: 'You are already harvesting this body.',
      reservedOther: '{name} is harvesting this body.',
      // A reservation the query cannot yet name (missing/blank name): the
      // honest generic line rather than a sentence with a blank subject.
      reservedOtherUnknown: 'Another player is harvesting this body.',
      priorityProtected: 'Another player has priority on this body right now.',
      corpseExpiring: 'This body will not last long enough to harvest.',
      preferenceMalformed: 'Your harvest preference is invalid. Choose one to continue.',
      nothingToHarvest: 'This body has nothing your Field Kit can harvest.',
      materialUnavailable: '{material} is not on this body.',
      materialUnavailableWithList: '{material} is not on this body. Available: {materials}.',
      bagsFull: 'Your bags are too full to harvest.',
      malformedInput: 'Something went wrong. Try again.',
    },
  },
  // #1143: persistent town focus allocation panel. Reuses the corpseHarvest
  // component-name map above for consistency; only town-focus-specific copy
  // lives here.
  townFocus: {
    title: 'Town Focus',
    hint: "Focus points add a bonus on top of every component's baseline yield. Unfocused components stay at baseline.",
    // Tier legibility: the tier-shift rule ({points} = POINTS_PER_TIER_BONUS,
    // {steps} = MAX_FOCUS_TIER_BONUS) and the town-only rule, always visible.
    tierHint:
      'Every {points} points on a component raise its harvest tier one step, up to {steps} steps; fewer than {points} points still boost the yield.',
    townOnlyHint: 'Focus can only be changed while you are in town.',
    // Focus is a bonus, never a selector (docs/design/professions.md): the
    // panel says where the selector lives so a silk focus is not read as
    // "harvest silk only".
    preferenceHint:
      'Focus raises the grade and amount of what you harvest. To harvest only one material, set a Harvest Preference from your Field Kit or the Professions window.',
    // The queued re-spec (#1144). {time} is pre-formatted (formatDuration).
    pendingLine: 'Saved. Your re-spec to this allocation completes in {time}.',
    budgetLabel: 'Points remaining: {remaining} / {budget}',
    saveButton: 'Save Focus',
    notInTownHint: 'You must be in town to set your focus.',
    increaseAria: 'Increase focus on {component}',
    decreaseAria: 'Decrease focus on {component}',
    // #1144 re-spec cost model: the payment-tier picker and its cost preview,
    // shown above Save. {coin}/{materials} are pre-formatted (formatMoney /
    // formatNumber + the material item's localized name), matching the
    // pre-formatted-placeholder idiom budgetLabel/tierHint already use above.
    respecTierLabel: 'Re-spec speed',
    respecTierTimeOption: 'Free (take your time)',
    respecTierPartialOption: 'Faster (small cost)',
    respecTierInstantOption: 'Instant (full cost)',
    respecCostFree: 'Free',
    respecCostLine: 'Costs {coin} and {materials}',
  },
  // The shared corpse-harvest preference picker (Intentional Gathering PR3):
  // one radio choice of All or a single material, reused unmodified by the
  // Field Kit use, Professions, and corpse Change entrances. A setting only:
  // no cost, kit requirement, or harvest-outcome text lives here.
  harvestPreference: {
    title: 'Harvest Preference',
    allLabel: 'All materials',
    applyButton: 'Apply',
    cancelButton: 'Cancel',
    // Shown whenever nothing is currently selected: a malformed saved
    // preference or one naming a material this list does not offer, both of
    // which ask for an explicit new choice rather than defaulting to All.
    pickHint: 'Choose what to harvest before applying.',
    // {material} is either the stored material's localized name or, when it
    // no longer resolves to a real material, unknownMaterial below.
    currentUnavailable: 'Your current choice, {material}, is not offered here.',
    unknownMaterial: 'Unavailable material',
    // The Professions entry button's remembered-choice subtitle (#2510-shaped
    // shared picker): {choice} is allLabel, a real material's localized name,
    // or unknownMaterial, never a raw internal id.
    currentChoiceLabel: 'Current: {choice}',
  },
  // Source-info detail shown under the GENERAL harvest-preference picker
  // (Field Kit use, Professions) beside the currently drafted material row
  // only, never on the corpse Change picker: Intentional Gathering PR5.
  // Every {creature}/{zone}/{material} value is a pre-resolved display name,
  // never a raw internal id.
  gatheringSource: {
    title: 'Where to find {material}',
    corpseExample: '{creature} ({zone})',
    corpseExampleTagged: '{creature} ({zone}, {tag})',
    rareTag: 'rare',
    eliteTag: 'elite',
    gatedTag: 'quest-gated',
    moreSources: 'and {count} more',
    moreZones: 'and {count} more zones',
    // {material} and {specimen} are both resolved item display names (the
    // wording concept: "Rare or better Rough Hide harvests also yield
    // Pristine Hide when there is room in your bags"). Named by the actual
    // materials, never by the internal component tag, and stated as a
    // chance on the roll itself, never a prediction about one corpse.
    premiumChance:
      'Rare or better {material} harvests also yield {specimen} when there is room in your bags.',
    // Shown on a SPECIMEN's own source detail (viewing the specimen item
    // directly, not the base material it rides on): {material} is the
    // specimen's own display name, {base} the base material's. States the
    // condition and the underlying material honestly: never implies the
    // specimen is a separate guaranteed harvest or promises a specific body.
    specimenOfBase:
      '{material} is a rare or better harvest bonus from {base}, from the same creatures shown above, never a separate guaranteed find.',
    // {zone} and {tier} name the CHEAPEST real vein this zone actually
    // ships (the lowest GatherNodeDef.tier that yields this material there),
    // never a blanket "any tool" claim.
    nodeZone: '{zone} (tier {tier}+ tool)',
    nodeFineNote:
      'A gathering tool of tier {tier}+ upgrades this to its fine grade at a matching vein.',
    farmNote:
      'Grown from a planted seed, ready after about {duration}. Needs farming skill {skill}+ and a tier {tier}+ hoe.',
    // {skill} is the fishing proficiency effectiveFishingBand needs to reach
    // this catch's band; {tier} is the rod tier that band, or the zone's own
    // access gate, actually demands (whichever is stricter).
    fishingZoneProven: '{zone} waters (proficiency {skill}+, rod tier {tier}+)',
    fishingZoneUnproven:
      'Some waters need proficiency {skill}+ and rod tier {tier}+; no specific spot is confirmed yet.',
  },
  // The persistent gathering goal panel (Intentional Gathering PR4): a
  // compact "what am I collecting for" readout, tracked from the crafting
  // window's own Track control or the commission board's Track control, and
  // cleared explicitly. It never selects or applies a harvest preference on
  // its own; setPreferenceButton is the one explicit shortcut to that other
  // setting.
  gatheringGoal: {
    title: 'Gathering Goal',
    // The Clear button's full accessible name (aria-label). The visible
    // label is the short clearButton below: the panel is rail-width, and a
    // header row wide enough for the whole sentence pushed the title down to
    // a few illegible characters.
    close: 'Clear gathering goal',
    clearButton: 'Clear',
    empty: 'No gathering goal set.',
    // {name} the localized result item name, {count} the TOTAL OUTPUT units
    // (craftCount * recipe.resultCount), never the raw craft count alone.
    recipeGoalLabel: '{name} x{count}',
    commissionGoalLabel: 'Commission: {name} x{count}',
    // Shown beside the label ONLY when the recipe's own resultCount makes the
    // craft count and the total output diverge (a stack recipe), so the
    // output figure above is never mistaken for how many crafts are queued.
    craftCountLine: '{count} crafts tracked',
    unknownRecipeLabel: 'Unknown recipe',
    // The header title when a PERSISTED goal selection is invalid (goal null,
    // but a reason is present): distinct from true no-selection, which hides
    // the panel entirely (see renderGatheringGoalPanel's own contract).
    invalidGoalLabel: 'No longer tracked',
    statusCollecting: 'Collecting',
    statusReady: 'Ready',
    statusUnavailable: 'Unavailable',
    statusDelivered: 'Delivered',
    statusCancelled: 'Cancelled',
    statusExpired: 'Expired',
    // Ready means the listed materials are on hand; it promises nothing about
    // gold, a station, or bag space (root CLAUDE.md's gameplay-neutral
    // wording rule applies to this text too: state the fact, not the promise
    // the fact does not make).
    readyHint: 'Materials on hand. Crafting still needs gold, a station, and bag space.',
    reasonInvalidGoal: 'This goal is no longer valid.',
    reasonUnknownRecipe: 'That recipe no longer exists.',
    reasonRecipeUnavailable: 'That recipe is no longer available to you.',
    // A full reload always drops the client's tracking link even when the
    // accepted commission order itself still exists server-side, so this
    // must not claim the order is gone: it tells the player where to look.
    reasonCommissionUnavailable:
      'That commission is no longer tracked. Track it again from the board if it is still listed.',
    reasonDailyLimit: 'That recipe has already been crafted today.',
    reasonBatchLimit: 'That batch size is no longer valid.',
    materialLine: '{name}: {reachable} of {required}',
    // Carried and in-storage are ALWAYS rendered (they are the row's own
    // allocation breakdown, not a warning that only appears on shortfall,
    // which is what missing/inaccessible below are).
    materialCarried: '{count} carried',
    materialStored: '{count} in storage',
    materialMissing: '{count} missing',
    // Covers BOTH a stored unit outside this container's reach AND a locked
    // carried slot: never claim every unit counted here is in storage.
    materialInaccessible: '{count} unavailable for crafting',
    storageRestrictedNote: 'Some materials are in storage you cannot reach from here.',
    payableCraftsLine: 'Enough on hand for {count} more.',
    setPreferenceButton: 'Set as harvest preference',
    setPreferenceButtonAria: 'Set {name} as your harvest preference',
    // Shown INSTEAD of setPreferenceButton/setPreferenceButtonAria when the
    // row's target is already the active preference (row.isCurrentHarvestPreference,
    // read from the authoritative world mirror): a disabled, read-only state,
    // never a second Set action for the same target.
    currentPreferenceLabel: 'Current harvest preference',
    currentPreferenceAria: '{name} is your current harvest preference',
    // The per-material "Sources" disclosure (Intentional Gathering PR5): a
    // native <details>/<summary> label, so no separate aria-expanded copy is
    // needed (the browser announces the disclosure state on its own).
    sourcesToggle: 'Sources',
    // The disclosure's accessible name: every row shares the visible label
    // "Sources" (rail-width), so a screen reader hears "Sources for {name}"
    // per row instead of an unhelpful repeated "Sources, Sources, Sources".
    sourcesToggleAria: 'Sources for {name}',
  },
  // Party leadership: the right-click "Promote to Leader" handoff action shown on a
  // party member's context menu to the current leader. Lives in the English-only
  // hud_chrome domain so an English-only PR compiles; the new-leader announcement
  // itself is a sim emit re-localized through localizeSystemText (hud.logs.partyLeader).
  party: {
    promoteLeader: 'Promote to Leader',
    // The global "/invite <name>" usage hint shown when the command is typed
    // without a name (the invite itself has no proximity gate).
    inviteUsage: 'Invite whom? Usage: /invite <name>.',
  },
  // The player context menu (click a name in chat, or right-click a unit frame).
  // Ignore is the chat-only tier: it hides their public chat from you (its
  // Ignore/Unignore labels are the existing hud.chat.context.* keys). Block is the
  // heavy tier: it also drops invites, whispers, mail and /who visibility.
  // Neither is the ADMIN "mute", which is a staff silence, not a player action.
  playerMenu: {
    info: 'Player Info',
    block: 'Block',
    unblock: 'Unblock',
    // Accessible name on a clickable chat sender name.
    openFor: 'Open player menu for {name}',
    // Shown when a profile lookup for an out-of-range player finds nothing.
    profileUnavailable: 'No profile found for {name}.',
    // Operator-set account flair. The tag itself is the bracketed literal every
    // classic client shows beside a name; the title is its hover explanation.
    aiTag: '[AI]',
    aiTagTitle: 'AI-operated account',
    // Player-menu rows linking out to an official streamer's own channel.
    watchTwitch: 'Watch on Twitch',
    watchX: 'View on X',
    watchKick: 'Watch on Kick',
    watchYouTube: 'Watch on YouTube',
    // The chat-line badge marking a verified streamer's name; opens the same
    // player menu the name itself opens, with the channel link(s) up top.
    streamerBadgeTitle: 'Verified streamer',
  },
  // Right-click (desktop) / double-tap (touch) menu on the target frame when
  // the target is your OWN cosmetic buddy. A buddy takes no pet commands, so
  // this menu is only the autoloot errand: while it is on, the buddy walks to
  // your own lootable corpses within 30 yards and loots them for you.
  buddyMenu: {
    rename: 'Rename Buddy',
    nameLabel: 'Buddy name',
    autolootEnable: 'Enable Autoloot',
    autolootDisable: 'Disable Autoloot',
    // Hover/`title` explanation on whichever of the two rows is showing, so the
    // 30-yard rule and the "your corpses only" rule are discoverable from the
    // menu itself rather than only from patch notes.
    autolootHint: 'Your buddy fetches loot from your own corpses within 30 yards.',
    cancel: 'Cancel',
  },
  lootSettings: {
    title: 'Loot Settings',
    close: 'Close loot settings',
    menuItem: 'Loot Settings',
    method: 'Loot Method',
    rollThreshold: 'Roll Threshold',
    groupLoot: 'Group Loot',
    valueMaster: 'Master Loot',
    leaderOption: 'Master Looter: Leader (You)',
    masterOption: 'Master Looter: {name}',
  },
  // Self-portrait context menu: the dungeon-difficulty toggle (classic
  // portrait-menu placement). The labels are ACTION labels (what clicking
  // does); shown only to solo players and party leaders, since the sim
  // rejects the change from anyone else.
  dungeonDifficulty: {
    setHeroic: 'Set Dungeon Difficulty: Heroic',
    setNormal: 'Set Dungeon Difficulty: Normal',
    // Inert status row while a refused or queued change has not reached the
    // group's live instances (IWorld.unappliedDungeonDifficulty).
    unappliedNormal: 'Heroic selected. Current instances are still Normal.',
    unappliedHeroic: 'Normal selected. Current instances are still Heroic.',
    resetAll: 'Reset All Instances',
    resetDone: 'All instances have been reset.',
    resetNone: 'You have no instances to reset.',
    resetOccupied: 'You cannot reset instances while someone is still inside.',
    queuedOccupied:
      'Difficulty change queued because someone or their corpse is still inside. It will apply when the instances are clear.',
    queuedCancelled: 'Queued difficulty change cancelled because the party or leader changed.',
    resetSameDifficulty:
      'Change dungeon difficulty before resetting these instances. Empty instances reset on their own after 5 minutes.',
    resetLoot: 'You cannot reset instances while loot remains inside.',
    resetConfirmTitle: 'Reset All Instances?',
    resetConfirmBody:
      'This abandons your empty instances so the next run starts fresh at your selected difficulty. Lockouts are not changed. Anyone still inside, or unclaimed loot, will prevent the reset.',
    resetConfirm: 'Reset Instances',
    resetCooldown: 'Instances can only be reset once every 5 minutes.',
    resetAlreadyFresh:
      'Your instances are already fresh. Nobody has entered them since they were last reset.',
    resetUsage: 'Use /dungeon reset to abandon your empty instances and start them fresh.',
    entryMismatchNormal:
      'This instance is set to Normal difficulty. Use Reset All Instances to start a fresh Heroic run.',
    entryMismatchHeroic:
      'This instance is set to Heroic difficulty. Use Reset All Instances to start a fresh Normal run.',
  },
  // Modular bag filtering controls: the category chips, sort dropdown, and live
  // search above the bag grid, plus the "no items match" empty state.
  bags: {
    membershipSlot: 'Membership bag slot',
    membershipSlotLocked: 'Unlock this bag slot with a membership.',
    membershipSlotHint:
      'Equip one extra bag while your membership is active. Your bag and items stay safe when it expires.',
    // Right-click destroy affordance: rejected when the item is flagged noDiscard
    // (soulbound quest keys, etc.), which the sim's discardItem also refuses.
    cannotDestroy: 'This item cannot be destroyed.',
    // Tooltip sub-line advertising the right-click destroy affordance, shown only
    // for a destroyable item so junk is removable without hunting for a menu.
    // DEAD: right-click now uses/equips (the classic binding) and destroying is the
    // drag-out gesture below. Kept so the locale overlays keep resolving; drop it
    // (and its overlay rows) at the next locale fill.
    rightClickDestroy: 'Right-click to destroy',
    // Tooltip sub-lines for the two drag gestures that replaced right-click-destroy:
    // drag a gear piece onto the character sheet to equip it, drag any destroyable
    // stack out onto the world to throw it away (which opens the destroy prompt).
    dragEquipHint: 'Drag onto your character to equip',
    dragDestroyHint: 'Drag out into the world to destroy',
    // Refusal when a stack is dropped on a square of a FILTERED / SEARCHED / SORTED grid:
    // that grid is a derived list, its squares hold no bag position, so honoring the drop
    // would move a stack the player never aimed at. Say so instead of doing nothing.
    reorderNeedsRecent: 'Clear the filter and sort by Recent to rearrange your bags',
    // Refusal when a drag would move a locked stack, or drop onto one: a locked
    // item is pinned to its bag slot (src/sim/inventory_order.ts isCellPinned).
    reorderLocked: 'Locked items stay in their bag slot. Unlock it to move it.',
    // Accessible-name arm of the instanced-slot corner marker: the
    // visual tab is aria-hidden, so the per-copy flag rides the cell's label
    // (the tooltip on focus stays the detail surface).
    itemAriaInstanced: '{item}, quantity {count}, maker-marked copy',
    // Per-kind accessible names for the bag corner glyphs
    // (src/ui/bag_instance_glyph_view.ts decides the kind). The glyph itself is
    // aria-hidden, so the CELL's name is what carries the fact: without these
    // an enchanted or bound copy announced as "maker-marked copy", which is
    // both a mislabel and less than the three distinguishable glyphs a sighted
    // player gets. A signed copy keeps itemAriaInstanced above (that wording is
    // accurate for it), as does an instanced copy of no recognized kind.
    itemAriaEnchanted: '{item}, quantity {count}, enchanted copy',
    itemAriaBound: '{item}, quantity {count}, bound copy',
    // Accessible-name sibling for the authored masterwork seal. Keep the whole
    // phrase in one key so punctuation and status placement remain localizable.
    itemAriaMasterwork: '{item}, quantity {count}, masterwork',
    // Accessible-name arm of the quest-purpose bag mark (bag_quest_mark_view.ts):
    // the corner seal is aria-hidden, so the CELL's name carries the quest fact
    // that the rim/wash/seal show sighted players. Purpose class, not a quality
    // tier; whole sentence in one key so punctuation stays localizable.
    itemAriaQuest: '{item}, quantity {count}, quest item',
    // Accessible-name arm of the player item lock (issue #3042,
    // src/sim/item_lock.ts): outranks every other per-copy announcement, since
    // the locked fact is the most actionable one for a bag/bank cell.
    itemAriaLocked: '{item}, quantity {count}, locked',
    // The tooltip line for a locked copy (item_instance_tooltip.ts instanceLockLine).
    itemLockedLine: 'Locked',
    // Context-menu row labels for the lock toggle (bag_item_context_menu.ts).
    lockItem: 'Lock Item',
    unlockItem: 'Unlock Item',
    filterGroupAria: 'Filter bags by category',
    filterAll: 'All',
    filterWeapon: 'Weapons',
    filterArmor: 'Armor',
    filterConsumable: 'Consumables',
    filterMaterial: 'Materials',
    filterTool: 'Tools',
    filterQuest: 'Quest',
    // Accessible name for the Quest chip when the bag holds quest pieces: the
    // visible count badge is aria-hidden, so this whole phrase carries the
    // number for assistive tech. {count} is already formatNumber'd by the host.
    filterQuestCountAria: 'Quest, {count} items',
    filterMount: 'Mounts',
    sortAria: 'Sort bag items',
    sortRecent: 'Recent',
    sortQuality: 'Quality',
    sortName: 'Name',
    // The one-shot clean-up button beside the view controls: combines partial
    // stacks and rearranges the real cells server-side (IWorldInventory
    // sortInventory), unlike the view-only dropdown above it.
    sortButton: 'Sort',
    sortButtonAria: 'Sort your bags',
    sortButtonHint: 'Combine stacks and group items by type',
    searchPlaceholder: 'Search items',
    searchAria: 'Search bag items by name',
    noMatch: 'No items match your filters.',
    // Warm empty copy when the Quest category chip matches nothing. Purpose
    // class, not a broken filter: the bag simply holds no quest pieces.
    noQuestItems: 'No quest items in your bags.',
    // The bag bar (backpack + 4 equip sockets) and the used/capacity counter.
    capacity: '{used}/{total}',
    capacityAria: 'Bag slots used: {used} of {total}',
    backpack: 'Backpack',
    // Accessible name for a bag-bar socket: '{name}: {slots}' where {slots} is
    // the already-localized 'N Slot Bag' phrase, so no code-side concatenation.
    bagSocketAria: '{name}: {slots}',
    socketEmpty: 'Empty bag slot',
    unequipHint: 'Click to remove this bag',
    // Per-pool truth for the carried counter (Bank Storage phase 08): the
    // counter's tooltip and split aria name both pools, because the summed
    // {used}/{total} can read past its denominator in the tolerated-overflow
    // state while one pool refuses pickups. Values are resolved pool numbers.
    // (Wordy values, M16: the five non-Latin fills land in this same change.)
    poolGeneral: 'General: {used} of {total}',
    poolMaterials: 'Materials: {used} of {total}',
    capacityPoolsAria:
      'Bag slots used: {used} of {total}. General items: {generalUsed} of {generalTotal}. Materials: {materialsUsed} of {materialsTotal}.',
    // Issue #3795: with a satchel equipped the counter names both pools INLINE
    // (an item pickup can be refused while the summed pair reads roomy), and
    // the empty squares only a material may take say so on hover.
    // (Wordy values, M16: the five non-Latin fills land in this same change.)
    capacityPools: 'Items {generalUsed}/{generalTotal}, Materials {materialsUsed}/{materialsTotal}',
    emptyMaterialsOnly: 'Materials only',
  },
  // Raid -> party demotion (Social panel raid tab). The sim emits these in English;
  // src/ui/sim_i18n.ts re-localizes them through these keys. Mirrors the existing
  // convert-to-raid messages (which live in sim_i18n's RAID_EXTRA table). Lives here
  // in the English-only hud_chrome domain so an English-only PR compiles.
  raidConvert: {
    toPartyDone: 'Your raid has converted back to a party.',
    notRaid: 'Your group is not a raid.',
    leaderOnly: 'Only the raid leader may convert to a party.',
    tooLarge: 'A raid with more than five members cannot convert back to a party.',
  },
  // Armor subtype shown on an armor item's slot line (classic shows the slot on the
  // left, the armor class on the right). Resolved from src/ui/item_armor_type.ts via
  // the sim's armorTypeForItem; tells the player which classes the gear is meant for.
  itemArmorType: {
    cloth: 'Cloth',
    leather: 'Leather',
    mail: 'Mail',
  },
  // Buff/debuff hover tooltip effect line: a one-line summary of what the active
  // aura does, shown under its name and remaining time. Numbers are spliced in via
  // formatNumber as {value}/{pct}/{interval}/{stacks}/{min}/{max}; {school} is the
  // localized damage-school name (see schools below). Keys are produced by the pure
  // aura_effect.ts descriptor; render via t('hudChrome.auraEffect.<key>', values).
  varkhulCallout: {
    leftPillarCharging: 'The left forge pillar is charging. It will ignite in 3 sec!',
    rightPillarCharging: 'The right forge pillar is charging. It will ignite in 3 sec!',
    bothPillarsCharging: 'The forge pillars are charging. They will ignite in 3 sec!',
    artificerApproaches: 'A Cinder Artificer is approaching the forge!',
    leftPillar: 'The left forge pillar ignites!',
    rightPillar: 'The right forge pillar ignites!',
    bothPillars: 'The forge pillars ignite!',
    portalsOpening: 'The forge portals are opening!',
    heat75: 'The forge is at 75% heat!',
    heat90: 'Forge Meltdown is imminent!',
    addsDefeated: 'The forge legion is defeated: Varkhul is exposed!',
    worldfireBegins:
      'Worldfire ignites at the edge of the room. The crucible will be consumed in 42 sec!',
    worldfireClosing: 'Worldfire closes in. Move toward the center!',
    worldfireConsumed: 'The entire crucible is burning!',
  },
  // Nythraxis raid callouts (the structured nythraxisCallout SimEvent, keyed by
  // src/ui/nythraxis_callout.ts): the room-wide spike call, the victim's own
  // line, the freed-spike resolution, and the encounter's targeted warnings.
  nythraxisCallout: {
    impaled: 'Bone Spikes! Free the impaled!',
    youAreImpaled: 'You are impaled! Hold on!',
    spikeBroken: 'Spike shattered!',
    dreadCurseSwap: 'Dread Curse: swap tanks!',
    sigilAppears: 'A Binding Sigil flares! Drag Nythraxis onto it!',
    sigilBound: 'Nythraxis is bound! Burn him!',
    sigilUnbound: 'The sigil fades unbound! Nythraxis grows stronger!',
    gravefireTarget: 'Gravefire races toward you! Sidestep!',
    kingsWrath: 'The King rises in wrath! Everything hits harder now!',
    boneStormBegins: 'Bone Storm! Spread out and run!',
    boneStormCharge: 'Nythraxis is charging YOU! Run!',
    boneStormEnds: 'Bone Storm over. Tanks, pick him up!',
    crownEndures60: 'One minute until The Crown Endures!',
    crownEndures30: 'Thirty seconds until The Crown Endures!',
    crownEndures10: 'Ten seconds! Burn him!',
    crownEndures: 'The Crown Endures! Nythraxis is enraged!',
  },
  varkhulWaveStatus: 'Wave {wave}/{waves} | Enemies: {remaining}',
  // The Adventure Journal (src/ui/hud/journal/): the one encounter browser for
  // every dungeon and raid, opened from the side rail, Shift+J, the book beside
  // the target frame and the Dungeon Finder. The per-boss pages keep their own
  // keys (raidBossGuide.*, bossJournal.*); these are the window's chrome.
  adventureJournal: {
    title: 'Adventure Journal',
    close: 'Close the Adventure Journal',
    crumbs: '{instance} | {boss} | {difficulty}',
    browse: 'Browse',
    navLabel: 'Dungeons and raids',
    groupDungeons: 'Dungeons',
    groupRaids: 'Raids',
    expandInstance: 'Show the bosses of {instance}',
    collapseInstance: 'Hide the bosses of {instance}',
    bossProgress: '{defeated} of {total} defeated',
    // The list's instance cards ({cleared}, {total}, {defeated}, {count} are
    // formatted numbers): the folded Dungeons bar counts the dungeons whose
    // final boss the character has ever felled; a card's pill reads Cleared,
    // the bosses down this lockout, or its boss count.
    dungeonsCleared: '{cleared} of {total} cleared',
    cardCleared: 'Cleared',
    cardProgress: '{defeated}/{total}',
    cardBossesPlural: { one: '{count} boss', other: '{count} bosses' },
    youAreHere: 'You are here',
    inCombat: 'In combat',
    kindRaid: 'Raid',
    kindDungeon: 'Dungeon',
    pageKicker: '{instance} | {kind} | Boss {index} of {total}',
    previousBoss: 'Previous boss: {boss}',
    nextBoss: 'Next boss: {boss}',
    noPreviousBoss: 'This is the first boss',
    noNextBoss: 'This is the last boss',
    councilMembers: 'Council members',
    mythic: 'Mythic',
    sectionsLabel: 'Journal sections',
    tabOverview: 'Overview',
    tabAbilities: 'Abilities',
    tabLoot: 'Loot',
    comingSoon: 'Coming soon',
    comingSoonBody:
      'Mythic is still being forged. Its abilities, numbers and rewards will be written here when it opens.',
    readTier: 'Read {difficulty}',
    strategyHeading: 'Strategy by role',
    watchFor: 'Watch for',
    jumpToAbility: 'Show {ability} under Abilities',
    roleNothing: 'No ability here asks for this role alone. Follow the lines every role shares.',
    abilityCountPlural: { one: '{count} ability', other: '{count} abilities' },
    lootLabel: '{difficulty} loot',
    lootNone: 'This boss drops no items on {difficulty}.',
    lootFrom: 'Dropped by {boss}',
    targetButton: 'Open this boss in the Adventure Journal',
    bannerKicker: '{instance}, boss {index} of {total}',
    bossCount: '{defeated} of {total}',
    statusNext: 'Next up',
    mythicSoon: 'Mythic: coming soon',
    roleEveryone: 'Everyone',
    aboutHeading: 'About the encounter',
    openList: 'Show every dungeon and raid',
    mobileCrumb: '{group} / {instance}',
    phaseRangeWhole: 'Whole fight',
    phaseRangeBand: '{from} to {to}',
    phaseRangeToEnd: '{from} to the end',
    phaseRangeAt: 'At {marks}',
    factDamage: '{min} to {max} damage',
    factDamageArcane: '{min} to {max} Arcane damage',
    factDamageFire: '{min} to {max} Fire damage',
    factDamageFrost: '{min} to {max} Frost damage',
    factDamageNature: '{min} to {max} Nature damage',
    factDamagePhysical: '{min} to {max} Physical damage',
    factDamageShadow: '{min} to {max} Shadow damage',
    factEvery: 'Every {seconds} sec',
    // A number that moved on the Heroic tab, given its Normal value ({tier} =
    // the Normal tier's name, {value} = the formatted Normal number): the
    // hover title on the lit number, and the aside a screen reader (and a
    // phone's opened line) reads right after it.
    heroicNormalValue: '{tier}: {value}',
    heroicNormalAside: '({tier}: {value})',
    // The personal progress strip on a boss page ({difficulty} = Normal or
    // Heroic, {count} = a formatted number of kills).
    progressLabel: 'Your progress on this boss',
    killsLabel: 'Your kills',
    killsCell: '{difficulty} kills: {count}',
    // The lockout line when the character is saved on the difficulty read.
    savedBosses: 'Saved on {difficulty}: {saved} of {total} bosses',
    savedInstance: 'Saved on {difficulty}',
    // {time} = the lockout countdown (2d 4h), {when} = the reset's weekday and time.
    resetsIn: 'Resets in {time}, {when}',
    // The banner chip of a boss the character is saved on (weekly raid rooms,
    // and the realm-day lockouts of the rest).
    defeatedThisWeek: 'Defeated this week',
    defeatedToday: 'Defeated today',
    // The boss search at the top of the list ({count} = a formatted number).
    searchLabel: 'Search bosses',
    searchPlaceholder: 'Search bosses or instances',
    searchResults: 'Bosses found',
    searchEmpty: 'No bosses found',
    searchClear: 'Clear the search',
    searchCount: { one: '{count} boss found', other: '{count} bosses found' },
    // The Loot tab's scope and filter ({instance} = a dungeon or raid name,
    // {difficulty} = Normal or Heroic, {count} = a formatted number).
    lootScopeLabel: 'Loot to show',
    lootScopeBoss: 'This boss',
    lootScopeInstance: 'All bosses',
    lootNoneInstance: 'No boss in {instance} drops items on {difficulty}.',
    lootShowAll: 'Show every class',
    lootHiddenPlural: {
      one: '{count} more drop is for another class or specialization.',
      other: '{count} more drops are for other classes or specializations.',
    },
  },
  raidBossGuide: {
    title: 'Boss Guide',
    button: 'Boss Guide: {boss}',
    subtitle: '{boss} | {difficulty}',
    close: 'Close boss guide',
    bossesLabel: 'Raid bosses',
    difficultyLabel: 'Difficulty',
    normal: 'Normal',
    heroic: 'Heroic',
    portraitAlt: '{boss} encounter portrait',
    overviewHeading: 'Overview',
    abilitiesHeading: 'Abilities',
    whatToDo: 'What to do',
    whatToDoResponse: 'What to do: {response}',
    rolesLabel: 'Role responsibilities',
    flagsLabel: 'Mechanic warnings',
    roleTank: 'Tank',
    roleHealer: 'Healer',
    roleDamage: 'Damage',
    roleAll: 'All roles',
    flagDeadly: 'Deadly',
    flagInterruptible: 'Interruptible',
    flagImportant: 'Important',
    flagCleansable: 'Cleansable',
    browseBoss: 'View {boss}',
    chooseDifficulty: 'View {difficulty} mechanics',
    expandAbility: 'Expand {ability}',
    collapseAbility: 'Collapse {ability}',
    abilityControlLabel: '{action}. {details}',
    tooltipMeta: '{phase} | {difficulty}',
    // The five-player dungeon pages (src/ui/boss_journal/).
    dungeonButton: 'Boss Guide: {dungeon}',
    dungeonBossesLabel: 'Dungeon bosses',
    dungeonSubtitle: '{dungeon} | {boss} | {difficulty}',
    rankMiniboss: 'Miniboss',
    rankFinal: 'Final boss',
    defeated: 'Defeated',
    browseBossDefeated: 'View {boss} (defeated)',
    heroicHeading: 'What changes on Heroic',
    tipsHeading: 'Role tips',
    choicesHeading: 'Key choices',
    choiceGain: 'You gain',
    choiceRisk: 'You risk',
    markHeroicOnly: 'Heroic only',
    markHeroicChanged: 'Changed on Heroic',
    damageCompare: 'Normal {normal} | Heroic {heroic}',
    damageRange: '{min} to {max}',
    finderOpen: 'Boss Guide',
    finderOpenLabel: 'Open the boss guide for {boss}',
    ignivar: {
      overview:
        'Varkhul forged Ignivar as a herald, a living seal, and the key to the Inner Crucible. The encounter tests water-conduit control, precise movement, and fast priority damage.',
      phaseOpeningName: 'The Herald Awakens',
      phaseOpeningSummary:
        "Control Brand of the Pyre with the water conduits while handling Ignivar's repeating frontal, skyfire, rotating rays, and expanding Forge Wave.",
      phaseApocalypseName: 'Intermission: Apocalypse',
      phaseApocalypseSummary:
        'At {health} health, Ignivar calls an Ashcaller that attempts to end the encounter.',
      phaseJudgmentName: 'Judgment of the Forge',
      phaseJudgmentSummary:
        'At {health} health, Ignivar ignites the arena and reveals one safe refuge among three shelters.',
      phaseJudgmentHeroicSummary:
        'At {health} health, Ignivar ignites the arena while active Brands continue to threaten nearby players inside the refuge.',
      phaseFinaleName: 'Finale: Last Inferno',
      phaseFinaleSummary:
        'At {health} health, Ignivar begins a final burn phase with a hard deadline and faster repeating mechanics.',
      forgeStrikeName: 'Forge Strike',
      forgeStrikeSummary:
        'Ignivar strikes his current tank and applies Molten Armor, increasing damage taken from Ignivar.',
      forgeStrikeResponse:
        "Tanks swap at {stacks} stacks. Healers prepare for the strike and the new tank's first melee swings.",
      brandName: 'Brand of the Pyre',
      brandSummary:
        'Ignivar marks non-tank players with persistent fire damage. Branded players also burn nearby allies.',
      brandResponse:
        'Spread out. Aim Searing Torrent into a ready water conduit, then have each marked player cross the activated water alone to cleanse.',
      brandHeroicResponse:
        'Spread out. Open a conduit with Searing Torrent and cleanse one marked player at a time. Every cleanse triggers raid-wide Cleansing Backlash.',
      searingTorrentName: 'Searing Torrent',
      searingTorrentSummary:
        'Ignivar tracks a player, then releases a wide frontal blast. A ready water conduit struck by the blast becomes active for a short time.',
      searingTorrentHeroicSummary:
        'Ignivar tracks a player, then releases a nearly lethal frontal blast. A ready water conduit struck by the blast becomes active for a short time.',
      searingTorrentResponse:
        'Aim the warning through exactly one ready conduit. Everyone else leaves the frontal before the cast completes.',
      rainName: 'Rain of Cinders',
      rainSummary:
        'Three fire sectors and marked meteor impacts punish players who remain inside their warnings.',
      rainHeroicSummary:
        'Three fire sectors and marked meteor impacts deal extreme damage to players who remain inside their warnings.',
      rainResponse: 'Move into an unmarked gap and leave every meteor circle before impact.',
      raysName: 'Revolving Inferno',
      raysSummary:
        'Rotating fire rays sweep around Ignivar and repeatedly damage players who touch them.',
      raysHeroicSummary:
        'Rotating fire rays sweep around Ignivar and inflict severe repeated damage on contact.',
      raysResponse:
        'Move with the open space between rays. Do not cut through a ray, even with a fast movement ability.',
      forgeWaveName: 'Forge Wave',
      forgeWaveSummary:
        'An expanding wall of fire crosses the arena, leaving two opposite gaps and knocking back players it hits.',
      forgeWaveHeroicSummary:
        'An expanding wall of fire crosses the arena, leaving two opposite gaps and knocking hit players much farther.',
      forgeWaveResponse:
        'Find either gap during the windup, align with it, and avoid being knocked toward the arena edge.',
      apocalypseName: 'Apocalypse',
      apocalypseSummary:
        'Ignivar summons an Ashcaller. If the add finishes Apocalypse, the raid is defeated immediately.',
      apocalypseResponse:
        'Switch all available damage to the Ignivar Ashcaller and defeat it before the cast completes.',
      judgmentName: 'Judgment of the Forge',
      judgmentSummary:
        'Ignivar marks three shelters, identifies one safe refuge, and then repeatedly burns the rest of the arena.',
      judgmentHeroicSummary:
        'Ignivar marks one safe refuge while the arena burns. Brand of the Pyre remains active and still damages nearby allies.',
      judgmentResponse:
        'Identify the uniquely marked refuge during the warning and stack fully inside its boundary before the floor ignites.',
      chainsName: 'Chains of the Forge',
      chainsSummary:
        "Ignivar links nearby pairs. Separating too far or crossing another pair's chain causes lethal damage.",
      chainsResponse:
        'Stay close to your linked partner, move together, and keep every other player from passing through your chain.',
      lastInfernoName: 'Last Inferno',
      lastInfernoSummary:
        'Ignivar enrages and prepares a hard wipe while Rain of Cinders, Searing Torrent, and Revolving Inferno accelerate.',
      lastInfernoResponse:
        'Use remaining damage and healing cooldowns, keep executing the movement mechanics, and defeat Ignivar before the countdown ends.',
      // Kept as catalog aliases until the existing locale overlays migrate to
      // the structured journal rows above. The runtime guide no longer reads them.
      brand:
        'Brand of the Pyre: spread out. Aim Searing Torrent into a ready water conduit, then cross the water alone to cleanse.',
      movement:
        "Movement: avoid Rain of Cinders cones and meteors, move with Revolving Inferno, and use Forge Wave's two gaps.",
      apocalypse: 'Apocalypse: kill Ignivar Ashcaller before its cast completes.',
      judgment:
        'Judgment of the Forge: identify the unique refuge during the warning, then stack inside its marked boundary when the floor ignites.',
      finale:
        'Last Inferno: finish Ignivar before the hard wipe while faster meteors, frontals, and Revolving Inferno continue.',
      heroic:
        'Heroic: paired players stay close during Chains of the Forge, Brand remains active inside Judgment, and Forge Wave pushes farther.',
    },
    varkhul: {
      overview:
        'Varkhul imprisoned the dying Last Spring to forge living metal, then created Ignivar to guard the crime. His encounter combines personal positioning with raid-wide control of the grand forge.',
      phaseOpeningName: 'The Forgefather',
      phaseOpeningSummary:
        'Varkhul cycles tank pressure, wide frontals, moving projectiles, group soaks, meteor waves, and attacks from the grand anvil.',
      phaseAssemblyName: "Intermission: The Master's Assembly",
      phaseAssemblySummary:
        'At {health} health, Varkhul becomes protected while his forge legion enters through portals and the pillar beams threaten a Forge Meltdown.',
      phaseFinaleName: 'Finale: Masterpiece Unbound',
      phaseFinaleSummary:
        'At {health} health, Varkhul attacks faster, deals more damage, and pulses fire through the raid until the final deadline.',
      phaseFinaleHeroicSummary:
        'At {health} health, Varkhul abandons most earlier mechanics as Worldfire closes inward and consumes the crucible.',
      makersBrandName: "Maker's Brand",
      makersBrandSummary:
        'Varkhul strikes his current tank and applies a stacking effect that increases all damage taken from him.',
      makersBrandResponse:
        'Tanks swap at {stacks} stacks. Healers prepare the incoming tank before Varkhul changes targets.',
      frontalName: "Forgefather's Sweep",
      frontalSummary:
        'Varkhul releases a very wide frontal sweep that deals heavy fire damage to everyone in front of him.',
      frontalHeroicSummary:
        'Varkhul releases a very wide frontal sweep that deals nearly lethal fire damage to everyone in front of him.',
      frontalResponse:
        'Keep Varkhul facing away from the group and move behind him as soon as the warning appears.',
      orbsName: 'Cinder Orbs',
      orbsSummary:
        'Marked non-tanks drop persistent cinder pools and release fire orbs in every direction. Red-hot Metal also absorbs incoming healing.',
      orbsHeroicSummary:
        'Marked non-tanks drop highly damaging persistent cinder pools and release dangerous fire orbs in every direction. Red-hot Metal also absorbs incoming healing.',
      orbsResponse:
        'Carry each mark to the room edge, separate the pools, then dodge the orbs as they cross the arena. Healers clear the absorb quickly.',
      pyreName: 'Shared Pyre',
      pyreSummary:
        'A moving circle follows one player without Red-hot Metal. Its damage is divided among players inside, and every missing player deals {missingPenalty} maximum-health damage to the entire raid.',
      pyreHeroicSummary:
        'A moving circle follows one player without Red-hot Metal and splits a larger hit. Every missing player also deals {missingPenalty} maximum-health damage to the entire raid.',
      pyreResponse:
        'Stack at least {players} players inside the circle and move with its target until the cast resolves.',
      forgestormName: 'Forgestorm',
      forgestormSummary:
        'Varkhul calls down {waves} consecutive waves of marked meteor impacts across the arena.',
      forgestormHeroicSummary:
        'Varkhul calls down {waves} consecutive waves of marked meteor impacts that deal extreme damage.',
      forgestormResponse:
        'Watch each new set of ground warnings and move out before that wave lands. Do not return to a previous position without checking the next wave.',
      rayName: 'Tempering Ray',
      raySummary:
        'A ray tracks a marked player for a long windup. The first other player between Varkhul and the target intercepts the hit and receives Tempered Wound.',
      rayResponse:
        'Assign a healthy player, usually the off-tank, to step into the line. Keep other players out and rotate interceptors while Tempered Wound is active.',
      anvilName: "Anvil's Decree",
      anvilSummary:
        'Varkhul walks to the grand forge and strikes it {strikes} times, dealing increasing raid-wide damage.',
      anvilHeroicSummary:
        'Varkhul strikes the grand forge {strikes} times for increasing raid damage while marked meteors fall on players.',
      anvilResponse: 'Group for raid healing and use defensive cooldowns for the final strike.',
      anvilHeroicResponse:
        'Spread marked meteors away from the group while healers and defensive cooldowns cover all {strikes} strikes.',
      assemblyName: "The Master's Assembly",
      assemblySummary:
        'Varkhul becomes protected and starts a timed assembly. The raid must defeat every portal wave before the forge completes his masterpiece.',
      assemblyResponse:
        'Split attention between beam control and priority adds. Defeat the full forge legion before the assembly timer expires.',
      beamName: 'Crucible Beam',
      beamSummary:
        'Active pillar beams heat the forge unless a player blocks them. Blockers take increasing damage from Crucible Exposure, while blocked and inactive beams let heat fall.',
      beamHeroicSummary:
        'Active pillar beams heat the forge unless a player blocks them. Blockers take increasing damage from Crucible Exposure, and forge heat never decreases.',
      beamResponse:
        'Stand between each active pillar and the forge, then rotate blockers before exposure becomes dangerous. Reaching full heat causes a lethal Forge Meltdown.',
      legionName: 'Forge Legion',
      legionSummary:
        'Crucible Wardens cast Crucible Quake to add forge heat, while Cinder Artificers use Repair Protocol to heal Varkhul.',
      legionResponse:
        'Interrupt Crucible Quake, stop Repair Protocol, and focus each dangerous caster before clearing the remaining adds.',
      masterpieceName: 'Masterpiece Unbound',
      masterpieceSummary:
        'Varkhul attacks faster, deals more damage, and repeatedly burns the raid until the final wipe.',
      masterpieceHeroicSummary:
        'Varkhul attacks faster and deals more damage while Worldfire replaces most earlier mechanics for the final burn.',
      masterpieceResponse:
        'Commit remaining offensive and defensive cooldowns and defeat Varkhul before the final countdown ends.',
      worldfireName: 'Worldfire',
      worldfireSummary:
        'On Heroic, fire advances from the arena edge toward the center in stages until the entire crucible burns.',
      worldfireResponse:
        'Move inward ahead of each advancing fire band, preserve the shrinking safe space, and finish Varkhul before the center ignites.',
      // Locale-overlay compatibility aliases. The structured rows above own the
      // rendered journal, but deleting these keys would orphan current translations.
      tanks: "Tanks: swap at two stacks of Maker's Brand and keep Varkhul in melee range.",
      orbs: 'Cinder Orbs: marked players spread to the room edge. Their fire pools persist and the released orbs cross the room.',
      pyre: 'Shared Pyre: only a player without Red-hot Metal is selected. Stack four players inside the moving circle in either difficulty. Each missing player deals 15% of maximum health to the entire raid.',
      forgestorm:
        'Forgestorm: watch the falling meteors and leave every marked impact before each of the three waves lands.',
      anvil:
        "Anvil's Decree: Varkhul moves to the grand forge and strikes it three times for raid damage. Heroic also drops marked meteors.",
      ray: 'Tempering Ray: another player, usually a tank, intercepts the moving line before the long windup ends. The player hit receives Tempered Wound.',
      forge:
        'Forge pillars: block active beams before they reach the forge and rotate blockers as Crucible Exposure grows. A full heat meter causes Forge Meltdown.',
      assembly:
        "The Master's Assembly: block both forge beams, kill every portal wave, interrupt Crucible Quake, and stop Cinder Artificers from healing Varkhul.",
      worldfire:
        'Worldfire: on Heroic, the burning edge closes toward the center during the final phase. Defeat Varkhul before the whole crucible burns.',
      heroic:
        "Heroic: forge heat never cools, Anvil's Decree adds meteors, and the final phase removes most mechanics to focus on Worldfire.",
    },
    // Nythraxis (the Abandoned Crypt raid). Every number is a {token} the view
    // fills from the sim constants (src/ui/raid_boss_guide_view.ts); the Normal
    // and Heroic copies name their own tokens because the tuning differs per tier.
    nythraxis: {
      overview:
        'High Priest Malric refused to let his king die, and the rite that raised Nythraxis bound the whole court to the crypt. The encounter tests a disciplined tank swap, fast switches onto Bone Spikes, movement off burning ground, and a coordinated wardstone channel once the Throne falls.',
      phaseThroneName: 'The Throne',
      phaseThroneSummary:
        'Nythraxis holds his throne room with a charged frontal cleave, the Dread Curse tank swap, Bone Spikes that impale raiders, and Grave Eruptions that leave burning ground.',
      phaseWardstonesName: 'The Wardstones',
      phaseWardstonesSummary:
        'At {health} health, Shuddering Stomp holds the raid still while Brother Aldric arrives and lights the wardstones. Every spike shatters and the floor stops burning, then Soul Rend and Deathless Rage join the Throne mechanics.',
      phaseKingsWrathName: "The King's Wrath",
      phaseKingsWrathSummary:
        "At {health} health, Nythraxis roars in The King's Wrath and gains {bonusNormal} damage on Normal or {bonusHeroic} on Heroic for the rest of the fight. Grave Eruption tightens to every {eruptionEveryNormal} sec ({eruptionEveryHeroic} on Heroic). Every other mechanic keeps its cadence.",
      gravebreakerName: 'Gravebreaker',
      gravebreakerSummary:
        'Every {seconds} sec, Nythraxis charges his next landed swing. His target takes only the swing itself, but everyone else within {range} yd inside the {arc} degree cone in front of him takes {splash} of that swing as Physical damage, reduced by their own armor.',
      gravebreakerResponse:
        'Tanks keep Nythraxis facing away from the raid. Everyone else stays behind or beside him and never crosses the cone.',
      dreadCurseName: 'Dread Curse',
      dreadCurseSummary:
        'Every {every} sec, Nythraxis strikes his current tank for {hitNormal} of maximum health as Shadow damage and adds a stack of Dread Curse. For {duration} sec, each stack increases the damage that tank takes from Nythraxis by {perStackNormal}, up to {max} stacks.',
      dreadCurseHeroicSummary:
        'Every {every} sec, Nythraxis strikes his current tank for {hitHeroic} of maximum health as Shadow damage and adds a stack of Dread Curse. For {duration} sec, each stack increases the damage that tank takes from Nythraxis by {perStackHeroic}, up to {max} stacks.',
      dreadCurseResponse:
        'Tanks swap at {stacks} stacks: the other tank taunts and the cursed tank stays out of the Gravebreaker cone while the stacks fade. Healers prepare the incoming tank before the swap.',
      boneSpikeName: 'Bone Spike',
      boneSpikeSummary:
        'Every {everyNormal} sec, Nythraxis impales {victimsNormal} raiders other than his current target on Bone Spikes. An impaled raider cannot act and loses {drainNormal} of maximum health every second until their spike is shattered. A spike shatters after {hitsNormal} hits from anyone, whatever the hits deal. A raider who has been impaled cannot be chosen again for {cooldown} sec, so the spikes spread across the raid.',
      boneSpikeHeroicSummary:
        'Every {everyHeroic} sec, Nythraxis impales {victimsHeroic} raiders other than his current target on Bone Spikes. An impaled raider cannot act and loses {drainHeroic} of maximum health every second until their spike is shattered. A spike shatters after {hitsHeroic} hits from anyone, whatever the hits deal. A raider who has been impaled cannot be chosen again for {cooldown} sec, so the spikes spread across the raid.',
      boneSpikeResponse:
        'Whoever is nearest hits the Bone Spike: a few hits from anyone shatter it, whatever they deal. Healers keep the impaled alive while the spikes fall.',
      graveEruptionName: 'Grave Eruption',
      graveEruptionSummary:
        'Every {everyNormal} sec, skeletal hands mark {countNormal} circles of {radius} yd under raiders. After {warning} sec each circle erupts for {burstNormal} of maximum health as Shadow damage, then burns as Grave Flame for {flameNormal} sec, dealing {tickNormal} of maximum health every second to anyone standing in it. It never begins while Soul Rend marks are live or within {gap} sec of them clearing.',
      graveEruptionHeroicSummary:
        'Every {everyHeroic} sec, skeletal hands mark {countHeroic} circles of {radius} yd under raiders. After {warning} sec each circle erupts for {burstHeroic} of maximum health as Shadow damage, then burns as Grave Flame for {flameHeroic} sec, dealing {tickHeroic} of maximum health every second to anyone standing in it. It never begins while Soul Rend marks are live or within {gap} sec of them clearing.',
      graveEruptionResponse:
        'Step out of every warning circle before it erupts and stay off the burning ground. Tanks pull Nythraxis clear of the flames so melee keeps room to work.',
      bindingSigilName: 'Binding Sigil',
      bindingSigilSummary:
        "Every {everyNormal} sec, a sigil of the old wards flares on one of the two platforms flanking the throne, {sideOffset} yd to the raid's left or right of where Nythraxis stood at the pull, switching sides every cast, and he begins Deathless Ascension, gaining {ascensionNormal} damage and attack speed every {ascensionEvery} sec. If he stands on the sigil within {bindNormal} sec he is Bound: the Ascension is purged, he is stunned for {stunNormal} sec, and he takes {vulnerability} more damage for {boundNormal} sec. Otherwise every raider takes {unboundHitNormal} of maximum health as Shadow damage and he keeps {unboundBonusNormal} more damage until the next binding.",
      bindingSigilHeroicSummary:
        "Every {everyHeroic} sec, a sigil of the old wards flares on one of the two platforms flanking the throne, {sideOffset} yd to the raid's left or right of where Nythraxis stood at the pull, switching sides every cast, and he begins Deathless Ascension, gaining {ascensionHeroic} damage and attack speed every {ascensionEvery} sec. If he stands on the sigil within {bindHeroic} sec he is Bound: the Ascension is purged, he is stunned for {stunHeroic} sec, and he takes {vulnerability} more damage for {boundHeroic} sec. Otherwise every raider takes {unboundHitHeroic} of maximum health as Shadow damage and he keeps {unboundBonusHeroic} more damage until the next binding.",
      bindingSigilResponse:
        'The tank drags Nythraxis onto the sigil at once, through whatever fire the raid left behind. Melee follow the drag and ranged stay out of the new Gravebreaker cone. Everyone burns him while he is Bound.',
      raiseFallenName: 'Raise Fallen',
      raiseFallenSummary:
        'Every {every} sec during The Throne, Nythraxis raises Risen Royal Guards behind him. They rush his current target and fight until they are destroyed.',
      raiseFallenResponse:
        'The off-tank picks up each wave as it rises. Damage dealers clear the guards between Bone Spikes so the waves never pile up before the Throne falls.',
      soulRendName: 'Soul Rend',
      soulRendSummary:
        "Nythraxis marks {marksNormal} raiders other than his current target with Soul Rend. After {fuse} sec each mark deals its bearer's full maximum health as Shadow damage, divided by the number of marked raiders within {range} yd of them.",
      soulRendHeroicSummary:
        "Nythraxis marks {marksHeroic} raiders other than his current target with Soul Rend. After {fuse} sec each mark deals {damageHeroic} of its bearer's maximum health as Shadow damage, divided by the number of marked raiders within {range} yd of them. A mark that resolves alone is lethal.",
      soulRendResponse:
        'Every marked raider runs to one stack point and stands within {range} yd of the other marks before the {fuse} sec fuse ends. Healers top the group off as the marks resolve.',
      deathlessRageName: 'Deathless Rage',
      deathlessRageSummary:
        'Every {every} sec, Nythraxis casts Deathless Rage for {cast} sec. While he casts, each lit wardstone can be channeled by one raider for {channel} sec. If three different raiders each complete a wardstone before the cast ends, the Rage is interrupted and Nythraxis is stunned for {stun} sec. Otherwise every raider takes {damageNormal} of maximum health as Shadow damage.',
      deathlessRageHeroicSummary:
        'Every {every} sec, Nythraxis casts Deathless Rage for {cast} sec. While he casts, each lit wardstone can be channeled by one raider for {channel} sec. If three different raiders each complete a wardstone before the cast ends, the Rage is interrupted and Nythraxis is stunned for {stun} sec. Otherwise every raider takes {damageHeroic} of maximum health as Shadow damage, which no health pool survives.',
      deathlessRageResponse:
        'Assign one raider to each wardstone before the pull. When the cast begins, each runs to their stone and channels it until it completes. Stuns, stepping away, and death break the channel, so keep the channelers safe and never assign an impaled raider.',
      courtName: 'The Deathless Court',
      courtSummary:
        "On Heroic, Nythraxis raises his court after each Deathless Rage, interrupted or not, once the previous court has fallen. The Spirit of Aldren cleaves everything near his target with Royal Cleave. The Spirit of Malric channels Malric's Mending, healing Nythraxis for more with every cast. The Spirit of Voss ignores taunts and hunts the raid.",
      courtResponse:
        "Tanks pick up Aldren and turn his cleave away from the raid. Stun or silence Malric the moment Malric's Mending begins and kill him first, then root or stun Voss off the healers, since he cannot be taunted, and finish him next.",
      kingsWrathName: "King's Wrath",
      kingsWrathSummary:
        'Nythraxis deals {bonusNormal} more damage on Normal or {bonusHeroic} on Heroic for the rest of the fight. Grave Eruption occurs every {eruptionEveryNormal} sec ({eruptionEveryHeroic} on Heroic).',
      kingsWrathResponse:
        'Use remaining defensive cooldowns for unavoidable damage. Keep every earlier mechanic clean while the raid finishes the fight.',
      boneStormName: 'Bone Storm',
      boneStormSummary:
        "Starting {first} sec into The King's Wrath and every {everyNormal} sec after, Nythraxis begins Bone Storm for {duration} sec. He ignores threat, moves at {speed} times normal speed, and makes {charges} charges lasting {chargeSeconds} sec each. His whirl deals {whirlNormal} of maximum health every second within {radius} yd. Each charge ends in a Bone Slam within the same radius for {slamNormal} of maximum health. Any live Soul Rend marks are released unresolved the instant the storm begins, and a storm never begins right after a Soul Rend detonation. Gravebreaker re-arms {rearm} sec after the storm ends.",
      boneStormHeroicSummary:
        "Starting {first} sec into The King's Wrath and every {everyHeroic} sec after, Nythraxis begins Bone Storm for {duration} sec. He ignores threat, moves at {speed} times normal speed, and makes {charges} charges lasting {chargeSeconds} sec each. His whirl deals {whirlHeroic} of maximum health every second within {radius} yd. Each charge ends in a Bone Slam within the same radius for {slamHeroic} of maximum health. Any live Soul Rend marks are released unresolved the instant the storm begins, and a storm never begins right after a Soul Rend detonation. Gravebreaker re-arms {rearm} sec after the storm ends.",
      boneStormResponse:
        'Spread out and keep running from Nythraxis. The charged raider runs away while everyone else leaves room around the charge path, then tanks pick him up when the storm ends.',
      crownEnduresName: 'The Crown Endures',
      crownEnduresSummary:
        'At {enrageNormal} sec from the pull (the clock pauses while Brother Aldric enters at 70%), The Crown Endures triggers as a hard enrage. Nythraxis gains {damage} more damage and {haste} faster attacks, then another {rampStep} damage every {rampEveryNormal} sec. There is no timer bar. Warnings come as yells at {warn60}, {warn30}, and {warn10} sec remaining.',
      crownEnduresHeroicSummary:
        'At {enrageHeroic} sec from the pull (the clock pauses while Brother Aldric enters at 70%), The Crown Endures triggers as a hard enrage. Nythraxis gains {damage} more damage and {haste} faster attacks, then another {rampStep} damage every {rampEveryHeroic} sec. There is no timer bar. Warnings come as yells at {warn60}, {warn30}, and {warn10} sec remaining.',
      crownEnduresResponse:
        'Treat the first warning as the final burn. Save movement and defensive cooldowns for the remaining mechanics, then defeat Nythraxis before the enrage.',
    },
  },
  auraEffect: {
    // Gourdlight Eve's encounter auras (src/ui/gourdlight_aura_effect.ts).
    gourdlight: {
      thatchbound:
        'Old Thatchgrin pulls your strings. You cannot act: you are walked to your nearest ally and strike them every {every} sec for {min} to {max} damage (up to {mult} times as much against a level {level} ally). Ends early when you take damage equal to {pct}% of your maximum health, or when an ally dispels it (Magic).',
    },
    stilledMindCrit:
      'Your next Mindfracture or Void Rupture is a guaranteed critical strike if it hits. Other spells do not consume this bonus. Void Rupture still consumes 3 Gloomtithe charges. A resisted cast consumes the bonus.',
    // The Wildheart Basin's marks and boss auras (src/ui/wildheart_aura_effect.ts).
    wildheart: {
      packBond:
        'Takes {pct}% less damage while its partner stands close. Pull the Beastmaster and his jaguar apart to break it.',
      packBondFury: 'Deals {pct}% more damage while its partner stands close.',
      stalked:
        'The Great Jaguar hunts you and ignores taunts. Each bite deals {min} to {max} physical damage ({heroicMin} to {heroicMax} on Heroic) and opens a bleed. Kite it away from its master.',
      waryStuns: 'A stun has landed on it. Further stuns slide off until this ends.',
      waryRoots: 'A root has landed on it. Further roots slide off until this ends.',
      warySlows: 'A slow has landed on it. Further slows slide off until this ends.',
      pollinated:
        'Touching a Seedpod makes it sprout a Thorn Sprout at once. Stay off the seeds and let a clean player stomp them; an untouched pod sprouts after {seconds} sec (on Heroic it burrows after {heroic} sec and rises beside the nearest player).',
      prey: 'Zulgar hunts you. Lead him across a lit sun glyph to slow him by {slow}%. If he catches you, you are Mauled for {damage} damage ({heroic} on Heroic) and knocked down for {stun} sec.',
      avatar:
        'Moves {pct}% faster and hunts its Prey. Slows and roots take hold, and stuns last half as long.',
      vanished: 'Hidden and immune to damage. He is about to pounce on the farthest player.',
      // Zulgar's hunt rework: the Sunstruck window, the Hunting Spear's pin and
      // the final phase. Wordy (M16): non-Latin fills in the overlays.
      sunstruck: 'Struck by a lit sun glyph: moves {pct}% slower.',
      sunstruckExposed: 'Struck by a lit sun glyph: takes {pct}% more damage.',
      sunWary: 'No sun glyph can strike him until this ends. A lit glyph he crosses stays lit.',
      pinned:
        'A Hunting Spear pins you in place. You bleed for {bleed} Physical damage ({heroicBleed} on Heroic) every {every} sec, and Wildheart Pulse hits you wherever you stand for {pulse}% more damage. A teammate can pull the spear out in {pull} sec. If nobody else stands free, pull it out yourself in {wrench} sec. It lets go after {seconds} sec.',
      idolAwake:
        'The stone jaguar is awake. Every {every} sec it breathes over one half of the terrace, then the other, after a {warning} sec warning on the floor: {min} to {max} Nature damage ({heroicMin} to {heroicMax} on Heroic) to everyone in that half. Zulgar stays the Jaguar Avatar until he dies and picks new Prey every {seconds} sec ({heroicSeconds} sec on Heroic).',
    },
    // The Drowned Temple's boss auras (src/ui/temple_aura_effect.ts).
    // Wordy (M16): non-Latin fills in the overlays.
    temple: {
      scoreWard:
        'Singing the Score: she takes no damage until it ends. Step onto the moon tiles in the order they rang before the verse ends to break her voice. Take turns: after sounding a note, wait for another player to sound the next correct note. A lone survivor can finish alone. If the verse ends first, Discord deals {min} to {max} Frost damage ({heroicMin} to {heroicMax} on Heroic) to everyone in the court.',
      brokenVoice: 'Her voice is broken: she takes {pct}% more damage until this ends.',
      spentVoice:
        'You cannot sound another moon tile until another player sounds the next correct note. Stepping onto a tile while this lasts does not reset the answer or hurt you. Cannot be dispelled. Removed when you are the only living player in your instance or the Score ends.',
    },
    // The Sunken Bastion's boss marks (src/ui/bastion_aura_effect.ts).
    // Wordy (M16): non-Latin fills in the overlays.
    bastion: {
      // The trash mechanics pass (src/ui/bastion_aura_effect.ts).
      brineColumn:
        'Rooted in a column of sea water: you take {min} to {max} Nature damage every {tick} sec for up to {seconds} sec. Interrupt or stun the Tidebound Acolyte to break it.',
      halberdWall:
        'Takes {pct}% less damage while another Drowned Watchman stands within {radius} yd. Pull them apart.',
      fogShroud:
        'Takes {pct}% less damage while it stands in the Fog Bank. Drag it out of the fog.',
      carrionGlut:
        'Fed on the dead ({stacks} of {max}): each stack makes its Soul Release {radius} yd wider and {pct}% stronger.',
      snappedFetters:
        'Its chains are broken. It no longer fights, cannot be harmed, and soon leaves.',
      anchored:
        'Chained to the Drowned Anchor: you can move, but never farther from the winch, which reels you toward the Drowning Pit. Reach within {reach} yd of a lit mooring post at least {run} yd from where you were hooked to moor the chain (that post goes dark for {dark} sec), or have your group break it with {links} hits ({linksHeroic} on Heroic). The pit takes {pit}% of your maximum health ({pitHeroic}% on Heroic).',
    },
    // The Hollow Crypt trash marks and wing-boss auras (src/ui/crypt_aura_effect.ts).
    // Wordy (M16): non-Latin fills in the overlays.
    crypt: {
      carrionEye:
        'Every crow in the fight hunts you for {seconds} sec. Run to your tank so the flock can be cut down together.',
      graniteSkin:
        'Takes {pct}% less damage, and the stone thickens every {every} sec, up to {max} layers. A stun shatters it and leaves it taking {cracked}% more damage for {seconds} sec.',
      measured:
        'When this ends, an Open Grave caves in where you stand: {min} to {max} damage ({heroicMin} to {heroicMax} on Heroic) to everyone within {radius} yd. The grave stays for the rest of the fight, so carry the mark to the edge of the yard, away from the group.',
      graveDirt:
        'Standing in an Open Grave: movement speed reduced by {slow}% and {damage} Shadow damage every second ({heroic} on Heroic). On Heroic, lingering {linger} sec in a grave raises a Restless Bones. Step out of the grave.',
      dirtInEyes:
        'Reduces movement speed by {pct}%. Shovelful hits everyone in front of Sexton Marrow: stand behind him.',
      blow: "Increases damage taken by {pct}%: {per}% for each stack, {stacks} of {max} now. Each Gravedigger's Blow adds a stack and resets the duration to {seconds} sec.",
      graveVigor:
        'Attacks {pct}% faster while he stands in an Open Grave. Keep him out of the graves.',
      tolling:
        'Immune to damage while he strides to the bell rope and rings the Burial Bell. When the ringing ends, the Toll deals {min} to {max} Shadow damage ({heroicMin} to {heroicMax} on Heroic) to everyone, and every Open Grave gives up a Restless Bones.',
      embraced:
        "Held aloft in the Lady's arms: unable to act, taking {tick} Frost damage every second ({tickHeroic} on Heroic). If your group deals {share}% of her maximum health ({shareHeroic}% on Heroic) she sets you down gently; if she holds you {hold} sec at the top she drops you onto the ice for {min} to {max} damage ({heroicMin} to {heroicMax} on Heroic).",
      lament:
        "When Bride's Lament ends, it deals {min} to {max} Frost damage ({heroicMin} to {heroicMax} on Heroic) to everyone not within {radius} yd of a lit grave lantern. A lantern shelters the {cap} players nearest it, then goes dark and misses the next Lament.",
      lingering:
        "Your next Bride's Lament deals {pct}% more damage: {per}% for each stack, up to {max} stacks. Take the next one in a lantern's light.",
      slippery:
        'On slick ice: your speed changes by at most {grip} yd/sec each second, so you are slow to get going, slide on when you stop, and swing wide when you turn. Step off the ice to get your footing back.',
      harmony:
        'Takes {pct}% less damage: {per}% for each of her living Choristers. Kill the Choristers first.',
      crescendo:
        'Sings faster: the Dirge of the Hollow takes {cast} sec instead of {castNormal} sec and comes every {every} sec instead of {everyNormal} sec, and the Bone Organ plays {waves} waves of notes instead of {wavesNormal}.',
      // Morthen the Gravecaller and the Knellwyrm (morthen_ids.ts, ids.ts).
      gorged:
        "Deals {pct}% more damage: {per}% for each Bound Soul that reached him, {stacks} of {max} now, for the rest of the fight. Each soul that reaches him also heals him for {heal}% of his maximum health. Step into a soul's path to take it instead.",
      unquietWard:
        "Immune to damage while he channels the Rite of the Unquiet at the altar: {lit} of {total} Remembrance Candles relit. Relighting one is a {channel} sec channel that drains {drain}% of the lighter's maximum health every second ({drainHeroic}% on Heroic); hits do not break it, a step or a stun does. The last candle shatters the ward. On Heroic, light them in the order the Ledger names: a wrong candle snuffs the last one lit and deals {wrongMin} to {wrongMax} Shadow damage to the lighter.",
      riteBroken: 'Stunned: the shattered ward leaves him unable to act for {seconds} sec.',
      shatteredWard:
        'Takes {pct}% more damage for {seconds} sec: the relit candles broke his ward. Spend your strongest attacks now.',
      graveChill:
        'Takes {bite} Shadow damage every second ({biteHeroic} on Heroic) while the Rite of the Unquiet holds, rising by {step} ({stepHeroic} on Heroic) every {every} sec. Relight the Remembrance Candles to end it.',
      graspMark:
        'Hands erupt from the ring under you in {fuse} sec: everyone within {radius} yd of where it was laid is rooted for {root} sec and takes {min} to {max} Shadow damage. Step out of the ring.',
      graspRoot: "Held by the grave's hands: unable to move for {seconds} sec.",
      knellAirborne:
        'On the wing over the Rite Ring, out of reach. It marks half of the ring for {mark} sec, then pours ghost fire over that half: {min} to {max} Fire damage to everyone in it. It burns {breaths} halves each flight, then lands.',
    },
    // The Gravewyrm Sanctum's boss auras (src/ui/sanctum_aura_effect.ts).
    sanctum: {
      lockbound:
        'Takes {pct}% less damage: {per}% for each of his chains that still holds. Break a Seal Shackle to drop its chain.',
      enrage: 'Deals {pct}% more damage.',
      grasp:
        'Stands in meltwater and deals {pct}% more damage. If it dies in meltwater it sinks and rises again {seconds} sec later; kill it on cold ice to keep it down.',
      twiceWoken: 'Rose again from the meltwater and deals {pct}% more damage.',
      doused: 'His plate broke under him and the quench-water put out his Grave Inferno.',
      airborne:
        'In the air and cannot be attacked. He lands with Crashing Descent on the plate where the most players stand, dealing {min} to {max} damage ({heroicMin} to {heroicMax} on Heroic) to everyone within {radius} yd.',
      wyrmsEye:
        'When this ends, Korzul pours Plunging Fire over the whole plate you stand on: {min} to {max} damage ({heroicMin} to {heroicMax} on Heroic) to everyone on it, and the plate cracks, or breaks if it was already cracked. Stand on sound ice, away from the group.',
      quenchWater:
        'In open quench-water: slowed by {slow}% and burned for {damage} damage every second ({heroic} on Heroic). Swim to any plate or the shore.',
      shardFlare:
        'The heart-shard flares: Grave Breath every {breath} sec and Wing Gale every {gale} sec.',
      // The Sanctum trash debuffs (the Goadsmith's Branding Iron, the Rime
      // Whelps' Rime Breath).
      branded:
        'Deals {value} {school} damage every {interval} sec for {seconds} sec. Step into a meltwater pool to put it out at once.',
      creepingRime:
        'Reduces movement speed by {pct}%, {per}% for each stack. Each Rime Breath adds a stack and resets the duration to {seconds} sec. Reaching {max} stacks freezes you solid (Iced Over) for {freeze} sec and clears them.',
      icedOver: 'Frozen solid by Creeping Rime: unable to move or act.',
    },
    // The Smith's Heart's Hammer Council (src/ui/council_aura_effect.ts).
    // The entrance's marker is wordy (M16): non-Latin fills in the overlays.
    council: {
      intro: 'Dormant: cannot be attacked or harmed until the council wakes.',
      wakeMark:
        'When this ends, a pillar bursts out of the floor where you stand, dealing {min} to {max} damage to everyone within {radius} yd and throwing them back. Stand where the raid needs cover. Heroic and Mythic: {heroicMin} to {heroicMax} damage.',
      rockMark:
        'When this ends, a rock falls on you: {total} damage shared between everyone within {radius} yd. With fewer than {soakers} under it, each takes {penalty}% more and the whole raid takes {tremorMin} to {tremorMax}. Every pillar within {radius} yd loses a piece, so share it away from cover. Mythic: a soul pillar within {soulReach} yd loses a soul pip instead, and breaks at none. Heroic and Mythic: {heroicTotal} damage shared, and {heroicTremorMin} to {heroicTremorMax} to the raid.',
      resonance:
        'Every {every} sec you ring, dealing {min} to {max} Nature damage to each ally within {radius} yd of you. Move away from everyone until it ends. Heroic and Mythic: {heroicMin} to {heroicMax} damage.',
      rushMark:
        'When this ends, the Guardian of the Hammer braces for {windup} sec, then charges in a straight line through where you stood, on to the edge of the Quarry, and stops early at the first pillar in its way. Lead it into the Cursed Pillar: the pillar shatters, the Guardian is stunned for {stun} sec and takes {exposed}% more damage for {exposedSeconds} sec. A sheltering pillar in the way is destroyed instead. Everyone it runs into before it stops takes {min} to {max} damage and is thrown back, you too if you are still on its line. Mythic: a charge that hits no pillar starts the Quarry collapsing until the Cursed Pillar breaks. Heroic and Mythic: {heroicMin} to {heroicMax} damage.',
      rushExposed: "Takes {pct}% more damage: Mountain's Rush shattered the Cursed Pillar.",
      collapse:
        'The Quarry is collapsing: every {every} sec you take {min} to {max} damage for each stack, and a stack is added each time. It ends when the Cursed Pillar breaks.',
      memory:
        'Deals {pct}% more damage: the soul of its fallen partner in the Hammer Council burns in it.',
      fury: "Attacks, casts and runs every one of its abilities {pct}% faster, and uses its fallen partner's abilities at full strength. Kill the two together to deny it.",
      pillarLimit:
        "Each pillar shields at most {limit} players from Mountain's Wrath. With more behind it, each of them takes {share}% of the blast. Anyone it finds unhidden takes {min} to {max} damage on Normal, {heroicMin} to {heroicMax} on Heroic and {mythicMin} to {mythicMax} on Mythic.",
    },
    // The Smith's Heart's Guardian of the Breath (src/ui/breath_aura_effect.ts).
    // The entrance's marker is wordy (M16): non-Latin fills in the overlays.
    breathGuardian: {
      intro: 'Dormant: cannot be attacked or harmed until the storm sets it down.',
      skyMark:
        'Lightning strikes where you stood when this was laid, in {warn} sec: {min} to {max} damage within {radius} yd. Step out of its circle. Heroic and Mythic: {heroicMin} to {heroicMax} damage.',
      portalA:
        'When this ends, Portal A opens exactly where you stand. Stand near the Knotted Gale. You cannot carry it this round.',
      portalB:
        'When this ends, Portal B opens exactly where you stand. Stand at the edge of the Cornice. You cannot carry the Knotted Gale this round.',
      portalC:
        'When this ends, Portal C opens exactly where you stand. It links to Portal D only. Stand near the other Knotted Gale. You cannot carry it this round.',
      portalD:
        'When this ends, Portal D opens exactly where you stand. It links to Portal C only. Stand at the edge of the Cornice, away from Portal B. You cannot carry the Knotted Gale this round.',
      laden:
        'You carry a Knotted Gale: you walk at {walk}% speed, you cannot blink, charge or leap, and no wind, pull, blast or throw can move you. Press Interact at the edge of the Cornice to throw it into the void. A portal is a shortcut: walk into one and you come out at its partner (A to B; on Mythic, C to D too). When this ends it bursts: everyone within {core} yd of it dies, whatever shields them, and anyone farther takes less the farther they stand, down to {floor}% of their maximum health at {far} yd or more. Carry it away from the raid.',
      wind: "The Guardian of the Breath's wind carries you {speed} yd a second the way it blows while you stand. Walking, you go where you point: it slows a walk into it, speeds a walk with it, and pushes a walk across it only {cross}% as hard. It does not interrupt your casts. No wall stands round the Cornice: carried off its edge, you fall into the void.",
      draw: "The Guardian draws breath and pulls you toward it, {speed} yd a second. Its vortex deals {min} to {max} damage every {tick} sec to whoever stands before its mouth. Then Summit Roar deals {gustMin} to {gustMax} damage to everyone on the Cornice and throws them {throw} yd straight away from it ({heroicThrow} on Heroic and Mythic, where a throw that reaches the edge carries you off the Cornice), then a gust blows them on that way for a few seconds, {gustSpeed} yd a second ({heroicGustSpeed} on Heroic and Mythic): walk straight back toward the Guardian or it carries you to the edge. Stand near the Guardian when it roars, or in Thessaly's anchor. Heroic and Mythic: {heroicMin} to {heroicMax} and {heroicGustMin} to {heroicGustMax} damage respectively.",
      pinned:
        "Pressed against the rim's wall by the wind: {min} to {max} damage every second until the wind falls calm or you walk clear of the wall. Heroic and Mythic: {heroicMin} to {heroicMax} damage.",
      anchor:
        "Captain Thessaly's calm holds you: no wind, pull, blast or throw can move you. Damage still lands.",
      spent:
        "Your anchor has run out: Captain Thessaly's circle of calm cannot anchor you again until this ends.",
      drawn:
        'A lightning strike falls where you stand every {every} sec: after {warn} sec it deals {min} to {max} damage to everyone within {radius} yd and leaves charged ground that deals {cmin} to {cmax} every second for {charged} sec. Keep moving, and lead the strikes to the edge, away from the raid. Heroic and Mythic: {heroicMin} to {heroicMax} and {heroicCMin} to {heroicCMax} damage respectively.',
      cradled:
        'Lifted into the storm and held for {hold} sec while the Guardian channels the cradle; it casts nothing else meanwhile. Then the discharge deals {total} damage, split between you and everyone within {radius} yd beneath you. With fewer than {soakers} sharing it, each takes {penalty}% more and everyone on the Cornice takes {bmin} to {bmax}. Heroic: {heroicCount} players are lifted at once, each discharge {heroicTotal} wanting {heroicSoakers}, so the raid splits between them. Heroic and Mythic: the backlash deals {heroicBMin} to {heroicBMax} damage.',
      cocoon:
        "The Guardian cannot be harmed while it channels Skyrend Nova. If the channel ends, the nova kills everyone, whatever shields them. Ride Captain Thessaly's Updrafts out to the floating isles, east and west, and channel both Stillstones to cut it: {stilled} of 2 stilled. A Stillstone wakes once its isle's foes are down; everyone on its isle can channel it at once, and the more channel it, the faster it fills. A hit breaks your channel, never the stone's progress.",
      riding:
        'The wind carries you over the void on a fixed path: you cannot act until it sets you down.',
      ward: 'Turns aside {cut}% of the damage from attacks made within {arc} degrees of where it faces. Attack its back while its target turns it away. Heroic and Mythic: {heroicCut}%.',
      thrown: 'Thrown by the Summit Roar: you cannot move until the throw sets you down.',
      blast:
        "The Summit Roar's blast drives you away from the Guardian, {speed} yd a second at its mouth, easing farther out, for {seconds} sec in all. Run straight back against it, or stand in Thessaly's anchor, or it carries you off the Cornice.",
      gust: "The Summit Roar's gust blows you on the way it threw you, {speed} yd a second, for a few seconds. Walk straight back toward the Guardian to hold your ground, or stand in Thessaly's anchor, or it carries you toward the edge of the Cornice.",
      tossed: 'Tossed by a Loose Gale: you cannot move until the gust sets you down.',
      blown: 'Thrown by Bellows Blow: you cannot move until the throw sets you down.',
      blowMark:
        'Bellows Blow strikes you when the cast ends: {min} to {max} Nature damage, and it throws you {yards} yd straight away from the Guardian of the Breath. Heroic and Mythic: {heroicMin} to {heroicMax} damage.',
      blowMarkRuin:
        "Bellows Blow strikes you when the cast ends: {min} to {max} Nature damage, and it throws you off the Cornice, straight away from the Guardian of the Breath. Only Captain Thessaly's anchor keeps your feet. Heroic and Mythic: {heroicMin} to {heroicMax} damage.",
      battered:
        'Your next Bellows Blow throws you {next} yd straight away from the Guardian of the Breath ({stacks} stacks: each one throws it further). Each Bellows Blow on you adds a stack and resets this to {seconds} sec. Swap tanks at {swap} stacks. On Heroic and Mythic, the blow at {heroicRuin} stacks throws you off the Cornice; on Normal it always stops short of the edge.',
      thunderLaden:
        'You take {pct}% more Nature and other magic damage ({per}% for each of {stacks} stacks). Each Thunder Lash on you deals {min} to {max} Nature damage, adds a stack and resets this to {seconds} sec. From {draw} stacks, every Leaping Bolt also leaps to you. Swap tanks at {swap} stacks. Heroic and Mythic: {heroicMin} to {heroicMax} damage.',
      stormForm:
        'Torn open into a body of lightning: the Storm half of the fight, until the Guardian of the Breath falls.',
      swell:
        'Every {every} sec the swelling storm deals {min} to {max} damage to everyone on the Cornice, {growth}% more for every pulse before it: {stacks} so far. Heroic and Mythic: {heroicMin} to {heroicMax} damage, {heroicGrowth}% more for every pulse before it.',
    },
    // The Smith's Heart's Guardian of the Quench (src/ui/quench_aura_effect.ts).
    quenchGuardian: {
      intro:
        'Frozen under the lake: she cannot be attacked or harmed until she breaks free of the ice.',
      cold: 'Your cold: {cold} of {max}. Alone it fills in about {fill} sec. Standing within {radius} yd of {others} or more other players lowers it by {fall} every second instead. Living Warmth: healing you receive lowers it by 1 for every {healPct}% of your maximum health healed ({heroicHealPct}% on Heroic and Mythic). Immunities such as Cold Coffin do not stop it: while one lasts you neither give nor take warmth. At {max} you are Encased in Rime for {freeze} sec, then the ice shatters.',
      warmth:
        'Huddled with the raid: your cold falls by {fall} every second. A huddle that stays on one spot for {linger} sec cracks the ice beneath it into a hole of freezing water, so keep moving.',
      frozen:
        'Encased in rime: you cannot act and take {pct}% more damage from all sources, and the rime cracks immunities such as Cold Coffin. When it ends the ice shatters: you take {min} to {max} Frost damage, then take {brittle}% more damage for {seconds} sec, and everyone within {radius} yd of you gains {cold} cold ({heroicRadius} yd and {heroicCold} cold on Heroic). Heroic: {heroicMin} to {heroicMax} damage. Mythic: {mythicMin} to {mythicMax} damage.',
      brittle:
        "Takes {pct}% more damage from all sources. While this lasts, a shattering ally's splash cannot take your cold past {cap}.",
      splashed:
        "An ally's shattering ice splashed you: +{cold} cold. Get back into a huddle before your own bar fills.",
      trapped:
        'Fallen through the ice into freezing water: you cannot move, you take {min} to {max} Frost damage every second and your cold rises. After {seconds} sec you climb out on the edge. The water alone never kills you. Heroic and Mythic: {heroicMin} to {heroicMax} damage.',
      awake:
        "The Smith's four blades are awake. Each round more players are marked, and a blade flies across the lake down a line through each in turn. It locks {lock} sec before the blade flies (a little later on Heroic and Mythic), then strikes anyone on it for {min} to {max} Frost damage and adds {cold} cold. Heroic and Mythic: {heroicMin} to {heroicMax} damage.",
      marked:
        'You are number {order} of {count}: a blade will fly across the lake down the line through you. Lead the line away from the raid. It locks {lock} sec before the blade flies (a little later on Heroic and Mythic), so step off then, or take {min} to {max} Frost damage and {cold} cold. Heroic and Mythic: {heroicMin} to {heroicMax} damage.',
      deepening:
        "The lake's cold rises {total}% faster: {step}% more every {every} sec since the blades woke ({stacks} so far).",
      rime: 'Living Rime absorbs the next {left} healing you receive ({whole} in all). While it holds you move {slow}% slower and your cold rises {normalMult} times as fast ({heroicMult} times on Heroic and Mythic), so leave the group. Heal it through within {seconds} sec and it falls away. If not, you are Encased in Rime at once and the cold bursts on everyone within {radius} yd, adding {cold} cold ({heroicCold} on Heroic and Mythic). Normal: {normalAbsorb} on one player. Heroic: {heroicAbsorb} on {heroicTargets} players, and a burst leaps to the nearest other player with a fresh crust. Mythic: as Heroic, on {mythicTargets} players.',
      rimePool:
        'Living Rime: {pct}% of their maximum health in healing still to break it. Not healed through within {seconds} sec of landing, they freeze and the cold bursts on everyone within {radius} yd.',
      rimeSlow:
        'Slowed by Living Rime: you move {slow}% slower and your cold rises {normalMult} times as fast ({heroicMult} times on Heroic and Mythic) until the crust is healed through or bursts.',
      tempered:
        'Tempering Strike tempered you {stacks} times: your cold cannot fall below {floor}, and you take {pct}% more Frost damage. Each Tempering Strike on you adds a stack ({cold} cold and {per}% Frost damage each) and resets this to {seconds} sec. Swap tanks at {swap} stacks. On Heroic and Mythic, stack {heroicMax} fills your cold to {max} and you freeze solid; Normal stops at {normalMax} stacks ({normalFloor} cold).',
    },
    // The Smith's Heart's Guardian of the Heat (src/ui/heat_aura_effect.ts).
    // Forge-Fury, the Smith's Heart's hard enrage on Heroic and Mythic
    // (src/ui/hard_enrage_aura_effect.ts). Wordy (M16): non-Latin fills.
    forgeFury: {
      gathering:
        'Forge-Fury comes {minutes} min after the pull. When this runs out, every {every} sec it burns everyone in the fight: {share}% of their maximum health, then {share2}%, and the third burn kills them whatever shields them. Defeat the boss first. Heroic and Mythic only; it never lands while the boss cannot be harmed.',
      fury: 'The fight ran past {minutes} min. Every {every} sec Forge-Fury burns everyone in the fight: {share}% of their maximum health, then {share2}%, and the third burn kills them whatever shields them. It lasts until the fight ends.',
    },
    heatGuardian: {
      statePhase1:
        'Half sunk in its wellspring: it never moves. The Wheel of the Hearth cuts the shore into four wedges in front of the guardian and four behind it: on each side three glow red and erupt after {warn} sec ({heroicWarn} sec on Heroic) and one stays dark and safe, and as one round erupts the next round shows the safe wedge of each side one or two over. Basalt Fist slams the spot of a marked player on the shore (two marked players, two spots, on Heroic and Mythic) and three Molten Swells roll out from each, and Hearth Flare strikes everyone farther than {reach} yd from the wellspring. At 70% health it sinks and the Hearth overflows. Heroic deals {heroicPct}% more damage.',
      statePhase2:
        'Half sunk in its wellspring: it never moves. The Wheel of the Hearth and Basalt Fist go on; Hearthseeds fall under the raid and burst after a while, and Wakefire ignites the floor round the wellspring band by band. At 40% health it sinks and the Hearth overflows again. Heroic deals {heroicPct}% more damage.',
      statePhase3:
        'Half sunk in its wellspring: it never moves. The Wheel of the Hearth, Basalt Fist and Wakefire go on, and Rolling Cinders fall and hunt players: strike one to knock it back. Heroic deals {heroicPct}% more damage.',
      intro:
        'Cold in its wellspring: it cannot be attacked or harmed until the raid comes near and it wakes, burning.',
      stateUnder:
        "Sunk in its wellspring: it cannot be attacked or harmed while the Hearth overflows. Rings of lava roll out of the wellspring one after another, each with two gaps where its flames part; the next ring's gaps glow on the floor before it comes. Stand in a gap as a ring passes, or take {min} to {max} Fire damage ({heroicMin} to {heroicMax} on Heroic). The second overflow's rings come quicker and their gaps are narrower. It rises again once the last ring has passed.",
      scorched:
        'Takes {pct}% more Fire, Frost, Nature, Shadow and Arcane damage. Every {every} sec, Hearth Flare strikes everyone farther than {reach} yd from the wellspring and renews this.',
      grip: "Takes {total} Fire damage every second ({per} for each of your {stacks} stacks). Each of the guardian's landed swings adds a stack, up to {most}, and lasts {seconds} sec: swap tanks before it grows too heavy.",
      kindling:
        "In {seconds} sec you trail fire for {trail} sec. Each patch burns allies for {min} to {max} Fire damage a second and heals a Wellspawn standing in it by {heal}% of its health a second: leave the group and the Wellspawn's path. Heroic and Mythic: {heroicMin} to {heroicMax} damage.",
      trail:
        'You leave a Cinder Trail: patches of fire {radius} yd wide that burn for {life} sec, dealing {min} to {max} Fire damage a second to allies in them and healing a Wellspawn in them by {heal}% of its health a second. Heroic and Mythic: {heroicMin} to {heroicMax} damage.',
      hunted:
        'A Rolling Cinder or a Seedflame is after you. A Rolling Cinder that reaches you kills you and burns everyone within {radius} yd: keep away, and let allies strike it, each strike knocks it {knock} yd back (then not again for {crust} sec).',
      crust: 'Cooled hard: strikes cannot knock it back until this ends.',
      brand:
        'Wellspring Brand: you take {pct}% more Fire, Frost, Nature, Shadow and Arcane damage for {seconds} sec, Cinder Grip included. Every {every} sec the guardian hurls a brand at its tank, even while it casts, stands under its own bar or cannot reach you: {min} to {max} Fire damage and this mark. The other tank must taunt before the next one lands. Heroic and Mythic: {heroicMin} to {heroicMax} damage.',
      coal: 'Absorbs the next {absorb} healing you receive and burns you for {burnMin} to {burnMax} Fire damage every second. Heal through it to put it out. Any player who comes within {leap} yd of you takes it, with the absorb it has left, and {leapMin} to {leapMax} Fire damage; it cannot leap for {grace} sec after it lands on someone. Not healed through in {seconds} sec, it bursts for {burstMin} to {burstMax} Fire damage on everyone within {radius} yd, you included.',
    },
    // The Masterless Strength (src/ui/final_aura_effect.ts; the numbers are
    // encounters/smith_heart/final_ids.ts FINAL_TUNING's). Wordy (M16).
    finalBoss: {
      stateHeat:
        "Drinking the Heat: Basalt Fist slams a player's spot and three Molten Swells roll out of it. Its star, Fire Whirl, wakes for the rest of the fight: tall columns of fire run across the floor. On Heroic, Ember Marks drop fire at ranged players' feet; on Mythic, its frontal leaves Forge Fire.",
      stateQuench:
        'Drinking the Quench. Its star, Crossing Blade, wakes for the rest of the fight: a sword of ice sweeps a line through a marked player and shatters every pillar on it. On Heroic, the ice breaks under marked players; on Mythic, its frontal slows by {slow}%.',
      stateBreath:
        'Drinking the Breath: Leaping Bolt leaps between players within {jump} yd of each other. Its star, Sky Strike, wakes for the rest of the fight: lightning falls under players, and lightning that falls by a pillar arcs round it and charges it. On Heroic, Drawn Lightning marks players; on Mythic, each Storm Orb must be taken by one player.',
      stateHammer:
        'Drinking the Hammer: Tremor Cracks erupt under players. Its star, Wake the Stone, wakes for the rest of the fight: pillars burst out of the floor and stay until a Crossing Blade shatters them. On Heroic, Stone Shell absorbs healing.',
      stateRing:
        'In the central ring it drinks no quarter: every awake star runs at {pace}% pace. Above {pct}% health it grows Heart Unbound there every second.',
      overloadHeat:
        "The Heat's Overload, {value}% full. It fills while the boss stands in the Heat quarter (empty to full in {fill} sec) and pulses the raid every {every} sec for {min} damage when empty, up to {max} when full. Near full it warns the raid. Full, it bursts on the whole raid and empties: {normalMin} to {normalMax} damage on Normal (heal through it), {heroicMin} to {heroicMax} on Heroic (heavy: heal up and use defensives), {mythicMin} to {mythicMax} on Mythic (lethal: only a big personal defensive survives it). Away from its quarter it drains at a third of that speed. Its pulses deal {heroicPulseMin} to {heroicPulseMax} on Heroic and {mythicPulseMin} to {mythicPulseMax} on Mythic.",
      overloadQuench:
        "The Quench's Overload, {value}% full. It fills while the boss stands in the Quench quarter (empty to full in {fill} sec) and pulses the raid every {every} sec for {min} damage when empty, up to {max} when full. Near full it warns the raid. Full, it bursts on the whole raid and empties: {normalMin} to {normalMax} damage on Normal (heal through it), {heroicMin} to {heroicMax} on Heroic (heavy: heal up and use defensives), {mythicMin} to {mythicMax} on Mythic (lethal: only a big personal defensive survives it). Away from its quarter it drains at a third of that speed. Its pulses deal {heroicPulseMin} to {heroicPulseMax} on Heroic and {mythicPulseMin} to {mythicPulseMax} on Mythic.",
      overloadBreath:
        "The Breath's Overload, {value}% full. It fills while the boss stands in the Breath quarter (empty to full in {fill} sec) and pulses the raid every {every} sec for {min} damage when empty, up to {max} when full. Near full it warns the raid. Full, it bursts on the whole raid and empties: {normalMin} to {normalMax} damage on Normal (heal through it), {heroicMin} to {heroicMax} on Heroic (heavy: heal up and use defensives), {mythicMin} to {mythicMax} on Mythic (lethal: only a big personal defensive survives it). Away from its quarter it drains at a third of that speed. Its pulses deal {heroicPulseMin} to {heroicPulseMax} on Heroic and {mythicPulseMin} to {mythicPulseMax} on Mythic.",
      overloadHammer:
        "The Hammer's Overload, {value}% full. It fills while the boss stands in the Hammer quarter (empty to full in {fill} sec) and pulses the raid every {every} sec for {min} damage when empty, up to {max} when full. Near full it warns the raid. Full, it bursts on the whole raid and empties: {normalMin} to {normalMax} damage on Normal (heal through it), {heroicMin} to {heroicMax} on Heroic (heavy: heal up and use defensives), {mythicMin} to {mythicMax} on Mythic (lethal: only a big personal defensive survives it). Away from its quarter it drains at a third of that speed. Its pulses deal {heroicPulseMin} to {heroicPulseMax} on Heroic and {mythicPulseMin} to {mythicPulseMax} on Mythic.",
      unbound:
        'Deals {per} damage to the whole raid every second for each stack ({total} now) and gains a stack every second while it stands in the central ring. Drag it out of the ring to end it. Heroic: {heroicPer} per stack. Mythic: {mythicPer} per stack.',
      shaken:
        'A quarter change hits you {mult} times as hard while this lasts ({min} to {max} damage instead of {baseMin} to {baseMax}). Each change renews it for {seconds} sec. Heroic: {heroicMin} to {heroicMax} damage. Mythic: {mythicMin} to {mythicMax} damage.',
      underIce: 'Stunned: you fell through the breaking ice.',
      numbing: 'Movement speed reduced by {pct}% for {seconds} sec by its frontal.',
      ember:
        'In {seconds} sec embers fall at your feet and smoulder for {life} sec in a {radius} yd pool that deals {min} to {max} Fire damage a second to anyone in it. Join the other marked players in one corner, then move out. Heroic: {heroicMin} to {heroicMax} damage. Mythic: {mythicMin} to {mythicMax} damage.',
      drawn:
        'Every second for {seconds} sec it arcs from you to every other player within {reach} yd, dealing {min} to {max} Nature damage to each. Keep {reach} yd from everyone. Heroic: {heroicMin} to {heroicMax} damage. Mythic: {mythicMin} to {mythicMax} damage.',
      shell: 'Absorbs the next {value} healing you receive.',
      skyMark:
        'Lightning falls where you stand in {seconds} sec: {min} to {max} Nature damage to everyone within {radius} yd. Move out. Lightning that falls within {arcReach} yd of a pillar arcs round it and leaves it Storm-Charged. Heroic: {heroicMin} to {heroicMax} damage. Mythic: {mythicMin} to {mythicMax} damage.',
      bladeMark:
        'A Crossing Blade aims its line through you: it follows you, then locks {lock} sec before it flies. Lead the line through the pillars to shatter them, then step off it. Everyone on the line takes {min} to {max} Frost damage. Heroic: {heroicMin} to {heroicMax} damage. Mythic: {mythicMin} to {mythicMax} damage.',
      devilThrown:
        'Thrown by a Dust Devil: carried {yards} yd out of the whirlwind. You cannot move until it sets you down.',
      anvilMark:
        'Weight of the Anvil follows you: its {radius} yd circle moves with you and plants {lock} sec before it falls. Gather the raid inside it: {total} Physical damage is split between everyone in it, half as much again each with fewer than {fewer}. Heroic: {heroicTotal}. Mythic: {mythicTotal}.',
      // Its own elements (src/ui/final_elements_aura_effect.ts; the numbers
      // are final_elements_ids.ts ELEMENT_DIFFICULTY's and ELEMENT_TUNING's).
      strikeHeat:
        'Searing Burn: you take {total} Fire damage every second ({per} for each of your {stacks} stacks). Every {every} sec Elemental Strike hits the tank for {min} to {max} at one stack, {growth}% more for each stack, and adds a stack of the element of the quarter the boss stands in. The stacks last {seconds} sec after the last strike: at {swap} stacks, let the other tank take the boss. Heroic: {heroicPer} per stack, strikes {heroicGrowth}% harder per stack. Mythic: {mythicPer} per stack, {mythicGrowth}% per stack.',
      strikeQuench:
        'Biting Frost: movement speed reduced by {pct}% ({per}% for each of your {stacks} stacks, at most {cap}%). From {freeze} stacks each Elemental Strike also plants Hardening Frost at your feet: a {radius} yd ring that closes after {warn} sec and freezes anyone still in it solid for {frozen} sec. Step out of it. The strike that turns older stacks into frost never plants it. Every {every} sec Elemental Strike hits the tank for {min} to {max} at one stack, {growth}% more for each stack. The stacks last {seconds} sec after the last strike: at {swap} stacks, let the other tank take the boss. Heroic and Mythic strike {heroicGrowth}% and {mythicGrowth}% harder per stack.',
      strikeBreath:
        'Static Charge: magic damage taken increased by {pct}%. From {from} stacks, lightning arcs from you every {arcEvery} sec to every ally within {reach} yd for {arcMin} to {arcMax} Nature damage, {arcGrowth}% more for each further stack: keep the raid {reach} yd away. Every {every} sec Elemental Strike hits the tank for {min} to {max} at one stack, {growth}% more for each stack. The stacks last {seconds} sec after the last strike: at {swap} stacks, let the other tank take the boss. Heroic arcs: {heroicArcMin} to {heroicArcMax}. Mythic arcs: {mythicArcMin} to {mythicArcMax}.',
      strikeHammer:
        'Cracked Armor: armor reduced by {pct}% ({per}% for each of your {stacks} stacks, never below {floor}% of your armor). Every {every} sec Elemental Strike hits the tank for {min} to {max} at one stack, {growth}% more for each stack. The stacks last {seconds} sec after the last strike: at {swap} stacks, let the other tank take the boss. Heroic: {heroicPer}% per stack. Mythic: {mythicPer}% per stack.',
      frozen: 'Frozen solid by Biting Frost: stunned for {seconds} sec.',
      rime: 'Hardening Frost closes at your feet in {seconds} sec: anyone within {radius} yd of it is frozen solid for {frozen} sec. Step out of the ring.',
      fusionSteam:
        'Elemental Fusion of the Heat and the Quench: in {seconds} sec thick clouds of Scalding Steam rise in the quarter it entered and drift through it, burning anyone inside every second. Stay out of the clouds.',
      fusionMagma:
        'Elemental Fusion of the Heat and the Hammer: in {seconds} sec Magma Rift marks players; a fissure erupts under each of them and leaves a pool of lava. Move the marks away from the raid.',
      fusionFirestorm:
        'Elemental Fusion of the Heat and the Breath: in {seconds} sec a Firestorm lane is laid across the room, then a wall of flame sweeps along it. Leave the lane.',
      fusionHail:
        'Elemental Fusion of the Quench and the Breath: in {seconds} sec a Hailstorm falls on the quarter it entered for several seconds, each hailstone into a small circle on the floor. Step out of the circles.',
      fusionAvalanche:
        'Elemental Fusion of the Quench and the Hammer: in {seconds} sec spikes of ice and stone run from the wall toward the centre in lanes. Stand in the gaps between the lanes.',
      fusionSpires:
        'Elemental Fusion of the Breath and the Hammer: in {seconds} sec Storm Spires rise in the quarter it entered and charge, then lightning leaps from spire to spire along the lines shown on the floor. Never stand between two spires.',
      magmaMark:
        'Magma Rift: in {seconds} sec a fissure erupts under you for {min} to {max} Fire damage to everyone within {radius} yd, and leaves a pool of lava that burns for {life} sec ({poolMin} to {poolMax} Fire damage a second). Move away from the raid before it erupts. Heroic: {heroicMin} to {heroicMax}. Mythic: {mythicMin} to {mythicMax}.',
      polarityFire:
        'Opposing Elements, Fire: touch a player marked Ice (within {meet} yd) to cancel both marks. Touching any other mark explodes for {min} to {max} Arcane damage to both of you (on Mythic, to everyone within {clash} yd). Not cancelled within {seconds} sec: {lateMin} to {lateMax} Arcane damage to you on Normal; to the whole raid on Heroic ({heroicLateMin} to {heroicLateMax}) and Mythic ({mythicLateMin} to {mythicLateMax}), once for each pair left uncancelled.',
      polarityIce:
        'Opposing Elements, Ice: touch a player marked Fire (within {meet} yd) to cancel both marks. Touching any other mark explodes for {min} to {max} Arcane damage to both of you (on Mythic, to everyone within {clash} yd). Not cancelled within {seconds} sec: {lateMin} to {lateMax} Arcane damage to you on Normal; to the whole raid on Heroic ({heroicLateMin} to {heroicLateMax}) and Mythic ({mythicLateMin} to {mythicLateMax}), once for each pair left uncancelled.',
      polarityEarth:
        'Opposing Elements, Earth: touch a player marked Lightning (within {meet} yd) to cancel both marks. Touching any other mark explodes for {min} to {max} Arcane damage to both of you (on Mythic, to everyone within {clash} yd). Not cancelled within {seconds} sec: {lateMin} to {lateMax} Arcane damage to you on Normal; to the whole raid on Heroic ({heroicLateMin} to {heroicLateMax}) and Mythic ({mythicLateMin} to {mythicLateMax}), once for each pair left uncancelled.',
      polarityLightning:
        'Opposing Elements, Lightning: touch a player marked Earth (within {meet} yd) to cancel both marks. Touching any other mark explodes for {min} to {max} Arcane damage to both of you (on Mythic, to everyone within {clash} yd). Not cancelled within {seconds} sec: {lateMin} to {lateMax} Arcane damage to you on Normal; to the whole raid on Heroic ({heroicLateMin} to {heroicLateMax}) and Mythic ({mythicLateMin} to {mythicLateMax}), once for each pair left uncancelled.',
      // Part 2 (src/ui/final_phase_aura_effect.ts; the numbers are
      // final_phase_ids.ts FINAL_PHASES').
      phaseCall:
        'Call of the Quarters: shielded in the centre for {seconds} sec while its Splinters live. Every Splinter deals {min} to {max} damage to the whole raid every {every} sec, {rise}% more with each pulse. Kill them all to break the shield early; any still alive when the call ends pours its element into it for the rest of the fight. Heroic: {heroicMin} to {heroicMax} damage. Mythic: {mythicMin} to {mythicMax} damage.',
      phaseFight:
        'At {first}% and {second}% health it strides into the centre, shielded, and calls a Splinter out of each of its fullest quarters. At {final}% all four quarters wake for the end of the fight.',
      phaseFinal:
        'All four quarters are awake: it stays in the central ring and all four stars run at once at {pace}% pace, pillars, lightning, blades and whirls together. After {enrage} sec it loses all restraint (Masterless Fury).',
      phaseKneel: 'It kneels. Nothing harms it.',
      phaseRebirth: 'The Heart beats. Nothing harms it until it rises at {percent}% health.',
      unmade:
        'Every {every} sec a whole quarter of the Anvil falls, the one with the fullest Overload bar first, after {warn} sec of warning cracks. Anyone standing on it falls and dies. {ring} sec after the last quarter the central ring breaks and kills everyone.',
      shield: 'Gathered Strength: immune to all damage and cannot be targeted.',
      pouredHeat:
        'The Heat poured into it: Fire Whirls rise every {every} sec wherever it stands, for the rest of the fight.',
      pouredQuench:
        'The Quench poured into it: Crossing Blades sweep the room every {every} sec wherever it stands, for the rest of the fight.',
      pouredBreath:
        'The Breath poured into it: Sky Strikes fall every {every} sec wherever it stands, for the rest of the fight.',
      pouredHammer:
        'The Hammer poured into it: pillars rise every {every} sec wherever it stands, for the rest of the fight.',
      fury: 'Masterless Fury: deals {min} to {max} damage to the whole raid every {every} sec, {rise}% more with each pulse. Kill it now. Heroic: {heroicMin} to {heroicMax} damage. Mythic: {mythicMin} to {mythicMax} damage.',
      coal: 'In {seconds} sec the coal bursts: {min} to {max} Fire damage to every other player within {reach} yd of you, and {selfMin} to {selfMax} to you. Leave the group now. Heroic: {heroicMin} to {heroicMax} and {heroicSelfMin} to {heroicSelfMax} damage respectively. Mythic: {mythicMin} to {mythicMax} and {mythicSelfMin} to {mythicSelfMax}.',
      tether:
        'The Splinter of the Breath hunts you for {seconds} sec. Its Buffeting Gale deals {min} to {max} Nature damage every second to everyone else within {reach} yd of it: drag it away from the group. Heroic: {heroicMin} to {heroicMax} damage. Mythic: {mythicMin} to {mythicMax} damage.',
      chill:
        'Movement speed reduced by {pct}% for {seconds} sec: you crossed a Quenching Ring outside its gaps.',
      weight:
        'Deals {total} Physical damage a second ({per} per stack). Each stack makes the Splinter of the Hammer hit you {step}% harder ({harder}% now). Lasts {seconds} sec; the tanks swap at {swap} stacks. Each stack makes it hit {heroicStep}% harder on Heroic and {mythicStep}% on Mythic.',
    },
    sharedPyre:
      "Deals {total}% of each player's maximum health, divided by the number of players inside the circle ({perPlayer}% each with {players} players).",
    varkhulSharedPyre:
      "Deals {total}% of each player's maximum health, divided among players inside the circle ({perPlayer}% each with {players} players). Each missing player also deals {missingPenalty}% of maximum health to the entire raid, including players inside the circle.",
    makersBrand:
      'For {duration} sec, each stack increases damage taken from Varkhul by {pct}%. Stacks up to {max} times. Tanks should swap at {swap} stacks.',
    varkhulSentinelsGaze:
      'The Ember Sentinel pursues you. Keep it away from the raid until it is destroyed.',
    varkhulMoltenCore:
      'Carry this core to the forge. Molten Burden deals increasing damage every {interval} sec, from {min}% to {max}% of maximum health.',
    varkhulForgeLink:
      'Intercept an active pillar beam before it reaches the forge. Open beams add 6% heat per second. In Normal, blocked beams and inactive pillars cool the forge; in Heroic, heat never falls. At 100%, the forge suffers a lethal Meltdown.',
    varkhulCrucibleExposure:
      'Blocking a Crucible Beam deals increasing maximum-health damage every second. The stacks reset 10 seconds after leaving a beam in Normal and after 60 seconds in Heroic.',
    nythraxisDreadCurse:
      'Each stack increases damage taken from Nythraxis by {perStack}% for {duration} sec: {stacks} of {max} stacks now, {pct}% more damage. Every {every} sec his next hit on his target deals {hit}% of maximum health and adds a stack. Tanks should swap at {swap} stacks.',
    nythraxisImpaled:
      'Impaled on a Bone Spike: you cannot act and lose {normal}% of your maximum health every {interval} sec ({heroic}% on Heroic) until the raid destroys the spike.',
    nythraxisAscension:
      'Deathless Ascension: {stacks} stacks, {pct}% more damage and attack speed. Drag Nythraxis onto the Binding Sigil to purge it.',
    nythraxisBound:
      'Bound by the old wards: Nythraxis takes {pct}% more damage for {duration} sec.',
    nythraxisUnbound:
      'Unbound: Nythraxis deals {pct}% more damage until a Binding Sigil holds him.',
    nythraxisKingsWrath:
      "King's Wrath: Nythraxis deals {pct}% more damage for the rest of the fight.",
    nythraxisBoneStorm:
      'Bone Storm: Nythraxis ignores threat, whirls for {tick}% of maximum health every second within {radius} yd, and charges raiders. Spread out and run.',
    nythraxisCrownEndures:
      'The Crown Endures: {stacks} stacks, {pct}% more damage and {haste}% faster attacks. The raid is out of time.',
    dot: 'Deals {value} {school} damage every {interval} sec',
    hot: 'Restores {value} health every {interval} sec',
    mendingCurrent: 'Stores {value} healing, released over time or consumed by Cascading Mend',
    mendingCurrentPercent: 'Stores healing equal to {pct}% of maximum health for Cascading Mend',
    absorb: 'Absorbs {value} damage',
    healAbsorb: 'Absorbs {value} incoming healing',
    thorns: 'Deals {value} {school} damage to attackers',
    stasis: 'Immune and unable to act',
    slow: 'Reduces movement speed by {pct}%',
    speed: 'Increases movement speed by {pct}%',
    attackSpeedSlow: 'Slows attack speed by {pct}%',
    attackSpeedFast: 'Increases attack speed by {pct}%',
    haste: 'Increases attack and casting speed by {pct}%',
    imbueRange: 'Weapon imbued: {min} to {max} bonus damage on Verdict',
    petDamage: 'Increases pet damage by {pct}%',
    petHaste: 'Increases pet action speed by {pct}%',
    spellDamage: 'Increases spell damage by {pct}%',
    spellHaste: 'Increases spell casting speed by {pct}%',
    sated: 'Cannot benefit from another group haste effect',
    cauterizeFatigue: 'Cauterize cannot prevent another lethal hit',
    // A seasonal event's look (src/sim/seasonal/): the pumpkin head and the tricks.
    seasonalCosmetic: 'Cosmetic only: no effect on combat',
    castShield: 'Casting cannot be interrupted or delayed by damage',
    // wordy (M16): filled in the five non-Latin locales in this change.
    dmgDone: 'Increases damage dealt by {pct}%',
    dmgDoneReduce: 'Reduces damage dealt by {pct}%',
    heatingUp:
      'Your next consecutive Fire builder critical strike grants Hot Streak; a non-critical builder removes Heating Up',
    elementalConvergencePrimed:
      'Your next spell from the other elemental school grants Elemental Convergence',
    hunterFerocity: '{stacks} Pack Ferocity: your pet deals {pct}% more damage',
    cooldownCap: '{used} of {cap} sec of cooldown reduction used in this window',
    // wordy (M16): filled in the five non-Latin locales in this change.
    bruinRushWindow:
      'Cat Form costs no mana and Pins your Bruin Rush target, slowing it by {pct}% for {sec} sec',
    funeralHarvestLock: 'Funeral Harvest cannot create another Soul Fragment yet',
    // The drill yard's effigy (src/sim/muster_effigy.ts): its plank hide, and a player's
    // own window on it once a Shardpike thrust has put its lantern out.
    effigyPlankHide:
      'Turns away {pct}% of every blow, until a Shardpike thrust puts out the lantern in its eye',
    effigyLanternOut:
      "The Straw Foreman's lantern is out for you: your blows and your pet's ignore its Plank Hide and land in full",
    leadenHexLock: 'Leaden Hex cannot root this target again yet',
    forbiddenReflectionReady: 'Your next eligible Warlock cooldown can be cast again',
    forbiddenReflectionLock: 'Forbidden Reflection cannot be prepared again yet',
    internalCooldown: 'This effect cannot trigger again until the timer expires',
    // The carried-flag buff's tooltip: the ONLY place the voluntary-drop
    // affordance is spelled out, so the player can find it without folklore.
    carriedFlag: 'You are carrying the enemy flag. Cancel this buff to drop it.',
    carryingFreight: 'You are carrying freight. Movement speed is reduced by {pct}%.',
    battleStance: 'Battle Stance: 10% more rage generation',
    berserkerStance: 'Berserker Stance: crits 3% more often and hit 3% harder',
    crit: 'Increases critical strike chance by {pct}%',
    rageGen: 'Increases Rage generation by {pct}%',
    reckless: 'Increases critical strike chance by {pct}% and Rage generation by {ragePct}%',
    avatar: 'Colossus: damage dealt increased by {pct}%',
    bloodbath: 'Increases critical strike chance and damage dealt by {pct}%',
    dieBySword: 'Reduces damage taken by {pct}%',
    sanguine: 'Increases attack speed by {hastePct}% and damage dealt by {dmgPct}%',
    // The two ability names are the locale's own (Reaver Strike / Brute Swing
    // here; each fill uses its locale's translated names).
    battleTrance: 'Your next Reaver Strike or Brute Swing costs no Rage',
    revengeFree: 'Your next Revenge costs no Rage',
    victoryRush: "Victor's Surge is ready",
    maxHpPct: 'Increases maximum health by {pct}%',
    enrage:
      'Damage dealt increased by {damagePct}%, attack speed by {hastePct}%, and movement speed by {movePct}%',
    suddenDeath: 'Your next Execute costs no Rage and ignores its health requirement',
    aoeEcho:
      '{charges} echoes remain: single-target abilities deal {pct}% damage to up to {targets} nearby enemies',
    sureCrit: '{charges} damaging ability casts are guaranteed critical strikes',
    temporalEcho:
      "The caster's Arcane damage heals you for {singlePct}% of single-target or {areaPct}% of area damage. Aether Surge and Aether Darts use a 4x bonus on an individual Temporal Echo. Group Echoes create an equal healing reserve, shared among marked allies below 60% health according to missing health",
    arcaneCharge:
      '{stacks} Arcane Charges: Aether Surge deals {damagePct}% more damage, casts {castPct}% faster, and costs {costMult}x mana',
    physicalReduction: 'Reduces Physical damage taken by {pct}%',
    temporalHourglass:
      'Immune and unable to act; restores health and accelerates cooldown recovery. Right-click to cancel.',
    tongues: 'Increases casting time by {pct}%',
    combustionCrit: 'Your Fire spells always critically strike',
    overloadNext: 'Your next spell is amplified by {pct}% but costs 50% more mana',
    powerEchoNext: 'Your next direct spell repeats at {pct}% power on the same target',
    iceFloesCasts: 'Your next {n} spells with a cast time can be cast while moving',
    freeCast: 'Your next cast costs nothing',
    instantCast: 'Your next spell with a cast time is instant',
    benisonPrayers: 'Your next Choirmend heals for {pct}% more and consumes all stacks.',
    benisonWhisper:
      'Your next Whispered Prayer is instant and heals for {pct}% more. Use it before this effect expires.',
    cheapCast: 'Your next spell costs {pct}% less',
    radiantResonance:
      "Your next Mending Light is instant, or your next Dawn's Embrace costs {pct}% less mana and casts in {castTime} sec",
    solarReprisal:
      'Your next Sunward Disc costs no mana, ignores its cooldown, and deals {pct}% more damage; Hammer of Grace ignores its cooldown and heals for 100% of damage dealt; or Mending Light is instant',
    dawnsWrath: 'HoW: all HP · +1 use · CD 0 · +{pct}% DMG',
    // Rogue spec-engine states; wordy (M16): filled in the five non-Latin
    // locales in this change.
    venomRitual:
      'Venom Ritual {stacks}/{max}. Craven Thrust, Wicked Slash, and Venom Dart each add 1. At {max}, Dirt Nap becomes Venomrend',
    gloam:
      'Gloam {stacks}/{max}. Openers used from Duskveil each add 1. At {max}, your openers work without stealth, and the next one is free, spends all 3, and starts the Shadow Veil',
    redline:
      'Redline {stacks}/{max}. Each Haymaker adds 1. Lights Out hits {pct}% harder for each one and ends Redline. If the timer runs out first, the knockout is lost',
    veilstrikeWindow:
      'Shadow Veil: your Duskveil openers are usable in the open from any angle, and damage dealt is increased by {pct}%',
    veiledEdge: "Your next Lurker's Strike strikes for double",
    // v0.42.0 Skulduggery: veiledEdge's bonus is now tuned (halved from the
    // old flat double) and read live off the aura's real value; a NEW key
    // rather than reshaping veiledEdge, whose existing translations have no
    // {pct} token. veiledEdge itself is left as dead English, unreferenced.
    veiledEdgeStrike: "Your next Lurker's Strike deals {pct}% more weapon damage",
    // v0.42.0 Coldsight: the choice a completed Fevered Draw banks. Neither
    // shot is movement-gated (Fell Shot is just the mobile-friendly one).
    coldsightRead:
      'Your next Long Draw deals {longDrawPct}% more damage, or your next Fell Shot deals {fellShotPct}% more',
    duskEconomy: 'Abilities cost {pct}% less energy',
    moontide:
      'Moontide {stacks}/{max}. Wildbolt, Skyfall, and Moonseed casts in Moonwing Form each add 1. At {max}: Moonseed becomes Moonsurge and Skyfall becomes Sunwake, and using either spends all 3',
    oldBlood:
      'Old Blood {stacks}/{max}. Landed hits from Rendclaw, Flense, Bloodrift, Gorebite, Sweeping Claws, and Bonecrush each add 1. At {max}: Gorebite becomes Redharvest in Cat Form, Bonecrush becomes Marrowbreak in Bruin Form',
    verdance:
      "Verdance {stacks}/{max}. Each Sporemending, Second Bloom, or Wildmend you cast adds 1, and each one shortens Wildmend's cast. At {max}, Fleetmend becomes Overbloom",
    freeExecute: 'Your next eligible execute ability costs nothing',
    resourceSap: 'Restores {value} of your current resource every {interval} sec',
    nextAttackCrit: 'Your next attack is guaranteed to critically strike',
    healEcho: 'Falling below {threshold}% health restores {value} health',
    // Trinket auras (src/ui/trinket_aura_effect.ts): what each buff, counter and
    // debuff a trinket applies does, with the live amounts. The *Other variants
    // are another player's aura, whose power-scaled amount the viewer cannot
    // resolve. Wordy (M16): filled in es and the five non-Latin locales in this
    // change, each using its locale's trinket and aura names.
    trinket: {
      lastStandCooldown:
        'Your protective shield was used. Taking damage below {threshold}% health cannot raise it again until this expires.',
      lastBastion:
        'Absorbs {value} damage. Your trinket raised it when you took damage below {threshold}% health.',
      retaliate:
        'Enemies that hit you directly take Physical damage equal to {pct}% of the health that hit took from you. Periodic damage does not trigger it.',
      moored:
        'You take {reduction}% less damage but move at {speed}% speed. You ignore stuns, roots, slows, fears, polymorphs, silences, blinds, hexes, disarms, incapacitating effects and knockbacks.',
      hourglassStored:
        "Holds {stored} healing stored from your overhealing. Use Mender's Hourglass to turn it into a shield on the party member within {range} yd with the lowest health percentage, you included.",
      hourglassShield: "Absorbs {value} damage. Made from the healing a Mender's Hourglass stored.",
      wellspring: 'Restores {tick} health every {every} sec.',
      twinStrikeCooldown:
        'Paired Talons just made an extra swing. It cannot make another until this expires.',
      bleedEdge:
        'Your auto-attack hits apply Talon Wound: {tick} Physical damage per stack every {every} sec for {duration} sec, stacking up to {max} times.',
      bleedEdgeOther:
        'Auto-attack hits apply Talon Wound, a Physical bleed that stacks up to {max} times. Damage increases with Attack Power.',
      talonWound:
        'Deals {damage} Physical damage every {every} sec ({stacks}/{max} stacks). Each new stack adds damage and refreshes the duration.',
      tally:
        "Tally marks: {stacks}/{max}. Use Hunter's Tally to spend them all on a strike at your target for {damage} Physical damage ({perMark} per mark).",
      tallyOther:
        "Tally marks: {stacks}/{max}. Hunter's Tally spends them all on a Physical strike that deals more damage for each mark.",
      storm:
        'Charges: {stacks}/{max}. Use Stormjar to release them as a bolt that hits your target and up to {extra} more enemies within {jumpRange} yd of each other for {damage} Nature damage each ({perCharge} per charge).',
      stormOther:
        'Charges: {stacks}/{max}. Stormjar releases them as a Nature bolt that hits the target and up to {extra} more enemies, dealing more damage for each charge.',
      echo: 'Your next {casts} direct heals or direct non-Physical damage hits repeat for {pct}% of their amount.',
      keenEdge: "Gambler's Die fortune: you deal {pct}% more damage.",
      luckyStreak: "Gambler's Die fortune: restores {tick} health every {every} sec.",
      gildedGuard: "Gambler's Die fortune: absorbs {value} damage.",
      riftGuard: 'You take {pct}% less damage.',
      sprint: 'Movement speed increased by {pct}%. Does not stack with other speed increases.',
      brand: 'Healing received is reduced by {pct}%.',
      shackle: 'Chained in place: cannot move.',
      shackleSlow: 'Chained: movement speed reduced by {pct}%.',
      spiritPack:
        'A spirit jaguar fights beside you, biting your target for {min} to {max} Physical damage every {every} sec.',
      seedburst:
        'A Gorgebloom seed. When this expires it bursts for {damage} Nature damage to each enemy within {radius} yd, or {bonus}% more ({empowered}) if this enemy dies before then.',
      tether:
        "Chained by Foreman's Last Link: {pct}% of the damage that would reach your health is dealt to the one who chained you instead.",
      tetherLink: 'You take {pct}% of the damage your chained ally would take.',
      harvest:
        'Each hostile creature that dies within {radius} yd of you restores {pct}% of your maximum health and mana.',
      quench:
        "Your next {stacks} weapon hits deal {damage} extra Frost damage. The last one slows the target's attacks by {slow}%.",
      quenchOther:
        "The next {stacks} weapon hits deal extra Frost damage. The last one slows the target's attacks by {slow}%.",
      quenched: 'Attack speed slowed by {pct}%.',
      forgeHeat:
        "Heat: {stacks}/{max}. Using Forgefather's Temper spends it all, and its weapon fire deals {pct}% more damage.",
      tempered:
        'Your melee and ranged weapon hits deal {damage} extra Fire damage ({pct}% more from the heat spent). Each killing blow adds {killExtend} sec, up to {maxDuration} sec in total.',
      temperedOther:
        'Melee and ranged weapon hits deal extra Fire damage, {pct}% more from the heat spent. Damage increases with Attack Power or Ranged Attack Power, whichever is higher.',
      kindlingOrb:
        'Each spell you cast at an enemy makes the orb fire a bolt at that enemy for {damage} Fire damage. It holds its fire at a polymorphed, incapacitated or blinded enemy.',
      kindlingOrbOther:
        'Each spell cast at an enemy makes the orb fire a bolt of Fire damage at that enemy. Damage increases with Spell Power.',
      moltenIgnite:
        'Deals {damage} Fire damage every {every} sec. Another weapon critical hit refreshes it.',
      pierce:
        'Your auto-attacks, shots and physical abilities (not bleeds) also strike the enemy nearest your target within {reach} yd for {pct}% of the damage dealt.',
      lantern:
        'A direct heal from anyone on you or a party member within {radius} yd of the lantern also heals the most wounded other party member in its light for {pct}% of the heal.',
      // Balgath's trinkets (combat/balgath_trinkets.ts).
      foremanShape: 'You are the Foreman: {armorPct}% more armor and immune to knockbacks.',
      musterStandard:
        'Your Muster Standard is planted. Its soldiers march with you and fight your target.',
      gutteredGlare:
        'The beam deals {tick} Arcane damage every {every} sec to enemies in its path. Moving or casting ends it.',
      stoneStatue:
        'Turned to stone: immune to damage and unable to act. You return with {pct}% of your maximum health.',
      crucibleHeat:
        'Heat: {stacks}/{max}. Use Heart of the Crucible to spend it all on a fire nova that deals {damage} Fire damage to each enemy within {radius} yd and taunts every creature it hits.',
      crucibleHeatOther:
        'Heat: {stacks}/{max}. Heart of the Crucible spends it all on a fire nova within {radius} yd that deals more Fire damage for each stack and taunts every creature it hits.',
    },
    increase: {
      ap: 'Increases attack power by {value}',
      str: 'Increases Strength by {value}',
      sp: 'Increases spell power by {value}',
      armor: 'Increases armor by {value}',
      int: 'Increases Intellect by {value}',
      agi: 'Increases Agility by {value}',
      sta: 'Increases Stamina by {value}',
      spi: 'Increases Spirit by {value}',
      allStats: 'Increases all attributes by {value}',
    },
    reduce: {
      ap: 'Reduces attack power by {value}',
      str: 'Reduces Strength by {value}',
      armor: 'Reduces armor by {value}',
      int: 'Reduces Intellect by {value}',
      agi: 'Reduces Agility by {value}',
      sta: 'Reduces Stamina by {value}',
      spi: 'Reduces Spirit by {value}',
      allStats: 'Reduces all attributes by {value}',
    },
    allStatsPctReduce: 'Reduces all attributes by {pct}%',
    // Percent raid buffs (Arcane Intellect, Mark of the Wild, Fortitude, Battle Shout,
    // Blessing of Might, Devotion Aura).
    increasePct: {
      ap: 'Increases attack power by {pct}%',
      armor: 'Increases armor by {pct}%',
      int: 'Increases Intellect by {pct}%',
      sta: 'Increases Stamina by {pct}%',
      allStats: 'Increases all attributes by {pct}%',
    },
    dodge: 'Increases dodge chance by {pct}%',
    dodgeReduce: 'Reduces dodge chance by {pct}%',
    damageReduction: 'Reduces all damage taken by {pct}%',
    // The slumbering world boss (src/sim/mob/slumber.ts): asleep from dusk to dawn.
    slumber: 'Asleep until dawn. Cannot be attacked and will not wake for anyone.',
    // A NIGHT sleeper (Old Thatchgrin on his pole by day, mob/slumber.ts awakeAt 'night').
    slumberNight: 'Hangs lifeless on his pole until nightfall. Cannot be attacked.',
    guardianWard: 'The next lethal enemy hit restores you to {pct}% health instead',
    armorFlat: 'Reduces armor by {value}',
    armorFlatStacks: 'Reduces armor by {value} ({stacks} stacks)',
    // Sunder Armor / Faerie Fire: percent armor reductions (Sunder stacks).
    armorPct: 'Reduces armor by {pct}%',
    armorPctStacks: 'Reduces armor by {pct}% ({stacks} stacks)',
    mortalWound: 'Reduces healing received by {pct}%',
    vulnerability: 'Increases damage taken by {pct}%',
    physVuln: 'Increases physical damage taken by {pct}%',
    bleedVuln: 'Increases bleed damage taken by {pct}%',
    sourceVuln: 'Takes {pct}% more damage from the caster who applied this effect',
    spellVuln: 'Increases magic damage taken by {pct}%',
    critVuln: 'Increases chance to be critically hit by {pct}%',
    costTax: 'Increases ability costs by {pct}%',
    stun: 'Stunned: unable to act',
    root: 'Rooted: unable to move',
    incapacitate: 'Incapacitated: unable to act',
    polymorph: 'Polymorphed: unable to act',
    hex: 'Reduces damage and healing dealt by {pct}%',
    blind: 'Blinded: unable to act',
    silence: 'Silenced: unable to cast spells',
    disarm: 'Disarmed: cannot use weapon attacks',
    lockout: 'Spell school locked out',
    imbue: 'Weapon imbued with bonus effects',
    galeheartWeapon:
      'Completing the {steps}-hit Warspirit cadence echoes the strike {count} times for {pct}% of its damage as Nature damage',
    elementalTrance:
      'Damage taken reduced by {pct}%. {mana}% of all damage you deal is converted to mana',
    stealth: 'Concealed; movement speed reduced by {pct}%',
    formBear: 'Bruin Form: increased health and armor',
    // wolfForm replaced formCat when the Cat Form mobility pass added the
    // resolved {pct} (a reword is a new key: the old rows were retired). The
    // key name predates the Cat Form rename; the English follows the rename
    // and the overlays are on the release-time fill list.
    wolfForm: 'Cat Form: melee damage and energy; movement speed increased by {pct}%',
    formTravel: 'Fleet Form: movement speed increased by {pct}%',
    formFireball: 'Ember Form: movement speed increased by {pct}%; attacks and spells are disabled',
    formMoonkin:
      'Moonwing Form: spell damage increased by {pct}% and armor increased by {armorPct}%',
    formSporemender:
      'Sporemender Form: healing done increased by {pct}%, armor increased by {armorPct}%, and movement speed reduced by {slowPct}%',
    formShadow: 'Gloamveil Form: Shadow damage increased by {pct}%',
    resourceCount: '{value} of {max}',
    formLich: 'Soul Lance also strikes up to {targets} nearby enemies for {pct}% damage',
    afflictionEye:
      'Maledict Gaze attacks every {interval} sec; effects at this Eye generate {pct}% Condemnation',
    afflictionEyeSecondary:
      'Effects at this Eye generate {doomPct}% Condemnation; Sentence echoes here for {echoPct}% damage',
    afflictionAccomplice:
      'Qualifying damage grants {value} Condemnation, at most once every {interval} sec',
    afflictionViolence:
      '{charges} reprisals remain; an enemy attack grants {doom} Condemnation and deals {damage} Shadow damage back',
    afflictionVicarious:
      'Redirects or reduces {pct}% of incoming damage and can generate up to {max} Condemnation',
    afflictionPossession: 'Empowers Needle of Fate, Consume, Maledict Gaze, and Sentence',
    afflictionJudgment:
      'Primary Eye generates {eyePct}% more Condemnation; Sentence deals {sentencePct}% more damage and the first refunds {refund} Condemnation',
    afflictionLitany:
      'Condemnation gains deal {damage} Shadow damage to up to {targets} enemies within {radius} yd, once per sec',
    afflictionFateThreads:
      '{stacks} Fate Threads: Sentence deals {sentencePct}% more damage, or Consume gains {doom} extra Condemnation per tick',
    afflictionConsumeThreads:
      'Consume is devouring {stacks} Fate Threads for {doom} extra Condemnation per tick',
    necromancyHarvestMark: 'Death can create 1 Soul Fragment',
    necromancyOssuaryMark:
      'Stores {storedPct}% of your and your undead damage, plus {lancePct}% of Soul Lance damage; recast to detonate. Death explodes within {radius} yd and creates 1 Soul Fragment',
    necromancyDeathEcho: 'Legacy Death Echo; no current ability consumes it',
    warlockAnchor: 'Recast within {range} yd to return here and consume the anchor',
    formMetamorph: 'Demon form: body size increased by {pct}%; other bonuses ride separate buffs',
    energyRegen: 'Increases Energy regeneration by {pct}%',
    defensiveStance: 'Guarded Stance: reduced damage taken, more threat',
    righteousFury: 'Burning Oath: greatly increased threat from Holy damage',
    overpowerCharge: '{stacks} charges: your next Maiming Strike deals {pct}% more damage',
    sweepingStrikes: 'Single-target strikes also hit {targets} nearby enemy for {pct}% damage',
    fingersOfFrost:
      '{charges} charges: Ice Lance treats its target as frozen and deals {pct}% frozen damage',
    brainFreeze: 'Your next Flurry is instant and ignores its cooldown',
    wintersChill: '{charges} charges: compatible spells treat this target as frozen',
    icicles: '{value} of {max} Icicles; at {max}, Rimeneedle can be cast',
    desolation:
      '{charges} charges: your next Chaos Bolt casts {castPct}% faster or your next Rain of Fire lands immediately',
    ruinousBrand:
      '{charges} copies remain: direct spells copy {otherPct}% damage here, or {selfPct}% when this is their target',
    duskfireClaim: 'Death grants {value} Wrack',
    pyreGuardian:
      'Generates {ruin} Wrack every {ruinInterval} sec and deals {damage} Fire damage within {radius} yd every {damageInterval} sec',
    perfectMoment: 'Aether Darts does not consume Arcane Charges and deals 20% increased damage',
    scale: 'Size increased by {pct}%',
    jump: 'Jump height increased by {pct}%',
    // Localized damage-school names spliced into {school} above.
    school: {
      physical: 'Physical',
      fire: 'Fire',
      frost: 'Frost',
      arcane: 'Arcane',
      shadow: 'Shadow',
      holy: 'Holy',
      nature: 'Nature',
    },
  },
  // World-boss spawn announcement. The sim emits this server-wide in English when a
  // world boss rises; src/ui/sim_i18n.ts re-localizes it through this key, splicing
  // the localized boss name. English-only domain so an English-only PR compiles.
  worldBoss: {
    spawn: '{name} rises over {zone}!',
    // A slumbering world boss (src/sim/mob/slumber.ts): the dawn wake is the daily call
    // to arms, the dusk line tells the realm he is gone for the night.
    wake: '{name} wakes over {zone}!',
    sleep: '{name} sleeps until dawn.',
    // A NIGHT boss (Old Thatchgrin) climbing back onto his pole at dawn.
    sleepUntilNightfall: '{name} sleeps until nightfall.',
  },
  // Password-reset ("forgot password") flow: the login-panel entry link, the
  // request-a-link panel, and the set-a-new-password panel (index.html +
  // main.ts). English-only lives here; the reset-link error is re-localized in
  // main.ts userFacingApiError. The generic "sent" copy never reveals whether an
  // account exists.
  auth: {
    appleLoginCta: 'Continue with Apple',
    appleError: 'Could not sign in with Apple. Please try again.',
    appleChoiceIntro: 'Create a new account, or link Apple to one you already have.',
    appleChoiceExpired: 'That Apple sign-in expired. Please sign in with Apple again.',
    forgotPrompt: 'Forgot password?',
    forgotTitle: 'Reset your password',
    forgotHint: 'Enter your username and we will email a reset link to the address on file.',
    forgotUsername: 'Username',
    forgotSubmit: 'Send reset link',
    forgotSent:
      'If an account with that username has an email on file, we have sent a reset link. Check your inbox.',
    forgotBack: 'Back to log in',
    resetTitle: 'Choose a new password',
    resetNewPassword: 'New password',
    resetConfirm: 'Confirm new password',
    resetSubmit: 'Update password',
    resetDone: 'Your password has been updated. You can now log in.',
    resetMismatch: 'The passwords do not match.',
    resetErrInvalid: 'This reset link is invalid or has expired. Request a new one.',
  },
  // Loot window title shown only when the chest entity is missing (the normal path
  // uses the chest's localized entity name); replaces a former hard-coded 'Chest'.
  loot: {
    rollWon: 'Congratulations! You won {item} with a roll of {roll}',
    chestTitle: 'Chest',
    // Loot-window legibility reword: the corpse arm's button is
    // "Take Loot" (the old "Take All" label promised the harvest too); the
    // delve-chest arm keeps itemUi.loot.takeAll, where "all" is accurate.
    // takeLootTooltip pairs with corpseHarvest.harvestTooltip so the two
    // loot-window buttons read as clearly distinct actions; successors to the
    // retired takeAllTooltip/harvestButtonTooltip (reviewed fills in every
    // locale, so a reword mints new keys rather than going stale in place).
    takeLootButton: 'Take Loot',
    takeLootTooltip: 'Takes the coins and dropped items. Does not use up the harvest.',
    // Footer hint on the corpse loot window, the town-focus hint-line idiom.
    // Intentional gathering PR1: the interact key takes ordinary loot only and
    // never harvests; components come from the explicit Harvest button. The key
    // is remappable, so the copy names the action, never a key cap. Existing
    // locale fills were refreshed in this change under the rewording rule.
    unifiedPressHint:
      'The interact key only takes the loot. To gather components, use Harvest here.',
    // The Take Loot confirm shown when the visible loot contains a soulbound
    // item (loot_window_controller.ts): taking it binds it, so the player
    // confirms once before the pickup, the classic bind-on-pickup warning.
    bindConfirmTitle: 'Binds when picked up',
    bindConfirmBody:
      'This loot contains an item that will bind to you when taken. A bound item can only be traded to players who shared its drop, and only for a limited time.',
  },
  // Spellbook action-bar toggle accessible names. The visible glyph is +/-; the
  // accessible name states the action so a screen reader is not left with a bare
  // symbol. {name} is the (already localized) ability name.
  spellbook: {
    addToBarAria: 'Add {name} to action bar',
    removeFromBarAria: 'Remove {name} from action bar',
    // The touch-only assign control beside the +/- toggle: the + drops a spell on
    // the FIRST free slot, which is not a choice, and touch has no drag to make
    // one with. This opens the bar editor with the spell already armed, so the
    // next tap decides where it goes. WORDY by M16, so the five non-Latin
    // overlays carry real fills.
    assignAria: 'Choose a slot for {name}',
  },
  // Live overworld mob nameplate level badge text. Level renders in its own
  // element so con-color styling applies to the badge without recoloring the
  // mob name line.
  nameplate: {
    // Level-only badge rendered in a separate element so the con color applies
    // to the bracket only, not the mob name text.
    mobLevel: '{level}',
    mobEliteLevel: '{level}+',
    // /afk tag prefixed to a player's overhead name (nameplate_painter.ts wraps
    // it in angle brackets: "<AFK> Name"). Short label, not a sentence.
    afkTag: 'AFK',
    // King of the Hill: the Honor this player is worth while a kill streak runs
    // (src/ui/hill_bounty_tag.ts wraps it in < >, like the PvP and AFK tags).
    hillBountyTag: 'Bounty {honor}',
    // The World PvP flag tag, same bracket convention as afkTag.
    pvpTag: 'PvP',
    // The World PvP bounty tag (src/sim/pvp/world_pvp_bounty.ts), same bracket
    // convention: the non-colour read of the blood-red bounty name tag. Wordy
    // (M16), so the five non-Latin fills ship in this same change.
    bountyTag: 'Bounty',
    // The operator-applied Cheater sanction (src/sim/moderation/), resolved for
    // the nameplate and the target frame through src/ui/cheater_tag.ts. Unlike
    // afkTag the brackets are part of the VALUE, so a locale that punctuates a
    // tag differently owns its own wrapper instead of inheriting an English one.
    // Wordy (M16), so the five non-Latin fills ship in this same change.
    cheaterTag: '< Cheater >',
    // The guild line of a player who PLEDGED to a guild without being a member
    // (docs/prd/guild-pledge-board.md): replaces the `<Guild>` member wrapper so
    // an aspirant never reads as a member. Like cheaterTag the whole drawn form
    // is the VALUE (no wrapper added in code), so a locale owns its own shape.
    // Wordy (M16), so the five non-Latin fills ship in this same change.
    pledgeTag: 'Pledge of {guild}',
    // The functional role line under an NPC's name (src/sim/npc_role.ts): the
    // classic `<Weapon Vendor>` tag that says what the NPC DOES, drawn on the
    // same line a player's `<Guild>` uses. The wrapper is the VALUE (the
    // cheaterTag precedent) so a locale owns its own brackets; {role} is one of
    // the npcRole.* labels below, or the authored flavor title when an NPC has
    // no functional role. Wordy (M16): the five non-Latin fills ship here too.
    npcRoleTag: '<{role}>',
    npcRole: {
      auctioneer: 'Auctioneer',
      banker: 'Banker',
      riftForgemaster: 'Rift Forgemaster',
      cardMaster: 'Card Master',
      crucibleQuartermaster: 'Crucible Quartermaster',
      heroicQuartermaster: 'Heroic Quartermaster',
      pvpVendor: 'PvP Vendor',
      weaponsmithTrainer: 'Blacksmithing Trainer',
      cookingTrainer: 'Cooking Trainer',
      tailoringTrainer: 'Tailoring Trainer',
      engineeringTrainer: 'Engineering Trainer',
      leatherworkingTrainer: 'Leatherworking Trainer',
      alchemyTrainer: 'Alchemy Trainer',
      weaponVendor: 'Weapon Vendor',
      armorVendor: 'Armor Vendor',
      armsDealer: 'Arms Dealer',
      foodVendor: 'Food & Drink Vendor',
      potionVendor: 'Potion Vendor',
      stableMaster: 'Stable Master',
      generalGoods: 'General Goods',
      innkeeper: 'Innkeeper',
    },
  },
  // World mouseover tooltip shown when hovering a mob (mob_tooltip_view.ts):
  // name (colored by the nameplate con-color), then "Level N <type>" ({family}
  // reuses the existing guide.family.<id>.name bestiary labels), then an
  // Elite/Boss rank badge (mirrors the target frame's rank chrome), then a
  // Friendly/Hostile reaction line (green/red, from Entity.hostile). All the
  // wordy ones (M16) are filled in the five non-Latin locales in this same
  // change; "Boss" is not wordy (no four-plus consecutive-lowercase run) so
  // it is also filled in the locale overlays by the release repair.
  mobTooltip: {
    levelFamily: 'Level {level} {family}',
    // The one MobFamily with no guide.family.* bestiary entry (demons are
    // warlock-pet / zone encounter mobs, out of scope for the public wiki
    // bestiary generator), so it needs its own word here.
    familyDemon: 'Demon',
    hostile: 'Hostile',
    friendly: 'Friendly',
    // Elite/boss rank badge (target_rank_view.ts TargetRank), shown only when
    // the mob's template carries elite/boss. "Elite" is wordy (M16, the
    // "lite" run); "Boss" is not.
    elite: 'Elite',
    boss: 'Boss',
  },
  // The player mouseover tooltip (player_tooltip_view.ts): the classic
  // <Guild> line and the chosen specialization with its role, both slots
  // resolved client-side (the spec from its talent name, the role from the
  // shared talent role labels). Neither is wordy (no four-letter lowercase run
  // outside the tokens), so no M16 fills are needed; a locale that brackets or
  // orders them differently owns its punctuation in the overlay.
  playerTooltip: {
    guild: '<{guild}>',
    specRole: '{spec} ({role})',
  },
  // Movable target frame: the small corner toggle that unlocks the frame for
  // dragging and locks it back in place (target_frame_pos.ts + hud.ts wiring).
  // The one button swaps its accessible name with its pressed state; both values
  // are wordy (M16), filled in the five non-Latin locales in this same change.
  targetFrame: {
    // aria-label / title while LOCKED (aria-pressed=false): press to move it.
    unlock: 'Move target frame',
    // aria-label / title while UNLOCKED (aria-pressed=true): press to fix it.
    lock: 'Lock target frame',
  },
  // Movable player frame: the same MovableFrame corner toggle on #player-frame
  // (movable_frame.ts). Same shape as targetFrame above; both values are wordy
  // (M16), filled in the five non-Latin locales in this same change.
  playerFrame: {
    unlock: 'Move player frame',
    lock: 'Lock player frame',
  },
  partyFrames: {
    header: 'Party',
    section: 'Party and Raid Frames',
    // The Frames tab's one labelled subsection (options window): every
    // declarative row there tunes the party frames now. Wordy (M16):
    // non-Latin fills land in this change.
    optionsSection: 'Party Frame Options',
    unlock: 'Move party and raid frames',
    lock: 'Lock party and raid frames',
    style: 'Frame Style',
    styleAutomatic: 'Automatic',
    styleClassic: 'Classic Party Frames',
    styleRaid: 'Raid Frames',
    scale: 'Frame Scale',
    width: 'Frame Width',
    height: 'Frame Height',
    spacing: 'Frame Spacing',
    columns: 'Raid Columns',
    healthText: 'Health Text',
    healthNone: 'None',
    healthPercent: 'Percent',
    healthCurrent: 'Current',
    healthCurrentMax: 'Current / Max',
    // Fifth mode, shared with the player and target frame rows: the pair plus the
    // percent in parentheses. Wordy (M16): the five non-Latin fills land in this
    // same change.
    healthCurrentMaxPercent: 'Current / Max (Percent)',
    sort: 'Sort Players',
    sortGroup: 'Group',
    sortRole: 'Role',
    sortName: 'Name',
    showResource: 'Show Mana, Rage, and Energy',
    showAbsorbs: 'Show Absorb Shields',
    showAuras: 'Show Buffs and Debuffs',
    // Interface toggle for the pet health sliver on a party member's row. Kept
    // NON-WORDY (no run of four+ lowercase) so an English-filled non-Latin locale
    // does not trip the M16 untranslated-leak guard.
    showPets: 'Show Pets',
    // The sliver's accessible name, the only way a screen-reader user gets the pet's
    // health (the sliver itself is a bar with no visible text), so it has to say WHAT
    // it is, not just carry the numbers: "{name} 65%" alone named neither the pet nor
    // the health. {name} is the pet's name, {pct} its health percent. Wordy (M16), so
    // the five non-Latin fills land in this same change.
    petHealth: 'Pet {name}, {pct} health',
    showSelf: 'Show Your Frame',
  },
  // Interface panel row: snap both movable unit frames back to their stock
  // spots (the button reuses chatWindow.resetAction). Wordy (M16): the five
  // non-Latin fills land in this same change.
  frameReset: {
    label: 'Reset Frame Positions',
  },
  // Interface panel (Combat tab) row above Auto-Attack on Ability Use: one press
  // loosens every movable HUD frame (action bars, cast bar, menu rail, minimap,
  // unit and pet frames) so they can be dragged and scaled, and the button
  // relabels itself to the lock action while they are loose. `unlockFrame` /
  // `lockFrame` name each frame's own corner button, `resizeFrame` its SE grip.
  // `resizeFrame` names an action rather than a gesture because the grip is a
  // real button driven by pointer drag AND arrow keys, so a screen reader must
  // not be told to drag something a keyboard player operates with arrows.
  // All wordy (M16), so the five non-Latin fills land in this same change.
  interfaceUnlock: {
    combineTrackers: 'Combine Tracker Frames',
    combineAuras: 'Combine Aura Frames',
    label: 'Edit Frames',
    unlock: 'Unlock interface',
    lock: 'Lock interface',
    // The floating button that appears while the interface is unlocked, so
    // finishing an arrangement does not mean reopening the options menu.
    lockAll: 'Lock Interface',
    // The two guidance notes under the Unlock Interface option row: what shows
    // while editing (and where extra bars come from), and that the game is
    // deliberately inert for the duration.
    barsNote:
      'Only the action bars you have turned on appear while editing. To place more bars, add them with the plus and minus buttons on the main action bar first.',
    frozenNote:
      'While editing, the interface and camera are frozen: buttons and frames are still pictures to arrange, and clicks will not reach the game world.',
    unlockFrame: 'Unlock this frame',
    lockFrame: 'Lock this frame',
    resizeFrame: 'Resize this frame',
    // Name chips shown on each unlocked frame. Only the frames with no existing
    // name key mint one here (the unit frames reuse their aria labels, the
    // buff/debuff rows the target-aura tab names, the cast bar its own aria).
    // Action Bar / Minimap / Stance Bar are wordy (M16), so their five
    // non-Latin fills land in this same change; Menu / XP Bar / Chat are not.
    frameNames: {
      trackerGroup: 'Trackers',
      auraGroup: 'Aura trackers',
      actionBar1: 'Action Bar',
      actionBar2: 'Action Bar 2',
      actionBar3: 'Action Bar 3',
      steamWishlist: 'Wishlist Reminder',
      menu: 'Menu',
      minimap: 'Minimap',
      stanceBar: 'Stance Bar',
      // The Balgath quest tool's bar, named for the item so a player who has never
      // taken the quest can still tell what the placeholder in the editor belongs to.
      shardpikeBar: 'Shardpike Bar',
      xpBar: 'XP Bar',
      chat: 'Chat',
      actionBarGroup: 'Action Bars',
      // The unit frames chip plain functional names rather than their lore
      // aria labels (Your Hero / Your Mark / Your Band), which read as riddles
      // in an arrangement mode.
      playerFrame: 'Player',
      playerResource: 'Resource Bar',
      targetFrame: 'Target',
      partyFrames: 'Party',
      // The auto-attack swing timer (#swingbar), hidden outside combat like
      // the cast bar, so its chip is what names the placeholder.
      swingBar: 'Auto Attack',
      // The multi-target dot tracker (#target-dots), hidden while the player has
      // no debuffs out, so its chip is what names the placeholder. Wordy (M16):
      // the five non-Latin fills land in this same change.
      targetDots: 'Target Dots',
      // The right-stack trackers, movable frames since the 0.42 round. All
      // wordy (M16): their five non-Latin fills land in the same change. The
      // MECHANIC frames reuse the mechanic's own in-game name instead of a
      // minted row (interface_unlock_core.ts frameRowLabelKey): the devotion
      // medallion hudChrome.paladin.devotion, the doom meter
      // hudChrome.warlock.doomLabel (Condemnation), the proc overlay its
      // active spec's meter or ability name.
      questTracker: 'Quest Tracker',
      reliquaryTracker: 'Reliquary Tracker',
      // The pet ACTION bar (#petbar); the pet unit frame reuses its aria key.
      petBar: 'Pet Bar',
      // The spell-proc overlay's FALLBACK name, for a character whose spec
      // never lights it (an affliction warlock's placeholder); lit specs chip
      // their mechanic's name instead (frameRowLabelKey above). The frost
      // mage's Icicle bank has no existing name key anywhere, so its row is
      // minted here. Both wordy (M16): non-Latin fills in this change, and
      // the tabbed combat meter (#meters-window) likewise.
      procOverlay: 'Spell Procs',
      procOverlayFrost: 'Icicles',
      damageMeter: 'Damage Meter',
      // The remaining right-stack trackers and the off-hand swing timer.
      // The three trackers are wordy (M16, fills in this change); Off Hand
      // is not (no four-letter lowercase run).
      deedTracker: 'Deed Tracker',
      delveTracker: 'Delve Tracker',
      riftTracker: 'Rift Tracker',
      // The dungeon objectives tracker (#dungeon-tracker): the frame chip and
      // the tracker's own accessible name. Wordy (M16, fills in this change).
      dungeonTracker: 'Dungeon Tracker',
      swingBarOffhand: 'Off Hand',
      // The mouseover unit tooltip's movable seat (#unit-tooltip-anchor), an
      // invisible box in play, so its chip is what names the placeholder.
      // Wordy (M16): the five non-Latin fills land in this same change.
      unitTooltip: 'Tooltip',
    },
    // The frames settings dropdown beside the floating Lock Interface button:
    // a show/hide sub-menu plus the frame-behavior toggles that used to live
    // in the options window. All wordy (M16): the five non-Latin fills land in
    // this same change.
    framesMenu: 'Frames Settings',
    framesMenuTitle:
      'Show or hide individual frames. An unticked frame stays hidden until you tick it again or reset to defaults.',
    showHideFrames: 'Show or Hide Frames',
    // The aura-row direction toggles in that dropdown (buffsLeftToRight /
    // debuffsLeftToRight): ticked reads left to right, unticked keeps the
    // stock right-to-left growth. Wordy (M16): non-Latin fills in this change.
    buffsLeftToRight: 'Buffs left to right',
    debuffsLeftToRight: 'Debuffs left to right',
    // lockPlayerFrameToActionBar: the frame glues to the top of the action
    // bars and stops being individually movable. Wordy (M16): non-Latin
    // fills land in this change.
    lockPlayerFrameToBar: 'Lock Player Frame to Action Bar',
    // Orientation flips + the per-frame size reset (all wordy, M16:
    // non-Latin fills land in this change). actionBarsVertical is the ONE
    // combined-shape toggle; the numbered three are the per-bar rows shown
    // while the bars are split.
    actionBarsVertical: 'Vertical Action Bars',
    actionBar1Vertical: 'Vertical Action Bar',
    actionBar2Vertical: 'Vertical Action Bar 2',
    actionBar3Vertical: 'Vertical Action Bar 3',
    menuRailHorizontal: 'Horizontal Menu',
    snapToGrid: 'Snap to Grid',
    previewMemberName: '{className} {number}',
    resetFrameSize: 'Reset size',
    // The per-frame accessible name for that button ({name} is the frame name).
    resetFrameSizeFor: 'Reset size for {name}',
    // The sample spell name on the edit mode's filled cast-bar preview.
    previewSpell: 'Example Spell',
  },
  // The export/import rows (Frames tab: the frame layout; General tab: every
  // setting family). All wordy (M16): the five non-Latin fills land in this
  // same change.
  transfer: {
    frameLayout: 'Frame Layout',
    allSettings: 'All Settings',
    exportAction: 'Export',
    importAction: 'Import',
    copy: 'Copy',
    copied: 'Copied to clipboard.',
    copyFailed: 'Copy failed. Select the code and copy it yourself.',
    applyReload: 'Apply and Reload',
    pastePlaceholder: 'Paste an exported code here.',
    invalid: 'That is not a valid export code.',
    wrongKind: 'That code is a different export type.',
  },
  // The Key Bindings panel's hotkey-setup export/import row (the key-code map
  // of the current character, keybind_transfer_core.ts). Reuses transfer.* for
  // the shared button and status strings. All wordy (M16): the five non-Latin
  // fills land in this same change.
  keybindTransfer: {
    setup: 'Hotkey Setup',
    // Import applies live (no reload), unlike the settings code's Apply and Reload.
    apply: 'Apply',
    imported: 'Hotkey setup imported.',
    wrongKind: 'That code is a settings export, not a hotkey setup.',
  },
  // The Key Bindings panel's keyboard-layout converter
  // (keybind_layout_convert_rows.ts over keyboard_layout_convert_core.ts):
  // moves every hotkey to the key that prints the same character on another
  // layout. QWERTY, QWERTZ, AZERTY, Dvorak and Colemak are layout names; the
  // wordy rows (M16) get their five non-Latin fills in this same change.
  keybindLayout: {
    title: 'Keyboard Layout',
    open: 'Convert',
    from: 'Hotkeys made for',
    to: 'Convert to',
    // The six move and turn actions (the WASD and QE keys); every other hotkey converts.
    keepMovement: 'Keep movement keys in place',
    // Shown when the last conversion kept movement in place: those keys are
    // still on their earlier positions, so they stay put again.
    keepMovementLocked:
      'Movement keys stayed in place last time, so they stay in place again. Reset to Defaults to start over.',
    help: 'Each hotkey moves to the key that prints the same character on the new layout. The number row stays where it is. Key names in this list are QWERTY positions; the keyboard overview shows your own layout.',
    // {count} is how many hotkeys land on a different key.
    moves: 'Hotkeys that will move: {count}',
    noChange: 'No hotkeys change between these layouts.',
    apply: 'Convert Hotkeys',
    // {from} and {to} are layout names from layouts.* below.
    converted: 'Hotkeys converted from {from} to {to}.',
    layouts: {
      qwertyUs: 'QWERTY (US)',
      qwertyUk: 'QWERTY (UK)',
      qwertzDe: 'QWERTZ (German)',
      qwertzCh: 'QWERTZ (Swiss)',
      azertyFr: 'AZERTY (French)',
      azertyBe: 'AZERTY (Belgian)',
      qwertyEs: 'QWERTY (Spanish)',
      qwertyIt: 'QWERTY (Italian)',
      qwertyNordic: 'QWERTY (Swedish, Finnish)',
      qwertyDa: 'QWERTY (Danish)',
      qwertyNo: 'QWERTY (Norwegian)',
      qwertyBr: 'QWERTY (Brazilian ABNT2)',
      qwertyPt: 'QWERTY (Portuguese)',
      qwertyTr: 'QWERTY (Turkish)',
      dvorak: 'Dvorak',
      colemak: 'Colemak',
    },
  },
  // The Key Bindings panel's keyboard overview (src/ui/keyboard_map.ts): a live
  // keyboard with every key in use coloured by category and captioned with its
  // action, shown one modifier layer at a time. The layer names (Ctrl, Alt) are
  // the key legends themselves and stay identical across locales; the wordy
  // rows (M16) get their five non-Latin fills in this same change.
  keyboardMap: {
    title: 'Keyboard Overview',
    hint: 'Keys in use are coloured by category. Hover or focus a key to see everything bound to it.',
    hintInteractive:
      'Keys in use are coloured by category. Click a key to change what it does; hover or focus one to see everything bound to it.',
    // The header button that opens the overview in its own movable window,
    // and that window's close control.
    popOut: 'Pop Out',
    close: 'Close keyboard overview',
    // Status lines while rebinding through a key: {action} is the binding's
    // action name, {key} the key label just pressed or clicked.
    pressKey: 'Press a key for {action}. Esc cancels.',
    boundTo: 'Bound {action} to {key}.',
    // The key refused by Keybinds.bind (Escape, the camera mouse buttons).
    notBindable: 'That key cannot be bound.',
    assignHint: 'Choose an action to bind to {key}.',
    assignPlaceholder: 'Assign an action to {key}',
    layerGroup: 'Modifier layer',
    // The keyboard size switch: a browser cannot detect the physical board, so
    // the player picks. 75% and 60% are the usual names for those sizes and
    // stay identical across locales.
    formGroup: 'Keyboard size',
    formFull: 'Full size',
    formTkl: 'Tenkeyless',
    form75: '75%',
    form60: '60%',
    // Bindings on keys the chosen size does not draw, listed under the board.
    notOnLayout: 'Not on this keyboard: {bindings}',
    // The legend choice, offered only when the browser reports an OS layout
    // other than QWERTY (Colemak, Dvorak, AZERTY...): that layout's characters
    // or the QWERTY caps physically on most boards. QWERTY is a name and stays
    // identical across locales.
    legendGroup: 'Key labels',
    legendLayout: 'Your layout',
    legendQwerty: 'QWERTY',
    layerNone: 'No modifier',
    layerShift: 'Shift',
    layerCtrl: 'Ctrl',
    layerAlt: 'Alt',
    // The hovered key's detail line: {key} is the keycap legend, {bindings} the
    // separator-joined list of "combo: action" pairs (or the unbound row).
    keyDetail: '{key}: {bindings}',
    separator: ', ',
    // One binding in a list: the (modified) key and the action it drives.
    bindingLine: '{key}: {action}',
    // An entry of the assign picker: the action's category and name.
    assignOption: '{category}: {action}',
    // Legend entry for the dot on a key that also carries bindings in other layers.
    otherLayers: 'Also bound with a modifier',
  },
  // The Game Menu's Import / Export sub-panel: the FULL preference set as one
  // text code (settings_transfer_core.ts kind 'full'). Reuses transfer.*
  // for the shared button and status strings. All wordy (M16): the five
  // non-Latin fills land in this same change.
  fullTransfer: {
    menu: 'Import / Export',
    title: 'Import / Export Settings',
    fullSettings: 'Full Settings',
    intro:
      'Export every saved preference on this device as one code, and paste it on another device or browser to import it: graphics, audio, interface, theme, frame layout, key bindings for every character, controller and cross hotbar bindings, chat, window filters, language, and dismissed hints.',
    excluded:
      'Never included: your login, account, wallet, or purchase data. Action bar layouts are saved to your account and travel with it.',
  },
  // Item tooltip: the minimum character level needed to equip a piece (classic
  // "Requires Level N"). Shown red when the viewer is below it. {level} runs
  // through formatNumber.
  // The Rift Forge window (src/ui/hud/rift_forge/): the Riftwright's
  // upgrade / socket service on Riftbound bands. The tier, upgrade
  // and socket labels reuse itemTooltip.rift* below; the reason.* rows map the
  // sim's structured riftForgeResult reasons (src/sim/rift/progression.ts).
  riftForge: {
    title: 'Rift Forge',
    subtitle: 'Riftbound bands',
    currency: '{name}: {count}',
    empty: 'No Riftbound band in your bags. A ranked Rift first clear mints one.',
    wornHint: 'Worn. Unequip it to forge.',
    upgradeBtn: 'Upgrade to item level {level} ({cost} essence)',
    upgradeMax: 'Fully upgraded',
    gemPickAria: 'Gem to socket',
    // A gem in the socket picker: its name and the rating line its colour
    // grants (itemUi.tooltip.stat), never concatenated.
    gemOption: '{name} ({bonus})',
    // Sockets are replaceable (rift/progression.ts socketRiftGem): on a full
    // band the next gem destroys the oldest, and the hint names it first.
    socketReplaceHint: 'Sockets full: the next gem replaces the oldest, {gem}.',
    socketBtn: 'Socket',
    socketsNone: 'no gems',
    noGems: 'No Rift gems in your bags',
    refused: 'The forge refused. Stand at the Riftwright and try again.',
    reason: {
      notFound: 'That band is not in your bags.',
      notRiftGear: 'Only a Riftbound band can be forged.',
      maxUpgrade: 'That band is fully upgraded.',
      insufficientEssence: 'Not enough Rift Essence.',
      invalidGem: 'You have no such Rift gem.',
      dead: "You can't do that while dead.",
      tooFar: 'You are too far from the Rift Forge.',
    },
    done: {
      upgrade: 'Upgraded {name}.',
      socket: 'Socketed a gem into {name}.',
      // The same success on a full band: the oldest gem was destroyed.
      socketReplaced: 'Socketed a gem into {name}; {gem} was destroyed.',
    },
  },
  lootQuality: {
    ordinary: 'Ordinary',
    superior: 'Superior',
    exceptional: 'Exceptional',
    magnificent: 'Magnificent',
    transcendent: 'Transcendent',
    itemName: '{item}, {quality}',
    tooltip: '{quality}: +{levels} item levels. Retained through upgrades.',
  },
  itemTooltip: {
    requiresLevel: 'Requires Level {level}',
    riftTier: '{tier}-rank Rift item',
    riftUpgrade: 'Rift upgrade {level}/{max}',
    riftSockets: 'Rift gems {used}/{total}',
    // On a Rift gem's own tooltip, above the rating line its colour grants
    // once socketed (src/ui/rift_band_tooltip.ts).
    riftGemSocket: 'Socket bonus for a Riftbound band',
    // The enchant-attributed sibling of itemUi.tooltip.stat, rendered on the
    // share of a per-copy bonus stat that an applied enchant granted
    // (item_instance_tooltip.ts instanceBonusStatLines). It replaced the old
    // standalone "Enchanted" badge, so the tooltip names WHICH bonus the
    // enchant paid for instead of only that one exists. Its own key with its
    // own fills: the suffix is never concatenated onto the plain stat line.
    statEnchanted: '+{value} {stat} (Enchanted)',
    // The safety net behind statEnchanted: attribution can only speak through a
    // bonus stat line, so a copy whose enchant grants no readable line (an
    // enchant id this client's ENCHANTS table does not know, e.g. mid-rollout
    // against a newer server, or a payload carrying the marker without
    // rolled.stats) would otherwise say nothing at all about being enchanted,
    // while its bag corner still paints the enchant glyph. Rendered ONLY in
    // that case, never beside an attributed line.
    enchantedFallback: 'Enchanted',
    // The bind-on-pickup party trade window line, rendered under the
    // Soulbound line it qualifies (item_instance_tooltip.ts
    // instancePartyTradeLine). {time} is the already-localized remaining
    // span from durationText. States the limit (equip ends it) per the
    // tooltip-writing rule: it is the one trigger a player can regret.
    partyTradeWindow:
      'You may trade this item to players who shared its drop for the next {time}. Equipping it ends the trade window.',
    // Phase 14, the Perfecting badges (item_instance_tooltip.ts
    // instanceBadgeLines): the Perfected stamp as its own gold line (the
    // owner's paperdoll and bag surfaces; the peer inspect card never
    // receives the field), and the head-started rank line on the owner's
    // full-payload surfaces. {rank}/{ranks} interpolate from the payload and
    // the sim's PERFECTING_RANKS, never literals in copy.
    perfectedBadge: 'Perfected',
    perfectingRank: 'Perfecting: rank {rank} of {ranks}',
    // Tracked epic/legendary copy provenance (item_history_view.ts): the
    // origin line keyed by the record's source (a kill, a quest reward, or
    // anything else), rendered by the right-click Item history dialog.
    // Owner-only: peers never receive the fields, and the item ID itself
    // is never shown to a player.
    lootedBy: 'Looted by {name} on {date}',
    questRewardTo: 'Quest reward to {name} on {date}',
    obtainedBy: 'Obtained by {name} on {date}',
    // Per-unit material provenance (item_instance_tooltip.ts
    // materialSourceLines over the pure material_sources_view.ts model): one
    // line per recorded descriptor, stating the surviving unit count first so a
    // long list scans down its numbers. {count} is a formatted number and
    // {name} is a historic display-name SNAPSHOT carried on the stack, never a
    // live profile read.
    //
    // Four keys rather than a line plus a suffix, because the premium signature
    // and the gatherer are independent facts and each combination is a
    // different sentence: a recorded gatherer never implies the signature's
    // crafting benefit, and legacy signed stock has no recorded gatherer at all,
    // so it says so plainly and names the signer AS the signer instead of
    // inventing an attribution for units nobody recorded.
    materialSourceGatherer: '{count} × Collected by {name}',
    // A World PvP trophy skull stack's provenance row: {name} is the victim.
    trophySkullSource: '{count} × Taken from {name}',
    materialSourceGathererSigned: '{count} × Collected by {name}, signed by {signer}',
    materialSourceUnrecorded: '{count} × No gatherer recorded',
    materialSourceUnrecordedSigned: '{count} × No gatherer recorded, signed by {name}',
    materialSourceMore: '+{sources} more sources, {units} units',
  },
  // Full material-source details dialog. The picker quantities are exact units
  // from one captured descriptor key; the command revalidates the captured
  // selection before changing the inventory.
  materialSources: {
    detailsTitle: 'Sources for {item}',
    pickerTitle: 'Choose sources from {item}',
    close: 'Close material sources',
    view: 'Sources',
    choose: 'Sources',
    viewAria: 'View all material sources for {item}',
    chooseAria: 'Choose material sources to move for {item}',
    cancel: 'Cancel',
    confirm: 'Move selected units',
    listAria: 'Material source list',
    total: '{units} units in this stack',
    row: '{count} units: {source}',
    gatherer: 'Collected by {name}',
    gathererSigned: 'Collected by {name}, signed by {signer}',
    unrecorded: 'No gatherer recorded',
    unrecordedSigned: 'No gatherer recorded, signed by {name}',
    quantityAria: 'Units from {source}, up to {count}',
    decreaseAria: 'Decrease units from {source}',
    increaseAria: 'Increase units from {source}',
    // The bag-stack step buttons beside each row's +/- pair ({count} is the
    // stack size, twenty for every material today).
    decreaseByAria: 'Decrease units from {source} by {count}',
    increaseByAria: 'Increase units from {source} by {count}',
    // The picker's one-press whole-stack move (every row to its full count,
    // then the same confirm as "Move selected units").
    moveAll: 'Move all units',
    // Second summary line when the destination's live ceiling (the vault's
    // per-material headroom) is below the stack; the rows cap their total at it.
    fits: 'Up to {units} fit right now',
  },
  // Purpose hints for the eight enchanting materials
  // (src/ui/hud/professions/material_hint_view.ts), keyed by item id there. Each says what the
  // material is for and which gear disenchants into it, so a junk-kind reagent
  // stops being an unexplained stack in the bags. The sources track the sim's
  // own routing: DISENCHANT_MATERIAL_BY_QUALITY for the three arcane tiers,
  // ARMOR_SECONDARY_BY_TYPE / TIMBER_WEAPON_TYPES for the five resonants.
  materialHint: {
    // One key shared by all nine fine grades: the sentence is true of every
    // one of them, and nine copies would be nine chances to drift.
    fineGrade:
      'Fine grade. Gathered from a full-tier vein with a tool ranked above the material, and counts as the ordinary version wherever one is required.',
    // One key shared by every raw fishing catch (RAW_COOKING_CATCH_IDS): cooking
    // reagents only; never edible raw. Painted via createTooltipLine, not the
    // materialHintLine HTML-string path.
    // One key shared by the twelve farm fine twins (content/farm_crops.ts
    // fineProduceItemId), the farming counterpart of fineGrade above. Written
    // from the live mechanic (src/sim/professions/farming.ts harvest roll:
    // FARM_FINE_CHANCE_BASE plus the skill scale, and the charged Artisan's
    // Eye bump). The second sentence is the rule stated beside fine_vale_wheat
    // in content/items.ts: no substitution in either direction, unlike the
    // node grades.
    fineFarmGrade:
      "Fine grade. Some picks of a harvest come up fine, more often at higher Farming skill or with a charged Artisan's Eye. Ordinary produce never counts where the fine grade is required.",
    cookingCatch: 'Cooking ingredient. Must be cooked before eating.',
    // Profession affinity for honest materials (material_profession_hint_view.ts).
    // {crafts} is a locale-aware conjunction list of localized craft names
    // (Intl.ListFormat), e.g. "Leatherworking" or "Alchemy, Cooking, and Tailoring".
    // Kind stays junk internally; the kind line already reads Material, and this
    // line names which craft(s) consume the stack when an item can serve more
    // than one role (WoW Crafting Reagent + multi-profession materials pattern).
    usedBy: 'Used by {crafts}.',
    arcaneDust: 'Crafting reagent. Disenchanted from common and uncommon gear.',
    arcaneEssence: 'Crafting reagent. Disenchanted from rare gear.',
    arcaneShard: 'Enchanting reagent. Disenchanted from epic and legendary gear.',
    resonantThread: 'Enchanting reagent. Disenchanted from rare and better cloth armor.',
    resonantHide: 'Enchanting reagent. Disenchanted from rare and better leather armor.',
    resonantLinks: 'Enchanting reagent. Disenchanted from rare and better mail armor.',
    resonantSteel: 'Enchanting reagent. Disenchanted from rare and better melee weapons.',
    resonantTimber:
      'Enchanting reagent. Disenchanted from rare and better staves, wands, bows, and crossbows.',
    // One key shared by the nine Masterwrought skill-75 intermediates (Phase
    // 07): a craft-free lead like fineGrade's, so the Used-by line still
    // names the consuming craft once the apex recipes land.
    masterwroughtIntermediate: 'Masterwrought crafting component.',
    // The Quickening Catalyst states its own craft limit (the tooltip rule:
    // never hide a limit); the Used-by line lists the nine consuming crafts.
    quickeningCatalyst: 'Crafting catalyst. An alchemist can craft only one each day.',
    // The crafted farm supply (Phase 6): kind junk with no use arm, consumed
    // by plant_crop as the yield knob, so the tooltip purpose line is the one
    // in-game place that says what it is for.
    // Written from the live mechanic (src/sim/professions/farming.ts): spent
    // at plant time via the knob payload, one yield roll at harvest, and a
    // withered plot never reaches the resolver, so the tonic is forfeited
    // with the crop. Magnitude stays qualitative on purpose: the chance and
    // pick constants are maintainer-provisional (flagged at their rows).
    growthTonic:
      'Farming supply. Spent when you plant a crop for a chance of a slightly larger ' +
      'harvest. If the crop withers, the tonic is lost with it.',
    // The Deed of Making (masterwrought Phase 13): written from the live
    // mechanic (perfecting.ts resolvePerfectingAttempt consumes exactly one
    // at the PROMOTION, the step after Perfecting completes: it stamps an
    // already-Perfected copy legendary under a chosen name; no Perfecting
    // rank attempt touches it).
    deedOfMaking:
      'Inscription writ. Consumed to raise a Perfected Masterwrought work ' +
      'to legendary and give it a name.',
    // Wyrmfall Core (masterwrought Phase 14): the faucet line, written from
    // the live income module (src/sim/professions/masterwrought_materials.ts
    // and content/heroic_vendor.ts). The numbers are pinned against the
    // module's own constants in tests/material_hint_view.test.ts, so a
    // faucet retune fails there instead of shipping a stale sentence.
    // Trigger wording is part of the pin (tests/material_hint_view.test.ts):
    // the rift arm pays on the day's first WINNING A or S clear of the shared
    // race, whatever earlier losses (a losing clear forfeits the cores,
    // masterwrought_materials.ts); the boss gate is per (dungeon,
    // difficulty), and only the raid has two eligible difficulties (dungeon
    // bosses pay on heroic alone), so the two sources are stated apart.
    // One sentence per source (the tooltip standard); the rolled boss count
    // goes to EVERY participant (never a shared drop), and the rift pair is
    // mapped to its rank.
    wyrmfallCore:
      'Masterwrought crafting catalyst. The raid final boss drops 1 to 3 to ' +
      'each player once per day on each difficulty. Heroic dungeon final ' +
      'bosses each drop 1 to 3 to each player once per day. Your first A or S ' +
      'rank Rift race win of the day grants 1 at A rank or 2 at S rank. The ' +
      'Heroic Quartermaster sells one for Heroic Marks.',
    // The adopted trophies (masterwrought Phase 11l, per-item leads authored
    // at Phase 18 on the reopened rejection row). Every lead is CRAFT-FREE
    // like arcaneDust's, so it never supersedes the Used-by line that names
    // the consuming craft (material_profession_hint_view's explicit
    // craft-naming allowlist); what each one adds instead is the FAUCET, the
    // one thing a Used-by line cannot say, written from the live mob loot
    // tables the way wyrmfallCore is written from its income module. The
    // wordings are pinned against those tables in
    // tests/material_hint_view.test.ts, so a retuned drop chance reds there
    // instead of shipping a stale sentence: "always" and "every time" mean a
    // chance of 1, "about half the time" the 0.5 band, and the softer
    // qualifiers their own live rows.
    mudfinScale:
      'Crafting reagent. Mudfin Skulkers drop it about half the time, the ' +
      'deeper marsh fish a little less often, and the named terrors of those ' +
      'waters always.',
    crackedWyrmScale:
      'Crafting reagent. Sanctum Scaleguards drop it about half the time, ' +
      'and nothing else in the world carries one.',
    crackedOgreTusk:
      'Crafting reagent. Brutok Skullsmasher carries one every time he ' +
      'falls, and he is its only source.',
    tallowCandle:
      'Crafting reagent. Deeprock diggers drop it more often than not and ' +
      'Gravecaller cultists now and then, while the named leaders of both ' +
      'always carry one.',
    banditBandana:
      'Crafting reagent. Bandits drop it about half the time, and their ' +
      'named leaders always carry one.',
    oldCragmawsPelt:
      'Crafting reagent. Old Cragmaw yields one every time he falls, and no ' +
      'other beast carries it.',
    emberwingCinderscale:
      'Crafting reagent. Voskar the Emberwing yields one every time he ' +
      'falls, and no other beast carries it.',
  },
  discord: {
    title: 'Discord',
    panelTitle: 'World of ClaudeCraft',
    open: 'Discord',
    close: 'Close',
    keybind: 'Discord Panel',
    disabled: 'Discord integration is not available right now.',
    // The options-window account row (accounts.discord_queue_pings): whether
    // the official bot direct-messages the player when their battleground or
    // arena queue pops. Opt-in, and it needs a linked Discord account, which
    // the label says so an unlinked player knows why the toggle does nothing.
    queuePingsLabel:
      'Send me a Discord direct message when my battleground or arena queue pops (needs a linked Discord account)',
    // Status-rung display names (the ladder lives in src/sim/discord_tier.ts).
    tiers: {
      none: 'Unranked',
      initiate: 'Initiate',
      squire: 'Squire',
      footman: 'Footman',
      knight: 'Knight',
      champion: 'Champion',
      warlord: 'Warlord',
      legend: 'Legend',
      mythic: 'Mythic',
    },
    loginCta: 'Continue with Discord',
    orEmail: 'or use email',
    cta: {
      title: 'Link your Discord to earn points and rank up',
      stats: '{online} online · {total} members in the server',
      statsLoading: 'Join the community and earn rewards',
      button: 'Link in one click',
      dismiss: 'Dismiss',
    },
    link: {
      cta: 'Link Discord',
      relink: 'Relink Discord',
      connecting: 'Opening Discord...',
      benefits:
        'Link your Discord to earn points from play and community activity, and climb the status tiers.',
      error: 'Could not link Discord. Please try again.',
      success: 'Discord linked.',
      // Secondary action next to the link CTA: open the plain community invite
      // without linking an account. This is the single Discord entry point in
      // the game HUD (the corner community tray's separate invite link was
      // removed as a duplicate), so an unlinked player still needs one click
      // to just join the server.
      joinServer: 'Just join the Discord server',
    },
    // First-time Discord login chooser (create a new account vs link an existing one).
    choice: {
      title: 'Continue with Discord',
      intro: 'Create a new account, or link your Discord to one you already have.',
      greeting: 'Welcome, {name}!',
      createCta: 'Create a new account',
      haveAccount: 'Already have an account?',
      linkCta: 'Link an existing account',
      linkSubmit: 'Link account',
      error: 'Could not continue. Please try again.',
      expired: 'That Discord sign-in expired. Please sign in with Discord again.',
    },
    // Unlinking a Discord-provisioned account: set a password first so it stays
    // reachable (the username is fixed and shown read-only).
    keep: {
      title: 'Set a password',
      body: 'Your account signs in with Discord. Set a password so you can still log in with your username after unlinking.',
      usernameLabel: 'Your username',
      confirmLabel: 'Confirm password',
      submit: 'Set password and unlink',
      cancel: 'Cancel',
      mismatch: 'Passwords do not match.',
      tooShort: 'Password must be at least 6 characters.',
    },
    linkedAs: 'Linked as {name}',
    linkedTitle: 'Discord: {name}',
    viewCharacter: 'View {name}',
    viewProfile: "Open this character's public profile",
    unlink: 'Unlink',
    visit: 'Visit Discord',
    unlinkConfirm: 'Unlink your Discord account from this game account?',
    statusLabel: 'Status',
    rank: 'Rank',
    points: 'Points',
    lifetime: 'Lifetime',
    toNext: '{points} to next rank',
    maxRank: 'Top rank reached',
    tiersTitle: 'Status Tiers',
    tierLocked: 'Locked',
    tierCurrent: 'Current',
    earnTitle: 'How to earn points',
    earnBody:
      'Earn points from time played in game and from staying active in the Discord. Points raise your status tier.',
    memberSince: 'Member since',
    memberSinceDays: '{days}d in the Discord',
    roleTag: {
      levyst: 'Levy St',
      coredevs: 'Core Dev',
      devs: 'Dev',
      seniormods: 'Sentinel',
      mods: 'Mod',
      juniormods: 'Observer',
      artists: 'Artist',
      contentcreator: 'Content Creator',
      legend: 'LEGEND',
      shill: 'SHILL',
    },
    // Chat anti-impersonation disclosure: the hover/aria text on the colored
    // [Role] tag beside a staff member's chat name (wordy, M16: the five
    // non-Latin fills land in this same change).
    roleTagChatTitle: 'Verified server role: {role}',
    guildMember: 'Verified member',
    notMember: 'Not in the server yet',
    joinCta: 'Join the Discord',
    online: '{count} online',
    community: 'Community',
    rewards: 'Rewards',
    voice: {
      title: 'Voice',
      channel: 'In {channel}',
      empty: 'No one is in voice right now.',
      speaking: 'Speaking',
      muted: 'Muted',
      join: 'Join voice',
      connect: 'Connect to voice channel',
    },
    swag: {
      title: 'Swag',
      claim: 'Claim',
      claimed: 'Claimed',
      locked: 'Locked',
      free: 'Free',
      cost: '{points} pts',
      needTier: 'Reach a higher rank to claim this.',
      needPoints: 'Not enough points.',
      claimError: 'Could not claim that reward. Please try again.',
      claimedToast: 'Claimed: {name}',
      // Swag item display names (catalog ids in src/sim/discord_tier.ts).
      titleDiscordian: 'Title: Discordian',
      titleSquire: 'Title: Squire of the Realm',
      chromaBlurple: 'Blurple Mech Chroma',
      titleChampion: 'Title: Champion of Claudemoon',
      swagStickers: 'Sticker Pack (shipped)',
      swagTee: 'T-Shirt (shipped)',
    },
    // "!" community commands: an interactive chat dropdown that broadcasts in-game
    // and cross-posts to Discord (looking-for-group, trade, recruiting, events).
    relay: {
      tooFast: 'You are posting too fast. Wait a moment and try again.',
      lfg: {
        label: 'Looking for Group',
        hint: 'Find players for a dungeon or quest',
      },
      wts: {
        label: 'Want to Sell',
        hint: 'Advertise an item or service for sale',
      },
      wtb: { label: 'Want to Buy', hint: 'Request an item you want to buy' },
      recruit: {
        label: 'Guild Recruiting',
        hint: 'Recruit players for your guild',
      },
      event: {
        label: 'Event / Raid',
        hint: 'Announce a raid, meetup or event',
      },
      help: { label: 'Need Help', hint: 'Ask the community for help' },
    },
  },
  // Developer badge: a cosmetic honor for contributors by landed-commit count
  // (the ladder lives in src/sim/dev_tier.ts; the data is sourced from a verified
  // GitHub-OAuth link plus the repo's contributor stats). Shown on the player
  // card, the overhead nameplate, and the inspect screen.
  devBadge: {
    title: 'Developer',
    // Tier display names (the ladder lives in src/sim/dev_tier.ts).
    tiers: {
      tinkerer: 'Tinkerer',
      artificer: 'Artificer',
      runesmith: 'Runesmith',
      architect: 'Architect',
      worldwright: 'Worldwright',
    },
    // Flavor lines per rung (shown on the inspect screen and the player card).
    // Rungs count MERGED pull requests, not raw commits: it is the unit that
    // resists commit-spamming a single reviewed contribution.
    flavors: {
      tinkerer: 'Your first pull request landed in the realm.',
      artificer: 'Five pull requests in, and the world bends to your code.',
      runesmith: 'Fifteen pull requests forged into the running game.',
      architect: 'An architect of the realm: 30 pull requests merged.',
      worldwright: 'A wright of worlds: 70 pull requests shape the game.',
    },
    // Nameplate badge tooltip + inspect/card readouts.
    badgeTitle: 'Developer: {tier}',
    prsLanded: '{count} pull requests merged',
    contributor: 'Open-source contributor',
    // GitHub link control (mirrors the wallet link beside it on character select).
    link: {
      cta: 'Link GitHub',
      relink: 'Relink GitHub',
      benefits:
        'Link your GitHub to earn a developer badge for the pull requests you have had merged into the open-source repo.',
      error: 'Could not link GitHub. Please try again.',
    },
    linkedAs: 'Linked as {login}',
    unlink: 'Unlink GitHub',
  },
  // Steam account link (the deeds achievement mirror), the stacked card beside
  // the GitHub one on character select. Renders only when the server's
  // /api/status advert says the Steam surface is lit; linking itself is
  // desktop-app only (the shell mints the session ticket), web shows status +
  // Unlink. Linking is never a sign-in method.
  steam: {
    title: 'Steam',
    link: 'Link Steam',
    unlink: 'Unlink Steam',
    linked: 'Linked to Steam account {id}',
    benefits:
      'Link your Steam account from the desktop app to mirror the deeds you earn into Steam achievements.',
    noTicket: 'Steam did not provide a link ticket. Start Steam, then try again.',
    // The always-on wishlist reminder (src/ui/steam_wishlist.ts), a plain
    // outbound store link with none of the account-link plumbing above it.
    // `wishlist` is the chip label; `wishlistAria` is its accessible name and
    // tooltip. It OPENS WITH the visible label on purpose: an accessible name
    // that does not contain the visible text fails WCAG 2.5.3 (Label in Name)
    // for speech input, and the mobile pill's short caption is inside it too.
    wishlist: 'Wishlist on Steam',
    wishlistAria: 'Wishlist on Steam: open the World of ClaudeCraft store page',
    // The mobile More-tray caption: a 4-column 40px pill cannot hold the full
    // label, so the pill shows this and carries `wishlistAria` as its name.
    wishlistShort: 'Wishlist',
  },
  // Epic account link (the deeds achievement mirror), the stacked card beside
  // the Steam one on character select. Renders only when the server's
  // /api/status advert says the Epic surface is lit; linking itself is
  // desktop epic-channel only (the shell mints the proof), website/steam/web
  // show status + Unlink. Linking is never a sign-in method (D2).
  epic: {
    title: 'Epic',
    link: 'Link Epic',
    unlink: 'Unlink Epic',
    linked: 'Linked to Epic account {id}',
    benefits:
      'Link your Epic account from the Epic desktop app to mirror the deeds you earn into Epic achievements.',
    noProof: 'Epic did not provide a link proof. Launch from the Epic Games Store, then try again.',
  },
  // The Ravenpost mailbox window + envelope indicator. Authored letter
  // sender/subject/body localize via entities.letters.* (world_entity_i18n),
  // not here; these are the window chrome and the structured mailResult lines.
  mailbox: {
    title: 'Mailbox',
    subtitle: 'The Ravenpost',
    close: 'Close mailbox',
    tabInbox: 'Inbox',
    tabInboxWithCount: 'Inbox ({count})',
    tabSend: 'Send',
    empty: 'Your mailbox is empty.',
    truncated: 'Showing the newest {shown} of {total} letters.',
    attachmentsBadge: 'Parcel attached',
    unreadBadge: 'Unread',
    back: 'Back',
    take: 'Take attachments',
    delete: 'Delete letter',
    deleteAria: 'Delete the letter {subject}',
    openAria: 'Read the letter {subject} from {name}',
    noSubject: '(no subject)',
    toLabel: 'To',
    toPlaceholder: 'Character name',
    subjectLabel: 'Subject',
    bodyLabel: 'Message',
    coinLabel: 'Attach coin',
    parcelsLabel: 'Parcels',
    parcelsHint: 'Click an item in your bags to attach it.',
    removeParcelAria: 'Remove {item} from the letter',
    parcelQtyDecreaseAria: 'Send one fewer {item}',
    parcelQtyIncreaseAria: 'Send one more {item}',
    // The chip's typeable quantity field (wordy, M16: the five non-Latin
    // fills land in this same change).
    parcelQtyAria: 'Quantity of {item} to send',
    sendButton: 'Send letter',
    postageNote: 'Postage: {amount}. The raven flies for about {seconds}s.',
    arrivedBanner: 'The raven has landed: mail from {name}.',
    arrivedLog: 'You have new mail from {name}.',
    indicatorAria: 'Unread mail: {count}',
    indicatorTip: 'You have {count} unread letters. Visit a mailbox to read them.',
    clickAttach: 'Click to attach to your letter.',
    cannotMail: 'This cannot be mailed.',
    result: {
      sent: 'A raven takes wing with your letter to {name} ({postage} postage).',
      collected: 'You collect {amount} from the letter.',
      tooFar: 'You must be at a mailbox to tend your post.',
      needRecipient: 'Name a recipient for your letter.',
      noRecipient: 'No one by that name holds a mailbox here.',
      tooManyParcels: 'A letter carries at most {count} parcels.',
      noMailQuestItems: 'You cannot mail quest items.',
      // Wordy, M16: the five non-Latin fills land in this same change.
      noMailBound: 'That item is bound and cannot be mailed.',
      notEnoughItems: 'You do not have that many to send.',
      cantAffordPostage: 'You cannot afford the postage.',
      recipientBoxFull: 'Their mailbox is full.',
      letterGone: 'That letter is no longer in your box.',
      takeParcelsFirst: 'Take the parcels out before discarding the letter.',
    },
  },
  // The World Market coin by the minimap (the mailbox indicator pattern):
  // visible while sale proceeds or returned items wait at the Merchant.
  // (Wordy, M16: the five non-Latin fills land in this same change.)
  marketIndicator: {
    aria: 'World Market proceeds or items waiting',
    tip: 'Sale proceeds or returned items are waiting for you at the Merchant.',
  },
  noticeboard: {
    empty: 'Nothing seems posted.',
    // The signpost guild board window (src/ui/hud/guild_board/): the title
    // reuses popupTitle below; the subtitle and the roster drill-in link
    // title are its own.
    subtitle: 'Guilds of the realm',
    rosterTitle: 'View the roster of {guild}',
    back: 'Back',
    // The category filter strip above the ranking (one tick box per
    // category, src/sim/guild_board_category.ts) and the row chip a guild
    // that opted in wears; the Proving Shore signpost opens with the box
    // ticked. filterEmpty + showAll are the filtered board's empty state.
    filters: 'Board filters',
    newPlayerFriendly: 'New player friendly',
    newPlayerFriendlyTitle: 'This guild welcomes new players',
    filterNewPlayersTitle: 'Show only guilds that welcome new players',
    filterEmpty: 'No guild has opened its doors to new players yet.',
    showAll: 'Show all guilds',
    // The live "officers online" dot beside a guild name: the legend in the
    // filter strip, the tooltip title, and the dot's accessible name
    // ({names} is a localized list of "Name (Rank)" entries).
    officersOnline: 'Officers online',
    officersOnlineLabel: 'Officers online: {names}',
    // One entry of that list: the officer's name and localized rank.
    officerEntry: '{name} ({rank})',
    // The 'listings' arm of the noticeboard event opens the signpost popup
    // (src/ui/noticeboard_popup.ts). Guild names and notes are world data,
    // spliced verbatim like player names, never translated.
    popupTitle: 'Guild Signpost',
    close: 'Close',
  },
  // The Eastbrook Vale Realm Builder monument's honour roll
  // (src/ui/realm_builder_popup.ts), opened by inspecting the statue. Honouree
  // names are world data and splice verbatim like player names, never
  // translated; only this chrome and the Intl-formatted month localize.
  realmBuilder: {
    title: 'Realm Builder of the Month',
    currentLabel: 'Honoured this month',
    // The unclaimed plate's stand-in name (src/sim/content/realm_builders.ts
    // ships the English constant; every surface substitutes this key for it).
    placeholderName: 'Your Name Here',
    // Shown only while the plate still carries the unclaimed placeholder name,
    // so nobody reads the placeholder as a real award.
    placeholderHint: 'This plate is waiting for its first name.',
    pastTitle: 'Past honourees',
    pastEmpty: 'No names on the roll yet.',
    close: 'Close',
  },
  // The bank window (the Gilded Strongbox): a pooled deposit box shown while standing
  // at a banker NPC. Plain click withdraws a stack; shift-click withdraws a partial
  // amount; the footer buys 6-slot expansion blocks. The withdraw-quantity and
  // buy-confirm prompts reuse the generic vendor cancel key (itemUi.vendor.sellQuantityCancel).
  bank: {
    title: 'Bank',
    subtitle: 'The Gilded Strongbox',
    close: 'Close bank',
    capacity: '{used}/{total}',
    capacityAria: 'Bank slots used: {used} of {total}',
    empty: 'Your bank is empty.',
    tooFar: 'You must be at a banker to view your bank.',
    buySlots: 'Buy {count} slots',
    buySlotsMaxed: 'Fully expanded',
    buyConfirm: 'Purchase {count} additional bank slots for {price}?',
    buyConfirmAccept: 'Purchase',
    // The capacity meter footer (Bank Storage phase 08): one footer band holds
    // the meter and the single expand button. The meter label shows the summed
    // display total; the tooltip and split aria carry the per-pool truth, so
    // the footer never implies a non-material item can use materials-pool
    // space. The economy disclaimer rides the click-gated purchase confirm;
    // later purchase surfaces (store, Claudium) reuse the same key.
    // (Wordy values, M16: the five non-Latin fills land in this same change.)
    meterLabel: '{used} of {total} slots',
    meterPoolGeneral: 'General: {used} of {total}',
    meterPoolMaterials: 'Materials: {used} of {total}',
    meterPoolsAria:
      'Bank slots used: {used} of {total}. General items: {generalUsed} of {generalTotal}. Materials: {materialsUsed} of {materialsTotal}.',
    meterMaterialsNote: 'Materials-only space from socketed satchels. Other items cannot use it.',
    priceDisclaimer: 'Prices may change with the game economy.',
    // The banker's SECOND price tag (Bank Storage phase 13): the same next
    // rung the gold price buys, priced in Claudium by the economy service and
    // delivered on the owner-only bank wire. ONE button carries both tags and
    // the confirm prompt carries both rails, so gold stays primary by position
    // and nothing anywhere states a rate, an equivalence, or a combined total.
    // The top-up handoff, the cancel label and the price-changed line REUSE the
    // shared hudChrome.wocStore.* Claudium strings (they name no product), and
    // the disclaimer reuses priceDisclaimer above; only the copy that has to
    // say BANK SLOTS is minted here. Never "vault": that word belongs to the
    // Materials Vault, which has no Claudium path at all.
    // (Wordy values, M16: the five non-Latin fills land in this same change.)
    rungItemName: '{count} bank slots',
    buySlotsDualAria: 'Buy {count} slots for {price} or {cost} Claudium',
    buyConfirmDual: 'Purchase {count} additional bank slots?',
    buyConfirmGold: 'Purchase for {price}',
    buyConfirmClaudium: 'Purchase for {cost} Claudium',
    rungGranted: 'The bank slots were added. The bank of this character is larger now.',
    rungAlreadyGranted: 'These slots are already on this character. You were not charged again.',
    rungApplyDeferred:
      'Payment complete. The slots apply automatically the next time this character logs in.',
    rungGrantUnresolved:
      'Payment complete, but the slots could not be applied yet. The purchase is recorded and support can finish it for you.',
    rungInProgress:
      'A purchase for this character is still being completed. Try again in a moment.',
    rungDoesNotFit: 'The bank of this character cannot fit another expansion.',
    rungNotPurchasable: 'These bank slots cannot be purchased right now.',
    rungFailed: 'The purchase could not be completed.',
    rungOutage:
      'The purchase could not be confirmed. Try again with this button and you will not be charged twice. Reloading the game first can lose that protection.',
    withdrawHint: 'Click to withdraw',
    withdrawPartialHint: 'Shift-click to withdraw a partial amount',
    depositHint: 'Click to deposit',
    depositPartialHint: 'Shift-click to deposit a partial amount',
    cannotDeposit: 'Cannot be banked',
    // The bank is open on a view with NO grid to deposit into (its guild pane's
    // Log). State-based, not item-based: the item is fine, the surface has
    // nowhere to put it. One terse key serving both the hover hint and the
    // click's refusal toast, the way cannotVendor / cannotMarket already do.
    // (Wordy value, M16: the five non-Latin fills land in this same change.)
    cannotDepositNow: 'Cannot be deposited right now',
    depositQuantityTitle: 'Deposit {item}',
    depositQuantityInput: 'Quantity to deposit',
    depositQuantityConfirm: 'Deposit',
    withdrawQuantityTitle: 'Withdraw {item}',
    withdrawQuantityInput: 'Quantity to withdraw',
    withdrawQuantityConfirm: 'Withdraw',
    // The vault withdraw prompt's bag-stack step buttons ({count} is the
    // item's stack size); their visible text is the signed number itself.
    quantityStepDownAria: 'Decrease the quantity by {count}',
    quantityStepUpAria: 'Increase the quantity by {count}',
    // The vault row's accessible ACTION name (its aria-label). Same English as
    // withdrawQuantityTitle on purpose, but a distinct key: that one titles the
    // quantity PROMPT, and rewording a dialog title must not silently rename
    // every vault row. (The five non-Latin fills land in this same change.)
    vaultRowWithdrawName: 'Withdraw {item}',
    // The gold-ladder stale-price notice (vault upgrade, guild bank slots, bag
    // sockets). Same English as hudChrome.wocStore.priceChanged, but its own
    // key: those are sim-priced GOLD surfaces, and rewording the Claudium
    // store's notice must not silently reword them. (Wordy value, M16: the
    // five non-Latin fills land in this same change.)
    priceChanged:
      'The price changed before the purchase completed. Review the refreshed price and confirm again.',
    // Item-qualified accessible name/title for every stocked-row partial action.
    // (Wordy value, M16: the five non-Latin fills land in this same change.)
    withdrawQuantityAction: 'Quantity to withdraw: {item}',
    // Search / category / sort toolbar. The category chip and sort option
    // labels reuse the generic hudChrome.bags.* strings; only these bank-named aria
    // labels are distinct from the bags wording.
    filterGroupAria: 'Filter bank by category',
    sortAria: 'Sort bank items',
    searchAria: 'Search bank items by name',
    // Deposit-all-materials button + its transient summary line. {count} is
    // the number of material stacks moved. The Notable arms additionally name
    // an epic-or-better material the sweep sent (the vaultDepositAllNotable
    // sibling below; a bare count reads as unremarkable and this reagent is
    // rare and valuable enough to call out). (Wordy values, M16: the five
    // non-Latin fills land in this same change.)
    depositAll: 'Deposit all materials',
    depositAllTooltip:
      'Sends every crafting material (anything whose tooltip reads Material or Fine Material) from your bags to the bank in one trip. Everything else stays in your bags, gathering tools, quest items, consumables, and gray items included.',
    depositAllDone: 'Materials deposited: {count}.',
    depositAllFull: 'Materials deposited: {count}. Bank now full.',
    depositAllNone: 'Bank full: nothing deposited.',
    depositAllNotable: 'Materials deposited: {count}, including {item}.',
    depositAllNotableFull: 'Materials deposited: {count}, including {item}. Bank now full.',
    // Bonus-slot breakdown footer (online only): a header total plus one row
    // per account source, advertising what linking earns. {count} is a slot count.
    bonusTitle: 'Bonus slots',
    bonusEarned: '+{count}',
    bonusStatusEarned: '+{count}',
    bonusSourceEmail: 'Verified email',
    bonusSourceDiscord: 'Discord linked',
    bonusSourceWallet: 'Wallet linked',
    bonusSourceReferral: 'Referred friends',
    bonusAdvertEmail: 'Verify your email to earn 2 slots.',
    bonusAdvertDiscord: 'Link your Discord to earn 2 slots.',
    bonusAdvertWallet: 'Link a wallet to earn 2 slots.',
    bonusReferralProgress: '{count}/{cap}',
    bonusReferralExplainer:
      'Invite a friend: when they reach level 10 you each earn 2 slots, up to 5 friends.',
    bonusSectionAria: 'Bonus bank slots and how to earn more',
    // The bag-socket row (Bank Storage phase 07): four gold-bought sockets
    // above the slot ladder, each holding one bag whose slots join the bank's
    // budget. Every price is interpolated from the WIRE (nextSocketCost),
    // never a client constant (phase 09 makes prices tunable). The filled
    // cell's aria REUSES the generic hudChrome.bags.bagSocketAria
    // '{name}: {slots}' with the shared itemUi.tooltip.bagSlots /
    // bagSlotsMaterials line as its {slots} token, so the row says which pool
    // the bag's slots actually feed without minting a duplicate key. (Wordy
    // values, M16: the five non-Latin fills land in this same change.)
    socketRowAria: 'Bank bag sockets',
    socketEmpty: 'Empty bank bag socket',
    // "in the bank", never "here": the bags-side click fills the FIRST empty
    // unlocked socket, so a later empty cell's hint promising "here" would
    // name a cell the click does not fill (tooltip-writing.md: write from the
    // live mechanic).
    socketEmptyHint: 'Click a bag in your bags to store it in the bank',
    socketLocked: 'Locked bag socket',
    socketLockedLater: 'Bag sockets unlock in order, cheapest first',
    socketUnlockAria: 'Unlock a bank bag socket for {price}',
    socketUnlockHint: 'Click to unlock this bag socket',
    socketUnlockConfirm: 'Unlock a bank bag socket for {price}?',
    socketUnlockAccept: 'Unlock',
    unsocketHint: 'Click to return this bag to your bags',
    // The bags-side hover while the personal pane is open and an unlocked
    // socket is empty (the socket arm of the bank-deposit click ladder).
    socketHint: 'Click to socket this bag into your bank',
    // The Materials Vault tab (Bank Storage Phase 03): the per-material
    // stockpile beside the slot bank. Every price and capacity is interpolated
    // from the WIRE snapshot (nextUpgradeCost / perMaterialCap), never a
    // client constant. Withdraw hints, the quantity prompts, the confirm
    // accept, and the maxed label all REUSE the personal keys above; the
    // bags-side click denies voice the sim's own error.vaultOnlyMaterials
    // line (its cannot-store sibling retired with the identity-preserving
    // deposit rework), so no deny copy lives here. {count} in
    // the deposit-all summaries is the number of ITEMS moved (pooled counts,
    // not stacks; the bank's summary counts stacks because slots are its
    // unit). (Wordy values, M16: the five non-Latin fills land in this same
    // change.)
    vaultTab: 'Vault',
    vaultCapacityNote: 'Each material holds up to {cap}.',
    vaultEmpty: 'Your vault is empty. Click a material in your bags to deposit it.',
    // The Materials Vault tab's name search (vault_window.ts): the box reuses
    // the bags' searchPlaceholder, so only its own aria and the filtered-out
    // line are minted here. (The five non-Latin fills land in this change.)
    vaultSearchAria: 'Search vault materials by name',
    vaultSearchNoMatch: 'No material in your vault matches your search.',
    vaultRowAria: '{item}: {count} of {cap} stored',
    vaultLockedIntro:
      'Unlock the Materials Vault to stockpile crafting materials beside your bank. Every material gets its own room, up to {cap} apiece.',
    vaultUnlockButton: 'Unlock the Materials Vault',
    vaultUnlockConfirm: 'Unlock the Materials Vault for {price}?',
    vaultUpgrade: 'Widen every ceiling to {cap}',
    vaultUpgradeConfirm: 'Widen every material ceiling to {cap} for {price}?',
    vaultDepositAll: 'Deposit all materials',
    vaultDepositAllTooltip:
      'Sends every material from your bags to your vault in one trip, filling each material up to its ceiling. Gear, tools, quest items, and consumables are never touched.',
    vaultDepositAllDone: 'Materials deposited: {count}.',
    vaultDepositAllFull: 'Materials deposited: {count}. Some ceilings are full.',
    vaultDepositAllNone: 'Vault ceilings full: nothing deposited.',
    vaultDepositAllNotable: 'Materials deposited: {count}, including {item}.',
    vaultDepositAllNotableFull:
      'Materials deposited: {count}, including {item}. Some ceilings are full.',
    vaultWithdrawShort: 'Only {fit} of {count} fit in your bags.',
    // Bags-side hints while the VAULT tab is active (the guild pair's rule:
    // distinct keys because the target differs).
    vaultDepositHint: 'Click to deposit into your vault',
    vaultCannotDeposit: 'Cannot go in the vault',
    // The Guild tab (guild bank): the Personal/Guild strip renders only while
    // guildBankInfo is non-null (officer-plus standing at a banker, online).
    // Withdraw/deposit prompt bodies reuse the personal keys above; the gold
    // prompts reuse itemUi.money.* for the coin field labels. (Wordy values,
    // M16: the five non-Latin fills land in this same change.)
    tabsAria: 'Bank tabs',
    personalTab: 'Personal',
    accountTab: 'Other characters',
    accountArmour: 'Claim membership gear',
    referralArmour: 'Claim friendship armour',
    accountMembership: "An active membership lets you access your other characters' banks here.",
    accountCharacters: 'Character banks',
    accountEmpty: 'Create another character to use their bank here.',
    accountSelect: 'Select a character to load their bank.',
    accountUnavailable: 'This bank is unavailable. Select the character again to refresh.',
    accountLoading: 'Loading your characters...',
    accountOpening: "Opening {name}'s bank...",
    accountOnline: '{name} is logged in. Log that character out to open their bank here.',
    accountBusy: 'The bank is busy. Try again in a moment.',
    accountNoFit: 'There is no room for that stack.',
    accountStale: 'That stack changed before it could move. Try again.',
    accountTooLarge: "{name}'s bank is too large to open from here. Log in as {name} to use it.",
    accountRetry: 'Try again',
    accountBankTitle: "{name}'s bank",
    accountBagsTitle: 'Your bags',
    accountSlots: '{used} / {total} slots',
    accountWithdrawLead: 'Click an item to move it into your bags.',
    accountDepositLead: "Click an item to send it to {name}'s bank.",
    accountBankEmpty: 'This bank is empty.',
    accountBagsEmpty: 'Your bags are empty.',
    accountDepositHint: 'Click to deposit this stack into the selected character bank.',
    accountWithdrawHint: 'Click to withdraw this stack into your bags.',
    accountBound: 'Soulbound, locked and quest items cannot move between characters.',
    guildTab: 'Guild',
    guildCapacityAria: 'Guild bank slots used: {used} of {total}',
    guildEmpty: 'The guild bank is empty.',
    guildTreasury: 'Guild treasury',
    guildDepositGold: 'Deposit money',
    guildWithdrawGold: 'Withdraw money',
    guildDepositGoldTitle: 'Deposit money into the guild treasury',
    guildWithdrawGoldTitle: 'Withdraw money from the guild treasury',
    guildGoldAvailable: 'Available: {amount}',
    guildBuyConfirm:
      'Purchase {count} additional guild bank slots for {price} from the guild treasury?',
    guildBuyNote: 'Paid from the guild treasury',
    guildTreasuryShort: 'Treasury short',
    // The UNOPENED pane (ladder rung 0): a new guild's bank has no item slots
    // until an officer opens it, paid from the CLICKING OFFICER'S OWN PURSE
    // (never the treasury). The row mirrors the expansion row's contract
    // (never disabled; visible shortfall marker; always-visible payer note).
    // (Wordy values, M16: the five non-Latin fills land in this same change.)
    guildOpenBank: 'Open the guild bank',
    guildOpenConfirm: 'Open the guild bank for {price}? This is paid from your own money.',
    guildOpenAccept: 'Open',
    guildOpenNote: 'Paid from your own money, not the guild treasury',
    guildPurseShort: 'Not enough money',
    // The read-only legend a plain member sees: every guild member can VIEW
    // the bank (v0.35), only officer-plus can act, and the pane says so up
    // front instead of leaving dead buttons to be discovered. Always-visible
    // text, the dormant-note precedent.
    // (Wordy values, M16: the five non-Latin fills land in this same change.)
    guildReadOnlyNote: 'Only guild officers can make changes to the guild bank.',
    // The member-facing line of the UNOPENED pane: the officer pane explains
    // that state through the open-the-bank row, which a read-only viewer does
    // not get, and a treasury with no grid and no explanation reads as broken.
    guildUnopenedNote: 'The guild bank has not been opened yet.',
    guildDormantNote: 'Locked items cannot be withdrawn and prevent disbanding the guild.',
    guildDormantHint: 'This item is locked in the guild bank and cannot be withdrawn.',
    guildDormantAria: '{item}, quantity {count}, cannot be withdrawn',
    guildUnknownItem: 'Unknown item',
    // Bags-side hints while the GUILD tab is active: distinct from the
    // personal depositHint/cannotDeposit because the consequences differ
    // (a shared pool any officer can take from; a refused copy would strand).
    guildDepositHint: 'Click to deposit into the guild bank',
    guildCannotDeposit: 'Cannot go in the guild bank',
    // The gold prompt's refusal line when a non-zero amount cannot move at
    // all right now (empty purse on deposit, full treasury, empty treasury).
    guildGoldCannotMove: 'That amount cannot be moved right now.',
    // The Guild pane's Contents / Log sub-strip and the ACTIVITY LOG itself.
    // The log is the social trust mechanism the officer-only EDIT design rests
    // on: every op already writes an audit row, and this is what lets the
    // whole guild (every member reads it, v0.35) see
    // who moved shared property. Sentences are plain language with the actor
    // spliced as a VALUE (a player-authored character name is never a key), the
    // time rendered by the i18n date formatter, and money by formatMoney.
    // (Wordy values, M16: the five non-Latin fills land in this same change.)
    guildViewsAria: 'Guild bank views',
    guildContentsTab: 'Contents',
    guildLogTab: 'Log',
    // The transaction history (paged, filterable) replaced the fixed recent
    // window under a NEW tab key: `guildLogTab` and `logNote` keep their
    // shipped locale rows for the retired "50 most recent" surface.
    // (Wordy values, M16: the five non-Latin fills land in this same change.)
    guildHistoryTab: 'History',
    logAria: 'Guild bank activity log',
    // {count} is interpolated from GUILD_BANK_LOG_LIMIT at the painter
    // boundary: a baked-in number would lie in six languages the moment the
    // window size moved.
    logNote: 'The {count} most recent guild bank actions.',
    // {count} is the number of rows ON SCREEN (every page loaded so far), from
    // formatNumber; the footer below the list says whether older rows exist.
    logShowing: 'Showing {count} guild bank actions, newest first.',
    logFilterAria: 'Filter the guild bank history',
    logFilterAll: 'All',
    logFilterItems: 'Items',
    logFilterMoney: 'Money',
    logOlder: 'Show older',
    logOlderLoading: 'Loading older actions...',
    // Said in words at the end of the list, so an absent row reads as "it did
    // not happen" and never as "the list stopped here".
    logEnd: 'That is the whole guild bank history.',
    // An empty FILTERED slice: "nothing has been moved" would be false about
    // a bank whose money moved while the Items chip is pressed.
    logEmptyFiltered: 'No guild bank actions match this filter.',
    // The history TABLE: four column headers (pinned to the top of the
    // scroller), the Action column's word per row kind, the Member cell's
    // stand-in for an operator action, and the Details cell's item form.
    // The retired sentence keys (logDepositItem and friends) keep their
    // shipped locale rows. (Wordy values, M16: the five non-Latin fills land
    // in this same change.)
    logColTime: 'When',
    logColMember: 'Member',
    logColAction: 'Action',
    logColDetail: 'Details',
    logActionDeposit: 'Deposited',
    logActionWithdraw: 'Withdrew',
    logActionBuySlots: 'Bought an expansion',
    logActionOpenBank: 'Opened the bank',
    logActionCharterFee: 'Paid the charter fee',
    logActionAdminPurge: 'Removed',
    logActorAdmin: 'An administrator',
    // {count} from formatNumber, {item} the localized item name.
    logDetailItem: '{count} {item}',
    // The history search, over the LOADED rows (the server pages by cursor and
    // never sees the query); the footer's Show older widens what it searches.
    // (Wordy values, M16: the five non-Latin fills land in this same change.)
    logSearchPlaceholder: 'Search this history',
    logSearchAria: 'Search the loaded guild bank actions by member, action or item',
    logShowingMatched: 'Showing {matched} of {count} loaded guild bank actions.',
    logSearchNoMatch:
      'No loaded guild bank actions match your search. Show older rows to widen it.',
    logLoading: 'Loading the guild bank log...',
    logEmpty: 'Nothing has been moved in or out of the guild bank yet.',
    // A refusal is deliberately NOT an empty list: "you cannot read this right
    // now" and "nobody has done anything" are opposite facts. The log is
    // readable by EVERY guild member (v0.35: the bank view went guild-wide),
    // so a refusal means the gate dropped mid-view (walked away, died, lost
    // the guild), never a rank. A NEW key replacing logRefused, because that
    // key's shipped locale rows promise the retired officers-only rule.
    // (Wordy value, M16: the five non-Latin fills land in this same change.)
    logUnavailable: 'The guild bank log cannot be read right now.',
    // The stand-in when a row's character no longer exists.
    logFormerMember: 'A former guild member',
    logDepositItem: '{actor} deposited {count} {item}',
    logWithdrawItem: '{actor} withdrew {count} {item}',
    logDepositMoney: '{actor} deposited {amount}',
    logWithdrawMoney: '{actor} withdrew {amount}',
    logBuySlots: '{actor} bought a bank expansion for {amount}',
    logOpenBank: '{actor} opened the guild bank for {amount}',
    logCharterFee: '{actor} paid the guild charter fee of {amount}',
    // An operator removal is shown so a disappearance is never an unexplained
    // gap, and it names NOBODY: the underlying row's character is the escrow
    // carrier, a bystander who did not order it.
    logAdminPurge: 'An administrator removed {count} {item}',
  },
  // Buddy companion copy: the Cosmetics pane's buddy tab, card states and
  // Summon/Dismiss, plus the presence and reveal chat lines.
  collections: {
    tabs: {
      buddies: 'Buddies',
    },
    state: {
      owned: 'Collected',
      notOwned: 'Not collected',
      // The catalog carries entries with no source assigned yet. The row still
      // renders: "not in the game yet" is the answer a collector needs.
      unavailable: 'Not obtainable yet',
      // A boss-roll win the player has read the presence line for, not yet
      // revealed (src/sim/buddies.ts pending).
      pending: 'A presence follows you',
    },
    // The two text-free buddy events (src/ui/buddy_event_lines.ts). One
    // presence line per companion; the default covers a companion without one.
    presenceDefault: 'You feel a presence watching you.',
    revealed: '{name} has decided to follow you.',
    presence: {
      ember_fox: 'Something small and warm is padding along behind you.',
      moss_hare: 'A rustle in the peat keeps pace with your steps.',
      frog: 'A wet croak answers every step you take.',
      crimson_claw_crab: 'Something clicks and scuttles just out of sight.',
      golden_sentinel: 'A faint gilded glint watches from the grass.',
      nightfang: 'Silent paws follow where you cannot see.',
      tuskhorn_boar: 'A snort and a stamp: something stubborn is trailing you.',
      emerald_wolf: 'Green eyes blink in the undergrowth, then follow.',
      tiger: 'Stripes shift at the edge of your vision.',
      cate_coin: 'You hear the faint ring of a coin that is not yours.',
      alon: 'You feel watched, and quietly approved of.',
      trollface: 'Somewhere behind you, something is grinning.',
      ansem: 'A whisper of doors and darkness follows you.',
      triple_t: 'Three footsteps fall where there should be one.',
      kekius: 'A stifled laugh trails you down the road.',
      solbot: 'A soft ticking keeps time with your stride.',
      frostfire: 'Steam and frost swirl in your wake.',
      rocky: 'Pebbles shift behind you with no wind to move them.',
      proud_grunt: 'A boot stamps to attention somewhere behind you.',
      loot_goblin: 'Something is counting your coins under its breath.',
      penny_goldspark: 'Tiny tools clink in a pocket that is not yours.',
      stag: 'A shadow with antlers falls across your path.',
      alpaca: 'Something woolly and unhurried has decided to come along.',
      horse: 'Hooves keep an easy, patient beat somewhere behind you.',
      sapling: 'Little roots patter behind you, stirring the fallen leaves.',
      bull: 'A low huff of breath stirs the dust behind you.',
      spider: 'A thread of silk brushes your shoulder.',
      raptor: 'Quick claws tick over stone at your heels.',
      skeleton: 'Dry bones rattle in step with yours.',
      crystal_lich: 'A cold hum rises from the wreckage, and it is watching you.',
      forgemaw: 'The heat of the forge has not left you. Something walked out with it.',
      sprites: 'Two small flames have caught on you, and they are not going out.',
      crystal_tide: 'A drop of the sea refuses to fall from your line.',
      phantom: 'The air behind you is a shade too still.',
      emberfall_phoenix: 'A warmth like a banked fire settles at your back.',
    },
    actions: {
      summon: 'Summon',
      dismiss: 'Dismiss',
    },
  },
  // The event calendar window: recurring system events plus the guild lane
  // (booked by officers and the Guild Master, mirrored via socialInfo).
  calendar: {
    title: 'Event Calendar',
    close: 'Close calendar',
    keybindLabel: 'Event Calendar',
    prevMonth: 'Previous month',
    nextMonth: 'Next month',
    dayAria: '{date}: {count} events',
    noEvents: 'Nothing planned for this day.',
    allDay: 'All day',
    bookedBy: 'Booked by {name}',
    deleteAria: 'Remove the event {title}',
    bookTitle: 'Book a guild event',
    titlePlaceholder: 'Event title',
    notePlaceholder: 'Note (optional)',
    hourLabel: 'Hour (UTC)',
    hourAllDay: 'All day',
    addButton: 'Book event',
    guildOnlyNote: 'Join a guild to plan events together.',
    result: {
      created: 'The event is on the guild calendar.',
      removed: 'The event was taken off the calendar.',
      notInGuild: 'You are not in a guild.',
      notOfficer: 'Only officers and the Guild Master may manage guild events.',
      badInput: 'Give the event a title and a valid day.',
      calendarFull: 'The guild calendar is full.',
      eventGone: 'That event is no longer on the calendar.',
    },
    events: {
      raidCall: {
        title: 'Raid Call',
        note: 'Wardens sound the horn: gather a party for the crypts and the raid.',
      },
      marketDay: {
        title: 'Market Day',
        note: 'The Merchant expects fresh stock. A fine day to browse the World Market.',
      },
      arenaClash: {
        title: 'Arena Clash',
        note: 'Duelists flock to the Ashen Coliseum. Queue up and climb the ladder.',
      },
      doubleHonor: {
        title: 'Double Honor Weekend',
        note: 'The war camps sound the muster: all weekend, Thornhollow Fields Honor pays double and a played-out loss pays like a win.',
      },
      fishingDerby: {
        title: 'Fishing Derby',
        note: 'Anglers line the lakes. Bring a pole and swap fishing tales.',
      },
      delveDay: {
        title: 'Delve Day',
        note: 'Brother Halven marks his charts: a fine day to brave the Collapsed Reliquary.',
      },
      moongateCommunion: {
        title: 'Moongate Communion',
        note: 'Pilgrims gather at the temple moongate under the mid-month moon.',
      },
    },
  },
  // Guild roster: a member's last world-entry time, shown on offline rows. {when}
  // is a locale-formatted date/time, or the "never" leaf when the character has no
  // recorded login.
  social: {
    lastSeen: 'Last seen: {when}',
    lastSeenNever: 'never',
    // The two PLAYER chat-filter tiers get a tab each. Ignored is chat-only;
    // Blocked also stops whispers, invites and mail. (Neither is the admin mute.)
    ignoredTab: 'Ignored',
    blockedTab: 'Blocked',
    // The Who tab: the realm's online roster as a searchable, sortable table
    // (the classic /who command's home in the UI; typing /who opens it). The
    // search runs server-side over name, zone, and guild; the class chip and
    // the column sort are local. {total} is the uncapped match count, {shown}
    // the rows on screen after the class chip, {delivered} the server's cap.
    // Wordy, M16: the five non-Latin fills land in this same change.
    who: {
      tab: 'Who',
      searchPlaceholder: 'Name, zone, or guild',
      search: 'Search',
      loading: 'Asking the realm who is online...',
      empty: 'No players match.',
      count: '{total} online',
      countFiltered: '{shown} of {total} online',
      capped: 'Showing the first {delivered}. Narrow the search to see the rest.',
      classFilter: 'Filter by class',
      allClasses: 'All classes',
      colStatus: 'Status',
      colName: 'Name',
      colLevel: 'Level',
      colClass: 'Class',
      colZone: 'Zone',
      colGuild: 'Guild',
      sortTitle: 'Sort by {column}',
    },
    ignoredEmpty: 'You are not ignoring anyone.',
    blockedEmpty: 'You have not blocked anyone.',
    blockSearchPlaceholder: 'Player name',
    blockAction: 'Block',
    nowBlocking: 'Blocked {name}.',
    stopBlockingTitle: 'Stop blocking {name}',
    // Guild roster grouping: members are split into an online group over an offline
    // group, each header carrying its member count ({n}, formatted). The hide-offline
    // toggle is a persisted USER choice that suppresses the offline group.
    onlineHeader: 'Online ({n})',
    offlineHeader: 'Offline ({n})',
    hideOffline: 'Hide offline',
    hideOfflineTitle: 'Hide offline guild members',
    // The Friends footer's presence setting (server/presence_privacy.ts): who sees
    // you online through friends lists and the guild roster.
    presence: {
      label: 'Show me online to',
      everyone: 'Everyone',
      friends: 'Friends only',
      none: 'No one',
      title:
        'Who sees you online in friends lists and the guild roster, with your zone and map position. Your party always sees you.',
    },
    // The guild billboard: a short officer-set message (announcements, Discord
    // links) pinned atop the Guild tab. Rendered as plain escaped text only,
    // deliberately (player-controlled; never linkified). {name} in setBy is the
    // setter's character name, spliced verbatim.
    billboard: {
      label: 'Guild Billboard',
      empty: 'Nothing on the billboard yet.',
      // Chat-log echo at login and on a mid-session billboard change; {text} is
      // the player-authored MOTD, untranslated and profanity-masked like any
      // other chat-pane body (appendLog escapes it; [[i:...]] renders as links).
      loginLine: 'Guild billboard: {text}',
      setBy: 'Set by {name}',
      save: 'Save',
      placeholder: 'Write a message for the guild',
      inputLabel: 'Guild billboard message',
      result: {
        set: 'The guild billboard was updated.',
        notOfficer: 'Only officers and the Guild Master may edit the billboard.',
      },
    },
    // Guild roster expansion (docs/prd/guild-roster-expansion.md): the seat
    // count against the guild's cap, the Guild Master's buy button and its
    // confirm prompt, the guild-wide success line, and the refusal codes the
    // server answers with (hud.ts renders them from result_code_keys.ts).
    // {seats} is the page size, {price} the page price (the confirm prompt
    // splices coin-icon markup into it, so the button itself carries neither),
    // {cap} the seat cap, {name} the buyer's character name spliced verbatim.
    // Wordy, M16: the five non-Latin fills land in this same change.
    roster: {
      seats: '{count} of {cap} seats',
      expand: 'Expand roster',
      maxed: 'The roster is at its largest size',
      confirm:
        'Expand the guild roster by {seats} seats for {price}? The gold comes from your own purse and is not refunded.',
      confirmAction: 'Expand',
      expandedLine: '{name} has expanded the guild roster to {cap} members.',
      result: {
        notLeader: 'Only the Guild Master may expand the guild roster.',
        maxed: 'The guild roster cannot grow any larger.',
        cannotAfford: 'You need {price} to expand the guild roster.',
        retry: 'The guild roster changed while you were buying. Try again.',
      },
    },
  },
  // Gathering proficiency section on the character sheet (#1124). Profession
  // display names mirror src/sim/content/professions.ts (GatheringProfessionId).
  gathering: {
    mining: 'Mining',
    logging: 'Logging',
    herbalism: 'Herbalism',
    fishing: 'Fishing',
    farming: 'Farming',
    // The sixth family (masterwrought decision C): a gathering FAMILY
    // without being a gathering PROFESSION (src/sim/professions/
    // gathering_supply.ts CORPSE_HARVEST_FAMILY). Sits beside its five
    // siblings above rather than in a second registry: the gathering goal
    // panel's per-material source label is the one reader today.
    corpseHarvesting: 'Corpse Harvesting',
    // #1866: click/tap/interact-key error when a targeted node's per-viewer
    // respawn timer has not elapsed yet (IWorldProfessions#nodeHarvestableByMe).
    notReady: 'This resource node has not respawned for you yet.',
    // Harvest feedback line (Professions 2.0), rendered from the
    // id-based gatherResult SimEvent. The SOLE player-visible line for a
    // harvest grant (#2430): the grant hub's own 'loot' event no longer prints
    // its "You receive:" line for a gather (the loot event's callerLogs flag),
    // so this line carries the quantity and splices {name} as a clickable,
    // quality-colored item link. It stays worded APART from the loot family
    // anyway, because that family's "You receive:" wording still belongs to
    // every non-profession grant and its hud.ts matcher (single-line contract
    // pin: tests/gather_event_i18n.test.ts).
    gatherLine: 'You gather: {name}.',
    gatherLineQty: 'You gather: {name} x{qty}.',
    // Corpse-harvest feedback lines (#2457), rendered from the id-based
    // harvestResult SimEvent. One line per DISTINCT item the harvest granted,
    // and the SOLE lines for those grants: corpse harvest reaches the grant
    // hub from six call sites and every one of them now stands its
    // "You receive:" line down (the loot event's callerLogs flag), where it
    // used to print one line and one ding per component. Like gatherLine
    // above, these carry the quantity and splice {name} as a clickable,
    // quality-colored item link, and stay worded APART from the loot family
    // whose "You receive:" wording Hud.localizeLootText still matches on
    // (contract pin: tests/gather_event_i18n.test.ts).
    harvestLine: 'You harvest: {name}.',
    harvestLineQty: 'You harvest: {name} x{qty}.',
    // The Pristine specimen jackpot (#1145) takes its own line: it is a pure
    // extra granted BESIDE its family's own plain component, so folding it
    // into the line above would read as the same yield reported twice. The
    // wording follows the rare-or-better disenchant's typed secondary
    // (hudChrome.enchanting.disenchantedAlso), the shipped precedent for a
    // second distinct yield on its own line. Always exactly one unit, so this
    // family has no Qty sibling.
    harvestSpecimenLine: 'You also recover {name}.',
    // Reel-in feedback line (Professions 2.0), rendered from the
    // id-based fishingResult SimEvent. Like gatherLine above, the sole line
    // for a landed catch and worded apart from both the loot family and the
    // gather family. The ONE grant-line family with no Qty sibling, and only
    // because a catch is always exactly one fish (professions/fishing.ts grants
    // `caught` with count 1). A multi-fish catch would need the variant added
    // here, or the count would go unreported now that the hub line is gone.
    catchLine: 'You reel in: {name}',
    // Bite minigame lines (Professions 2.0), rendered from the
    // text-free personal fishingBite / fishingGotAway SimEvents. biteLine
    // keeps the bite moment visible in the log (never sound-only,
    // accessibility); gotAwayLine is the no-cost miss.
    biteLine: 'Something takes the bait!',
    gotAwayLine: 'It got away.',
    // The early reel (the spam-click fix): a pole re-press before the bite
    // now ends the session empty, and this line says why, so the player
    // learns to wait for the bite instead of reading a silent cancel as a
    // bug. Same grey no-cue register as gotAwayLine.
    earlyReelLine: 'You reel in too soon. Nothing had taken the bait.',
    // Base tool tier gating (Professions 2.0). The sim's gatherDenied
    // SimEvent and the node hover tooltip are both text-free at the source:
    // every line here is composed client-side off structured fields, keyed per
    // profession (single-key interpolation, never concatenated fragments).
    nodeName: {
      ore: 'Ore Vein',
      wood: 'Timber Stand',
      herb: 'Herb Patch',
    },
    // Tooltip requirement line for tier 2+ nodes; doubles as the locked-state
    // line (red while the viewer's usable tool falls short: the R22
    // wield-filtered scan, so an owned but unwieldable tool reads short too).
    tierRequired: {
      mining: 'Requires a tier {tier} mining pick',
      logging: 'Requires a tier {tier} logging axe',
      herbalism: 'Requires a tier {tier} herbalism sickle',
      // The farming arm's sink is NOT the node tooltip (farming has no world
      // nodes): it is the farmDenied 'tool' toast, which names the tier the
      // refused CROP demands when the event's cropId resolves
      // (farming_view.ts farmDeniedToast), so the refusal teaches the same
      // number the node families' hover line does.
      farming: 'Requires a tier {tier} farming hoe',
    },
    // Tooltip requirement line for tier-1 nodes (#2343: every harvest needs a
    // matching tool, bare hands never gather, so tier 1 needs the base tool).
    // No farming arm: farming has no nodes, so a tierless "requires a hoe"
    // line has no surface to render on (the tiered toast above covers the
    // refusal, falling back to hudChrome.farming.denied.tool).
    requiresTool: {
      mining: 'Requires a mining pick',
      logging: 'Requires a logging axe',
      herbalism: 'Requires a herbalism sickle',
    },
    // gatherDenied error toast for a named tier: surface 'node' worded per
    // node family, plus the fishing arm, which is the ZONE rod gate (this
    // water takes a better rod than the one you carry) rather than a node.
    toolTierUnmet: {
      mining: 'You need a tier {tier} mining pick to harvest this vein.',
      logging: 'You need a tier {tier} logging axe to fell this stand.',
      herbalism: 'You need a tier {tier} herbalism sickle to gather this patch.',
      fishing: 'You need a tier {tier} fishing rod to fish these waters.',
      farming: 'You need a tier {tier} farming hoe to work this bed.',
    },
    // gatherDenied error toast for requiredTier 1 (#2343): the player owns no
    // matching tool at all, so no tier number is named. The fishing arm is
    // the startFishing implement gate (surface 'fishing').
    toolRequired: {
      mining: 'You need a mining pick to harvest this vein.',
      logging: 'You need a logging axe to fell this stand.',
      herbalism: 'You need a herbalism sickle to gather this patch.',
      fishing: 'You need a fishing pole to cast a line.',
      farming: 'You need a farming hoe to work this bed.',
    },
    // gatherToolNoNode error toast (#2343): the player used a gathering tool
    // from the bags with no matching resource node within interact range.
    // Node professions only, so fishing has no arm here (a rod routes to
    // startFishing and never emits the event); farming does, because a crop
    // bed is a world node like a vein, a stand, or a patch.
    noNodeNearby: {
      mining: 'There is no ore vein within reach.',
      logging: 'There is no timber stand within reach.',
      herbalism: 'There is no herb patch within reach.',
      farming: 'There is no crop bed within reach.',
    },
    // gatherDenied error toast, the R22 wield arm: a covering tool IS in the
    // bags and only its proficiency requirement is short, so the line names
    // the counter instead of a tier. {skill} is the smallest proficiency at
    // which something already carried would work the target
    // (professions/wield_gate.ts minWieldRequirementToWork).
    wieldUnmet: {
      mining: 'You need Mining {skill} to swing the pick already in your bags.',
      logging: 'You need Logging {skill} to swing the axe already in your bags.',
      herbalism: 'You need Herbalism {skill} to work the sickle already in your bags.',
      farming: 'You need Farming {skill} to swing the hoe already in your bags.',
    },
    // The corpse flavor of the wield arm: profession-neutral like its
    // tier-based sibling below.
    wieldUnmetCorpse: 'You need gathering skill {skill} to put your finest tool to work.',
    // gatherDenied error toast, surface 'corpse': profession-neutral (a corpse
    // harvest is gated by the best WIELDABLE tool across ALL gathering
    // professions, R22/R50, so no single tool is named).
    toolTierUnmetCorpse: 'You need a tier {tier} gathering tool to recover the finest materials.',
    // Gathering-tool item tooltip lines (#2343): what the tool is, what it is
    // required for, how using it behaves, and its speed/fishing bonuses. All
    // composed client-side (src/ui/gather_tool_tooltip.ts), keyed per
    // profession (single-key interpolation, never concatenated fragments).
    toolTooltip: {
      kind: {
        mining: 'Mining tool (tier {tier})',
        logging: 'Logging tool (tier {tier})',
        herbalism: 'Herbalism tool (tier {tier})',
        fishing: 'Fishing rod (tier {tier})',
        farming: 'Farming tool (tier {tier})',
      },
      unlocks: {
        mining: 'Required to mine ore veins up to tier {tier}.',
        logging: 'Required to fell timber stands up to tier {tier}.',
        herbalism: 'Required to gather herb patches up to tier {tier}.',
        // The rod arm says WATER rather than nodes: fishing has no nodes, and
        // what a rod tier opens is which zones will take a line at all
        // (professions/fishing_zones.ts). Without this the rod was the one
        // tool family whose tooltip never named the access it buys, so the
        // only way to learn the water refuses you was to be refused.
        fishing: 'Required to fish waters up to tier {tier}.',
        // The hoe arm says CROPS rather than nodes: what a hoe tier opens is
        // which crop tiers may be planted (the step-12 gate in
        // professions/farming.ts), and beds themselves are not tiered nodes.
        farming: 'Required to plant crops up to tier {tier}.',
      },
      use: {
        mining: 'Use: Mine a nearby ore vein.',
        logging: 'Use: Fell a nearby timber stand.',
        herbalism: 'Use: Gather from a nearby herb patch.',
        // No "Use:" imperative: a hoe is a passive gate (clicking it starts
        // nothing; beds are worked by planting and harvesting directly), so
        // the line states the bags-carried behavior instead of a click.
        farming: 'Works from your bags when you plant a crop bed.',
      },
      speed: 'Gathers faster at nodes below tier {tier}.',
      // Rides directly under the "Requires {craft} {skill}" line on every
      // land tool above tier 1: the wield gate degrades an unearned tool to
      // the best tier the counter allows rather than refusing it outright.
      wieldDegrade: 'Below that skill it still works as a lower-tier tool.',
      rodRequired: 'Required to fish.',
      rodBite: 'Fish bite up to {seconds}s sooner.',
      rodReel: 'Extends the reel window by {seconds}s.',
      rodBand: 'Unlocks richer catch tables at fishing skill {skill} and above.',
      // The rung-specific line: names the catch this rod's band introduces.
      // Bands 3 to 5 all gate at fishing 200, so the skill alone cannot tell
      // three crafted rods apart and the catch name is what does.
      rodBandCatch: 'Unlocks {fish} at fishing skill {skill} and above.',
    },
    // Full-bag signed-grant downgrade toasts, rendered from the
    // text-free personal gatherDowngrade SimEvent, one key per lost arm:
    // 'mark' (the yield arrived unsigned) and 'find' (the jackpot dropped).
    downgradeMark: "Bags full: the find was stored without its gatherer's mark.",
    // The crop surface's own mark line (Phase 14): "the find" is prospecting
    // vocabulary and reads wrong for a harvest you grew; a crop can only
    // ever lose the mark (nothing-rots always lands the units), so no crop
    // find line exists.
    downgradeMarkCrop: "Bags full: the harvest was stored without its grower's mark.",
    downgradeFind: 'Bags full: a pristine find slipped away.',
    // The empty-hook FCT self-note (the UX pass), fired off the
    // fishingEmptyHook event beside the sim's grey log line: the reel was
    // timed right, the hook just came up bare.
    emptyHookNote: 'Nothing on the hook',
    // Tooltip third line: the per-viewer respawn state. The timed variant
    // renders when the world can put a number on the same timer
    // (IWorldProfessions nodeRespawnSeconds); the plain one stays the
    // fallback for a null read. {time} is the respawnClock template below.
    stateReady: 'Ready',
    stateCooldown: 'Respawning',
    stateCooldownTimed: 'Respawns in {time}',
    // m:ss, the finder-clock token pattern: {minutes} unpadded via
    // formatNumber, {seconds} pre-padded to two digits.
    respawnClock: '{minutes}:{seconds}',
    // Tooltip grade-preview line (the UX pass): shown only when the viewer's
    // current wieldable tool (plus a usable slotted quality effect) would
    // mint this node's FINE grade, through the same effectiveGradeToolTier
    // read the grant runs.
    fineGradePreview: 'Your tool refines this yield to fine grade.',
  },
  // Farming (the growth-engine phase): the chat lines and refusal toasts for
  // the plant / grow / harvest loop, rendered from the text-free, id-carrying
  // farmPlanted / farmHarvested / farmWithered / farmDenied SimEvents. Its own
  // namespace rather than more arms under `gathering` above, because those are
  // per-profession arms of TOOL keys every gathering profession shares, while
  // these are farming's own event family. The line keys follow the shipped
  // grant-line shape (a plain variant plus a {qty} sibling, selected by
  // grant_line_view.ts isMultiUnitGrant) and stay worded APART from both the
  // gather and the corpse-harvest families, whose "You gather:" / "You
  // harvest:" wording those matchers still own.
  farming: {
    // The plant confirmation. Names the SEED that was consumed, the
    // disenchant/salvage precedent for a line about a spent item, so the
    // player can tell which of several seeds went into the bed.
    plantLine: 'You plant: {name}.',
    // The produce a ready plot paid. The sole line for the grant (the farming
    // resolver emits its hub grants callerLogs, the #2430 one-line rule), so
    // it carries the quantity.
    harvestLine: 'You bring in: {name}.',
    harvestLineQty: 'You bring in: {name} x{qty}.',
    // The fine-grade twin, on its own line for the reason
    // harvestSpecimenLine takes one: it is a DIFFERENT item granted beside
    // the plain produce, so folding it in would read as one yield counted
    // twice. Unlike a specimen it can land several units, so it keeps a
    // {qty} sibling.
    harvestFineLine: 'You also bring in: {name}.',
    harvestFineLineQty: 'You also bring in: {name} x{qty}.',
    // The failed-crop payout. A plot that lost its survival roll pays husks
    // instead of produce, and the player learns it HERE, at the harvest:
    // nothing rots and no timer fires, so this line is the whole of the bad
    // news and says plainly that the crop, not the bed, was lost.
    witheredLine: 'The crop withered. You clear the bed: {name}.',
    witheredLineQty: 'The crop withered. You clear the bed: {name} x{qty}.',
    // The interact affordance for the one ambiguous farming press: a placed
    // feast and a garden bed both in reach (ruling 11b-R3c-1 orders the pair,
    // feast first). The claim is deliberately COMPARATIVE, "before the bed",
    // never "your press does X": corpses, delve objects, lootable objects,
    // npcs, escorts and gather nodes all rank ABOVE both farming arms in
    // tryNearbyInteraction, so an absolute promise would be false whenever one
    // of those is also in reach. The second sentence is the way out, because a
    // notice that only describes a problem is not an affordance.
    // Intentional gathering PR1: the bed press OPENS the bed window (harvest
    // mode over my plot), it never harvests, so the way-out clause names the
    // window. Existing locale fills were refreshed in this change.
    pressTarget: {
      feastOverHarvest:
        "A feast and your crop are both in reach. Interact takes the feast before the bed; step away from the feast to open your crop's bed window.",
      feastOverPlant:
        'A feast and an empty bed are both in reach. Interact takes the feast before the bed; step away from the feast to plant.',
    },
    // The seed-back sentence (the crop-ladder phase): a tier 3/4 harvest can
    // hand back seeds beside its payout, on EITHER outcome, so this renders
    // whenever farmHarvested / farmWithered carries a positive seedBackCount.
    // Names the SEED as a spliced token (farming_view.ts resolves the crop id
    // to its seed item, the plant line's shared hop), with the family's
    // quantity split.
    seedBackLine: 'You recover seed: {name}.',
    seedBackLineQty: 'You recover seed: {name} x{qty}.',
    // The golden-harvest BONUS sentence (Phase 11f): a golden harvest pays one
    // extra item beside its five-fold windfall, a seed of the next tier up or,
    // far more rarely, a farming recipe. ONE key, no quantity split, because
    // the bonus is always exactly one item; the item resolves as a spliced
    // token like every other grant line. Rendered only when the event carries
    // goldenBonusItemId, which only a golden win sets.
    goldenBonusLine: 'The golden harvest yields: {name}.',
    // Refusal toasts, one per farmDenied reason, keyed by the reason id
    // itself so gathering_view.ts resolves them by template literal and no
    // second map can drift. Error toasts only: no line, no cue, no other
    // state (the gatherDenied pattern).
    denied: {
      bad_bed: 'There is no crop bed there.',
      bad_crop: 'You cannot plant that here.',
      range: 'You are too far from that crop bed.',
      bed_taken: 'You already have a crop growing there.',
      skill: 'Your Farming skill is too low for that crop.',
      no_seed: 'You have no seed for that crop.',
      not_ready: 'That crop is still growing.',
      no_plot: 'Nothing is planted in that bed.',
      // The knobs phase: the husk trade with fewer husks than one batch
      // costs (convert_husks), then the three plant-time knob payments.
      no_husks: 'You do not have enough withered husks.',
      no_compost: 'You have no compost.',
      no_fee_produce: 'You have no produce to pay the watch fee.',
      no_tonic: 'You have no growth tonic.',
      // The hoe phase: the step-12 hoe gate's refusal, one line for both the
      // no-hoe and the tier-short (or wield-short) case.
      tool: 'You have no farming hoe fit for that crop.',
      // Player item lock (issue 3042, the v0.38.0 sync): fired instead of the
      // family shortfall line when the shortfall is caused solely by a locked
      // copy, so the denial names the real cause rather than reading as a
      // generic shortage (the crafting.reagentLocked twin). One line for all
      // five farming spends: the event does not say which leg was locked.
      locked: 'An item that would pay for that is locked.',
      // The farming go-live: the husk trade's range gate (convertHusks refuses
      // out of reach of a farmer NPC, professions/farmer_npcs.ts). Its own
      // leaf rather than `range` above, whose English names a crop bed.
      no_farmer: 'You must be near a farmer to trade husks for compost.',
      // The shared feast (professions/feast.ts): place refusals cover a
      // missing item or an already-active table; consume refusals cover a
      // stale or expired id, a picked-clean table, or a repeat diner. An
      // out-of-range lookup deliberately reuses feast_expired, and a
      // lock-caused shortfall reuses locked above.
      no_feast: 'You have no feast to set out.',
      feast_active: 'Your feast is already set out.',
      feast_expired: 'That feast is gone.',
      feast_finished: 'That feast has been picked clean.',
      feast_eaten: 'You have already eaten from that feast.',
    },
    // THE PLACED FEAST TITLES (professions/feast.ts), composed client-side off
    // the entity's templateId by src/ui/hud/professions/feast_title.ts, which is the ONE map
    // both the target frame and the floating world label read. In every one,
    // {name} is the PLACER'S raw player name, carried by the entity as a VALUE
    // and never translated (the gatherEvent.goldenHarvest finder-param
    // precedent).
    //
    // ONE KEY PER FEAST TIER, and that is decision K1 rather than decoration:
    // a raider standing at the table learns WHICH plate is on it from this
    // title, so an apex feast sharing the party feast's key would label a
    // Stonepot Feast as a Harvest Feast. The keys are LITERAL in that map
    // (never `...${id}Title`), so a re-key stays a local edit and the release
    // fill can see them. feastTitle itself is NOT reworded here, so no filled
    // locale row goes stale.
    feastTitle: "{name}'s Harvest Feast",
    // The three apex role feasts (masterwrought Phase 11k). Each name is the
    // shipped apex plate it serves plus the mechanic word, so the role reads
    // off the table without inspecting the entity.
    stonepotFeastTitle: "{name}'s Stonepot Feast",
    warspiceFeastTitle: "{name}'s Warspice Feast",
    sageleafFeastTitle: "{name}'s Sageleaf Feast",
    // The placer's own confirmation, rendered from the text-free
    // farmFeastPlaced SimEvent (everyone else learns of the feast by seeing
    // the entity itself, so only the placer gets a line).
    feastPlacedLine: 'You set out your harvest feast.',
    // The farmer NPC's gossip row (the farming go-live): the one UI affordance
    // that sends convert_husks, offered in the dialog of every NpcDef carrying
    // the farmer flag (hud/quest/quest_dialog_controller.ts). The trade's own
    // feedback is the husksConverted line below and the denied toasts above.
    huskTrade: 'Trade husks for compost',
    // WCAG 2.5.3 label-in-name: the accessible name CONTAINS the visible
    // huskTrade label verbatim (speech-input users say what they see), so
    // the aria adds only the counterparty, never rewords the action. The
    // same containment rule binds every locale fill of this pair.
    huskTradeAria: 'Trade husks for compost with {name}',
    // The plant sheet (the bed-verbs phase): the window a press on a free
    // garden bed opens. Seed and supply names come from itemDisplayName and
    // the watch knob reuses the journal's careWatch label, so the copy here
    // is only what no other family owns: the title, the one Plant control,
    // the seed-row aria, and the no-sowable-seed empty state.
    plantSheet: {
      title: 'Plant a Crop',
      plant: 'Plant',
      sowAria: 'Sow {name}',
      empty: 'You have no seed you can sow at this bed.',
      // Intentional gathering PR1: the same window paints harvest mode for a
      // bed holding my plot, so the close control names the bed window, not
      // the plant sheet. Existing locale fills were refreshed in this change.
      close: 'Close the bed window',
    },
    // The husk trade's one line (the knobs phase): names BOTH sides of the
    // trade, what left the bags and what arrived, because the compost grant's
    // hub line stands down for it (silent + callerLogs, the #2430 one-line
    // rule). BOTH items splice as tokens ({husksName} is the husk item's own
    // localized link, exactly like {name}): hardcoding "withered husks" as
    // prose would drift from entities.items.withered_husks.name per locale
    // on any rename, and the xN form sidesteps English pluralization. The
    // quantity split follows the grant-line families above.
    husksConvertedLine: 'You trade {husksName} x{husks} for {name}.',
    husksConvertedLineQty: 'You trade {husksName} x{husks} for {name} x{qty}.',
    // The ready notice (the ready-notice phase), rendered on BOTH the ambient
    // banner and the chat log from one text-free farmReady event. Two
    // sentences, one per outcome, so a mixed notice reports both halves
    // honestly; a notice never repeats for the same plot, so each reads as
    // news rather than a standing reminder. {count} is a count of BEDS, not a
    // stack size, which is why these carry a spelled-out plural sibling
    // instead of the grant families' " xN" form.
    readyLine: 'A crop is ready to harvest.',
    readyLineQty: '{count} crops are ready to harvest.',
    // The failed-crop half. Says only that the crop is finished and lost, not
    // what it will pay: the husks arrive at the harvest, and the withered
    // harvest line above is where they get counted.
    readyWitheredLine: 'A crop withered in its bed.',
    readyWitheredLineQty: '{count} crops withered in their beds.',
  },
  // The Harvest Journal window: the farmer's read-only list of their own
  // planted beds. INFORMATIONAL ONLY, so nothing in here labels an action:
  // the plant and harvest verbs stay at the beds themselves and this window
  // sends no command, which is why there is no button copy but the entry
  // control and the close chrome.
  harvestJournal: {
    title: 'Harvest Journal',
    close: 'Close',
    listLabel: 'Planted crop beds',
    // The time cell, one arm per plot state. `growing` wraps whichever clock
    // arm below the remaining duration selected. READY IS ITS OWN ARM AND
    // COMES FROM THE AUTHORITY'S `status`, never from a countdown reaching
    // zero, which is what `finishing` is for: the deadline has passed on this
    // client's clock while the server still calls the plot growing, so the
    // line reports the wait honestly instead of promising a harvest that
    // would be refused.
    growing: 'Ready in {time}',
    ready: 'Ready to harvest',
    finishing: 'Finishing up',
    withered: 'Withered',
    // The in-dialog status line (role=status, the a11y batch): announced when
    // a row flips to ready UNDER an open journal, naming the crop(s); the
    // chat line reaches the log live region, but a reader standing in the
    // journal hears nothing there. {name} is the produce display name (a
    // comma-joined list when several flip on one repaint).
    readyAnnounce: 'Ready to harvest: {name}',
    // The clock arms, selected by scale in harvest_journal_view.ts. Token-only
    // on purpose: no colon string is ever hand-built, and a locale is free to
    // reorder the units or change the unit letters. The seconds value arrives
    // zero-padded, so the minute arms read 3m 07s.
    remainingDaysHours: '{days}d {hours}h',
    remainingHoursMinutes: '{hours}h {minutes}m',
    remainingMinutesSeconds: '{minutes}m {seconds}s',
    remainingSeconds: '{seconds}s',
    // Where the bed is. The patch's ZONE is the only localized location handle
    // farming content carries (patches and beds have ids, not names), so the
    // line pairs it with the bed's 1-based position in that garden; the
    // unknown arm covers a bed id no shipped patch claims (content drift
    // between a client and a newer server).
    bedLine: '{zone}, bed {index}',
    bedLineUnknown: 'Unknown bed',
    // The plant-time knobs this plot was paid for. Compost and the growth
    // tonic are real items and take their names from the item catalog, so
    // they need no copy here; the farmer's watch is a produce FEE with no
    // item of its own, which makes it the one knob that needs a name.
    careWatch: "Farmer's Watch",
    careNone: 'No extras',
    // The four derived growth stages (farmGrowthStage), shown on growing rows
    // so a journal line matches what the bed itself looks like in the world.
    stageSprout: 'Sprout',
    stageSeedling: 'Seedling',
    stageMaturing: 'Maturing',
    stageRipe: 'Ripe',
    // The two empty states. Gathering professions have no learn gate in this
    // game, so NEITHER sentence claims a plant would be refused: the skill-0
    // one simply says where to start, and the other says the list fills
    // itself.
    emptyTitle: 'No crops planted',
    emptyBody: 'Sow a seed in any garden bed and the plot appears here with its timer.',
    noviceTitle: 'You have not worked a garden bed yet',
    noviceBody:
      'Farming skill grows every time you bring in a crop. Sow a seed in any garden bed to begin.',
  },
  // Archetype title chrome (#1130, pair-named under Professions 2.0):
  // `label` heads the character-sheet title line, `none` is shown before the
  // zone-1 acceptance quest has ever been completed (no "Jack of All Trades"
  // fallback, just untitled), and `hobbyLabel` heads the hobby line (#1294).
  // The title NAMES live under archetypePair below, keyed by canonical pair id.
  archetypeTitle: {
    none: 'None',
  },
  // Pair-named archetype titles (Professions 2.0): one named title per
  // selectable adjacent-pair attunement, keyed by the CANONICAL PAIR ID from
  // src/sim/professions/archetype.ts ARCHETYPE_PAIR_TARGETS (the two majors
  // joined by '+' in CRAFT_RING order); keep both in sync. These replace the
  // retired per-craft practitioner titles (Armorer, Weaponsmith, ...).
  archetypePair: {
    'engineering+alchemy': 'Bombardier',
    'alchemy+cooking': 'Apothecary',
    'cooking+leatherworking': 'Trapper',
    'leatherworking+tailoring': 'Outfitter',
    'tailoring+inscription': 'Inkweaver',
    'inscription+enchanting': 'Arcanist',
    'enchanting+jewelcrafting': 'Gembinder',
    'jewelcrafting+weaponcrafting': 'Bladewright',
    'weaponcrafting+armorcrafting': 'Smith',
    'armorcrafting+engineering': 'Gearwright',
  },
  // Per-craft display names, keyed by the same craft id as CRAFT_RING
  // (src/sim/content/professions.ts); keep both in sync. Used wherever a CRAFT
  // (not a title) is meant: the hobby line, identity-card skill rows and
  // nudges, crafting-window section headers, and combo requirement labels.
  craftName: {
    armorcrafting: 'Armorcrafting',
    weaponcrafting: 'Weaponcrafting',
    jewelcrafting: 'Jewelcrafting',
    alchemy: 'Alchemy',
    engineering: 'Engineering',
    cooking: 'Cooking',
    inscription: 'Inscription',
    enchanting: 'Enchanting',
    tailoring: 'Tailoring',
    leatherworking: 'Leatherworking',
  },
  // Per-enchant display names (Professions 2.0), keyed by the same
  // enchant id as content/enchants.ts ENCHANTS; keep both in sync. This is the
  // FIRST render sink for EnchantDef.name (it never rendered before), resolved
  // by enchant_apply_view.ts enchantNameKey in the Apply Enchant picker; never
  // the raw def name in the DOM.
  enchantName: {
    enchant_weapon_lastflame_zeal: "Last Flame's Zeal",
    enchant_weapon_might: 'Weapon Etching: Might',
    enchant_weapon_intellect: 'Weapon Etching: Spellpower',
    enchant_offhand_stamina: 'Offhand Etching: Stamina',
    enchant_helmet_fortitude: 'Helmet Etching: Fortitude',
    enchant_neck_spirit: 'Necklace Etching: Spirit',
    enchant_shoulder_agility: 'Shoulder Etching: Agility',
    enchant_chest_stamina: 'Chest Etching: Stamina',
    enchant_waist_stamina: 'Belt Etching: Stamina',
    enchant_legs_stamina: 'Leg Etching: Stamina',
    enchant_gloves_agility: 'Glove Etching: Agility',
    enchant_gloves_intellect: 'Glove Etching: Spellpower',
    enchant_feet_agility: 'Boot Etching: Agility',
    enchant_ring_spirit: 'Ring Etching: Spirit',
    enchant_weapon_agility: 'Weapon Etching: Agility',
    enchant_helmet_intellect: 'Helmet Etching: Intellect',
    enchant_helmet_armor: 'Helmet Etching: Reinforcement',
    enchant_neck_intellect: 'Necklace Etching: Intellect',
    enchant_neck_agility: 'Necklace Etching: Agility',
    enchant_shoulder_strength: 'Shoulder Etching: Strength',
    enchant_shoulder_intellect: 'Shoulder Etching: Intellect',
    enchant_chest_spirit: 'Chest Etching: Spirit',
    enchant_chest_armor: 'Chest Etching: Reinforcement',
    enchant_waist_strength: 'Belt Etching: Strength',
    enchant_waist_agility: 'Belt Etching: Agility',
    enchant_legs_intellect: 'Leg Etching: Intellect',
    enchant_gloves_strength: 'Glove Etching: Strength',
    enchant_feet_strength: 'Boot Etching: Strength',
    enchant_feet_stamina: 'Boot Etching: Stamina',
    enchant_ring_strength: 'Ring Etching: Strength',
    enchant_ring_agility: 'Ring Etching: Agility',
    enchant_ring_intellect: 'Ring Etching: Intellect',
    enchant_weapon_greater_might: 'Weapon Etching: Greater Might',
    enchant_weapon_greater_spellpower: 'Weapon Etching: Greater Spellpower',
    enchant_helmet_greater_fortitude: 'Helmet Etching: Greater Fortitude',
    enchant_chest_greater_stamina: 'Chest Etching: Greater Stamina',
    enchant_legs_greater_stamina: 'Leg Etching: Greater Stamina',
    enchant_gloves_greater_agility: 'Glove Etching: Greater Agility',
    enchant_weapon_runed_edge: 'Weapon Etching: Runed Edge',
    enchant_weapon_runed_focus: 'Weapon Etching: Runed Sigil',
    enchant_chest_runeweave: 'Chest Etching: Runed Weave',
    enchant_legs_runed_hide: 'Leg Etching: Runed Hide',
    enchant_helmet_runed_links: 'Helmet Etching: Runed Links',
    // The Lucent (apex) tier. The first four follow the slot-and-effect
    // formula every row above uses (the weapon int twin landed with the
    // phase 10 QA D10-D1 ruling); Lucent Infusion is a registered standalone
    // name, so it takes no slot prefix even though it targets a slot.
    enchant_weapon_lucent_might: 'Weapon Etching: Lucent Might',
    enchant_weapon_lucent_spellpower: 'Weapon Etching: Lucent Spellpower',
    enchant_chest_lucent_stamina: 'Chest Etching: Lucent Stamina',
    enchant_feet_lucent_agility: 'Boot Etching: Lucent Agility',
    enchant_lucent_infusion: 'Lucent Infusion',
    enchant_offhand_spirit: 'Offhand Etching: Spirit',
    enchant_feet_shadowstride: 'Boot Etching: Shadowstride',
    enchant_gloves_forged_might: 'Glove Etching: Forged Might',
    // The four learned faction formulas (docs/design/factions.md).
    enchant_weapon_riftwalkers_grace: "Riftwalker's Grace",
    enchant_weapon_dawnfire_etching: 'Weapon Etching: Dawnfire',
    enchant_weapon_dawns_benediction: "Weapon Etching: Dawn's Benediction",
    enchant_weapon_piston_drive: 'Weapon Etching: Piston Drive',
  },
  enchantDescription: {
    enchant_weapon_lastflame_zeal:
      "Your landed melee attacks can grant 50 Strength for 15 sec and heal you for 200 health. Healing modifiers apply. Each hit rolls 1% per 0.6 sec of the striking weapon's base speed. No internal cooldown. Both hands share one buff; any trigger refreshes it, and it never stacks. Ranged attacks do not trigger this effect. In Cat Form, auto attacks roll at the 1 sec paw speed instead. Cat Form and Bruin Form strikes and finishers roll at the weapon's own speed; Sweeping Claws rolls once per cast, not once per target.",
    enchant_weapon_riftwalkers_grace:
      "Your landed melee attacks can grant 60 Agility and 2% faster melee attacks for 15 sec. Each hit rolls 1% per 0.6 sec of the striking weapon's base speed. No internal cooldown. Both hands share one buff; any trigger refreshes it, and it never stacks. Ranged attacks do not trigger this effect. In Cat Form, auto attacks roll at the 1 sec paw speed instead. Cat Form and Bruin Form strikes and finishers roll at the weapon's own speed; Sweeping Claws rolls once per cast, not once per target.",
    enchant_weapon_dawnfire_etching:
      'Permanently etches a weapon with 18 Spell Power. Spell Power also counts toward Healing Power. A flat bonus; it does not scale.',
    enchant_weapon_dawns_benediction:
      'Permanently etches a weapon with 34 Healing Power. Healing Power raises heals only, never spell damage. A flat bonus; it does not scale.',
    enchant_weapon_piston_drive:
      'Permanently etches a two-handed weapon with 12 Strength and 25 Critical Strike Rating. Cannot be applied to a one-handed weapon. A flat bonus; it does not scale.',
  },
  factionRewards: {
    hearthstoneUnattuned:
      'Your Allied Hearthstone is not attuned. Speak with an allied quartermaster or use it in an allied hub.',
    hearthstoneBound: 'Your Allied Hearthstone is now attuned to {hub}.',
    hearthstoneTransport: 'The hearthstone transports you to {hub}.',
    itemCooldown: 'That item is not ready yet ({minutes} min remaining).',
    alliedHearthstoneUse:
      'Use: Teleports you to your attuned faction hub. (10 sec cast, 15 min cooldown)',
    alliedHearthstoneAttuned: 'Attuned to: {hub}',
    hub_none: 'None (Use near a faction hub to attune)',
    hub_rift_watch: 'Drifthaven (The Rift Watch)',
    hub_church_order: 'Eastbrook Vale (The Church Order)',
    hub_automatons: 'Wyrmwatch (The Automatons)',
    riftGliderUse:
      'Use: Unfolds the glider, slowing falling speed for 30 sec. Landing or taking damage cancels the effect. (2 min cooldown)',
    targetDummyUse:
      'Use: Deploys a mechanical target dummy in the open world for 2 minutes to practice combat abilities. (5 min cooldown)',
    battleStandardUse:
      'Use: Plants the Consecrated Dawn Battle Standard for 5 min. Players out of combat within 15 yards of it regenerate 10% more health, and mana users also restore mana equal to 5% of their Spirit, every 2 sec. Staying near it for 10 sec grants Blessing of the Dawn, increasing Strength, Agility, Stamina, Intellect, and Spirit by 5% for 30 min. (5 min cooldown)',
    shockBombUse:
      'Use: Throws a shock bomb up to 30 yards, dealing 120 to 160 Nature damage to all enemies within 5 yards. (1 min cooldown)',
    invisibilityUse: 'Use: Shrouds you in stealth for 6 sec. (2 min cooldown)',
    armorKitUse: 'Use: Reinforces your chest armor, increasing Armor by 12 for 1 hour.',
    sharpeningStoneUse:
      'Use: Sharpens your main hand weapon, increasing Attack Power by 6 for 30 min.',
    manaElixirUse: 'Use: Increases Spirit by 6 for 1 hour.',
  },
  // Professions window (Professions 2.0): the read-only craft-wheel
  // window. Craft and pair NAMES resolve through craftName / archetypePair
  // above; these keys are the window's own chrome. Wording follows the
  // crafting identity card family (crafting.identity.*).
  professions: {
    title: 'Professions',
    close: 'Close professions',
    // The corpse examine entry (intentional gathering PR1): the keyboard,
    // pad and touch route to the corpse choice popup, since Tab targeting
    // skips dead mobs. The button opens the CHOICE; the popup's own Harvest
    // control is the only thing that gathers, and the hint says so.
    harvestBodyButton: 'Harvest a body',
    harvestBodyHint:
      'Opens the choice for a body in reach that can still be harvested. Nothing is gathered until you choose.',
    ringAria: 'Craft wheel',
    skillsHeader: 'Craft skills',
    gatheringHeader: 'Gathering',
    perksHeader: 'Perks',
    identityHeader: 'Identity',
    roleMajor: 'Major',
    roleHobby: 'Hobby',
    roleDormant: 'Dormant',
    roleUnattuned: 'Unattuned',
    ceilingUnlimited: 'No empowerment cap',
    ceilingRare: 'Rare cap',
    ceilingCommon: 'Common cap',
    skillValue: '{skill} / {max}',
    // The slotted tool effect under a gathering row. Charges are shown as a
    // fraction of what the slot was MINTED with, which depends on the rarity of
    // the tool it went onto, so the denominator is per-slot and not a constant.
    toolEffectCharges: '{charges} of {max} charges',
    // Said in words rather than as "0 of 30": a bare zero reads like a broken
    // tool, and the tool is fine. Only the effect is spent, and it recharges.
    toolEffectSpent: 'Spent, needs recharging',
    // The last-charge FCT self-note (the UX pass), fired off the
    // gatherResult event's effectDepleted flag: the harvest that spent the
    // final charge says so instead of letting the effect expire silently.
    toolEffectDepleted: 'Tool effect spent',
    // The recharge cost preview beside the button (the UX pass): the priced
    // material and count the resolver would charge right now. Ceil-priced,
    // so the marginal top-up (one charge short) honestly reads one full
    // material.
    toolEffectRechargePrice: 'Recharge: {count} x {material}',
    // The R40 prompt-mode surfaces. The toggle configures the NEXT slot
    // action's mint; the chip marks a LIVE 'prompt' slot; the dialog is the
    // per-use ask (accept spends the charge, decline still gathers, and the
    // body says so, because a dialog whose cancel still acts must never
    // surprise).
    toolEffectModeAsk: 'Ask each use',
    toolEffectModePrompt: 'Asks each use',
    toolEffectConfirmTitle: 'Use {effect}?',
    // Count-neutral on purpose (the phase 14 QA): "one of {charges}
    // charges" read "one of 1 charges" on the last charge, the moment the
    // prompt matters most. The label form carries the number without
    // pluralization; the zh fills already phrased it this way, and the
    // ja/ko/ru fills were re-worded off the same partitive in the fix
    // round (the reword-staleness rule: an English reword re-reads every
    // overlay it invalidates).
    toolEffectConfirmBody:
      'Spend a charge on this harvest? Declining still gathers, without the bonus. Charges left: {charges}.',
    toolEffectConfirmAccept: 'Use a Charge',
    toolEffectConfirmDecline: 'Gather Without',
    // The TOOL_EFFECTS catalog by id (src/sim/content/professions.ts). Three
    // are slottable today (gatherers_cache, artisans_eye, makers_charm):
    // slotToolEffectRefused refuses every respawnSpeed-kind effect
    // (quickening_charm) on every profession, so no shipped UI path offers
    // that one; its name is still reachable through the refusal line, which
    // echoes a hand-sent effectId, so the key stays localized. The sim is
    // language-agnostic and emits the id; these are where it becomes a name.
    toolEffectName: {
      gatherersCache: "Gatherer's Cache",
      artisansEye: "Artisan's Eye",
      quickeningCharm: 'Springback Charm',
      makersCharm: "Maker's Charm",
    },
    // Tool-effect charm tooltip copy (src/ui/tool_effect_tooltip.ts): what each
    // charm does, how to slot it, and the charge ladder. Shared by item tooltips
    // (bags / bank / crafting / market) and the Professions window hover card so
    // a player never has to discover the system by trial and error. Bonus lines
    // track applyEffectBonus kinds in professions/tools.ts; charge numbers come
    // from TOOL_EFFECTS.startingDurability and RARITY_DURABILITY_BONUS.
    toolEffectTooltip: {
      kind: 'Tool charm',
      bonus: {
        gatherersCache: '+1 yield per harvest while charged.',
        artisansEye: 'Raises the harvest grade by 1 tool tier while charged.',
        // Catalog-only today: slotToolEffectRefused refuses every respawnSpeed
        // effect until the arm is wired. The name still appears on hand-sent
        // refusal lines, so the bonus copy stays honest about the catalog claim.
        quickeningCharm: 'Shortens the node respawn timer it triggers.',
        // Profession-dependent, and the tooltip says so because the player
        // chooses the tool AFTER reading it. Farming caps a quantity effect
        // at +1 (FARM_EFFECT_BONUS_PICK_CAP, masterwrought DECISION C);
        // mining, logging and herbalism pay the catalog's full 2.
        makersCharm: '+2 yield per harvest while charged, or +1 on a farming tool.',
      },
      howToSlot:
        'Slot onto a mining, logging, herbalism, or farming tool from the Professions window. Consumed when slotted.',
      charges: 'Starts with {base} charges on a common tool (+{bonus} per rarity rung).',
      landOnly: 'Does not slot on fishing rods.',
      openProfessions: 'Open Professions to slot this onto a gathering tool.',
    },
    // Mobile-station tool tooltip copy (src/ui/hud/professions/mobile_station_tooltip.ts):
    // what placing the Master's Field Forge does, the party-share radius,
    // the duration, and the replace rule. {radius} interpolates
    // STATION_RADIUS and {minutes} derives from
    // MOBILE_CRAFTING_STATION_DURATION_TICKS (content/professions.ts), so
    // the copy tracks the live constants, never hardcoded numbers.
    mobileStationTooltip: {
      // {station} is the localized stationName.* noun derived from the def's
      // own stationCraftId, so a second placeMobileStation item names its own
      // station kind rather than inheriting the forge copy.
      kind: 'Field station',
      use: 'Places a party-shared {station} at your feet.',
      radius: 'You can craft at it from anywhere; party members must be within {radius} yards.',
      duration: 'Lasts {minutes} minutes.',
      notConsumed: 'Never consumed.',
      replace: 'Placing replaces your active field station, including a specialty-placed one.',
    },
    // The toolEffectResult event's chat lines (the acquisition craft): one
    // line per outcome, rendered off ids only (the event is text-free).
    // {effect} and {profession} splice localized names; {material} splices a
    // clickable item link, the craftedToast idiom.
    // The slot/recharge buttons on a gathering row. The slot label names the
    // charm it consumes; the recharge label stays bare because it sits on the
    // effect's own line.
    toolEffectSlotButton: 'Slot {effect}',
    toolEffectRechargeButton: 'Recharge',
    toolEffectSlotted: '{effect} slotted on {profession}.',
    toolEffectSlotInvalid: '{effect} cannot be slotted there.',
    toolEffectNoTool: 'You need a real {profession} tool first.',
    toolEffectNoCharm: 'You need a crafted {effect} charm in your bags.',
    toolEffectNoGain: '{effect} is already slotted and fully charged.',
    toolEffectRecharged: '{effect} recharged: {material} x{count} consumed.',
    toolEffectRechargeNoSlot: 'No effect is slotted on {profession}.',
    toolEffectRechargeFull: '{effect} is already fully charged.',
    // The R47 distinction: the slot is at everything the carried tool can
    // fill, but its own ceiling is higher, so the line points at the tool
    // rather than claiming the slot is full.
    toolEffectRechargeToolCapped: 'Carry a better {profession} tool to charge {effect} further.',
    toolEffectRechargeMaterials: 'Recharging {effect} needs {material} x{count}.',
    // In-progress readouts for the four crafting/gathering-service actions plus
    // tool-effect recharging (social/chat_readouts.ts describeActiveAction):
    // countdown chat lines shown while the action channels.
    craftingProgress: 'You are crafting: {remaining}s of {total}s remaining.',
    disenchantingProgress: 'You are disenchanting: {remaining}s of {total}s remaining.',
    enchantingProgress: 'You are enchanting: {remaining}s of {total}s remaining.',
    salvagingProgress: 'You are salvaging: {remaining}s of {total}s remaining.',
    rechargingToolEffectProgress:
      'You are recharging a tool effect: {remaining}s of {total}s remaining.',
    tierPipAria: 'Tier {tier}',
    nextUnlockTier: '{points} points to the next tier: masterwork odds improve',
    nextUnlockSpecialized: '{points} points to Specialized: material costs drop',
    nextUnlockMastered: 'Mastered, for now',
    perkSpecializedLine: '{craft}: Specialized, material costs -{pct}%',
    perkSpecializedAt: 'Specializes at {threshold} skill',
    switchCost: 'Next archetype switch costs {cost} amends',
    syncing: 'Waiting for your profession data from the realm.',
    tutorialLine: 'Reach {target} skill in any craft to unlock your first tier.',
    ctaHeader: 'Next step',
    ctaRaise: 'Keep raising {craft}: {points} more points to the next tier.',
    ctaRaiseSpecialized:
      'Keep raising {craft}: {points} more points to Specialized, and material costs drop.',
    ctaStart: 'Craft or gather with any profession to begin.',
    unattunedIdentity:
      'You are not yet attuned to an archetype. Raise your crafts and complete an attunement to choose your pair.',
    nudgeNearTier: '{craft}: {points} points from the next tier',
    nudgeDormant: 'Your {craft} knowledge lies dormant',
    hobbyLabel: 'Hobby: {craft}',
    majorsLabel: 'Majors: {a} and {b}',
    pairsHeld: 'Pairs held: {count}',
    returnsLabel: 'Returns: {count}',
    retentionFooter: 'Returns on respec: 60% of skill kept.',
    tutorialLink: 'Profession tutorial',
  },
  // Crafting window (#1127): the minimal common-tier crafting action, one row
  // per known recipe, a Craft button enabled only when every reagent is held.
  // The pinned-recipe HUD tracker (#recipe-tracker) and the crafting window's
  // pin chip that fills it. The collapsed tally reuses hudChrome.questTracker.count.
  recipeTracker: {
    trackerLabel: 'Recipes',
    collapseHint: 'Collapse recipe tracker',
    expandHint: 'Expand recipe tracker',
    pin: 'Pin',
    unpin: 'Unpin',
    pinFull: 'The recipe tracker is full (up to {cap} recipes)',
    pinAria: 'Pin {name} to the HUD tracker',
    unpinAria: 'Unpin {name} from the HUD tracker',
    haveNeed: '{have}/{need}',
    resultCount: '{name} x{count}',
  },
  crafting: {
    title: 'Crafting',
    close: 'Close crafting',
    // The gossip-dialog Crafting option on a station master: opens the
    // crafting window straight to the master's own craft tab. {craft} in the
    // aria is the localized craft name (craftName above).
    dialogOption: 'Crafting',
    dialogOptionAria: 'Open the crafting window for {craft}',
    // Craft Cast System Phase 2: button label while this recipe's cast runs.
    crafting: 'Crafting',
    // Phase 3 batch craft: primary action with the row qty, and mats-limited max.
    create: 'Create',
    createAll: 'Create All',
    createAllAria: 'Create the maximum number of this recipe from materials held',
    // Qty stepper group for one recipe row.
    qtyRowAria: 'Craft quantity',
    qtyDecreaseAria: 'Decrease craft quantity, currently {count}',
    qtyIncreaseAria: 'Increase craft quantity, currently {count}',
    qtyValueAria: 'Craft quantity, {count}',
    // The gathering-goal Track control (Intentional Gathering PR4): its OWN
    // quantity stepper, deliberately separate from the craft-batch qty group
    // above (which clamps to the current mats-fit and so cannot express a
    // shortage to plan a goal around). Track REPLACES the current goal.
    goalQtyRowAria: 'Goal quantity',
    goalQtyDecreaseAria: 'Decrease goal quantity, currently {count}',
    goalQtyIncreaseAria: 'Increase goal quantity, currently {count}',
    trackGoalButton: 'Track',
    trackGoalButtonAria: 'Track {count} crafts of {name} as your gathering goal',
    // Batch progress on the in-window strip ({remaining} / {total} localized).
    batchRemaining: '{remaining} of {total} remaining',
    batchRemainingAria: '{remaining} of {total} crafts remaining',
    // Compact row chip for expected cast time ({seconds} is a localized number).
    durationChip: '{seconds}s',
    // Accessible duration line (aria + tooltip); {seconds} is a localized number.
    durationAria: 'Cast time: {seconds} seconds',
    // In-window progress strip accessible name.
    progressAria: 'Craft progress',
    // Polite live-region lines for cast start / complete / cancel.
    announceStart: 'Crafting {name}',
    announceComplete: 'Finished crafting {name}',
    announceCancel: 'Crafting cancelled',
    reagentsNeeded: 'Requires:',
    reagentLine: '{name} x{have}/{required}',
    // The fine-substitution suffix (the UX pass): appended to a reagent line
    // when base stock runs short and the craft would spend fine grades (the
    // D8 downward substitution, 2x gather value), so the spend is stated
    // before the click instead of silent after it.
    reagentFineSub: '(spends {count} fine-grade)',
    // The craft-from-vault suffix (Bank Storage Phase 04): appended to a
    // reagent line when carried stock runs short and the craft would draw the
    // remainder from the Materials Vault (carried always drains first), so
    // the vault spend is stated before the click, exactly like the
    // fine-substitution suffix above. Rendered only while the world reports
    // vault draw available here (craftVaultStock non-null).
    reagentVaultDraw: '(draws {count} from your vault)',
    // The ordinary-grade note (the Bronze Hoe report, "doesn't recognize
    // that I am holding wheat"): appended to an UNSATISFIED reagent line when
    // the recipe asks for a fine grade and the player holds its plain twin.
    // A fine reagent is never met by the ordinary grade (one-directional for
    // node grades, no substitution at all for farm produce), and the bare
    // 0/4 said nothing about why. {name} is the ordinary twin's localized name.
    reagentOrdinaryHeld: '({name} held: {count}, but only the fine grade counts here)',
    // The place-blocked note (Phase 04 QA): rendered once at the top of the
    // recipe list when the world reports vault draw BLOCKED here
    // (craftVaultStock null: an instanced context) AND some reagent row is
    // short, so a row the vault would have satisfied in town never reads as
    // a bare red count with no reason (the stationOutOfRange precedent).
    // Neutral phrasing on purpose: it must stay true for a player who has
    // never unlocked the vault.
    vaultUnreachable: 'The Materials Vault is out of reach here.',
    // The #1301 gold-sink fee (src/sim/professions/crafting.ts
    // resolveCraftForRecipe), charged on every successful craft but never
    // shown anywhere before this: {fee} is the already-localized formatMoney
    // string, so no separate number param is needed. "Each" matters because
    // the row's Create and Create All controls can submit multi-craft batches.
    craftFeeLine: 'Craft fee: {fee} each',
    empty: 'No recipes known yet.',
    materialsFooter:
      'Materials in your vault are drawn automatically. Learn more recipes at the station.',
    resultAria: 'Craft {name}',
    // The SOLE player-visible line for a craft grant (#2430). The grant hub's
    // own 'loot' event no longer prints its "You receive:" line for a craft
    // (the loot event's callerLogs flag), so this line carries everything it
    // used to: {name} is spliced as a clickable, quality-colored item link,
    // and the Qty variant carries the output count of a resultCount > 1
    // recipe, which used to be visible only through the hub line's " xN".
    craftedToast: 'Crafted: {name}',
    craftedToastQty: 'Crafted: {name} x{qty}',
    insufficientMaterials: 'You do not have the materials for that.',
    // Player item lock (issue 3042): fired instead of insufficientMaterials
    // when the reagent shortfall is caused solely by a locked copy, so the
    // denial names the real cause rather than reading as a generic shortage.
    reagentLocked: 'A reagent for that is locked.',
    unknownRecipe: 'That recipe does not exist.',
    comboRequirementUnmet:
      'You do not have both required crafts at the required tier for that recipe.',
    comboRequires: 'Attunement: {craftA} + {craftB}, tier {tier}.',
    comboMet: 'Ready.',
    comboSyncing: 'Checking realm attunement.',
    comboNotAttuned: 'Choose an archetype pair first.',
    comboWrongPair: 'Activate this exact pair to craft it.',
    comboTierUnmet: 'Raise both major crafts to the required tier.',
    // Named tier_unmet guidance: {crafts} is the localized
    // craft-name list of ONLY the under-tier crafts, so the player can tell
    // which one to raise from the row alone. comboTierUnmet above stays the
    // defensive fallback when the eligibility result names no craft.
    comboTierUnmetNamed: 'Raise {crafts} to tier {tier}.',
    professionChoice: 'Profession choice',
    noProfessionChoice: 'No valid profession choice is currently available.',
    // One selectable pair in the attunement quest dropdown: the pair archetype
    // name leading, the two major craft names kept visible for the choice.
    pairOptionLabel: '{pair} ({craftA} + {craftB})',
    attunementPreview:
      'Result: {title} title; {majorA} and {majorB} become uncapped majors; {hobby} becomes the rare-capped hobby; all other skill knowledge is retained but capped at common while dormant.',
    hobbyPreview:
      'Result: {hobby} becomes the rare-capped hobby. Both majors and all retained skill values stay unchanged.',
    // Professions 2.0: the escalating make-amends return cost, shown in
    // the attunement preview and on the identity card (closes the 2039 preview
    // gap). {cost} is requiredAmendsProgress at rest.
    attunementReturnCost:
      'If you leave this pair, returning to it later costs {cost} make-amends tasks.',
    identity: {
      title: 'Crafting Identity',
      syncing: 'Waiting for your crafting identity from the realm.',
      unattuned:
        'No archetype pair is active. Your knowledge is retained, but combo recipes require an attuned pair.',
      titleLabel: 'Title',
      majorsLabel: 'Majors',
      hobbyLabel: 'Hobby',
      historyLabel: 'History',
      history: '{pairs} pairs discovered, {returns} returns completed',
      roleMajor: 'Major',
      roleHobby: 'Hobby',
      roleDormant: 'Dormant knowledge',
      roleUnattuned: 'Unattuned',
      ceilingUnlimited: 'No empowerment cap',
      ceilingRare: 'Rare cap',
      ceilingCommon: 'Common cap',
      skillAria: '{craft}, skill {skill}, tier {tier}, {role}, {ceiling}',
      // RETIRED in place (phase 22): the visual column-header row died with
      // the row-family rework (rows self-label through their pill chips).
      // The four keys stay because their fills already exist in the
      // maintainer-owned overlays, which contributors never edit; drop the
      // keys and the overlay rows together in a maintainer pass.
      colCraft: 'Craft',
      colSkill: 'Skill',
      colRole: 'Role',
      colCap: 'Cap',
      // The uniform-chips caption over the skill rows (the option 3
      // collapse): shown when every craft shares one role and one cap, so
      // ten rows do not repeat the same two chips. M16: wordy, so the five
      // non-Latin fills land in the same change.
      allCrafts: 'All crafts',
      // aria-label for the capped, internally scrolling skill list (the
      // attuned card): the scroll region needs a name once it is focusable
      // for keyboard scrolling. M16 fills as above.
      skillListAria: 'Craft skills',
      tutorial:
        'First tier: reach skill {skill} in a craft. Successful recipes raise that craft without erasing knowledge elsewhere.',
      nearTier: '{craft} is {points} skill from its next tier.',
      dormantKnowledge:
        '{craft} knowledge is retained but dormant until its pair or hobby is active.',
    },
    // Professions 2.0 (supersedes the retired notAtHub key): denied
    // because the recipe is station-bound and the player is not at a station
    // of its type. {station} is the localized stationName.* value below.
    stationRequired: 'You must be at the {station} to craft that.',
    // THE PLACED MOBILE-STATION TITLE (professions/mobile_station_object.ts),
    // composed client-side off the entity's templateId by
    // src/ui/hud/professions/mobile_station_title.ts, the ONE leaf both the
    // target frame and the floating world label read. {name} is the PLACER'S
    // raw player name, a VALUE never translated (the feastTitle precedent);
    // {station} is the localized noun of what stands there: the placing item
    // (Grand Cauldron, Laden Hearth, Master's Field Forge) or, for a
    // specialization placement with no item, the stationName.* type noun.
    mobileStationTitle: "{name}'s {station}",
    // The six station display names (stations.ts StationType), resolved via
    // crafting_window.ts stationNameText, the craftName-table idiom.
    stationName: {
      forge: 'Forge',
      kitchens: 'Kitchens',
      apothecary: 'Apothecary',
      tannery: 'Tannery',
      loom: 'Loom',
      toolworks: 'Toolworks',
    },
    // Craft Cast System: already casting or consuming when craft_item arrives.
    // Cast duration paces craft-family actions (busy is the concurrent-cast
    // deny; the retired 'throttled' wire reason renders this same copy).
    busy: 'You are busy.',
    // #1299: the recipe exists but this player has not learned it yet.
    recipeNotLearned: 'You have not learned that recipe yet.',
    // #2350: denied because the output cannot fit the bags, even after the
    // reagents are consumed.
    noBagSpace: 'You do not have room for the crafted item.',
    // Masterwrought phase 07: a oncePerDay recipe already crafted inside the
    // current reset-day window (the Quickening Catalyst daily gate).
    dailyLimit: 'You can only craft that once per day.',
    // Phase 14, the refusal countdown: rendered INSTEAD of dailyLimit when
    // the craftResult refusal carried retryAfterSeconds (the host fed a live
    // reset clock); {duration} is duration_text.ts over that figure. Older
    // or calendar-less hosts keep the plain line above.
    dailyLimitRetry: 'You can only craft that once per day. Available again in {duration}.',
    // The oncePerDay row affordance label (chip, tooltip line, and aria
    // clause): states the limit BEFORE the attempt, where the dailyLimit
    // refusal above lands after. Kept non-wordy (no 4-plus lowercase run)
    // per M16, so no non-Latin fill is owed at PR tier.
    oncePerDay: 'Once per day',
    // Professions 2.0: crafting window legibility (skill requirement
    // line, skill-gain difficulty labels, hub-station badge) plus the
    // masterwork and tier-up celebration copy. Masterwork is a proc with
    // baked bonus stats; the copy never claims a quality-rank upgrade.
    // Rendered by the crafting window's recipe rows AND by a locked vendor row
    // in the goods grid (hud/vendor/vendor_window.ts), which reuses it so a
    // tool gated on gathering proficiency needs no second key saying the same
    // sentence. {craft} is a NAME slot, not a claim of craftness: the crafting
    // window passes a craft name, the vendor row a gathering profession name.
    // Rewording this restyles that vendor line too.
    skillReqLine: 'Requires {craft} {skill}',
    difficultyFull: 'Full skill gain',
    difficultyReduced: 'Reduced skill gain',
    difficultyMinimal: 'Minimal skill gain',
    difficultyNone: 'No skill gain',
    stationBadge: 'Station',
    // Supersedes the retired stationOutOfRange key: the crafting
    // window's out-of-range row note, naming WHICH station to walk to.
    stationOutOfRangeNamed: 'Move to the {station} to craft this.',
    // Professions 2.0: the per-section "learnable at a master"
    // discoverability hint, shown when the viewer has unlearned trainer recipes
    // for a craft. {master} is the resident master's name (entity i18n),
    // {station} the localized stationName.* value, {craft} the craftName.* value.
    learnMoreAtStation: '{master} at the {station} can teach you more {craft} recipes.',
    // The apex tier's restrained treatment (Masterwrought phase 14): the chip
    // marks the endgame rung, and the provenance line says where a KNOWN
    // recipe's pattern came from (the R8 channels, apex_recipe_view.ts; the
    // window lists known recipes only, so no line ever reveals an unlearned
    // one). perfectingLink is the apex GEAR rows' quiet door to the
    // Perfecting window; its accessible name is perfecting.openButtonAria,
    // which contains this visible label (WCAG 2.5.3).
    apexChip: 'Apex',
    apexPatternRaid: 'Its pattern is a rare raid trophy.',
    apexPatternRift: 'Its pattern is won on victorious high-rank Rift clears.',
    apexPatternVendor: 'The Heroic Quartermaster sells its pattern for Heroic Marks.',
    apexPatternDrop: 'Its pattern is found in the world.',
    perfectingLink: 'Perfecting',
    masterworkToast: 'Masterwork! {name}',
    masterworkZoneLine: '{crafter} crafted a masterwork {name}!',
    // Masterwrought phase 13, the orange promotion celebration
    // (craft_celebration_text_view.ts). {name} is the PLAYER-CHOSEN legendary
    // name and {player} the owner's character name: both interpolated VALUES,
    // never keys (the feast/makers-mark precedent). legendaryLine is the
    // personal line; legendaryZoneLine the soft zone-broadcast sibling on the
    // masterworkZoneLine sentence shape.
    legendaryLine: '{item} is reborn as {name}, a legend!',
    legendaryZoneLine: '{player} forged {item} into the legend {name}!',
    tierUpToast: '{craft} advanced to tier {tier}!',
    // Profession skill level-up (skill_level_toast_view.ts). skillUpToast is
    // the per-point chat line (and the polite announcer line) for every
    // floored craft or gathering skill climb. skillUpSubtext is the copper
    // milestone plate's detail line; the plate's title is the profession
    // name itself (already localized), so it carries no key. Distinct
    // presentation from character level-up and from craft tier-up (which
    // names the tier bucket, not the skill counter).
    skillUpToast: '{skill} skill increased to {level}!',
    skillUpSubtext: 'Skill increased to {level}!',
    // Professions 2.0 attunement + trend events (profession_event_lines
    // _core.ts). Trend nudge: the soft in-world hint that an unattuned crafter's
    // skills lean toward a pair; {archetype} is the pair's archetype title,
    // {master} the anchor master's name (the noMaster variant for the six ring
    // pairs with no seated master). attunedZoneLine mirrors masterworkZoneLine;
    // attunedBanner is the personal celebration banner naming the earned title.
    trendNudge:
      'Your hands are leaning toward the {archetype}. Its attunement waits with {master}.',
    trendNudgeNoMaster:
      'Your hands are leaning toward the {archetype}. Seek a craft master to take it up.',
    attunedZoneLine: '{name} has attuned as {archetype}!',
    attunedBanner: 'Attuned: {title}',
    // The one-time first-tier tutorial panel (profession_tutorial_view.ts),
    // fired the first time any craft crosses tier 1. Explains the tier cap that
    // just bit, the craft-wheel identity concept, and that masters offer
    // attunement quests. {skill} is the first-tier threshold.
    tierTutorial: {
      title: 'Your First Tier',
      tierCap:
        'A craft reaches its first tier at {skill} skill, and each tier improves what it can make. But a craft only climbs past rare work once it is one of your two majors.',
      radar:
        'Your professions form a wheel. Attune to an adjacent pair and those two crafts become uncapped majors, one craft across the wheel becomes a rare-capped hobby, and the rest lie dormant: their knowledge kept, but capped at common until you take them up again.',
      masters:
        'Craft masters in the towns offer attunement quests. Visit one to choose your pair whenever you are ready. Nothing you have learned is ever lost.',
      dismiss: 'Got it',
    },
    makersMark: 'Crafted by {name}',
    // The gathered-material sibling of makersMark, resolved by item
    // KIND (item_instance_tooltip.ts isGatheredProvenanceKind); same signer
    // payload, different wording.
    gatheredBy: 'Gathered by {name}',
    masterworkSeal: 'Masterwork',
    // (The standalone `enchantedLine` badge was retired: the enchanted state is
    // now attributed inline on the bonus stat lines it caused, through
    // hudChrome.itemTooltip.statEnchanted.)
    // Commissions and the Maker's Bond (Professions 2.0): the
    // per-craft opt-in control in the crafting window, and the two tooltip
    // lines a commissioned copy renders beside the soulbound line. The bound
    // line deliberately names no one (boundTo is an entity id, not a stable
    // cross-session identity).
    commissionToggle: 'Commission piece',
    commissionToggleHint: 'Binds to the first character to receive it in a trade.',
    commissionUnbound: 'Commission piece: binds to the first recipient',
    commissionBound: 'Commission piece: bound to its recipient',
  },
  marketWindow: {
    mixedListingsFooter:
      'The Merchant restocks common goods; player listings sit beside them at their asking price.',
  },
  // Bag-item context menu verbs (Professions 2.0): the row labels for
  // the right-click / touch action menu (bag_item_context_menu.ts). The first
  // row mirrors the classic left-click action (equip gear, use everything else);
  // the rest are the eligible enchanting actions.
  itemMenu: {
    use: 'Use',
    equip: 'Equip',
    disenchant: 'Disenchant',
    salvage: 'Salvage',
    applyEnchant: 'Apply Enchant',
    // The Sundered Essence extraction row (Masterwrought phase 04), offered
    // on raid-won epic GEAR only (bag_item_context_menu.ts isSunderable).
    sunder: 'Sunder',
    // The vendor right-click / tap menu's own default row (Sell, since that is
    // what it runs there) and its Sell all (N) row (bag_item_context_menu.ts
    // vendorSellContextActions), the total held across every bag.
    sell: 'Sell',
    sellAll: 'Sell all ({count})',
    viewSources: 'View sources',
    separateByGatherer: 'Separate by gatherer',
    takeChosenQuantity: 'Take out chosen quantity',
    combine: 'Combine material stacks',
    // The tracked epic/legendary copy's history row
    // (bag_item_context_menu.ts), which opens item_history_dialog.ts.
    itemHistory: 'Item history',
  },
  // The Item history prompt (item_history_dialog.ts, lines from
  // item_history_view.ts): the item's origin line (the itemTooltip keys
  // above), one row per later hand, the never-changed-hands note, and the
  // rolled-off count once the bounded chain has shed its oldest hands.
  itemHistory: {
    title: '{item}: history',
    passedTo: 'Passed to {name} on {date}',
    noTransfers: 'This item has never changed hands.',
    close: 'Close',
    // The accessible name of the visible "Item history" button beside a
    // trade offer row or a guild bank cell (item_history_dialog.ts
    // appendItemHistoryActionAfter): the visible label plus the item, so two
    // rows' buttons never share a name.
    openAria: 'Item history for {item}',
  },
  // Enchanting actions (Professions 2.0): the result toasts for the
  // disenchant / apply-enchant / salvage commands (enchanting_view.ts maps each
  // text-free SimEvent to one of these), the destroy-confirm copy (a stronger
  // body when the copy consumed is special), and the Apply Enchant picker chrome.
  // Craft Cast System Phase 5: concurrent-cast denies use per-action busy keys
  // (cast duration paces; the shared "too quickly" quota is retired).
  enchanting: {
    recipeNotLearned: 'Learn the formula before applying this enchant.',
    // The SOLE player-visible lines for these actions (#2430). The grant hub's
    // "You receive:" lines no longer print for a disenchant or a salvage yield
    // (the loot event's callerLogs flag), so the Yield variants below name the
    // reclaimed material as well as the consumed piece, or the player would be
    // told nothing about what came back. {item} and {material} are both
    // spliced as clickable, quality-colored item links. The plain
    // disenchantedLine / salvagedLine stay as the yield-free fallback for a
    // success carrying no resolvable material.
    disenchantedLine: 'You disenchant {item}.',
    disenchantedYield: 'You disenchant {item} into {material}.',
    disenchantedYieldQty: 'You disenchant {item} into {material} x{qty}.',
    // A rare-or-better disenchant also yields a typed bind-on-trade material.
    // That is a DIFFERENT item from the primary, so it takes its own line
    // rather than being folded into the sentence above (one line per distinct
    // granted item); rendering it from the event's secondaryCount is also what
    // collapses the sim's per-unit grant calls into this one line.
    disenchantedAlso: 'You also recover {material}.',
    disenchantedAlsoQty: 'You also recover {material} x{qty}.',
    salvagedLine: 'You salvage {item}.',
    salvagedYield: 'You salvage {item} into {material}.',
    salvagedYieldQty: 'You salvage {item} into {material} x{qty}.',
    enchantAppliedLine: 'You enchant {item} with {enchant}.',
    notHeld: 'You do not have that item.',
    notDisenchantable: 'You cannot disenchant that.',
    notSalvageable: 'You cannot salvage that.',
    // Player item lock (issue #3042): fired when the exact copy a salvage
    // targeted is locked. Distinct from notSalvageable, which means the item
    // type itself is never salvageable.
    salvageLocked: 'That item is locked.',
    // Craft Cast System Phase 4/5: cast busy gate when another cast is already
    // running (the retired 'throttled' wire reason renders the same copy).
    disenchantBusy: 'You are busy.',
    salvageBusy: 'You are busy.',
    enchantBusy: 'You are busy.',
    enchantWrongSlot: 'That enchant cannot be applied to that item.',
    enchantUnknown: 'That enchant does not exist.',
    enchantInsufficient: 'You do not have the materials for that enchant.',
    // #2350 capacity denials: each names ITS OWN action (the throttled-key
    // rule above), fired when the yields cannot fit the bags even after the
    // consumed copy and reagents are accounted for.
    disenchantNoSpace: 'You do not have room for the arcane materials.',
    salvageNoSpace: 'You do not have room for the salvaged materials.',
    enchantNoSpace: 'You do not have room for the enchanted item.',
    disenchantConfirmTitle: 'Disenchant {item}?',
    disenchantConfirmBody:
      'This destroys {item} and yields arcane materials. This cannot be undone.',
    disenchantConfirmBodySpecial:
      'This destroys a special copy of {item} (signed, masterwork, or enchanted) and yields arcane materials. This cannot be undone.',
    salvageConfirmTitle: 'Salvage {item}?',
    salvageConfirmBody:
      'This destroys {item} and yields crafting materials. This cannot be undone.',
    salvageConfirmBodySpecial:
      'This destroys a special copy of {item} (signed, masterwork, or enchanted) and yields crafting materials. This cannot be undone.',
    // The Sundered Essence extraction confirm (Masterwrought phase 04): same
    // destroy-confirm family as disenchant/salvage above, stronger body when
    // the consumed copy is special.
    sunderConfirmTitle: 'Sunder {item}?',
    sunderConfirmBody: 'This destroys {item} and yields Sundered Essence. This cannot be undone.',
    sunderConfirmBodySpecial:
      'This destroys a special copy of {item} (signed, masterwork, or enchanted) and yields Sundered Essence. This cannot be undone.',
    pickerTitle: 'Apply Enchant',
    targetTitle: 'Choose an item to enchant',
    noEnchants: 'No enchant uses this reagent.',
    noTargets: 'No eligible item to enchant.',
    // The tag on a WORN target row in the Apply Enchant picker: worn gear is
    // enchanted in place, so it lists alongside the bagged copies and needs to
    // say which equipment slot it is on ({slot} resolves through the shared
    // itemUi.slots labels, so Main Hand and Off Hand separate a dual-wielded
    // pair).
    wornTag: 'Worn ({slot})',
    // The same tag for an equipment key whose slot label is SHARED with another
    // key: both fingers read "Finger", so two rings listed at once produced two
    // identical rows and the player could not tell which finger a tap would
    // change (#2466). {index} is the 1-based position inside the shared-label
    // group (enchant_apply_view.ts slotIndex), so this reads "Worn (Finger 1)"
    // and "Worn (Finger 2)". One key, never the plain tag with a number glued
    // on: the order of a slot name and its ordinal is the translator's call.
    wornTagIndexed: 'Worn ({slot} {index})',
    // The Apply Enchant picker's section headers, in ladder order. The tier is
    // derived from the reagents alone (enchant_apply_view.ts enchantTier), so
    // these headers name the same ladder content/enchants.ts documents: the
    // dust/essence basics, the typed resonant tier, the shard-consuming
    // Greater tier, and the apex Lucent tier above it. Each header is named
    // for the enchants under it, which is why the apex row reads Lucent (what
    // every one of its enchants is called) rather than a tier word of its own.
    tier: {
      base: 'Base Enchants',
      runed: 'Runed Enchants',
      greater: 'Greater Enchants',
      lucent: 'Lucent Enchants',
    },
    // The disenchant confirm's expected-yield preview
    // (src/ui/hud/professions/disenchant_yield_view.ts), appended under the destroy warning so
    // an irreversible destroy states what it pays out first. The range shape
    // covers the sub-rare rng bonus arm and the epic/legendary secondary roll.
    yieldHeader: 'Expected materials:',
    yieldLineExact: '{count} {item}',
    yieldLineRange: '{min} to {max} {item}',
    // Enchant replacement (#2415): the two dedicated denies (the honest copy
    // that replaced the misleading notHeld fallback for an already-enchanted
    // target), the flagged replace-target row tags, and the replace confirm
    // dialog. {old} in the confirm body is the doomed enchant's name, or a
    // legacy copy's raw stat lines when the copy predates the enchant marker
    // and has no name to give. The no-refund line states the settled economy
    // ruling; the cost line states the reagents being paid before they are.
    alreadyEnchanted: 'That item is already enchanted.',
    sameEnchant: 'That item already has that enchant.',
    // The Lucent tier's two denies (Masterwrought phase 10), each naming the
    // real cause rather than the shared notHeld fallback: the Perfected-only
    // enchant aimed at an ordinary copy, and an enchant above the applier's
    // Enchanting skill. Both say what stands in the way, not what to do about
    // it: how a piece becomes Perfected is the Perfecting stage's own copy.
    notPerfected: 'Only a Perfected item can bear that enchant.',
    enchantSkillTooLow: 'Your Enchanting skill is too low for that enchant.',
    // Retired deny: bands take ring enchants now (rift/progression.ts). The
    // string stays so an older server's rift_gear reply still renders.
    riftGear: 'Riftbound bands take Rift gems, not enchants.',
    replaceTag: 'Replaces {enchant}',
    sameEnchantTag: 'Already applied',
    // The tag on the PLAIN twin of a mixed holding (#2421): one item id held
    // both plain and enchanted emits two rows under one item name, and without
    // this the pair differs only by the replace row HAVING a sub-line. Painted
    // on that twin alone (enchant_apply_view.ts mixedHolding), never on an
    // unambiguous plain row, so an ordinary target list stays tag-free.
    plainTag: 'Not enchanted',
    replaceConfirmTitle: 'Replace the enchant on {item}?',
    replaceConfirmBody: 'This replaces {old} on {item} with {new}.',
    replaceConfirmNoRefund:
      'The old enchant is destroyed. Its materials are not refunded. This cannot be undone.',
    // What the swap does NOT destroy (#2421). The sim's replace payload carries
    // the signature, the masterwork roll, and the bind state through
    // byte-identical, and the dialog previously named only what dies; {kept}
    // joins the trait labels below, and the whole line is omitted when the
    // victim carries none of them (a plain copy is never told its signature is
    // safe). One label per trait rather than one key per combination, the
    // replaceConfirmCost / replaceConfirmCostItem shape next door. Each label
    // reuses the vocabulary its own surface already taught the player: the
    // maker's mark from makersMark, the seal from masterworkSeal, and the bond
    // from the commission lines, never a raw ItemInstancePayload field name.
    replaceConfirmKeeps: 'Kept: {kept}',
    replaceConfirmKeepsSigner: "Maker's mark",
    replaceConfirmKeepsMasterwork: 'Masterwork bonus',
    // ONE label for both bind states. An armed lock (bindOnTrade) and an applied
    // one (boundTo) are the same bond, and this line says what the swap leaves
    // alone, not which state the bond is in; the item tooltip's commissionBound
    // / commissionUnbound lines own that distinction. Named for the mechanic the
    // tooltip and the unbind window already call it, so a player recognizes the
    // thing being preserved; it never names WHO it is bound to (boundTo is an
    // entity id, not a stable identity).
    replaceConfirmKeepsBond: 'Commission bond',
    // ONE label for the whole Perfecting family, the bond rule above: a
    // head-started copy's rank progress and a Perfected copy's stamp with its
    // bonus all survive a replace untouched (the marker-arm peel subtracts
    // only the old enchant's own share), and this line says the family is
    // safe rather than which state it is in; the item tooltip's Perfected /
    // Perfecting lines own that distinction.
    replaceConfirmKeepsPerfecting: 'Perfecting',
    replaceConfirmCost: 'Cost: {cost}',
    replaceConfirmCostItem: '{name} x{count}',
    replaceConfirmAccept: 'Replace',
  },
  // Recipe training window (Professions 2.0): a station master
  // teaches trainer-acquisition recipes for a tier-priced copper fee
  // (src/sim/professions/training.ts). Recipe result names resolve through
  // the item table, craft names through craftName above, so these keys are
  // only the window's own chrome plus the trainResult chat lines (the
  // 'trainResult' SimEvent is text-free; the client derives every name from
  // recipeId plus static content).
  training: {
    title: 'Training: {name}',
    close: 'Close training',
    empty: 'This master has nothing to teach.',
    free: 'Free',
    stateKnown: 'Known',
    stateTeachable: 'Available',
    stateLocked: 'Locked',
    // The in-flight state label on a teachable row whose learn command has
    // been sent but not yet answered (issue #2342).
    statePending: 'Learning',
    // The locked-row requirement line: {craft} is the localized craft name,
    // {skill} the flat skill threshold of the recipe's tier.
    requirement: 'Taught at {craft} {skill}',
    trainAria: 'Learn {name} for {fee}',
    // Accessible name of a pending row's disabled button: the visible
    // statePending pill never reaches AT through the aria-label above.
    pendingAria: 'Learning {name}',
    // The gossip-dialog Train option on a station master.
    dialogOption: 'Training',
    dialogOptionAria: 'Browse training from {name}',
    // trainResult chat lines. learned is the ONE success surface: no toast,
    // no sound cue (the grant-hub double-log trap).
    learned: 'Recipe learned: {recipe}',
    tierUnmet: 'You need {craft} {skill} to learn that recipe.',
    cannotAfford: 'You cannot afford that training.',
    notTaughtHere: 'That recipe is not taught here.',
    alreadyKnown: 'You already know that recipe.',
    outOfRange: 'You must be at the station to train.',
  },
  // Recipe pattern items (kind 'recipe'), the drop-side second way to learn a
  // recipe. Only the teaches line is new: the pattern tooltip's requirement
  // line reuses crafting.skillReqLine and its known line reuses
  // training.alreadyKnown above, since a pattern grants the same knowledge a
  // trainer does and must not word it a second way. {item} is the LOCALIZED
  // name of the item the taught recipe crafts (entity i18n, never a raw id).
  pattern: {
    teaches: 'Use: Teaches you how to craft {item}.',
    teachesEnchant: 'Use: Teaches you how to apply {enchant}.',
    // The materials line under each taught product: {label} is the crafting
    // window's own crafting.reagentsNeeded ("Requires:") and {list} a
    // formatList of reagent entries, so neither gets a second wording.
    reagents: '{label} {list}',
    reagent: '{name} x{count}',
  },
  // Maker's Bond unbind service window + result lines (Professions 2.0):
  // the station master's second gossip service beside training.
  // Item NAMES resolve through entity i18n, never through these keys; the
  // fee formats via formatMoney.
  unbind: {
    title: 'Unbinding: {name}',
    close: 'Close unbinding',
    intro: 'The master can release a commission piece from its bond, for a fee.',
    empty: 'You carry no bound commission pieces.',
    rowSub: 'Releases the bond; the piece binds again on its next trade.',
    unbindAria: 'Unbind {name} for {fee}',
    // The gossip-dialog Unbind option on a station master.
    dialogOption: 'Unbinding',
    dialogOptionAria: 'Unbind a commission piece with {name}',
    confirmTitle: 'Unbind Commission Piece',
    confirmBody: 'Unbind {name} for {fee}?',
    confirmOk: 'Unbind',
    confirmCancel: 'Cancel',
    // unbindResult chat lines. unbound is the ONE success surface: no toast,
    // no sound cue (the trainResult single-surface rule).
    unbound: 'Unbound {name} for {fee}. It will bind again on its next trade.',
    notEligible: 'That item cannot be unbound.',
    notBound: 'That item is not bound.',
    cannotAfford: 'You cannot afford the unbinding fee.',
    outOfRange: 'You must be at a crafting station to unbind.',
    // #2350: unbinding one copy out of a bound stack needs room for the
    // unbound copy it peels off.
    noSpace: 'You do not have room for the unbound copy.',
    // Masterwrought phase 12: the Perfecting bind (masterwrought R2) is not
    // a fee-reversible Maker's Bond; the resolver refuses unbind_perfecting.
    perfecting: 'A piece on the Perfecting track, or already Perfected, stays bound.',
  },
  // Commission order board (issue #1298): a lightweight job board layered
  // on the Maker's Bond above. Opened from a button in the crafting
  // window's header; no location gate, since opening/cancelling an order
  // carries no escrow. Chat lines answer commissionOrderResult (the
  // trainResult/unbindResult single-surface rule: one line, no toast).
  // The Perfecting window (Masterwrought phase 14): the apex rank track and
  // the orange promotion. Item and material NAMES resolve through entity
  // i18n, never through these keys; the player-chosen legendary name is a raw
  // VALUE (the D13-2 ruling), rendered esc'd standalone and only ever
  // interpolated as a {name} param, never composed into a catalog value.
  // The bind copy states the live mechanic exactly: fail-forward (a failed
  // attempt spends materials, never lowers rank), and a promotion is
  // permanent. The bind's OWN permanence is conditional and the copy says
  // only what holds: the unbind service refuses pieces with Perfecting
  // progress and Perfected pieces, so any bind with progress holds for
  // good, but a FAILED first attempt leaves a bound rank-0 copy with no
  // marker, which the Maker's Bond unbind can still clear for its fee (the
  // recorded rank-0 shape; whether the sim should close that hole is a
  // maintainer read in the Phase 14 QA ledger).
  perfecting: {
    swapTitle: 'Exchange Perfecting ranks',
    swapIntro:
      'Choose another owned piece from this collection. Exchange ranks at the matching crafting station, out of combat, with craft skill {skill}. No materials or failure roll.',
    swapChoose: 'Choose a second piece to preview the exchange.',
    swapRank: '{name}: rank {before} to {after}',
    swapAction: 'Review rank exchange',
    swapPending: 'Exchanging ranks',
    swapConfirm: 'Both pieces become permanently bound to you. Exchange their Perfecting ranks?',
    swapConfirmAccept: 'Bind and exchange ranks',
    swapPreserve:
      'Neither item is consumed. Names, cosmetic legendary promotion, and enchants stay on their original pieces. Equipment limits still apply.',
    swapEnchantInactive:
      'Its Perfected-only enchant becomes inactive until this piece is Perfected again.',
    swapEnchantActive: 'Its Perfected-only enchant becomes active again.',
    swapSuccess: 'Perfecting ranks exchanged. Both pieces are permanently bound.',
    swapInterrupted:
      "We could not confirm the exchange after reconnecting. Check both pieces' ranks before choosing another exchange.",
    swapChanged: 'The selected pieces changed. Choose them again and review the new ranks.',
    swapDead: 'You must be alive to exchange ranks.',
    swapBusy: 'Leave combat and finish your current action before exchanging ranks.',
    swapInvalid: 'These pieces have unsupported Perfecting progress and cannot exchange ranks.',
    swapSameRank: 'These pieces already have the same Perfecting rank.',
    swapSkill: "You need skill {skill} in this collection's craft.",
    swapStation: 'Move to the matching crafting station to exchange ranks.',
    swapLocked: 'Unlock both pieces before exchanging ranks.',
    enchantInactive:
      'Enchantment inactive: this piece must be Perfected. The enchantment is preserved.',
    title: 'Perfecting',
    close: 'Close the Perfecting window',
    openButton: 'Perfecting',
    openButtonAria: 'Open the Perfecting window',
    empty: 'You hold no Masterwrought piece. The apex recipes forge one.',
    wornChip: 'Worn',
    bagCopy: 'Bag copy {index} of {count}',
    rowRank: 'Rank {rank} of {ranks}',
    rowPerfected: 'Perfected',
    // The status-region announcements (role=status beside the repaint shell):
    // a landed rank, the Perfected stamp, and the landed promotion, for
    // assistive tech; the track and lead lines carry the visible state. Each
    // names the item: the window is aria-modal, so the chat notice outside
    // it is not in the reader's tree and this line stands alone.
    rankAnnounce: '{name} reaches Perfecting rank {rank} of {ranks}.',
    perfectedAnnounce: '{name} is now Perfected.',
    promotedAnnounce: '{name} is forged as {chosen}.',
    // The {name} the three lines above take when the mirrors name an item id
    // this client's catalog does not carry (a server/client content drift):
    // player copy never shows the raw id token. WORDY by M16, so the five
    // non-Latin overlays carry real fills.
    unknownItem: 'Unknown item',
    // The one announcement the refused same-copy edge owes while the naming
    // dialog is open (perfecting_window.ts, the sameSelectedCopy gate): the
    // selected copy could not be confirmed after a bag shift, the dialog
    // stays open and unlocked, and a re-submit sends the ref it was opened
    // for, so the reader is told to check before forging. WORDY (M16).
    namingSelectionUnconfirmed:
      'Your bags shifted: the piece being named could not be confirmed. Check the selection before you forge.',
    rowPromoted: 'Legendary',
    attemptCost: 'Attempt cost',
    promoteCost: 'Promotion cost',
    matCount: '{have} of {required}',
    skillNeed: 'Needs {craft} skill {skill}.',
    skillMet: 'Met.',
    skillUnmet: 'Not met.',
    skillSyncing: 'Checking your craft skill.',
    bindWarn: 'Your first perfecting attempt binds {name} to you.',
    bindWarnDetail:
      'Perfecting never lowers a rank: a failed attempt only spends its materials. A piece with Perfecting progress or a Perfected piece cannot be unbound, and a promotion is permanent.',
    bindConfirmText: 'Your first attempt binds {name} to you. Attempt anyway?',
    bindConfirmAccept: 'Bind and Attempt',
    bindConfirmCancel: 'Cancel',
    attempt: 'Attempt Perfecting',
    promote: 'Name and Promote',
    perfectedLead: 'Perfected. Give it a name to forge a legend.',
    promotedLine: 'A finished legend: nothing left to perfect.',
    equipBlocked: 'You could not equip it once promoted. Unequip the conflicting piece first.',
    nameTitle: 'Name the Legend',
    nameLabel: 'Inscribe a name for {name}. The name is permanent.',
    nameInputAria: 'Legendary name',
    nameHint:
      'Two to 32 characters: letters, spaces, apostrophes, and hyphens, starting with a letter.',
    nameCount: '{count} of {max}',
    nameSubmit: 'Forge the Legend',
    nameSubmitBusy: 'Forging',
    nameCancel: 'Cancel',
  },
  commissionBoard: {
    title: 'Commission Orders',
    close: 'Close commission orders',
    openButton: 'Orders',
    openButtonAria: 'Open the commission order board',
    intro: "Commission a crafter to make you a piece, or take on someone else's order.",
    // The "open a new order" form.
    formTitle: 'Open a Commission',
    recipeLabel: 'Item',
    recipeEmpty: 'You know no craftable equipment recipes yet.',
    scopeLabel: 'Who can accept',
    scopeOpen: 'Anyone (open board)',
    scopeCrafter: 'A specific crafter',
    crafterNameLabel: 'Crafter name',
    crafterNamePlaceholder: 'Character name',
    openSubmit: 'Post Order',
    // Section headings over the three row groups.
    sectionMine: 'My Requests',
    sectionToCraft: 'My Commissions',
    sectionBoard: 'Open Board',
    boardEmpty: 'No open orders right now.',
    mineEmpty: 'You have not opened any commissions.',
    toCraftEmpty: "You are not crafting anyone's order right now.",
    // One row's line: "{item} for {requester}" / "for {crafter}" when a
    // 'crafter'-scope order names a specific target.
    rowFor: '{item} for {requester}',
    rowTargeted: '{item} for {requester} (for {crafter})',
    acceptedBy: 'Accepted by {name}',
    // The crafter's-record quality signal on accepted rows (Masterwrought
    // phase 14): the label ahead of the two tPlural count phrases
    // (hudChrome.plurals.commissionMasterworks / commissionLegendaries).
    crafterRecordLabel: "Crafter's record:",
    statusOpen: 'Open',
    statusAccepted: 'Accepted',
    statusDelivered: 'Delivered',
    statusCancelled: 'Cancelled',
    statusExpired: 'Expired',
    cancelButton: 'Cancel',
    acceptButton: 'Accept',
    deliverButton: 'Deliver',
    deliverHint:
      'Craft the commissioned piece (with the commission toggle on), then come back here to deliver it.',
    // The gathering goal Track control (Intentional Gathering PR4): shown
    // beside Deliver on an order this viewer has accepted to craft.
    trackButton: 'Track',
    // commissionOrderResult chat lines, one success line per action (the
    // trainResult single-surface rule) plus the shared deny-reason set.
    opened: 'You post a commission order for {item}.',
    cancelled: 'You cancel the commission order for {item}.',
    accepted: 'You accept the commission order for {item}.',
    delivered: 'You deliver {item} to {name}.',
    denyUnknownRecipe: 'That recipe does not exist.',
    denyNotCommissionEligible: 'That recipe cannot be commissioned.',
    denyUnknownCrafter: 'No character by that name is known.',
    denySelfCrafter: 'You cannot commission yourself.',
    denyTooManyOpen: 'You already have too many open commission orders.',
    denyUnknownOrder: 'That commission order no longer exists.',
    denyOrderNotOpen: 'That commission order is no longer open.',
    denySelfOrder: 'You cannot accept your own commission order.',
    denyNotEligibleCrafter: 'That commission order was posted for someone else.',
    denyNotYourOrder: 'That is not your commission order.',
    denyOrderNotAccepted: 'That commission order has not been accepted yet.',
    denyNotYourAcceptance: 'You did not accept that commission order.',
    denyNotCrafted: 'Craft the commissioned piece first (with the commission toggle on).',
    denyOutOfRange: 'You must be near the requester to deliver a commission.',
    denyNoSpace: 'The requester has no room in their bags.',
  },
  // Dungeon Finder window (docs/prd/dungeon-finder.md). Dungeon, creature,
  // item, quest, and zone NAMES resolve through tEntity/world_entity_i18n,
  // never through these keys.
  // The Thornhollow Fields queue-pop prompt (src/ui/hud/battleground/
  // battleground_proposal_popup.ts). Counts only, never names: the ten have not
  // been introduced and a decline must not leak who was opposite.
  bgOffer: {
    title: 'Thornhollow Fields is ready',
    backfillTitle: 'Thornhollow Fields needs a fighter',
    backfillBody:
      'This battle is already under way. You will join the side that is short, and this match will not change your rating.',
    accepted: '{accepted} of {size} ready',
    remaining: '{seconds}s to answer',
    accept: 'Accept',
    decline: 'Decline',
    acceptedWait: 'Waiting for the others...',
  },
  finder: {
    groups: 'Groups',
    dungeonGuide: 'Dungeon Guide',
    backToGroups: 'Back to Groups',
    createGroup: 'Create Group',
    cancelCreate: 'Cancel',
    activeQueue: 'Your Queue',
    title: 'Dungeon Finder',
    close: 'Close',
    back: 'Back',
    syncing: 'Waiting for the realm...',
    tabCatalogue: 'Catalogue',
    tabQueue: 'Quick Match',
    tabBoard: 'Premade Groups',
    normal: 'Normal',
    heroic: 'Heroic',
    kindDungeon: 'Dungeon',
    kindRaid: 'Raid',
    kindSolo: 'Solo adventure',
    levels: 'Levels {min} to {max}',
    levelOne: 'Level {level}',
    // Group size renders through tPlural(hudChrome.plurals.finderPartySize).
    // The mm:ss clock separator is a token pattern, like every other HUD clock.
    clock: '{minutes}:{seconds}',
    // Count-plus-role composition ({count} tanks): a token pattern so a locale
    // owns the ORDER, never a `${n} ${label}` concat at the call site.
    roleCount: '{count} {role}',
    roleTank: 'Tank',
    roleHealer: 'Healer',
    roleDps: 'Damage',
    freeRoles: 'Any roles welcome',
    lockoutDaily: 'Daily lockout on the final boss',
    // The Ignivar raid rooms lock on the weekly reset, one lock per boss room
    // (wordy, M16: the five non-Latin fills land in this same change).
    lockoutWeekly: 'Weekly lockout on each boss',
    lockoutNone: 'No lockout',
    lockedFor: 'Locked for about {minutes} min',
    // A raid that locks per boss (the Smith's Heart), partly saved this week
    // (dungeon_finder_view.ts bossSavesFor). Wordy (M16): non-Latin fills in
    // the overlays.
    bossSaves: 'Bosses saved this week: {saved} of {total}',
    attunement: 'Requires attunement: {quest}',
    heroicMarks: 'Heroic Marks: {count} per player',
    entrance: 'Entrance: {zone}',
    showOnMap: 'Show on Map',
    encounters: 'Encounters',
    finalBoss: 'Final boss',
    summoned: 'Summoned guardian',
    lootGuaranteed: 'One of these always drops:',
    lootMaybe: 'At most one of these may drop:',
    lootChance: 'Additional chance drops:',
    lootHeroic: 'Heroic bonus, one of these always drops:',
    lootHeroicMaybe: 'Heroic bonus, at most one of these may drop:',
    lootHeroicChance: 'Heroic bonus, additional chance drops:',
    pct: '{pct}%',
    blockedLevel: 'Levels {min} to {max} only',
    blockedSpec: 'Requires a specialization',
    yourRoles: 'Your roles',
    yourRole: 'Your role',
    createQueueLocked: 'Leave matchmaking before publishing.',
    noCreateActivities: 'No eligible activities in this category.',
    // A create-form row the leader's level has not reached ({level} = its
    // minLevel). A listing has no level cap, so only the minimum is named.
    // Wordy (M16): non-Latin fills in the overlays.
    levelMinimum: 'Requires level {level}',
    // Create-form hint when the leader is above the picked activity's maxLevel
    // ({max}); {gap} = the anti-boost gap that zeroes kill XP inside an
    // instance (src/sim/progression/anti_boost_xp.ts, gap 4 + 1 = 5).
    // Wordy (M16): non-Latin fills in the overlays.
    createOverLevelHint:
      "You are above this activity's level range (up to {max}). Enemies {gap} or more levels below the group's highest member give no kill experience to anyone in the group.",
    needsSpec: 'Choose a specialization to use the Dungeon Finder.',
    leaderNote: 'Only your party leader can queue the group.',
    chooseActivities: 'Choose activities',
    joinQueue: 'Join queue',
    leaveQueue: 'Leave queue',
    waited: 'Time in queue: {time}',
    cooldownNote: 'You may queue again in {seconds}s.',
    travelNote:
      'The group forms where everyone stands. Travel to the entrance together; nobody is teleported.',
    proposalTitle: 'Group found: {name}',
    proposalRole: 'Your role: {role}',
    accepted: '{accepted} of {size} confirmed',
    remaining: '{seconds}s to answer',
    accept: 'Accept',
    decline: 'Decline',
    acceptedWait: 'Waiting for the others...',
    slotState: '{role}: {accepted} of {total} ready',
    openListings: 'Open listings',
    boardEmpty: 'No listings right now. Publish one!',
    // The same empty board when this player cannot publish (a createGate
    // notice already says why), so it never invites an impossible action.
    boardEmptyNoPublish: 'No listings right now.',
    boardLeaderGate: 'Only your party leader can publish a listing.',
    // The Groups board notice shown in place of Create Group
    // (dungeon_finder_create_gate_core.ts reasons, dungeon_finder_navigation.ts
    // painter). {level} is a character level. Wordy (M16): non-Latin fills
    // in the overlays.
    createGateExists: 'Your group is already listed.',
    createGateExistsHint: 'Close your listing to publish a different one.',
    createGateLevel: 'Reach level {level} to create a group.',
    createGateNoLevel: 'No group activity matches your level.',
    createGateFull: 'Your party is already full for every activity at your level.',
    createGateRaidLevel: 'Raids open at level {level}.',
    publishListing: 'Publish a listing',
    activity: 'Activity',
    publish: 'Publish',
    yourListing: 'Your listing',
    closeListing: 'Close listing',
    applicants: 'Applicants',
    noApplicants: 'No applicants yet.',
    acceptApplicantAria: 'Accept {name}',
    declineApplicantAria: 'Decline {name}',
    levelClass: 'Lv {level} {className}',
    leader: 'Leader: {name}',
    needs: 'Needs {roles}',
    slots: '{size}/{capacity}',
    apply: 'Apply',
    withdraw: 'Withdraw application',
    tagFirstRun: 'First run',
    tagQuestRun: 'Quest run',
    tagFullClear: 'Full clear',
    tagLearning: 'Learning welcome',
    tagFastRun: 'Fast run',
    tagGuildOnly: 'Guild Party',
    guildPartyToggle: 'Guild Party',
    guildPartyHint: 'Only members of {guild} can apply.',
    guildPartyNeedsGuild: 'Join a guild to create a Guild Party.',
    guildPartyNote: "Guild Parties only accept members of the leader's guild.",
    guildPartyBadge: '{guild} only',
    guildPartyLocked: 'Guild members only',
    filterContent: 'Content',
    filterAll: 'All content',
    filterDungeons: 'Dungeons',
    filterRaids: 'Raids',
    filterEmpty: 'No listings match this filter.',
    postHeading: 'Advertise your group',
    postGeneral: 'Post in General',
    postDiscord: 'Post in Discord',
    postReadyIn: 'Ready in {minutes} min',
    postDiscordOffline: 'Online play only',
    inspect: 'Inspect',
    inspectApplicantAria: 'Inspect {name}',
    partyHeading: 'Bringing your party',
    partyNote:
      'Your party joins this group. Choose a role for each member, or let them keep their own.',
    partyRolesHeading: 'Party roles',
    partyRolesNote: 'Choose a role for each member, or let them keep their own.',
    partyRoleOwn: 'Their choice',
    partyRoleAria: 'Role for {name}',
    partyMemberMeta: 'Level {level} {cls}',
    difficultyHeading: 'Difficulty',
    showGuide: 'Show Guide',
    hideGuide: 'Hide Guide',
    levelUnavailable: 'Outside your level range',
    guideUnavailable: 'A detailed strategy for this encounter is not available yet.',
    guide: {
      pulse:
        'Periodically damages players near the boss. Ranged players and healers can reduce damage taken by keeping their distance. Healers should prepare to restore health to players fighting in melee.',
      cleave:
        'Melee swings also damage other players near the current target. Keep space around the tank; standing behind the boss alone does not prevent this splash damage.',
      adds: 'Reinforcements arrive as the fight progresses. The tank should collect them before they reach the healer. Damage dealers should help clear them so the group does not face several waves at once.',
      enrage:
        'At low health, the boss attacks faster and deals more damage. Save defensive and healing cooldowns for this final stretch, and finish the fight without abandoning the other mechanics.',
      stomp:
        'A periodic slam damages and briefly stuns nearby players. Healers and ranged players should keep their distance. Keep the tank healthy before the slam, since nearby allies may be unable to act during the stun.',
      inferno:
        'The boss stops moving and attacking to channel increasingly strong fire pulses. Leave the area around the boss as soon as the channel begins, then return when it ends. Spreading out inside the fire does not protect you.',
      mending:
        'Periodically heals wounded nearby allies, including the caster. Focus damage on the healer and avoid bringing extra enemies into its healing range. This is an instant effect, not a cast to interrupt.',
      manaBurn:
        'Landed melee hits can drain mana from a mana-using target. Keep the boss off the healer and other vulnerable casters. Rage and energy users do not lose resources to this effect.',
      mortalWound:
        'Melee hits can reduce the healing received by the target. Use defensive cooldowns while the wound is active; the healer will need more healing to restore the same amount of health.',
      bleed:
        'Melee hits can leave a bleed that continues damaging the victim. Watch the wounded player even if the enemy changes targets, and restore their health while the bleed runs.',
      haste:
        'Periodically increases the attack speed of nearby allies. Avoid fighting additional packs beside the Beastmaster, and prepare defensive cooldowns when several enemies receive the effect.',
      ward: 'Periodically gives nearby allies an absorb shield. Focus the same target together to break its shield and finish it before the next ward, rather than spreading damage across the pack.',
      knockback:
        'Melee hits can knock the target away. Leave safe space behind the tank, avoid positioning near unpulled enemies, and be ready to restore melee range after the knockback.',
    },
    // Notable encounter mechanics (stable keys authored in
    // src/sim/content/dungeon_finder.ts encounter records).
    mech: {
      shadow_pulse: 'Shadow Pulse (pulsing area damage)',
      // Sexton Marrow (encounters/hollow_crypt/marrow.ts).
      crypt_shovelful:
        'Shovelful (every 11 seconds he flings grave dirt over an 8 yard cone in front of him: one and a half times his swing and 50 percent slower movement for 6 seconds, so stand behind him)',
      crypt_measured_for_the_grave:
        'Measured for the Grave (every 15 seconds he marks a player other than the tank; 4 seconds later an Open Grave caves in under them, 42 to 52 damage within 3 yards on normal, and the pit stays for the fight: 9 damage a second and 40 percent slower movement inside, so lay the graves at the edge of the yard)',
      crypt_burial_toll:
        'Burial Toll (at 66 and 33 percent health he strides to the bell rope, immune to damage, and rings for 3 seconds: 30 to 38 shadow damage to everyone on normal, and every Open Grave raises a Restless Bones)',
      crypt_marrow_heroic:
        "Heroic: Gravedigger's Blow every 9 seconds on the tank (each stack makes them take 6 percent more damage for 20 seconds, up to 6 stacks), Grave Vigor (he swings 30 percent faster while he stands in a grave) and Unquiet Earth (anyone who stays 2 seconds in a grave raises a Restless Bones there)",
      // The Lady of the Bonechill (encounters/hollow_crypt/lady.ts).
      crypt_brides_lament:
        "Bride's Lament (every 22 seconds a 3 second wail: 60 to 75 frost damage on normal to everyone outside the light of a lit grave lantern, half again for every Lingering Lament stack from the Laments you already took. A lantern shelters two players at most and goes dark for 28 seconds after it shelters anyone, so split up and take turns)",
      crypt_frozen_embrace:
        'Frozen Embrace (every 30 seconds she seizes a player other than the tank and rises 5 yards into the air with them, 6 frost damage a second: deal 6 percent of her health within 8 seconds and she sets them down, otherwise she drops them for 150 to 180 damage on normal)',
      crypt_rime_path:
        'Rime Path (she leaves slippery rime where she drifts for 25 seconds: on it you gather speed slowly and slide on when you stop or turn)',
      crypt_bridal_freeze:
        'Bridal Freeze (at half health the whole ravine floor freezes over: slippery ice for the rest of the fight)',
      crypt_lady_heroic:
        'Heroic: every lit lantern also burns out on its own after 30 seconds and stays dark for 10, and the Frozen Embrace takes two players and lets go at 4.4 percent of her health',
      // Cantor Ilvane (encounters/hollow_crypt/ilvane.ts).
      crypt_dirge_of_the_hollow:
        'Dirge of the Hollow (every 16 seconds a 2.5 second song you can interrupt: if she finishes it, 105 to 125 shadow damage on normal and a 4 second silence to everyone within 45 yards who can see her, so interrupt it or hide behind a choir pillar)',
      crypt_harmony:
        'Harmony (each living Chorister makes her take 30 percent less damage: kill the Choristers first)',
      crypt_bone_organ:
        "Bone Organ (every 26 seconds she plays the Bone Organ: two waves of shadow notes burst down lanes of the loft, 100 to 115 damage on normal in a lane, the second wave filling the first one's gaps)",
      crypt_crescendo:
        'Crescendo (below 30 percent health her Dirge takes 1.8 seconds and comes every 11 seconds, and the organ plays a third wave)',
      crypt_ilvane_heroic:
        'Heroic: Encore (a Chorister that lies dead for 10 seconds while the other still stands rises again, so kill them together) and Unbroken Verse (every third Dirge cannot be interrupted: hide from it)',
      // Morthen the Gravecaller (encounters/hollow_crypt/morthen*.ts) and, on
      // heroic, the Knellwyrm's Burning Knell (knellwyrm_knell.ts).
      crypt_morthen_shadow_pulse:
        'Shadow Pulse (every 12 seconds a 2 second cast, then 24 to 30 shadow damage on normal to everyone within 12 yards of him, so step away; every 9 seconds in his Last Rites)',
      crypt_gravecall:
        'Gravecall (every 15 seconds a Bound Soul drifts from the next sarcophagus alcove toward him; when it reaches him he is Gorged on the Dead, 10 percent more damage for each soul up to 10 stacks, and heals 3 percent of his health. A player in its path takes it instead: 12 to 16 shadow damage on normal)',
      crypt_rite_of_the_unquiet:
        "Rite of the Unquiet (at 65 percent health he returns to the altar, immune inside the Unquiet Ward, while Grave Chill deals 3 shadow damage a second to everyone, rising by 1 every 5 seconds, and 2 Restless Bones climb out of the alcoves. Relight the 4 Remembrance Candles: each is a 4 second channel that drains 6 percent of the lighter's maximum health every second, which hits do not break but a step or a stun does. The last candle breaks the Rite: he is stunned for 8 seconds and takes 25 percent more damage)",
      crypt_reap_the_unquiet:
        'Reap the Unquiet (below 35 percent health the souls stop; every 14 seconds he sweeps his scythe after a 2 second cast: 55 to 65 shadow damage on normal to everyone in a 120 degree arc 14 yards in front of him. Shadow Pulse then comes every 9 seconds)',
      crypt_morthen_heroic:
        "Heroic: Name the Dead (the Ledger names the order of the candles: a wrong candle snuffs the last one lit and deals 252 to 288 shadow damage to the lighter, and each relight drains 8 percent a second), Grasp of the Grave (every 16 seconds 2 players get a 4 yard ring; 1.5 seconds later hands erupt in it: a 3 second root and 162 to 198 shadow damage) and the Knellwyrm's Burning Knell (it takes flight and marks half of the ring for 4.5 seconds, then pours ghost fire over that half for 1,000 to 1,120 fire damage, 3 halves each flight)",
      reaping_arc: 'Reaping Arc (splash around the tank)',
      hallowed_brine:
        'Hallowed Brine (a 9 yard pool of dark holy water, 10 on heroic: 18 damage a second to anyone in it, 26 on heroic, and he takes 40 percent less damage while he stands in it, so drag him out)',
      rebounding_bulwark:
        'Rebounding Bulwark (his shield rebounds to the nearest player within 10 yards of the last one hit, up to 3 players, 4 on heroic: spread out)',
      tide_sentence:
        'Sentence of the Tide (5 seconds after the mark, a column of light strikes everyone within 6 yards of the marked player, 8 on heroic: take it away from the group)',
      unbroken_oath:
        'Unbroken Oath (once, at half health, he kneels immune in a bubble for up to 60 seconds: kill his soldiers to break it, then he is stunned 4 seconds and takes 20 percent more damage for 10)',
      fog_veil:
        "Fog Veil (four figures, one real: the beacon's beam makes the real Vael's lantern flare)",
      mist_surge: 'Mist Surge (pulsing area damage)',
      summons_adds: 'Summons reinforcements',
      lunar_tide: 'Lunar Tide (pulsing area damage)',
      chorus_and_solo: 'Chorus and Solo (stack on one mark, spread from the other)',
      // Selthe's Score (encounters/drowned_temple/selthe_score.ts). Wordy (M16):
      // non-Latin fills in the overlays.
      the_score:
        'The Score (twice she sings a melody on the moon tiles: step onto them in the order they rang to break her voice)',
      tideglass_reflections: "Tideglass Reflections (kill each other's mirror images)",
      // The Mere Hydra (encounters/drowned_temple/mere_hydra.ts and its
      // hydra_* siblings). Every number is the encounter tuning combat reads
      // (ids.ts HYDRA_TUNING, HYDRA_COMBO_TUNING), pinned by
      // tests/drowned_temple_hydra_finder.test.ts.
      hydra_three_elements:
        'Three Elements (the left head breathes an 18 yard cone of frost that slows you by 70 percent for 4 seconds, the centre head spits venom under up to 3 players that bursts after 1.5 seconds and burns for 6 seconds where it lands, and the right head fires a torrent down a 26 yard lane that throws you back 8 yards: step out of each one. When a head falls, the heads still standing take over its attack)',
      hydra_tsunami:
        'Tsunami (the heads sink for 4.5 seconds, taking 75 percent less damage, and a wave rolls over one half of the pool, the other half the next time: 160 to 190 frost damage on normal and a 10 yard shove. Cross to the other half or stand behind a rim column; on heroic the wave rolls back over the other half 3.5 seconds later. The first Tsunami comes 24 seconds into the fight, each later one 40 seconds after the last has passed)',
      hydra_combined_breath:
        'Combined Breath (between Tsunamis the heads fuse two of their attacks, always in the same order: Frostlocked Torrent freezes everyone in its lane for 2 seconds and leaves an Ice Wall that can shelter you from the next wave, Venom Current slides the venom pools outward, and Toxic Rime freezes the pools into crystals that burst after 4 seconds. Once between Tsunamis on normal, twice on heroic)',
      hydra_regrowth:
        'Regrowth (a fallen head grows back after 20 seconds at half health while another head still lives, and each fallen head makes the others deal 15 percent more damage: bring all three down close together)',
      rising_tide: 'Rising Tide (half the island floods, move to the dry half)',
      undertow: 'Undertow (pulls everyone in, run out before the crash)',
      enrage: 'Enrages at low health',
      shuddering_stomp: 'Shuddering Stomp (area stun)',
      grave_inferno: 'Grave Inferno (leave the fire pulses)',
      grave_cleaver: 'Grave-Cleaver (splash around the tank)',
      shadow_nova: 'Shadow Nova (area burst)',
      profane_mending: 'Profane Mending (heals its allies)',
      mana_burn: 'Withered Benediction (burns mana)',
      deathstalker_cleave: 'Deathstalker Cleave (splash around the tank)',
      mortal_wound: 'Forgotten Wound (reduces healing taken)',
      sealbreak_shockwave: 'Sealbreak Shockwave (area burst)',
      gravebreaker: 'Gravebreaker (frontal cone, face it away from the raid)',
      raise_fallen: 'Raise Fallen (periodic waves of adds)',
      soul_rend: 'Soul Rend (marked players stack together to split the damage)',
      deathless_rage: 'Deathless Rage (interrupted at the wardstones)',
      wardstones: 'Wardstone channels (phase transition)',
      // The swap point spelled here is pinned to NYTHRAXIS_DREAD_CURSE_TANK_SWAP_STACKS
      // by tests/nythraxis_callout.test.ts (the finder chips take no values).
      dread_curse: 'Dread Curse (stacking tank-swap debuff, swap at 2 stacks)',
      bone_spike:
        'Bone Spike (impaled raiders drain until anyone shatters the spike with a few hits)',
      grave_eruption: 'Grave Eruption (warning circles that leave burning ground)',
      binding_sigil: 'Binding Sigil (drag the boss onto the sigil or the raid pays)',
      kings_wrath: "King's Wrath (30%: permanent damage bonus, faster floor hazards)",
      bone_storm: 'Bone Storm (he ignores threat, whirls, and charges the raid)',
      crown_endures: 'The Crown Endures (hard enrage at 6:00, heroic 5:00)',
      deathless_court:
        'The Deathless Court (heroic only, the royal court rises after Deathless Rage)',
      bloodmane_rend: 'Bloodmane Rend (bleed, watch for target swaps)',
      tusk_sweep: 'Tusk Sweep (splash around the tank)',
      grave_breath: 'Grave Breath (frontal fire cone, it cracks the ice it covers)',
      plate_floor:
        'Breaking Ice (his fire cracks and sinks the lake plates, stay out of the open water)',
      wyrm_flights:
        "Flights (at 70% and 40%: walk Wyrm's Eye onto sound ice, stack where he should land)",
      ancestral_sap: 'Ancestral Sap (heals its allies)',
      call_of_the_hunt: 'Call of the Hunt (hastens nearby allies)',
      thickhide_ward: 'Thickhide Ward (shields nearby allies)',
      beast_pit_quake: 'Beast Pit Quake (area damage)',
      wildheart_pulse: 'Wildheart Pulse (pulsing area damage)',
      jaguar_roar: 'Jaguar Roar (knockback)',
      // Crucible of the Last Spring (docs/prd/ignivar-raid.md), Ignivar then
      // Varkhul; each names the live mechanic and the one response it asks for.
      brand_of_the_pyre: 'Brand of the Pyre (stacking fire mark, wash it off in conduit water)',
      forge_strike: 'Forge Strike (stacking tank-swap debuff)',
      rain_of_cinders: 'Rain of Cinders (three fire cones, stand between them)',
      falling_cinders: 'Falling Cinders (meteor circles on players, move out)',
      revolving_inferno: 'Revolving Inferno (rotating fire rays, move through the gaps)',
      forge_wave: 'Forge Wave (expanding fire wall, use the two safe lanes)',
      apocalypse_add: 'Ignivar Ashcaller (priority add casting Apocalypse, kill it fast)',
      judgment_of_the_forge: 'Judgment of the Forge (intermission, share the one safe refuge)',
      last_inferno: 'Last Inferno (45-second burn at 20% health)',
      chains_of_the_forge: 'Chains of the Forge (heroic only, stay close to your linked partner)',
      makers_brand: "Maker's Brand (stacking tank-swap debuff)",
      forgefathers_sweep: "Forgefather's Sweep (wide frontal cone at a non-tank)",
      tempering_ray: 'Tempering Ray (line to a marked player, intercept it)',
      cinder_orbs: 'Cinder Orbs (marked players spread to the room edges)',
      forgestorm: 'Forgestorm (falling meteor circles, move out)',
      shared_pyre: 'Shared Pyre (gathering circle, split the damage)',
      anvils_decree: "Anvil's Decree (three raid-wide hammer strikes, heal through)",
      masters_assembly: "The Master's Assembly (block the forge beams, rotate blockers)",
      // The Smith's Heart (content/dungeon_finder.ts SMITH_HEART_RAID_ENCOUNTERS),
      // the Hammer Council, the three guardians, then Ashgrand; each names the live
      // mechanic and its answer, as the Adventure Journal's page does. Wordy (M16):
      // non-Latin fills in the overlays.
      heart_mountains_wrath:
        "Mountain's Wrath (hide in a pillar's shadow, on the far side from the caster)",
      heart_wake_the_stone:
        'Wake the Stone (let through the cast the next Wrath needs, interrupt the rest)',
      heart_mountains_rush:
        "Mountain's Rush (marked: put the Cursed Pillar between you and Hrothmar)",
      heart_hammers_weight: "Hammer's Weight (tank swap as soon as it lands)",
      heart_song_of_the_seam: 'Song of the Seam (interrupt it every time)',
      heart_grieving_fury: 'Grieving Fury (bring both low and kill them close together)',
      heart_bellows_wind: 'Bellows Wind (walk into the wind, never stand still near the edge)',
      heart_circle_of_calm: "Circle of Calm (Captain Thessaly's circles anchor the players inside)",
      heart_indrawn_breath: 'Indrawn Breath (walk straight away from its mouth)',
      heart_summit_roar: 'Summit Roar (stand close, then walk back into the gust)',
      heart_bellows_blow: 'Bellows Blow (stacking tank-swap throw)',
      heart_islands_of_the_wind:
        'Islands of the Wind (at half health, clear the isles and still both Stillstones)',
      heart_thunders_cradle: "Thunder's Cradle (gather under the lifted player's gold circle)",
      heart_knotted_gale: 'Knotted Gale (heroic only, carry it and throw it off the nearest edge)',
      heart_quenching_cold: 'Quenching Cold (huddle in groups of three or more and keep moving)',
      heart_encased_in_rime: 'Encased in Rime (never let your cold bar fill)',
      heart_groaning_ice: 'Groaning Ice (move the huddle before the ice cracks)',
      heart_living_rime: 'Living Rime (healers break the crust first)',
      heart_tempering_strike: 'Tempering Strike (stacking tank-swap debuff)',
      heart_crossing_blade: 'Crossing Blade (marked: lead the line away from the raid)',
      heart_wheel_of_the_hearth:
        'Wheel of the Hearth (stand in a dark wedge, cross when the fire dies)',
      heart_basalt_fist: 'Basalt Fist (marked: leave the spot, stand between the lanes)',
      heart_cinder_grip: 'Cinder Grip (stacking tank-swap debuff)',
      heart_overflows: 'Overflows (walk to the glowing gaps in the lava waves, stop the Wellspawn)',
      heart_hearthseeds: 'Hearthseeds (drop them together away from the raid, then run)',
      heart_rolling_cinder: 'Rolling Cinder (the hunted player kites it while others strike it)',
      heart_live_coal: 'Live Coal (heroic only, healers burn the absorb, carriers keep apart)',
      heart_four_quarters:
        'The Four Quarters (Ashgrand draws the strength of the quarter it stands in)',
      heart_overload: 'Overload (tanks drag it through the quarters in turn)',
      heart_elemental_strike: 'Elemental Strike (stacking tank-swap debuff)',
      heart_weight_of_the_anvil:
        'Weight of the Anvil (the whole raid gathers on the marked player)',
      heart_opposing_elements:
        'Opposing Elements (meet your opposite: Fire with Ice, Earth with Lightning)',
      heart_call_of_the_quarters:
        'Call of the Quarters (kill every Splinter before the channel ends)',
      heart_forge_fury: 'Forge-Fury (heroic only, a hard enrage: finish the boss in time)',
      // The Sunken Bastion's fifth pass (encounters/sunken_bastion).
      iron_cage: 'Iron Cage (mash your interact key to break out, allies can smash the bars)',
      drowned_anchor:
        'Drowned Anchor (its victim is reeled toward the pit: run within 3 yards of a lit mooring post to moor the chain, the post then goes dark for 30 seconds, or break the chain with 12 hits, 16 on heroic)',
      shackle_pair: 'Shackle Pair (two chained players must stay close together)',
      reaper_behind:
        "Shadow Crossing (three times in a row he rises behind a player, a different one each time while enough stand: step out of the scythe's arc)",
      // The Wildheart Basin rework (encounters/wildheart_basin).
      pack_bond: 'Pack Bond (together they take half damage: drag them 15 yards apart)',
      stalk:
        'Stalk (the jaguar hunts a marked player, never the tank; alone, it hunts you: kite, slow, root and stun it)',
      shared_health: 'Shared Health (one pool: hit whichever is safest)',
      heel_frenzied_bond:
        'Heel! and Frenzied Bond (the jaguar leaps home, the bond reaches 20 yards)',
      seed_rain: 'Seed Rain (clean players stomp the seeds before they sprout)',
      pollinate: 'Pollinate (golden players stay off the seeds, or they sprout at once)',
      vine_lash: 'Vine Lash (step out of the thorny lane or be rooted)',
      gorge: 'Gorge (a heavy bite and a poison on the tank)',
      burrowing_seeds:
        'Burrowing Seeds and Pollen Cloud (seeds rise by a player at 6 seconds, gold spreads)',
      spirit_of_the_hunt:
        'Spirit of the Hunt (the Prey kites the avatar through lit sun glyphs; a Mauled player gets a head start)',
      twin_prey_ambush: 'Twin Prey and Ambush (two Prey, then a pounce on the farthest player)',
      // Korgath the Bound (encounters/gravewyrm_sanctum/korgath.ts).
      seal_shackles:
        'Seal Shackles (each chain you break makes him take 20 percent more damage and frees one of his attacks)',
      chain_strain: 'Strain (step away from every pillar whose chain still holds)',
      korgath_stomp: 'Shuddering Stomp (step out of the ring round him)',
      rerivet_last_link:
        'Re-rivet and Last Link (kick the Goadsmith re-pinning a chain; one chain left means Strain every 10 seconds)',
      // Grand Necromancer Velkhar (encounters/gravewyrm_sanctum/velkhar.ts).
      waking_thaw: 'Waking Thaw (the dead climb out of the thaw pools)',
      unquenched_held: 'Held or Unquenched (kill the dead on cold ice, never in meltwater)',
      soulfire_trench: 'Soulfire Trench (a line of soulfire, then a strip of meltwater)',
      shadow_volley: 'Shadow Volley (shadow damage to everyone)',
      warm_hands_twice_woken:
        'Warm Hands and Twice-Woken (heroic only, keep the dead moving; a risen one returns stronger)',
    },
  },
  // The Gaol Turnkey's Iron Cage escape prompt (src/ui/hud/dungeon/cage_escape).
  bastionCage: {
    title: 'Locked in the Iron Cage!',
    promptKey: 'Press {key} again and again to break free',
    // Retired: the unbound desktop case names the click (promptClick) now, since a
    // player with no interact key has nothing to press but the panel itself.
    promptNoKey: 'Press your interact key again and again to break free',
    promptClick: 'Click here again and again to break free',
    promptTap: 'Tap here again and again to break free',
    buttonAria: 'Break free from the Iron Cage',
    progressAria: 'Escape progress: {pct}',
  },
  // Gaoler Ossick's chain alert (src/ui/hud/dungeon/gaol_chain_view.ts).
  bastionChain: {
    anchoredTitle: 'Chained to the Drowned Anchor!',
    anchoredLine:
      'Run to a lit mooring post to moor the chain, or have your group break it before the winch drags you into the pit',
    allyTitle: 'Break the chain!',
    allyLine:
      '{name} is being dragged to the pit: hit the Drowned Anchor, or help them reach a lit post',
    shackledTitle: 'Shackled to {name}',
    shackledLine:
      'Stay within {range} yards to avoid chain damage to both of you ({dist} yards apart)',
    strainedLine: 'Move within {range} yards of your partner to stop chain damage to both of you',
    brokenAria: 'Chain broken: {pct}',
    reachAria: 'Chain reach used: {pct}',
    // The Drowned Anchor's health is its chain's links (one per hit, however
    // hard): the alert's count, its rule, the target frame's health text and
    // the floating text a hit on it shows. Wordy (M16): non-Latin fills here.
    linksLeft: 'Chain links left: {count} of {total}',
    linkRule: 'Every hit on the anchor breaks one link, however hard it lands',
    linksTarget: '{count} of {total} links',
    linkBroken: 'Link broken!',
  },
  // The Sunken Bastion's boss alert (src/ui/hud/dungeon/bastion_alert_view.ts):
  // Olen's Sentence and brine, Vael's scythe behind a player and the Fog
  // Veil's beam. Wordy (M16): non-Latin fills in the overlays.
  bastionAlert: {
    sentencedTitle: 'The Sentence falls on you!',
    sentencedLine: 'A column of light strikes everyone near you: move away from the group',
    brineTitle: 'In the Hallowed Brine!',
    brineLine: 'It burns you every second: step out of the pool',
    reapedTitle: 'Death rises behind you!',
    reapedLine: 'Move forward or sideways to avoid the scythe swinging behind you',
    veilTitle: 'The Fog Veil',
    veilLine:
      'Find the Vael whose lantern flares in the beacon beam, then attack to break the veil',
    realTitle: 'The beam found him!',
    realLine: 'This is the real Vael: strike him to break the veil',
    shadeTitle: 'A hollow shade',
    shadeLine:
      'Leave this decoy. Attack the Vael whose lantern flares in the beam to break the veil',
    timeAria: '{seconds} seconds left',
  },
  // The Drowned Temple's encounter alert (src/ui/hud/dungeon/temple_alert_view.ts):
  // Choirmother Selthe's Score. Wordy (M16): non-Latin fills in the overlays.
  templeAlert: {
    melodyTitle: 'The Score',
    melodyLine:
      'Watch the moon tiles ring one after another. Repeat the order, taking turns with another player',
    melodyDarkLine:
      'Remember the order before the tiles go dark. Repeat it, taking turns with another player',
    answerTitle: 'Answer the Score!',
    answerLine: 'Take turns: step onto the moon tile marked {place}. Sounded: {done} of {total}',
    answerDarkLine:
      'Take turns and repeat the order from memory. Step off before stepping onto a tile again. Sounded: {done} of {total}',
    spentTitle: 'Another voice must answer',
    spentLine:
      'You cannot sound a tile until another player sounds the next correct note. Sounded: {done} of {total}',
    stepOffTitle: 'Step off, then back on',
    stepOffLine:
      'A moon tile sounds only when someone steps onto it. Leave this tile and step onto it again',
    falseTitle: 'False Note!',
    falseLine: 'That tile was out of turn. The answer starts over from the first tile',
    brokenTitle: "Selthe's voice is broken!",
    brokenLine: 'She takes {pct}% more damage until this ends: use your strongest attacks now',
    timeAria: '{seconds} seconds left',
  },
  // The Wildheart Basin's encounter alert (src/ui/hud/dungeon/wildheart_alert_view.ts).
  wildheartAlert: {
    preyTitle: 'You are the Prey!',
    preyLine: 'Lure Zulgar through lit sun glyphs to slow him before he catches and mauls you',
    preyWaitLine: 'Keep away from Zulgar: he will switch from the other marked player to chase you',
    stalkedTitle: 'Stalked!',
    stalkedLine:
      'Run from the jaguar to avoid its bites. Lead it away from the Beastmaster to break Pack Bond',
    pollinatedTitle: 'Pollinated!',
    pollinatedLine:
      'Avoid seedpods: touching them while Pollinated creates enemies. Unmarked allies can stomp them',
    bondTitle: 'Pack Bond',
    bondLine:
      'Separate the Beastmaster and jaguar to remove their damage reduction and damage bonus',
    timeAria: '{seconds} seconds left',
    // Zulgar's hunt rework (the sun glyphs, the Hunting Spear, the Idol's
    // Breath). Wordy (M16): non-Latin fills in the overlays.
    preyAloneLine:
      'Nobody else can light the sun glyphs. Stand on a dark one for {seconds} sec to light it, then lure Zulgar across it',
    pinnedTitle: 'Pinned!',
    pinnedLine:
      'A teammate must pull the Hunting Spear out. Wildheart Pulse hits you harder while you are Pinned',
    pinnedSelfLine:
      'Nobody is free to help: pull the Hunting Spear out yourself before Wildheart Pulse lands',
    sunstruckTitle: 'Zulgar is Sunstruck!',
    sunstruckLine: 'He takes {pct}% more damage until this ends: use your strongest attacks now',
    spearTitle: 'An ally is Pinned!',
    spearLine: 'Run to the Hunting Spear and pull it out before Wildheart Pulse lands',
    glyphTitle: 'Light the sun glyphs',
    glyphLine:
      'Stand on a dark sun glyph for {seconds} sec to light it. When Zulgar crosses it he takes {pct}% more damage for {duration} sec',
    glyphLightingTitle: 'Lighting the sun glyph',
    glyphLightingLine: 'Stay on the glyph until it catches light. Stepping off starts it over',
    breathTitle: "Idol's Breath!",
    breathLine:
      'The stone jaguar is about to breathe over this half of the terrace. Cross to the other half',
  },
  // The Smith's Heart's Hammer Council (encounters/smith_heart/council*.ts):
  // what its members say (boss yells). The fight paints nothing on the
  // screen of its own (no raid warning, no personal alert since the team's
  // feedback of 2026-11-17): its mechanics read in the world.
  council: {
    // What the two members SAY (boss yells, encounters/smith_heart/
    // council_voice.ts COUNCIL_LINES, the same English).
    say: {
      guardian_pull: "Strangers in the Quarry. The Hammer's strength does not yield to flesh.",
      guardian_wrath: 'The mountain answers me! Hide, if the stone will have you!',
      guardian_rush: 'Stand in my path, then. The mountain does not turn aside.',
      guardian_collapse: 'Then let the whole Quarry fall!',
      guardian_slay_a: 'Crushed, as ore beneath the hammer.',
      guardian_slay_b: 'One less hand to steal the strength.',
      guardian_death: 'My strength... I give it to the stone.',
      guardian_remember: 'The stone remembers. What was theirs is mine.',
      guardian_grief: 'You took her song. I will make it a dirge.',
      guardian_soul: 'I am the stone now. My wrath has no body left to fail.',
      guardian_wipe: 'Dust. As all flesh becomes.',
      guardian_defeat: "The Hammer's strength... is yours to carry.",
      singer_pull: 'Hear the seam sing? It has waited so long for your voices.',
      singer_song: 'Sing with me, and break!',
      singer_wake: 'Wake, sleeping stone. Rise where they stand!',
      singer_rock: 'Look up, little ones! The mountain is falling!',
      singer_hush: 'You would silence the seam? It only sings louder.',
      singer_slay_a: 'Your voice joins the seam now.',
      singer_slay_b: 'Hear that? One note fewer.',
      singer_death: 'My song... runs into the rock...',
      singer_remember: 'The stone remembers. Listen, it still sings.',
      singer_grief: 'His strength is mine now. Feel the mountain sing.',
      singer_soul: 'Listen. In the stone, my song never ends.',
      singer_wipe: 'Hush now. The seam is still.',
      singer_defeat: 'The last note... fades.',
    },
  },
  // The Smith's Heart's Guardian of the Breath (encounters/smith_heart/
  // breath*.ts): the Knotted Gale alert's short titles and its throw prompt
  // (src/ui/hud/dungeon/knot_alert_view.ts), and what the guardian and
  // Captain Thessaly SAY (breath_voice.ts BREATH_LINES, the same English).
  knotAlert: {
    aTitle: 'You are Portal A!',
    bTitle: 'You are Portal B!',
    cTitle: 'You are Portal C!',
    dTitle: 'You are Portal D!',
    carryTitle: 'You carry the Knotted Gale!',
    lipTitle: 'Throw it now!',
    throwKey: 'Press {key} at the edge to throw',
    throwTap: 'Tap here at the edge to throw',
    throwClick: 'Click here at the edge to throw',
    throwAria: 'Throw the Knotted Gale into the void',
    // The tank swap (breath_blow.ts): RETIRED 2026-11-24 for the raid's shared
    // tank swap alert (tankSwap below); kept for the overlays' reviewed rows.
    batteredTitle: 'Wind-Battered x{stacks}: swap tanks!',
    chargedTitle: 'Thunder-Laden x{stacks}: swap tanks!',
    ruinTitle: 'Bellows Blow throws you off the edge!',
  },
  breathGuardian: {
    say: {
      guardian_intro:
        'The summit was silent for an age. Now it draws breath, and the sky breathes with it.',
      guardian_pull:
        'You climbed to the top of the mountain to steal its breath? Then breathe with me.',
      guardian_blow: 'Feel the wind turn. The edge is closer than you think.',
      guardian_inhale: 'Come closer. All of you.',
      guardian_storm: 'Enough breath. Now the storm!',
      guardian_cradle: 'Rise, little one. Let them catch you.',
      guardian_drawn: 'The sky has chosen you. Run, and it follows.',
      guardian_isles: 'Wrap me in the gale! When I breathe out, the sky ends.',
      guardian_bulwark: 'My cocoon... torn open. Then feel the storm!',
      guardian_roar: 'Hear the summit roar!',
      guardian_knot: 'Hold my storm, if your arms can bear it.',
      guardian_slay_a: 'Another one given to the wind.',
      guardian_slay_b: 'The sky does not catch the fallen.',
      guardian_slay_c: 'Your last breath is mine.',
      guardian_wipe: 'Blown away, like dust from the summit.',
      guardian_death: 'The Breath... goes back... to the mountain...',
      thessaly_pull:
        'Highwatch stands with you! There is no wall up here: the wind will throw you off the edge!',
      thessaly_isles:
        'It is gathering a nova! Two stones out on the isles can still it: split in two and ride my updrafts!',
      thessaly_updraft: 'Isle clear! The next updraft is up, go!',
      thessaly_stone: 'The stone is awake! Channel it, and let nothing strike you!',
      thessaly_circle_a: 'Into my calm, quickly! It holds three, no more!',
      thessaly_circle_b: 'Here! Stand with me and let the wind break on us!',
      thessaly_circle_c: 'Calm on the stone! Three of you, now!',
      thessaly_inhale: 'It is drawing breath! Get to its sides, never before its mouth!',
      thessaly_storm: 'The storm is breaking! My calm cannot hold this. Spread out!',
      thessaly_fall: 'Hold on to the stone!',
      thessaly_victory: 'The Breath is free. Highwatch will remember this climb.',
      thessaly_wipe: 'Fall back and catch your breath. We go again.',
    },
  },
  // Captain Thessaly by the Masterless Strength's husk, after its death
  // cinematic (encounters/smith_heart/final_aftermath_lines.ts
  // AFTERMATH_LINES, the same English). Wordy (M16): non-Latin fills in the
  // overlays.
  heartAftermath: {
    say: {
      standDown: 'Stand down. It is over... and it should never have begun.',
      generations:
        'Forty generations my order watched that wall. We thought we kept the world safe from what lay outside. We were guarding the mountain.',
      promise:
        "That was no monster. It was the Smith's own strength, still keeping his last promise: hold the seal, whatever the cost.",
      seal: 'The seal is broken. What sleeps beneath Thornpeak will feel it.',
      north:
        "And the heart... you saw where it went. North. Something called it, and whoever reaches it first holds the Smith's power.",
      rest: 'Rest tonight. Tomorrow, we follow the heart.',
    },
  },
  // The Smith's Heart's Guardian of the Quench (encounters/smith_heart/
  // quench*.ts): what the guardian SAYS (quench_voice.ts QUENCH_LINES, the
  // same English). Its fight calls no raid warning banner (the owner's rule
  // of 2026-11-04: its mechanics read in the world). The entrance's line is
  // wordy (M16): non-Latin fills in the overlays.
  quenchGuardian: {
    say: {
      intro:
        'Hush... the lake was sleeping. You have woken the cold, and the cold does not forgive.',
      pull: 'Warm blood on my lake. It will not stay warm for long.',
      shatter: 'Frozen through. Now break.',
      hole: 'The ice remembers every step. Stand together, and it gives.',
      wake: 'Blades of the Smith, wake! Hunt them across the ice!',
      cross: 'Go, blades! Cut them from the warmth!',
      flurry: 'Every blade! Every edge! Leave nothing standing on my lake!',
      deepen: 'Feel it? The cold is going deeper.',
      breath: 'Breathe in the deep cold.',
      slay_a: 'Tempered... and broken.',
      slay_b: 'Cool now. Quiet now.',
      slay_c: 'The lake keeps what it takes.',
      wipe: 'Still. Silent. Quenched.',
      death: 'The cold... lets go... The Quench is yours.',
    },
  },
  // The Smith's Heart's Guardian of the Quench cold bar (src/ui/hud/dungeon/
  // quench_alert_view.ts): short titles and the bar's words, no sentence
  // lines (the owner's rule of 2026-11-03). Wordy (M16): non-Latin fills in
  // the overlays.
  quenchAlert: {
    markedTitle: 'A blade hunts you! ({order} of {count})',
    // The cold, the freeze and the water: RETIRED 2026-11-25 (the cold reads
    // on its debuff's badge and the frost marks, quench_cold_view.ts; the
    // freeze and the water on their debuffs' timers); kept for the overlays'
    // reviewed rows.
    coldTitle: 'Cold',
    freezingTitle: 'Freezing!',
    warmTitle: 'Huddled warmth',
    frozenTitle: 'Encased in rime!',
    waterTitle: 'Under the ice!',
    splashTitle: 'Rime splash! +{cold} cold',
    coldBar: 'Cold {cold} / {max}',
    coldAria: 'Cold {cold} of {max}',
    timeAria: '{seconds} seconds left',
    // The seconds printed on a timed bar (every Smith's Heart alert).
    secondsBar: '{seconds}s',
    rimeTitle: 'Living Rime! Leave the group',
    rimeBar: 'Rime {left} / {whole}',
    rimeAria: 'Living Rime: {left} of {whole} healing left to break it',
    // Rime-Tempered at its swap count (quench_temper.ts): RETIRED 2026-11-24
    // for the raid's shared tank swap alert (tankSwap below); kept for the
    // overlays' reviewed rows.
    temperedTitle: 'Swap tanks! x{stacks}',
  },
  // The Smith's Heart's tank swap alert (src/ui/hud/dungeon/
  // tank_swap_alert_view.ts): the raid's one tank swap cue, a word each, no
  // sentence (Jose's rule of 2026-11-24). Swap: the tank carrying the swap
  // debuff at its count (its stacks); nobody else is prompted.
  tankSwap: {
    swapTitle: 'Swap x{stacks}',
    timeAria: '{seconds} seconds left on the debuff',
  },
  // The Smith's Heart's tank buster alert (tank_swap_alert_view.ts, the swap's
  // family): a boss's heavy hit on the tank it is aimed at, its name and its
  // countdown on one compact line (the team's feedback of 2026-11-25; the
  // owner's call of 2026-11-27 moved it out of the screen's middle). `onYou`
  // is RETIRED with that move, kept for the overlays' reviewed rows. Wordy
  // (M16): non-Latin fills in the overlays.
  tankBuster: {
    weight: "Hammer's Weight",
    blow: 'Bellows Blow',
    thunder: 'Thunder Lash',
    tempering: 'Tempering Strike',
    strike: 'Elemental Strike',
    shear: 'Shearing Blow',
    brand: 'Wellspring Brand',
    onYou: 'On you',
    seconds: '{seconds} sec',
    timeAria: '{name} hits you in {seconds} seconds',
  },
  // The Smith's Heart's Live Coal chip (src/ui/hud/dungeon/coal_alert_view.ts):
  // the bearer's own small readout, a word and a number (Jose's rule of
  // 2026-11-24). Wordy (M16): non-Latin fills in the overlays.
  liveCoal: {
    title: 'Live Coal',
    absorb: '{absorb} to heal',
    fuseAria: '{seconds} seconds until it bursts',
  },
  // The Smith's Heart's Guardian of the Heat (encounters/smith_heart/heat*.ts):
  // what the guardian SAYS (heat_voice.ts HEAT_LINES, the same English). Its
  // fight calls no raid warning banner (the owner's rule of 2026-11-03). The
  // entrance's line is wordy (M16): non-Latin fills in the overlays.
  heatGuardian: {
    say: {
      intro:
        'Insects. You crawl into the first flame and expect to leave? I was burning before your kind learned fire. Then burn with it!',
      pull: 'You walk into the first flame. Nothing leaves it unchanged.',
      fist: 'Stand where the stone falls, and be part of it.',
      sink: 'The wellspring rises to meet you!',
      sinkAgain: 'Again the Hearth overflows. Again you burn.',
      feed: 'Yes... come home to the flame.',
      rise: 'I rise with the first fire!',
      seeds: 'Every spark I scatter takes root.',
      zones: 'The Hearth wakes beneath your feet.',
      cinder: 'Run, little ember. The flame is hungry.',
      wheel: 'The Hearth turns! Keep pace with it, or burn!',
      slay_a: 'Another spark goes home to the flame.',
      slay_b: 'Burned clean.',
      slay_c: 'The first flame takes its due.',
      wipe: 'Ash, all of you. The Hearth burns on.',
      death: 'The flame... sinks back... into the stone. Carry it well.',
    },
  },
  // The Smith's Heart's Masterless Strength (encounters/smith_heart/final*.ts):
  // what it SAYS (final_voice.ts FINAL_LINES, the same English). Its fight
  // calls no raid warning banner (the owner's rule of 2026-11-03). Wordy
  // (M16): non-Latin fills in the overlays.
  finalBoss: {
    say: {
      arrivalWake:
        'Who wakes the heart of the mountain? Warm breath... here, where nothing breathes.',
      arrivalRise:
        'Stone, rise. Bind to us. The hand that shaped us is gone, so we shape ourselves.',
      arrivalRoar: "We are the Smith's strength, and we have no master!",
      pull: 'You broke the Hammer, the Breath, the Quench and the Heat. You slew every one of our brothers. Good. Their strength did not die with them... it flows to us. We will wear their power, and crush you with it!',
      drinkHeat: 'The first flame fills us!',
      drinkQuench: 'Cold water, harden us!',
      drinkBreath: 'Breathe, bellows! Lift the storm!',
      drinkHammer: 'Strike, Hammer! Make us heavy!',
      burst: 'The vein runs over! Drown in it!',
      anvil: 'Bear the weight of the world!',
      call: 'Splinters of our strength, rise from the veins! Guard the heart!',
      callAgain: 'Again! Every vein, give us your children!',
      shattered: 'Our splinters... shattered. Then we fight with what remains.',
      poured: 'Yes... pour into us. Every vein, one body.',
      final: 'Enough! Every vein at once! The whole mountain falls on you!',
      fury: 'No hand to stay us. No end to our strength!',
      kneel: 'So this is how he felt... lying down... at last...',
      rebirth: 'No. The mountain does not sleep twice!',
      collapse: 'Fall, stone! If we cannot hold the mountain, no one stands on it!',
      anvilsEnd: 'The Anvil ends. Everything ends.',
      slay_a: 'Back into the stone.',
      slay_b: 'Your blood returns to the vein.',
      slay_c: 'One more warmth, sealed in.',
      wipe: 'Sealed. Silent. As he wanted.',
      death: 'We sealed the mountain... for you. And you have broken us.',
      deathDoor: 'Now nothing guards the door. They are already coming.',
    },
  },
  // The Masterless Strength's raid HUD (src/ui/hud/dungeon/heart_final_phase_view.ts):
  // the switch mark and part 2's clocks; the quarter names also label the room's
  // Overload ring (src/render/smith_heart_fx/final_overload_ring.ts). title, unbound
  // and the three aria rows are retired (scripts/i18n_retired_keys.mjs). Wordy (M16).
  // The Guardian of the Breath's wind badge (src/ui/hud/dungeon/breath_wind_view.ts):
  // its label under the arrow while the wind blows, and while it turns.
  breathWind: {
    blowing: 'Wind',
    turning: 'Wind turning',
  },
  finalOverload: {
    kneeling: 'It kneels',
    rising: 'The Heart beats',
    fallsIn: '{quarter} falls in {seconds}',
    ringFallsIn: 'The ring breaks in {seconds}',
    allFallen: 'Nothing is left',
    title: 'Overload',
    heat: 'Heat',
    quench: 'Quench',
    breath: 'Breath',
    hammer: 'Hammer',
    shaken: 'Shaken {seconds}',
    unbound: 'Unbound x{stacks}',
    barAria: '{quarter} Overload {pct} percent',
    activeAria: 'Active quarter: {quarter}',
    groupAria: 'Ashgrand: Overload bars',
    // Part 2: the intermission, the final phase, the poured elements.
    titleCall: 'Call of the Quarters',
    titleFinal: 'All quarters awake',
    titleUnmade: 'The Unmade Anvil',
    call: 'Shield {seconds}',
    splinters: 'Splinters {count}',
    striding: 'Striding to the centre',
    enrage: 'Enrage in {seconds}',
    fury: 'Masterless Fury x{stacks}',
    poured: 'Poured in: {elements}',
    pouredTimes: '{quarter} x{times}',
  },

  // The Gravewyrm Sanctum's encounter alert (src/ui/hud/dungeon/sanctum_alert_view.ts).
  // Wordy (M16): non-Latin fills in the overlays.
  sanctumAlert: {
    quenchTitle: 'In the quench-water!',
    quenchLine: 'Swim onto ice or the shore to escape the water damage and slow',
    plungeTitle: 'Plunging Fire!',
    plungeLine: 'Leave this ice platform now: fire will hit everyone on it and damage the ice',
    descentTitle: 'Crashing Descent!',
    descentLine: 'Leave the landing shadow to avoid Korzul crashing down and knocking you back',
    eyeTitle: "Wyrm's Eye on you!",
    eyeLine: 'Move onto uncracked ice away from allies: your mark calls fire onto that platform',
    eyeCrackedLine:
      'Move onto uncracked ice away from allies: your marked fire would break this cracked platform',
    flailTitle: 'Chain Flail!',
    flailLine: 'Step sideways out of the marked strip to avoid the chain strike',
    chargeTitle: 'Threshold Charge!',
    chargeLine:
      'Step sideways out of the marked strip: Korgath charges through it and knocks you back',
    trenchTitle: 'Soulfire Trench!',
    trenchLine:
      'Step sideways out of the marked strip to avoid the fire damage. The ice then becomes meltwater',
    strainTitle: 'Strain!',
    strainLine: 'Move away from pillars with intact chains to avoid the blast and knockback',
    infernoTitle: 'Grave Inferno!',
    infernoLine: 'Move away from Korzul: each nearby fire pulse deals more damage',
    stompTitle: 'Shuddering Stomp!',
    stompLine: 'Move away from Korgath before the cast ends to avoid the stomp damage',
    breathTitle: 'Grave Breath!',
    breathLine: "Move sideways out of the marked cone to avoid Korzul's breath damage",
    maulTitle: 'Maul Arc!',
    maulLine: 'Move behind Korgath to avoid the weapon swing hitting everyone in front',
    tailTitle: 'Tail Sweep!',
    tailLine: "Move to Korzul's side to avoid the tail damage and knockback behind him",
    meltwaterTitle: 'Bonewalker in meltwater',
    meltwaterLine:
      'Lure the Bonewalker chasing you onto dry ice before killing it: dying in water revives it and heals Velkhar',
    meltwaterTargetLine:
      'Stop attacking until the Bonewalker leaves the water: killing it there revives it and heals Velkhar',
    crackedTitle: 'Cracked ice',
    crackedLine:
      'Move onto uncracked ice before drawing fire here: another fire hit breaks this platform',
    flightTitle: 'Korzul takes flight',
    flightLine:
      "Group on uncracked ice to lure Korzul's landing, then leave the shadow to avoid the crash",
    lockboundTitle: 'Lockbound',
    lockboundLine:
      "Attack the Seal Shackles to remove Korgath's damage reduction: {chains} chains grant {pct}% less damage taken",
    timeAria: '{seconds} seconds left',
    // The trash debuffs, below every boss alert (the trash mechanics pass).
    brandedTitle: 'Branded!',
    brandedLine: 'Enter a meltwater pool to remove the brand and stop its damage',
    rimeTitle: 'Creeping Rime!',
    rimeLine:
      "Leave the whelps' breath to avoid freezing solid at full stacks: Creeping Rime {stacks}/{max}",
    // A fresh Ice Slab near you (the Ogre Sledge-Hauler's thrown block): what
    // it is for, for its first seconds.
    slabTitle: 'Ice Slab',
    slabLine: 'Put the ice slab between you and enemy casters to block their line of sight',
  },
  // The Hollow Crypt's wing-boss alert (src/ui/hud/dungeon/crypt_alert_view.ts):
  // Sexton Marrow's grave mark and Open Graves, the Lady of the Bonechill's
  // Frozen Embrace and Bride's Lament, and the target readouts (Marrow at the
  // bell, Cantor Ilvane in Harmony). Wordy (M16): non-Latin fills in the overlays.
  cryptAlert: {
    measuredTitle: 'Measured for the Grave!',
    measuredLine:
      "Move to the yard's edge before the mark ends to keep the damaging grave away from your group",
    embracedTitle: 'Frozen Embrace!',
    embracedLine: 'Your group must damage the Lady of the Bonechill to free you from her grip',
    lamentTitle: "Bride's Lament!",
    lamentShelteredLine:
      "Stay in this lit lantern's light to avoid the wail damage: you have a shelter spot",
    lamentOpenLine:
      "Move into a lit lantern's light to avoid the wail damage: only two players fit per lantern",
    graveTitle: 'In an Open Grave!',
    graveLine: 'The grave dirt burns and slows you: step out of it',
    tollTitle: 'Burial Toll!',
    tollLine:
      'Prepare to fight the skeletons raised from open graves: Marrow is immune while ringing the bell',
    harmonyTitle: 'Harmony',
    harmonyLine: "Kill the Choristers to remove Ilvane's {pct}% damage reduction",
    // Morthen's Rite Ring and the Knellwyrm's heroic Burning Knell.
    knellTitle: 'Burning Knell!',
    knellLine:
      'Ghost fire pours over this half of the ring when the bar runs out: get to the other half',
    graspTitle: 'Grasp of the Grave!',
    graspLine: 'Leave the marked ring before the hands erupt to avoid damage and being rooted',
    reapTitle: 'Reap the Unquiet!',
    reapLine: 'Move behind Morthen to avoid the scythe striking everyone in front',
    riteTitle: 'Rite of the Unquiet',
    riteLine: "Relight all Remembrance Candles to break Morthen's immunity: {lit} of {total} lit",
    riteNamedLine:
      "Relight candles in the Ledger's order to break Morthen's immunity: a wrong candle undoes progress ({lit}/{total})",
    soulTitle: 'Bound Soul',
    soulLine:
      'Intercept the drifting soul to stop it healing Morthen and increasing his damage. Catching it hurts you',
    timeAria: '{seconds} seconds left',
  },
  // The trash engine's use prompt (src/ui/hud/dungeon/kit_use_prompt_view.ts):
  // a usable encounter body near the local player (a Soul Brazier), kicked
  // over with the interact press. {name} is the body's localized name.
  kitUse: {
    toppleLine: 'Topple the brazier onto nearby enemies to burn them with the spill',
    toppleKey: 'Topple the {name} onto them',
    toppleTap: 'Tap here to topple the {name} onto them',
    toppleClick: 'Click here to topple the {name} onto them',
    toppleFar: 'Get within {range} yd to kick it over',
    toppleAria: 'Topple the {name}',
    usingLine: 'Hold still: a hit, a step or a stun breaks it',
    // The 'relight' use (a Remembrance Candle in Morthen's Rite): a channel
    // that drains the lighter, kept through hits.
    relightLine:
      "Relight the candles to break Morthen's immunity. Channeling drains your health; moving or a stun cancels it",
    relightKey: 'Relight the {name}',
    relightTap: 'Tap here to relight the {name}',
    relightClick: 'Click here to relight the {name}',
    relightFar: 'Get within {range} yd to relight it',
    relightAria: 'Relight the {name}',
    relightUsingLine:
      'Keep channeling to light the candle: it drains health. Hits do not interrupt; moving or a stun does',
    // The 'free' use (Zulgar's Hunting Spear, pulled out to free whoever it
    // pins), kept through hits.
    freeLine:
      'Pull the spear out of the ground to free whoever it pins. Taking a hit does not stop you; moving or a stun does',
    freeKey: 'Pull out the {name}',
    freeTap: 'Tap here to pull out the {name}',
    freeClick: 'Click here to pull out the {name}',
    freeFar: 'Get within {range} yd to pull it out',
    freeAria: 'Pull out the {name}',
    freeUsingLine: 'Hold still to pull the spear out: moving or a stun stops you',
    timeAria: '{seconds} seconds left',
  },
  // The Book of Deeds window: the deed catalog browser (summary strip,
  // category rail, entry cards, title picker), the watchlist HUD tracker, and
  // the unlock moment (banner, log lines, retro catch-up summary). Deed
  // names, descriptions, and title strings are sim content localized through
  // deed_i18n.ts, never through these keys.
  // The Reliquary: cold collection trophy window (Overview + shelf chrome in
  // Phase 4; page grids and Illumination celebration land later).
  // The Cosmetics window (src/ui/hud/cosmetics/): English lives in cosmetics.ts.
  cosmetics: cosmeticsStrings,
  reliquary: {
    title: 'The Reliquary',
    close: 'Close The Reliquary',
    countLabel: '{owned}/{total} relics',
    completionAria: 'Relics filled: {owned} of {total}',
    curatorRank: 'Curator rank {rank}',
    curatorUnranked: 'Unranked Curator',
    // Phase 6: named Curator ranks (cosmetic window chrome + rank-up toast).
    curatorRankName1: 'Apprentice Curator',
    curatorRankName2: 'Spoilskeeper',
    curatorRankName3: 'Master Curator',
    curatorRankName4: 'Grand Curator',
    curatorRankName5: 'Eternal Curator',
    rankUpBanner: 'Curator rank {rank}: {name}',
    rankUpToast: 'Curator rank {rank} reached: {name}',
    // Phase 19: the one Curator rank whose deed bridge rewards a wearable
    // nameplate border. ONE key for both surfaces that say it (the rank-up
    // chat line and the standing Overview note), so the moment and the durable
    // readout cannot drift; {name} is that deed's name, resolved through
    // deed_i18n, never the reward slug.
    borderWearableNote: 'The {name} border can be worn from the Book of Deeds.',
    // Phase 20: the rank-5 Curator sigil badge on the click-inspect card. This
    // names the honor on the badge row's VISIBLE sub-line, the slot the three
    // sibling tier badges use for their own descriptive line. The art itself
    // carries alt="" like those siblings, so this string is read once by
    // everyone rather than announced a second time off the image. Sink is a
    // visible label, NOT an aria/alt string: length and tone should match the
    // sub-lines beside it, not an accessibility annotation.
    sigilCaption: 'Curator sigil',
    recentLabel: 'Recent finds:',
    nearlyLabel: 'Nearly complete:',
    nearlyJumpAria: 'Open {name}, {owned} of {total} filled',
    progressText: '{owned}/{total}',
    shelvesAria: 'Reliquary shelves',
    navOverview: 'Overview',
    navConquerors: 'Conquerors',
    navProfessions: 'Professions',
    navHorizons: 'Horizons',
    navCountAria: '{shelf}: {owned} of {total} relics filled',
    shelfEmpty: 'No pages on this shelf yet.',
    pageComplete: 'Illuminated',
    clearsLabel: '{count} clears',
    // Phase 21: the Rift page's display-only SECOND meter, rendered beside
    // clearsLabel on the page header (secondaryClearSource, riftSRankClears).
    srankClearsLabel: '{count} S-rank clears',
    // Phase 21: the chip a retired (excludeFromCompletion) page carries on
    // its shelf row and page header (the Vault of Ages).
    retiredLabel: 'Retired',
    // Phase 21: the same chip on the OTHER outside-completion reason, a
    // class-personal page no one character can fill (the Riftbound bands).
    personalLabel: 'Personal',
    backToShelf: 'Back to shelf',
    // Phase 5: page grid, live unlock toast, Illumination celebration.
    gridAria: 'Relics on {name}',
    pageProgressAria: 'Page progress: {owned} of {total} relics filled',
    cellOwnedAria: '{name}, catalogued',
    cellMissingAria: '{name}, not yet found',
    ownedTooltipStatus: 'Catalogued in The Reliquary',
    missingTooltipStatus: 'Not yet found',
    // {count} here is the CLEAR number, not the obtain tally: the plural
    // obtain bases (hudChrome.plurals.reliquaryObtainedTimes and friends)
    // reuse the {count} name for the OBTAIN count because tPlural selects on
    // it, and their clear number rides {clears} instead. Renaming this key's
    // slot would invalidate every shipped overlay fill, so the two meanings
    // coexist and this note is the guard.
    firstFindClears: 'First found on clear {count}',
    // The account-wide Reliquary (src/sim/account_ledger.ts): which characters
    // on the account found the relic (owned-cell tooltip), and the summary
    // band's scope disclosure beside the count.
    foundBy: 'Found by {names}',
    finderWithDate: '{name} ({date})',
    sharedScopeNote: 'Shared by every character on your account',
    // The note's tooltip (the wording is jgyy's accountWideHint from PR #3933).
    sharedScopeHint: 'A relic found by any character on your account fills the page here too.',
    unlockToast: 'Relic catalogued: {name}',
    illuminateBanner: 'Page illuminated: {name}',
    illuminateToast: 'Every relic on {name} is filled.',
    // Phase 18: another player's FIRST-EVER page Illumination, the
    // hudChrome.deeds.broadcastLine sibling (guild-chat green, page name
    // spliced in as a clickable jump; the wire event carries the page id
    // only and the client resolves {page} through reliquary_i18n).
    illuminationBroadcastLine: '{name} has illuminated a Reliquary page: {page}',
    // Phase 7: profession mark find labels (player-visible chrome). Catalog page
    // names are NOT keys here: they resolve from the page id through
    // src/ui/reliquary_i18n.ts, the deed_i18n entity-style channel.
    markFind: {
      masterwork_first: 'First Masterwork',
      masterwork_weaponcrafting: 'Weaponcrafting Masterwork',
      masterwork_armorcrafting: 'Armorcrafting Masterwork',
      masterwork_tailoring: 'Tailoring Masterwork',
      masterwork_leatherworking: 'Leatherworking Masterwork',
      masterwork_jewelcrafting: 'Jewelcrafting Masterwork',
      masterwork_inscription: 'Inscription Masterwork',
      masterwork_engineering: 'Engineering Masterwork',
      gather_event_pristine_vein: 'Pristine Vein',
      gather_event_ancient_heartwood: 'Ancient Heartwood',
      gather_event_moonlit_bloom: 'Moonlit Bloom',
      gather_event_golden_harvest: 'Golden Harvest',
      gather_event_perfect_specimen: 'Perfect Specimen',
      // Phase 21: Rares of the Realm kill proofs, 'Slain: <mob display name>'
      // with names verbatim from MOBS (the server table and the wiki generator
      // carry the identical strings; tests/character_sheet.test.ts cross-pins).
      slain_old_greyjaw: 'Slain: Old Greyjaw',
      slain_mogger: 'Slain: Mogger',
      slain_grix_the_tunnelking: 'Slain: Grix the Tunnelking',
      slain_captain_verlan: 'Slain: Captain Verlan',
      slain_wraithbinder_maldrec: 'Slain: Wraithbinder Maldrec',
      slain_mirejaw_the_ravenous: 'Slain: Mirejaw the Ravenous',
      slain_sloomtooth_the_drowned: 'Slain: Sloomtooth the Drowned',
      slain_sister_nhalia: 'Slain: Sister Nhalia',
      slain_grubjaw: 'Slain: Grubjaw the Glutton',
      slain_ironvein_foreman: 'Slain: Ironvein Foreman',
      slain_brutok_skullsmasher: 'Slain: Brutok Skullsmasher',
      slain_voskar_emberwing: 'Slain: Voskar the Emberwing',
      slain_marrowlord_varkas: 'Slain: Marrowlord Varkas',
      slain_old_cragmaw: 'Slain: Old Cragmaw',
      slain_shardlord_kazzix: 'Slain: Shardlord Kazzix',
      slain_gleamstag: 'Slain: The Gleamstag',
      slain_old_marrowshell: 'Slain: Old Marrowshell',
      slain_aurelhorn: 'Slain: Aurelhorn, First of the Herd',
      slain_drakemaw_broodlord: 'Slain: Drakemaw Broodlord',
    },
    // Phase 8: Horizons account-scope chrome for weapon skins (account cosmetics).
    accountScopeBadge: 'Account',
    accountScopeNote: 'Account collection: unlocked across every character on this account.',
    // Phase 13: one display-name ladder (no humanized ids), authored source
    // lines for missing relics, page blurbs, and the search / ownership filter.
    unknownRelic: 'Unrecorded relic',
    sourceBossDungeon: 'Drops from {boss} in {dungeon}',
    sourceBoss: 'Drops from {boss}',
    sourceZone: 'Found in {zone}',
    sourceProfession: 'Earned through {profession}',
    sourceDeed: 'Awarded by the deed {deed}',
    sourceVendor: 'Sold by {vendor}',
    // {requirement} is the vendor's own lock-badge phrase (delveUi.shop.reqHeroic
    // / reqClears), pre-localized before it reaches this template: a signature
    // rare gated behind a delve clear reads "Sold by {vendor} (Requires a
    // Heroic clear)" instead of an unconditional "Sold by {vendor}" that looks
    // buyable on sight and reads as removed once it is not actually on the
    // counter yet.
    sourceVendorGated: 'Sold by {vendor} ({requirement})',
    // A relic with several live routes shows one line per route, so these read
    // as siblings of the six above rather than as a summary of them.
    // {boss} here is the open-world rare and {zone} where it camps: half an
    // answer either way, which is why they share one line.
    sourceBossZone: 'Drops from {boss} in {zone}',
    sourceDelve: 'Found in the delve {delve}',
    // "{rank}-rank" matches the established Rift wording (itemTooltip.riftTier,
    // sim.rift.raceWorldWin), and the reins come off the CLEAR, not one boss.
    sourceRift: 'Drops from {rank}-rank Rift clears',
    sourceQuest: 'Reward from the quest {quest}',
    sourceStore: 'Purchased from the WOC Store',
    // Award activities: the player action itself is the source, with no mob,
    // vendor, or quest in between.
    sourceActivityCorpseHarvest: 'Recovered while harvesting creature corpses',
    sourceActivityMasterworkCraft: 'Earned by crafting a masterwork',
    // The Riftbound bands: minted per participant for the party that wins a
    // ranked rift's first-clear race (addRiftProgressionLoot), any rank. The
    // English names the RACE, not a personal milestone: a party that clears a
    // ranked event after its first clear mints nothing (claimRiftFirstClear
    // returns won: false). The five non-Latin fills were sharpened WITH this
    // English at Phase 21 QA (both gained the ranked and party qualifiers;
    // the old fills carried the race reading but not those qualifiers).
    sourceActivityRiftFirstClear:
      "Awarded to every member of the party that wins a ranked Rift's first clear",
    // The Buried Hoard pieces (content/hoard_loot.ts): rolled from the reward
    // chest, never from the keeper's own loot, and at the tier the map buys.
    // Also the second source of the corpse-harvest specimens the same chest
    // pays (VAULT_MATERIAL_POOL, content/treasure_maps.ts).
    sourceActivityBuriedHoard:
      'Found in the reward chest of a Buried Hoard, the vault a treasure map leads to',
    // Lantern Hall's horse and sword (src/sim/guild_quartermaster.ts): bought, not dropped.
    sourceActivityLanternHall: "Bought for Lantern Seals from Lantern Hall's quartermaster",
    // Warfare Season 2 (content/pvp_honor_season2.ts): the PvP row of the Weekly
    // Vault rolls only Season 2 (weeklyLootPool('pvp')), beside the honor
    // quartermasters that sell it.
    sourceActivityWeeklyVaultPvp: 'Chosen from the PvP row of the Weekly Vault',
    // The aria label folds the lines through formatList (Intl.ListFormat), so
    // there is no join key to translate: CLDR owns the separators per locale,
    // including the final-conjunction shapes a pairwise key cannot express.
    // Missing cells fold the source line into the label so a keyboard or screen
    // reader user gets everything a hover tooltip shows; owned cells fold in the
    // first-find clear number on the same rule.
    cellMissingSourceAria: '{name}, not yet found, {source}',
    // {count} is the CLEAR number here too (see the firstFindClears note);
    // the obtain-count aria lives on the plurals bases with {clears}/{count}
    // split the other way round.
    cellOwnedClearsAria: '{name}, catalogued, first found on clear {count}',
    searchPlaceholder: 'Search relics',
    searchAria: 'Search The Reliquary by name',
    searchEmpty: 'No relics match that search.',
    // Distinct from searchEmpty: clicking Catalogued with nothing typed must not
    // blame a search the player never made.
    filterEmpty: 'No relics match this filter.',
    filterGroupAria: 'Filter relics by whether you have found them',
    // SR-only description on the relic grid: roving tabindex leaves one tab
    // stop, and list/listitem announces no keyboard model of its own.
    gridKeyboardHint: 'Use the arrow keys to move between relics, Home and End for the ends.',
    filterAll: 'All',
    filterOwned: 'Catalogued',
    filterMissing: 'Missing',
    // The same chip state on a SHELF narrows whole pages by illumination, so
    // the shelf paints its own labels, empty line and group name: a page is
    // illuminated or still has relics remaining, never "catalogued".
    filterIlluminated: 'Illuminated',
    filterRemaining: 'Remaining',
    filterEmptyPages: 'No pages match this filter.',
    filterGroupAriaPages: 'Filter pages by whether they are illuminated',
    // Phase 14: the Overview becomes the way IN to the catalog. Recent finds
    // are jump buttons, each strip keeps its label and explains itself when
    // empty, and three shelf cards summarize the shelves the rail lists.
    recentJumpAria: 'Open the page for {name}',
    recentEmpty: 'No finds yet. Relics you catalogue from now on land here.',
    nearlyEmpty: 'Pages within reach of completion gather here.',
    // A live needle that empties ONE strip while the other keeps matches: the
    // whole-Overview searchEmpty line stays reserved for the nothing-anywhere
    // case, so the emptied strip explains itself instead of sitting as a bare
    // label over nothing.
    stripNoMatch: 'Nothing here matches your search.',
    shelfRecent: 'Latest find: {name}',
    shelfNoFinds: 'Nothing catalogued on this shelf yet.',
    shelfOpenAria: 'Open the {name} shelf, {owned} of {total} filled',
    // Why a page can read full while the catalog total is smaller than the sum
    // of the page totals: a relic on two pages is one relic.
    sharedUniquesNote:
      'Your overall total counts each relic once; shelf and page counts list every slot, so a relic shown on more than one page is counted by each of them.',
    // Phase 9: character sheet labeled completion pair + Curator rank.
    charCompletionLabel: 'Reliquary',
    charCompletion: '{owned}/{total}',
    charRankLabel: 'Curator',
    charOpen: 'The Reliquary',
    // Phase 15: the always-on HUD tracker (#reliquary-tracker) and the pin
    // control that fills it. The row tally reuses hudChrome.questTracker.count
    // and the row progress reuses progressText above, so neither is duplicated
    // here. The pin cap note is a real refusal, not a silent no-op (the deeds
    // watchFull precedent).
    trackerLabel: 'Reliquary',
    collapseHint: 'Collapse Reliquary tracker',
    expandHint: 'Expand Reliquary tracker',
    openWindowHint: 'Open The Reliquary',
    pin: 'Pin',
    unpin: 'Unpin',
    pinFull: 'The tracker is full (up to {cap} pages)',
    pinAria: 'Pin {name} to the HUD tracker',
    unpinAria: 'Unpin {name}',
    // The summary band's eye toggle for the HUD tracker's master switch
    // (showReliquaryTracker). The label is the toggle's constant accessible
    // name (aria-pressed carries the state); each hint is the action the
    // press performs, rendered through the window's shared tooltip seam
    // (reliquary_window.ts attachTooltip; that window never sets a native
    // title, a pinned contract), not a title attribute.
    trackerToggleLabel: 'HUD tracker',
    trackerToggleShowHint: 'Show the Reliquary tracker on your screen',
    trackerToggleHideHint: 'Hide the Reliquary tracker from your screen',
    // Phase 22: realm population rarity (the hudChrome.deeds.rarityLine
    // sibling). {percent} arrives pre-formatted through formatNumber's percent
    // style. "Found" is deliberate over "Owned": the aggregate counts sticky
    // first discovery (items) and kill proofs (marks), so it stays true for a
    // mount whose reins were later sold or traded away.
    rarityLine: 'Found by {percent} of collectors',
    pageRarityLine: 'Illuminated by {percent} of collectors',
    // Joins a cell's base aria sentence and the rarity sentence; the key owns
    // the punctuation so locales can reorder or repunctuate the pair.
    cellAriaWithRarity: '{base}, {rarity}',
    // Joins a cell's base aria sentence and the account-scope badge, so the
    // weapon-skin scope fact is not hover-only; the key owns the punctuation.
    cellAriaWithAccountScope: '{base}, {scope}',
  },
  deeds: {
    title: 'Book of Deeds',
    close: 'Close the Book of Deeds',
    searchPlaceholder: 'Search deeds',
    searchAria: 'Search deeds by name',
    renownLabel: 'Renown',
    countLabel: '{earned}/{total} deeds',
    completionAria: 'Deeds earned: {earned} of {total}',
    recentLabel: 'Recent:',
    recentJumpAria: 'Jump to {name}',
    nearestLabel: 'Nearly there:',
    filterGroupAria: 'Filter deeds',
    filterAll: 'All',
    filterEarned: 'Earned',
    filterUnearned: 'Unearned',
    filterNearly: 'Nearly done',
    categoriesAria: 'Deed categories',
    catProgression: 'Progression',
    catCombat: 'Combat',
    catDungeon: 'Dungeons',
    catDelve: 'Delves',
    catChronicle: 'Chronicles',
    catCollection: 'Collection',
    catPvp: 'PvP and Sport',
    catSocial: 'Social',
    catExploration: 'Exploration',
    catFeat: 'Feats',
    categoryCountAria: '{category}: {earned} of {visible} deeds earned',
    emptyCategory: 'No deeds match here.',
    progressText: '{current}/{target}',
    progressAria: 'Progress: {current} of {target}',
    renownChip: '{renown} Renown',
    earnedDate: 'Earned {date}',
    // The account-wide Book (src/sim/account_ledger.ts): which characters on
    // the account earned the deed, each with its earn date where one is
    // recorded (deeds_window.ts card foot), and the summary band's scope
    // disclosure (the ranked-surface rule: a re-scoped count names its scope).
    earnedBy: 'Earned by {names}',
    earnerWithDate: '{name} ({date})',
    accountScopeNote: 'Shared by every character on your account',
    accountScopeHint:
      'A deed any character on your account accomplishes is earned here too, and the Book names who earned it.',
    featRibbon: 'Feat',
    hiddenBadge: 'Hidden',
    titleChip: 'Title reward',
    borderChip: 'Border reward',
    // A deed paying a cosmetic beyond the Book (the Smith's Heart's feats and meta).
    cosmeticChip: 'Cosmetic reward',
    rewardAppearance: 'Reward: the {name} weapon appearance, for every character on your account',
    rewardMount: 'Reward: the {name} mount',
    watch: 'Watch',
    unwatch: 'Unwatch',
    watchFull: 'Watchlist full ({cap} max)',
    watchAria: 'Watch {name} on the HUD tracker',
    unwatchAria: 'Stop watching {name}',
    // The worn-cosmetics shelf: the rail button names both pickers it holds,
    // then one heading, group label, None option and empty line per picker.
    // Border options are named by their DEED (a border reward carries a slug,
    // never player-facing display text of its own).
    cosmeticsSection: 'Titles and Borders',
    titlesSection: 'Titles',
    // UNRENDERED since the picker groups took their accessible name from the
    // visible headings (aria-labelledby); kept because the shipped locale
    // fills carry it. Candidate for removal at a release locale fill.
    titlesAria: 'Choose your displayed title',
    titlesNone: 'No Title',
    titlesEmpty: 'Earn a title-bearing deed to unlock this shelf.',
    bordersSection: 'Borders',
    bordersNone: 'No Border',
    bordersEmpty: 'Earn a border-bearing deed to unlock this shelf.',
    // The buddy shelf (owner request 2026-09-09): pick a collected companion
    // to summon it, drag one onto the action bar, and dress the one that is
    // out in an unlocked look.
    buddiesSection: 'Buddies',
    buddiesNone: 'No Buddy',
    buddiesEmpty: 'Collect a companion to summon it from this shelf.',
    buddyDragHint: 'Drag onto your action bar',
    looksSection: 'Buddy Looks',
    looksNone: 'Own Look',
    looksNoBuddy: 'Summon a companion to choose its look here.',
    looksEmpty: 'This companion has no looks unlocked yet.',
    unlockedBanner: 'Deed accomplished: {name}',
    unlockedTitleHint: 'New title earned: {title}. Choose it in the Book of Deeds.',
    // The border sibling. It names the DEED rather than a reward text, since a
    // border reward carries only a palette slug.
    unlockedBorderHint: 'New border earned: {name}. Wear it from the Book of Deeds.',
    broadcastLine: '{name} has accomplished a deed: {deed}',
    rarityLine: 'Earned by {percent} of adventurers',
    // The exploration-deed card's still-missing-places line (deeds_window.ts
    // missingPoiLabels): which named places an unearned wayfarer deed still
    // needs, so a player is never left guessing which one of the ten never
    // registered.
    stillToVisit: 'Still to visit: {places}',
    trackerLabel: 'Deeds',
    collapseHint: 'Collapse deed tracker',
    expandHint: 'Expand deed tracker',
    // Compact touch tier: the tracker header is a count chip that opens the Book
    // of Deeds dialog rather than toggling the inline watch list.
    openBookHint: 'Open the Book of Deeds',
    charTitleLabel: 'Title',
    charTitleNone: 'No title chosen',
    charOpenBook: 'Book of Deeds',
    // The character sheet's earned-border badges: the worn one says so in its
    // own label, so the state never rides the badge colour alone.
    charBorderWorn: '{name} (worn)',
    // The Renown tab of the high-score window: tab label, the deeds-board
    // column headers (rank/name reuse the shared game.leaderboard.* headers,
    // the Renown column reuses renownLabel above), the visible account-scope
    // note, the viewer's standing line (the Renown-carrying arm for a current
    // server, the rank-only arm when an older server omits self.renown), and
    // the empty-board state. Renown is the ONE ranked number on the board:
    // there is deliberately no deed-count column (issue #2044).
    lbTab: 'Renown',
    lbTitleCol: 'Title',
    lbScopeNote:
      'Accounts ranked by lifetime Renown. Each deed counts once across all characters on an account.',
    lbSelfAccount: 'Your account: rank {rank}, top {percent} percent, {renown} Renown',
    lbSelfRank: 'Your account: rank {rank}, top {percent} percent',
    lbEmpty: 'No ranked chroniclers yet.',
    // The options-window account row (accounts.deed_broadcasts): whether a
    // marquee unlock is shared with guildmates and followers, AND whether the
    // Discord activity feed posts the account's deed and masterwork cards
    // (R58: one consent flag gates all three surfaces; masterwork cards go
    // ONLY to Discord, so the label keeps the two audiences distinct).
    broadcastsLabel:
      'Share deed unlocks with guildmates and followers, and deed and masterwork cards with the Discord feed',
    // The name-plus-title display pattern every titled surface composes
    // through (chat sender, target frame): the bracket decoration and its
    // placement around the name live HERE so a locale owns both. Non-wordy
    // after placeholder strip, so no forced non-Latin fills.
    titledName: '{name} [{title}]',
  },
  // World map continent overview (right-click the map, or the level-toggle
  // button, to zoom out to the whole world; click a region to open its zone map).
  continentMap: {
    title: 'World Map',
    // aria-live summary announced when the overview opens.
    summary: 'World map. Choose a zone to open its map.',
    // Level-toggle button visible text per level (the accessible name too). The
    // static aria/title is generic so it never needs a per-level setAttribute.
    toWorld: 'World map',
    toZone: 'Zone map',
    // Third stop of the cycle inside an instance (and outside, when a party member
    // is in a dungeon whose floor plan can be drawn): the schematic instance map.
    toInstance: 'Instance map',
    toggleAria: 'Switch between the world map, zone map, and instance map',
    // Hover tooltip over a zone region: its name plus the suggested level band.
    levels: 'Levels {min} to {max}',
  },
  // The raid atlas (src/ui/hud/raid_atlas/): the Smith's Heart's illustrated
  // M-map, its pages, room names, tools, pin styles and legend.
  raidAtlas: {
    canvasAria: 'Raid map',
    // The cartouche's progress line: plural on the boss total (tPlural).
    subtitle: {
      one: '{floor}: {defeated} of {total} boss defeated',
      other: '{floor}: {defeated} of {total} bosses defeated',
    },
    north: 'N',
    scale: '{yards} yd',
    floorsAria: 'Map pages',
    floor: {
      veins: 'The Veins',
      heart: 'The Heart',
    },
    youAreHere: 'You are here',
    room: {
      cleft: 'The Cleft',
      gallery: 'Hammer Gallery',
      quarry: "Smith's Quarry",
      balcony: 'The Balcony',
      ring: 'The Ring',
      dais: 'Seal Dais',
      cornice: 'Storm Cornice',
      bridge: 'Wind Bridge',
      basin: 'Quench Basin',
      hearth: 'The Hearth',
      castingFloor: 'Casting Floor',
      anvil: 'Anvil of the World',
      terrace: 'Arrival Terrace',
    },
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    reset: 'Show the whole map',
    pinTool: 'Place pins',
    pinToolHint: 'Pin tool on: tap or click the map to place a pin',
    pinStyle: 'Pin style',
    pinEdit: 'Edit pin',
    removePin: 'Remove pin',
    clearPins: 'Remove all pins',
    done: 'Done',
    pinIconsAria: 'Pin icon',
    pinColorsAria: 'Pin colour',
    pinIcon: {
      star: 'Star',
      flag: 'Flag',
      skull: 'Skull',
      swords: 'Swords',
      shield: 'Shield',
      diamond: 'Diamond',
    },
    pinColor: {
      gold: 'Gold',
      red: 'Red',
      blue: 'Blue',
      green: 'Green',
      purple: 'Purple',
      white: 'White',
    },
    legendToggle: 'Legend',
    legend: {
      you: 'You',
      member: 'Raid member',
      boss: 'Boss',
      engaged: 'Boss in combat',
      defeated: 'Boss defeated',
      portal: 'Portal',
      entrance: 'Entrance',
      pin: 'Your pin',
      shared: 'Raid mark (shared)',
      river: 'Path of light to a guardian',
    },
    // The group's shared raid marks (src/ui/hud/raid_atlas/raid_atlas_shared_marks.ts):
    // the eight raid-marker symbols set on the map for everyone in the instance,
    // apart from the player's own pins. The symbols' names are hud.markers.names.*.
    shared: {
      tool: 'Raid marks',
      title: 'Raid marks',
      symbolsAria: 'Raid mark symbols',
      placeHint:
        'Tap or click the map to place {marker} for your group. Tap or click a raid mark to remove it.',
      clearAll: 'Clear all',
      noteEditable: 'Everyone in your group sees these marks.',
      readOnly: 'Only the raid leader can place raid marks.',
    },
    hintDesktop:
      'Scroll to zoom, drag to pan, double-click to zoom in. Right-click the map to place a pin, right-click a pin to remove it, click a pin to restyle it.',
    hintTouch:
      'Pinch to zoom and drag to pan. Turn on the pin tool, then tap the map to place a pin; tap a pin to restyle or remove it.',
    // The boss pins' portrait medallions and their tooltip card
    // (src/ui/hud/raid_atlas/raid_atlas_boss_pins.ts): the encounter's subtitle,
    // its state and a short lore note drawn from docs/design/raid/smith_heart.md.
    boss: {
      aria: 'Boss: {name}, {state}',
      state: {
        alive: 'Alive',
        engaged: 'In combat',
        dead: 'Defeated',
      },
      hammer: {
        title: 'The Hammer Council',
        subtitle: '{lead} and {partner}',
        lore: 'Two beings of living stone share the Hammer, the strength that shapes the mountain. Without their master they keep his last order with blind force: crush whatever enters the Quarry. The Seam Singer wakes the rock with her song, and the Guardian brings it down.',
      },
      breath: {
        subtitle: 'Strength of the Bellows',
        lore: "The Breath of the bellows once fanned the Smith's forge, and now it sleeps in the north vein, high on a cornice over open sky. Its guardian is granite and crystal held together by living wind, and its gales can lift a raid from the stone.",
      },
      quench: {
        subtitle: 'Queen of the Frozen Lake',
        lore: 'The Quench is the cold water that hardens a blade, and its strength sleeps beneath a frozen lake in the east vein. Its keeper is a giantess of dark slate and ice, crowned in frost, a star of cold blazing in her chest. She fights with her fists, and where she strikes, the lake breaks.',
      },
      heat: {
        subtitle: 'Giant of the Wellspring',
        lore: "The Hearth keeps the Smith's oldest flame, white-gold fire sealed in living crystal and black basalt. Its guardian stands waist-deep in the wellspring, as tall as seven men, and never leaves it: the raid must come to the fire.",
      },
      final: {
        subtitle: 'The Four Veins Made One',
        lore: "Before he lay down to become Thornpeak, the Smith split his strength in four so his seal would hold for centuries. Here on the Anvil of the World the four veins gather into one mindless body. It means to finish its master's last task: seal the mountain forever, with everything that breathes inside.",
      },
    },
  },
  // World map atlas rail. These labels name visible filters, quest actions,
  // region facts, and the compact marker legend; wordy values carry same-change
  // fills in the five non-Latin runtime overlays.
  mapAtlas: {
    level: 'Level {level}',
    landmarkCount: '{count} landmarks',
    filtersAria: 'Map layers',
    filters: {
      quests: 'Quests',
      gather: 'Gather',
      dungeons: 'Dungeons',
      services: 'Services',
      players: 'Players',
    },
    trackedQuests: 'Tracked quests',
    noTrackedQuests: 'No tracked quests',
    availableNearby: 'Available nearby',
    noNearbyQuests: 'No nearby quests',
    distance: '{distance} yards',
    showRoute: 'Show Route',
    // The tracking pair. Both labels live here because the two controls that
    // flip local quest tracking share them: the atlas rail's Untrack button and
    // the quest log's per-quest toggle, which is the way back from untracked.
    untrack: 'Untrack',
    track: 'Track',
    // The rail's world-quest section (src/ui/hud/map/world_quest_rail_*): the
    // day's board, the shared marker selection, and the one daily replacement,
    // which always confirms before it reaches the world. The refusal reasons
    // re-localize the sim's canRerollWorldQuest texts by identity.
    worldQuests: {
      heading: 'World quests today',
      count: '{done} / {total}',
      empty: 'No world quests today',
      replacement: 'Replacement',
      state: {
        active: 'In progress',
        completed: 'Done',
      },
      reroll: 'Replace quest',
      rerollNote: 'One replacement available today',
      rerollUsed: 'Replacement used today',
      rerollReason: {
        noCycle: 'No board today',
        usedToday: 'Replacement used today',
        completed: 'A completed quest cannot be replaced',
        inProgress: 'A quest in progress cannot be replaced',
        notActive: 'This quest is not on your board',
        noAlternative: 'No other quest is available in that zone today',
        unknown: 'This quest cannot be replaced today',
      },
      confirmTitle: 'Replace this world quest?',
      confirmBody:
        'You can replace only one world quest a day, and it cannot be undone. {quest} will be swapped for another quest in its zone.',
      confirmOk: 'Replace',
      confirmCancel: 'Cancel',
    },
    legend: {
      dungeon: 'Dungeon',
      ore: 'Ore',
      herb: 'Herb',
      mail: 'Mail',
      passage: 'Passage',
    },
    // The rail's own collapse toggle (map_sidebar_controller.ts): the accessible
    // name/title pair, following the tracker collapse convention (e.g.
    // hudChrome.deeds.collapseHint / expandHint).
    collapseHint: 'Collapse map sidebar',
    expandHint: 'Expand map sidebar',
    // The divider between the sidebar and the map (map_rail_resize_controller.ts):
    // its accessible name, and the hover hint saying how to use it.
    resizeRailAria: 'Map sidebar width',
    resizeRailHint: 'Drag to resize the map sidebar. Double-click to reset.',
  },
  // Ranked Arena's minimum-level queue gate (src/sim/social/arena.ts
  // arenaQueueJoin, 1v1/2v2 only): the arena window's disabled-queue note
  // when the local character is below the floor.
  arenaGate: {
    minLevelNote: 'Requires level {level}',
  },
  // The $WOC Exchange window (docs/prd/woc/marketplace.md): USD-denominated
  // auctions settled in $WOC, browser web + website desktop only,
  // config-gated server-side.
  // Every USD amount renders through formatNumber currency options and every
  // timestamp through formatDateTime (UTC plus local, per the PRD); the
  // window never composes numbers into these strings by concatenation.
  // Wallet-bridge failure classes (src/ui/wallet_bridge_reason_text.ts): the
  // bridge throws English prose and provider Errors, and these are the
  // player-facing lines the classifier resolves instead of rendering
  // err.message raw. Shared by every surface the bridge signs for (the
  // Exchange, the trade arm, the Claudium checkout).
  walletBridge: {
    cancelled: 'The wallet request was cancelled. Nothing was sent.',
    timeout: 'Your wallet did not respond in time. Open the wallet and try again.',
    notConnected: 'Connect and verify a wallet, then try again.',
    unsupported: 'This wallet cannot complete that action. Connect a different wallet.',
    unavailable: 'No wallet connection is available here. Reconnect your wallet and try again.',
    badResponse: 'Your wallet returned an unusable answer. Try again.',
  },
  wocMarket: {
    title: '$WOC Exchange',
    close: 'Close the Exchange',
    launcherLabel: '$WOC Exchange',
    tabBrowse: 'Browse',
    tabSell: 'Sell',
    // "My", said outright: the tab is the viewer's own bids and listings, and
    // the bare "Activity" read as a market-wide feed (Zyzz's dev-test note).
    tabActivity: 'My Activities',
    // The Sales History tab: every completed sale on the realm, newest first.
    tabHistory: 'Sales History',
    // The tab strip's own accessible name (the store's 'WOC Store sections'
    // precedent), never the window title twice.
    tabsLabel: '$WOC Exchange sections',
    loading: 'Loading the Exchange...',
    loadFailed: 'The Exchange could not be reached. Try again shortly.',
    disabledRealm: 'The $WOC Exchange is not available on this realm.',
    // The wrapped DESKTOP shell's (Electron, Steam, packaged website build)
    // launcher confirm dialog (src/ui/woc_market_link.ts): the Exchange
    // itself stays fail-closed there (docs/prd/woc/marketplace.md), so this
    // hands the player off to the browser build instead of leaving the
    // launcher unexplained. Never shown on Capacitor native.
    browserOnlyConfirmTitle: 'Open the $WOC Exchange in your browser?',
    browserOnlyConfirmBody:
      'The $WOC Exchange runs on the browser version of World of ClaudeCraft only. This opens World of ClaudeCraft in your browser, where you can sign in and open the Exchange; the game keeps running here.',
    browserOnlyConfirmOpen: 'Open in Browser',
    browserOnlyConfirmCancel: 'Cancel',
    // Names no cause (an operator pause and an unhealthy price print both
    // land here) and every action the pause refuses (guardEnabledHealthy
    // gates listing, bidding, offers and the payment quote); a payment
    // already sent is not health-gated and still settles.
    pausedBanner:
      'Trading is paused. Auctions keep counting down; new listings, bids, offers, and payments wait until trading resumes, and a payment already sent still settles.',
    walletLinkedDisconnected:
      'Your public address is linked. Reconnect that wallet app when you want to pay with $WOC.',
    walletLinkedConnected: 'Your linked wallet app is connected and ready for $WOC purchases.',
    walletUsdBalance: '{amount} USD',
    walletUsdUnknown: 'Unknown',
    // The card's dismiss button (accessible name). Only the two linked states
    // offer it (woc_wallet_card_dismiss.ts); the card returns when the state changes.
    walletCardDismiss: 'Hide wallet card',
    // The rate is per ONE dollar, said outright: 'per USD' read as a unit
    // label and players asked per how many.
    rateNote: 'Rate: about {tokens} $WOC per $1.00 USD as of {time}.',
    // Under the paused banner the print is the last KNOWN rate, dated, never a
    // live one.
    rateNotePaused: 'Last known rate: about {tokens} $WOC per $1.00 USD as of {time}.',
    // Anchored to the amount it converts (the current bid, else the starting
    // bid: the same rule the server priced); the fixed-at-payment rule lives
    // in the bid form's own warning.
    estimateNote: 'About {tokens} $WOC for {usd} at the current rate.',
    browseEmpty: 'No listings right now. Check back soon.',
    browseError: 'Listings could not be loaded.',
    colItem: 'Item',
    colSeller: 'Seller',
    colCurrentBid: 'Current bid',
    colBuyNow: 'Buy now',
    colTimeLeft: 'Time left',
    // The Sales History table columns (Item and Seller reuse the two above).
    colBuyer: 'Buyer',
    colSoldAt: 'Sold',
    colSalePrice: 'Sale price',
    colSaleType: 'Type',
    // The sale-type cell values (independent of the filter labels: a filter
    // reads "Buy now", a completed sale reads its type the same but they
    // translate separately). An unstamped pre-feature sale reads Unknown.
    saleTypeAuction: 'Auction',
    saleTypeBuyNow: 'Buy now',
    saleTypeDirected: 'Directed',
    saleTypeUnknown: 'Unknown',
    // The Sales History faces.
    historyEmpty: 'No sales recorded yet.',
    historyError: 'Sales history could not be loaded.',
    reserveMet: 'Reserve met',
    reserveNotMet: 'Reserve not met',
    yourListing: 'Your listing',
    buyNowLockedBadge: 'Purchase in progress',
    // The badges' explainers (the shared tooltip box, hover, focus and touch):
    // a bidder's only encounter with a hidden reserve, and what a locked or
    // own listing means for them.
    reserveMetTip: 'The seller set a hidden minimum price, and the current bid meets it.',
    reserveNotMetTip:
      'The seller set a hidden minimum price. If the highest bid at close is below it, the item is not sold and every bond is returned.',
    yourListingTip:
      'You listed this item. You cannot bid on your own listing; while it has no bids you can cancel it here or from Activity.',
    buyNowLockedTip:
      'Another buyer holds this listing while they pay. If they do not pay in time, it reopens.',
    pagePrev: 'Previous page',
    pageNext: 'Next page',
    pageNumber: 'Page {current}',
    sortLabel: 'Sort',
    sortEnding: 'Ending soonest',
    sortNewest: 'Newest',
    sortPriceAsc: 'Price: low to high',
    sortPriceDesc: 'Price: high to low',
    // The Browse filters (the server-validated browse params, finally on the
    // strip): quality and format are closed vocabularies, the item box is a
    // free-text name search resolved to item ids client-side and applied on
    // change (Enter or blur), never per keystroke.
    filterQuality: 'Quality',
    filterFormat: 'Format',
    filterAny: 'Any',
    filterFormatAuction: 'Auction',
    filterFormatBuyNow: 'Buy now',
    filterItemLabel: 'Item',
    filterItemPlaceholder: 'Search by item name',
    // The stamped category axes: the player split (weapons and armor apart,
    // unlike the policy's one equipment bucket) plus the finer weapon-type /
    // armor-slot axis, whose option labels come from the shared families
    // (weaponTypeLabel, itemSlotLabel).
    filterCategory: 'Category',
    filterCategoryWeapon: 'Weapons',
    filterCategoryArmor: 'Armor',
    filterCategoryMount: 'Mounts',
    filterSubcategory: 'Type',
    // The seller click-through: a seller's recent completed trades, opened
    // from any Browse row's seller cell, with its own way back.
    sellerLinkAria: 'View recent trades by {name}',
    sellerTitle: 'Recent trades by {name}',
    sellerBack: 'Back to Browse',
    sellerEmpty: 'No completed trades yet.',
    sellerError: 'Recent trades could not be loaded.',
    sellerSaleRow: '{time}: {item} to {buyer} for {usd}',
    detailTitle: 'Listing',
    detailSeller: 'Sold by {name}',
    detailEndsAt: 'Ends {utc} UTC ({local} local)',
    detailStartingBid: 'Starting bid: {usd}',
    detailCurrentBid: 'Current bid: {usd}',
    detailNoBids: 'No bids yet',
    detailMinNext: 'Minimum next bid: {usd}',
    detailBuyNow: 'Buy now: {usd}',
    detailSales: 'Recent sales',
    detailSaleRow: '{time}: {seller} sold to {buyer} for {usd}',
    detailNoSales: 'No recorded sales for this item yet.',
    // The history is its own round trip: while it is on its way the pane says
    // so, never 'no recorded sales'.
    detailSalesLoading: 'Loading recent sales...',
    bidLabel: 'Your bid (USD)',
    bidPlaceholder: 'Enter a USD amount',
    bidButton: 'Place bid',
    bidAria: 'Place a bid on {item}',
    // The disclosure well's toggle: the full commitment disclosures collapsed
    // behind one line so Place bid stays above the fold (aria-expanded says
    // which state the button is in; the label never changes).
    bidTermsToggle: 'Bid terms',
    // The row activator opens the listing (a buy-now-only listing takes no
    // bids, and neither does your own), so its name says that.
    rowOpenAria: 'View the listing for {item}',
    buyNowButton: 'Buy now for {usd}',
    buyNowAria: 'Buy {item} now for {usd}',
    cancelButton: 'Cancel listing',
    cancelAria: 'Cancel your listing of {item}',
    // The bond schedule for THIS listing: both figures are server-computed
    // and ride the listing view (the bond for the minimum next bid; a higher
    // bid holds more), on top of the bid, and every way it comes back. The
    // forfeit and strike rule is stated once, in bidBindingNote.
    bidBondNote:
      'Placing a bid holds a refundable bond in $WOC on top of the bid: {bond} for a bid of {bid}, more for a higher bid. It is returned when you are outbid or lose, or after you pay if you win; a second-chance offer holds it again.',
    // The GENERAL bond schedule for an arbitrary typed bid, resolved from the
    // figures /status ships (the copy-figures rule: named figures come off
    // the wire, never hard-coded prose). Rendered only when the server sent
    // them; an older server keeps the figure-free bidBondNote alone.
    bidBondSchedule: 'The bond is {rate} percent of your bid, at least {min} and at most {max}.',
    // The bond payment window off /status: an unpaid bond lapses the bid.
    bidBondPayWindow: 'Pay the bond within {duration} of placing your bid, or the bid lapses.',
    // The pre-bid commitment disclosures (draft Terms 10.4/10.5), shown
    // BEFORE the first bond charge: a bid binds once its bond is signed.
    bidBindingNote:
      'A bid is binding once you sign its bond transaction: it cannot be withdrawn, and if you win and do not pay, the bond is forfeited and your account earns a Marketplace strike.',
    // The anti-snipe rule with its real figures (2 minutes, capped at 30
    // past the listed end; pinned against the server constants), and what a
    // bond that confirms after the close is: not counted, refunded.
    bidCloseNote:
      'A bid whose bond confirms in the last 2 minutes extends the auction to 2 minutes after that bid, up to 30 minutes past the listed end. A bond that confirms after the auction closes does not count and is refunded.',
    // Bidder-facing second-chance disclosure, shown when the seller opted in:
    // the cascade is automatic (the bond is re-held and a settlement opens),
    // not an offer the bidder accepts.
    offerNextNote:
      'If the winner does not pay, you may become the buyer at your own bid: your bond is held again (or asked for again if it was already returned) and payment is due within {duration}.',
    // Buy now claims the listing; walking away has a cost of its own.
    // The real figures (a 270 second hold, a 30 minute per-listing cooldown,
    // three unpaid Buy Nows per rolling hour; pinned against the server
    // constants), in plain words.
    buyNowNote:
      'Buy now holds this listing for you for about four and a half minutes while you pay. If you do not pay in time, you cannot try this listing again for 30 minutes, and three unpaid Buy Nows within an hour pause Buy Now for you until the oldest is an hour old.',
    variableTokenWarning:
      'You are committing to pay a USD value in $WOC. The exact token amount is set by a fresh quote when payment is requested and may differ from the estimate.',
    // On the quote faces the amount IS fixed until the quote expires: the note
    // says that instead of warning that the number on screen may still move.
    quoteFixedNote: 'This quote fixes the $WOC amount until it expires. A new quote may differ.',
    settlementDeadlineNote: 'If you win, payment is due within {duration} of the auction closing.',
    // The claim_cooldown refusal's parametric variant: rendered by the
    // api_error matcher when the server names the remaining time (it lives
    // here because the apiError catalog is a strict bijection with the
    // server code set).
    claimCooldownRetry: 'You recently walked away from a Buy Now. Try again in {duration}.',
    // Named after the document it links (10.3: presented, or clearly linked,
    // at the moment of acceptance), not a settlement-mechanics nickname.
    termsLabel: 'I accept the Marketplace terms.',
    termsLink: 'View the Marketplace terms (opens in a new tab)',
    quoteTitle: 'Confirm payment',
    quoteTotal: 'Total: {tokens} $WOC',
    quoteSeller: 'Seller receives: {tokens} $WOC',
    // The two fee legs name what each share is: the buyer never reads the
    // seller's fee note.
    quoteBurn: 'Burned (removed from supply): {tokens} $WOC',
    quoteTreasury: 'To the game treasury: {tokens} $WOC',
    quoteExpires: 'Quote expires in {duration}',
    // The static-time twin for cold surfaces with no countdown driver (the
    // trade arm's review panel).
    quoteExpiresAt: 'Quote expires at {time}.',
    quoteExpired: 'The quote expired. Request a fresh one.',
    quoteSign: 'Sign and pay',
    quoteRefresh: 'New quote',
    quoteCancel: 'Not now',
    quoteBondFor: 'Refundable bid bond: {usd}',
    // The bond face names its listing's item when the painter knows it (a
    // retry after a declined wallet still says which auction it is for).
    quoteBondForItem: 'Refundable bid bond for {item}: {usd}',
    quoteSettlementFor: 'Settlement for {item}: {usd}',
    // The claim's own payment deadline on the settlement quote face (the trade
    // arm's quote face shows its twin); a public Buy Now that lapses earns a
    // cooldown, not a strike, so this line names no strike.
    paymentDueAt: 'Payment is due by {time}.',
    signing: 'Waiting for your wallet...',
    signFailed: 'Your wallet did not complete the payment. Check the wallet and try again.',
    // The step-up (listing / directed acceptance) authorization is a message
    // signature that moves NO funds, so its failure must not say "payment".
    signFailedConfirm: 'Your wallet did not sign the confirmation. Check the wallet and try again.',
    confirming: 'Confirming on chain...',
    // The listing submit's second phase is a plain REST create, not an on-chain
    // settlement: it must not borrow the payment path's "Confirming on chain".
    listing: 'Listing your item...',
    activityCancelPending: 'Cancel pending',
    activityDirected: 'Directed sale',
    bidPlacedStanding: 'Your bid stands. You are the high bidder.',
    bidPlacedOutbid: 'Your bond confirmed, but a higher bid landed first.',
    purchaseComplete: 'Purchase complete. Your item arrives by Ravenpost mail.',
    // A CONFIRMED or DELIVERING answer is decided money whose delivery has
    // not finished: not "complete" yet, and not "confirming" any more.
    paymentConfirmedDelivering:
      'Payment confirmed. Your item arrives by Ravenpost mail once delivery completes.',
    listingCreated: 'Your listing is live.',
    listingCancelled: 'Listing cancelled. Your item returns by Ravenpost mail.',
    listingCancelPending:
      'Cancel pending: a buyer holds the purchase window. Unless they pay, the listing closes and your item returns by Ravenpost mail.',
    sellTitle: 'Create a listing',
    // The RESOLVED sell-empty caption: {floor} is this realm's live quality
    // floor off /status (localized through itemQualityLabel), and the
    // collectible sentence below it is chosen from the realm's own category
    // switches, so the copy names what THIS realm takes instead of a generic
    // "some realms" sentence (the copy-figures rule). Replaces the retired
    // figure-free sellEmpty; the ready model always has the figures.
    sellEmptyFloor:
      'No eligible items in your bags. This realm takes unbound equipment of {floor} quality or better.',
    // The collectible-category sentence, one key per switch combination so no
    // locale ever composes a list in code; omitted when both are off.
    sellCollectiblesBoth: 'Mounts and mech chroma plates can also be listed.',
    sellCollectiblesMounts: 'Mounts can also be listed.',
    sellCollectiblesChromas: 'Mech chroma plates can also be listed.',
    // A copy the player locked themselves is filtered out of the picker; the
    // note says so instead of leaving it silently missing.
    sellLockedHidden: 'Locked items are not listed here. Unlock them in your bags to sell them.',
    sellSearchPlaceholder: 'Type to filter your bags',
    sellClear: 'Clear {item} and choose another',
    sellChoose: 'Item to list',
    sellNoMatches: 'No items match that search',
    sellBuyNowAboveStart: 'The buy-now price must be higher than the starting bid.',
    sellFormat: 'Format',
    sellFormatAuction: 'Auction',
    sellFormatBuyNow: 'Buy now only',
    sellFormatAuctionBuyNow: 'Auction with buy now',
    sellStart: 'Starting bid (USD)',
    sellReserve: 'Reserve (USD, optional)',
    sellReserveNote:
      'Optional, at least the starting bid. Bidders see only whether it is met; if the highest bid at close is below it, the item comes back to you unsold and every bond is returned.',
    sellBuyNowNote: 'Required. A buy-now listing sells at this price with no bidding.',
    sellBuyNowAuctionNote:
      'Optional. Set a price a buyer can pay to end the auction early; it must be above the starting bid and the reserve.',
    sellBuyNowPrice: 'Buy-now price (USD)',
    sellDuration: 'Duration',
    sellOfferNext:
      'If the winner does not pay, sell to the next-highest bidder whose bid meets the reserve, at their bid, instead of ending unsold.',
    sellSubmit: 'List item',
    sellSubmitAria: 'List {item} on the Exchange',
    // The fee schedule is service configuration and is not on the wire, so
    // the note names no percentage: the resolved fee for the price being
    // typed renders beside it from the server's estimate (an auction's fee
    // follows the final price).
    sellFeeNote:
      'A completed sale pays an Exchange fee out of the price: part is burned and part goes to the treasury, and you receive the remainder at your linked wallet in the settlement transaction. The fee for the price you enter is shown here; on an auction it follows the final price.',
    activityListings: 'My listings',
    activityBids: 'My bids',
    activitySettlements: 'My settlements',
    // YOUR-scoped on both sentences: "Nothing yet. Bids ... appear here."
    // read as an empty market-wide feed rather than "you have none".
    activityEmpty:
      'You have no bids, listings, or settlements yet. Your Exchange activity appears here.',
    // A section with nothing in it says so instead of a heading over air.
    activityNoListings: 'You have no listings.',
    activityNoBids: 'You have no bids.',
    activityNoSettlements: 'You have no settlements.',
    activityPayNow: 'Pay now',
    activityPayNowAria: 'Pay for settlement {id} now',
    // The item-named twin, used when the wire carries the item (H13 put it on
    // the row); the id form stays for an older server.
    activityPayNowItemAria: 'Pay {usd} for {item} now',
    activityDeadline: 'Payment due in {duration}',
    // The exact deadline (the countdown's tooltip), the detailEndsAt shape.
    dueAt: 'Due {utc} UTC ({local} local)',
    activityStrikes: 'Marketplace strikes: {count}',
    // A strike suspends listing, buying, offers and the step-up too (every
    // guardSuspended arm), not only bidding.
    activitySuspended:
      'Exchange suspended for {duration} after unpaid deals: no bids, purchases, listings, or $WOC trades until then.',
    // What a strike is and the ladder it climbs (pinned against the server's
    // suspension table).
    strikesTip:
      'A strike is earned each time you do not pay for a deal you committed to. After the first, each strike suspends you from the Exchange for longer: 3 days, then 14, then 90, then a year.',
    bidStatusPending: 'Awaiting bond',
    bidStatusActive: 'High bidder',
    bidStatusOutbid: 'Outbid',
    bidStatusLapsed: 'Lapsed',
    bidStatusWon: 'Won',
    bidStatusDefaulted: 'Defaulted',
    bidStatusCancelled: 'Cancelled',
    bidBondPay: 'Pay bond',
    bidBondPayAria: 'Pay the bond for your bid on listing {id}',
    bidBondPayItemAria: 'Pay the {bond} bond for your bid on {item}',
    settlementOffered: 'Payment due',
    settlementConfirming: 'Confirming',
    settlementConfirmedDelivering: 'Payment confirmed, delivering',
    settlementReview: 'Payment under review',
    settlementDelivered: 'Delivered',
    settlementExpired: 'Expired unpaid',
    settlementFailed: 'Payment failed',
    settlementFailBurnMissing: 'The payment did not include the required token burn.',
    settlementFailBurnMismatch: 'The payment burned the wrong token amount.',
    settlementFailBurnAuthority: 'The token burn came from a wallet this purchase did not name.',
    settlementFailUnexpectedCredit: 'The transaction paid a wallet outside this purchase.',
    // The common non-forensic ends, each its own sentence (the generic line
    // used to cover them all and explained nothing).
    settlementFailQuoteExpired:
      'The payment quote expired before it was used. Request a fresh one and pay again.',
    settlementFailTransaction:
      'The payment transaction failed on the network. Request a fresh quote and try again.',
    settlementFailRefunded: 'This payment was returned to your wallet.',
    settlementFailSuperseded: 'This payment attempt was replaced by a newer one.',
    // Rendered on a FAILED row only (a review row carries its own label), so
    // it names the terminal outcome, never a review that is over.
    settlementFailConfirmingOverdue:
      'This payment took too long to confirm and could not be verified.',
    settlementFailGeneric: 'This payment could not be completed.',
    paymentSeenAwaitingFinality: 'Payment seen on the ledger. Waiting for final confirmation.',
    paymentNotYetVisible:
      'No payment is visible on the ledger yet. It can take a moment to appear.',
    paymentServiceUnreachable:
      'The payment service is unreachable. Your payment stays recorded and will be re-checked.',
    paymentPendingGeneric: 'Your payment is submitted and awaiting confirmation.',
    // The bond leg's own pending voice: "payment seen" reads as the purchase
    // money, and the figure in flight here is the refundable bid bond.
    bondSeenAwaitingFinality: 'Bond payment seen on the ledger. Waiting for final confirmation.',
    bondNotYetVisible:
      'No bond payment is visible on the ledger yet. It can take a moment to appear.',
    bondServiceUnreachable:
      'The payment service is unreachable. Your bond payment stays recorded and will be re-checked.',
    bondPendingGeneric: 'Your bond payment is submitted and awaiting confirmation.',
    listingStatusActive: 'Active',
    listingStatusSettling: 'Awaiting payment',
    listingStatusSold: 'Sold',
    listingStatusReturned: 'Returned',
    listingStatusCancelled: 'Cancelled',
    listingStatusSuspended: 'Suspended',
    listingStatusUnsold: 'Unsold',
    // The character-select read-only Exchange panel (docs/prd/woc/marketplace.md
    // "Character-select browsing"): a browse/sales-history-only view reachable
    // before any character enters the world, with no bid/buy/sell controls. It
    // reuses every other wocMarket.* string above (title, tabs, columns,
    // detail fields, empty/error/loading faces); these two are the only
    // strings unique to that screen.
    charselectWebLink: 'Bid, buy, or sell on the $WOC Exchange website',
    charselectWebNote: 'Enter the game with a character to bid, buy, or sell.',
  },
  // Loot Explorer: a searchable, filterable catalog of every item the game
  // can hand a player and where to get it, grouped by encounter and
  // difficulty on request (src/ui/hud/loot_explorer/). Cold, static-content
  // window: nothing here reads live world state.
  lootExplorer: {
    title: 'Loot Explorer',
    close: 'Close Loot Explorer',
    searchPlaceholder: 'Search items...',
    searchAria: 'Search items',
    filterCategoryAria: 'Source',
    filterClassAria: 'Class',
    filterStatAria: 'Stat',
    filterQualityAria: 'Quality',
    filterAll: 'All',
    tabItems: 'By Item',
    tabEncounters: 'By Encounter',
    category: {
      raid: 'Raid',
      dungeon: 'Dungeon',
      delve: 'Delve',
      open_world: 'Open World',
      rift: 'Rift',
      vendor: 'Vendor',
      quest_reward: 'Quest Reward',
      quest_objective: 'Quest Objective',
      ground_object: 'World Object',
      starting_equipment: 'Starting Equipment',
    },
    difficulty: { normal: 'Normal', heroic: 'Heroic' },
    // {rank} is the bare rank letter (C/B/A/S), which needs no translation.
    riftRankLabel: 'Rift Rank {rank}',
    // {category} is one of the category.* labels above, {name} the resolved
    // boss/vendor/quest/class name, {context} the dungeon/raid/delve name.
    source: '{category}: {name}',
    sourceWithContext: '{category}: {name} ({context})',
    chance: '{pct}% chance',
    guaranteed: 'Guaranteed',
    gatedByQuest: 'While questing: {quest}',
    empty: 'No loot matches these filters.',
    resultCount: '{count} results',
  },
  // The weekly emissary's window (src/ui/weekly_quests_window.ts): four
  // charges, one pick a week, the confirm dialog and the reward line.
  weekly: {
    title: 'Weekly Quests',
    close: 'Close weekly quests',
    subtitle: 'Pick one of the four charges. It',
    resetsIn: 'resets in {time}.',
    anyDifficulty: 'Any difficulty',
    choose: 'Choose quest',
    inProgress: 'In progress ({count}/{required})',
    completed: 'Completed this week',
    completedLastWeek: 'Completed last week',
    claimFirst: 'Claim first',
    lockedThisWeek: 'Locked this week',
    footerPick: 'You may hold one weekly charge at a time. Pick a card to read its terms.',
    footerHeld: 'Your charge for the week is set. The other three unlock at the reset.',
    dialogHeading: 'Weekly quest: {category}',
    objectives: 'Quest objectives',
    rewards: 'Rewards',
    alsoReceive: 'You will also receive:',
    tally: '{count} / {required}',
    cacheDesc:
      'Opens into one Normal raid piece for your class (never an Ignivar tier-set piece), plus {count} x {item}.',
    dialogNote: 'Only one weekly charge can be active. It {reset}',
    accept: 'Accept',
    decline: 'Decline',
    kinds: {
      dungeons: {
        category: 'Dungeons',
        lore: 'The depths of the realm never rest: the Derelict Mech stirs again and the Hollow Crypt wakes. Gather your allies and cleanse the dungeons of their corruption.',
        goal: 'Complete {count} dungeons on any difficulty.',
        goalLabel: 'Dungeons completed',
      },
      raid: {
        category: 'Raid',
        lore: 'Ancient powers wake in the Crucible of the Last Flame and on the heights of Thornpeak. Face Ignivar or Nythraxis and bring down the enemy commander.',
        goal: 'Take part in {count} raid on any difficulty.',
        goalLabel: 'Raids completed',
      },
      battlegrounds: {
        category: 'Battlegrounds',
        lore: 'War banners fly over Thornhollow Fields. Fight beside your faction, hold the flag and prove your worth in battle; every match counts, won or lost.',
        goal: 'Complete {count} battlegrounds.',
        goalLabel: 'Battlegrounds completed',
      },
      worldboss: {
        category: 'World boss',
        lore: 'Mighty foes roam the wild lands, each strong enough to defy whole armies. Join whoever is near and bring down one colossal aberration.',
        goal: 'Defeat {count} world boss in the wild lands.',
        goalLabel: 'World bosses defeated',
      },
    },
    // The commendation: standing with one faction of the owner's choice,
    // claimed from the window once the charge is finished.
    commendHeading: "Emissary's commendation",
    commendNote: '{amount} standing to one faction of your choice, once a week.',
    commendCarriedNote:
      '{amount} standing from last week, still unclaimed. Claim it to choose a new charge.',
    commendClaimed: "This week's commendation went to the {faction}.",
    commendRewardLine: '{amount} standing with a faction of your choice',
    // Chat and banner lines for the emissary's events.
    chosen: 'Weekly quest taken: {category}',
    progress: '{label}: {count}/{required}',
    done: 'Weekly quest complete: {category}',
  },
  // The raid's world markers in the 3D world (src/ui/hud/world_markers/): the
  // party-column button and its flyout of the eight raid-marker symbols, placed by
  // clicking the ground. The same marks the raid map calls raid marks
  // (raidAtlas.shared); the symbols' names are hud.markers.names.*.
  worldMarkers: {
    button: 'World Markers',
    buttonArmed: 'Placing {marker}',
    title: 'World Markers',
    flyoutAria: 'World markers',
    tip: 'Mark a spot on the floor for your group: pick a marker, then click the ground where it goes. Everyone in your group inside this instance sees it, on the floor and on the map.',
    tipTouch:
      'Mark a spot on the floor for your group: pick a marker, then tap the ground where it goes. Everyone in your group inside this instance sees it, on the floor and on the map.',
    tileTip:
      'Click it, then click the ground to place it there. Placing it again moves it. Right-click the ground or press Escape to cancel.',
    tileTipTouch: 'Tap it, then tap the ground to place it there. Placing it again moves it.',
    tileRemove: 'Right-click: remove it.',
    tileRemoveTouch: 'Press and hold: remove it.',
    tileAria: '{marker} world marker',
    tileAriaPlaced: '{marker} world marker, placed',
    clearAll: 'Clear all',
    clearAllTip: 'Remove every world marker your group has placed in this instance.',
    readOnly: 'Only the raid leader can place world markers.',
    bindPlace: 'Place World Marker: {marker}',
    bindClear: 'Clear All World Markers',
  },
  // The raid target icons on UNITS (src/ui/raid_target_icons_core.ts): the
  // player-menu row that opens the icon picker, the key-binding section and its
  // rows, and the party/raid frame icon's spoken name. The symbols' names are
  // hud.markers.names.*, the picker's own rows hud.markers.*.
  raidTargets: {
    menuRow: 'Raid Target Icon',
    menuRowTip:
      'Put one of the eight raid target icons over this unit. Your whole group sees it, and each icon sits on one unit at a time.',
    bindCategory: 'Raid Target Icons',
    bindSet: 'Mark Target: {marker}',
    bindClear: 'Clear Target Marker',
    frameMark: 'Marked: {marker}',
  },
  // Party pings (src/ui/hud/pings/): the Ping key's binding row, the hold wheel's
  // four wedges and its cancel centre, each ping kind's name, the party chat line
  // a ping writes (the sender's name first, a colon, then the callout), and the
  // Options switch. The sim owns every ping rule (src/sim/social/party_pings.ts).
  pings: {
    bindCategory: 'Pings',
    bindPing: 'Ping',
    wheelAria: 'Ping wheel',
    cancel: 'Cancel',
    kindLook: 'Look Here',
    kindAttack: 'Attack',
    kindWarning: 'Warning',
    kindOnMyWay: 'On My Way',
    kindAssist: 'Assist',
    // The chat callout: the frame around the sender and the callout, then the
    // callout itself for a unit ping ({target} is the unit's name). A ground
    // ping's callout is just the kind's name above.
    chatLine: '{name}: {callout}',
    calloutAttackUnit: 'Attack {target}',
    calloutAssistUnit: 'Assist {target}',
    calloutWarningUnit: 'Warning, {target}',
    calloutOnMyWayUnit: 'On my way to {target}',
    calloutLookUnit: 'Look at {target}',
    enableSetting: 'Enable Pings',
    chatSetting: 'Show Pings in Chat',
    enableSettingNote:
      'Hold the Ping key to open the ping wheel, or tap it to ping what is under the cursor. Only your party or raid sees your pings, at most 4 every 5 seconds. Turning this off also hides every ping from your group: no icon, sound, chat line or minimap mark.',
  },
};
