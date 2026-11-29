import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { modules as baseModules } from '../../src/content/modules.ts';
import { tierModules } from '../../src/content/tiers.ts';
import { items as sourceItems } from '../../src/content/items.ts';
import { weapons as sourceWeapons } from '../../src/content/weapons.ts';
import { vehicles as sourceVehicles } from '../../src/content/vehicles.ts';
import { recipes as sourceRecipes } from '../../src/content/recipes.ts';
import { factions as sourceFactions } from '../../src/content/factions/index.ts';
import { research as sourceResearch } from '../../src/content/research.ts';
import * as tuning from '../../src/sim/tuning.ts';
import * as tuningGas from '../../src/sim/tuningGas.ts';
import type { Effect, ItemDef, ItemQty, ModuleDef, RecipeDef, ResearchDef, VehicleDef, WeaponDef } from '../../src/sim/registry.ts';
import type { FactionDef } from '../../src/sim/shipgen/types.ts';
import * as tuningJobs from '../../src/sim/galaxy/tuningJobs.ts';
import * as tuningGalaxy from '../../src/sim/galaxy/tuning.ts';
import * as tuningRecruit from '../../src/sim/galaxy/tuningRecruit.ts';
import * as tuningGalaxyHeat from '../../src/sim/galaxy/tuningHeat.ts';
import * as tuningWar from '../../src/sim/galaxy/tuningWar.ts';
import * as tuningBlackMarket from '../../src/sim/blackmarket/tuning.ts';
import * as tuningCombatHeat from '../../src/sim/combat/heatTuning.ts';
import * as tuningInjury from '../../src/sim/crew/tuningInjury.ts';
import * as tuningSurgery from '../../src/sim/crew/tuningSurgery.ts';
import { trade } from '../../src/content/trade.ts';
import { yard } from '../../src/content/yard.ts';
import { crops } from '../../src/content/crops.ts';
import { blackMarkets } from '../../src/content/blackMarkets.ts';
import { traits } from '../../src/content/traits.ts';
import { upbringings, careers } from '../../src/content/backgrounds.ts';
import { drones } from '../../src/content/drones.ts';
import { events } from '../../src/content/events.ts';
import { furniture } from '../../src/content/furniture.ts';
import { starterShips } from '../../src/content/ships/starterShips.ts';
import { goals } from '../../src/content/goals.ts';
import { ACTIONS, KEY_GROUPS } from '../../src/ui/keymap/actions.ts';
import { chordLabel } from '../../src/ui/keymap/chords.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const generated = join(root, 'src/data/generated');
const routes = join(root, 'src/routes/reference');
const sprites = JSON.parse(await readFile(join(generated, 'sprites.json'), 'utf8')) as Record<string, string>;
const previews = JSON.parse(await readFile(join(generated, 'previews.json'), 'utf8')) as Record<string, {url:string;art:boolean;layers:number;gameFallback?:boolean}>;

// Data only: never import the runtime simulation, renderer or UI. The game's own definition types (type-only imports)
// make `npm run check` fail when content fields are renamed, instead of the pages quietly printing "undefined".
type Material = ItemQty;
type Module = ModuleDef;
type Item = ItemDef;
type Weapon = WeaponDef;
type Vehicle = VehicleDef;
type Recipe = RecipeDef;
type Faction = FactionDef;
type Research = ResearchDef;

const modules = { ...baseModules, ...tierModules } as Record<string, Module>;
const items = sourceItems as Record<string, Item>;
const weapons = sourceWeapons as Record<string, Weapon>;
const vehicles = sourceVehicles as Record<string, Vehicle>;
const recipes = sourceRecipes as Record<string, Recipe>;
const factions = sourceFactions as Record<string, Faction>;
const research = sourceResearch as Record<string, Research>;

