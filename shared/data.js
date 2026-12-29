// All the numbers and names in the game live here.

export const VERSION = 'Beta 1';
export const S = 2.5;          // width of one building cell
export const H = 2.75;         // height of one storey
export const BAG = 32;         // backpack slots; the first 8 are the hotbar
export const REACH = 4.2;

const I = (n, cat, x = {}) => ({ n, cat, stack: 100, ...x });
export const ITEMS = {
  // Raw materials
  wood: I('Wood', 'mat'), stone: I('Stone', 'mat'), fiber: I('Plant Fiber', 'mat'),
  scrap: I('Scrap Metal', 'mat'), panel: I('Sheet Panel', 'mat'), gear: I('Gear', 'mat'), spring: I('Spring', 'mat'),
  wire: I('Copper Wire', 'mat'), circuit: I('Circuit Board', 'mat'), rubber: I('Rubber', 'mat'),
  coal: I('Coal', 'mat', { desc: 'Dug out of cave walls, or made by burning wood in a furnace.' }), metal: I('Metal Bar', 'mat'), glass: I('Glass', 'mat'), sand: I('Sand', 'mat'), dirt: I('Dirt', 'mat', { desc: 'Right-click with a shovel to fill in dug ground.' }),
  titan: I('Titanium Ore', 'mat'), crystal: I('Power Crystal', 'mat'), ice: I('Ice', 'mat'), alloy: I('Alloy Plate', 'mat'),
  cloth: I('Cloth', 'mat'), biofuel: I('Biofuel', 'mat', { stack: 50 }),
  // Food and drink: f food, w water, h health
  berries: I('Berries', 'food', { eat: { f: 9, w: 5, h: 1 } }),
  potato: I('Potato', 'food', { eat: { f: 8, w: 1, h: 0 } }),
  tomato: I('Tomato', 'food', { eat: { f: 10, w: 9, h: 1 } }),
  corn: I('Corn', 'food', { eat: { f: 11, w: 3, h: 0 } }),
  baked_potato: I('Baked Potato', 'food', { eat: { f: 34, w: 3, h: 4 } }),
  roast_corn: I('Roast Corn', 'food', { eat: { f: 32, w: 4, h: 3 } }),
  stew: I('Garden Stew', 'food', { stack: 20, eat: { f: 65, w: 30, h: 20 } }),
  bottle: I('Empty Bottle', 'food', { stack: 20 }),
  dirty_water: I('Dirty Water', 'food', { stack: 20, eat: { f: 0, w: 28, h: -7 }, back: 'bottle' }),
  clean_water: I('Clean Water', 'food', { stack: 20, eat: { f: 0, w: 50, h: 2 }, back: 'bottle' }),
  bandage: I('Bandage', 'food', { stack: 20, eat: { f: 0, w: 0, h: 40 } }),
  seed_berry: I('Berry Seeds', 'seed', { plant: 'berry' }), seed_potato: I('Potato Seeds', 'seed', { plant: 'potato' }),
  seed_tomato: I('Tomato Seeds', 'seed', { plant: 'tomato' }), seed_corn: I('Corn Seeds', 'seed', { plant: 'corn' }),
  // Tools. pow is how hard each hit lands on trees / rock and ore / wreckage.
  hammer: I('Hammer', 'tool', { stack: 1, tool: { build: true, tree: 0.5, rock: 0.5, wreck: 0.5, dmg: 9, rate: 0.55 }, desc: 'Right-click to open the building menu.' }),
  hatchet: I('Hatchet', 'tool', { stack: 1, tool: { tree: 1.5, rock: 0.3, wreck: 0.6, dmg: 16, rate: 0.6 }, desc: 'Fells trees.' }),
  pickaxe: I('Pickaxe', 'tool', { stack: 1, tool: { tree: 0.4, rock: 1.5, wreck: 1, dmg: 14, rate: 0.65 }, desc: 'Breaks rock and ore.' }),
  shovel: I('Shovel', 'tool', { stack: 1, tool: { dig: true, tree: 0.3, rock: 0.3, wreck: 0.3, dmg: 15, rate: 0.75 }, desc: 'Click to dig, right-click to fill in again. Beaches and dry ground give sand, which a Furnace melts into glass.' }),
  cutter: I('Salvage Cutter', 'tool', { stack: 1, tool: { tree: 3, rock: 3, wreck: 3.2, dmg: 24, rate: 0.5 }, desc: 'Powered saw. Good at everything, best on wreckage.' }),
  linker: I('Link Tool', 'tool', { stack: 1, tool: { link: true, tree: 0.2, rock: 0.2, wreck: 0.2, dmg: 5, rate: 0.6 }, desc: 'Click two machines to join them. R changes between wire, signal, pipe and conveyor.' }),
  lamp_hand: I('Hand Lamp', 'tool', { stack: 1, tool: { light: true, tree: 0.2, rock: 0.2, wreck: 0.2, dmg: 5, rate: 0.6 }, desc: 'Lights the way while you hold it.' }),
  // Ranged weapons
  boltgun: I('Bolt Thrower', 'gun', { stack: 1, gun: { ammo: 'bolt', dmg: 34, mag: 1, rate: 0.35, reload: 1.1, spread: 0.004, range: 90, pellets: 1, speed: 70 } }),
  rifle: I('Scrap Rifle', 'gun', { stack: 1, gun: { ammo: 'round', dmg: 21, mag: 24, rate: 0.13, reload: 2, spread: 0.014, range: 150, pellets: 1, auto: true, speed: 220 } }),
  scatter: I('Scatter Gun', 'gun', { stack: 1, gun: { ammo: 'shell', dmg: 12, mag: 5, rate: 0.75, reload: 2.2, spread: 0.055, range: 45, pellets: 9, speed: 160 } }),
  bolt: I('Bolts', 'ammo'), round: I('Rounds', 'ammo', { stack: 200 }), shell: I('Shells', 'ammo'),
  // Gear
  suit: I('Air Suit', 'gear', { stack: 1, desc: 'Wear it to breathe where there is no air. Holds 5 minutes of oxygen; refill at a Suit Station.' }),
  o2can: I('Oxygen Can', 'gear', { stack: 10, desc: 'Refills 40% of a worn suit. Also wakes a friend who ran out of air.' }),
  botkit: I('Scrap Bot Kit', 'gear', { stack: 5, desc: 'Use it to switch on a Scrap Bot that follows and defends you.' }),
};
export const SUIT_AIR = 300;

