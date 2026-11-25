export interface EndoToothProfile {
  label: string;
  note: string;
  source: { page: number | string; figure: string };
}

export interface EndoPlan {
  name: string;
  anterior?: boolean;
  straightAnterior?: boolean;
  lingualHorn?: boolean;
  openings?: unknown;
  angle?: number;
  turnDegrees?: number;
  palatalAzimuth?: [number, number, number];
  entryW: number;
  bottom: number;
  direction: [number, number, number];
  u: [number, number, number];
  v: [number, number, number];
  center: [number, number];
  entry: [number, number, number];
  target: [number, number, number];
  outline: [number, number][];
  profile: EndoToothProfile;
  practice: {
    center: [number, number];
    min: [number, number];
    max: [number, number];
    mesialSign: number;
  };
  anteriorMotion?: {
    approach: [number, number, number];
    contact: [number, number, number];
    turn: [number, number, number];
    inside: [number, number, number];
    pullTopY: number;
    fissureLength: number;
    headRadius: number;
    shaftRadius: number;
  };
  phasePath?: {
    x: number;
    z: number;
    entryY: number;
    touch: number;
    pilotX: number;
  };
  vertical?: {
    center: [number, number];
    outline: [number, number][];
  };
  clinicalMotion?: {
    summary: string;
    phases: { t: number; key: string; label: string }[];
    quickPhases: { t: number; label: string }[];
    frames: number[][];
  };
}

export interface EndoCatalogTooth {
  id: string;
  name: string;
  type: string;
  arch: 'maxillary' | 'mandibular';
  side: 'left' | 'right';
  bounds: { min: [number, number, number]; max: [number, number, number] };
  plan: EndoPlan;
  stageCount: number;
  format: string;
  units: string;
  provenance: string;
  license?: string;
}

export interface EndoCatalog {
  version: string;
  teeth: EndoCatalogTooth[];
  complete?: boolean;
}

export interface EndoGeometryEntry {
  layer: string;
  offset: number;
  triangles: number;
  positions: Float32Array;
  indices: Uint32Array;
}

export interface DecodedEndoTooth {
  id: string;
  name: string;
  bounds: { min: [number, number, number]; max: [number, number, number] };
  plan: EndoPlan;
  stageCount: number;
  format: string;
  stages: number[][];
  cavityIndex: number;
  geometries: EndoGeometryEntry[];
}

export interface EndoRatingMetrics {
  coverage: number;
  outsideRatio: number;
  iou: number;
  studentArea: number;
  refArea: number;
  interArea: number;
}

export interface EndoRating {
  grade: '优' | '良' | '中' | '不合格';
  short: '优' | '良' | '中' | '×';
  code: 'excellent' | 'good' | 'fair' | 'fail';
  valid: boolean;
  summary: string;
  detail: string;
  metrics: EndoRatingMetrics;
}

export interface EndoAttempt {
  points: [number, number][];
  submitted: boolean;
  completed: boolean;
  progress: number;
  rating: EndoRating | null;
}

export interface EmbeddedEndoData {
  catalog: EndoCatalog;
  models: Record<string, string>;
  notices?: string;
}

declare global {
  interface Window {
    __DENTAL_SCOPE_ENDO__?: EmbeddedEndoData;
  }
}
