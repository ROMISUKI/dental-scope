import type { EndoPlan } from './types';

export const DURATION = 14;
export const STAGES = 16;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (x: number) => {
  const c = clamp(x);
  return c * c * (3 - 2 * c);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const vectorMix = (a: number[], b: number[], t: number): [number, number, number] => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];

export const ANTERIOR_STAGE_ENDS = [0, 0.13, 0.18, 0.22, 0.29, 0.36, 0.40, 0.44, 0.48, 0.52, 0.55, 0.627, 0.656, 0.736, 0.763, 0.85, 0.9];
export const PHASED_STAGE_ENDS = [0, 0.13, 0.18, 0.22, 0.29, 0.36, 0.40, 0.44, 0.48, 0.55, 0.61, 0.68, 0.736, 0.78, 0.82, 0.86, 0.9];

export const ANTERIOR_PHASES = [
  { start: 0, end: 0.08, key: 'approach', label: '垂直就位 · 与牙长轴90°' },
  { start: 0.08, end: 0.22, key: 'perpendicular', label: '90°钻入釉质 · 建立初始入口' },
  { start: 0.22, end: 0.36, key: 'turn', label: '逐渐换向 · 转为平行牙长轴' },
  { start: 0.36, end: 0.48, key: 'penetrate', label: '平行牙长轴 · 向根方穿通' },
  { start: 0.48, end: 0.8, key: 'unroof', label: '保持平行 · 向冠方提拉揭顶' },
  { start: 0.8, end: 0.9, key: 'finish', label: '保持平行 · 修整舌侧肩台' },
  { start: 0.9, end: 0.985, key: 'withdraw', label: '沿牙长轴撤离器械' },
];

export interface MotionState {
  progress: number;
  phase: string;
  phaseKey: string;
  stage: number;
  position: [number, number, number];
  direction: [number, number, number];
  headRadius: number;
  headLength: number;
  shaftRadius: number;
  toolVisible: boolean;
  spin: number;
}

function anteriorState(p: number, plan: EndoPlan): MotionState {
  const path = plan.anteriorMotion!;
  const phase = ANTERIOR_PHASES.find((item) => p < item.end);
  const key = phase?.key ?? 'complete';
  const t = phase ? clamp((p - phase.start) / (phase.end - phase.start)) : 1;
  let position: [number, number, number];
  let direction: [number, number, number] = [0, 1, 0];

  if (key === 'approach') {
    direction = [-1, 0, 0];
    position = vectorMix(path.approach, path.contact, smooth(t));
  } else if (key === 'perpendicular') {
    direction = [-1, 0, 0];
    position = vectorMix(path.contact, path.turn, smooth(t));
  } else if (key === 'turn') {
    const angle = (smooth(t) * Math.PI) / 2;
    direction = [-Math.cos(angle), Math.sin(angle), 0];
    position = [...path.turn];
  } else if (key === 'penetrate') {
    position = vectorMix(path.turn, path.inside, smooth(t));
  } else if (key === 'unroof') {
    const cycle = Math.min(2, Math.floor(t * 3));
    const local = t * 3 - cycle;
    const lift = local < 0.65 ? smooth(local / 0.65) : 1 - smooth((local - 0.65) / 0.35);
    position = [path.inside[0], mix(path.inside[1], path.pullTopY, lift), path.inside[2]];
  } else if (key === 'finish') {
    position = [path.inside[0], mix(path.inside[1], path.pullTopY, Math.sin(Math.PI * t) ** 2), path.inside[2]];
  } else {
    position = vectorMix(path.inside, [path.inside[0], path.pullTopY + 6, path.inside[2]], smooth(t));
  }

  const index = ANTERIOR_STAGE_ENDS.findIndex((end) => p <= end);
  const geometryStage = p <= 0.08 ? 0 : index < 0 ? STAGES : index;
  const headLength = p < 0.48 ? path.fissureLength : 0;
  return {
    progress: p,
    phase: !p ? '完整牙体' : phase?.label ?? '开髓完成',
    phaseKey: key,
    stage: geometryStage,
    position,
    direction,
    headRadius: path.headRadius,
    headLength,
    shaftRadius: path.shaftRadius,
    toolVisible: p > 0 && p < 0.985,
    spin: p * 160,
  };
}

