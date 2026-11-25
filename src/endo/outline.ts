import type { EndoPlan, EndoRating } from './types';

export function signedArea(points: [number, number][]): number {
  return points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length];
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0) / 2;
}

export function cleanOutline(points: [number, number][], spacing = 0.025): [number, number][] {
  const out: [number, number][] = [];
  for (const point of points) {
    if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) {
      throw new Error('轮廓坐标无效');
    }
    const last = out.at(-1);
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) >= spacing) {
      out.push([point[0], point[1]]);
    }
  }
  const last = out.at(-1);
  if (out.length > 2 && last && Math.hypot(out[0][0] - last[0], out[0][1] - last[1]) < spacing) {
    out.pop();
  }
  return out;
}

const cross = (a: [number, number], b: [number, number], c: [number, number]) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

function segmentsCross(a: [number, number], b: [number, number], c: [number, number], d: [number, number]): boolean {
  const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b);
  if (abC * abD < 0 && cdA * cdB < 0) return true;
  const on = (p: [number, number], x: [number, number], y: [number, number]) =>
    Math.abs(cross(x, y, p)) < 1e-9
    && p[0] >= Math.min(x[0], y[0]) - 1e-9 && p[0] <= Math.max(x[0], y[0]) + 1e-9
    && p[1] >= Math.min(x[1], y[1]) - 1e-9 && p[1] <= Math.max(x[1], y[1]) + 1e-9;
  return on(c, a, b) || on(d, a, b) || on(a, c, d) || on(b, c, d);
}

export function validateOutline(points: [number, number][]): string | null {
  if (points.length < 3) return '请先画出一个闭合洞型，或用点选方式添加至少三个点。';
  if (points.length > 600) return '轮廓采样过多，请清除后用一次连续笔画重新勾画。';
  if (points.some((p) => p.length !== 2 || !p.every(Number.isFinite))) return '轮廓坐标无效，请重新勾画。';
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 2; j < points.length; j++) {
      if (i === 0 && j === points.length - 1) continue;
      if (segmentsCross(points[i], points[(i + 1) % points.length], points[j], points[(j + 1) % points.length])) {
        return '轮廓有交叉或重叠，请撤销或重新勾画一个简单闭合区域。';
      }
    }
  }
  if (Math.abs(signedArea(points)) < 0.15) return '轮廓面积太小，请在牙冠上画出可辨认的入口区域。';
  return null;
}

export function referenceOutline(plan: EndoPlan): [number, number][] {
  return plan.outline.map((p) => [p[0] + plan.center[0], p[1] + plan.center[1]]);
}

/* Scanline polygon evaluator ported verbatim from v1.5.17 (gpEval). */
function bounds2D(poly: [number, number][]) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of poly) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minY, maxY };
}

function scanlineIntervals(poly: [number, number][], y: number): [number, number][] {
  const hits: [number, number][] = [];
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[j];
    const [c, d] = poly[i];
    if (b <= y && d > y) hits.push([a + ((y - b) * (c - a)) / (d - b), 1]);
    else if (d <= y && b > y) hits.push([a + ((y - b) * (c - a)) / (d - b), -1]);
  }
  if (hits.length < 2) return [];
  hits.sort((u, v) => u[0] - v[0]);
  const intervals: [number, number][] = [];
  let winding = 0;
  let start = 0;
  for (const [x, delta] of hits) {
    const prev = winding;
    winding += delta;
    if (prev === 0 && winding !== 0) start = x;
    else if (prev !== 0 && winding === 0 && x > start) intervals.push([start, x]);
  }
  return intervals;
}

function intervalsLen(v: [number, number][]): number {
  let sum = 0;
  for (const [a, b] of v) sum += b - a;
  return sum;
}

function intervalsIntersectLen(A: [number, number][], B: [number, number][]): number {
  let i = 0, j = 0, sum = 0;
  while (i < A.length && j < B.length) {
    const a = Math.max(A[i][0], B[j][0]);
    const b = Math.min(A[i][1], B[j][1]);
    if (b > a) sum += b - a;
    if (A[i][1] < B[j][1]) i++;
    else j++;
  }
  return sum;
}

