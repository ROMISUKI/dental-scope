import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { MotionState } from './motion';
import type { DecodedEndoTooth } from './types';

const COLORS: Record<string, string> = {
  enamel: '#f5eee0',
  'dentin-coronal': '#d9b478',
  'dentin-radicular': '#d9b478',
  cementum: '#d9c8a5',
  cavity: '#c23e50',
};

interface DrawableLayer {
  group: THREE.Group;
  layer: string;
  surface: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  back: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  front: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  cap: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  capGeometry: THREE.PlaneGeometry;
}

export type EndoViewMode = 'surface' | 'transparent' | 'cavity' | 'layers';
export type EndoSectionAxis = 'md' | 'bl' | 'h';
export type EndoCameraView = 'default' | 'access' | 'side' | 'demo';

export class EndoToothViewer {
  container: HTMLElement;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  practiceCamera: THREE.OrthographicCamera;
  controls: OrbitControls;
  tooth: THREE.Group;
  posteriorTool: THREE.Group;
  anteriorTool: THREE.Group;
  tool: THREE.Group;
  plane: THREE.Plane;
  geometries = new Map<number, THREE.BufferGeometry>();
  drawables: DrawableLayer[] = [];
  data: DecodedEndoTooth | null = null;
  stage = -1;
  mode: EndoViewMode = 'surface';
  sectionEnabled = false;
  sectionAxis: EndoSectionAxis = 'md';
  sectionPercent = 0;
  flipped = false;
  hiddenLayers = new Set<string>();
  practiceActive = false;
  occlusalView = false;
  practiceFrame: { center: [number, number]; halfHeight: number; halfWidth: number } | null = null;
  lastMotion: MotionState | null = null;
  private controlsPending = false;
  private renderPending = false;
  private rafId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private onKeyDown: (e: KeyboardEvent) => void;

