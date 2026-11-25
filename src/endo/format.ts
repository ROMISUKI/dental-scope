import type { DecodedEndoTooth, EmbeddedEndoData, EndoCatalog, EndoCatalogTooth } from './types';

interface RawPoolMetaV2 {
  positionOffset: number;
  triangleOffset: number;
  vertices: number;
  triangles: number;
}

interface RawPoolMetaV3 {
  vertices: number;
  triangles: number;
  min: [number, number, number];
  scale: [number, number, number];
  posOffset: number;
  posBytes: number;
  triOffset: number;
  triBytes: number;
}

interface RawGeometryMetaV2 {
  layer: string;
  offset: number;
  triangles: number;
}

interface RawGeometryMetaV3 {
  layer: string;
  triangles: number;
  offset?: number;
  bytes?: number;
  diffFrom?: number;
  remCount?: number;
  remOffset?: number;
  remBytes?: number;
  addCount?: number;
  addOffset?: number;
  addBytes?: number;
}

interface RawHeader {
  id: string;
  name: string;
  bounds: { min: [number, number, number]; max: [number, number, number] };
  plan: DecodedEndoTooth['plan'];
  stageCount: number;
  format: string;
  stages: number[][];
  cavityIndex: number;
  pools: Record<string, RawPoolMetaV2 | RawPoolMetaV3>;
  geometries: (RawGeometryMetaV2 | RawGeometryMetaV3)[];
}

function decodeVarints(bytes: Uint8Array, offset: number, count: number): Uint32Array {
  const out = new Uint32Array(count);
  let pos = offset;
  for (let i = 0; i < count; i++) {
    let val = 0;
    let shift = 0;
    for (;;) {
      const b = bytes[pos++];
      val |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) break;
      shift += 7;
    }
    out[i] = val >>> 0;
  }
  return out;
}

function decodeZigzagDelta(bytes: Uint8Array, offset: number, count: number): Int32Array {
  const out = new Int32Array(count);
  let pos = offset;
  let prev = 0;
  for (let i = 0; i < count; i++) {
    let u = 0;
    let shift = 0;
    for (;;) {
      const b = bytes[pos++];
      u |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) break;
      shift += 7;
    }
    const delta = (u >>> 1) ^ -(u & 1);
    prev += delta;
    out[i] = prev;
  }
  return out;
}

function decodeSortedFaces(bytes: Uint8Array, offset: number, count: number): Uint32Array {
  const deltas = decodeVarints(bytes, offset, count);
  const out = new Uint32Array(count);
  let prev = -1;
  for (let i = 0; i < count; i++) {
    prev += deltas[i] + 1;
    out[i] = prev;
  }
  return out;
}

function applyFaceDiff(prev: Uint32Array, removed: Uint32Array, added: Uint32Array, expected: number): Uint32Array {
  const out = new Uint32Array(expected);
  let i = 0, r = 0, a = 0, w = 0;
  while (i < prev.length || a < added.length) {
    // Skip any removed faces from prev
    if (i < prev.length && r < removed.length && prev[i] === removed[r]) {
      i++;
      r++;
      continue;
    }
    const hasPrev = i < prev.length;
    const hasAdd = a < added.length;
    if (hasPrev && (!hasAdd || prev[i] < added[a])) {
      out[w++] = prev[i++];
    } else if (hasAdd) {
      out[w++] = added[a++];
    }
  }
  if (w !== expected) throw new Error(`阶段差分重建面数不匹配：${w} vs ${expected}`);
  return out;
}

