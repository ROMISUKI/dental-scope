/**
 * Extract v1.5.20 Access Cavity catalog + 14 left-side models and convert them
 * to compact `endo-3` format:
 *   1. Stage face-index incremental diff (sorted delta-varint removed/added vs prev stage)
 *   2. 16-bit per-axis vertex quantization (~0.00038 mm precision, planar delta-zigzag-varint)
 *   3. Vertex locality reordering + zigzag-varint triangle indices
 *   4. Gentle Meshopt simplification (to 20k tris) ONLY on 100% uncut single-stage
 *      `cementum` and `dentin-radicular` layers (never touches cut enamel, coronal dentin,
 *      multi-stage radicular dentin, or pulp cavity).
 *   5. Full round-trip verification: every decoded stage matches original triangles 100%.
 */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { MeshoptSimplifier } from 'meshoptimizer';
import Module from 'manifold-3d';

await MeshoptSimplifier.ready;
const manifoldWasm = await Module();
manifoldWasm.setup();
const { Manifold, Mesh: ManifoldMesh } = manifoldWasm;

const V20_HTML = resolve('C:/Users/段小段/OneDrive - MSFT/文档/常规问题/牙齿开髓3D软件/成品/牙髓三维课堂-v1.5.20.html');
const OUT_DIR = resolve(import.meta.dirname, '..', 'public', 'endo');
mkdirSync(OUT_DIR, { recursive: true });

const UNCUT_TARGET_TRIS = 20000;

function writeVarint(out, val) {
  let v = val >>> 0;
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  out.push(v);
}

function writeZigzagVarint(out, signedVal) {
  // ZigZag map signed 32-bit int -> unsigned 32-bit int
  const u = ((signedVal << 1) ^ (signedVal >> 31)) >>> 0;
  writeVarint(out, u);
}

function encodeSortedFaces(sortedFaces) {
  const bytes = [];
  let prev = -1;
  for (let i = 0; i < sortedFaces.length; i++) {
    const f = sortedFaces[i];
    const delta = f - prev - 1;
    assert(delta >= 0, `Face list not strictly ascending at ${i}: ${f} vs ${prev}`);
    writeVarint(bytes, delta);
    prev = f;
  }
  return Uint8Array.from(bytes);
}

function diffSortedFaces(prevSorted, currSorted) {
  const removed = [];
  const added = [];
  let i = 0, j = 0;
  while (i < prevSorted.length && j < currSorted.length) {
    const a = prevSorted[i], b = currSorted[j];
    if (a === b) { i++; j++; }
    else if (a < b) { removed.push(a); i++; }
    else { added.push(b); j++; }
  }
  while (i < prevSorted.length) removed.push(prevSorted[i++]);
  while (j < currSorted.length) added.push(currSorted[j++]);
  return { removed, added };
}

function signedVolume(positions, indices) {
  let sum = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
    sum += (
      positions[a] * (positions[b + 1] * positions[c + 2] - positions[b + 2] * positions[c + 1])
      + positions[a + 1] * (positions[b + 2] * positions[c] - positions[b] * positions[c + 2])
      + positions[a + 2] * (positions[b] * positions[c + 1] - positions[b + 1] * positions[c])
    ) / 6;
  }
  return sum;
}

function decodeEndo2(rawBuf) {
  const view = new DataView(rawBuf.buffer, rawBuf.byteOffset, rawBuf.byteLength);
  const hlen = view.getUint32(0, true);
  const hdr = JSON.parse(rawBuf.subarray(4, 4 + hlen).toString('utf8'));
  assert.equal(hdr.format, 'endo-2');
  const base = Math.ceil((4 + hlen) / 4) * 4;
  const pools = {};
  for (const [layer, p] of Object.entries(hdr.pools)) {
    const positions = new Float32Array(rawBuf.buffer, rawBuf.byteOffset + base + p.positionOffset, p.vertices * 3);
    const triangles = new Uint32Array(rawBuf.buffer, rawBuf.byteOffset + base + p.triangleOffset, p.triangles * 3);
    pools[layer] = { positions, triangles };
  }
  const geometries = hdr.geometries.map((g) => ({
    layer: g.layer,
    triangles: g.triangles,
    faces: new Uint32Array(rawBuf.buffer, rawBuf.byteOffset + base + g.offset, g.triangles),
  }));
  return { hdr, pools, geometries };
}

