import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye } from 'lucide-react';
import {
  DEFAULT_APP_STATE,
  SCALE_PRESETS,
  type BrainAppState,
  type NeuronTelemetry,
  type ProjectedLabel,
  type QuizQuestion,
  type RenderMode,
  type ScaleLevel,
  type SynapseConfigPartial,
  type SynapseTelemetry,
} from './types/brain';
import { getStructureById } from './data/neuroanatomy';
import { getPathwayById } from './data/pathways';
import { GUIDED_TOURS } from './data/toursAndQuiz';
import { BrainEngine } from './engine/BrainEngine';
import { TopBar } from './components/TopBar';
import { ScaleLadder } from './components/ScaleLadder';
import { ExplorerDrawer } from './components/ExplorerDrawer';
import { InspectorPanel } from './components/InspectorPanel';
import { NeuronLabPanel } from './components/NeuronLabPanel';
import { SynapseLabPanel } from './components/SynapseLabPanel';
import { TourAndQuizOverlay } from './components/TourAndQuizOverlay';
import { SearchModal } from './components/SearchModal';
import { FloatingLabels } from './components/FloatingLabels';

const INITIAL_NEURON_TELEMETRY: NeuronTelemetry = {
  membranePotentialMv: -70,
  sodiumConductance: 0.05,
  potassiumConductance: 0.32,
  isSpiking: false,
  firingRateHz: 0,
  demyelinated: false,
  conductionVelocityMs: 80,
  history: [],
};

const INITIAL_SYNAPSE_TELEMETRY: SynapseTelemetry = {
  neurotransmitter: 'glutamate',
  cascadeStep: 0,
  stepTitle: 'Resting State',
  stepDescription:
    'Synaptic vesicles docked at the active zone; NMDA pores blocked by Mg2+.',
  vesiclesDocked: 12,
  receptorsBound: 0,
  ltpStrength: 1.0,
  mgBlockCleared: false,
  timeScale: 1.0,
  autoFire: true,
};

