import { cleanOutline, validateOutline } from './outline';
import type { EndoToothViewer } from './viewer';

const SVG_NS = 'http://www.w3.org/2000/svg';

export class EndoPracticeOverlay {
  viewer: EndoToothViewer;
  svg: SVGSVGElement;
  points: [number, number][] = [];
  history: [number, number][][] = [];
  mode: 'freehand' | 'point' = 'freehand';
  editable = false;
  standard: [number, number][] | null = null;
  showRegions = false;
  private penDown = false;
  private cursor: [number, number] | null = null;
  private container: HTMLElement;
  private onChange: (pts: [number, number][]) => void;
  private onMessage: (msg: string) => void;
  private onResize = () => this.render();

  constructor(
    container: HTMLElement,
    viewer: EndoToothViewer,
    onChange: (pts: [number, number][]) => void,
    onMessage: (msg: string) => void,
  ) {
    this.container = container;
    this.viewer = viewer;
    this.onChange = onChange;
    this.onMessage = onMessage;
    this.svg = document.createElementNS(SVG_NS, 'svg');
    this.svg.setAttribute('class', 'endo-practice-overlay');
    this.svg.setAttribute('aria-label', '开髓洞型绘图区。自由画可拖动，点选可逐点点击。');
    this.svg.setAttribute('role', 'application');
    this.svg.setAttribute('tabindex', '0');
    container.append(this.svg);

    this.svg.addEventListener('pointerdown', (e) => this.down(e));
    this.svg.addEventListener('pointermove', (e) => this.move(e));
    this.svg.addEventListener('pointerup', (e) => this.up(e));
    this.svg.addEventListener('pointercancel', (e) => this.up(e));
    this.svg.addEventListener('keydown', (e) => this.key(e));
    container.addEventListener('endo-viewer-resize', this.onResize);
  }

  load(points: [number, number][], editable: boolean, standard: [number, number][] | null = null, validOverride: boolean | null = null) {
    this.points = points.map((p) => [p[0], p[1]]);
    this.editable = editable;
    this.standard = standard;
    this.history = [];
    this.penDown = false;
    this.cursor = null;
    this.showRegions = Boolean(standard) && (validOverride !== null ? validOverride : !validateOutline(this.points));
    this.svg.style.pointerEvents = editable ? 'auto' : 'none';
    this.svg.tabIndex = editable ? 0 : -1;
    this.render();
  }

  setVisible(visible: boolean) {
    this.svg.toggleAttribute('hidden', !visible);
    this.render();
  }

  setMode(mode: 'freehand' | 'point') {
    this.mode = mode;
    this.penDown = false;
    this.onMessage(
      mode === 'point'
        ? '逐点点击勾边，提交时自动闭合；也可用方向键移动光标、回车加点。'
        : '在牙冠上拖动画入口轮廓，松开后自动闭合；支持撤销或清除。',
    );
  }

  private save() {
    this.history.push(this.points.map((p) => [p[0], p[1]]));
    if (this.history.length > 20) this.history.shift();
  }

  private changed() {
    this.onChange(this.points.map((p) => [p[0], p[1]]));
    this.render();
  }

  undo() {
    if (!this.editable) return;
    this.points = this.history.pop() ?? [];
    this.changed();
  }

  clear() {
    if (!this.editable || !this.points.length) return;
    this.save();
    this.points = [];
    this.changed();
  }

  private at(event: PointerEvent): [number, number] {
    const box = this.svg.getBoundingClientRect();
    return this.viewer.practicePoint(event.clientX - box.left, event.clientY - box.top);
  }