function phasedState(p: number, plan: EndoPlan): MotionState {
  const path = plan.phasePath!;
  const front = Boolean(plan.anterior && !plan.straightAnterior);
  const { x, z, entryY, touch } = path;
  const turn: [number, number, number] = [x, front ? entryY : entryY - 0.16, z];
  const contact: [number, number, number] = [x, touch, z];
  const starts = [0, 0.08, 0.22, 0.36, 0.48, 0.736, 0.9, 0.985];
  let i = starts.length - 1;
  while (i > 0 && p < starts[i]) i--;

  const keys = ['approach', front ? 'perpendicular' : 'pilot', front ? 'turn' : 'align', 'penetrate', 'expand', 'finish', 'withdraw', 'complete'];
  const labels = [
    '对准入口',
    front ? '横磨定位 · 只做防滑小点' : '沿入口轻进',
    front ? '原入口内换向 · 转为竖直' : '沿原入口就位',
    '竖直缓进 · 刚触及髓腔',
    '保持深度 · 水平轻转扩口',
    '沿周壁向上提拉 · 修整髓室壁',
    '撤离器械',
    '开髓完成',
  ];
  const key = plan.straightAnterior && i >= 1 && i <= 3 ? 'penetrate' : keys[i];
  const label = plan.straightAnterior && i >= 1 && i <= 3 ? '沿同一入口 · 竖直缓进至浅触' : labels[i];
  const t = i === 7 ? 1 : clamp((p - starts[i]) / (starts[i + 1] - starts[i]));

  let position: [number, number, number];
  let direction: [number, number, number] = [0, 1, 0];

  if (front && i < 3) {
    const [sx] = plan.entry;
    if (i === 0) {
      position = [mix(sx - 4, sx - 0.08, smooth(t)), entryY, z];
      direction = [-1, 0, 0];
    } else if (i === 1) {
      position = [mix(sx - 0.08, path.pilotX, smooth(t)), entryY, z];
      direction = [-1, 0, 0];
    } else {
      const a = (smooth(t) * Math.PI) / 2;
      position = [mix(path.pilotX, x, smooth((t - 0.45) / 0.55)), entryY, z];
      direction = [-Math.cos(a), Math.sin(a), 0];
    }
  } else if (plan.straightAnterior && i >= 1 && i <= 3) {
    position = [x, mix(entryY + 0.12, touch, (p - 0.08) / 0.4), z];
  } else if (i === 0) {
    position = [x, mix(entryY + 5, entryY + 0.12, smooth(t)), z];
  } else if (i <= 2) {
    position = [x, mix(entryY + 0.12, turn[1], smooth(i === 1 ? t : 1)), z];
  } else if (i === 3) {
    position = vectorMix(turn, contact, smooth(t));
  } else if (i === 4 || i === 5) {
    const v = plan.vertical!;
    const n = v.outline.length;
    const a = t * n;
    const e0 = v.outline[Math.floor(a) % n];
    const e1 = v.outline[(Math.floor(a) + 1) % n];
    const edge0 = mix(e0[0], e1[0], a % 1);
    const edge1 = mix(e0[1], e1[1], a % 1);
    const orbit = i === 4 ? 0.56 * (1 - (1 - clamp(t / 0.62)) ** 3) : (0.56 + 0.24 * smooth(t / 0.24)) * smooth((1 - t) / 0.26);
    const rise = i === 5 ? smooth(t) : 0;
    position = [mix(x, v.center[1] + edge1, orbit), touch + (entryY - touch) * 0.74 * rise, mix(z, v.center[0] + edge0, orbit)];
  } else {
    position = [x, mix(touch + (entryY - touch) * 0.74, entryY + 6, smooth(t)), z];
  }

  const index = PHASED_STAGE_ENDS.findIndex((end) => p <= end);
  return {
    progress: p,
    phase: p ? label : '完整牙体',
    phaseKey: key,
    stage: p <= 0.08 ? 0 : index < 0 ? STAGES : index,
    position,
    direction,
    headRadius: 0.22,
    headLength: 0,
    shaftRadius: 0.1,
    toolVisible: p > 0 && p < 0.985,
    spin: p * 160,
  };
}

