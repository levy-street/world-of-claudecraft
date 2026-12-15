// Heraldry window (Dawn Battle Standard banner + Rift Feather Glider canopy):
// the public surface Hud composes. The pure view-cores and specs stay
// internal; the painters they share with the 3D world live at
// src/ui/standard_heraldry_canvas.ts and src/ui/glider_heraldry_canvas.ts.
export {
  HeraldryWindowController,
  type HeraldryWindowControllerDeps,
} from './heraldry_window_controller';