type Kind = 'modules' | 'items' | 'weapons' | 'vehicles' | 'recipes' | 'factions' | 'research';
const registries: Record<Kind, Record<string, { name: string }>> = { modules, items, weapons, vehicles, recipes, factions, research };
const prefixes: Record<Kind, string> = { modules: 'module.', items: 'item.', weapons: 'weapon.', vehicles: 'vehicle.', recipes: 'recipe.', factions: 'faction.', research: 'research.' };
const seenSlugs: Record<Kind, Set<string>> = { modules: new Set(), items: new Set(), weapons: new Set(), vehicles: new Set(), recipes: new Set(), factions: new Set(), research: new Set() };

function slugOf(id: string, prefix: string): string {
  const slug = (id.startsWith(prefix) ? id.slice(prefix.length) : id)
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!/^[a-z0-9-]+$/.test(slug)) throw Error('Invalid content slug for ' + id);
  return slug;
}
function slug(kind: Kind, id: string): string {
  return slugOf(id, prefixes[kind]);
}
// Content ids and tags are lowercase codes; show them as words.
function label(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
function text(value: unknown): string {
  return String(value).replaceAll('|', '\\|').replaceAll('\r', ' ').replaceAll('\n', ' ');
}
function html(value: unknown): string {
  return String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
function page(title: string, lines: string[]): string {
  return ['---', 'title: ' + JSON.stringify(title), '---', '', ...lines, ''].join('\n');
}
function image(url: string | undefined, name: string): string {
  if (!url) return '';
  return '<img class="wiki-sprite" src="' + html(url) + '" alt="' + html(name) + ' game sprite" loading="lazy" width="384" height="240" />';
}
function assetForModule(id: string): string | undefined {
  const def = modules[id];
  if (!def) return undefined;
  return def.asset ? sprites[def.asset] : undefined;
}
function assetForWeapon(id: string): string | undefined {
  const associated = Object.entries(modules).find(([, def]) => def.weapon === id && def.asset);
  return associated ? assetForModule(associated[0]) : undefined;
}
function named(kind: Kind, id: string): string {
  const def = registries[kind][id];
  if (!def) throw Error('Broken ' + kind + ' reference: ' + id);
  // Both an installed AI core module and a separate machine-bazaar commodity
  // exist in the game. Distinguish the two without changing gameplay data.
  if (kind === 'items' && id === 'item.ai_core') return 'AI core (trade good)';
  return def.name;
}
// A research unlock is a module id, or a recipe blueprint id (drones): those
// link to the recipe the blueprint gates.
function unlockRef(id: string): [Kind, string] {
  if (modules[id]) return ['modules', id];
  const recipe = Object.entries(recipes).find(([, def]) => (def as { blueprint?: string }).blueprint === id);
  if (!recipe) throw Error('Broken research unlock: ' + id);
  return ['recipes', recipe[0]];
}
function link(kind: Kind, id: string, from: Kind): string {
  return '[' + text(named(kind, id)) + '](../../' + kind + '/' + slug(kind, id) + '/)';
}
function bulletsOfMaterials(list: Material[], from: Kind): string[] {
  return list.map(material => {
    const icon = sprites[material.item];
    const art = icon ? '<img class="wiki-material-icon" src="' + html(icon) + '" alt="" width="32" height="32" /> ' : '';
    return '- ' + art + material.count + ' × ' + link('items', material.item, from);
  });
}
function stats(rows: Array<[string, string | number]>): string[] {
  return ['| Attribute | Value |', '|---|---:|', ...rows.map(([a, b]) => '| ' + text(a) + ' | ' + text(b) + ' |')];
}
async function clear(kind: Kind): Promise<void> {
  const dir = join(routes, kind);
  await mkdir(dir, { recursive: true });
  for (const d of await readdir(dir, { withFileTypes: true })) {
    if (d.isDirectory()) await rm(join(dir, d.name), { recursive: true });
  }
}
async function writeEntry(kind: Kind, id: string, lines: string[]): Promise<void> {
  const path = slug(kind, id);
  if (seenSlugs[kind].has(path)) throw Error('Duplicate ' + kind + ' slug: ' + path);
  seenSlugs[kind].add(path);
  const dir = join(routes, kind, path);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, '+page.md'), page(named(kind, id), [...lines, '', '[Back to ' + kind + '](../)']), 'utf8');
}
type CatalogMaterial = { slug: string; name: string; count: number; image: string | null };
type CatalogEntry = {
  id: string; slug: string; name: string; subtitle: string; category?: string;
  image: string | null; facts: Array<[string, string]>;
  inputs?: CatalogMaterial[]; outputs?: CatalogMaterial[]; station?: string; stationSlug?: string;
};
const catalog: Record<Kind, CatalogEntry[]> = {
  modules: [], items: [], weapons: [], vehicles: [], recipes: [], factions: [], research: [],
};
function entry(kind: Kind, id: string, subtitle: string, facts: Array<[string, string]>, image?: string, category?: string, inputs?: CatalogMaterial[], outputs?: CatalogMaterial[], station?: string): void {
  const def = registries[kind][id];
  if (!def) throw Error('Catalog entry not found: ' + kind + ' ' + id);
  catalog[kind].push({ id, slug: slug(kind, id), name: named(kind, id), subtitle, category, image: image ?? null, facts, inputs, outputs, station, ...(station ? { stationSlug: slug('modules', station) } : {}) });
}
async function writeIndex(kind: Kind, title: string, intro: string): Promise<void> {
  const content = [
    '---', 'title: ' + JSON.stringify(title), '---', '', intro, '',
    '<script lang="ts">',
    "  import ReferenceCatalog from '../../../lib/ReferenceCatalog.svelte'",
    '</script>', '', '<ReferenceCatalog kind="' + kind + '" />', '',
  ].join('\n');
  await writeFile(join(routes, kind, '+page.md'), content, 'utf8');
}
async function saveJson(name: string, data: unknown): Promise<void> {
  await writeFile(join(generated, name + '.json'), JSON.stringify(data, null, 2) + '\n');
}
function materialLabel(list: Material[]): string {
  return list.map(m => m.count + '× ' + named('items', m.item)).join(' + ');
}
function catalogMaterials(list: Material[]): CatalogMaterial[] {
  return list.map(m => ({ slug: slug('items', m.item), name: named('items', m.item), count: m.count, image: sprites[m.item] ?? null }));
}