export function stateAt(progress: number, plan: EndoPlan): MotionState {
  const p = clamp(progress);
  if (plan.clinicalMotion) {
    const cm = plan.clinicalMotion;
    const fr = cm.frames;
    let k = 0;
    while (k < fr.length - 2 && fr[k + 1][0] < p) k++;
    const a = fr[k];
    const b = fr[k + 1] ?? a;
    const sp = b[0] - a[0];
    const u = sp > 1e-6 ? clamp((p - a[0]) / sp) : 0;
    const pos: [number, number, number] = [mix(a[1], b[1], u), mix(a[2], b[2], u), mix(a[3], b[3], u)];
    const dx = mix(a[4], b[4], u), dy = mix(a[5], b[5], u), dz = mix(a[6], b[6], u);
    const dl = Math.hypot(dx, dy, dz) || 1;
    const dir: [number, number, number] = [dx / dl, dy / dl, dz / dl];
    let ph = cm.phases[0];
    for (const item of cm.phases) if (p >= item.t) ph = item;
    const rawIdx = PHASED_STAGE_ENDS.findIndex((v) => p <= v);
    const stage = p <= 0.08 ? 0 : rawIdx < 0 ? STAGES : Math.min(16, rawIdx);
    return {
      progress: p,
      phase: p ? ph.label : '完整牙体',
      phaseKey: p ? ph.key : 'idle',
      stage,
      position: pos,
      direction: dir,
      headRadius: mix(a[7], b[7], u),
      headLength: a[8] === 0 || b[8] === 0 ? (u < 0.5 ? a[8] : b[8]) : mix(a[8], b[8], u),
      shaftRadius: mix(a[9], b[9], u),
      toolVisible: p > 0 && p < 0.985,
      spin: p * 160,
    };
  }
  if (plan.lingualHorn) {
    const { entryW, bottom, direction, u, v, target } = plan;
    const rawIdx = PHASED_STAGE_ENDS.findIndex((end) => p <= end);
    const stage = p <= 0.08 ? 0 : rawIdx < 0 ? STAGES : Math.min(16, rawIdx);
    if (plan.turnDegrees) {
      const turn = smooth((p - 0.62) / 0.116);
      const a = (((plan.angle ?? 0) - turn * plan.turnDegrees) * Math.PI) / 180;
      const dir: [number, number, number] = turn === 0
        ? direction
        : [(plan.palatalAzimuth?.[0] ?? -1) * Math.sin(a), Math.cos(a), (plan.palatalAzimuth?.[2] ?? 0) * Math.sin(a)];
      const width = clamp((p - 0.48) / 0.14);
      const offset = 0.18 * Math.sin(width * Math.PI * 2) * Math.sin(width * Math.PI) ** 2;
      const w = p < 0.08 ? mix(entryW + 5, entryW + 0.12, smooth(p / 0.08)) : p <= 0.48 ? mix(entryW + 0.12, bottom, (p - 0.08) / 0.4) : bottom;
      const axial = -0.16 * smooth((p - 0.736) / 0.084) + (entryW - bottom + 5 + 0.16) * smooth((p - 0.82) / 0.165);
      const tip: [number, number, number] = [
        target[0] + (w - bottom) * direction[0] + offset * u[0] + axial * dir[0],
        target[1] + (w - bottom) * direction[1] + offset * u[1] + axial * dir[1],
        target[2] + (w - bottom) * direction[2] + offset * u[2] + axial * dir[2],
      ];
      const key = p < 0.08 ? 'approach' : p < 0.48 ? 'penetrate' : p < 0.62 ? 'expand' : p < 0.736 ? 'adjust' : p < 0.82 ? 'advance' : p < 0.985 ? 'withdraw' : 'complete';
      const labelMap: Record<string, string> = {
        approach: '对准舌侧低位入口',
        penetrate: '斜向缓进',
        expand: '入髓后等深扩口',
        adjust: '在原口内稍向长轴倾转',
        advance: '保持新角度短进',
        withdraw: '沿原开口撤离',
        complete: '开髓完成',
      };
      return { progress: p, phase: p ? labelMap[key] : '完整牙体', phaseKey: key, stage, position: tip, direction: dir, headRadius: 0.22, headLength: 0, shaftRadius: 0.1, spin: p * 160, toolVisible: p > 0 && p < 0.985 };
    }
    const t = clamp((p - 0.48) / 0.42);
    const radius = 0.72 * t * (1 - smooth((t - 0.8) / 0.2));
    const a = t * 2 * Math.PI;
    const w = p < 0.08
      ? mix(entryW + 5, entryW + 0.12, smooth(p / 0.08))
      : p <= 0.48
        ? mix(entryW + 0.12, bottom, (p - 0.08) / 0.4)
        : bottom + (entryW - bottom) * 0.74 * smooth((p - 0.736) / 0.164) + (entryW + 5 - bottom - (entryW - bottom) * 0.74) * smooth((p - 0.9) / 0.085);
    const key = p < 0.08 ? 'approach' : p < 0.48 ? 'penetrate' : p < 0.736 ? 'expand' : p < 0.9 ? 'finish' : p < 0.985 ? 'withdraw' : 'complete';
    const labelMap: Record<string, string> = {
      approach: '对准舌侧入口',
      penetrate: '沿同一斜轴缓进至髓角',
      expand: '浅触后等深扩口',
      finish: '沿壁向入口提拉',
      withdraw: '沿原斜轴撤离',
      complete: '开髓完成',
    };
    const pos: [number, number, number] = [
      target[0] + direction[0] * (w - bottom) + radius * (u[0] * 0.95 * Math.cos(a) + v[0] * 0.72 * Math.sin(a)),
      target[1] + direction[1] * (w - bottom) + radius * (u[1] * 0.95 * Math.cos(a) + v[1] * 0.72 * Math.sin(a)),
      target[2] + direction[2] * (w - bottom) + radius * (u[2] * 0.95 * Math.cos(a) + v[2] * 0.72 * Math.sin(a)),
    ];
    return { progress: p, phase: p ? labelMap[key] : '完整牙体', phaseKey: key, stage, position: pos, direction, headRadius: 0.22, headLength: 0, shaftRadius: 0.1, spin: p * 160, toolVisible: p > 0 && p < 0.985 };
  }
  if (plan.phasePath) return phasedState(p, plan);
  if (plan.anterior) {
    if (!plan.anteriorMotion) throw new Error('前牙模型缺少垂直—平行换向路径');
    return anteriorState(p, plan);
  }

  let phase: string;
  let stage: number;
  let w: number;
  let xy: [number, number] = [0, 0];
  let visible = p > 0 && p < 0.985;

  if (p < 0.1) {
    phase = '就位';
    stage = 0;
    w = mix(plan.entryW + 6, plan.entryW + 0.25, smooth(p / 0.1));
  } else if (p < 0.4) {
    const t = (p - 0.1) / 0.3;
    phase = '进入髓室';
    stage = Math.min(6, Math.floor(t * 6));
    w = mix(plan.entryW + 0.25, plan.bottom, t);
  } else if (p < 0.86) {
    const t = (p - 0.4) / 0.46;
    phase = '由内向外揭顶';
    stage = 6 + Math.floor(t * (STAGES - 6));
    const perimeter = (t * 3 * plan.outline.length) % plan.outline.length;
    const a = plan.outline[Math.floor(perimeter)];
    const b = plan.outline[(Math.floor(perimeter) + 1) % plan.outline.length];
    const radius = smooth(t / 0.18) * (1 - smooth((t - 0.87) / 0.13)) * t * 0.7;
    xy = [mix(a[0], b[0], perimeter % 1) * radius, mix(a[1], b[1], perimeter % 1) * radius];
    const pull = Math.sin(t * Math.PI * 3) ** 2 * smooth(t / 0.08) * (1 - smooth((t - 0.85) / 0.15));
    w = plan.bottom + smooth(t / 0.2) * 0.25 + pull * (plan.entryW - plan.bottom) * 0.65;
  } else {
    phase = p < 0.985 ? '撤离器械' : '开髓完成';
    stage = STAGES;
    w = mix(plan.bottom + 0.25, plan.entryW + 7, smooth((p - 0.86) / 0.125));
  }
  if (!p) {
    phase = '完整牙体';
    visible = false;
  }
  const position: [number, number, number] = [
    plan.direction[0] * w + plan.u[0] * (plan.center[0] + xy[0]) + plan.v[0] * (plan.center[1] + xy[1]),
    plan.direction[1] * w + plan.u[1] * (plan.center[0] + xy[0]) + plan.v[1] * (plan.center[1] + xy[1]),
    plan.direction[2] * w + plan.u[2] * (plan.center[0] + xy[0]) + plan.v[2] * (plan.center[1] + xy[1]),
  ];
  return {
    progress: p,
    phase,
    phaseKey: stage === 0 ? 'approach' : stage === STAGES ? 'complete' : 'expand',
    stage,
    position,
    direction: [...plan.direction],
    headRadius: 0.22,
    headLength: 0,
    shaftRadius: 0.1,
    toolVisible: visible,
    spin: p * 160,
  };
}

export function progressForStage(stage: number, plan?: EndoPlan): number {
  if (stage <= 0) return 0;
  if (stage >= STAGES) return 1;
  if (plan?.clinicalMotion || plan?.phasePath || plan?.lingualHorn) return PHASED_STAGE_ENDS[stage] - 0.00001;
  if (plan?.anterior) return ANTERIOR_STAGE_ENDS[stage] - 0.00001;
  return stage <= 6 ? 0.1 + (stage / 6) * 0.3 + 0.00001 : 0.4 + ((stage - 6) / (STAGES - 6)) * 0.46 + 0.00001;
}