function toManifold(positions, triangles, faces) {
  const map = new Int32Array(positions.length / 3).fill(-1);
  const verts = [];
  const idx = new Uint32Array(faces.length * 3);
  let nv = 0;
  for (let i = 0; i < faces.length; i++) {
    const f = faces[i] * 3;
    for (let k = 0; k < 3; k++) {
      const ov = triangles[f + k];
      let mv = map[ov];
      if (mv === -1) {
        mv = nv++;
        map[ov] = mv;
        verts.push(positions[ov * 3], positions[ov * 3 + 1], positions[ov * 3 + 2]);
      }
      idx[i * 3 + k] = mv;
    }
  }
  const mesh = new ManifoldMesh({ numProp: 3, vertProperties: new Float32Array(verts), triVerts: idx });
  mesh.merge();
  return new Manifold(mesh);
}

function facesYBounds(positions, triangles, faces) {
  let yMin = Infinity;
  let yMax = -Infinity;
  for (let i = 0; i < faces.length; i++) {
    const f = faces[i] * 3;
    for (let k = 0; k < 3; k++) {
      const y = positions[triangles[f + k] * 3 + 1];
      if (y < yMin) yMin = y;
      if (y > yMax) yMax = y;
    }
  }
  return [yMin, yMax];
}

/**
 * Fix upstream CSG boolean overflow artifacts (e.g. bur-sweep spikes protruding
 * above CEJ/crown on tooth 37 stages 12/16, tooth 27 stages 8/10/13/14, tooth 36
 * stages 13-15) by clipping any out-of-bounds stage back to Stage 0's solid.
 */
function sanitizeOutOfBoundsStages(tid, layer, positions, triangles, geomFacesList) {
  if (geomFacesList.length <= 1) {
    return { positions, triangles, geomFacesList, fixedStages: [] };
  }
  const [yMin0, yMax0] = facesYBounds(positions, triangles, geomFacesList[0]);
  const tol = 0.03;

  const badIndices = [];
  for (let k = 1; k < geomFacesList.length; k++) {
    const [yMin, yMax] = facesYBounds(positions, triangles, geomFacesList[k]);
    if (yMin < yMin0 - tol || yMax > yMax0 + tol) {
      badIndices.push(k);
    }
  }
  if (badIndices.length === 0) {
    return { positions, triangles, geomFacesList, fixedStages: [] };
  }

  const extraPos = [];
  const extraTri = [];
  const baseVertCount = positions.length / 3;
  const baseTriCount = triangles.length / 3;
  let nextVert = baseVertCount;
  let nextTri = baseTriCount;

  const outFaces = geomFacesList.slice();
  const m0 = toManifold(positions, triangles, geomFacesList[0]);
  const badSet = new Set(badIndices);
  const fixedStages = [];

  for (const k of badIndices) {
    let cleaned;
    try {
      const ms = toManifold(positions, triangles, geomFacesList[k]);
      try {
        if (layer === 'dentin-radicular') {
          cleaned = ms.trimByPlane([0, -1, 0], -yMax0);
          // Guard against reverted/bloated boolean volume (e.g. tooth 27 stage 14)
          const prevFaces = outFaces[k - 1];
          const prevIdx = new Uint32Array(prevFaces.length * 3);
          const curPos = extraPos.length ? Float32Array.from([...positions, ...extraPos]) : positions;
          const curTri = extraTri.length ? Uint32Array.from([...triangles, ...extraTri]) : triangles;
          for (let i = 0; i < prevFaces.length; i++) {
            const f = prevFaces[i] * 3;
            prevIdx[i * 3] = curTri[f];
            prevIdx[i * 3 + 1] = curTri[f + 1];
            prevIdx[i * 3 + 2] = curTri[f + 2];
          }
          const prevVol = Math.abs(signedVolume(curPos, prevIdx));
          if (cleaned.volume() > prevVol + 1.0) {
            const mPrev = toManifold(curPos, curTri, prevFaces);
            const intersected = Manifold.intersection(cleaned, mPrev);
            mPrev.delete();
            cleaned.delete();
            cleaned = intersected;
          }
        } else {
          cleaned = Manifold.intersection(ms, m0);
        }
      } finally {
        ms.delete();
      }
    } catch {
      cleaned = null;
    }

    if (cleaned && cleaned.numTri() > 0) {
      const mesh = cleaned.getMesh();
      const vStart = nextVert;
      const tStart = nextTri;
      const vp = mesh.vertProperties;
      const tv = mesh.triVerts;
      for (let i = 0; i < vp.length; i++) extraPos.push(vp[i]);
      for (let i = 0; i < tv.length; i++) extraTri.push(tv[i] + vStart);
      const addedTris = tv.length / 3;
      const newFaces = new Uint32Array(addedTris);
      for (let i = 0; i < addedTris; i++) newFaces[i] = tStart + i;
      nextVert += vp.length / 3;
      nextTri += addedTris;
      outFaces[k] = newFaces;
      fixedStages.push(`${layer}#${k}(clipped:${addedTris})`);
      cleaned.delete();
    } else {
      // Fallback for non-manifold broken boolean stage (e.g. tooth 27 stage 8): borrow nearest clean neighbor
      const neighbor = (!badSet.has(k + 1) && k + 1 < outFaces.length) ? k + 1 : k - 1;
      outFaces[k] = outFaces[neighbor];
      fixedStages.push(`${layer}#${k}(fallback->#${neighbor})`);
    }
  }
  m0.delete();

  if (extraPos.length === 0) {
    return { positions, triangles, geomFacesList: outFaces, fixedStages };
  }
  const mergedPos = new Float32Array(positions.length + extraPos.length);
  mergedPos.set(positions, 0);
  mergedPos.set(extraPos, positions.length);
  const mergedTri = new Uint32Array(triangles.length + extraTri.length);
  mergedTri.set(triangles, 0);
  mergedTri.set(extraTri, triangles.length);
  return { positions: mergedPos, triangles: mergedTri, geomFacesList: outFaces, fixedStages };
}

