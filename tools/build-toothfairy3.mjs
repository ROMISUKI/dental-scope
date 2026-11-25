import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import Module from 'manifold-3d';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const root = resolve(import.meta.dirname, '..');
const baseline = resolve(process.env.TF3_ATLAS_BASELINE ?? resolve(root, '..', 'dental-scope-offline'));
const requested = process.argv.slice(2).map(Number);
const incremental = requested.length > 0;
const starting = incremental ? root : baseline;
const source = resolve(root, 'qa-results/toothfairy3/smoothing');
const qa = resolve(root, 'qa-results/toothfairy3/integration');
mkdirSync(qa, { recursive: true });
const readJSON = path => JSON.parse(readFileSync(path, 'utf8'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const sourceCase = process.env.TF3_CASE ?? 'F011';
assert(/^F\d{3}$/.test(sourceCase));
const inventory = readJSON(resolve(root, `qa-results/toothfairy3/${sourceCase}-inventory.json`));
const manifest = readJSON(resolve(starting, 'public/models/manifest.json'));
const previous = incremental ? readJSON(resolve(qa, 'integration.json')) : null;
const candidates = incremental ? [...new Set(requested)] : inventory.pairedCandidates;
assert(candidates.every(tid => inventory.pairedCandidates.includes(tid) && (!incremental || manifest.replacement.pending.includes(tid))), 'Only pending teeth with a paired source can be added');
const kernel = await Module(); kernel.setup();
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const corePath = resolve(starting, 'public/models/core.glb');
const core = await io.read(corePath);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const coreBytes = readFileSync(resolve(baseline, 'public/models/core.glb'));
const atlas = await loader.parseAsync(coreBytes.buffer.slice(coreBytes.byteOffset, coreBytes.byteOffset + coreBytes.byteLength), '');
atlas.scene.updateMatrixWorld(true);
const atlasMeshes = new Map();
atlas.scene.traverse(node => { if (node.isMesh) atlasMeshes.set(node.name, node); });

function solidFor(primitive) {
  const mesh = new kernel.Mesh({ numProp: 3, vertProperties: Float32Array.from(primitive.getAttribute('POSITION').getArray()), triVerts: Uint32Array.from(primitive.getIndices().getArray()) });
  mesh.merge();
  const solid = new kernel.Manifold(mesh);
  assert.equal(solid.status(), 'NoError');
  assert(solid.volume() > 0 && !solid.isEmpty(), 'Empty or inverted source solid');
  return solid;
}

function compact(vertices, indices) {
  const map = new Map(), positions = [], output = [];
  for (const index of indices) {
    if (!map.has(index)) { map.set(index, map.size); positions.push(...vertices.subarray(index * 3, index * 3 + 3)); }
    output.push(map.get(index));
  }
  return { vertices: Float32Array.from(positions), indices: Uint32Array.from(output) };
}

function meshData(solid, budget) {
  assert.equal(solid.status(), 'NoError'); assert(solid.volume() > 0);
  const mesh = solid.getMesh();
  const vertices = new Float32Array(mesh.numVert * 3);
  for (let i = 0; i < mesh.numVert; i++) vertices.set(mesh.vertProperties.subarray(i * mesh.numProp, i * mesh.numProp + 3), i * 3);
  let indices = Uint32Array.from(mesh.triVerts);
  if (indices.length / 3 > budget) {
    [indices] = MeshoptSimplifier.simplify(indices, vertices, 3, budget * 3, 0.002, ['LockBorder']);
  }
  assert(indices.length / 3 <= budget, `Cannot meet ${budget}-triangle budget within the fixed 0.2% simplification error`);
  const result = compact(vertices, indices);
  const check = new kernel.Manifold(new kernel.Mesh({ numProp: 3, vertProperties: result.vertices, triVerts: result.indices }));
  assert.equal(check.status(), 'NoError', 'Simplification broke closed geometry');
  assert.equal(check.genus(), solid.genus(), 'Simplification changed canal or tissue topology');
  const before = solid.decompose(), after = check.decompose();
  assert.equal(after.length, before.length, 'Simplification discarded a component');
  before.forEach(s => s.delete()); after.forEach(s => s.delete());
  const volumeRatio = check.volume() / solid.volume();
  assert(volumeRatio > 0.97 && volumeRatio < 1.03, 'Simplification volume changed by more than 3%');
  result.metrics = { triangles: indices.length / 3, volumeRatioAfterSimplification: volumeRatio, genus: check.genus(), components: after.length };
  check.delete(); return result;
}

function simplifyThinLayer(solid, budget) {
  // Preserve the thin layer's topology rather than accepting the default decimator's collapse.
  const metrics = candidate => {
    const parts = candidate.decompose();
    try { return parts.map(p => p.genus()).sort((a,b) => a-b); }
    finally { parts.forEach(p => p.delete()); }
  };
  const topology = metrics(solid);
  for (const tolerance of [0.001, 0.002, 0.003, 0.005, 0.008, 0.012, 0.018, 0.025]) {
    const candidate = solid.simplify(tolerance);
    try {
      if (candidate.status() !== 'NoError' || candidate.numTri() > budget || JSON.stringify(metrics(candidate)) !== JSON.stringify(topology)) continue;
      const ratio = candidate.volume() / solid.volume();
      if (!(ratio > 0.97 && ratio < 1.03)) continue;
      const data = meshData(candidate, budget);
      data.metrics.volumeRatioAfterSimplification *= ratio;
      data.metrics.manifoldSimplifyMaxDisplacementMM = tolerance;
      return data;
    } finally { candidate.delete(); }
  }
  throw new Error('No topology-preserving thin-layer simplification met the triangle/volume limits');
}

function geometryBounds(vertices) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], vertices[i + k]); max[k] = Math.max(max[k], vertices[i + k]); }
  return [min, max];
}