await mkdir(generated, { recursive: true });
for (const kind of Object.keys(registries) as Kind[]) await clear(kind);

// Modules: game definition is authoritative; do not invent stats for tier art.
const moduleCatalog = [];
for (const [id, def] of Object.entries(modules).sort()) {
  const img = previews[id]?.url;
  moduleCatalog.push({ id, slug: slug('modules', id), name: def.name, category: def.category ?? 'other', footprint: def.footprint, power: def.power, image: img ?? null, artAvailable: !!previews[id]?.art });
  entry('modules', id, def.footprint.join(' × ') + ' tiles', [['Power', String(def.power)]], img, def.category);
  const lines = [
    img ? '<figure class="wiki-placement-figure"><img src="' + html(img) + '" alt="Isometric placement preview of ' + html(def.name) + ', ' + def.footprint.join(' by ') + ' tiles" loading="lazy" width="600" height="400" /><figcaption>' + def.footprint.join(' × ') + ' tile footprint' + (!previews[id]?.art ? ' · Artwork pending' : previews[id]?.gameFallback ? ' · Procedural container art (atlas asset unavailable)' : '') + '</figcaption></figure>' : '', '',
    def.description ? text(def.description) : 'Ship equipment.', '',
    ...(id === 'module.aiCore'
      ? ['**Installed ship module.** This is the placeable automation system, distinct from the [AI core trade good](../../items/ai-core/) listed in the inventory.', '']
      : []),
    '## Statistics', '', ...stats([
      ['Category', label(def.category ?? 'other')],
      ['Footprint', def.footprint.join(' × ') + ' tiles'],
      ['Power', (def.power > 0 ? '+' : '') + def.power],
      ...(def.maxHp !== undefined ? [['Durability', def.maxHp + ' HP'] as [string,string]] : []),
      ...(def.buildWork !== undefined ? [['Construction work', def.buildWork + ' ticks'] as [string,string]] : []),
    ]),
  ];
  if (def.cost?.length) lines.push('', '## Construction materials', '', ...bulletsOfMaterials(def.cost, 'modules'));
  if (def.weapon) lines.push('', '## Weapon', '', link('weapons', def.weapon, 'modules'));
  const stations = Object.entries(recipes).filter(([, recipe]) => recipe.station === id);
  if (stations.length) lines.push(
    '', '## Production recipes', '',
    '<script lang="ts">',
    "  import ModuleRecipes from '../../../../lib/ModuleRecipes.svelte'",
    '</script>', '',
    '<ModuleRecipes station="' + html(id) + '" />', ''
  );
  const unlocks = Object.entries(research).filter(([, project]) => (project.unlocks ?? []).includes(id));
  if (unlocks.length) lines.push('', '## Research', '', ...unlocks.map(([rid]) => '- Unlocked by ' + link('research', rid, 'modules')));
  await writeEntry('modules', id, lines);
}
await saveJson('modules', moduleCatalog);