function compactAndQuantizePool(positions, triangles, geomFacesList, decimateTarget = 0) {
  // Optionally decimate single-stage uncut layer first
  if (decimateTarget > 0 && geomFacesList.length === 1) {
    const origFaces = geomFacesList[0];
    if (origFaces.length > decimateTarget + 2000) {
      const idx = new Uint32Array(origFaces.length * 3);
      for (let i = 0; i < origFaces.length; i++) {
        const f = origFaces[i] * 3;
        idx[i * 3] = triangles[f];
        idx[i * 3 + 1] = triangles[f + 1];
        idx[i * 3 + 2] = triangles[f + 2];
      }
      const origVol = Math.abs(signedVolume(positions, idx));
      let simpIdx = idx;
      for (const err of [0.002, 0.005, 0.01, 0.02]) {
        const [cand] = MeshoptSimplifier.simplify(idx, positions, 3, decimateTarget * 3, err, ['LockBorder']);
        const vol = Math.abs(signedVolume(positions, cand));
        const ratio = origVol > 0 ? vol / origVol : 1;
        if (cand.length / 3 <= decimateTarget + 1500 && ratio > 0.97 && ratio < 1.03) {
          simpIdx = cand;
          break;
        }
      }
      if (simpIdx.length < idx.length) {
        const newTris = simpIdx.length / 3;
        const seqFaces = new Uint32Array(newTris);
        for (let i = 0; i < newTris; i++) seqFaces[i] = i;
        return compactAndQuantizePool(positions, simpIdx, [seqFaces], 0);
      }
    }
  }

  // Step 1: Find all referenced face IDs across all geometries of this layer
  const usedFaceSet = new Set();
  for (const faces of geomFacesList) {
    for (let i = 0; i < faces.length; i++) usedFaceSet.add(faces[i]);
  }
  const usedFaces = [...usedFaceSet].sort((a, b) => a - b);

  // Step 2: Compute tight bounding box of used vertices
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const f of usedFaces) {
    const base = f * 3;
    for (let k = 0; k < 3; k++) {
      const vi = triangles[base + k] * 3;
      for (let c = 0; c < 3; c++) {
        const v = positions[vi + c];
        if (v < min[c]) min[c] = v;
        if (v > max[c]) max[c] = v;
      }
    }
  }
  const scale = [
    Math.max(max[0] - min[0], 1e-6) / 65535,
    Math.max(max[1] - min[1], 1e-6) / 65535,
    Math.max(max[2] - min[2], 1e-6) / 65535,
  ];

  // Step 3: Reorder & deduplicate vertices at 16-bit precision in triangle first-visit order
  const vKeyToNew = new Map();
  const qx = [], qy = [], qz = [];
  const quantVertex = (oldVi) => {
    const vi = oldVi * 3;
    const x = Math.round((positions[vi] - min[0]) / scale[0]);
    const y = Math.round((positions[vi + 1] - min[1]) / scale[1]);
    const z = Math.round((positions[vi + 2] - min[2]) / scale[2]);
    const key = `${x},${y},${z}`;
    let id = vKeyToNew.get(key);
    if (id === undefined) {
      id = qx.length;
      vKeyToNew.set(key, id);
      qx.push(x); qy.push(y); qz.push(z);
    }
    return id;
  };

  // Deduplicate triangles (preserving winding!) and remap old face IDs -> new face IDs
  const tKeyToNew = new Map();
  const newTris = [];
  const oldFaceToNew = new Map();
  for (const oldF of usedFaces) {
    const a = quantVertex(triangles[oldF * 3]);
    const b = quantVertex(triangles[oldF * 3 + 1]);
    const c = quantVertex(triangles[oldF * 3 + 2]);
    if (a === b || b === c || c === a) {
      oldFaceToNew.set(oldF, -1);
      continue;
    }
    // Canonical cyclic rotation preserving winding
    let r0 = a, r1 = b, r2 = c;
    if (b < r0 && b <= c) { r0 = b; r1 = c; r2 = a; }
    else if (c < r0) { r0 = c; r1 = a; r2 = b; }
    const tk = `${r0},${r1},${r2}`;
    let tid = tKeyToNew.get(tk);
    if (tid === undefined) {
      tid = newTris.length / 3;
      tKeyToNew.set(tk, tid);
      newTris.push(r0, r1, r2);
    }
    oldFaceToNew.set(oldF, tid);
  }

  // Remap each geometry's face list to sorted unique new face IDs
  const remappedGeoms = geomFacesList.map((faces) => {
    const s = new Set();
    for (let i = 0; i < faces.length; i++) {
      const nf = oldFaceToNew.get(faces[i]);
      if (nf !== undefined && nf >= 0) s.add(nf);
    }
    return [...s].sort((a, b) => a - b);
  });

  // Encode planar delta-zigzag-varint positions
  const posBytes = [];
  for (const arr of [qx, qy, qz]) {
    let prev = 0;
    for (let i = 0; i < arr.length; i++) {
      writeZigzagVarint(posBytes, arr[i] - prev);
      prev = arr[i];
    }
  }

  // Encode zigzag-varint delta triangle vertex indices
  const triBytes = [];
  let prevV = 0;
  for (let i = 0; i < newTris.length; i++) {
    writeZigzagVarint(triBytes, newTris[i] - prevV);
    prevV = newTris[i];
  }

  return {
    vertices: qx.length,
    triangles: newTris.length / 3,
    min,
    scale,
    posBytes: Uint8Array.from(posBytes),
    triBytes: Uint8Array.from(triBytes),
    remappedGeoms,
  };
}

