import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { actions, useApp } from '../state/store';
import { loadEndoCatalog, loadEndoTooth } from './format';
import { DURATION, STAGES, progressForStage, stateAt } from './motion';
import { evaluateOutline, referenceOutline } from './outline';
import { EndoPracticeOverlay } from './practice';
import type { DecodedEndoTooth, EndoAttempt, EndoCatalogTooth } from './types';
import { EndoToothViewer, type EndoCameraView, type EndoSectionAxis, type EndoViewMode } from './viewer';
import './endo.css';

type LessonMode = 'practice' | 'teach';
type ExercisePhase = 'teach' | 'draw' | 'demo' | 'compare' | 'explore';

const QUADRANTS: { id: string; title: string; subtitle: string; ids: string[] }[] = [
  { id: 'q1', title: '患者右上', subtitle: '上颌右 (Q1)', ids: ['17', '16', '15', '14', '13', '12', '11'] },
  { id: 'q2', title: '患者左上', subtitle: '上颌左 (Q2)', ids: ['21', '22', '23', '24', '25', '26', '27'] },
  { id: 'q4', title: '患者右下', subtitle: '下颌右 (Q4)', ids: ['47', '46', '45', '44', '43', '42', '41'] },
  { id: 'q3', title: '患者左下', subtitle: '下颌左 (Q3)', ids: ['31', '32', '33', '34', '35', '36', '37'] },
];

const LAYER_LABELS: { key: string; label: string; color: string }[] = [
  { key: 'enamel', label: '牙釉质', color: '#f5eee0' },
  { key: 'dentin-coronal', label: '冠牙本质', color: '#d9b478' },
  { key: 'dentin-radicular', label: '根牙本质', color: '#caa262' },
  { key: 'cementum', label: '牙骨质', color: '#d9c8a5' },
  { key: 'cavity', label: '髓腔形态', color: '#c23e50' },
];

const EMPTY_ATTEMPT: EndoAttempt = { points: [], submitted: false, completed: false, progress: 0, rating: null };