// Plants: seconds to ripen and what they give.
export const CROPS = {
  berry: { n: 'Berry Bush', time: 420, item: 'berries', give: [4, 7], seed: 'seed_berry' },
  potato: { n: 'Potato', time: 540, item: 'potato', give: [3, 5], seed: 'seed_potato' },
  tomato: { n: 'Tomato', time: 600, item: 'tomato', give: [4, 6], seed: 'seed_tomato' },
  corn: { n: 'Corn', time: 720, item: 'corn', give: [4, 6], seed: 'seed_corn' },
};

// What each loose thing gives. [item, min, max, chance]
export const LOOT = {
  'scrap:plate': [['scrap', 2, 4], ['panel', 1, 1, 0.5]], 'scrap:gear': [['gear', 1, 2], ['scrap', 1, 1]],
  'scrap:spring': [['spring', 1, 3]], 'scrap:pipe': [['scrap', 3, 5]], 'scrap:coil': [['wire', 3, 6]],
  'scrap:board': [['circuit', 1, 1], ['wire', 1, 2]], 'scrap:tire': [['rubber', 2, 4]],
  'scrap:canister': [['scrap', 1, 2], ['panel', 1, 1], ['bottle', 1, 1, 0.35], ['biofuel', 1, 2, 0.3]],
  'scrap:bracket': [['scrap', 2, 3], ['spring', 1, 1, 0.3]], 'scrap:antenna': [['wire', 2, 3], ['circuit', 1, 1, 0.35], ['scrap', 1, 1]],
  'pick:stick': [['wood', 3, 5]], 'pick:pebble': [['stone', 3, 5]], 'pick:fern': [['fiber', 3, 5]],
  'bush:berry': [['berries', 3, 6], ['seed_berry', 1, 2, 0.6], ['fiber', 1, 1]],
  'bush:potato': [['potato', 2, 3], ['seed_potato', 1, 2]], 'bush:tomato': [['tomato', 2, 4], ['seed_tomato', 1, 2]], 'bush:corn': [['corn', 2, 3], ['seed_corn', 1, 2]],
};
// Per hit, and a bonus when it finally breaks.
export const CHOP = {
  tree: { each: [['wood', 3, 5]], end: [['wood', 8, 12], ['fiber', 1, 3]] },
  rock: { each: [['stone', 3, 4]], end: [['stone', 5, 8], ['sand', 2, 4, 0.7]] },
  wreck: { each: [['scrap', 2, 4], ['panel', 1, 1, 0.3]], end: [['panel', 2, 4], ['circuit', 1, 2, 0.7], ['gear', 1, 2], ['wire', 2, 4], ['rubber', 1, 2, 0.5]] },
  'ore:coal': { each: [['coal', 2, 3]], end: [['coal', 3, 5], ['stone', 1, 3]] },
  'ore:titan': { each: [['titan', 2, 3]], end: [['titan', 3, 6]] },
  'ore:crystal': { each: [['crystal', 1, 1]], end: [['crystal', 2, 3]] },
  'ore:ice': { each: [['ice', 2, 3]], end: [['ice', 3, 5]] },
};

