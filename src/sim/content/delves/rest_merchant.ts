// The merchant on a descent's rest floors: a stranger who buys whatever he is shown and
// sells the food, water and potions a low-level character lives on. He borrows the Rift Watch quartermaster's NPC row (DESCENT_TUNING
// .restVendorId), so he is no NPC of his own: the name the sim gives him on a rest floor
// is what tells him apart, and the client reads his look, his shown name and his
// stock from it.

export const REST_MERCHANT_NAME = 'Suspicious Man';

/** The Eastbrook grocer's basics at his prices: each sells back for less than it costs. */
export const REST_MERCHANT_STOCK: readonly string[] = [
  'baked_bread',
  'roasted_boar',
  'spring_water',
  'minor_healing_potion',
  'minor_mana_potion',
];

export function isRestMerchant(e: { kind: string; name: string }): boolean {
  return e.kind === 'npc' && e.name === REST_MERCHANT_NAME;
}
