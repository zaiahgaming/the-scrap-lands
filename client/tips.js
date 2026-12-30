// One short tip at a time for new players. Nothing depends on them: each goes away once you have done it, and H hides them.
import { ITEMS, RECIPES } from '../shared/data.js';
const hatchet = RECIPES.find(r => r.out === 'hatchet').cost;
export const CONTROLS = [
  ['W A S D', 'move'], ['Shift', 'run'], ['Space', 'jump, swim up'], ['C', 'dive'], ['E', 'pick up, open, use'], ['Left-click', 'use what you hold'], ['Right-click', 'hammer: building menu. Shovel: fill in'], ['1 to 8, wheel', 'choose from the hotbar'],
  ['Tab', 'backpack and crafting'], ['R', 'turn a piece, reload'], ['X', 'hammer: take a piece apart'], ['F', 'hammer: repair or upgrade'], ['Q', 'drop one. Shift+Q drops all'], ['V', 'outside view in a vehicle'], ['H', 'hide or show tips'], ['Esc', 'pause, settings, controls'],
];
export const controlsHtml = () => `<dl class="keys">${CONTROLS.map(([k, t]) => `<div><dt>${k}</dt><dd>${t}</dd></div>`).join('')}</dl>`;

// g: count(item), has(piece kind), moved (metres), me
const own = (g, i) => g.count(i) > 0;
export const STEPS = [
  { t: () => 'W A S D to walk, mouse to look around.', done: g => g.moved > 4 },
  { t: g => `Look for sticks, stones and ferns on the ground and press E. A Hatchet needs ${Object.entries(hatchet).map(([i, n]) => `${ITEMS[i].n.toLowerCase()} ${Math.min(n, g.count(i))}/${n}`).join(', ')}.`, done: g => own(g, 'hatchet') || Object.entries(hatchet).every(([i, n]) => g.count(i) >= n) },
  { t: () => 'Press Tab and click Hatchet to make it.', done: g => own(g, 'hatchet') },
  { t: () => 'Pick the Hatchet with the number keys or the wheel, then hold left-click on a tree for wood.', done: g => g.count('wood') >= 12 || g.has('foundation') || g.has('treeplat') },
  { t: () => 'Hold the Hammer and right-click for the building menu. Pick Foundation, then left-click the ground.', done: g => g.has('foundation') || g.has('treeplat') },
  { t: () => 'Build a Campfire (under Camp). It burns wood, cooks food and boils dirty water.', done: g => g.has('campfire') },
  { t: () => 'Build a Workbench (under Camp) for better tools and machine parts. It needs scrap metal from the wreckage lying about.', done: g => g.has('workbench') },
  { t: () => 'Build a Furnace (under Camp). It melts scrap into metal, and sand into glass.', done: g => g.has('furnace') },
  { t: () => 'Build a Tech Station (under Camp). It unlocks metal walls, power, engines, robots and rockets, in any order you like.', done: g => g.has('techstation') },
];
// These come up when they matter, once each, ahead of the list.
export const ALERTS = [
  { k: 'water', when: g => g.me.water < 40, t: () => 'You are getting thirsty. Press E at the edge of the water to drink. With an Empty Bottle it fills that instead, and a Campfire boils it clean.', done: g => g.me.water >= 55 },
  { k: 'food', when: g => g.me.food < 40, t: () => 'You are getting hungry. Pick berries with E, then hold them and left-click to eat.', done: g => g.me.food >= 55 },
  { k: 'cave', when: g => g.deep > 5, t: g => own(g, 'lamp_hand') ? 'Caves hold coal and ore. Hold the Hand Lamp to see, and bring a Pickaxe.' : 'It gets dark in here. Make a Hand Lamp at a Workbench, or build a Campfire for light. Caves hold coal and ore.', secs: 14 },
  { k: 'rocket', when: g => g.has('rocketbase'), t: () => 'Cinder, the second planet, has no air. Close the rocket in on every side, put an Air Tank in it, and wear an Air Suit. One full Fuel Tank takes a small rocket there and back.', secs: 18 },
  { k: 'garden', when: g => g.has('planter'), t: () => 'Gardens draw robots at night. You get a warning first. Put walls round it, or defend it.', secs: 14 },
];