export const App: React.FC = () => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BrainEngine | null>(null);
  const hasMountedRef = useRef(false);
  const prevScaleRef = useRef<ScaleLevel>('macro');

  const [state, setState] = useState<BrainAppState>(DEFAULT_APP_STATE);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);
  const [neuronTelemetry, setNeuronTelemetry] = useState<NeuronTelemetry>(
    INITIAL_NEURON_TELEMETRY,
  );
  const [synapseTelemetry, setSynapseTelemetry] = useState<SynapseTelemetry>(
    INITIAL_SYNAPSE_TELEMETRY,
  );
  const [loading, setLoading] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [scaleToast, setScaleToast] = useState<string | null>(null);

  // Mount WebGL BrainEngine once
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    let engine: BrainEngine | null = null;
    try {
      engine = new BrainEngine(host, {
        resolveStructureScale: (id: string) => getStructureById(id)?.scaleLevel,
      });
    } catch (err) {
      setWebglError(
        err instanceof Error
          ? err.message
          : 'WebGL failed to initialize in this browser.',
      );
      setLoading(false);
      return;
    }

    engineRef.current = engine;

    const syncFromEngine = () => {
      if (!engine) return;
      setState(engine.getState());
      setLabels(engine.getLabels());
      setNeuronTelemetry(engine.getNeuronTelemetry());
      setSynapseTelemetry(engine.getSynapseTelemetry());
    };

    const unsubscribe = engine.subscribe(syncFromEngine);
    syncFromEngine();

    // Fade loading scrim smoothly after first frame settles
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setLoading(false);
      });
    });

    return () => {
      cancelAnimationFrame(raf);
      unsubscribe();
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  // Show brief crisp scale banner when transitioning between scales
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      prevScaleRef.current = state.scaleLevel;
      return;
    }
    if (state.scaleLevel === prevScaleRef.current) return;
    prevScaleRef.current = state.scaleLevel;
    const preset = SCALE_PRESETS[state.scaleLevel];
    setScaleToast(`${preset.sizeLabel} · ${preset.label}`);
    const timer = window.setTimeout(() => setScaleToast(null), 1350);
    return () => window.clearTimeout(timer);
  }, [state.scaleLevel]);

  // Auto-advance active pathway simulation steps according to durationSec
  useEffect(() => {
    if (!state.activePathwayId) return;
    const pathway = getPathwayById(state.activePathwayId);
    if (!pathway || pathway.steps.length <= 1) return;

    const currentStep =
      pathway.steps[state.activePathwayStepIndex % pathway.steps.length];
    const durationMs = Math.max(1200, (currentStep?.durationSec ?? 3) * 1000);

    const timer = window.setTimeout(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const cur = eng.getState();
      if (cur.activePathwayId !== pathway.id) return;
      eng.setState({
        activePathwayStepIndex:
          (cur.activePathwayStepIndex + 1) % pathway.steps.length,
      });
    }, durationMs);

    return () => window.clearTimeout(timer);
  }, [state.activePathwayId, state.activePathwayStepIndex]);

  // Apply a guided tour stop cleanly
  const applyTourStop = useCallback((tourId: string, stopIndex: number) => {
    const eng = engineRef.current;
    if (!eng) return;
    const tour = GUIDED_TOURS.find((t) => t.id === tourId);
    if (!tour) return;
    const clampedIdx = Math.max(0, Math.min(tour.stops.length - 1, stopIndex));
    const stop = tour.stops[clampedIdx];
    if (!stop) return;

    const currentScale = eng.getState().scaleLevel;
    const patch: Partial<BrainAppState> = {
      activeTourId: tourId,
      activeTourStopIndex: clampedIdx,
      activePathwayId: stop.pathwayId ?? null,
      activePathwayStepIndex: 0,
      selectedStructureId: stop.focusStructureId ?? null,
      cinemaMode: false,
    };
    if (stop.renderMode !== undefined) patch.renderMode = stop.renderMode;
    if (stop.cortexOpacity !== undefined)
      patch.cortexOpacity = stop.cortexOpacity;
    if (stop.inflateAmount !== undefined)
      patch.inflateAmount = stop.inflateAmount;

    eng.setState(patch);

    if (stop.scaleLevel !== currentScale) {
      eng.diveToScale(stop.scaleLevel, stop.focusStructureId);
    } else if (stop.cameraPos && stop.cameraTarget) {
      eng.applyCameraPose(stop.cameraPos, stop.cameraTarget, 0.95);
    } else if (stop.focusStructureId) {
      eng.focusStructure(stop.focusStructureId);
    }
  }, []);

  const handleUpdateState = useCallback((partial: Partial<BrainAppState>) => {
    engineRef.current?.setState(partial);
  }, []);

  const handleRenderModeChange = useCallback((renderMode: RenderMode) => {
    engineRef.current?.setState({ renderMode });
  }, []);

  const handlePathwayChange = useCallback((pathwayId: string | null) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.setState({ activePathwayId: pathwayId, activePathwayStepIndex: 0 });
    if (pathwayId && eng.getState().scaleLevel !== 'macro') {
      eng.diveToScale('macro');
    }
  }, []);

  const handleSelectTour = useCallback(
    (tourId: string | null) => {
      const eng = engineRef.current;
      if (!eng) return;
      if (!tourId) {
        eng.setState({ activeTourId: null, activeTourStopIndex: 0 });
        return;
      }
      eng.setState({ quizActive: false, searchOpen: false });
      applyTourStop(tourId, 0);
    },
    [applyTourStop],
  );

  const handleTourStopChange = useCallback(
    (stopIndex: number) => {
      const tourId = engineRef.current?.getState().activeTourId;
      if (!tourId) return;
      applyTourStop(tourId, stopIndex);
    },
    [applyTourStop],
  );

  const handleExitTour = useCallback(() => {
    engineRef.current?.setState({
      activeTourId: null,
      activeTourStopIndex: 0,
    });
  }, []);

  const handleToggleQuiz = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    const next = !eng.getState().quizActive;
    eng.setState({
      quizActive: next,
      activeTourId: next ? null : eng.getState().activeTourId,
      activePathwayId: next ? null : eng.getState().activePathwayId,
      selectedStructureId: next ? null : eng.getState().selectedStructureId,
      searchOpen: false,
      cinemaMode: false,
    });
  }, []);

  const handleExitQuiz = useCallback(() => {
    engineRef.current?.setState({ quizActive: false });
  }, []);

  const handlePrepareQuizQuestion = useCallback((q: QuizQuestion) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.setState({ selectedStructureId: null });
    if (eng.getState().scaleLevel !== q.scaleLevel) {
      eng.diveToScale(q.scaleLevel);
    }
  }, []);

  const handleSelectStructure = useCallback((id: string) => {
    engineRef.current?.focusStructure(id);
  }, []);

  const handleDiveToScale = useCallback(
    (level: ScaleLevel, regionId?: string) => {
      engineRef.current?.diveToScale(level, regionId);
    },
    [],
  );

  const handleOpenSearch = useCallback(() => {
    engineRef.current?.setState({ searchOpen: true, cinemaMode: false });
  }, []);

  const handleCloseSearch = useCallback(() => {
    engineRef.current?.setState({ searchOpen: false });
  }, []);

  const handleResetCamera = useCallback(() => {
    engineRef.current?.resetCamera();
  }, []);

  const handleToggleCinema = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.setState({ cinemaMode: !eng.getState().cinemaMode });
  }, []);

  const handleInjectEPSP = useCallback(() => {
    engineRef.current?.injectEPSP();
  }, []);

  const handleInjectIPSP = useCallback(() => {
    engineRef.current?.injectIPSP();
  }, []);

  const handleTriggerBurst = useCallback(() => {
    engineRef.current?.triggerActionPotentialBurst();
  }, []);

  const handleToggleDemyelinated = useCallback((v: boolean) => {
    engineRef.current?.setDemyelinated(v);
  }, []);

  const handleDiveToSynapse = useCallback(() => {
    engineRef.current?.diveToScale('synapse');
  }, []);

  const handleFirePulse = useCallback(() => {
    engineRef.current?.fireSynapsePulse();
  }, []);

  const handleStepCascade = useCallback(() => {
    engineRef.current?.stepSynapseCascade();
  }, []);

  const handleTriggerLTP = useCallback(() => {
    engineRef.current?.triggerLTPBurst();
  }, []);

  const handleSynapseConfig = useCallback((partial: SynapseConfigPartial) => {
    engineRef.current?.setSynapseConfig(partial);
  }, []);

  return (
    <div
      className={`cerebrum-root${state.cinemaMode ? ' cinema-mode' : ''}`}
      data-render-mode={state.renderMode}
    >
      {/* Full-bleed WebGL Canvas Host */}
      <div className="cerebrum-canvas-host" ref={canvasHostRef} />

      {/* Subtle Atmospheric Edge Vignette */}
      <div className="cerebrum-vignette" />

      {/* WebGL Error Fallback */}
      {webglError && (
        <div
          className="glass-panel-elevated"
          style={{
            position: 'fixed',
            inset: '50% auto auto 50%',
            transform: 'translate(-50%, -50%)',
            padding: '24px 28px',
            maxWidth: 420,
            zIndex: 80,
            textAlign: 'center',
          }}
        >
          <div className="eyebrow" style={{ color: 'var(--accent-coral)' }}>
            WebGL Unavailable
          </div>
          <p style={{ margin: '10px 0 0', color: 'var(--text-secondary)' }}>
            {webglError}
          </p>
        </div>
      )}

      {/* Projected 3D Micro-Labels */}
      <div className="hud-layer">
        <FloatingLabels
          labels={labels}
          visible={state.layers.labels && !state.cinemaMode}
          scaleLevel={state.scaleLevel}
          renderMode={state.renderMode}
        />
      </div>

      {/* Primary Scientific Glass HUD */}
      <div className="hud-layer">
        <TopBar
          renderMode={state.renderMode}
          activePathwayId={state.activePathwayId}
          quizActive={state.quizActive}
          activeTourId={state.activeTourId}
          cinemaMode={state.cinemaMode}
          onRenderModeChange={handleRenderModeChange}
          onPathwayChange={handlePathwayChange}
          onOpenSearch={handleOpenSearch}
          onSelectTour={handleSelectTour}
          onToggleQuiz={handleToggleQuiz}
          onResetCamera={handleResetCamera}
          onToggleCinema={handleToggleCinema}
        />

        <ScaleLadder
          scaleLevel={state.scaleLevel}
          renderMode={state.renderMode}
          onSelectScale={handleDiveToScale}
        />

        <ExplorerDrawer
          state={state}
          defaultOpen={false}
          onUpdateState={handleUpdateState}
          onSelectStructure={handleSelectStructure}
          onDiveToScale={handleDiveToScale}
        />

        <InspectorPanel
          state={state}
          renderMode={state.renderMode}
          onSelectStructure={handleSelectStructure}
          onCloseSelection={() =>
            handleUpdateState({ selectedStructureId: null })
          }
          onDiveToScale={handleDiveToScale}
          onClearPathway={() => handlePathwayChange(null)}
          onStepPathway={(stepIndex) =>
            handleUpdateState({ activePathwayStepIndex: stepIndex })
          }
        />

        {state.scaleLevel === 'neuron' && (
          <NeuronLabPanel
            telemetry={neuronTelemetry}
            onInjectEPSP={handleInjectEPSP}
            onInjectIPSP={handleInjectIPSP}
            onTriggerBurst={handleTriggerBurst}
            onToggleDemyelinated={handleToggleDemyelinated}
            onDiveToSynapse={handleDiveToSynapse}
          />
        )}

        {state.scaleLevel === 'synapse' && (
          <SynapseLabPanel
            telemetry={synapseTelemetry}
            onFirePulse={handleFirePulse}
            onStepCascade={handleStepCascade}
            onTriggerLTP={handleTriggerLTP}
            onUpdateConfig={handleSynapseConfig}
          />
        )}

        <TourAndQuizOverlay
          activeTourId={state.activeTourId}
          activeTourStopIndex={state.activeTourStopIndex}
          quizActive={state.quizActive}
          selectedStructureId={state.selectedStructureId}
          onTourStopChange={handleTourStopChange}
          onExitTour={handleExitTour}
          onExitQuiz={handleExitQuiz}
          onPrepareQuizQuestion={handlePrepareQuizQuestion}
        />
      </div>

      {/* Transient Scale Dive Indicator */}
      {scaleToast && !state.cinemaMode && (
        <div className="glass-pill dive-transition-toast">{scaleToast}</div>
      )}

      {/* Cinema Mode Restore Pill */}
      {state.cinemaMode && (
        <button
          type="button"
          className="cerebrum-cinema-pill"
          onClick={handleToggleCinema}
        >
          <Eye size={13} />
          <span>Show HUD</span>
          <span className="kbd">H</span>
        </button>
      )}

      {/* Spotlight Search Modal (⌘K) */}
      <SearchModal
        open={state.searchOpen}
        onClose={handleCloseSearch}
        onSelectStructure={handleSelectStructure}
      />

      {/* Initial Loading Scrim */}
      <div className={`cerebrum-loading-scrim${loading ? '' : ' hidden'}`}>
        <div className="cerebrum-spinner" />
        <div className="eyebrow" style={{ letterSpacing: '0.22em' }}>
          CEREBRUM · Loading Neural Atlas
        </div>
      </div>
    </div>
  );
};

export default App;