// Structural strength tiers. Metal and alloy hold air; wood does not.
export const TIERS = [
  { n: 'Wood', hp: 1, item: 'wood', per: 1 },
  { n: 'Metal', hp: 3.2, item: 'scrap', per: 0.8, extra: ['panel', 0.12], tech: 'metalwork' },
  { n: 'Alloy', hp: 9, item: 'alloy', per: 0.35, extra: ['metal', 0.2], tech: 'alloys' },
];

// Building pieces.
//  slot: floor | edge | stairs | ladder | wheel | under | free
//  size (for free pieces): width, height, depth
//  tier pieces cost `units` of their tier's material; others have a fixed cost.
const P = (n, cat, slot, x) => ({ n, cat, slot, hp: 200, ...x });
export const PIECES = {
  foundation: P('Foundation', 'base', 'floor', { units: 12, hp: 420, root: 'base', seal: true, desc: 'The start of a base. Goes on the ground or beside another foundation.' }),
  treeplat: P('Tree Platform', 'base', 'floor', { cost: { wood: 24, fiber: 6 }, hp: 320, root: 'base', tree: true, desc: 'Aim at a tree trunk to start a treehouse. On a giant tree, more platforms can join on around it.' }),
  floor: P('Floor / Ceiling', 'base', 'floor', { units: 8, seal: true, desc: 'Rests on walls, or reaches out up to 3 cells.' }),
  wall: P('Wall', 'base', 'edge', { units: 8, hp: 260, seal: true }),
  window: P('Window', 'base', 'edge', { units: 7, extra: { glass: 1 }, seal: true, desc: 'Lets light in, keeps the weather out.' }),
  door: P('Sliding Door', 'base', 'edge', { units: 8, extra: { gear: 1 }, hp: 240, seal: true, use: true, desc: 'E to slide it. A signal can open it too.' }),
  halfwall: P('Half Wall', 'base', 'edge', { units: 4, hp: 160 }),
  roof: P('Sloped Roof', 'base', 'floor', { units: 9, seal: true, roof: true, turn: true, desc: 'Sits on top of walls. R turns it.' }),
  stairs: P('Stairs', 'base', 'stairs', { units: 9, turn: true }),
  ladder: P('Ladder', 'base', 'ladder', { cost: { wood: 6, fiber: 2 }, hp: 120, desc: 'Climb with W. Also hangs down from a platform.' }),
  lamp: P('Lamp', 'base', 'free', { cost: { scrap: 3, glass: 1, wire: 1 }, size: [0.4, 1.5, 0.4], use: 2, sig: 'in', hp: 60, tech: 'power' }),
  bed: P('Bed', 'base', 'free', { cost: { wood: 12, cloth: 4 }, size: [1.05, 0.6, 2.05], hp: 120, act: true, desc: 'Sets where you wake up.' }),
  storage: P('Storage Bin', 'base', 'free', { cost: { wood: 14, scrap: 2 }, size: [1.1, 0.95, 0.8], inv: 20, hp: 180, act: true }),

  campfire: P('Campfire', 'craft', 'free', { cost: { wood: 5, stone: 5 }, size: [0.95, 0.4, 0.95], inv: 5, cook: 'fire', hp: 80, act: true, desc: 'Cooks food and boils water. Burns wood.' }),
  workbench: P('Workbench', 'craft', 'free', { cost: { wood: 18, stone: 4, scrap: 4 }, size: [2, 1.05, 0.95], hp: 220, act: true, station: 'bench', desc: 'Needed for most tools and machines.' }),
  furnace: P('Furnace', 'craft', 'free', { cost: { stone: 30, scrap: 6 }, size: [1.15, 1.7, 1.15], inv: 6, cook: 'smelt', hp: 300, act: true, desc: 'Melts scrap into metal, sand into glass and ore into alloy.' }),
  techstation: P('Tech Station', 'craft', 'free', { cost: { wood: 10, scrap: 12, wire: 4, circuit: 1 }, size: [1.5, 1.7, 0.75], hp: 220, act: true, desc: 'Everyone hands in materials here to unlock shared technology.' }),
  planter: P('Garden Planter', 'craft', 'free', { cost: { wood: 10, fiber: 4 }, size: [2.2, 0.5, 1.1], hp: 140, act: true, plant: 3, cap: { water: 60 }, desc: 'Room for three plants. Gardens draw robots at night!' }),
  raincatcher: P('Dew Catcher', 'craft', 'free', { cost: { wood: 8, cloth: 3 }, size: [1.3, 1.4, 1.3], hp: 100, act: true, cap: { water: 60 }, desc: 'Slowly collects drinkable water.' }),

  generator: P('Fuel Generator', 'power', 'free', { cost: { scrap: 20, gear: 4, wire: 6 }, size: [1.4, 1.05, 0.85], inv: 1, gen: 6, cap: { fuel: 60 }, tech: 'power', act: true, desc: 'Burns wood, coal or biofuel. Makes 6 power.' }),
  solar: P('Solar Panel', 'power', 'free', { cost: { panel: 4, glass: 4, wire: 4, circuit: 1 }, size: [2, 1.15, 1.3], gen: 3, tech: 'power', desc: 'Up to 3 power in daylight.' }),
  windmill: P('Wind Turbine', 'power', 'free', { cost: { scrap: 14, gear: 3, wire: 5, panel: 3 }, size: [0.8, 4.6, 0.8], gen: 2, tech: 'power', desc: 'About 2 power, day and night. Needs air to turn.' }),
  battery: P('Battery', 'power', 'free', { cost: { metal: 4, wire: 6, circuit: 1 }, size: [0.8, 0.85, 0.55], store: 400, tech: 'power', act: true }),
  switch: P('Switch', 'power', 'free', { cost: { scrap: 2, wire: 1 }, size: [0.3, 1.1, 0.25], hp: 60, use: true, sig: 'out', tech: 'power' }),
  sensor: P('Sensor', 'power', 'free', { cost: { scrap: 2, circuit: 1, wire: 1 }, size: [0.3, 1.2, 0.3], hp: 60, act: true, sig: 'out', tech: 'automation', desc: 'Signals for people, robots, night, full storage or low power.' }),
  logic: P('Logic Box', 'power', 'free', { cost: { scrap: 2, circuit: 1, wire: 1 }, size: [0.5, 0.75, 0.3], hp: 60, act: true, sig: 'both', tech: 'automation', desc: 'AND, OR or NOT.' }),
  controller: P('Program Block', 'power', 'free', { cost: { scrap: 4, circuit: 2, wire: 2 }, size: [0.6, 1.05, 0.45], hp: 90, act: true, sig: 'both', tech: 'automation', desc: 'Runs a block program. Works on bases, cars, boats and rockets.' }),

  drill: P('Ground Drill', 'machine', 'free', { cost: { metal: 8, gear: 6, circuit: 1 }, size: [1.3, 2.2, 1.3], inv: 8, use: false, pow: 3, sig: 'in', tech: 'automation', act: true, desc: 'Digs up stone, sand and scrap. On the second planet: ice and titanium. Not for vehicles.' }),
  crafter: P('Auto Crafter', 'machine', 'free', { cost: { metal: 8, gear: 5, circuit: 2 }, size: [1.6, 1.45, 1.2], inv: 10, pow: 2, sig: 'in', tech: 'automation', act: true, desc: 'Pick a recipe and it keeps making it from what is inside.' }),
  recycler: P('Biofuel Press', 'machine', 'free', { cost: { metal: 5, gear: 3, rubber: 2 }, size: [1.1, 1.5, 1.1], inv: 4, pow: 1, cap: { fuel: 80 }, sig: 'in', tech: 'vehicles', act: true, desc: 'Presses plants and food into biofuel.' }),
  pump: P('Water Pump', 'machine', 'free', { cost: { scrap: 10, gear: 2, rubber: 2 }, size: [0.8, 1.1, 0.8], pow: 1, cap: { water: 60 }, sig: 'in', tech: 'automation', desc: 'Within 8 m of the sea, or on a boat, it pumps and filters water.' }),
  sprinkler: P('Sprinkler', 'machine', 'free', { cost: { scrap: 5, rubber: 1, spring: 1 }, size: [0.4, 0.9, 0.4], hp: 60, cap: { water: 30 }, sig: 'in', tech: 'automation', desc: 'Waters every planter within 8 m, so plants grow faster.' }),
  turret: P('Auto Turret', 'machine', 'free', { cost: { metal: 8, gear: 4, circuit: 2, spring: 3 }, size: [0.9, 1.35, 0.9], inv: 3, pow: 1, sig: 'in', hp: 320, tech: 'defense', act: true, desc: 'Shoots hostile robots. Load it with rounds.' }),
  oxygen: P('Air Maker', 'machine', 'free', { cost: { metal: 8, circuit: 2, rubber: 3, glass: 2 }, size: [1.1, 1.75, 0.9], inv: 2, pow: 2, cap: { water: 40, o2: 100 }, sig: 'in', tech: 'lifesupport', act: true, desc: 'Turns water or ice into air. Fills the sealed room it stands in.' }),
  airtank: P('Air Tank', 'machine', 'free', { cost: { metal: 5, rubber: 2 }, size: [0.8, 1.6, 0.8], cap: { o2: 400 }, start: { o2: 100 }, tech: 'lifesupport', act: true, desc: 'Keeps a sealed room or rocket supplied.' }),
  suitstation: P('Suit Station', 'machine', 'free', { cost: { metal: 4, circuit: 1, rubber: 1 }, size: [0.8, 1.9, 0.5], cap: { o2: 200 }, start: { o2: 60 }, tech: 'lifesupport', act: true, use: false, desc: 'Refills your suit. Pipe air to it.' }),

  carbase: P('Vehicle Foundation', 'vehicle', 'floor', { cost: { scrap: 14, panel: 2 }, hp: 420, root: 'car', seal: true, desc: 'Starts a car or a moving base. Its arrow points forward.' }),
  hull: P('Boat Hull', 'vehicle', 'floor', { cost: { wood: 18, scrap: 4, fiber: 4 }, hp: 420, root: 'boat', seal: true, desc: 'Starts a boat. Place it on or beside water.' }),
  rocketbase: P('Rocket Foundation', 'vehicle', 'floor', { cost: { alloy: 6, metal: 8, gear: 4 }, hp: 700, root: 'rocket', seal: true, tech: 'rocketry', desc: 'Starts a rocket. Close it in with metal or alloy walls.' }),
  wheel: P('Wheel', 'vehicle', 'wheel', { cost: { rubber: 3, scrap: 3, gear: 1 }, hp: 160, desc: 'Has its own small motor. Goes on the side of a vehicle foundation.' }),
  seat: P('Seat', 'vehicle', 'free', { cost: { scrap: 4, cloth: 2, spring: 1 }, size: [0.7, 1.15, 0.75], hp: 100, act: true, desc: 'The first seat drives. More seats carry friends.' }),
  booster: P('Power Motor', 'vehicle', 'free', { cost: { metal: 6, gear: 5, wire: 4 }, size: [1.1, 0.8, 0.9], hp: 220, tech: 'vehicles', desc: 'A car or boat goes faster and climbs better.' }),
  propeller: P('Propeller', 'vehicle', 'edge', { cost: { scrap: 8, gear: 2, wood: 4 }, hp: 160, boat: true, desc: 'Pushes a boat. Goes on the back of a hull.' }),
  gasengine: P('Gas Rocket Engine', 'vehicle', 'under', { cost: { alloy: 4, metal: 6, wire: 6, circuit: 2 }, hp: 400, thrust: 62000, tech: 'rocketry', desc: 'Strong. Burns biofuel from Fuel Tanks.' }),
  ionengine: P('Electric Rocket Engine', 'vehicle', 'under', { cost: { alloy: 4, crystal: 2, wire: 12, circuit: 3 }, hp: 400, thrust: 48000, tech: 'electric', desc: 'Runs on battery power, so it can be recharged by solar panels.' }),
  fueltank: P('Fuel Tank', 'vehicle', 'free', { cost: { metal: 6, panel: 3, rubber: 1 }, size: [0.9, 1.8, 0.9], cap: { fuel: 300 }, tech: 'vehicles', act: true }),
  nosecone: P('Nose Cone', 'vehicle', 'floor', { cost: { alloy: 3, metal: 4 }, hp: 300, seal: true, rocket: true, desc: 'A sealed roof that cuts air drag.' }),
};
export const CATS = { base: 'Building', craft: 'Camp', power: 'Power & logic', machine: 'Machines', vehicle: 'Vehicles' };
export const ROOTS = { foundation: 'base', treeplat: 'base', carbase: 'car', hull: 'boat', rocketbase: 'rocket' };

