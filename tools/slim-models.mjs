// Shrinks the packed characters: drops animation tracks that never move, thins the rest, stores rotations as 16-bit.
// Usage: node slim-models.mjs <models folder> <output folder>
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { resample, dedup, prune, unpartition, quantize } from '@gltf-transform/functions';
import path from 'node:path';
const [src, out] = process.argv.slice(2), io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const n of ['rogue_hooded', 'mage', 'knight', 'barbarian']) {
  const d = await io.read(path.join(src, n + '.glb')); await d.transform(resample({ tolerance: 2e-4 }));
  for (const a of d.getRoot().listAnimations()) for (const c of a.listChannels()) {
    const s = c.getSampler(), o = s.getOutput(), t = c.getTargetPath(), x = c.getTargetNode(), v = o.getArray(), k = o.getElementSize(), rest = t == 'rotation' ? x.getRotation() : t == 'scale' ? x.getScale() : x.getTranslation();
    const near = (i, sg) => rest.every((r, j) => Math.abs(v[i + j] - sg * r) < 1e-3); let still = true; for (let i = 0; i < v.length && still; i += k) still = near(i, 1) || t == 'rotation' && near(i, -1);
    if (still) { c.dispose(); s.dispose(); continue; }
    if (t == 'rotation' && v instanceof Float32Array) o.setArray(Int16Array.from(v, q => Math.round(Math.max(-1, Math.min(1, q)) * 32767))).setNormalized(true); }
  await d.transform(quantize({ pattern: /^(NORMAL|TEXCOORD|WEIGHTS|JOINTS)(_\d+)?$/ }), dedup(), prune(), unpartition()); await io.write(path.join(out, n + '.glb'), d); }