function decodeEndo3(buffer: ArrayBuffer, header: RawHeader, base: number): DecodedEndoTooth {
  const bytes = new Uint8Array(buffer);
  const pools: Record<string, { positions: Float32Array; triangles: Uint32Array }> = {};

  for (const [layer, rawPool] of Object.entries(header.pools)) {
    const pool = rawPool as RawPoolMetaV3;
    const vCount = pool.vertices;
    const tCount = pool.triangles;

    // Planar delta-zigzag-varint 16-bit positions -> Float32Array
    const positions = new Float32Array(vCount * 3);
    const [mx, my, mz] = pool.min;
    const [sx, sy, sz] = pool.scale;
    let pos = base + pool.posOffset;
    const readAxis = (axis: number, minVal: number, scaleVal: number) => {
      let prev = 0;
      for (let i = 0; i < vCount; i++) {
        let u = 0;
        let shift = 0;
        for (;;) {
          const b = bytes[pos++];
          u |= (b & 0x7f) << shift;
          if ((b & 0x80) === 0) break;
          shift += 7;
        }
        prev += (u >>> 1) ^ -(u & 1);
        positions[i * 3 + axis] = minVal + prev * scaleVal;
      }
    };
    readAxis(0, mx, sx);
    readAxis(1, my, sy);
    readAxis(2, mz, sz);

    // Delta-zigzag-varint triangle vertex indices -> Uint32Array
    const signedTris = decodeZigzagDelta(bytes, base + pool.triOffset, tCount * 3);
    const triangles = new Uint32Array(signedTris.buffer, signedTris.byteOffset, signedTris.length);
    pools[layer] = { positions, triangles };
  }

  // Reconstruct face lists (supporting base + incremental diff)
  const decodedFaces: Uint32Array[] = new Array<Uint32Array>(header.geometries.length);
  const geometries = header.geometries.map((rawEntry, idx) => {
    const entry = rawEntry as RawGeometryMetaV3;
    const pool = pools[entry.layer];
    if (!pool) throw new Error('缺少牙体组织');

    let faces: Uint32Array;
    if (entry.diffFrom !== undefined) {
      const prevFaces = decodedFaces[entry.diffFrom];
      if (!prevFaces) throw new Error('差分基阶段缺失');
      const removed = decodeSortedFaces(bytes, base + (entry.remOffset ?? 0), entry.remCount ?? 0);
      const added = decodeSortedFaces(bytes, base + (entry.addOffset ?? 0), entry.addCount ?? 0);
      faces = applyFaceDiff(prevFaces, removed, added, entry.triangles);
    } else {
      faces = decodeSortedFaces(bytes, base + (entry.offset ?? 0), entry.triangles);
    }
    decodedFaces[idx] = faces;

    const indices = new Uint32Array(faces.length * 3);
    const tris = pool.triangles;
    for (let i = 0; i < faces.length; i++) {
      const f3 = faces[i] * 3;
      indices[i * 3] = tris[f3];
      indices[i * 3 + 1] = tris[f3 + 1];
      indices[i * 3 + 2] = tris[f3 + 2];
    }
    return {
      layer: entry.layer,
      offset: entry.offset ?? 0,
      triangles: entry.triangles,
      positions: pool.positions,
      indices,
    };
  });

  for (const stage of header.stages) {
    for (const idx of stage) {
      if (!geometries[idx]) throw new Error('缺少演示阶段');
    }
  }

  return {
    id: header.id,
    name: header.name,
    bounds: header.bounds,
    plan: header.plan,
    stageCount: header.stageCount,
    format: header.format,
    stages: header.stages,
    cavityIndex: header.cavityIndex,
    geometries,
  };
}

export function decodeTooth(buffer: ArrayBuffer): DecodedEndoTooth {
  const view = new DataView(buffer);
  const headerLength = view.getUint32(0, true);
  if (headerLength < 2 || headerLength > buffer.byteLength - 4) throw new Error('牙齿数据头损坏');
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerLength))) as RawHeader;
  if ((header.format !== 'endo-2' && header.format !== 'endo-3') || header.stages.length !== header.stageCount + 1) {
    throw new Error('不支持的牙齿数据格式');
  }
  const base = Math.ceil((4 + headerLength) / 4) * 4;
  if (header.format === 'endo-3') return decodeEndo3(buffer, header, base);

  const pools: Record<string, { positions: Float32Array; triangles: Uint32Array }> = {};

  function readF32(offset: number, count: number): Float32Array {
    if (!Number.isInteger(offset) || !Number.isInteger(count) || offset < 0 || count < 0 || offset % 4 || base + offset + count * 4 > buffer.byteLength) {
      throw new Error('牙齿网格数据不完整');
    }
    return new Float32Array(buffer, base + offset, count);
  }
  function readU32(offset: number, count: number): Uint32Array {
    if (!Number.isInteger(offset) || !Number.isInteger(count) || offset < 0 || count < 0 || offset % 4 || base + offset + count * 4 > buffer.byteLength) {
      throw new Error('牙齿网格数据不完整');
    }
    return new Uint32Array(buffer, base + offset, count);
  }

  for (const [layer, rawPool] of Object.entries(header.pools)) {
    const pool = rawPool as RawPoolMetaV2;
    const positions = readF32(pool.positionOffset, pool.vertices * 3);
    const triangles = readU32(pool.triangleOffset, pool.triangles * 3);
    pools[layer] = { positions, triangles };
  }

  const geometries = header.geometries.map((rawEntry) => {
    const entry = rawEntry as RawGeometryMetaV2;
    const pool = pools[entry.layer];
    if (!pool) throw new Error('缺少牙体组织');
    const faces = readU32(entry.offset, entry.triangles);
    const indices = new Uint32Array(faces.length * 3);
    for (let i = 0; i < faces.length; i++) {
      indices.set(pool.triangles.subarray(faces[i] * 3, faces[i] * 3 + 3), i * 3);
    }
    return { ...entry, positions: pool.positions, indices };
  });

  for (const stage of header.stages) {
    for (const idx of stage) {
      if (!geometries[idx]) throw new Error('缺少演示阶段');
    }
  }

  return {
    id: header.id,
    name: header.name,
    bounds: header.bounds,
    plan: header.plan,
    stageCount: header.stageCount,
    format: header.format,
    stages: header.stages,
    cavityIndex: header.cavityIndex,
    geometries,
  };
}

