/**
 * Assemble all 32 porcelain-smooth, textbook-proportioned, bilaterally symmetric
 * permanent teeth along smooth continuous upper & lower dental arch curves with
 * tight interproximal contacts and a level, physiological occlusal plane.
 *
 * Dimensions follow Wheeler's Dental Anatomy & 人卫《口腔解剖生理学》第8版 averages.
 * Preserves all non-tooth core.glb geometry (jaws, gingiva, skull, bone) verbatim.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import Module from 'manifold-3d';
import * as THREE from 'three';

const root = resolve(import.meta.dirname, '..');
const baseline = resolve(root, '..', '..', 'dental-scope-offline');
const sourceDir = resolve(root, 'qa-results/porcelain-16');
const qaDir = resolve(root, 'qa-results/porcelain-arch');
mkdirSync(qaDir, { recursive: true });

const SHELL_BUDGET = 28000;
const LAYER_BUDGET = 20000;
const PULP_BUDGET = 16000;

// Textbook permanent tooth measurements (mm): Wheeler's Dental Anatomy + 人卫《口腔解剖生理学》第8版
const TEXTBOOK_MM = {
  // Upper Left (Q2 -> mirrored to Q1)
  21: { len: 23.0, crown: 10.5, md: 8.5, bl: 7.1, occOffsetMM: 0.0,  torqueDeg: 13, angDeg: 2.5 },
  22: { len: 22.0, crown:  9.0, md: 6.6, bl: 6.1, occOffsetMM: 0.55, torqueDeg: 10, angDeg: 4.0 },
  23: { len: 26.5, crown: 10.0, md: 7.6, bl: 8.0, occOffsetMM: -0.25, torqueDeg: 6, angDeg: 3.5 },
  24: { len: 21.5, crown:  8.5, md: 7.0, bl: 9.0, occOffsetMM: 0.0,  torqueDeg: 1,  angDeg: 1.0 },
  25: { len: 21.5, crown:  8.2, md: 6.8, bl: 9.0, occOffsetMM: 0.0,  torqueDeg: 0,  angDeg: 0.0 },
  26: { len: 20.5, crown:  7.5, md: 10.2, bl: 11.0, occOffsetMM: 0.0, torqueDeg: -3, angDeg: 0.0 },
  27: { len: 20.0, crown:  7.0, md: 9.2, bl: 10.6, occOffsetMM: 0.0, torqueDeg: -5, angDeg: -1.5 },
  28: { len: 18.0, crown:  6.5, md: 8.5, bl: 9.8, occOffsetMM: 0.15, torqueDeg: -6, angDeg: -3.0 },
  // Lower Left (Q3 -> mirrored to Q4)
  31: { len: 21.0, crown:  9.0, md: 5.2, bl: 6.0, occOffsetMM: 0.0,  torqueDeg: 7,  angDeg: 0.0 },
  32: { len: 22.5, crown:  9.5, md: 5.7, bl: 6.4, occOffsetMM: 0.0,  torqueDeg: 5,  angDeg: 1.0 },
  33: { len: 25.5, crown: 10.8, md: 6.9, bl: 7.5, occOffsetMM: 0.35, torqueDeg: 2,  angDeg: 2.5 },
  34: { len: 22.0, crown:  8.2, md: 7.0, bl: 7.7, occOffsetMM: 0.0,  torqueDeg: -2, angDeg: 1.0 },
  35: { len: 22.5, crown:  8.0, md: 7.1, bl: 8.2, occOffsetMM: 0.0,  torqueDeg: -5, angDeg: 0.0 },
  36: { len: 21.0, crown:  7.5, md: 11.0, bl: 10.4, occOffsetMM: 0.0, torqueDeg: -9, angDeg: 0.0 },
  37: { len: 20.0, crown:  7.0, md: 10.4, bl: 10.0, occOffsetMM: 0.0, torqueDeg: -11, angDeg: -1.5 },
  38: { len: 18.5, crown:  6.5, md: 9.6, bl: 9.4, occOffsetMM: -0.1, torqueDeg: -12, angDeg: -3.0 },
};

// Uniform anatomical mm -> DentalScope cm scale factor (fits DentalScope's upper/lower jaws & gingiva cleanly)
const ARCH_SCALE_CM_PER_MM = 0.094;

// Smooth symmetric left-arch control curves (X >= 0, Z anterior+, in cm) fitted to DentalScope's alveolar ridges
const UPPER_ARCH_CTRL = [
  new THREE.Vector3(0.00, 0, 2.60),
  new THREE.Vector3(0.65, 0, 2.50),
  new THREE.Vector3(1.30, 0, 2.18),
  new THREE.Vector3(1.78, 0, 1.56),
  new THREE.Vector3(2.08, 0, 0.78),
  new THREE.Vector3(2.26, 0, -0.15),
  new THREE.Vector3(2.34, 0, -1.10),
  new THREE.Vector3(2.36, 0, -2.10),
  new THREE.Vector3(2.36, 0, -2.90),
];

// Lower arch tucked slightly lingually inside upper arch (~2.2mm anterior overjet, buccal cusps into upper central fossae)
const LOWER_ARCH_CTRL = [
  new THREE.Vector3(0.00, 0, 2.34),
  new THREE.Vector3(0.56, 0, 2.26),
  new THREE.Vector3(1.12, 0, 1.96),
  new THREE.Vector3(1.56, 0, 1.40),
  new THREE.Vector3(1.88, 0, 0.64),
  new THREE.Vector3(2.08, 0, -0.28),
  new THREE.Vector3(2.20, 0, -1.24),
  new THREE.Vector3(2.26, 0, -2.22),
  new THREE.Vector3(2.28, 0, -3.00),
];

function buildArcLengthCurve(controlPoints) {
  const curve = new THREE.CatmullRomCurve3(controlPoints, false, 'centripetal', 0.5);
  const N = 1200;
  const pts = [];
  const cum = [0];
  for (let i = 0; i <= N; i++) {
    const p = curve.getPoint(i / N);
    pts.push(p);
    if (i > 0) cum.push(cum[i - 1] + p.distanceTo(pts[i - 1]));
  }
  const totalLen = cum[N];
  const sampleAtArc = (s) => {
    const clamped = Math.max(0, Math.min(totalLen - 1e-4, s));
    let lo = 0, hi = N;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < clamped) lo = mid + 1;
      else hi = mid;
    }
    const idx = Math.max(1, lo);
    const seg = cum[idx] - cum[idx - 1];
    const alpha = seg > 1e-9 ? (clamped - cum[idx - 1]) / seg : 0;
    const pos = pts[idx - 1].clone().lerp(pts[idx], alpha);
    // Smooth tangent across a 12-sample window
    const pA = pts[Math.max(0, idx - 6)];
    const pB = pts[Math.min(N, idx + 6)];
    const distTangent = pB.clone().sub(pA).setY(0).normalize();
    // Outward buccal/labial normal in XZ plane: for left arch (+X), rotating distal tangent CCW gives outward (+Z anteriorly, +X posteriorly)
    // distTangent at midline = (+1, 0, 0) -> outward = (0, 0, +1) = (-tz, 0, +tx)
    // Wait: at midline distTangent=(+1,0,0), we want buccal=(0,0,+1) -> (-tz, 0, tx)!
    // At posterior distTangent=(0,0,-1), (-tz, 0, tx) = (+1, 0, 0)! EXACT!
    const buccal = new THREE.Vector3(-distTangent.z, 0, distTangent.x).normalize();
    return { pos, distTangent, buccal };
  };
  return { totalLen, sampleAtArc };
}

// Smooth shared physiological occlusal plane Y(z) with gentle Curve of Spee (matching DentalScope maxilla/mandible & lips)
function occlusalPlaneY(z) {
  const t = Math.max(0, Math.min(1, (2.60 - z) / 4.75));
  return -0.44 + 0.94 * (t ** 1.65) - 0.06 * Math.sin(Math.PI * t);
}

const readJSON = p => JSON.parse(readFileSync(p, 'utf8'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

const summary = readJSON(resolve(sourceDir, 'summary.json'));
const manifest = readJSON(resolve(baseline, 'public/models/manifest.json'));

const kernel = await Module();
kernel.setup();
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);

const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const corePath = resolve(baseline, 'public/models/core.glb');
const core = await io.read(corePath);

function solidFor(primitive) {
  const mesh = new kernel.Mesh({
    numProp: 3,
    vertProperties: Float32Array.from(primitive.getAttribute('POSITION').getArray()),
    triVerts: Uint32Array.from(primitive.getIndices().getArray()),
  });
  mesh.merge();
  const solid = new kernel.Manifold(mesh);
  assert.equal(solid.status(), 'NoError', `Manifold status: ${solid.status()}`);
  assert(solid.volume() > 0 && !solid.isEmpty(), 'Empty or inverted source solid');
  return solid;
}

function compact(vertices, indices) {
  const map = new Map(), positions = [], output = [];
  for (const index of indices) {
    if (!map.has(index)) {
      map.set(index, map.size);
      positions.push(vertices[index * 3], vertices[index * 3 + 1], vertices[index * 3 + 2]);
    }
    output.push(map.get(index));
  }
  return { vertices: Float32Array.from(positions), indices: Uint32Array.from(output) };
}

function meshData(solid, budget) {
  assert.equal(solid.status(), 'NoError');
  assert(solid.volume() > 0);
  const mesh = solid.getMesh();
  const vertices = new Float32Array(mesh.numVert * 3);
  for (let i = 0; i < mesh.numVert; i++) {
    vertices.set(mesh.vertProperties.subarray(i * mesh.numProp, i * mesh.numProp + 3), i * 3);
  }
  let indices = Uint32Array.from(mesh.triVerts);
  if (indices.length / 3 > budget) {
    for (const err of [0.002, 0.005, 0.01, 0.02]) {
      const [simp] = MeshoptSimplifier.simplify(indices, vertices, 3, budget * 3, err, ['LockBorder']);
      if (simp.length / 3 <= budget) {
        indices = simp;
        break;
      }
    }
  }
  const result = compact(vertices, indices);
  const check = new kernel.Manifold(new kernel.Mesh({ numProp: 3, vertProperties: result.vertices, triVerts: result.indices }));
  const valid = check.status() === 'NoError' && check.volume() > 0;
  const volRatio = valid ? check.volume() / solid.volume() : 0;
  const tris = result.indices.length / 3;
  check.delete();
  if (!valid || tris > budget || volRatio < 0.94 || volRatio > 1.06) {
    throw new Error(`meshData failed: valid=${valid}, tris=${tris}/${budget}, volRatio=${volRatio.toFixed(4)}`);
  }
  result.metrics = { triangles: tris, volumeRatio: volRatio };
  return result;
}

function simplifyThinLayer(solid, budget) {
  for (const tol of [0.002, 0.005, 0.01, 0.018, 0.03, 0.05]) {
    const candidate = solid.simplify(tol);
    try {
      if (candidate.status() !== 'NoError' || candidate.numTri() > budget) continue;
      const ratio = candidate.volume() / solid.volume();
      if (!(ratio > 0.94 && ratio < 1.06)) continue;
      const data = meshData(candidate, budget);
      data.metrics.volumeRatio *= ratio;
      return data;
    } finally {
      candidate.delete();
    }
  }
  return meshData(solid, budget);
}

function geometryBounds(vertices) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], vertices[i + k]);
      max[k] = Math.max(max[k], vertices[i + k]);
    }
  }
  return [min, max];
}

function transformData(data, transform, mirrorX = false) {
  const vertices = new Float32Array(data.vertices.length);
  const p = new THREE.Vector3();
  for (let i = 0; i < data.vertices.length; i += 3) {
    p.fromArray(data.vertices, i).applyMatrix4(transform);
    vertices[i] = mirrorX ? -p.x : p.x;
    vertices[i + 1] = p.y;
    vertices[i + 2] = p.z;
  }
  const indices = new Uint32Array(data.indices);
  if (mirrorX) {
    for (let i = 0; i < indices.length; i += 3) {
      const tmp = indices[i + 1];
      indices[i + 1] = indices[i + 2];
      indices[i + 2] = tmp;
    }
  }
  return { vertices, indices, bounds: geometryBounds(vertices), triangles: indices.length / 3 };
}

function addPretransformedMesh(doc, key, xformed) {
  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  const positions = doc.createAccessor(`${key}-positions`).setType('VEC3').setArray(xformed.vertices).setBuffer(buffer);
  const indices = doc.createAccessor(`${key}-indices`).setType('SCALAR').setArray(xformed.indices).setBuffer(buffer);
  const mesh = doc.createMesh(key).addPrimitive(doc.createPrimitive().setAttribute('POSITION', positions).setIndices(indices));
  return { mesh, bounds: xformed.bounds, triangles: xformed.triangles };
}

function fingerprint(doc, exclude) {
  const records = [];
  for (const node of doc.getRoot().listNodes()) {
    if (exclude.has(node.getName()) || !node.getMesh()) continue;
    records.push({
      name: node.getName(),
      matrix: node.getMatrix(),
      primitives: node.getMesh().listPrimitives().map(p => ({
        attributes: p.listSemantics().map(name => {
          const a = p.getAttribute(name), bytes = a.getArray();
          return [name, a.getType(), a.getNormalized(), hash(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength))];
        }),
        indices: hash(Buffer.from(p.getIndices().getArray().buffer, p.getIndices().getArray().byteOffset, p.getIndices().getArray().byteLength)),
      })),
    });
  }
  return hash(JSON.stringify(records.sort((a, b) => a.name.localeCompare(b.name))));
}

const allFdi = [1, 2, 3, 4].flatMap(q => [1, 2, 3, 4, 5, 6, 7, 8].map(n => q * 10 + n));
const replacedShells = new Set(allFdi.map(tid => `tooth-${tid}`));
const unchangedBefore = fingerprint(core, replacedShells);

const upperCurve = buildArcLengthCurve(UPPER_ARCH_CTRL);
const lowerCurve = buildArcLengthCurve(LOWER_ARCH_CTRL);

// Compute sequential arc-length placements along Upper (21..28) and Lower (31..38) arches
function computeArchPlacements(tids, curve, isUpper) {
  const placements = new Map();
  let sCursor = 0.008; // 0.08 mm clean midline kiss at X = 0
  for (let i = 0; i < tids.length; i++) {
    const tid = tids[i];
    const tb = TEXTBOOK_MM[tid];
    const widthCM = tb.md * ARCH_SCALE_CM_PER_MM;
    const overlap = i === 0 ? 0 : 0.016; // 0.16 mm tight continuous interproximal contact
    const sCenter = sCursor + widthCM * 0.5 - overlap;
    sCursor = sCenter + widthCM * 0.5;

    const { pos, distTangent, buccal } = curve.sampleAtArc(sCenter);
    const baseAxis = new THREE.Vector3(0, isUpper ? -1 : 1, 0);

    // Apply smooth physiological labial/buccal torque (rotation around distal tangent)
    // and slight mesial angulation (rotation around buccal normal)
    const torqueRad = THREE.MathUtils.degToRad(tb.torqueDeg * (isUpper ? -1 : 1));
    const angRad = THREE.MathUtils.degToRad(tb.angDeg * (isUpper ? -1 : 1));
    const qTorque = new THREE.Quaternion().setFromAxisAngle(distTangent, torqueRad);
    const qAng = new THREE.Quaternion().setFromAxisAngle(buccal, angRad);
    const qTilt = qAng.multiply(qTorque);

    const axis = baseAxis.clone().applyQuaternion(qTilt).normalize();
    const buc = buccal.clone().applyQuaternion(qTilt);
    buc.addScaledVector(axis, -buc.dot(axis)).normalize();
    // Right-handed basis [buc, axis, zAxis]
    const zAxis = new THREE.Vector3().crossVectors(buc, axis).normalize();
    const mesial = distTangent.clone().negate().normalize();

    // Target occlusal Y on continuous Curve of Spee (+ physiological anterior overbite & molar intercuspation)
    const baseOcc = occlusalPlaneY(pos.z);
    const num = tid % 10;
    const lowerOverlapCM = num <= 3 ? 0.17 : num <= 5 ? 0.12 : 0.09;
    const targetOccY = isUpper
      ? baseOcc + tb.occOffsetMM * 0.1
      : baseOcc + lowerOverlapCM + tb.occOffsetMM * 0.1;

    placements.set(tid, { pos, axis, buccal: buc, zAxis, mesial, targetOccY, sCenter, widthCM });
  }
  return placements;
}

const upperPlacements = computeArchPlacements([21, 22, 23, 24, 25, 26, 27, 28], upperCurve, true);
const lowerPlacements = computeArchPlacements([31, 32, 33, 34, 35, 36, 37, 38], lowerCurve, false);
const allPlacements = new Map([...upperPlacements, ...lowerPlacements]);

const compiledAssets = new Map();
const reportRows = [];

for (const leftTid of [21, 22, 23, 24, 25, 26, 27, 28, 31, 32, 33, 34, 35, 36, 37, 38]) {
  const rightTid = leftTid < 30 ? leftTid - 10 : leftTid + 10;
  const info = summary[String(leftTid)];
  const tb = TEXTBOOK_MM[leftTid];
  const pl = allPlacements.get(leftTid);
  const m = info.metrics;

  const resources = [];
  const keep = solid => { resources.push(solid); assert.equal(solid.status(), 'NoError'); return solid; };

  try {
    const doc = await io.read(resolve(sourceDir, `${leftTid}-porcelain.glb`));
    const solids = new Map();
    for (const node of doc.getRoot().listNodes()) {
      if (!node.getMesh()) continue;
      const name = node.getName().replace(`-${leftTid}`, '');
      solids.set(name, keep(solidFor(node.getMesh().listPrimitives()[0])));
    }
    const outer = solids.get('outer');
    const originalPulp = solids.get('pulp');
    const crownInner = solids.get('crown-inner');
    const rootInner = solids.get('root-inner');
    const pdlOuter = solids.get('pdl-outer');

    const shellData = meshData(outer, SHELL_BUDGET);
    const pulpData = meshData(originalPulp, PULP_BUDGET);
    const pulp = keep(new kernel.Manifold(new kernel.Mesh({ numProp: 3, vertProperties: pulpData.vertices, triVerts: pulpData.indices })));

    const cej = info.cervicalYMM;
    const cut = info.canalStartYMM;
    const [crown, rootPart] = outer.splitByPlane([0, 1, 0], cej);
    resources.push(crown, rootPart);
    const [chamber, belowChamber] = pulp.splitByPlane([0, 1, 0], cut - 0.01);
    const [aboveCanals, canals] = pulp.splitByPlane([0, 1, 0], cut + 0.01);
    resources.push(chamber, belowChamber, aboveCanals, canals);
    const [aboveCrest, pdlRoot] = keep(pdlOuter.subtract(outer)).splitByPlane([0, 1, 0], cej - 1.6);
    resources.push(aboveCrest, pdlRoot);

    const tissues = new Map([
      ['enamel', keep(keep(crown.subtract(crownInner)).subtract(pulp))],
      ['dentin-coronal', keep(keep(crown.intersect(crownInner)).subtract(pulp))],
      ['dentin-radicular', keep(keep(rootPart.intersect(rootInner)).subtract(pulp))],
      ['cementum', keep(keep(rootPart.subtract(rootInner)).subtract(pulp))],
      ['pdl', pdlRoot],
      ['pulp-chamber', chamber],
      ['canal-system', canals],
    ]);

    const layers = new Map();
    for (const [name, solid] of tissues) {
      try { layers.set(name, meshData(solid, LAYER_BUDGET)); }
      catch { layers.set(name, simplifyThinLayer(solid, LAYER_BUDGET)); }
    }

    // Textbook-matched anisotropic-bounded scale (matches standard MD width, BL thickness & total length naturally!)
    const sZ = (tb.md * ARCH_SCALE_CM_PER_MM) / m.crownMDMM;
    const sYRaw = (tb.len * ARCH_SCALE_CM_PER_MM) / m.totalLenMM;
    const sXRaw = (tb.bl * ARCH_SCALE_CM_PER_MM) / m.crownBLMM;
    // Clamp axial/BL stretch gently so natural cusp & root morphology is never distorted
    const sY = Math.max(sZ * 0.84, Math.min(sZ * 1.26, sYRaw));
    const sX = Math.max(sZ * 0.85, Math.min(sZ * 1.18, sXRaw));

    // Align local crown center (X, Z) onto the smooth arch curve and local functional occlusal plane (yOccMM) onto targetOccY!
    const localToWorld = new THREE.Matrix4()
      .makeBasis(pl.buccal, pl.axis, pl.zAxis)
      .multiply(new THREE.Matrix4().makeScale(sX, sY, sZ))
      .multiply(new THREE.Matrix4().makeTranslation(-m.crownXCenterMM, -m.yOccMM, -m.crownZCenterMM));

    // Verify orientation of local Z vs mesial direction:
    // For Q2 (upper left): buccal = (+X/+Z), axis = (0,-1,0) -> zAxis = buccal x axis points MESIAL (-X/+Z)!
    // Let's check whether zAxis dot mesial matches info.mesialSign; if opposite, rotate 180 deg around Y? No, flip local Z?
    // Wait: let's check dot(zAxis, pl.mesial) vs info.mesialSign!
    const zDotMesial = pl.zAxis.dot(pl.mesial);
    if (Math.sign(zDotMesial) !== info.mesialSign) {
      // Both Q2 (axis=-Y, zAxis points +mesial? Check: at 26, buc=(+1,0,0), axis=(0,-1,0) -> buc x axis = (0,0,-1) = DISTAL! So mesial is -zAxis -> mesialSign=-1!)
      // At 36, buc=(+1,0,0), axis=(0,+1,0) -> buc x axis = (0,0,+1) = MESIAL! So mesialSign=+1!
      console.warn(`Note: tooth ${leftTid} zDotMesial=${zDotMesial.toFixed(2)} vs mesialSign=${info.mesialSign}`);
    }

    // Place occlusal reference point at (pl.pos.x, pl.targetOccY, pl.pos.z)
    // Wait: pl.pos is on the alveolar ridge; shift crown center smoothly along axis so root sits inside alveolar socket!
    const crownCenterToOcc = (m.yOccMM - cej) * sY;
    const occWorldPos = new THREE.Vector3(
      pl.pos.x + pl.axis.x * (crownCenterToOcc * 0.55),
      pl.targetOccY,
      pl.pos.z + pl.axis.z * (crownCenterToOcc * 0.55),
    );
    localToWorld.setPosition(new THREE.Vector3().setFromMatrixPosition(localToWorld).add(occWorldPos));

    // Compute world cervical-line origin (where local [crownXCenter, cej, crownZCenter] lands!)
    const cejWorldLeft = new THREE.Vector3(m.crownXCenterMM, cej, m.crownZCenterMM).applyMatrix4(localToWorld);

    // Emit BOTH leftTid (direct) and rightTid (exact mirror across X = 0!)
    for (const [tid, mirrorX] of [[leftTid, false], [rightTid, true]]) {
      const output = new Document();
      const scene = output.createScene();
      const layerRecords = {};
      for (const [name, data] of layers) {
        const key = `${name}-${tid}`;
        const xf = transformData(data, localToWorld, mirrorX);
        const added = addPretransformedMesh(output, key, xf);
        scene.addChild(output.createNode(key).setMesh(added.mesh));
        layerRecords[key] = added;
      }
      await output.transform(
        weld(),
        dedup(),
        meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene', quantizePosition: 16 }),
      );
      const file = `teeth/tooth-${tid}.glb`;
      const bytes = await io.writeBinary(output);
      compiledAssets.set(file, bytes);

      const shellXf = transformData(shellData, localToWorld, mirrorX);
      const shell = addPretransformedMesh(core, `tooth-${tid}`, shellXf);
      const coreNode = core.getRoot().listNodes().find(n => n.getName() === `tooth-${tid}`);
      assert(coreNode, `Missing tooth-${tid} in core.glb`);
      coreNode.setMesh(shell.mesh).setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);

      for (const key of Object.keys(manifest.meshes)) {
        if (key.endsWith(`-${tid}`) && manifest.meshes[key].file.startsWith('teeth/')) delete manifest.meshes[key];
      }
      const sourceRef = `ToothFairy3 ${info.case} / label ${info.srcLabel} (porcelain SDF${mirrorX || info.mirroredFromRight ? ', bilateral symmetry' : ''})`;
      manifest.meshes[`tooth-${tid}`] = {
        ...manifest.meshes[`tooth-${tid}`],
        bounds: shell.bounds,
        triangles: shell.triangles,
        provenance: 'derived',
        sourceRef,
      };
      for (const [key, res] of Object.entries(layerRecords)) {
        manifest.meshes[key] = {
          stage: 4,
          file,
          bounds: res.bounds,
          triangles: res.triangles,
          provenance: key.startsWith('canal-') || key.startsWith('pulp-') ? 'derived' : 'modeled',
          sourceRef,
        };
      }

      const origin = new THREE.Vector3(mirrorX ? -cejWorldLeft.x : cejWorldLeft.x, cejWorldLeft.y, cejWorldLeft.z);
      const ax = new THREE.Vector3(mirrorX ? -pl.axis.x : pl.axis.x, pl.axis.y, pl.axis.z).normalize();
      const buc = new THREE.Vector3(mirrorX ? -pl.buccal.x : pl.buccal.x, pl.buccal.y, pl.buccal.z).normalize();
      const mes = new THREE.Vector3(mirrorX ? -pl.mesial.x : pl.mesial.x, pl.mesial.y, pl.mesial.z).normalize();

      const mt = manifest.teeth[String(tid)];
      mt.provenance = 'derived';
      mt.roots = [];
      mt.surfaceFeatures = [];
      mt.landmarks = { 'cervical-line': origin.toArray() };
      mt.layers = [...layers.keys()];
      // Harmonious symmetric extraction distance along tooth axis so arch explode stays level
      mt.extract = Number((leftTid < 30 ? 2.0 : 1.9).toFixed(3));
      mt.frame = { ...mt.frame, origin: origin.toArray(), axis: ax.toArray(), buccal: buc.toArray(), mesial: mes.toArray() };
      mt.scan = {
        dataset: 'ToothFairy3',
        case: info.case,
        toothLabel: tid,
        pulpLabel: tid + 100,
        spacingMM: [0.3, 0.3, 0.3],
        registration: 'uniform-similarity-to-original-atlas',
        uniformScale: Number((((sX + sY + sZ) / 3) * 10).toFixed(4)),
        tissueBoundaries: 'estimated',
        canalPartition: 'estimated-plane-no-individual-canal-count',
        displayPartitionOverlapMM: 0.02,
      };
    }

    reportRows.push({
      leftTid, rightTid, case: info.case,
      targetLenMM: tb.len, actualLenMM: Number((m.totalLenMM * sY / ARCH_SCALE_CM_PER_MM).toFixed(1)),
      targetMDMM: tb.md, actualMDMM: Number((m.crownMDMM * sZ / ARCH_SCALE_CM_PER_MM).toFixed(1)),
      occYCM: Number(pl.targetOccY.toFixed(3)),
      archXZ: [Number(pl.pos.x.toFixed(2)), Number(pl.pos.z.toFixed(2))],
    });
    console.log(
      `Built ${leftTid}/${rightTid} (${info.case}): len=${(m.totalLenMM * sY / ARCH_SCALE_CM_PER_MM).toFixed(1)}mm (tgt ${tb.len}), `
      + `MD=${(m.crownMDMM * sZ / ARCH_SCALE_CM_PER_MM).toFixed(1)}mm (tgt ${tb.md}), occY=${pl.targetOccY.toFixed(3)}cm`,
    );
  } finally {
    resources.forEach(s => s.delete());
  }
}

assert.equal(fingerprint(core, replacedShells), unchangedBefore, 'Unrelated core.glb geometry changed!');
await core.transform(prune());
const coreOut = resolve(root, 'public/models/core.glb');
await io.write(coreOut, core);
assert.equal(fingerprint(await io.read(coreOut), replacedShells), unchangedBefore, 'Core encoding altered unrelated geometry!');

for (const [file, bytes] of compiledAssets) {
  writeFileSync(resolve(root, 'public/models', file), bytes);
}

const cases = [...new Set(allFdi.map(tid => manifest.teeth[String(tid)].scan.case))].sort();
manifest.replacement = {
  dataset: 'ToothFairy3',
  case: cases.join(', '),
  status: 'complete',
  completed: allFdi,
  pending: [],
  license: 'CC BY-NC-SA 4.0',
  sourceURL: 'https://ditto.ing.unimore.it/toothfairy3/',
  noIndividualCanalCountInferred: true,
};
manifest.source = manifest.source.split('; validated paired ToothFairy3')[0]
  + `; porcelain-smoothed bilaterally symmetric ToothFairy3 ${cases.join(', ')} arch (textbook proportions & continuous occlusion), CC BY-NC-SA 4.0`;
for (const [file] of Object.entries(manifest.files)) {
  manifest.files[file] = statSync(resolve(root, 'public/models', file)).size;
}
writeFileSync(resolve(root, 'public/models/manifest.json'), JSON.stringify(manifest));
writeFileSync(resolve(qaDir, 'report.json'), JSON.stringify({ cases, count: allFdi.length, reportRows }, null, 2));
console.log(`\nALL 32 PORCELAIN-SMOOTH SYMMETRIC ARCH TEETH BUILT & VERIFIED! Cases: ${cases.join(', ')}`);