function relatedToItem(id: string): string[] {
  const lines: string[] = [];
  const builders = Object.entries(modules).filter(([, def]) => def.cost?.some(x => x.item === id));
  const consumers = Object.entries(recipes).filter(([, def]) => def.inputs.some(x => x.item === id));
  const producers = Object.entries(recipes).filter(([, def]) => def.outputs.some(x => x.item === id));
  const ammunition = Object.entries(weapons).filter(([, def]) => def.ammo === id);
  const researchCosts = Object.entries(research).filter(([, def]) => def.cost.some(x => x.item === id));
  if (builders.length) lines.push('', '## Used to build', '', ...builders.map(([mid]) => '- ' + link('modules', mid, 'items')));
  if (consumers.length) lines.push('', '## Consumed by', '', ...consumers.map(([rid]) => '- ' + link('recipes', rid, 'items')));
  if (producers.length) lines.push('', '## Produced by', '', ...producers.map(([rid]) => '- ' + link('recipes', rid, 'items')));
  if (ammunition.length) lines.push('', '## Ammunition for', '', ...ammunition.map(([wid]) => '- ' + link('weapons', wid, 'items')));
  if (researchCosts.length) lines.push('', '## Used in research', '', ...researchCosts.map(([rid]) => '- ' + link('research', rid, 'items')));
  return lines;
}

// Items are not assigned imaginary artwork. Only use actual item static sprites.
const itemCatalog = [];
for (const [id, def] of Object.entries(items).sort()) {
  const img = sprites[id];
  itemCatalog.push({ id, slug: slug('items', id), name: named('items', id), tags: def.tags ?? [], stackSize: def.stackSize, price: def.price ?? null, image: img ?? null });
  entry('items', id, id === 'item.ai_core' ? 'Machine · Bazaar trade good' : (def.tags ?? []).map(label).join(' · ') || 'Resource', [['Stack limit', String(def.stackSize)], ['Base value', def.price === undefined ? '—' : String(def.price)]], img, def.tags?.[0]);
  await writeEntry('items', id, [
    image(img, def.name), '',
    ...(id === 'item.ai_core'
      ? ['**Trade good, not a ship module.** This inventory item is sold by the machine bazaar. The separately defined [AI core module](../../modules/ai-core/) is a placeable ship system for automation.', '']
      : []),
    ...stats([
      ['Stack limit', def.stackSize], ['Tags', (def.tags ?? []).map(label).join(', ') || 'None'],
      ['Base value', def.price === undefined ? 'Not priced' : def.price + ' credits'],
    ]),
    '', 'Base values are not guaranteed market prices.',
    ...relatedToItem(id),
  ]);
}
await saveJson('items', itemCatalog);
await writeIndex('items', 'Items and resources', 'Item limits, tags, and base values. Prices at individual stations may differ.');