function addMesh(doc, key, data, transform) {
  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  const vertices = data.vertices.slice(); const p = new THREE.Vector3();
  for (let i = 0; i < vertices.length; i += 3) { p.fromArray(vertices, i).applyMatrix4(transform); vertices.set(p.toArray(), i); }
  const positions = doc.createAccessor(`${key}-positions`).setType('VEC3').setArray(vertices).setBuffer(buffer);
  const indices = doc.createAccessor(`${key}-indices`).setType('SCALAR').setArray(data.indices).setBuffer(buffer);
  const mesh = doc.createMesh(key).addPrimitive(doc.createPrimitive().setAttribute('POSITION', positions).setIndices(indices));
  return { mesh, vertices, bounds: geometryBounds(vertices), triangles: data.indices.length / 3 };
}

function fingerprint(doc, exclude) {
  const records = [];
  for (const node of doc.getRoot().listNodes()) {
    if (exclude.has(node.getName()) || !node.getMesh()) continue;
    records.push({ name: node.getName(), matrix: node.getMatrix(), primitives: node.getMesh().listPrimitives().map(p => ({
      attributes: p.listSemantics().map(name => { const a = p.getAttribute(name), bytes = a.getArray(); return [name, a.getType(), a.getNormalized(), hash(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength))]; }),
      indices: hash(Buffer.from(p.getIndices().getArray().buffer, p.getIndices().getArray().byteOffset, p.getIndices().getArray().byteLength)),
    })) });
  }
  return hash(JSON.stringify(records.sort((a, b) => a.name.localeCompare(b.name))));
}

