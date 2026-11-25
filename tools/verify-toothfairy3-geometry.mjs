import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import Module from 'manifold-3d';

const root = resolve(import.meta.dirname, '..');
const manifest = JSON.parse(readFileSync(resolve(root, 'public/models/manifest.json'), 'utf8'));
const baseline = JSON.parse(readFileSync(resolve(root, 'references/upstream-manifest.json'), 'utf8'));
const integration = JSON.parse(readFileSync(resolve(root, 'qa-results/toothfairy3/integration/integration.json'), 'utf8'));
const kernel = await Module(); kernel.setup(); await MeshoptDecoder.ready;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const readModel = async (file, names) => {
  const bytes = readFileSync(resolve(root, 'public/models', file));
  const model = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  model.scene.updateMatrixWorld(true); const geometries = new Map();
  model.scene.traverse(mesh => {
    if (!mesh.isMesh || (names && !names.has(mesh.name))) return;
    const position = mesh.geometry.getAttribute('position'), vertices = new Float32Array(position.count * 3), point = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) vertices.set(point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray(), i * 3);
    assert([...vertices].every(Number.isFinite));
    const indices = Uint32Array.from(mesh.geometry.index.array);
    const input = new kernel.Mesh({ numProp: 3, vertProperties: vertices, triVerts: indices }); input.merge();
    const solid = new kernel.Manifold(input); geometries.set(mesh.name, { solid, vertices, indices, geometry: mesh.geometry });
  });
  return geometries;
};
const receipts = [];
const shells = await readModel('core.glb', new Set(manifest.replacement.completed.map(tid => `tooth-${tid}`)));
for (const tid of manifest.replacement.completed) {
  const audit = JSON.parse(readFileSync(resolve(root, `qa-results/toothfairy3/integration/${tid}.json`), 'utf8'));
  const mt = manifest.teeth[String(tid)], meshes = await readModel(mt.asset);
  assert.equal(meshes.size, mt.layers.length);
  assert.deepEqual(mt.roots, [], 'No source-derived root/canal count may be inferred from a display partition');
  assert.deepEqual(mt.surfaceFeatures, [], 'Original fitted landmarks must not be transferred to a measured scan');
  const shell = shells.get(`tooth-${tid}`);
  const sourceShell = audit.sourceMetrics.outer.rawTopology;
  assert.equal(shell.solid.status(), 'NoError', `${tid}: decoded shell must be closed`);
  assert(shell.solid.volume() > 0);
  assert.equal(shell.indices.length / 3, manifest.meshes[`tooth-${tid}`].triangles);
  const shellParts = shell.solid.decompose();
  assert.equal(shellParts.length, sourceShell.components, `${tid}: decoded shell dropped a component`);
  assert.equal(shellParts.reduce((sum, p) => sum + p.genus(), 0), (2 * sourceShell.components - sourceShell.euler) / 2, `${tid}: decoded shell topology changed`);
  shellParts.forEach(p => p.delete()); shell.solid.delete();
  for (const layer of mt.layers) {
    const key = `${layer}-${tid}`, mesh = meshes.get(key), info = manifest.meshes[key];
    assert(mesh, `Missing actual GLB node ${key}`);
    assert.equal(mesh.solid.status(), 'NoError', `Compressed GLB is not a closed solid: ${key}`);
    assert(mesh.solid.volume() > 0, key); assert.equal(mesh.indices.length / 3, info.triangles, key);
    assert.equal(mesh.solid.genus(), audit.layers[layer].genus, `Encoding changed topology: ${key}`);
    const parts = mesh.solid.decompose(); assert.equal(parts.length, audit.layers[layer].components, key); parts.forEach(p => p.delete());
    const bounds = mesh.solid.boundingBox();
    for (let k = 0; k < 3; k++) { assert(Math.abs(bounds.min[k] - info.bounds[0][k]) < 0.0002, key); assert(Math.abs(bounds.max[k] - info.bounds[1][k]) < 0.0002, key); }
  }
  const combined = meshes.get(`pulp-chamber-${tid}`).solid.add(meshes.get(`canal-system-${tid}`).solid);
  assert.equal(combined.status(), 'NoError');
  const parts = combined.decompose(), sourceTopology = audit.sourceMetrics.pulp.rawTopology;
  assert.equal(parts.length, sourceTopology.components, `${tid}: final chamber/canal split broke source connectivity`);
  assert.equal(parts.reduce((sum, p) => sum + p.genus(), 0), (2 * sourceTopology.components - sourceTopology.euler) / 2, `${tid}: source pulp loops were lost`);
  const sourceVolume = audit.sourceMetrics.pulp.volumeMM3 * audit.prepartitionPulp.volumeRatioAfterSimplification;
  const decodedVolume = combined.volume() * 1000 / mt.scan.uniformScale ** 3;
  assert(Math.abs(decodedVolume / sourceVolume - 1) < 0.005, `${tid}: display union no longer matches the complete source pulp volume`);
  parts.forEach(p => p.delete()); combined.delete();
  receipts.push({ tooth: tid, assetSha256: hash(readFileSync(resolve(root, 'public/models', mt.asset))),
    layers: mt.layers.length, closedSolids: true, topologyPreservedAfterEncoding: true, fullPulpConnectivityPreserved: true,
    smoothing: audit.sourceMetrics, registration: audit.placement });
  for (const mesh of meshes.values()) mesh.solid.delete();
  console.log(`${tid}: actual compressed GLB, closed solids, source pulp topology and display join PASS`);
}
const baselineRoot = resolve(process.env.TF3_ATLAS_BASELINE ?? resolve(root, '..', 'dental-scope-offline'), 'public/models');
for (const tid of manifest.replacement.pending) {
  assert.deepEqual(manifest.teeth[String(tid)], baseline.teeth[String(tid)], `Unreplaced metadata changed: ${tid}`);
  assert.deepEqual(readFileSync(resolve(root, `public/models/teeth/tooth-${tid}.glb`)), readFileSync(resolve(baselineRoot, `teeth/tooth-${tid}.glb`)));
}
for (const file of ['context.glb', 'neurovascular.glb']) assert.deepEqual(readFileSync(resolve(root, 'public/models', file)), readFileSync(resolve(baselineRoot, file)));
const result = { status: 'passed', completed: manifest.replacement.completed, pending: manifest.replacement.pending,
  sources: [...new Set(receipts.map(r => r.registration.case))].sort().map(caseId => {
    const inv = JSON.parse(readFileSync(resolve(root, `qa-results/toothfairy3/${caseId}-inventory.json`), 'utf8'));
    return { dataset: 'ToothFairy3', case: caseId, files: inv.files };
  }),
  unrelatedCoreGeometrySHA256: integration.unrelatedCoreGeometrySHA256,
  coreAssetSha256: hash(readFileSync(resolve(root, 'public/models/core.glb'))), receipts,
  limits: ['Geometric and functional validation is not professional anatomical review', 'Estimated tissue boundaries and atlas registration; native 0.3 mm source resolution'] };
mkdirSync(resolve(root, 'references'), { recursive: true });
writeFileSync(resolve(root, 'references/toothfairy3-geometry-verification.json'), JSON.stringify(result, null, 2));
console.log(`Verified ${receipts.length} actual replacements and ${manifest.replacement.pending.length} unchanged, explicitly pending teeth.`);