/** A numeric field of an effect, if that kind of effect has it (effects are a tagged union). */
function effectField(effect: Effect, key: 'amount' | 'layers' | 'seconds' | 'radius'): number | undefined {
  return key in effect ? (effect as Record<string, unknown>)[key] as number | undefined : undefined;
}
function effectTotal(def: Weapon, type: string): number {
  return def.effects.filter(effect => effect.type === type).reduce((sum, effect) => sum + (effectField(effect, 'amount') ?? 0), 0);
}
// Ship-mounted weapons, not crew hand weapons (those are defined as items).
for (const [id, def] of Object.entries(weapons).sort()) {
  const effectRows = def.effects.map(effect => {
    const [amount, layers, seconds, radius] = (['amount', 'layers', 'seconds', 'radius'] as const).map(k => effectField(effect, k));
    const detail = [amount !== undefined ? String(amount) : '', layers !== undefined ? layers + ' layers' : '', seconds !== undefined ? seconds + ' seconds' : '', radius !== undefined ? 'radius ' + radius : ''].filter(Boolean).join(', ');
    return '| ' + text(label(effect.type.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase())) + ' | ' + text(detail || '—') + ' |';
  });
  const related = Object.entries(modules).filter(([, m]) => m.weapon === id);
  const img = related[0] ? previews[related[0][0]]?.url : assetForWeapon(id);
  const hull = effectTotal(def, 'hullDamage');
  const system = effectTotal(def, 'moduleDamage');
  const perVolley = (amount: number) => amount ? (def.shots > 1 ? amount + ' × ' + def.shots : String(amount)) : '—';
  entry('weapons', id, 'Ship-mounted weapon' + (def.ammo ? ' · fires ' + named('items', def.ammo) : ''), [
    ['Hull damage', perVolley(hull)], ['System damage', perVolley(system)], ['Charge', def.chargeSec + ' s'],
    ['Shields', def.shield.bypass ? 'Bypasses' : def.shield.pierce ? 'Pierces ' + def.shield.pierce : 'No pierce'],
  ], img);
  await writeEntry('weapons', id, [
    image(img, def.name),
    'Ship-mounted weapon. Charge time assumes gunnery skill 0; power draw belongs to the installed weapon module.', '',
    ...stats([
      ['Shots per volley', def.shots], ['Delay between shots', def.shotDelaySec + ' s'],
      ['Charge time', def.chargeSec + ' s'], ['Projectile speed', def.speed + ' tiles/s'],
      ['Spread (σ)', def.spread + (def.spread === 1 ? ' tile' : ' tiles')], ['Hull damage per shot', effectTotal(def, 'hullDamage') || '—'],
      ['System damage per shot', effectTotal(def, 'moduleDamage') || '—'], ['Shield damage', def.shield.damage],
      ['Shield pierce', def.shield.pierce], ['Shield bypass', def.shield.bypass ? 'Yes' : 'No'],
    ]), '',
    ...(def.ammo ? ['**Ammunition:** ' + link('items', def.ammo, 'weapons'), ''] : []),
    '## On-hit effects', '', '| Effect | Value |', '|---|---|', ...effectRows,
    '', '## Installed in', '', ...(related.length ? related.map(([mid]) => '- ' + link('modules', mid, 'weapons')) : ['No installed module is listed.']),
  ]);
}
await writeIndex('weapons', 'Ship weapons', 'Base weapon statistics. Power draw and construction costs are listed on the mounting module.');

// Vehicles.
for (const [id, def] of Object.entries(vehicles).sort()) {
  entry('vehicles', id, def.class === 'pod' ? 'Mining craft' : 'Shuttle', [['HP', String(def.maxHp)], ['Cargo', String(def.cargo)], ['Speed', String(def.speed)]], def.asset ? sprites[def.asset] : undefined, def.class);
  await writeEntry('vehicles', id, [
    image(def.asset ? sprites[def.asset] : undefined, def.name), '',
    ...stats([
      ['Class', def.class], ['Speed at piloting 0', def.speed + ' tiles/s'],
      ['Durability', def.maxHp + ' HP'], ['Passenger capacity', def.capacity],
      ['Cargo capacity', def.cargo ?? 0], ['Evasion', def.evasion],
      ...(def.mining ? [['Mining rate', def.mining.unitsPerSec + ' units/s'] as [string,string]] : []),
    ]),
  ]);
}
await writeIndex('vehicles', 'Vehicles', 'Shuttles and other craft. Speed values describe base performance before crew skill modifiers.');