export function EndoPracticeMode() {
  const toothId = useApp((s) => s.endoToothId) || '36';
  const lang = useApp((s) => s.lang);
  const isZh = lang === 'zh';

  const [catalog, setCatalog] = useState<EndoCatalogTooth[]>([]);
  const [lesson, setLesson] = useState<LessonMode>('practice');
  const [exercise, setExercise] = useState<ExercisePhase>('draw');
  const [loadedToothId, setLoadedToothId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentData, setCurrentData] = useState<DecodedEndoTooth | null>(null);
  const [attempts, setAttempts] = useState<Record<string, EndoAttempt>>({});

  const [progress, setProgress] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(1);
  const [showTool, setShowTool] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<EndoViewMode>('surface');
  const [visibleLayers, setVisibleLayers] = useState<string[]>(LAYER_LABELS.map((l) => l.key));
  const [sectionEnabled, setSectionEnabled] = useState<boolean>(false);
  const [sectionAxis, setSectionAxis] = useState<EndoSectionAxis>('md');
  const [sectionPercent, setSectionPercent] = useState<number>(0);
  const [sectionFlipped, setSectionFlipped] = useState<boolean>(false);
  const [drawMode, setDrawMode] = useState<'freehand' | 'point'>('freehand');
  const [drawHint, setDrawHint] = useState<string>('在牙冠上拖动画出开髓口轮廓，松开后点击“提交并示范对比”。');
  const [leftCollapsed, setLeftCollapsed] = useState<boolean>(false);

  const loading = !error && loadedToothId !== toothId;

  const stageRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<EndoToothViewer | null>(null);
  const overlayRef = useRef<EndoPracticeOverlay | null>(null);
  const attemptsRef = useRef<Record<string, EndoAttempt>>({});
  const progressRef = useRef<number>(0);
  const playingRef = useRef<boolean>(false);
  const speedRef = useRef<number>(1);
  const showToolRef = useRef<boolean>(true);
  const lessonRef = useRef<LessonMode>('practice');
  const exerciseRef = useRef<ExercisePhase>('draw');
  const toothIdRef = useRef<string>(toothId);
  const currentDataRef = useRef<DecodedEndoTooth | null>(null);
  const rafRef = useRef<number>(0);
  const lastFrameRef = useRef<number>(0);

  useEffect(() => { attemptsRef.current = attempts; }, [attempts]);
  useEffect(() => { speedRef.current = speed; }, [speed]);
  useEffect(() => { showToolRef.current = showTool; }, [showTool]);
  useEffect(() => { lessonRef.current = lesson; }, [lesson]);
  useEffect(() => { exerciseRef.current = exercise; }, [exercise]);
  useEffect(() => { toothIdRef.current = toothId; }, [toothId]);

  const stopPlayback = useCallback(() => {
    playingRef.current = false;
    setPlaying(false);
    cancelAnimationFrame(rafRef.current);
  }, []);

  const syncViewerMotion = useCallback((p: number) => {
    const data = currentDataRef.current;
    const viewer = viewerRef.current;
    if (!data || !viewer) return;
    viewer.motion(stateAt(p, data.plan), showToolRef.current);
  }, []);

  const updateAttempt = useCallback((id: string, updater: (prev: EndoAttempt) => EndoAttempt) => {
    setAttempts((prev) => {
      const nextRec = updater(prev[id] ?? { ...EMPTY_ATTEMPT, points: [] });
      const next = { ...prev, [id]: nextRec };
      attemptsRef.current = next;
      return next;
    });
  }, []);

  const configureOverlayForPhase = useCallback((data: DecodedEndoTooth, ex: ExercisePhase, ls: LessonMode) => {
    const viewer = viewerRef.current;
    const overlay = overlayRef.current;
    if (!viewer || !overlay) return;
    const drawing = ex === 'draw';
    const comparing = ex === 'compare';
    const threeD = !drawing && !comparing;
    const rec = attemptsRef.current[data.id] ?? EMPTY_ATTEMPT;

    if (!threeD) {
      setViewMode('surface');
      viewer.setMode('surface');
      setSectionEnabled(false);
      viewer.setSection(false);
    }
    viewer.setPractice(!threeD);

    const ref = referenceOutline(data.plan);
    let rating = rec.rating;
    if (rec.submitted && !rating) {
      rating = evaluateOutline(rec.points, ref);
      updateAttempt(data.id, (prev) => ({ ...prev, rating }));
    }
    overlay.load(rec.points, drawing, comparing ? ref : null, rating ? rating.valid : null);
    overlay.setVisible(!threeD);

    if (ls === 'teach') {
      viewer.setView('default');
    } else if (ex === 'demo') {
      viewer.setView('demo');
    }
  }, [updateAttempt]);

  const catalogMap = useMemo(() => new Map(catalog.map((t) => [t.id, t])), [catalog]);

  // Load catalog on mount
  useEffect(() => {
    let alive = true;
    loadEndoCatalog()
      .then((cat) => {
        if (!alive) return;
        setCatalog(cat.teeth);
        if (!cat.teeth.some((t) => t.id === toothIdRef.current) && cat.teeth.length) {
          actions.setEndoToothId(cat.teeth.some((t) => t.id === '36') ? '36' : cat.teeth[0].id);
        }
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : '无法加载开髓目录');
      });
    return () => { alive = false; };
  }, []);

  // Mount Three.js EndoToothViewer + SVG PracticeOverlay once
  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;
    const viewer = new EndoToothViewer(container, () => {
      if (lessonRef.current === 'practice' && exerciseRef.current === 'demo') {
        stopPlayback();
        setExercise('explore');
      }
    });
    const overlay = new EndoPracticeOverlay(
      container,
      viewer,
      (pts) => {
        updateAttempt(toothIdRef.current, (prev) => ({ ...prev, points: pts }));
      },
      (msg) => setDrawHint(msg),
    );
    viewerRef.current = viewer;
    overlayRef.current = overlay;
    return () => {
      cancelAnimationFrame(rafRef.current);
      overlay.dispose();
      viewer.dispose();
      viewerRef.current = null;
      overlayRef.current = null;
    };
  }, [stopPlayback, updateAttempt]);

  const startPlayback = useCallback((autoCompareAtEnd: boolean) => {
    if (!currentDataRef.current) return;
    if (progressRef.current >= 1) {
      progressRef.current = 0;
      setProgress(0);
    }
    playingRef.current = true;
    setPlaying(true);
    lastFrameRef.current = performance.now();

    const tick = (now: number) => {
      if (!playingRef.current || !currentDataRef.current) return;
      const dt = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;
      const next = Math.min(1, progressRef.current + (dt * speedRef.current) / DURATION);
      progressRef.current = next;
      setProgress(next);
      syncViewerMotion(next);

      if (next >= 1) {
        playingRef.current = false;
        setPlaying(false);
        if (autoCompareAtEnd && lessonRef.current === 'practice') {
          const data = currentDataRef.current;
          updateAttempt(data.id, (prev) => ({ ...prev, progress: 1, completed: true }));
          setExercise('compare');
          configureOverlayForPhase(data, 'compare', 'practice');
        }
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(tick);
  }, [configureOverlayForPhase, syncViewerMotion, updateAttempt]);

  // Load selected tooth model asynchronously
  useEffect(() => {
    if (!catalog.length) return;
    let cancelled = false;
    playingRef.current = false;
    cancelAnimationFrame(rafRef.current);
    overlayRef.current?.setVisible(false);

    loadEndoTooth(toothId, catalogMap)
      .then((data) => {
        if (cancelled) return;
        currentDataRef.current = data;
        setCurrentData(data);
        setError(null);
        setPlaying(false);

        const viewer = viewerRef.current;
        if (viewer) viewer.load(data);

        const rec = attemptsRef.current[toothId] ?? EMPTY_ATTEMPT;
        const nextEx: ExercisePhase = lessonRef.current === 'teach'
          ? 'teach'
          : rec.submitted
            ? rec.completed ? 'compare' : 'demo'
            : 'draw';
        const nextProg = lessonRef.current === 'teach' ? 0 : nextEx === 'compare' ? 1 : rec.progress;

        progressRef.current = nextProg;
        setProgress(nextProg);
        setViewMode('surface');
        setVisibleLayers(LAYER_LABELS.map((l) => l.key));
        setSectionEnabled(false);
        setSectionAxis('md');
        setSectionPercent(0);
        setSectionFlipped(false);
        setExercise(nextEx);

        syncViewerMotion(nextProg);
        configureOverlayForPhase(data, nextEx, lessonRef.current);
        setLoadedToothId(toothId);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : '加载牙齿模型失败');
        }
      });

    return () => { cancelled = true; };
  }, [toothId, catalog, catalogMap, configureOverlayForPhase, syncViewerMotion]);

  // Update motion whenever showTool changes
  useEffect(() => {
    if (currentDataRef.current) syncViewerMotion(progressRef.current);
  }, [showTool, syncViewerMotion]);

  const switchLesson = (next: LessonMode) => {
    if (next === lesson) return;
    stopPlayback();
    setLesson(next);
    lessonRef.current = next;
    const data = currentDataRef.current;
    if (!data) return;
    const rec = attempts[data.id] ?? EMPTY_ATTEMPT;
    const nextEx: ExercisePhase = next === 'teach' ? 'teach' : rec.submitted ? (rec.completed ? 'compare' : 'demo') : 'draw';
    const nextProg = next === 'teach' ? 0 : nextEx === 'compare' ? 1 : rec.progress;
    progressRef.current = nextProg;
    setProgress(nextProg);
    setExercise(nextEx);
    syncViewerMotion(nextProg);
    configureOverlayForPhase(data, nextEx, next);
  };

  const onSubmitOutline = () => {
    const data = currentDataRef.current;
    if (!data) return;
    const rec = attempts[data.id] ?? EMPTY_ATTEMPT;
    const ref = referenceOutline(data.plan);
    const rating = evaluateOutline(rec.points, ref);
    updateAttempt(data.id, (prev) => ({
      ...prev,
      submitted: true,
      completed: false,
      rating,
      progress: 0,
    }));

    progressRef.current = 0;
    setProgress(0);
    setExercise('demo');
    syncViewerMotion(0);
    configureOverlayForPhase(data, 'demo', 'practice');
    startPlayback(true);
  };

  const onReplayDemo = () => {
    const data = currentDataRef.current;
    if (!data) return;
    stopPlayback();
    progressRef.current = 0;
    setProgress(0);
    setExercise('demo');
    syncViewerMotion(0);
    configureOverlayForPhase(data, 'demo', 'practice');
    startPlayback(true);
  };

  const onShowCompare = () => {
    const data = currentDataRef.current;
    if (!data) return;
    stopPlayback();
    updateAttempt(data.id, (prev) => ({ ...prev, completed: true, progress: 1 }));
    progressRef.current = 1;
    setProgress(1);
    setExercise('compare');
    syncViewerMotion(1);
    configureOverlayForPhase(data, 'compare', 'practice');
  };

  const onEnter3DExplore = () => {
    const data = currentDataRef.current;
    if (!data) return;
    stopPlayback();
    setExercise('explore');
    configureOverlayForPhase(data, 'explore', 'practice');
    viewerRef.current?.setView('access');
  };

  const onRetryTooth = () => {
    const data = currentDataRef.current;
    if (!data) return;
    stopPlayback();
    setAttempts((prev) => {
      const next = { ...prev };
      delete next[data.id];
      attemptsRef.current = next;
      return next;
    });
    progressRef.current = 0;
    setProgress(0);
    setExercise('draw');
    syncViewerMotion(0);
    configureOverlayForPhase(data, 'draw', 'practice');
  };

  const onSeek = (p: number) => {
    stopPlayback();
    const clamped = Math.max(0, Math.min(1, p));
    progressRef.current = clamped;
    setProgress(clamped);
    syncViewerMotion(clamped);
  };

  const onStepStage = (delta: number) => {
    const data = currentDataRef.current;
    if (!data) return;
    const cur = stateAt(progressRef.current, data.plan).stage;
    const nextStage = Math.max(0, Math.min(STAGES, cur + delta));
    onSeek(progressForStage(nextStage, data.plan));
  };

  const onChangeViewMode = (mode: EndoViewMode) => {
    if (mode === 'layers') {
      stopPlayback();
      setSectionEnabled(false);
      viewerRef.current?.setSection(false);
    }
    const wasLayers = viewMode === 'layers';
    setViewMode(mode);
    viewerRef.current?.setMode(mode);
    if (wasLayers && mode !== 'layers') viewerRef.current?.setView('default');
  };

  const onToggleLayer = (layerKey: string) => {
    setVisibleLayers((prev) => {
      const next = prev.includes(layerKey) ? prev.filter((k) => k !== layerKey) : [...prev, layerKey];
      viewerRef.current?.setLayers(next);
      return next;
    });
  };

  const onCameraView = (view: EndoCameraView) => {
    if (viewMode === 'layers') {
      setViewMode('surface');
      viewerRef.current?.setMode('surface');
    }
    viewerRef.current?.setView(view);
  };

  const onToggleSection = (enabled: boolean) => {
    setSectionEnabled(enabled);
    if (viewerRef.current) {
      const flipped = viewerRef.current.setSection(enabled, sectionAxis, sectionPercent, enabled ? null : sectionFlipped);
      setSectionFlipped(flipped);
    }
  };

  const onSectionAxis = (axis: EndoSectionAxis) => {
    setSectionAxis(axis);
    viewerRef.current?.setSection(sectionEnabled, axis, sectionPercent, sectionFlipped);
  };

  const onSectionPercent = (pct: number) => {
    setSectionPercent(pct);
    viewerRef.current?.setSection(sectionEnabled, sectionAxis, pct, sectionFlipped);
  };

  const onFlipSection = () => {
    const next = !sectionFlipped;
    setSectionFlipped(next);
    viewerRef.current?.setSection(sectionEnabled, sectionAxis, sectionPercent, next);
  };

  const currentMeta = catalogMap.get(toothId);
  const currentAttempt = attempts[toothId] ?? EMPTY_ATTEMPT;
  const motion = currentData ? stateAt(progress, currentData.plan) : null;
  const threeDActive = exercise !== 'draw' && exercise !== 'compare';
  const drawingActive = exercise === 'draw';
  const comparingActive = exercise === 'compare';
  const anterior = Boolean(currentData?.plan.anterior);

  const summaryStats = useMemo(() => {
    let done = 0;
    const counts = { excellent: 0, good: 0, fair: 0, fail: 0 };
    for (const t of catalog) {
      const rec = attempts[t.id];
      if (rec?.submitted && rec.rating) {
        done++;
        counts[rec.rating.code]++;
      }
    }
    return { done, total: catalog.length || 28, counts };
  }, [catalog, attempts]);

  const showTextbook = lesson === 'teach' || currentAttempt.submitted;

  return (
    <div className="endo-workspace" data-exercise={exercise}>
      {/* Left Panel: Mode Switch, 28-Tooth Odontogram & Textbook Reference */}
      <aside className={`ds-panel endo-left${leftCollapsed ? ' is-collapsed' : ''}`} aria-label={isZh ? '牙位与开髓参考' : 'Teeth & Reference'}>
        <div className="endo-left-head">
          <div className="ds-segmented endo-lesson-switch" role="radiogroup" aria-label={isZh ? '开髓子模式' : 'Access cavity mode'}>
            <button
              type="button"
              role="radio"
              aria-checked={lesson === 'practice'}
              className={lesson === 'practice' ? 'is-active' : ''}
              onClick={() => switchLesson('practice')}
            >
              {isZh ? '练习模式' : 'Practice'}
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={lesson === 'teach'}
              className={lesson === 'teach' ? 'is-active' : ''}
              onClick={() => switchLesson('teach')}
            >
              {isZh ? '教学演示' : 'Teach'}
            </button>
          </div>
          <button
            type="button"
            className="endo-collapse-btn"
            onClick={() => setLeftCollapsed((v) => !v)}
            title={leftCollapsed ? '展开牙位栏' : '收起牙位栏'}
          >
            {leftCollapsed ? '›' : '‹'}
          </button>
        </div>

        {!leftCollapsed && (
          <div className="endo-left-body">
            {lesson === 'practice' && (
              <div className="endo-summary-card">
                <div className="endo-summary-row">
                  <span>{isZh ? '练习进度' : 'Progress'}</span>
                  <strong>{summaryStats.done} / {summaryStats.total} {isZh ? '牙' : ''}</strong>
                </div>
                <div className="endo-summary-bar">
                  <div style={{ width: `${Math.round((summaryStats.done / Math.max(1, summaryStats.total)) * 100)}%` }} />
                </div>
                <div className="endo-summary-pills">
                  <span className="endo-pill is-excellent">优 {summaryStats.counts.excellent}</span>
                  <span className="endo-pill is-good">良 {summaryStats.counts.good}</span>
                  <span className="endo-pill is-fair">中 {summaryStats.counts.fair}</span>
                  <span className="endo-pill is-fail">× {summaryStats.counts.fail}</span>
                </div>
              </div>
            )}

            <div className="endo-odontogram">
              <div className="endo-section-label">
                <span>{isZh ? '28 恒牙十字牙位图 (FDI)' : '28 Permanent Teeth (FDI)'}</span>
              </div>
              <div className="endo-quad-grid">
                {QUADRANTS.map((q) => (
                  <div key={q.id} className="endo-quad">
                    <div className="endo-quad-head">
                      <span>{q.title}</span>
                      <small>{q.subtitle}</small>
                    </div>
                    <div className="endo-tooth-row">
                      {q.ids.map((id) => {
                        const meta = catalogMap.get(id);
                        const rec = attempts[id];
                        const rt = lesson === 'practice' && rec?.submitted ? rec.rating : null;
                        return (
                          <button
                            key={id}
                            type="button"
                            className={`endo-tooth-btn${toothId === id ? ' is-active' : ''}`}
                            aria-pressed={toothId === id}
                            title={meta ? `${id} ${meta.name}${rt ? ` · ${rt.grade}` : ''}` : id}
                            onClick={() => { if (toothId !== id) actions.setEndoToothId(id); }}
                          >
                            <span>{id}</span>
                            {rt && <i className={`endo-grade-dot is-${rt.code}`}>{rt.short}</i>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {showTextbook && currentData && (
              <div className="endo-textbook-card">
                <div className="endo-section-label">
                  <span>{isZh ? '教材开髓参考' : 'Textbook Reference'}</span>
                </div>
                <div className="endo-ref-shape">{currentData.plan.profile.label}</div>
                <div className="endo-ref-source">
                  依据：教材摘页第 {currentData.plan.profile.source.page} 页，{currentData.plan.profile.source.figure}
                </div>
                <p className="endo-ref-note">{currentData.plan.profile.note}</p>
              </div>
            )}
          </div>
        )}
      </aside>

      {/* Center 3D / 2D Stage */}
      <main className="endo-stage-wrap">
        <div className="endo-stage" ref={stageRef}>
          <div className="endo-stage-header">
            <div className="endo-tooth-badge">
              <span className="endo-fdi-pill">{toothId}</span>
              <div>
                <strong>{currentMeta?.name ?? `牙位 ${toothId}`}</strong>
                <small>
                  {drawingActive
                    ? (isZh ? '请直接依据牙冠解剖标志勾画开髓口轮廓' : 'Draw access cavity outline on crown')
                    : (currentData?.plan.name ?? '')}
                </small>
              </div>
            </div>
            {threeDActive && motion && (
              <div className="endo-phase-pill">
                <span>{motion.phase}</span>
                <em>{motion.stage} / {STAGES}</em>
              </div>
            )}
          </div>

          {!threeDActive && currentData && (
            <div className="endo-compass" aria-hidden="true">
              <span className="endo-dir-top">{anterior ? '唇侧 ↑' : '颊侧 ↑'}</span>
              <span className="endo-dir-bottom">舌／腭侧 ↓</span>
              <span className="endo-dir-left">{currentData.plan.practice.mesialSign < 0 ? '近中' : '远中'}</span>
              <span className="endo-dir-right">{currentData.plan.practice.mesialSign > 0 ? '近中' : '远中'}</span>
            </div>
          )}

          {comparingActive && (
            <div className="endo-compare-legend">
              <span><i className="swatch-student" />你的笔迹</span>
              <span><i className="swatch-ref" />教材轮廓</span>
              {currentAttempt.rating?.valid && (
                <>
                  <span><i className="swatch-extra" />超出范围</span>
                  <span><i className="swatch-missing" />遗漏范围</span>
                </>
              )}
            </div>
          )}

          {threeDActive && !loading && (
            <div className="endo-stage-bottombar">
              <div className="ds-segmented" role="radiogroup" aria-label="观察模式">
                {([
                  ['surface', '外表'],
                  ['transparent', '透明'],
                  ['cavity', '髓腔'],
                  ...(lesson === 'teach' ? [['layers', '拆层'] as const] : []),
                ] as const).map(([mKey, label]) => (
                  <button
                    key={mKey}
                    type="button"
                    role="radio"
                    aria-checked={viewMode === mKey}
                    className={viewMode === mKey ? 'is-active' : ''}
                    onClick={() => onChangeViewMode(mKey)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {viewMode !== 'layers' && (
                <div className="endo-camera-pills">
                  <button type="button" onClick={() => onCameraView('default')}>默认视角</button>
                  <button type="button" onClick={() => onCameraView('access')}>洞口正视</button>
                  <button type="button" onClick={() => onCameraView('side')}>侧视</button>
                  <button type="button" onClick={() => onCameraView('demo')}>演示视角</button>
                </div>
              )}
              {viewMode === 'layers' && (
                <div className="endo-layer-checks">
                  {LAYER_LABELS.map((l) => (
                    <label key={l.key} className="endo-layer-chip">
                      <input
                        type="checkbox"
                        checked={visibleLayers.includes(l.key)}
                        onChange={() => onToggleLayer(l.key)}
                      />
                      <i style={{ background: l.color }} />
                      <span>{l.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          {loading && (
            <div className="endo-overlay-msg">
              <div className="endo-spinner" />
              <span>正在载入 {toothId} 号牙三维开髓模型…</span>
            </div>
          )}
          {error && (
            <div className="endo-overlay-msg is-error">
              <strong>模型载入失败</strong>
              <p>{error}</p>
            </div>
          )}
        </div>
      </main>

      {/* Right Panel: Practice Drawing / Rating / Playback & Sectioning Controls */}
      <aside className="ds-panel endo-right" aria-label={isZh ? '开髓控制区' : 'Access Cavity Controls'}>
        {lesson === 'practice' && (
          <div className="endo-steps-bar">
            <span className={drawingActive ? 'is-current' : 'is-done'}>1. 勾画洞型</span>
            <span className={exercise === 'demo' ? 'is-current' : currentAttempt.completed ? 'is-done' : ''}>2. 示范动画</span>
            <span className={comparingActive || exercise === 'explore' ? 'is-current' : ''}>3. 对比评级</span>
          </div>
        )}

        {drawingActive && (
          <div className="endo-panel-group">
            <h3 className="endo-panel-title">勾画预期开髓口</h3>
            <p className="endo-hint-box">{drawHint}</p>
            <div className="ds-segmented endo-full-seg">
              <button
                type="button"
                className={drawMode === 'freehand' ? 'is-active' : ''}
                onClick={() => { setDrawMode('freehand'); overlayRef.current?.setMode('freehand'); }}
              >
                自由手绘
              </button>
              <button
                type="button"
                className={drawMode === 'point' ? 'is-active' : ''}
                onClick={() => { setDrawMode('point'); overlayRef.current?.setMode('point'); }}
              >
                逐点点选
              </button>
            </div>
            <div className="endo-draw-meta">
              <span>已采样：{currentAttempt.points.length} 个轮廓点</span>
              <div className="endo-inline-btns">
                <button
                  type="button"
                  className="ds-secondary"
                  disabled={!currentAttempt.points.length}
                  onClick={() => overlayRef.current?.undo()}
                >
                  撤销
                </button>
                <button
                  type="button"
                  className="ds-secondary"
                  disabled={!currentAttempt.points.length}
                  onClick={() => overlayRef.current?.clear()}
                >
                  清除
                </button>
              </div>
            </div>
            <button
              type="button"
              className="ds-primary endo-cta"
              disabled={loading}
              onClick={onSubmitOutline}
            >
              提交并开始示范对比
            </button>
          </div>
        )}

        {comparingActive && currentAttempt.rating && (
          <div className="endo-panel-group">
            <div className={`endo-rating-card is-${currentAttempt.rating.code}`}>
              <div className="endo-rating-head">
                <span className="endo-rating-badge">{currentAttempt.rating.grade}</span>
                <strong>{currentAttempt.rating.summary}</strong>
              </div>
              <p className="endo-rating-detail">{currentAttempt.rating.detail}</p>
              <div className="endo-metrics-grid">
                <div>
                  <small>参考覆盖</small>
                  <strong>{Math.round(currentAttempt.rating.metrics.coverage * 100)}%</strong>
                </div>
                <div>
                  <small>越界比例</small>
                  <strong>{Math.round(currentAttempt.rating.metrics.outsideRatio * 100)}%</strong>
                </div>
                <div>
                  <small>综合吻合</small>
                  <strong>{Math.round(currentAttempt.rating.metrics.iou * 100)}%</strong>
                </div>
              </div>
            </div>
            <p className="endo-footnote">
              原笔迹与教材轮廓同尺度叠加；评级仅供课堂练习参考，不替代临床评估。
            </p>
            <div className="endo-action-stack">
              <button type="button" className="ds-primary" onClick={onEnter3DExplore}>三维自由观察与剖切</button>
              <div className="endo-two-col">
                <button type="button" className="ds-secondary" onClick={onReplayDemo}>重播示范</button>
                <button type="button" className="ds-secondary" onClick={onRetryTooth}>重做本牙</button>
              </div>
            </div>
          </div>
        )}

        {threeDActive && (
          <>
            {lesson === 'practice' && currentAttempt.submitted && (
              <div className="endo-panel-group endo-practice-nav">
                {currentAttempt.rating && (
                  <div className={`endo-mini-rating is-${currentAttempt.rating.code}`}>
                    <span>本次评级：<strong>{currentAttempt.rating.grade}</strong></span>
                    <small>{currentAttempt.rating.summary}</small>
                  </div>
                )}
                <div className="endo-three-col">
                  <button type="button" className="ds-secondary" onClick={onShowCompare}>对比评级</button>
                  <button type="button" className="ds-secondary" onClick={onReplayDemo}>重播示范</button>
                  <button type="button" className="ds-secondary" onClick={onRetryTooth}>重做本牙</button>
                </div>
              </div>
            )}

            <div className="endo-panel-group">
              <h3 className="endo-panel-title">开髓动画控制</h3>
              <p className="endo-motion-desc">
                {currentData?.plan.clinicalMotion?.summary
                  ?? (anterior ? '舌侧低位斜入 → 入髓扩口 → 原口内微调 → 沿新方向短进' : '浅触髓腔 → 水平扩口 → 沿周壁提拉修整')}
              </p>
              {currentData?.plan.clinicalMotion && motion && (
                <p className="endo-hint-box">
                  {progress === 0
                    ? '点击“播放开髓”观察完整临床步序'
                    : progress >= 0.985
                      ? '开髓完成 · 可旋转或开启剖切观察洞壁与直线通路'
                      : `当前器械：${motion.headLength > 0 ? '裂钻（初钻穿髓）' : '球钻（由内向外揭顶修整）'} · 与牙长轴夹角 ${(Math.acos(Math.max(-1, Math.min(1, motion.direction[1]))) * 180 / Math.PI).toFixed(1)}°`}
                </p>
              )}

              <div className="endo-playback-row">
                <button
                  type="button"
                  className="ds-primary"
                  disabled={loading}
                  onClick={() => (playing ? stopPlayback() : startPlayback(lesson === 'practice' && exercise === 'demo'))}
                >
                  {playing ? '暂停' : progress >= 1 ? '重播开髓' : '播放开髓'}
                </button>
                <button type="button" className="ds-secondary" disabled={loading} onClick={() => onSeek(0)}>复位</button>
              </div>

              <label className="endo-slider-label">
                <span>进度：阶段 {motion?.stage ?? 0} / {STAGES}</span>
                <span>{Math.round(progress * 100)}%</span>
              </label>
              <input
                type="range"
                className="endo-slider"
                min={0}
                max={1000}
                value={Math.round(progress * 1000)}
                onChange={(e) => onSeek(Number(e.currentTarget.value) / 1000)}
              />

              <div className="endo-step-row">
                <button type="button" className="ds-secondary" onClick={() => onStepStage(-1)}>上一阶段</button>
                <button type="button" className="ds-secondary" onClick={() => onStepStage(1)}>下一阶段</button>
              </div>

              <div className="endo-quick-phases">
                {currentData?.plan.clinicalMotion?.quickPhases?.length ? (
                  currentData.plan.clinicalMotion.quickPhases.map((qp) => (
                    <button key={qp.label} type="button" onClick={() => onSeek(qp.t)}>{qp.label}</button>
                  ))
                ) : (
                  <>
                    <button type="button" onClick={() => onSeek(0.36)}>入髓</button>
                    <button type="button" onClick={() => onSeek(anterior ? 0.55 : 0.7)}>等深扩口</button>
                    <button type="button" onClick={() => onSeek(anterior ? 0.7 : 0.85)}>{anterior ? '原口微调' : '提拉修整'}</button>
                    <button type="button" onClick={() => onSeek(1)}>完成</button>
                  </>
                )}
              </div>

              <div className="endo-speed-row">
                <label>
                  <span>速度</span>
                  <select value={speed} onChange={(e) => setSpeed(Number(e.currentTarget.value))}>
                    <option value={0.5}>0.5×</option>
                    <option value={1}>1.0×</option>
                    <option value={1.5}>1.5×</option>
                    <option value={2}>2.0×</option>
                  </select>
                </label>
                <label className="endo-check-inline">
                  <input type="checkbox" checked={showTool} onChange={(e) => setShowTool(e.currentTarget.checked)} />
                  <span>显示车针</span>
                </label>
              </div>
            </div>

            <div className="endo-panel-group">
              <div className="endo-panel-title-row">
                <h3 className="endo-panel-title">三维剖切观察</h3>
                <label className="endo-check-inline">
                  <input
                    type="checkbox"
                    checked={sectionEnabled}
                    disabled={viewMode === 'layers'}
                    onChange={(e) => onToggleSection(e.currentTarget.checked)}
                  />
                  <span>开启剖切</span>
                </label>
              </div>
              <div className="ds-segmented endo-full-seg">
                {([['md', '近远中'], ['bl', '颊舌向'], ['h', '水平面']] as const).map(([ax, lbl]) => (
                  <button
                    key={ax}
                    type="button"
                    disabled={!sectionEnabled}
                    className={sectionAxis === ax ? 'is-active' : ''}
                    onClick={() => onSectionAxis(ax)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <input
                type="range"
                className="endo-slider"
                min={-100}
                max={100}
                disabled={!sectionEnabled}
                value={sectionPercent}
                onChange={(e) => onSectionPercent(Number(e.currentTarget.value))}
              />
              <div className="endo-two-col">
                <button type="button" className="ds-secondary" disabled={!sectionEnabled} onClick={onFlipSection}>翻转切面</button>
                <button type="button" className="ds-secondary" disabled={!sectionEnabled} onClick={() => onSectionPercent(0)}>居中复位</button>
              </div>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