export function pieceCost(t, tier = 0) {
  const d = PIECES[t]; if (!d) return {};
  if (d.cost) return { ...d.cost };
  const T = TIERS[tier] || TIERS[0], c = { [T.item]: Math.max(1, Math.round(d.units * T.per)) };
  if (T.extra) c[T.extra[0]] = (c[T.extra[0]] || 0) + Math.max(1, Math.round(d.units * T.extra[1]));
  for (const k in d.extra || {}) c[k] = (c[k] || 0) + d.extra[k];
  return c;
}
export const pieceMaxHp = (t, tier = 0) => Math.round(PIECES[t].hp * (PIECES[t].units ? TIERS[tier].hp : 1));

// Hand crafting. at: undefined = anywhere, 'bench' = near a workbench.
const R = (out, n, cost, x = {}) => ({ out, n, cost, ...x });
export const RECIPES = [
  R('hatchet', 1, { wood: 4, stone: 4, fiber: 2 }), R('pickaxe', 1, { wood: 4, stone: 6, fiber: 2 }),
  R('cloth', 1, { fiber: 4 }), R('bandage', 1, { cloth: 2 }), R('bottle', 1, { scrap: 1, rubber: 1 }),
  R('boltgun', 1, { wood: 8, spring: 2, scrap: 4, fiber: 3 }), R('bolt', 8, { wood: 2, scrap: 1 }),
  R('hammer', 1, { wood: 3, scrap: 2 }),
  R('stew', 1, { potato: 2, tomato: 2, corn: 1, clean_water: 1 }, { at: 'fire', back: { bottle: 1 } }),
  R('lamp_hand', 1, { scrap: 3, wire: 2, glass: 1 }, { at: 'bench' }), R('linker', 1, { scrap: 3, wire: 3, spring: 1 }, { at: 'bench' }),
  R('panel', 1, { scrap: 4 }, { at: 'bench' }), R('gear', 1, { scrap: 3 }, { at: 'bench' }), R('spring', 1, { scrap: 2 }, { at: 'bench' }),
  R('wire', 3, { metal: 1 }, { at: 'bench' }), R('circuit', 1, { wire: 4, glass: 1, metal: 1 }, { at: 'bench' }),
  R('rifle', 1, { metal: 10, gear: 3, spring: 4, wood: 6 }, { at: 'bench', tech: 'defense' }), R('round', 20, { metal: 1, coal: 1 }, { at: 'bench', tech: 'defense' }),
  R('scatter', 1, { metal: 8, spring: 3, wood: 8 }, { at: 'bench', tech: 'defense' }), R('shell', 8, { scrap: 3, coal: 1 }, { at: 'bench', tech: 'defense' }),
  R('cutter', 1, { metal: 8, gear: 4, circuit: 1, rubber: 1 }, { at: 'bench', tech: 'automation' }),
  R('botkit', 1, { metal: 8, gear: 4, circuit: 3, wire: 6 }, { at: 'bench', tech: 'robotics' }),
  R('suit', 1, { cloth: 8, rubber: 6, glass: 2, circuit: 1 }, { at: 'bench', tech: 'lifesupport' }),
  R('o2can', 1, { metal: 1, rubber: 1 }, { at: 'bench', tech: 'lifesupport' }),
];