// Production recipes.
for (const [id, def] of Object.entries(recipes).sort()) {
  entry('recipes', id, 'Produced at ' + named('modules', def.station), [['Work', String(def.work)], ['Station', named('modules', def.station)]], previews[def.station]?.url, def.category ?? 'crafting', catalogMaterials(def.inputs), catalogMaterials(def.outputs), def.station);
  await writeEntry('recipes', id, [
    '**Production station:** ' + link('modules', def.station, 'recipes'), '',
    '**Inputs**', '', ...bulletsOfMaterials(def.inputs, 'recipes'), '',
    '**Outputs**', '', ...bulletsOfMaterials(def.outputs, 'recipes'), '',
    ...stats([['Work', def.work + ' ticks'], ['Base work duration', (def.work / 20).toFixed(1) + ' s at 20 ticks/s']]),
    '', 'Actual completion time depends on the worker and station.',
  ]);
}
await writeIndex('recipes', 'Production recipes', 'See what each workstation consumes and produces, and compare production requirements.');

// Factions: expose names and signature gear, not procedural weights,
// ship-generation configurations, or encounter probabilities.
for (const [id, def] of Object.entries(factions).sort()) {
  const signature = def.art?.signature ?? [];
  entry('factions', id, signature.length ? signature.map(x => named('modules', x)).join(' · ') : 'Galaxy faction', [['Signature modules', String(signature.length)]], undefined);
  await writeEntry('factions', id, [
    'Known faction in the galaxy.', '',
    '## Characteristic equipment', '',
    ...(signature.length ? signature.map(module => '- ' + link('modules', module, 'factions')) : ['No signature equipment is listed.']),
  ]);
}
await writeIndex('factions', 'Factions', 'Factions encountered across the galaxy. Procedural encounter probabilities are not included.');

// Research projects.
for (const [id, def] of Object.entries(research).sort()) {
  const unlocked = (def.unlocks ?? []).map(mid => named(...unlockRef(mid))).join(', ');
  const studyOf = Object.values(research).find(p => p.reveals?.includes(id));
  const revealedBy = def.hidden && studyOf?.find ? 'Revealed by studying ' + named('items', studyOf.find) : '';
  entry('research', id, revealedBy || (def.find ? 'Study of ' + named('items', def.find) : unlocked ? 'Unlocks ' + unlocked : 'Research project'), [['Work', String(def.work)], ['Materials', materialLabel(def.cost)]], def.unlocks?.[0] ? previews[def.unlocks[0]]?.url : undefined, def.category);
  await writeEntry('research', id, [
    ...stats([['Category', label(def.category ?? 'general')], ['Research work', def.work + ' ticks']]), '',
    '## Required materials', '', ...bulletsOfMaterials(def.cost, 'research'), '',
    ...(def.hidden && studyOf?.find ? ['## Discovery', '', 'Hidden until you study ' + link('items', studyOf.find, 'research') + '.', ''] : []),
    ...(def.find ? ['## Discovery', '', 'A study: it appears once your ship has held ' + link('items', def.find, 'research') + ', and uses it up.', ''] : []),
    '## Prerequisites', '', ...(def.requires?.length ? def.requires.map(m => '- ' + link('modules', m, 'research')) : ['None']), '',
    '## Unlocks', '', ...(def.unlocks?.length ? def.unlocks.map(m => '- ' + link(...unlockRef(m), 'research')) : [def.find ? 'New research projects, once the study is done.' : 'None']),
  ]);
}
await writeIndex('research', 'Research', 'Project costs, prerequisites, and unlocked equipment.');
await saveJson('reference-catalog', catalog);