  constructor(container: HTMLElement, onInteraction: () => void) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setClearColor('#eef3f6', 0);
    this.renderer.localClippingEnabled = true;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.domElement.className = 'endo-canvas';
    this.renderer.domElement.setAttribute('role', 'img');
    this.renderer.domElement.setAttribute('aria-label', '开髓三维视区。拖动旋转，滚轮缩放。');
    this.renderer.domElement.tabIndex = 0;
    container.prepend(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 500);
    this.practiceCamera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 500);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.minDistance = 15;
    this.controls.maxDistance = 130;
    this.controls.enablePan = true;
    this.controls.addEventListener('start', () => {
      this.occlusalView = false;
      this.requestRender();
      onInteraction();
    });
    this.controls.addEventListener('change', () => {
      this.controlsPending = true;
      this.requestRender();
    });

    this.onKeyDown = (event: KeyboardEvent) => {
      const steps: Record<string, [number, number]> = {
        ArrowLeft: [-0.12, 0],
        ArrowRight: [0.12, 0],
        ArrowUp: [0, -0.12],
        ArrowDown: [0, 0.12],
      };
      if (steps[event.key]) {
        event.preventDefault();
        this.orbit(steps[event.key][0], steps[event.key][1]);
      }
      if (['+', '=', '-', '_'].includes(event.key)) {
        event.preventDefault();
        this.zoom(['+', '='].includes(event.key) ? 0.86 : 1.16);
      }
    };
    this.renderer.domElement.addEventListener('keydown', this.onKeyDown);

    this.scene.add(new THREE.HemisphereLight('#ffffff', '#b1bac7', 1.2));
    for (const [pos, intensity, color] of [
      [[20, 35, 35], 2.6, '#fff7e8'],
      [[-30, 12, 20], 0.8, '#d6e6ff'],
      [[8, 20, -30], 1.6, '#ffffff'],
    ] as const) {
      const light = new THREE.DirectionalLight(color, intensity);
      light.position.set(pos[0], pos[1], pos[2]);
      this.scene.add(light);
    }

    this.tooth = new THREE.Group();
    this.scene.add(this.tooth);
    this.posteriorTool = this.makeTool();
    this.anteriorTool = this.makeAnteriorTool();
    this.tool = this.posteriorTool;
    this.scene.add(this.posteriorTool, this.anteriorTool);
    this.plane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  private makeTool(): THREE.Group {
    const group = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: '#aab4c0', metalness: 0.82, roughness: 0.27 });
    const dark = new THREE.MeshStandardMaterial({ color: '#314456', metalness: 0.6, roughness: 0.3 });
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.58, 24, 16), steel);
    tip.scale.y = 1.55;
    tip.position.y = 0.65;
    group.add(tip);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 7.5, 16), steel);
    shaft.position.y = 5.1;
    group.add(shaft);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 0.85, 5, 32), steel);
    body.position.y = 11.25;
    group.add(body);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.65, 28), dark);
    collar.position.y = 8.9;
    group.add(collar);
    const lineMaterial = new THREE.LineBasicMaterial({ color: '#42515e' });
    for (let i = 0; i < 6; i++) {
      const pts = Array.from({ length: 18 }, (_, j) => {
        const a = (i * Math.PI) / 3 + j * 0.14;
        const t = j / 17;
        const r = Math.sqrt(Math.max(0, 1 - (t * 1.7 - 0.85) ** 2)) * 0.585;
        return new THREE.Vector3(Math.cos(a) * r, 0.65 + (t * 1.7 - 0.85) * 0.9, Math.sin(a) * r);
      });
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMaterial));
    }
    group.visible = false;
    return group;
  }

  private makeAnteriorTool(): THREE.Group {
    const group = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: '#8d9eae', metalness: 0.78, roughness: 0.3 });
    const head = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), steel);
    const neck = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), steel);
    const cutting = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24), steel);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20), steel);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 0.85, 5, 32), steel);
    body.position.y = 15;
    group.add(head, neck, cutting, shaft, body);
    group.userData.parts = { head, neck, cutting, shaft };
    group.visible = false;
    return group;
  }

  resize() {
    if (this.disposed) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (!width || !height) return;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.practiceActive || this.occlusalView) this.fitPractice();
    else if (this.mode === 'layers') this.fitLayers();
    this.requestRender();
    this.container.dispatchEvent(new CustomEvent('endo-viewer-resize'));
  }

  load(data: DecodedEndoTooth) {
    this.clear();
    this.practiceActive = false;
    this.controls.enabled = true;
    this.data = data;
    this.stage = -1;
    this.tool = data.plan.clinicalMotion || data.plan.anterior ? this.anteriorTool : this.posteriorTool;
    this.setStage(0);
    this.setView('default');
    this.setSection(false, 'md', 0, false);
    this.setMode('surface');
  }

  private geometry(index: number): THREE.BufferGeometry {
    let geo = this.geometries.get(index);
    if (!geo) {
      const source = this.data!.geometries[index];
      geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(source.positions, 3));
      geo.setIndex(new THREE.BufferAttribute(source.indices, 1));
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      this.geometries.set(index, geo);
    }
    return geo;
  }

  private removeDrawables() {
    for (const item of this.drawables) {
      this.tooth.remove(item.group);
      item.surface.material.dispose();
      item.back.material.dispose();
      item.front.material.dispose();
      item.cap.material.dispose();
      item.capGeometry.dispose();
    }
    this.drawables = [];
  }

  setStage(stage: number) {
    if (!this.data || this.stage === stage) return;
    this.stage = stage;
    const indices = [...this.data.stages[stage], this.data.cavityIndex];
    if (this.drawables.length) {
      for (let i = 0; i < indices.length; i++) {
        const item = this.drawables[i];
        const geo = this.geometry(indices[i]);
        item.surface.geometry = item.back.geometry = item.front.geometry = geo;
      }
      this.requestRender();
      return;
    }
    for (let i = 0; i < indices.length; i++) {
      const index = indices[i];
      const layer = this.data.geometries[index].layer;
      const geo = this.geometry(index);
      const group = new THREE.Group();
      const material = new THREE.MeshStandardMaterial({
        color: COLORS[layer] ?? '#e0d6c2',
        roughness: layer === 'enamel' ? 0.28 : layer === 'cavity' ? 0.36 : layer === 'cementum' ? 0.52 : 0.48,
        metalness: 0,
        side: THREE.FrontSide,
        clippingPlanes: [],
      });
      const surface = new THREE.Mesh(geo, material);
      surface.renderOrder = 100 + i;
      group.add(surface);

      const stencilBase = {
        colorWrite: false,
        depthWrite: false,
        depthTest: false,
        stencilWrite: true,
        stencilFunc: THREE.AlwaysStencilFunc,
        clippingPlanes: [this.plane],
      };
      const back = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          ...stencilBase,
          side: THREE.BackSide,
          stencilFail: THREE.IncrementWrapStencilOp,
          stencilZFail: THREE.IncrementWrapStencilOp,
          stencilZPass: THREE.IncrementWrapStencilOp,
        }),
      );
      const front = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          ...stencilBase,
          side: THREE.FrontSide,
          stencilFail: THREE.DecrementWrapStencilOp,
          stencilZFail: THREE.DecrementWrapStencilOp,
          stencilZPass: THREE.DecrementWrapStencilOp,
        }),
      );
      back.renderOrder = i * 3;
      front.renderOrder = i * 3 + 1;
      group.add(back, front);

      const capGeometry = new THREE.PlaneGeometry(100, 100);
      const cap = new THREE.Mesh(
        capGeometry,
        new THREE.MeshStandardMaterial({
          color: COLORS[layer] ?? '#e0d6c2',
          roughness: 0.72,
          side: THREE.DoubleSide,
          stencilWrite: true,
          stencilRef: 0,
          stencilFunc: THREE.NotEqualStencilFunc,
          stencilFail: THREE.ReplaceStencilOp,
          stencilZFail: THREE.ReplaceStencilOp,
          stencilZPass: THREE.ReplaceStencilOp,
        }),
      );
      cap.renderOrder = i * 3 + 2;
      cap.onAfterRender = (renderer) => renderer.clearStencil();
      group.add(cap);

      this.drawables.push({ group, layer, surface, back, front, cap, capGeometry });
      this.tooth.add(group);
    }
    this.updateVisibility();
    this.updatePlane();
    this.requestRender();
  }

  setMode(mode: EndoViewMode) {
    this.mode = mode;
    this.controls.maxDistance = mode === 'layers' ? 250 : 130;
    if (mode === 'layers') this.fitLayers();
    else for (const { group } of this.drawables) group.position.set(0, 0, 0);
    this.updateVisibility();
    this.requestRender();
  }

  setLayers(visible: string[]) {
    this.hiddenLayers = new Set(this.drawables.map((item) => item.layer).filter((layer) => !visible.includes(layer)));
    this.updateVisibility();
    this.requestRender();
  }

  fitLayers() {
    if (!this.data || !this.drawables.length) return;
    const { min, max } = this.data.bounds;
    const toothWidth = Math.max(max[0] - min[0], max[2] - min[2]);
    const height = max[1] - min[1];
    const mid = (min[1] + max[1]) / 2;
    const pitch = toothWidth * 1.27;
    const positions = [[-1, 0.54], [0, 0.54], [1, 0.54], [-0.5, -0.54], [0.5, -0.54]];
    this.drawables.forEach(({ group }, i) => {
      const pos = positions[i] ?? [0, 0];
      group.position.set(pos[0] * pitch, pos[1] * height, 0);
    });
    const aspect = Math.max(0.25, this.camera.aspect);
    const distance = Math.max(height * 1.2, (pitch + toothWidth * 0.6) / aspect) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) + toothWidth;
    this.controls.target.set(0, mid, 0);
    this.camera.position.set(0, mid, distance);
    this.controls.update();
  }

  updateVisibility() {
    for (const item of this.drawables) {
      const cavity = item.layer === 'cavity';
      item.group.visible = this.mode === 'layers'
        ? !this.hiddenLayers.has(item.layer)
        : cavity
          ? this.mode !== 'surface'
          : this.mode !== 'cavity';
      const ghost = !cavity && this.mode === 'transparent';
      item.surface.material.transparent = ghost;
      item.surface.material.opacity = ghost ? 0.16 : 1;
      item.surface.material.depthWrite = !ghost;
      item.surface.renderOrder = ghost ? 200 : 100;
      item.surface.material.clippingPlanes = this.sectionEnabled ? [this.plane] : [];
      item.surface.material.needsUpdate = true;
      item.back.visible = item.front.visible = item.cap.visible = this.sectionEnabled;
    }
  }

  setSection(enabled: boolean, axis: EndoSectionAxis = this.sectionAxis, percent = this.sectionPercent, flipped: boolean | null = this.flipped): boolean {
    this.sectionEnabled = enabled;
    this.sectionAxis = axis;
    this.sectionPercent = percent;
    this.flipped = flipped ?? false;
    this.updatePlane();
    if (enabled && flipped === null) this.flipped = this.plane.distanceToPoint(this.camera.position) > 0;
    this.updatePlane();
    this.updateVisibility();
    this.requestRender();
    return this.flipped;
  }

  private updatePlane() {
    if (!this.data) return;
    const axis = this.sectionAxis === 'md' ? 0 : this.sectionAxis === 'bl' ? 2 : 1;
    const n = new THREE.Vector3().setComponent(axis, this.flipped ? -1 : 1);
    const { min, max } = this.data.bounds;
    const at = (min[axis] + max[axis]) / 2 + ((max[axis] - min[axis]) * this.sectionPercent) / 205;
    this.plane.set(n, -at * n.getComponent(axis));
    const point = n.clone().multiplyScalar(-this.plane.constant);
    for (const item of this.drawables) {
      item.cap.position.copy(point);
      item.cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    }
  }

  motion(state: MotionState, showTool: boolean) {
    if (!this.data) return;
    this.setStage(state.stage);
    this.tool.visible = this.mode !== 'layers' && showTool && state.toolVisible;
    this.tool.position.fromArray(state.position);
    if (this.data.plan.clinicalMotion || this.data.plan.anterior) {
      const parts = this.tool.userData.parts as { head: THREE.Mesh; neck: THREE.Mesh; cutting: THREE.Mesh; shaft: THREE.Mesh };
      parts.head.scale.setScalar(state.headRadius);
      parts.neck.scale.setScalar(state.headRadius);
      parts.neck.position.y = state.headLength;
      parts.neck.visible = parts.cutting.visible = state.headLength > 0;
      parts.cutting.scale.set(state.headRadius, state.headLength, state.headRadius);
      parts.cutting.position.y = state.headLength / 2;
      const start = state.headLength + state.headRadius * 0.65;
      parts.shaft.scale.set(state.shaftRadius, 12.5 - start, state.shaftRadius);
      parts.shaft.position.y = (12.5 + start) / 2;
    }
    const orientation = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3().fromArray(state.direction),
    );
    this.tool.quaternion.copy(orientation).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), state.spin));
    this.lastMotion = state;
    this.requestRender();
  }

  setView(view: EndoCameraView) {
    if (!this.data) return;
    this.setPractice(false);
    this.occlusalView = view === 'access' && Boolean(this.data.plan.clinicalMotion || this.data.plan.openings || this.data.plan.lingualHorn);
    if (this.occlusalView) this.fitPractice();
    const box = this.data.bounds;
    const target = new THREE.Vector3(0, (box.min[1] + box.max[1]) / 2 + 0.6, 0);
    let direction: THREE.Vector3;
    if (view === 'demo') {
      target.fromArray(this.data.plan.anterior ? this.data.plan.entry : this.data.plan.target);
      direction = this.data.plan.anterior
        ? new THREE.Vector3(-0.38, 0.14, 1).normalize()
        : new THREE.Vector3()
          .fromArray(this.data.plan.direction)
          .multiplyScalar(0.95)
          .addScaledVector(new THREE.Vector3().fromArray(this.data.plan.u), 0.5)
          .addScaledVector(new THREE.Vector3().fromArray(this.data.plan.v), 0.28)
          .normalize();
    } else if (view === 'access') {
      target.fromArray(this.data.plan.target);
      direction = new THREE.Vector3()
        .fromArray(this.data.plan.direction)
        .addScaledVector(new THREE.Vector3().fromArray(this.data.plan.v), 0.12)
        .normalize();
    } else if (view === 'side') {
      direction = new THREE.Vector3(0, 0.18, 1).normalize();
    } else {
      direction = new THREE.Vector3(this.data.plan.anterior ? -0.68 : 0.72, 0.56, 1).normalize();
    }
    const height = box.max[1] - box.min[1];
    const widthCorrection = Math.max(1, 0.8 / Math.max(0.25, this.camera.aspect));
    const distance = Math.max(42, height * 2.25 * widthCorrection);
    const damping = this.controls.enableDamping;
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = damping;
    this.controls.target.copy(target);
    this.camera.position.copy(target).addScaledVector(direction, distance);
    this.camera.up.set(0, 1, 0);
    this.controls.update();
    this.controlsPending = false;
    this.requestRender();
  }

  orbit(theta: number, phi: number) {
    if (this.practiceActive) return;
    this.occlusalView = false;
    const offset = this.camera.position.clone().sub(this.controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta += theta;
    spherical.phi = THREE.MathUtils.clamp(spherical.phi + phi, 0.07, Math.PI - 0.07);
    this.camera.position.copy(this.controls.target).add(new THREE.Vector3().setFromSpherical(spherical));
    this.controls.update();
    this.requestRender();
  }

  zoom(factor: number) {
    if (this.practiceActive) return;
    this.occlusalView = false;
    const offset = this.camera.position.clone().sub(this.controls.target).multiplyScalar(factor);
    offset.setLength(THREE.MathUtils.clamp(offset.length(), this.controls.minDistance, this.controls.maxDistance));
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    this.requestRender();
  }

  requestRender() {
    if (this.renderPending || this.disposed) return;
    this.renderPending = true;
    this.rafId = requestAnimationFrame(() => {
      this.renderPending = false;
      if (this.disposed) return;
      if (this.controlsPending) {
        this.controlsPending = false;
        this.controls.update();
      }
      this.renderer.render(this.scene, this.practiceActive || this.occlusalView ? this.practiceCamera : this.camera);
    });
  }

  setPractice(enabled: boolean) {
    this.occlusalView = false;
    this.practiceActive = enabled;
    this.controls.enabled = !enabled;
    if (enabled) {
      const damping = this.controls.enableDamping;
      this.controls.enableDamping = false;
      this.controls.update();
      this.controls.enableDamping = damping;
      this.controlsPending = false;
      this.fitPractice();
      this.tool.visible = false;
    }
    this.requestRender();
  }

  fitPractice() {
    if (!this.data) return;
    const { plan } = this.data;
    const { min, max } = plan.practice;
    const center = this.occlusalView ? plan.center : plan.practice.center;
    const aspect = this.container.clientWidth / Math.max(1, this.container.clientHeight);
    const halfHeight = Math.max((max[1] - min[1]) * 0.66, ((max[0] - min[0]) * 0.66) / aspect);
    this.practiceFrame = { center: [center[0], center[1]], halfHeight, halfWidth: halfHeight * aspect };
    const cam = this.practiceCamera;
    cam.left = -halfHeight * aspect;
    cam.right = halfHeight * aspect;
    cam.top = halfHeight;
    cam.bottom = -halfHeight;
    const target = new THREE.Vector3()
      .fromArray(plan.u)
      .multiplyScalar(center[0])
      .addScaledVector(new THREE.Vector3().fromArray(plan.v), center[1]);
    cam.position.copy(target).addScaledVector(new THREE.Vector3().fromArray(plan.direction), 65);
    cam.up.fromArray(plan.v);
    cam.lookAt(target);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  projectPractice(point: [number, number]): [number, number] {
    const frame = this.practiceFrame!;
    return [
      ((point[0] - frame.center[0] + frame.halfWidth) / (frame.halfWidth * 2)) * this.container.clientWidth,
      ((frame.halfHeight - point[1] + frame.center[1]) / (frame.halfHeight * 2)) * this.container.clientHeight,
    ];
  }

  practicePoint(x: number, y: number): [number, number] {
    const frame = this.practiceFrame!;
    return [
      frame.center[0] + ((x / this.container.clientWidth) * 2 - 1) * frame.halfWidth,
      frame.center[1] + (1 - (y / this.container.clientHeight) * 2) * frame.halfHeight,
    ];
  }

  clear() {
    this.removeDrawables();
    for (const geo of this.geometries.values()) geo.dispose();
    this.geometries.clear();
    this.tool.visible = false;
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('keydown', this.onKeyDown);
    this.clear();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