// Fires and furnaces. sec: seconds for one.
export const COOK = {
  fire: { potato: ['baked_potato', 9], corn: ['roast_corn', 9], dirty_water: ['clean_water', 8], wood: null },
  smelt: { scrap: ['metal', 5, 2], sand: ['glass', 5], titan: ['alloy', 7, 2], wood: ['coal', 6] },
};
// Shovel: [least, most] sand a dig, dirt a dig, how wide and deep each dig is, how deep one narrow hole can go, how deep solid rock lies, what filling in costs, and how many spots one planet keeps.
export const DIG = { give: [2, 4], dirt: 3, r: 1.5, step: 0.4, steep: 1.6, deep: 3.2, fill: 3, cap: 5000 };
export const FUEL = { coal: 60, wood: 22, biofuel: 90 };
export const PRESS = { fiber: 1, berries: 1.2, potato: 2, corn: 2.4, tomato: 1.6, wood: 0.7 };

export const TECH = {
  metalwork: { n: 'Metalwork', d: 'Metal walls, floors and roofs. Strong, and they hold air.', cost: { scrap: 60, stone: 40, metal: 10 }, x: 0, y: 0 },
  power: { n: 'Power', d: 'Generators, solar, batteries, lamps, switches and wires.', cost: { scrap: 40, wire: 24, gear: 6 }, x: 0, y: 1 },
  defense: { n: 'Defense', d: 'Scrap Rifle, Scatter Gun and Auto Turrets.', cost: { metal: 20, spring: 14, gear: 8 }, need: ['metalwork'], x: 1, y: 0 },
  vehicles: { n: 'Engines', d: 'Power Motors, Fuel Tanks and the Biofuel Press.', cost: { metal: 16, gear: 14, rubber: 16 }, need: ['metalwork'], x: 1, y: 1 },
  automation: { n: 'Automation', d: 'Drills, crafters, pumps, sensors, logic and the Program Block.', cost: { metal: 20, gear: 14, circuit: 6 }, need: ['power'], x: 1, y: 2 },
  robotics: { n: 'Robotics', d: 'Build Scrap Bots that follow, defend and can be programmed.', cost: { metal: 24, circuit: 10, wire: 30 }, need: ['automation'], x: 2, y: 2 },
  lifesupport: { n: 'Life Support', d: 'Air Suits, Air Makers, Air Tanks and Suit Stations.', cost: { glass: 20, rubber: 20, circuit: 8 }, need: ['power'], x: 2, y: 1 },
  alloys: { n: 'Rocket Alloy', d: 'Melt down wreckage panels into alloy, and build with it.', cost: { metal: 50, panel: 24, crystal: 0 }, need: ['vehicles'], x: 2, y: 0 },
  rocketry: { n: 'Rocketry', d: 'Rocket Foundations, Nose Cones and Gas Rocket Engines.', cost: { alloy: 20, circuit: 12, biofuel: 20 }, need: ['alloys', 'lifesupport'], x: 3, y: 0 },
  electric: { n: 'Electric Flight', d: 'Electric Rocket Engines that recharge. Needs crystals from Cinder.', cost: { alloy: 30, crystal: 12, wire: 40 }, need: ['rocketry'], x: 4, y: 0 },
};
// Alloy on the first planet comes from panels, so a rocket is possible before titanium.
// New recipes go at the end: saved Auto Crafters remember a recipe by its place in this list.
RECIPES.push(R('alloy', 1, { panel: 2, metal: 2, coal: 1 }, { at: 'bench', tech: 'alloys' }));
RECIPES.push(R('shovel', 1, { wood: 5, scrap: 3 }, { top: true }));
delete TECH.alloys.cost.crystal;