// Live numbers for handwritten guides (<Stat>, <ModuleTable>): the plain scalar fields of each definition and the
// sim's tuning constants, so a rebalance updates the guides on the next build.
function scalars(def: object, prefix = '', depth = 3): Record<string, unknown> {
  // Plain scalar fields, and number arrays; nested objects flatten to dotted keys ("fuel.store", "food.fill").
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(def)) {
    if (['number', 'string', 'boolean'].includes(typeof v) || (Array.isArray(v) && v.every(x => typeof x === 'number'))) out[prefix + k] = v;
    // Arrays of objects flatten by index ("events.x.stages.0.sec").
    else if (depth > 0 && v && typeof v === 'object') Object.assign(out, scalars(v, prefix + k + '.', depth - 1));
  }
  return out;
}
/** Item lists as { item: count }, so a guide can name "recipes.recipe.x.in.item.water". */
function qty(list: readonly ItemQty[] | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const q of list ?? []) out[q.item] = (out[q.item] ?? 0) + q.count;
  return out;
}
/** Recipes with inputs and outputs by item, and each starter ship's crew count, module counts and total starting stock. */
function recipeData(): Record<string, unknown> {
  return Object.fromEntries(Object.entries(sourceRecipes).map(([id, r]) => [id, { ...r, in: qty(r.inputs), out: qty(r.outputs) }]));
}
function starterData(): Record<string, unknown> {
  return Object.fromEntries(starterShips.map((s) => {
    const mods = s.template.modules ?? [];
    const modules: Record<string, number> = {};
    for (const m of mods) modules[m.def] = (modules[m.def] ?? 0) + 1;
    return [s.name.toLowerCase(), { crew: s.template.crew?.length ?? 0, modules, stock: qty(mods.flatMap((m) => m.stock ?? [])) }];
  }));
}
/** Merges constant pools for <Stat kind="tuning">; a name two files define differently is an error, not a silent pick. */
function pool(...parts: Record<string, unknown>[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const part of parts) for (const [k, v] of Object.entries(part)) {
    if (k in out && JSON.stringify(out[k]) !== JSON.stringify(v)) throw Error(`Tuning name clash for the wiki: ${k}`);
    out[k] = v;
  }
  return out;
}
function liveKind(kind: Kind, extra: (id: string, def: any) => Record<string, unknown> = () => ({})) {
  return Object.fromEntries(Object.entries(registries[kind]).map(([id, def]) => [id, { slug: slug(kind, id), ...scalars(def), ...extra(id, def) }]));
}
// Every constant a guide can name, all of it saved to tuning-all.json for looking keys up; the pages' bundle gets only
// the ones a hand-written page or component quotes, so the wiki doesn't ship two thousand constants to every page.
async function usedTuning(all: Record<string, unknown>): Promise<Record<string, unknown>> {
  await saveJson('tuning-all', all);
  const texts: string[] = [];
  async function walk(dir: string): Promise<void> {
    for (const d of await readdir(dir, { withFileTypes: true })) {
      const p = join(dir, d.name);
      if (d.isDirectory()) await walk(p);
      else if (/\.(md|svelte|ts)$/.test(d.name)) texts.push(await readFile(p, 'utf8'));
    }
  }
  await walk(join(root, 'src/routes'));
  await walk(join(root, 'src/lib'));
  const text = texts.join('\n');
  return Object.fromEntries(Object.entries(all).filter(([k]) => text.includes(`"${k}"`) || text.includes(`'${k}'`)));
}
await saveJson('game-data', {
  modules: liveKind('modules', (_, def: Module & { powerPriority?: number }) => ({ powerPriority: def.powerPriority ?? tuning.DEFAULT_POWER_PRIORITY })),
  items: liveKind('items'), weapons: liveKind('weapons'), vehicles: liveKind('vehicles'), research: liveKind('research'),
  tuning: await usedTuning(pool(
    scalars(tuning, '', 2), scalars(tuningGas, '', 2), scalars(tuningJobs, '', 2), scalars(tuningGalaxy, '', 2), scalars(tuningRecruit, '', 2), scalars(tuningInjury, '', 2), scalars(tuningSurgery, '', 2),
    scalars(tuningGalaxyHeat, '', 2), scalars(tuningWar, '', 2), scalars(tuningBlackMarket, '', 2), scalars(tuningCombatHeat, '', 2),
    scalars({ trade, yard, crops, blackMarkets, traits, upbringings, careers, drones, events, furniture }, '', 6),
    scalars({ recipes: recipeData(), starters: starterData() }, '', 6),
  )),

  // Default key bindings by group, labelled the way the game shows them (src/ui/keymap). Debug keys are for development.
  controls: KEY_GROUPS.filter((g) => g.id !== 'debug').map((g) => ({
    id: g.id, label: g.label,
    actions: ACTIONS.filter((x) => x.group === g.id).map((x) => ({
      id: x.id, label: x.label, keys: x.keys.map(chordLabel), context: x.context, fixed: 'fixed' in x && !!x.fixed,
    })),
  })),
  goals: goals.map((act) => ({
    title: act.title,
    goals: act.goals.map((g) => ({ title: g.title, text: g.text })),
    reward: [
      ...(act.reward.credits ? [act.reward.credits + ' cr'] : []),
      ...('reputation' in act.reward && act.reward.reputation ? ['+' + act.reward.reputation + ' standing'] : []),
      ...('items' in act.reward ? (act.reward.items ?? []).map((m) => m.count + ' ' + named('items', m.item)) : []),
    ],
  })),
});

