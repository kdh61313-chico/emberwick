// Packs the CC0 KayKit models the game uses. Usage: node pack-models.mjs <folder with KayKit repos> <output folder>
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample, unpartition, mergeDocuments, weld } from '@gltf-transform/functions';
import fs from 'node:fs'; import path from 'node:path';
const [src, out] = process.argv.slice(2), io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const files = fs.readdirSync(src, { recursive: true }).filter(f => /\.(glb|gltf)$/.test(f) && !f.includes('.git/')).sort();
const find = (n, pack = '') => { const f = files.find(f => f.toLowerCase().includes(pack) && path.basename(f).replace(/(\.gltf)?\.(glb|gltf)$/, '') == n); if (!f) throw Error('missing ' + n); return path.join(src, f); };
const props = `wall wall_cracked wall_broken wall_arched wall_window_closed wall_archedwindow_gated floor_foundation_allsides floor_tile_large floor_wood_large floor_tile_big_grate floor_tile_grate
box_large box_small barrel_large barrel_small keg torch_mounted candle_triple candle_lit banner_blue banner_patternA_yellow banner_red banner_thin_green chest_gold bottle_A_brown dagger lantern_hanging lantern_standing post_lantern
pumpkin_orange_jackolantern shrine_candles tree_dead_small tree_pine_orange_small tree_pine_yellow_medium skull_candle cloud_big cloud_small rock_single_C rock_single_E trees_A_medium tree_single_B waterplant_C
building_castle_blue building_tower_B_red building_windmill_yellow building_home_A_red mountain_A_grass_trees mountain_B hills_A_trees tent pillar`.split(/\s+/);
const food = 'food_ingredient_potato food_ingredient_carrot food_ingredient_ham food_ingredient_ham_cooked food_ingredient_cheese food_ingredient_cheese_slice food_stew'.split(' ');
const only = process.argv[4];
for (const [name, list] of [['props', props], ['food', food]]) { if (only && only != name) continue;
  const all = new (await import('@gltf-transform/core')).Document(); all.createScene(name);
  for (const n of list) { const d = await io.read(find(n)); mergeDocuments(all, d); const s = all.getRoot().listScenes(), last = s[s.length - 1], g = all.createNode('@' + n); last.listChildren().forEach(c => g.addChild(c)); s[0].addChild(g); last.dispose(); }
  await all.transform(weld(), dedup(), prune(), unpartition()); await io.write(path.join(out, name + '.glb'), all); }
if (only) process.exit();
const keep = new Set(['Idle', 'Running_A', 'Jump_Idle', 'Jump_Land', 'Hit_A', 'Cheer', 'Interact', 'Sit_Floor_Idle']);
for (const [n, drop] of [['Rogue_Hooded', /Knife|Crossbow|Throwable/], ['Mage', /Spellbook|Wand|Staff/], ['Knight', /Sword|Shield/], ['Barbarian', /Axe|Shield|Mug/]]) {
  const d = await io.read(find(n, 'adventures')); d.getRoot().listAnimations().forEach(a => { if (!keep.has(a.getName())) a.dispose(); }); d.getRoot().listNodes().forEach(x => { if (x.getMesh() && drop.test(x.getName())) x.dispose(); });
  await d.transform(resample(), dedup(), prune(), unpartition()); await io.write(path.join(out, n.toLowerCase() + '.glb'), d);
  console.log(n, d.getRoot().listNodes().map(x => x.getName()).join(' ')); }