const added = [], failed = [];
const compiledAssets = new Map();
for (const tid of candidates) {
  const resources = [];
  try {
    const report = readJSON(resolve(source, `${tid}-metrics.json`));
    assert.equal(report.case, inventory.case);
    const variant = report.variants.recovered ? 'recovered' : 'smoother';
    const sourceFile = resolve(source, `${tid}-${variant}.glb`);
    assert(report.variants[variant].outer.passed && report.variants[variant].pulp.passed, 'Source smoothing checks failed');
    const doc = await io.read(sourceFile);
    const solids = new Map();
    for (const node of doc.getRoot().listNodes()) if (node.getMesh()) {
      const solid = solidFor(node.getMesh().listPrimitives()[0]); resources.push(solid); solids.set(node.getName().replace(`-${tid}`, ''), solid);
    }
    const keep = solid => { resources.push(solid); assert.equal(solid.status(), 'NoError'); return solid; };
    const sourceOuter = solids.get('outer'), originalPulp = solids.get('pulp'), crownField = solids.get('crown-inner'), rootField = solids.get('root-inner'), ligamentField = solids.get('pdl-outer');
    assert(sourceOuter, 'Missing validated shell');
    const connectedOuter = report.variants[variant].parameters.outer_method === 'connected-mesh';
    const fromData = data => keep(new kernel.Manifold(new kernel.Mesh({ numProp: 3, vertProperties: data.vertices, triVerts: data.indices })));
    const shellData = meshData(sourceOuter, connectedOuter ? 8000 : 20000);
    const outer = connectedOuter ? fromData(shellData) : sourceOuter;
    const inner = connectedOuter ? fromData(meshData(crownField, 3500)) : crownField;
    const rootInner = connectedOuter ? fromData(meshData(rootField, 4500)) : rootField;
    const ligament = connectedOuter ? fromData(meshData(ligamentField, 6500)) : ligamentField;
    assert(outer && originalPulp && inner && rootInner && solids.get('pdl-outer'), 'Missing calibrated envelopes');
    const pulpData = meshData(originalPulp, 14000);
    const pulp = keep(new kernel.Manifold(new kernel.Mesh({ numProp: 3, vertProperties: pulpData.vertices, triVerts: pulpData.indices })));
    const cej = report.estimatedPartitions.cervicalYMM, cut = report.estimatedPartitions.canalStartYMM;
    const [crown, rootPart] = outer.splitByPlane([0, 1, 0], cej); resources.push(crown, rootPart);
    // A 0.02 mm display overlap retains the original pulp union and prevents export-rounding seams.
    const [chamber, belowChamber] = pulp.splitByPlane([0, 1, 0], cut - 0.01);
    const [aboveCanals, canals] = pulp.splitByPlane([0, 1, 0], cut + 0.01); resources.push(chamber, belowChamber, aboveCanals, canals);
    const [aboveCrest, pdlRoot] = keep(ligament.subtract(outer)).splitByPlane([0, 1, 0], cej - 1.6); resources.push(aboveCrest, pdlRoot);
    const tissues = new Map([
      ['enamel', keep(keep(crown.subtract(inner)).subtract(pulp))],
      ['dentin-coronal', keep(keep(crown.intersect(inner)).subtract(pulp))],
      ['dentin-radicular', keep(keep(rootPart.intersect(rootInner)).subtract(pulp))],
      ['cementum', keep(keep(rootPart.subtract(rootInner)).subtract(pulp))],
      ['pdl', pdlRoot], ['pulp-chamber', chamber], ['canal-system', canals],
    ]);
    assert([...tissues.values()].every(s => s.volume() > 0 && s.status() === 'NoError'), 'Estimated display plane produced an empty layer');
    const pulpOutside = keep(pulp.subtract(outer)).volume();
    assert(pulpOutside < 0.05, `Pulp extends ${pulpOutside.toFixed(4)} mm³ beyond the smoothed tooth`);
    const mt = manifest.teeth[String(tid)], original = atlasMeshes.get(`tooth-${tid}`);
    const axis = new THREE.Vector3(...mt.frame.axis).normalize();
    const buccal = new THREE.Vector3(...mt.frame.buccal).addScaledVector(axis, -new THREE.Vector3(...mt.frame.buccal).dot(axis)).normalize();
    const z = buccal.clone().cross(axis).normalize();
    const origin = new THREE.Vector3(...mt.landmarks['cervical-line']);
    const originalPosition = original.geometry.getAttribute('position'), point = new THREE.Vector3(), atlasCrown = [];
    for (let i = 0; i < originalPosition.count; i++) {
      point.fromBufferAttribute(originalPosition, i).applyMatrix4(original.matrixWorld).sub(origin);
      if (point.dot(axis) > 0) atlasCrown.push(point.dot(z));
    }
    const sourceMesh = outer.getMesh(), sourceCrown = [];
    for (let i = 0; i < sourceMesh.numVert; i++) if (sourceMesh.vertProperties[i * sourceMesh.numProp + 1] > cej) sourceCrown.push(sourceMesh.vertProperties[i * sourceMesh.numProp + 2]);
    assert(atlasCrown.length > 10 && sourceCrown.length > 10);
    const range = array => array.reduce((a, value) => [Math.min(a[0], value), Math.max(a[1], value)], [Infinity, -Infinity]);
    const a = range(atlasCrown), b = range(sourceCrown), scaleCM = (a[1] - a[0]) / (b[1] - b[0]);
    assert(scaleCM > 0.04 && scaleCM < 0.2, `Unexpected uniform placement scale ${scaleCM}`);
    const transform = new THREE.Matrix4().makeBasis(buccal, axis, z).multiply(new THREE.Matrix4().makeScale(scaleCM, scaleCM, scaleCM))
      .multiply(new THREE.Matrix4().makeTranslation(0, -cej, 0));
    transform.setPosition(new THREE.Vector3().setFromMatrixPosition(transform).add(origin));
    const layers = new Map();
    for (const [name, solid] of tissues) {
      try { layers.set(name, meshData(solid, 16000)); }
      catch (error) {
        if (!name.startsWith('pulp-') && !name.startsWith('canal-')) {
          try { layers.set(name, simplifyThinLayer(solid, 16000)); continue; }
          catch (fallback) { throw new Error(`${tid}/${name}: ${fallback.message}; original error: ${error.message}`, { cause: fallback }); }
        }
        throw new Error(`${tid}/${name}: ${error.message}`, { cause: error });
      }
    }
    const output = new Document(), scene = output.createScene(); const layerRecords = {};
    for (const [name, data] of layers) {
      const key = `${name}-${tid}`, result = addMesh(output, key, data, transform);
      scene.addChild(output.createNode(key).setMesh(result.mesh)); layerRecords[key] = result;
    }
    await output.transform(weld(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene', quantizePosition: 16 }));
    const file = `teeth/tooth-${tid}.glb`, bytes = await io.writeBinary(output);
    compiledAssets.set(file, bytes);
    const shell = addMesh(core, `tooth-${tid}`, shellData, transform);
    const node = core.getRoot().listNodes().find(n => n.getName() === `tooth-${tid}`);
    assert(node, 'Original tooth shell missing'); node.setMesh(shell.mesh).setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
    for (const key of Object.keys(manifest.meshes)) if (key.endsWith(`-${tid}`) && manifest.meshes[key].file.startsWith('teeth/')) delete manifest.meshes[key];
    const sourceRef = `ToothFairy3 ${sourceCase} / labels ${tid}, ${tid + 100}`;
    manifest.meshes[`tooth-${tid}`] = { ...manifest.meshes[`tooth-${tid}`], bounds: shell.bounds, triangles: shell.triangles, provenance: 'derived', sourceRef };
    for (const [key, result] of Object.entries(layerRecords)) manifest.meshes[key] = {
      stage: 4, file, bounds: result.bounds, triangles: result.triangles,
      provenance: key.startsWith('canal-') || key.startsWith('pulp-') ? 'derived' : 'modeled', sourceRef,
    };
    mt.provenance = 'derived'; mt.roots = []; mt.surfaceFeatures = []; mt.landmarks = { 'cervical-line': origin.toArray() }; mt.layers = [...layers.keys()];
    mt.frame = { ...mt.frame, origin: origin.toArray(), axis: axis.toArray(), buccal: buccal.toArray(), mesial: new THREE.Vector3(...mt.frame.mesial).normalize().toArray() };
    mt.scan = { dataset: 'ToothFairy3', case: sourceCase, toothLabel: tid, pulpLabel: tid + 100, spacingMM: inventory.spacingMM,
      registration: 'uniform-similarity-to-original-atlas', uniformScale: scaleCM * 10, tissueBoundaries: 'estimated', canalPartition: 'estimated-plane-no-individual-canal-count', displayPartitionOverlapMM: 0.02 };
    const audit = { tooth: tid, sourceSha256: hash(readFileSync(sourceFile)), assetSha256: hash(bytes),
      sourceMetrics: report.variants[variant], placement: mt.scan, pulpOutsideSmoothedToothMM3: pulpOutside, shell: shellData.metrics, prepartitionPulp: pulpData.metrics,
      layers: Object.fromEntries([...layers].map(([name, data]) => [name, data.metrics])) };
    writeFileSync(resolve(qa, `${tid}.json`), JSON.stringify(audit, null, 2));
    added.push(tid); console.log(`Replaced ${tid}: matched outer/pulp, ${mt.layers.length} layers, uniform scale ${(scaleCM * 10).toFixed(3)}`);
  } catch (error) {
    failed.push({ tooth: tid, error: error.stack }); console.error(`NOT REPLACED ${tid}: ${error.message}`);
  } finally { resources.forEach(s => s.delete()); }
}
assert(added.length > 0, 'No validated replacements; no manifest will be published');
const changed = new Set(added.map(tid => `tooth-${tid}`));
const originalCore = await io.read(corePath);
const priorFingerprint = fingerprint(originalCore, changed);
assert.equal(fingerprint(core, changed), priorFingerprint, 'An unrelated core structure was modified');
const completed = [...new Set([...(previous?.completed ?? []), ...added])].sort((a,b) => a-b);
const replacedShells = new Set(completed.map(tid => `tooth-${tid}`));
const unchangedHash = fingerprint(await io.read(resolve(baseline, 'public/models/core.glb')), replacedShells);
assert.equal(fingerprint(core, replacedShells), unchangedHash, 'Non-replacement core geometry differs from the atlas');
await core.transform(prune());
const coreOutput = resolve(root, 'public/models/core.glb'); await io.write(coreOutput, core);
assert.equal(fingerprint(await io.read(coreOutput), changed), priorFingerprint, 'Core encoding altered prior or unrelated geometry');
const pending = Object.keys(manifest.teeth).map(Number).filter(tid => !completed.includes(tid));
if (!incremental) for (const tid of pending) copyFileSync(resolve(baseline, `public/models/teeth/tooth-${tid}.glb`), resolve(root, `public/models/teeth/tooth-${tid}.glb`));
for (const [file, bytes] of compiledAssets) writeFileSync(resolve(root, 'public/models', file), bytes);
const cases = [...new Set(completed.map(tid => manifest.teeth[String(tid)].scan.case))].sort();
manifest.replacement = { dataset: 'ToothFairy3', case: cases.join(', '), status: pending.length ? 'partial' : 'complete', completed, pending, license: 'CC BY-NC-SA 4.0',
  sourceURL: 'https://ditto.ing.unimore.it/toothfairy3/', noIndividualCanalCountInferred: true };
manifest.source = manifest.source.split('; validated paired ToothFairy3')[0] + `; validated paired ToothFairy3 ${cases.join(', ')} replacements, CC BY-NC-SA 4.0`;
for (const [file] of Object.entries(manifest.files)) manifest.files[file] = statSync(resolve(root, 'public/models', file)).size;
writeFileSync(resolve(root, 'public/models/manifest.json'), JSON.stringify(manifest));
const retainedFailures = previous?.failed.filter(record => !candidates.includes(record.tooth) && pending.includes(record.tooth)) ?? [];
writeFileSync(resolve(qa, 'integration.json'), JSON.stringify({ completed, pending, added, failed: [...retainedFailures, ...failed], unrelatedCoreGeometrySHA256: unchangedHash,
  note: 'Only validated candidates replaced; pending teeth retain original, explicitly labelled schematic models' }, null, 2));
console.log(JSON.stringify({ completed, pending, rejectedCandidates: failed.map(r => r.tooth) }, null, 2));