// The Controls page is generated whole from the game's keymap (src/ui/keymap/actions.ts), so a new or rebound default
// key shows up on the next build.
const WHEN: Record<string, string> = { global: 'Any time', world: 'On the ship view', build: 'While building', combat: 'In a fight' };
// One keycap per key: only a leading Shift is split off, since labels such as "Num +" contain a plus of their own.
const kbd = (keys: string[]) => keys.map((k) => (k.startsWith('Shift+') ? ['Shift', k.slice(6)] : [k])
  .map((part) => '<kbd>' + html(part) + '</kbd>').join('+')).join(' or ');
const controlsPage = [
  '---', 'title: Controls', 'order: 2', '---', '',
  'Every key the game answers to, with its default binding. Change any of them in the **Esc** menu under **Controls**:',
  'click a key slot and press the new key. **Esc** cancels and **Delete** clears the slot. If the key is already taken,',
  'the game offers to swap the two. You can reset one group or all keys at once.', '',
  'Keys are physical positions, so they stay in the same place on any keyboard layout. Some keys do different things',
  'depending on what you are doing: **' + chordLabel(ACTIONS.find((x) => x.id === 'crew.draft')!.keys[0]!) + '** drafts crew on the',
  'ship view, rotates a module while building and picks the fourth weapon in a fight.', '',
  ...KEY_GROUPS.filter((g) => g.id !== 'debug').flatMap((g) => [
    '## ' + g.label, '',
    '| Action | Keys | When |', '|---|---|---|',
    ...ACTIONS.filter((x) => x.group === g.id).map((x) =>
      '| ' + text(x.label) + ' | ' + kbd(x.keys.map(chordLabel)) + ('fixed' in x && x.fixed ? ' (fixed)' : '') + ' | ' + (WHEN[x.context] ?? x.context) + ' |'),
    '',
  ]),
  '## Mouse', '',
  '| Action | Mouse |', '|---|---|',
  '| Select crew, a module, a ship or a station | Left-click (Shift adds or removes crew) |',
  '| Box-select drafted crew | Left-drag |',
  '| Order drafted crew; back out of a tool | Right-click |',
  '| Pan the camera | Middle-drag |',
  '| Zoom | Mouse wheel |', '',
];
await mkdir(join(root, 'src/routes/guides/controls'), { recursive: true });
await writeFile(join(root, 'src/routes/guides/controls/+page.md'), controlsPage.join('\n'), 'utf8');

console.log('Generated reference pages: ' + Object.entries(seenSlugs).map(([kind, entries]) => kind + '=' + entries.size).join(', '));