/** Exact left->right mirror (flips Z and triangle winding). */
export function mirrorEndoModel(src: DecodedEndoTooth, dstId: string, meta?: EndoCatalogTooth): DecodedEndoTooth {
  const pm = new WeakMap<Float32Array, Float32Array>();
  const mirrorPos = (p: Float32Array): Float32Array => {
    const hit = pm.get(p);
    if (hit) return hit;
    const q = new Float32Array(p);
    for (let k = 2; k < q.length; k += 3) q[k] = -q[k];
    pm.set(p, q);
    return q;
  };
  const geoms = src.geometries.map((g) => {
    const idx = new Uint32Array(g.indices);
    for (let k = 0; k < idx.length; k += 3) {
      const u = idx[k + 1];
      idx[k + 1] = idx[k + 2];
      idx[k + 2] = u;
    }
    return { ...g, positions: mirrorPos(g.positions), indices: idx };
  });
  return {
    ...src,
    id: dstId,
    name: meta ? meta.name : src.name,
    bounds: meta ? meta.bounds : src.bounds,
    plan: meta ? meta.plan : src.plan,
    geometries: geoms,
  };
}

let cachedCatalog: EndoCatalog | null = null;
let cachedEmbedded: EmbeddedEndoData | null | undefined = undefined;
const modelCache = new Map<string, DecodedEndoTooth>();

function getEmbeddedEndo(): EmbeddedEndoData | null {
  if (cachedEmbedded !== undefined) return cachedEmbedded;
  if (typeof window !== 'undefined' && window.__DENTAL_SCOPE_ENDO__) {
    cachedEmbedded = window.__DENTAL_SCOPE_ENDO__;
    return cachedEmbedded;
  }
  if (typeof document !== 'undefined') {
    const el = document.getElementById('ds-endo-data');
    if (el?.textContent) {
      cachedEmbedded = JSON.parse(el.textContent) as EmbeddedEndoData;
      return cachedEmbedded;
    }
  }
  cachedEmbedded = null;
  return null;
}

export async function loadEndoCatalog(): Promise<EndoCatalog> {
  if (cachedCatalog) return cachedCatalog;
  const embedded = getEmbeddedEndo();
  if (embedded?.catalog) {
    cachedCatalog = embedded.catalog;
    return cachedCatalog;
  }
  const base = import.meta.env.BASE_URL ?? '/';
  const res = await fetch(`${base}endo/catalog.json`);
  if (!res.ok) throw new Error('无法加载开髓牙位目录');
  cachedCatalog = (await res.json()) as EndoCatalog;
  return cachedCatalog;
}

async function decompressGzip(bytes: Uint8Array): Promise<ArrayBuffer> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前浏览器缺少本地解压支持，请使用新版 Chrome、Edge 或 Safari。');
  }
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

export async function loadEndoTooth(id: string, catalogMap: Map<string, EndoCatalogTooth>): Promise<DecodedEndoTooth> {
  const existing = modelCache.get(id);
  if (existing) {
    modelCache.delete(id);
    modelCache.set(id, existing);
    return existing;
  }

  // Right-side teeth (11-17, 41-47) mirror from left-side models (21-27, 31-37)
  const mirrorSource = id[0] === '1' ? `2${id[1]}` : id[0] === '4' ? `3${id[1]}` : null;
  const embeddedModels = getEmbeddedEndo()?.models;
  const hasDirect = embeddedModels ? Boolean(embeddedModels[id]) : !mirrorSource;

  if (!hasDirect && mirrorSource) {
    const baseModel = await loadEndoTooth(mirrorSource, catalogMap);
    const mirrored = mirrorEndoModel(baseModel, id, catalogMap.get(id));
    cacheModel(id, mirrored);
    return mirrored;
  }

  let rawBytes: Uint8Array;
  if (embeddedModels?.[id]) {
    const bin = atob(embeddedModels[id]);
    rawBytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) rawBytes[i] = bin.charCodeAt(i);
  } else {
    const base = import.meta.env.BASE_URL ?? '/';
    const res = await fetch(`${base}endo/tooth-${id}.endo.gz`);
    if (!res.ok) throw new Error(`无法加载 ${id} 号牙开髓模型`);
    rawBytes = new Uint8Array(await res.arrayBuffer());
  }

  const buffer = await decompressGzip(rawBytes);
  const decoded = decodeTooth(buffer);
  if (decoded.id !== id || decoded.stageCount !== 16) {
    throw new Error('牙位或演示阶段与模型不一致');
  }
  cacheModel(id, decoded);
  return decoded;
}

function cacheModel(id: string, model: DecodedEndoTooth) {
  const cap = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 900px)').matches ? 4 : 6;
  modelCache.set(id, model);
  if (modelCache.size > cap) {
    const oldest = modelCache.keys().next().value;
    if (oldest !== undefined) modelCache.delete(oldest);
  }
}