  private add(point: [number, number]): boolean {
    if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) {
      this.onMessage('绘图区尚未就绪，请稍后再画。');
      return false;
    }
    if (this.points.length >= 4096) this.points = this.points.filter((_, i) => i % 2 === 0);
    const last = this.points.at(-1);
    if (!last || Math.hypot(last[0] - point[0], last[1] - point[1]) >= 0.065) {
      this.points.push(point);
    }
    return true;
  }

  private down(event: PointerEvent) {
    if (!this.editable || event.button !== 0 || !this.viewer.practiceFrame) return;
    event.preventDefault();
    this.svg.focus();
    const point = this.at(event);
    this.save();
    if (this.mode === 'freehand') {
      this.points = [];
      this.penDown = true;
      this.svg.setPointerCapture(event.pointerId);
    }
    this.add(point);
    this.changed();
  }

  private move(event: PointerEvent) {
    if (!this.editable || !this.penDown || this.mode !== 'freehand' || !this.viewer.practiceFrame) return;
    const samples = event.getCoalescedEvents?.().length ? event.getCoalescedEvents() : [event];
    for (const sample of samples) this.add(this.at(sample));
    this.changed();
  }

  private up(event: PointerEvent) {
    if (!this.penDown) return;
    this.penDown = false;
    if (this.svg.hasPointerCapture(event.pointerId)) this.svg.releasePointerCapture(event.pointerId);
    this.points = cleanOutline(this.points);
    this.changed();
  }

  private key(event: KeyboardEvent) {
    if (!this.editable || !this.viewer.data) return;
    const dirs: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    };
    const dir = dirs[event.key];
    if (dir) {
      event.preventDefault();
      this.mode = 'point';
      this.cursor ??= [...this.viewer.data.plan.practice.center];
      const delta = event.shiftKey ? 0.5 : 0.15;
      this.cursor = [this.cursor[0] + dir[0] * delta, this.cursor[1] + dir[1] * delta];
      this.render();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.save();
      this.add(this.cursor ?? [...this.viewer.data.plan.practice.center]);
      this.changed();
    } else if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();
      this.undo();
    }
  }

  render() {
    if (this.svg.hasAttribute('hidden') || !this.viewer.practiceFrame) return;
    const width = this.viewer.container.clientWidth;
    const height = this.viewer.container.clientHeight;
    if (!width || !height) return;
    this.svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

    const buildPath = (pts: [number, number][]) => {
      const projected = pts.map((pt) => this.viewer.projectPractice(pt).map((v) => v.toFixed(2)).join(','));
      if (!projected.length) return '';
      return `M${projected.join(' L')}${projected.length === 1 ? ` L${projected[0]}` : projected.length >= 3 && !this.penDown ? ' Z' : ''}`;
    };

    const student = buildPath(this.points);
    const standard = this.standard ? buildPath(this.standard) : '';
    this.svg.innerHTML = `${
      this.showRegions
        ? `<defs>
            <mask id="endo-not-student"><rect width="100%" height="100%" fill="white"/><path d="${student}" fill="black"/></mask>
            <mask id="endo-not-ref"><rect width="100%" height="100%" fill="white"/><path d="${standard}" fill="black"/></mask>
          </defs>
          <path class="endo-missing-region" d="${standard}" mask="url(#endo-not-student)"/>
          <path class="endo-extra-region" d="${student}" mask="url(#endo-not-ref)"/>`
        : ''
    }${standard ? `<path class="endo-ref-outline" d="${standard}"/>` : ''}<path class="endo-student-outline" d="${student}"/>`;

    if (this.mode === 'point' && this.editable) {
      for (const pt of this.points) {
        const [x, y] = this.viewer.projectPractice(pt);
        const circle = document.createElementNS(SVG_NS, 'circle');
        circle.setAttribute('cx', String(x));
        circle.setAttribute('cy', String(y));
        circle.setAttribute('r', '3.5');
        circle.setAttribute('fill', '#3346f0');
        this.svg.append(circle);
      }
    }
    if (this.cursor && this.editable) {
      const [x, y] = this.viewer.projectPractice(this.cursor);
      const cross = document.createElementNS(SVG_NS, 'path');
      cross.setAttribute('d', `M${x - 7},${y}h14 M${x},${y - 7}v14`);
      cross.setAttribute('class', 'endo-drawing-cursor');
      this.svg.append(cross);
    }
  }

  dispose() {
    this.container.removeEventListener('endo-viewer-resize', this.onResize);
    this.svg.remove();
  }
}