// Robots. sp metres per second, dmg per hit, rate seconds between hits, see = how far it notices.
export const BOTS = {
  crawler: { n: 'Crawler', hp: 55, sp: 4.5, dmg: 9, rate: 1.1, wind: 0.32, reach: 1.7, see: 40, r: 0.5, tall: 0.8, bdmg: 13, loot: [['scrap', 1, 3], ['gear', 1, 1, 0.4]] },
  gunner: { n: 'Gunner', hp: 80, sp: 3.1, dmg: 7, rate: 1.5, reach: 22, see: 48, r: 0.5, tall: 1.7, bdmg: 9, ranged: true, loot: [['scrap', 2, 3], ['wire', 1, 3], ['circuit', 1, 1, 0.3]] },
  brute: { n: 'Brute', hp: 300, sp: 2.4, dmg: 24, rate: 1.9, wind: 0.65, reach: 2.5, see: 40, r: 0.95, tall: 2.4, bdmg: 48, loot: [['scrap', 4, 7], ['gear', 1, 3], ['circuit', 1, 2, 0.7]] },
  drone: { n: 'Drone', hp: 40, sp: 6, dmg: 5, rate: 1.2, reach: 16, see: 50, r: 0.4, tall: 0.5, bdmg: 7, ranged: true, fly: 4, loot: [['wire', 1, 3], ['circuit', 1, 1, 0.4]] },
  sentry: { n: 'Sentry', hp: 150, sp: 0, dmg: 9, rate: 0.9, reach: 26, see: 26, r: 0.6, tall: 1.6, bdmg: 10, ranged: true, still: true, loot: [['circuit', 1, 2], ['metal', 1, 3], ['round', 6, 14]] },
  trader: { n: 'Trader', hp: 400, sp: 1.5, dmg: 0, rate: 1, reach: 0, see: 0, r: 0.6, tall: 1.8, friendly: true, loot: [['scrap', 3, 5]] },
  scrapbot: { n: 'Scrap Bot', hp: 160, sp: 5.4, dmg: 13, rate: 0.7, reach: 15, see: 26, r: 0.45, tall: 1.2, ranged: true, friendly: true, loot: [] },
};
export const TRADES = [
  { give: { berries: 10 }, get: { wire: 6 } }, { give: { corn: 8 }, get: { circuit: 2 } }, { give: { scrap: 30 }, get: { gear: 5 } },
  { give: { tomato: 8 }, get: { rubber: 8 } }, { give: { wood: 60 }, get: { panel: 6 } }, { give: { metal: 12 }, get: { circuit: 3 } },
  { give: { stone: 50 }, get: { seed_corn: 2, seed_tomato: 2 } }, { give: { potato: 8 }, get: { spring: 6 } }, { give: { fiber: 30 }, get: { seed_potato: 3 } },
  { give: { biofuel: 10 }, get: { alloy: 2 } }, { give: { glass: 8 }, get: { round: 40 } }, { give: { crystal: 2 }, get: { alloy: 6 } },
];