function polyArea(poly: [number, number][], slices = 240): number {
  if (!poly || poly.length < 3) return 0;
  const { minY, maxY } = bounds2D(poly);
  if (!(maxY > minY)) return 0;
  const dy = (maxY - minY) / slices;
  let total = 0;
  for (let i = 0; i < slices; i++) total += intervalsLen(scanlineIntervals(poly, minY + (i + 0.5) * dy));
  return total * dy;
}

function polyIntersectArea(A: [number, number][], B: [number, number][], slices = 240): number {
  if (!A || A.length < 3 || !B || B.length < 3) return 0;
  const a = bounds2D(A), b = bounds2D(B);
  const y0 = Math.max(a.minY, b.minY), y1 = Math.min(a.maxY, b.maxY);
  if (!(y1 > y0) || a.maxX <= b.minX || b.maxX <= a.minX) return 0;
  const dy = (y1 - y0) / slices;
  let total = 0;
  for (let i = 0; i < slices; i++) {
    const y = y0 + (i + 0.5) * dy;
    const u = scanlineIntervals(A, y);
    if (!u.length) continue;
    const v = scanlineIntervals(B, y);
    if (v.length) total += intervalsIntersectLen(u, v);
  }
  return total * dy;
}

export function evaluateOutline(student: [number, number][], ref: [number, number][]): EndoRating {
  const refArea = polyArea(ref);
  const studentArea = polyArea(student);
  const minValid = Math.min(0.08, refArea * 0.03);
  if (!student || student.length < 3 || studentArea < minValid || !(refArea > 0)) {
    return {
      grade: '不合格',
      short: '×',
      code: 'fail',
      valid: false,
      summary: '未形成有效闭合开髓口',
      detail: '绘制点数不足或面积过小，请围绕预期开髓口画出一个完整闭合区域。',
      metrics: { coverage: 0, outsideRatio: 1, iou: 0, studentArea, refArea, interArea: 0 },
    };
  }
  const interArea = Math.min(studentArea, refArea, polyIntersectArea(student, ref));
  const coverage = Math.min(1, interArea / refArea);
  const outsideRatio = Math.max(0, Math.min(1, 1 - interArea / studentArea));
  const unionArea = studentArea + refArea - interArea;
  const iou = unionArea > 0 ? Math.min(1, interArea / unionArea) : 0;
  const pc = (x: number) => Math.round(x * 100);
  const metrics = { coverage, outsideRatio, iou, studentArea, refArea, interArea };

  if (outsideRatio >= 0.5) {
    return {
      grade: '不合格',
      short: '×',
      code: 'fail',
      valid: true,
      summary: '一半及以上位于参考边界外',
      detail: `有 ${pc(outsideRatio)}% 的绘制区域超出参考开髓口边界（覆盖参考 ${pc(coverage)}%），位置偏移明显或范围过大，建议结合教材示范重新定位。`,
      metrics,
    };
  }
  if (coverage >= 0.7 && outsideRatio <= 0.18 && iou >= 0.65) {
    return {
      grade: '优',
      short: '优',
      code: 'excellent',
      valid: true,
      summary: '与参考开髓口高度接近',
      detail: `覆盖参考区域 ${pc(coverage)}%，越界仅 ${pc(outsideRatio)}%（综合吻合度 ${pc(iou)}%），入口位置、形态与范围把握准确。`,
      metrics,
    };
  }
  if (outsideRatio <= 0.1) {
    return {
      grade: '良',
      short: '良',
      code: 'good',
      valid: true,
      summary: '在正确开髓口内，但范围偏小',
      detail: `基本保持在参考边界内（越界 ${pc(outsideRatio)}%），但仅覆盖参考区域的 ${pc(coverage)}%，建议适当向四周扩口以充分揭除髓室顶。`,
      metrics,
    };
  }
  return {
    grade: '中',
    short: '中',
    code: 'fair',
    valid: true,
    summary: '已超出参考开髓口边界',
    detail: `有 ${pc(outsideRatio)}% 的绘制区域超出参考边界（覆盖参考 ${pc(coverage)}%），请注意控制开髓边界、避免过多磨除健康牙体组织。`,
    metrics,
  };
}