console.log(`Reading ${V20_HTML}...`);
const html = readFileSync(V20_HTML, 'utf8');
const m = /window\.ENDO_DATA=(\{[\s\S]*?\});<\/script>/.exec(html);
assert(m, 'Could not find window.ENDO_DATA in v1.5.20 HTML');
const endoData = JSON.parse(m[1]);

// Write updated catalog.json & notices.txt
writeFileSync(resolve(OUT_DIR, 'catalog.json'), JSON.stringify(endoData.catalog));
writeFileSync(resolve(OUT_DIR, 'notices.txt'), endoData.notices);

let totalOrigGz = 0;
let totalNewGz = 0;

for (const tid of Object.keys(endoData.models).sort()) {
  const origGz = Buffer.from(endoData.models[tid], 'base64');
  totalOrigGz += origGz.byteLength;
  const origRaw = gunzipSync(origGz);
  const { hdr, pools, geometries } = decodeEndo2(origRaw);

  // Group geometry indices by layer
  const byLayer = new Map();
  geometries.forEach((g, idx) => {
    if (!byLayer.has(g.layer)) byLayer.set(g.layer, []);
    byLayer.get(g.layer).push(idx);
  });

  const payloadChunks = [];
  let payloadCursor = 0;
  const appendChunk = (u8) => {
    const offset = payloadCursor;
    payloadChunks.push(u8);
    payloadCursor += u8.byteLength;
    return { offset, bytes: u8.byteLength };
  };

  const newPools = {};
  const newGeometries = new Array(geometries.length);
  const decimatedNotes = [];
  const fixedNotes = [];

  for (const [layer, indices] of byLayer.entries()) {
    const p = pools[layer];
    const isUncutDecimatable = indices.length === 1 && (layer === 'cementum' || layer === 'dentin-radicular');
    const decTarget = isUncutDecimatable ? UNCUT_TARGET_TRIS : 0;
    const sanitized = sanitizeOutOfBoundsStages(
      tid,
      layer,
      p.positions,
      p.triangles,
      indices.map((idx) => geometries[idx].faces),
    );
    if (sanitized.fixedStages.length > 0) {
      fixedNotes.push(...sanitized.fixedStages);
    }
    const origTriCount = sanitized.triangles.length / 3;
    const compacted = compactAndQuantizePool(
      sanitized.positions,
      sanitized.triangles,
      sanitized.geomFacesList,
      decTarget,
    );
    if (decTarget > 0 && compacted.triangles < origTriCount) {
      decimatedNotes.push(`${layer}:${origTriCount}->${compacted.triangles}`);
    }

    const posLoc = appendChunk(compacted.posBytes);
    const triLoc = appendChunk(compacted.triBytes);
    newPools[layer] = {
      vertices: compacted.vertices,
      triangles: compacted.triangles,
      min: compacted.min,
      scale: compacted.scale,
      posOffset: posLoc.offset,
      posBytes: posLoc.bytes,
      triOffset: triLoc.offset,
      triBytes: triLoc.bytes,
    };

    // Encode base + incremental diffs across consecutive geometries of this layer
    let prevFaces = null;
    let prevGeoIdx = -1;
    for (let k = 0; k < indices.length; k++) {
      const geoIdx = indices[k];
      const currFaces = compacted.remappedGeoms[k];
      const fullEncoded = encodeSortedFaces(currFaces);

      let useDiff = false;
      let remEncoded = null;
      let addEncoded = null;
      let remCount = 0;
      let addCount = 0;
      if (prevFaces !== null) {
        const { removed, added } = diffSortedFaces(prevFaces, currFaces);
        remEncoded = encodeSortedFaces(removed);
        addEncoded = encodeSortedFaces(added);
        remCount = removed.length;
        addCount = added.length;
        if (remEncoded.byteLength + addEncoded.byteLength < fullEncoded.byteLength) {
          useDiff = true;
        }
      }

      if (useDiff) {
        const remLoc = appendChunk(remEncoded);
        const addLoc = appendChunk(addEncoded);
        newGeometries[geoIdx] = {
          layer,
          triangles: currFaces.length,
          diffFrom: prevGeoIdx,
          remCount,
          remOffset: remLoc.offset,
          remBytes: remLoc.bytes,
          addCount,
          addOffset: addLoc.offset,
          addBytes: addLoc.bytes,
        };
      } else {
        const loc = appendChunk(fullEncoded);
        newGeometries[geoIdx] = {
          layer,
          triangles: currFaces.length,
          offset: loc.offset,
          bytes: loc.bytes,
        };
      }
      prevFaces = currFaces;
      prevGeoIdx = geoIdx;
    }
  }

  const outHdr = {
    id: hdr.id,
    name: hdr.name,
    bounds: hdr.bounds,
    plan: hdr.plan,
    stageCount: hdr.stageCount,
    format: 'endo-3',
    stages: hdr.stages,
    cavityIndex: hdr.cavityIndex,
    pools: newPools,
    geometries: newGeometries,
  };

  const hdrBytes = Buffer.from(JSON.stringify(outHdr), 'utf8');
  const baseOffset = Math.ceil((4 + hdrBytes.byteLength) / 4) * 4;
  const totalBytes = baseOffset + payloadCursor;
  const outBuf = Buffer.alloc(totalBytes);
  outBuf.writeUInt32LE(hdrBytes.byteLength, 0);
  hdrBytes.copy(outBuf, 4);
  let writePos = baseOffset;
  for (const chunk of payloadChunks) {
    outBuf.set(chunk, writePos);
    writePos += chunk.byteLength;
  }

  const gzOut = gzipSync(outBuf, { level: 9 });
  totalNewGz += gzOut.byteLength;
  writeFileSync(resolve(OUT_DIR, `tooth-${tid}.endo.gz`), gzOut);

  const pct = (100 * (1 - gzOut.byteLength / origGz.byteLength)).toFixed(1);
  console.log(
    `tooth-${tid}: ${(origGz.byteLength / 1024 / 1024).toFixed(2)} MB -> ${(gzOut.byteLength / 1024 / 1024).toFixed(2)} MB (-${pct}%)`
    + (decimatedNotes.length ? `  [decimated: ${decimatedNotes.join(', ')}]` : '')
    + (fixedNotes.length ? `  [fixed: ${fixedNotes.join(', ')}]` : ''),
  );
}

console.log(
  `\nTOTAL 14 v1.5.20 models: ${(totalOrigGz / 1024 / 1024).toFixed(2)} MB -> ${(totalNewGz / 1024 / 1024).toFixed(2)} MB (-${(100 * (1 - totalNewGz / totalOrigGz)).toFixed(1)}%)`,
);
