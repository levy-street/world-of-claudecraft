// Standing cosmetic-preference commands (server/CLAUDE.md, "New WS/loop-side
// behavior": decision logic behind a host-agnostic module, never inline in
// game.ts's dispatch switch; the gathering_goal_commands.ts precedent, whose
// labels stay in game.ts because the command-schema suite scans that switch).
// `pid` always comes from the caller's authenticated session, never the
// payload. Persistence is the character save's job (CharacterState), never a
// client-side store.

export interface CosmeticPreferenceSim {
  setHelmHidden(hidden: boolean, pid?: number): void;
  setStandardDesign(design: number, pid?: number): void;
  setGliderDesign(design: number, pid?: number): void;
}

export type CosmeticPreferenceCommand = 'set_helm' | 'set_standard_design' | 'set_glider_design';

export function dispatchCosmeticPreferenceCommand(
  sim: CosmeticPreferenceSim,
  cmd: CosmeticPreferenceCommand,
  msg: Readonly<Record<string, unknown>>,
  pid: number,
  /** The session's shared cosmetic-op bucket (cosmetic_op_guard.ts); false
   *  means shed. Only the heraldry draws from it: an accepted standard design
   *  REPLANTS the standard and an accepted canopy re-sends the player's
   *  identity record, each a fresh record (and view rebuild) for every viewer
   *  in range, so an unbounded stream would be broadcast amplification. */
  consumeCosmeticOp: () => boolean,
): void {
  switch (cmd) {
    // Paperdoll eye toggle: cosmetic helmet-visibility preference. Explicit
    // boolean (not a toggle) so it is idempotent: the client sends the state
    // its paperdoll is showing (CharacterState.helmHidden).
    case 'set_helm':
      sim.setHelmHidden(msg.hidden === true, pid);
      return;
    // Dawn Battle Standard heraldry: a packed design integer. Only the type is
    // checked here; the sim decodes it against the content tables
    // (src/sim/standard_heraldry.ts) and drops anything out of range.
    case 'set_standard_design':
      if (typeof msg.design !== 'number' || !consumeCosmeticOp()) return;
      sim.setStandardDesign(msg.design, pid);
      return;
    // Rift Feather Glider canopy: same contract (glider_heraldry.ts decodes).
    case 'set_glider_design':
      if (typeof msg.design !== 'number' || !consumeCosmeticOp()) return;
      sim.setGliderDesign(msg.design, pid);
      return;
  }
}