// Sensor modes and link kinds, shared by the panels and the simulation.
export const SENSOR_MODES = { player: 'A person within 6 m', robot: 'A hostile robot within 25 m', night: 'It is night', full: 'Nearest storage is full', lowpower: 'Batteries below 25%', lowair: 'Room air below 50%' };
export const LINKS = {
  power: { n: 'Wire', cost: { wire: 1 }, max: 24, color: '#d98b45' },
  signal: { n: 'Signal wire', cost: { wire: 1 }, max: 24, color: '#5fc4d6' },
  pipe: { n: 'Pipe', cost: { scrap: 2 }, max: 16, color: '#7f98a8' },
  belt: { n: 'Conveyor', cost: { scrap: 2, rubber: 1 }, max: 12, color: '#6d6a63' },
};
export const usesPower = t => { const d = PIECES[t]; return !!(d.pow || d.gen || d.store || d.use === 2); };
export const hasSignal = t => { const d = PIECES[t]; return !!(d.sig || t === 'door'); };
export const hasFluid = t => !!PIECES[t].cap;
export const hasItems = t => !!PIECES[t].inv;
export function linkOk(kind, a, b) {
  if (kind === 'power') return usesPower(a) && usesPower(b);
  if (kind === 'signal') return (PIECES[a].sig === 'out' || PIECES[a].sig === 'both') && (PIECES[b].sig === 'in' || PIECES[b].sig === 'both' || b === 'door');
  if (kind === 'pipe') return hasFluid(a) && hasFluid(b) && Object.keys(PIECES[a].cap).some(k => PIECES[b].cap[k]);
  if (kind === 'belt') return hasItems(a) && hasItems(b);
  return false;
}
