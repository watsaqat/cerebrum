import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  DEFAULT_APP_STATE,
  SCALE_ORDER,
  SCALE_PRESETS,
  type BrainAppState,
  type BrainEngineAPI,
  type EngineListener,
  type NeuronSceneController,
  type NeuronTelemetry,
  type ProjectedLabel,
  type ScaleLevel,
  type SceneController,
  type SynapseConfigPartial,
  type SynapseSceneController,
  type SynapseTelemetry,
} from '../types/brain';
import { CorticalColumnScene } from '../scene/CorticalColumnScene';
import { HeroNeuronScene } from '../scene/HeroNeuronScene';
import { MacroBrainScene } from '../scene/MacroBrainScene';
import { SynapseScene } from '../scene/SynapseScene';

export interface BrainEngineOptions {
  resolveStructureScale?: (id: string) => ScaleLevel | undefined;
  onStructureSelected?: (id: string | null) => void;
}

interface CameraTween {
  active: boolean;
  elapsed: number;
  duration: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
}

interface ScaleTransition {
  active: boolean;
  elapsed: number;
  duration: number;
  fromScale: ScaleLevel;
  toScale: ScaleLevel;
  zoomingIn: boolean;
  startPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  divePoint: THREE.Vector3;
  endPos: THREE.Vector3;
  endTarget: THREE.Vector3;
}

const DEFAULT_NEURON_TELEMETRY: NeuronTelemetry = {
  membranePotentialMv: -70,
  sodiumConductance: 0.05,
  potassiumConductance: 0.32,
  isSpiking: false,
  firingRateHz: 0,
  demyelinated: false,
  conductionVelocityMs: 80,
  history: [],
};

const DEFAULT_SYNAPSE_TELEMETRY: SynapseTelemetry = {
  neurotransmitter: 'glutamate',
  cascadeStep: 0,
  stepTitle: 'Resting State',
  stepDescription: 'Synaptic vesicles docked at the active zone; NMDA pores blocked by Mg2+.',
  vesiclesDocked: 12,
  receptorsBound: 0,
  ltpStrength: 1.0,
  mgBlockCleared: false,
  timeScale: 1.0,
  autoFire: true,
};

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface BackdropPalette {
  horizon: THREE.Color;
  auraPrimary: THREE.Color;
  auraSecondary: THREE.Color;
  zenith: THREE.Color;
  nadir: THREE.Color;
  bokehWarmth: number;
}

const BACKDROP_PALETTES: Record<string, BackdropPalette> = {
  'macro:bioluminescent': {
    nadir: new THREE.Color().setRGB(0.0011, 0.0016, 0.0044),
    horizon: new THREE.Color().setRGB(0.0024, 0.0046, 0.0125),
    zenith: new THREE.Color().setRGB(0.0012, 0.0022, 0.0068),
    auraPrimary: new THREE.Color().setRGB(0.0042, 0.0145, 0.0255),
    auraSecondary: new THREE.Color().setRGB(0.0102, 0.0042, 0.0235),
    bokehWarmth: 0.12,
  },
  'macro:aurelia': {
    nadir: new THREE.Color().setRGB(0.0018, 0.0011, 0.0007),
    horizon: new THREE.Color().setRGB(0.0056, 0.0036, 0.0018),
    zenith: new THREE.Color().setRGB(0.0024, 0.0015, 0.0009),
    auraPrimary: new THREE.Color().setRGB(0.024, 0.0125, 0.0028),
    auraSecondary: new THREE.Color().setRGB(0.0125, 0.0050, 0.0018),
    bokehWarmth: 1.0,
  },
  'macro:realistic': {
    nadir: new THREE.Color().setRGB(0.0014, 0.0016, 0.0026),
    horizon: new THREE.Color().setRGB(0.0036, 0.0044, 0.0076),
    zenith: new THREE.Color().setRGB(0.0018, 0.0024, 0.0048),
    auraPrimary: new THREE.Color().setRGB(0.0115, 0.0094, 0.0078),
    auraSecondary: new THREE.Color().setRGB(0.0058, 0.0085, 0.0142),
    bokehWarmth: 0.58,
  },
  'macro:parcellation': {
    nadir: new THREE.Color().setRGB(0.0012, 0.0017, 0.0040),
    horizon: new THREE.Color().setRGB(0.0026, 0.0044, 0.0105),
    zenith: new THREE.Color().setRGB(0.0015, 0.0024, 0.0064),
    auraPrimary: new THREE.Color().setRGB(0.0052, 0.0110, 0.0205),
    auraSecondary: new THREE.Color().setRGB(0.0086, 0.0052, 0.0175),
    bokehWarmth: 0.2,
  },
  'macro:connectome': {
    nadir: new THREE.Color().setRGB(0.0009, 0.0015, 0.0042),
    horizon: new THREE.Color().setRGB(0.0018, 0.0054, 0.0132),
    zenith: new THREE.Color().setRGB(0.0010, 0.0024, 0.0078),
    auraPrimary: new THREE.Color().setRGB(0.0028, 0.0195, 0.0285),
    auraSecondary: new THREE.Color().setRGB(0.0115, 0.0034, 0.0305),
    bokehWarmth: 0.04,
  },
  column: {
    nadir: new THREE.Color().setRGB(0.0009, 0.0018, 0.0032),
    horizon: new THREE.Color().setRGB(0.0020, 0.0056, 0.0092),
    zenith: new THREE.Color().setRGB(0.0011, 0.0028, 0.0062),
    auraPrimary: new THREE.Color().setRGB(0.0030, 0.0165, 0.0150),
    auraSecondary: new THREE.Color().setRGB(0.0044, 0.0082, 0.0225),
    bokehWarmth: 0.18,
  },
  neuron: {
    nadir: new THREE.Color().setRGB(0.0009, 0.0015, 0.0044),
    horizon: new THREE.Color().setRGB(0.0020, 0.0048, 0.0136),
    zenith: new THREE.Color().setRGB(0.0012, 0.0024, 0.0084),
    auraPrimary: new THREE.Color().setRGB(0.0038, 0.0118, 0.0280),
    auraSecondary: new THREE.Color().setRGB(0.0102, 0.0044, 0.0250),
    bokehWarmth: 0.25,
  },
  synapse: {
    nadir: new THREE.Color().setRGB(0.0012, 0.0013, 0.0040),
    horizon: new THREE.Color().setRGB(0.0028, 0.0038, 0.0116),
    zenith: new THREE.Color().setRGB(0.0015, 0.0020, 0.0074),
    auraPrimary: new THREE.Color().setRGB(0.0112, 0.0050, 0.0265),
    auraSecondary: new THREE.Color().setRGB(0.0040, 0.0132, 0.0162),
    bokehWarmth: 0.32,
  },
};

const CINEMATIC_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignetteStrength: { value: 0.28 },
    uGrainAmount: { value: 0.011 },
    uChromaticStrength: { value: 0.0012 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignetteStrength;
    uniform float uGrainAmount;
    uniform float uChromaticStrength;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - vec2(0.5);
      float radial = length(centered) * 1.42;
      vec2 dir = radial > 0.0001 ? centered / radial : vec2(0.0);

      // Ultra-subtle edge-only chromatic aberration (zero center blur)
      vec2 caOffset = dir * (radial * radial) * uChromaticStrength;
      float r = texture2D(tDiffuse, vUv + caOffset).r;
      vec4 base = texture2D(tDiffuse, vUv);
      float b = texture2D(tDiffuse, vUv - caOffset).b;
      vec3 col = vec3(r, base.g, b);

      // Gentle filmic S-curve contrast polish in sRGB space
      vec3 sCurve = col * col * (3.0 - 2.0 * col);
      col = mix(col, sCurve, 0.14);

      // Gallery chiaroscuro vignette darkening edges ~28% toward deep obsidian
      float vig = smoothstep(0.45, 1.38, radial);
      col = mix(col, vec3(0.012, 0.016, 0.032), vig * uVignetteStrength);

      // Animated anti-banding film micro-grain
      float grain = (hash12(vUv * vec2(1440.0, 900.0) + fract(uTime * 1.37) * 217.0) - 0.5) * uGrainAmount;
      col += grain;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), base.a);
    }
  `,
};

function createBackdropDome(): {
  mesh: THREE.Mesh;
  update: (
    dt: number,
    elapsed: number,
    scale: ScaleLevel,
    mode: BrainAppState['renderMode'],
  ) => number;
  dispose: () => void;
} {
  const initial = BACKDROP_PALETTES['macro:bioluminescent'];
  const geo = new THREE.SphereGeometry(95, 36, 26);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uNadir: { value: initial.nadir.clone() },
      uHorizon: { value: initial.horizon.clone() },
      uZenith: { value: initial.zenith.clone() },
      uAuraColor: { value: initial.auraPrimary.clone() },
      uAuraSecondary: { value: initial.auraSecondary.clone() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uNadir;
      uniform vec3 uHorizon;
      uniform vec3 uZenith;
      uniform vec3 uAuraColor;
      uniform vec3 uAuraSecondary;
      varying vec3 vWorldDir;
      void main() {
        vec3 d = normalize(vWorldDir);
        float elev = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uNadir, uHorizon, smoothstep(0.0, 0.48, elev));
        col = mix(col, uZenith, smoothstep(0.48, 1.0, elev));

        // Dual directional museum aura pockets (linear space for OutputPass sRGB)
        vec3 dirA = normalize(vec3(0.55, 0.24, -0.78));
        vec3 dirB = normalize(vec3(-0.62, -0.14, 0.65));
        float glowA = pow(max(dot(d, dirA), 0.0), 4.6);
        float glowB = pow(max(dot(d, dirB), 0.0), 5.6);
        float breathe = 0.90 + 0.10 * sin(uTime * 0.22);
        col += uAuraColor * glowA * breathe;
        col += uAuraSecondary * glowB * (0.92 + 0.08 * cos(uTime * 0.17));

        // Whisper-soft center halo behind specimen for gallery separation
        float halo = pow(max(1.0 - abs(d.y) * 1.15, 0.0), 3.0) * 0.22;
        col += mix(uAuraColor, uAuraSecondary, 0.5) * halo;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'cerebrum_backdrop_dome';
  mesh.renderOrder = -100;

  let currentWarmth = initial.bokehWarmth;

  return {
    mesh,
    update(dt, elapsed, scale, mode) {
      mat.uniforms.uTime.value = elapsed;
      const key = scale === 'macro' ? `macro:${mode}` : scale;
      const target =
        BACKDROP_PALETTES[key] ?? BACKDROP_PALETTES['macro:bioluminescent'];
      const k = 1 - Math.exp(-dt * 2.6);

      (mat.uniforms.uNadir.value as THREE.Color).lerp(target.nadir, k);
      (mat.uniforms.uHorizon.value as THREE.Color).lerp(target.horizon, k);
      (mat.uniforms.uZenith.value as THREE.Color).lerp(target.zenith, k);
      (mat.uniforms.uAuraColor.value as THREE.Color).lerp(
        target.auraPrimary,
        k,
      );
      (mat.uniforms.uAuraSecondary.value as THREE.Color).lerp(
        target.auraSecondary,
        k,
      );
      currentWarmth += (target.bokehWarmth - currentWarmth) * k;
      return currentWarmth;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

function createBokehDust(): {
  group: THREE.Group;
  update: (elapsed: number, warmth: number) => void;
  setPixelRatio: (dpr: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = 'cerebrum_atmosphere_particles';

  // Deterministic pseudo-random seed for clean gallery composition
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Layer A: ~360 crisp twinkling micro-starlight pinpoints
  const starCount = 360;
  const starPos = new Float32Array(starCount * 3);
  const starSize = new Float32Array(starCount);
  const starPhase = new Float32Array(starCount);
  const starCol = new Float32Array(starCount * 3);
  const starPalette = [
    new THREE.Color('#c7f5ff'),
    new THREE.Color('#9cc7ff'),
    new THREE.Color('#d9c8ff'),
    new THREE.Color('#ffe8b6'),
  ];

  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    const r = 28 + rand() * 52;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi) * 0.88;
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    starSize[i] = 2.6 + rand() * 5.2;
    starPhase[i] = rand() * Math.PI * 2;
    const c = starPalette[Math.floor(rand() * starPalette.length)];
    starCol[i * 3] = c.r;
    starCol[i * 3 + 1] = c.g;
    starCol[i * 3 + 2] = c.b;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(starCol, 3));

  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uWarmth: { value: 0.12 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 0.12 + aPhase) * 0.35;
        p.x += cos(uTime * 0.09 + aPhase * 1.4) * 0.25;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uPixelRatio * (46.0 / max(1.0, -mv.z));
        vColor = aColor;
        float twinkle = 0.5 + 0.5 * sin(uTime * (0.85 + fract(aPhase) * 0.9) + aPhase * 3.7);
        vAlpha = 0.08 + 0.30 * pow(twinkle, 2.2);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uWarmth;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float core = exp(-d * d * 24.0);
        vec3 tint = mix(vColor, vec3(1.0, 0.85, 0.58), uWarmth * 0.55);
        gl_FragColor = vec4(tint, core * vAlpha);
      }
    `,
  });

  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.renderOrder = -60;
  group.add(starPoints);

  // Layer B: ~55 large ultra-soft shallow-DOF bokeh wisps
  const wispCount = 55;
  const wispPos = new Float32Array(wispCount * 3);
  const wispSize = new Float32Array(wispCount);
  const wispPhase = new Float32Array(wispCount);
  const wispCol = new Float32Array(wispCount * 3);
  const wispPalette = [
    new THREE.Color('#f4d58d'), // champagne gold
    new THREE.Color('#7be8f6'), // icy cyan
    new THREE.Color('#b8a4ff'), // pale violet
  ];

  for (let i = 0; i < wispCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    const r = 20 + rand() * 34;
    wispPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    wispPos[i * 3 + 1] = r * Math.cos(phi) * 0.78;
    wispPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    wispSize[i] = 52 + rand() * 72;
    wispPhase[i] = rand() * Math.PI * 2;
    const c = wispPalette[i % wispPalette.length];
    wispCol[i * 3] = c.r;
    wispCol[i * 3 + 1] = c.g;
    wispCol[i * 3 + 2] = c.b;
  }

  const wispGeo = new THREE.BufferGeometry();
  wispGeo.setAttribute('position', new THREE.BufferAttribute(wispPos, 3));
  wispGeo.setAttribute('aSize', new THREE.BufferAttribute(wispSize, 1));
  wispGeo.setAttribute('aPhase', new THREE.BufferAttribute(wispPhase, 1));
  wispGeo.setAttribute('aColor', new THREE.BufferAttribute(wispCol, 3));

  const wispMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uWarmth: { value: 0.12 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 0.08 + aPhase) * 1.1;
        p.x += cos(uTime * 0.06 + aPhase * 1.2) * 0.8;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uPixelRatio * (34.0 / max(1.0, -mv.z));
        vColor = aColor;
        vAlpha = 0.025 + 0.030 * (0.5 + 0.5 * sin(uTime * 0.30 + aPhase * 2.0));
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uWarmth;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        // Soft optical bokeh disk with gentle bright ring falloff
        float soft = pow(max(0.0, 1.0 - d * 2.0), 2.8);
        vec3 tint = mix(vColor, vec3(0.96, 0.78, 0.44), uWarmth * 0.65);
        gl_FragColor = vec4(tint, soft * vAlpha);
      }
    `,
  });

  const wispPoints = new THREE.Points(wispGeo, wispMat);
  wispPoints.renderOrder = -55;
  group.add(wispPoints);

  return {
    group,
    update(elapsed: number, warmth: number) {
      starMat.uniforms.uTime.value = elapsed;
      starMat.uniforms.uWarmth.value = warmth;
      starPoints.rotation.y = elapsed * 0.006;

      wispMat.uniforms.uTime.value = elapsed;
      wispMat.uniforms.uWarmth.value = warmth;
      wispPoints.rotation.y = -elapsed * 0.004;
    },
    setPixelRatio(dpr: number) {
      starMat.uniforms.uPixelRatio.value = dpr;
      wispMat.uniforms.uPixelRatio.value = dpr;
    },
    dispose() {
      starGeo.dispose();
      starMat.dispose();
      wispGeo.dispose();
      wispMat.dispose();
    },
  };
}

export class BrainEngine implements BrainEngineAPI {
  private readonly container: HTMLElement;
  private readonly options: BrainEngineOptions;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly gradePass: ShaderPass;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly envRT: THREE.WebGLRenderTarget;
  private readonly backdrop: ReturnType<typeof createBackdropDome>;
  private readonly bokeh: ReturnType<typeof createBokehDust>;

  private readonly scenes: Record<ScaleLevel, SceneController>;
  private readonly macroScene: MacroBrainScene;
  private readonly neuronScene: NeuronSceneController;
  private readonly synapseScene: SynapseSceneController;

  private state: BrainAppState;
  private labels: ProjectedLabel[] = [];
  private neuronTelemetry: NeuronTelemetry = { ...DEFAULT_NEURON_TELEMETRY };
  private synapseTelemetry: SynapseTelemetry = { ...DEFAULT_SYNAPSE_TELEMETRY };

  private readonly listeners = new Set<EngineListener>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNDC = new THREE.Vector2();
  private readonly projVec = new THREE.Vector3();

  private readonly resizeObserver: ResizeObserver;
  private rafId: number | null = null;
  private disposed = false;
  private lastFrameTime = performance.now();
  private elapsed = 0;
  private lastLabelEmit = 0;
  private lastTelemetryEmit = 0;
  private lastHoverCast = 0;
  private pendingHoverEvent: PointerEvent | null = null;
  private pointerDownPos: { x: number; y: number } | null = null;
  private isDragging = false;

  // Seamless scroll-through dive state
  private inwardOverscroll = 0;
  private outwardOverscroll = 0;
  private lastWheelTime = 0;

  private cameraTween: CameraTween = {
    active: false,
    elapsed: 0,
    duration: 0.7,
    startPos: new THREE.Vector3(),
    endPos: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
    endTarget: new THREE.Vector3(),
  };

  private transition: ScaleTransition = {
    active: false,
    elapsed: 0,
    duration: 1.1,
    fromScale: 'macro',
    toScale: 'column',
    zoomingIn: true,
    startPos: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
    divePoint: new THREE.Vector3(),
    endPos: new THREE.Vector3(),
    endTarget: new THREE.Vector3(),
  };

  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onPointerLeaveBound: () => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;

  constructor(container: HTMLElement, options: BrainEngineOptions = {}) {
    this.container = container;
    this.options = options;
    this.state = {
      ...DEFAULT_APP_STATE,
      clipPlanes: { ...DEFAULT_APP_STATE.clipPlanes },
      layers: { ...DEFAULT_APP_STATE.layers },
    };

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    // WebGL Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.setClearColor(0x050811, 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene & Environment
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050811);
    this.scene.fog = new THREE.FogExp2(0x050811, 0.0085);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    this.scene.environment = this.envRT.texture;
    if ('environmentIntensity' in this.scene) {
      this.scene.environmentIntensity = 0.48;
    }

    // Balanced 3-point key / fill / rim lighting + subtle hemisphere fill
    const hemi = new THREE.HemisphereLight(0x8cb8ff, 0x0b0f22, 0.36);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 1.85);
    keyLight.position.set(14, 16, 12);
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x6ea0f5, 0.72);
    fillLight.position.set(-14, 4, 10);
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x6ce0ff, 1.45);
    rimLight.position.set(-6, 10, -16);
    this.scene.add(rimLight);

    // Atmospheric mode- & scale-reactive backdrop dome + 2-tier bokeh dust
    this.backdrop = createBackdropDome();
    this.scene.add(this.backdrop.mesh);
    this.bokeh = createBokehDust();
    this.scene.add(this.bokeh.group);

    // Camera & OrbitControls
    const initialPreset = SCALE_PRESETS.macro;
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.15, 220);
    this.camera.position.set(...initialPreset.cameraPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.enablePan = true;
    this.controls.rotateSpeed = 0.68;
    this.controls.zoomSpeed = 0.85;
    this.controls.minDistance = initialPreset.minDist;
    this.controls.maxDistance = initialPreset.maxDist;
    this.controls.target.set(...initialPreset.cameraTarget);
    this.controls.update();

    this.controls.addEventListener('start', () => {
      if (this.cameraTween.active) {
        this.cameraTween.active = false;
      }
      this.isDragging = true;
    });
    this.controls.addEventListener('end', () => {
      this.isDragging = false;
    });

    // Post-processing: RenderPass -> UnrealBloomPass -> OutputPass -> CinematicGradePass
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.composer.setSize(width, height);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.34,
      0.58,
      0.76,
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.gradePass = new ShaderPass(CINEMATIC_GRADE_SHADER);
    this.composer.addPass(this.gradePass);

    // Instantiate all 4 scale sub-scenes in isolated root groups
    this.macroScene = new MacroBrainScene();
    const columnScene = new CorticalColumnScene();
    this.neuronScene = new HeroNeuronScene();
    this.synapseScene = new SynapseScene();

    this.scenes = {
      macro: this.macroScene,
      column: columnScene,
      neuron: this.neuronScene,
      synapse: this.synapseScene,
    };

    for (const scale of SCALE_ORDER) {
      const controller = this.scenes[scale];
      controller.group.name = `scale_root_${scale}`;
      const active = scale === this.state.scaleLevel;
      controller.group.visible = active;
      controller.setFade(active ? 1 : 0);
      this.scene.add(controller.group);
    }

    // Bind listeners
    const dom = this.renderer.domElement;
    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
    };
    this.onContextRestoredBound = () => {
      this.handleResize();
    };
    this.onPointerDownBound = (e) => this.handlePointerDown(e);
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerUpBound = (e) => this.handlePointerUp(e);
    this.onPointerLeaveBound = () => this.handlePointerLeave();
    this.onWheelBound = (e) => this.handleWheel(e);
    this.onKeyDownBound = (e) => this.handleKeyDown(e);

    dom.addEventListener('webglcontextlost', this.onContextLostBound);
    dom.addEventListener('webglcontextrestored', this.onContextRestoredBound);
    dom.addEventListener('pointerdown', this.onPointerDownBound);
    dom.addEventListener('pointermove', this.onPointerMoveBound);
    dom.addEventListener('pointerup', this.onPointerUpBound);
    dom.addEventListener('pointerleave', this.onPointerLeaveBound);
    dom.addEventListener('wheel', this.onWheelBound, { passive: true });
    window.addEventListener('keydown', this.onKeyDownBound);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Pull initial biophysical snapshots
    this.pullTelemetry();
    this.emit();
    this.startLoop();
  }

  /* ==========================================================================
   * Public BrainEngineAPI
   * ======================================================================== */

  public setState(partial: Partial<BrainAppState>): void {
    if (this.disposed) return;

    const prev = this.state;
    const next: BrainAppState = {
      ...prev,
      ...partial,
      clipPlanes: partial.clipPlanes
        ? { ...prev.clipPlanes, ...partial.clipPlanes }
        : prev.clipPlanes,
      layers: partial.layers
        ? { ...prev.layers, ...partial.layers }
        : prev.layers,
    };

    const scaleChanged =
      partial.scaleLevel !== undefined && partial.scaleLevel !== prev.scaleLevel;

    // Sync control state to biophysical sub-scenes when mutated via setState
    if (
      partial.demyelinated !== undefined &&
      partial.demyelinated !== prev.demyelinated
    ) {
      this.neuronScene.setDemyelinated(partial.demyelinated);
    }

    const synPartial: SynapseConfigPartial = {};
    if (
      partial.neurotransmitter !== undefined &&
      partial.neurotransmitter !== prev.neurotransmitter
    ) {
      synPartial.neurotransmitter = partial.neurotransmitter;
    }
    if (
      partial.synapseTimeScale !== undefined &&
      partial.synapseTimeScale !== prev.synapseTimeScale
    ) {
      synPartial.timeScale = partial.synapseTimeScale;
    }
    if (
      partial.synapseAutoFire !== undefined &&
      partial.synapseAutoFire !== prev.synapseAutoFire
    ) {
      synPartial.autoFire = partial.synapseAutoFire;
    }
    if (Object.keys(synPartial).length > 0) {
      this.synapseScene.setConfig(synPartial);
    }

    this.state = next;

    if (scaleChanged && partial.scaleLevel) {
      // Trigger visual transition smoothly without re-entering setState loop
      this.startScaleTransition(prev.scaleLevel, partial.scaleLevel, next.diveRegionId ?? undefined);
    }

    this.pullTelemetry();
    this.emit();
  }

  public focusStructure(id: string): void {
    if (this.disposed) return;
    const targetScale = this.options.resolveStructureScale?.(id);
    const prevScale = this.state.scaleLevel;

    this.state = {
      ...this.state,
      selectedStructureId: id,
      diveRegionId: targetScale === 'macro' ? id : this.state.diveRegionId,
    };

    if (targetScale && targetScale !== prevScale) {
      this.diveToScale(targetScale, id);
      this.options.onStructureSelected?.(id);
      return;
    }

    const activeScene = this.scenes[this.state.scaleLevel];
    const diveTarget = activeScene.getDiveTarget?.(id);
    if (diveTarget) {
      const preset = SCALE_PRESETS[this.state.scaleLevel];
      const targetPos = diveTarget.position.clone();
      let dir: THREE.Vector3;

      if (diveTarget.normal && diveTarget.normal.lengthSq() > 0.001) {
        dir = diveTarget.normal.clone().normalize();
      } else if (targetPos.lengthSq() > 0.05) {
        dir = targetPos.clone().normalize();
      } else {
        dir = new THREE.Vector3(...preset.cameraPos).normalize();
      }

      const standoff =
        this.state.scaleLevel === 'macro'
          ? 16.5
          : this.state.scaleLevel === 'column'
            ? 8.8
            : this.state.scaleLevel === 'neuron'
              ? 10.5
              : 7.4;

      const camTarget =
        this.state.scaleLevel === 'macro'
          ? targetPos.clone().multiplyScalar(0.35)
          : targetPos.clone();

      const camPos = camTarget.clone().addScaledVector(dir, standoff);
      camPos.y = Math.max(camPos.y, camTarget.y + 1.2);
      this.applyCameraPose(
        [camPos.x, camPos.y, camPos.z],
        [camTarget.x, camTarget.y, camTarget.z],
        0.85,
      );
    }

    this.options.onStructureSelected?.(id);
    this.emit();
  }

  public diveToScale(level: ScaleLevel, regionId?: string): void {
    if (this.disposed) return;
    const prevScale = this.state.scaleLevel;

    if (prevScale === level && !this.transition.active) {
      if (regionId) {
        this.focusStructure(regionId);
      } else {
        this.resetCamera();
      }
      return;
    }

    this.state = {
      ...this.state,
      scaleLevel: level,
      diveRegionId: regionId ?? this.state.diveRegionId,
      hoveredStructureId: null,
    };

    this.startScaleTransition(prevScale, level, regionId);
    this.emit();
  }

  public resetCamera(): void {
    if (this.disposed) return;
    const preset = SCALE_PRESETS[this.state.scaleLevel];
    this.applyCameraPose(preset.cameraPos, preset.cameraTarget, 0.78);
  }

  public injectEPSP(): void {
    if (this.disposed) return;
    this.neuronScene.injectEPSP();
    this.pullTelemetry();
    this.emit();
  }

  public injectIPSP(): void {
    if (this.disposed) return;
    this.neuronScene.injectIPSP();
    this.pullTelemetry();
    this.emit();
  }

  public triggerActionPotentialBurst(): void {
    if (this.disposed) return;
    this.neuronScene.triggerBurst(4);
    this.pullTelemetry();
    this.emit();
  }

  public setDemyelinated(v: boolean): void {
    if (this.disposed) return;
    this.neuronScene.setDemyelinated(v);
    this.state = { ...this.state, demyelinated: v };
    this.pullTelemetry();
    this.emit();
  }

  public fireSynapsePulse(): void {
    if (this.disposed) return;
    this.synapseScene.firePulse();
    this.pullTelemetry();
    this.emit();
  }

  public triggerLTPBurst(): void {
    if (this.disposed) return;
    this.synapseScene.triggerLTP();
    this.pullTelemetry();
    this.emit();
  }

  public stepSynapseCascade(): void {
    if (this.disposed) return;
    this.synapseScene.stepCascade();
    this.pullTelemetry();
    this.emit();
  }

  public setSynapseConfig(partial: SynapseConfigPartial): void {
    if (this.disposed) return;
    this.synapseScene.setConfig(partial);
    this.state = {
      ...this.state,
      neurotransmitter: partial.neurotransmitter ?? this.state.neurotransmitter,
      synapseTimeScale: partial.timeScale ?? this.state.synapseTimeScale,
      synapseAutoFire: partial.autoFire ?? this.state.synapseAutoFire,
    };
    this.pullTelemetry();
    this.emit();
  }

  public applyCameraPose(
    pos: [number, number, number],
    target: [number, number, number],
    duration = 0.85,
  ): void {
    if (this.disposed) return;
    if (duration <= 0.01) {
      this.cameraTween.active = false;
      this.camera.position.set(pos[0], pos[1], pos[2]);
      this.controls.target.set(target[0], target[1], target[2]);
      this.controls.update();
      return;
    }

    this.cameraTween = {
      active: true,
      elapsed: 0,
      duration,
      startPos: this.camera.position.clone(),
      endPos: new THREE.Vector3(pos[0], pos[1], pos[2]),
      startTarget: this.controls.target.clone(),
      endTarget: new THREE.Vector3(target[0], target[1], target[2]),
    };
  }

  public subscribe(listener: EngineListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): BrainAppState {
    return this.state;
  }

  public getLabels(): ProjectedLabel[] {
    return this.labels;
  }

  public getNeuronTelemetry(): NeuronTelemetry {
    return this.neuronTelemetry;
  }

  public getSynapseTelemetry(): SynapseTelemetry {
    return this.synapseTelemetry;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('webglcontextlost', this.onContextLostBound);
    dom.removeEventListener('webglcontextrestored', this.onContextRestoredBound);
    dom.removeEventListener('pointerdown', this.onPointerDownBound);
    dom.removeEventListener('pointermove', this.onPointerMoveBound);
    dom.removeEventListener('pointerup', this.onPointerUpBound);
    dom.removeEventListener('pointerleave', this.onPointerLeaveBound);
    dom.removeEventListener('wheel', this.onWheelBound);
    window.removeEventListener('keydown', this.onKeyDownBound);

    this.controls.dispose();
    this.bokeh.dispose();
    this.backdrop.dispose();

    for (const scale of SCALE_ORDER) {
      this.scenes[scale].dispose();
    }

    this.envRT.dispose();
    this.pmrem.dispose();
    this.bloomPass.dispose();
    this.gradePass.dispose();
    this.composer.dispose();
    this.renderer.dispose();

    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }

    this.listeners.clear();
  }

  /* ==========================================================================
   * Scale Transition (Powers-of-Ten Cross-Fade & Zoom)
   * ======================================================================== */

  private startScaleTransition(
    fromScale: ScaleLevel,
    toScale: ScaleLevel,
    regionId?: string,
  ): void {
    const fromIdx = SCALE_ORDER.indexOf(fromScale);
    const toIdx = SCALE_ORDER.indexOf(toScale);
    const zoomingIn = toIdx >= fromIdx;

    // Reset all scenes visibility cleanly before starting new transition
    for (const scale of SCALE_ORDER) {
      const s = this.scenes[scale];
      s.group.scale.setScalar(1);
      if (scale !== fromScale && scale !== toScale) {
        s.group.visible = false;
        s.setFade(0);
      }
    }

    const fromScene = this.scenes[fromScale];
    const toScene = this.scenes[toScale];
    fromScene.group.visible = true;
    toScene.group.visible = true;
    fromScene.setFade(1);
    toScene.setFade(0);

    const diveInfo = fromScene.getDiveTarget?.(regionId);
    const divePoint = diveInfo
      ? diveInfo.position.clone()
      : new THREE.Vector3(0, 0, 0);

    const toPreset = SCALE_PRESETS[toScale];
    this.cameraTween.active = false;
    this.inwardOverscroll = 0;
    this.outwardOverscroll = 0;

    // Temporarily loosen OrbitControls bounds during transit
    this.controls.minDistance = 0.5;
    this.controls.maxDistance = 80;

    this.transition = {
      active: true,
      elapsed: 0,
      duration: 1.1,
      fromScale,
      toScale,
      zoomingIn,
      startPos: this.camera.position.clone(),
      startTarget: this.controls.target.clone(),
      divePoint,
      endPos: new THREE.Vector3(...toPreset.cameraPos),
      endTarget: new THREE.Vector3(...toPreset.cameraTarget),
    };
  }

  private updateTransition(dt: number): void {
    const tr = this.transition;
    if (!tr.active) return;

    tr.elapsed += dt;
    const rawT = Math.min(1, tr.elapsed / tr.duration);
    const e = easeInOutCubic(rawT);
    const expo = easeOutExpo(rawT);

    const fromScene = this.scenes[tr.fromScale];
    const toScene = this.scenes[tr.toScale];

    if (tr.zoomingIn) {
      // Rush toward dive point, then reveal next scale cleanly
      const rushTarget = new THREE.Vector3().lerpVectors(
        tr.startTarget,
        tr.divePoint,
        smoothstep(0, 0.58, rawT),
      );
      const approachPos = new THREE.Vector3().lerpVectors(
        tr.startPos,
        tr.divePoint.clone().add(new THREE.Vector3(0.4, 0.3, 1.4)),
        smoothstep(0, 0.65, rawT),
      );
      if (rawT < 0.52) {
        this.camera.position.copy(approachPos);
        this.controls.target.copy(rushTarget);
      } else {
        const settleT = easeOutExpo((rawT - 0.52) / 0.48);
        const startSettlePos = tr.endPos.clone().multiplyScalar(1.38);
        this.camera.position.lerpVectors(startSettlePos, tr.endPos, settleT);
        this.controls.target.lerpVectors(
          new THREE.Vector3(0, 0, 0),
          tr.endTarget,
          settleT,
        );
      }

      fromScene.group.scale.setScalar(1.0 + e * 0.85);
      toScene.group.scale.setScalar(0.62 + expo * 0.38);
      fromScene.setFade(1 - smoothstep(0.14, 0.66, rawT));
      toScene.setFade(smoothstep(0.32, 0.92, rawT));
    } else {
      // Pull back smoothly to parent scale
      const pullbackPos = tr.endPos.clone().multiplyScalar(0.72);
      if (rawT < 0.48) {
        const zoomOutT = easeInOutCubic(rawT / 0.48);
        this.camera.position.lerpVectors(
          tr.startPos,
          tr.startPos.clone().multiplyScalar(1.42),
          zoomOutT,
        );
        this.controls.target.lerpVectors(
          tr.startTarget,
          new THREE.Vector3(0, 0, 0),
          zoomOutT,
        );
      } else {
        const settleT = easeOutExpo((rawT - 0.48) / 0.52);
        this.camera.position.lerpVectors(pullbackPos, tr.endPos, settleT);
        this.controls.target.lerpVectors(
          new THREE.Vector3(0, 0, 0),
          tr.endTarget,
          settleT,
        );
      }

      fromScene.group.scale.setScalar(1.0 - e * 0.45);
      toScene.group.scale.setScalar(1.42 - expo * 0.42);
      fromScene.setFade(1 - smoothstep(0.12, 0.62, rawT));
      toScene.setFade(smoothstep(0.32, 0.92, rawT));
    }

    if (rawT >= 1) {
      tr.active = false;
      fromScene.group.visible = false;
      fromScene.group.scale.setScalar(1);
      fromScene.setFade(0);

      toScene.group.visible = true;
      toScene.group.scale.setScalar(1);
      toScene.setFade(1);

      const preset = SCALE_PRESETS[tr.toScale];
      this.camera.position.copy(tr.endPos);
      this.controls.target.copy(tr.endTarget);
      this.controls.minDistance = preset.minDist;
      this.controls.maxDistance = preset.maxDist;
      this.controls.update();
    }
  }

  /* ==========================================================================
   * Main Render Loop
   * ======================================================================== */

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      this.elapsed += dt;

      // Update overscroll decay
      if (now - this.lastWheelTime > 380) {
        this.inwardOverscroll = Math.max(0, this.inwardOverscroll - dt * 4);
        this.outwardOverscroll = Math.max(0, this.outwardOverscroll - dt * 4);
      }

      // Camera tween or scale transition
      if (this.transition.active) {
        this.updateTransition(dt);
      } else if (this.cameraTween.active) {
        this.cameraTween.elapsed += dt;
        const t = Math.min(
          1,
          this.cameraTween.elapsed / this.cameraTween.duration,
        );
        const e = easeInOutCubic(t);
        this.camera.position.lerpVectors(
          this.cameraTween.startPos,
          this.cameraTween.endPos,
          e,
        );
        this.controls.target.lerpVectors(
          this.cameraTween.startTarget,
          this.cameraTween.endTarget,
          e,
        );
        if (t >= 1) {
          this.cameraTween.active = false;
        }
      }

      this.controls.update();

      // Backdrop & 2-tier parallax ambient particles
      const warmth = this.backdrop.update(
        dt,
        this.elapsed,
        this.state.scaleLevel,
        this.state.renderMode,
      );
      this.bokeh.update(this.elapsed, warmth);
      this.gradePass.uniforms.uTime.value = this.elapsed;

      // Subtle living specimen float (zeroed during transitions or macro clipping)
      const isMacroClipped =
        this.state.scaleLevel === 'macro' &&
        (this.state.clipPlanes.sagittal < 0.99 ||
          this.state.clipPlanes.coronal < 0.99 ||
          this.state.clipPlanes.axial < 0.99);
      const floatTarget =
        !this.transition.active && !this.isDragging && !isMacroClipped
          ? Math.sin(this.elapsed * 0.55) * 0.06
          : 0;
      const floatLerp = 1 - Math.exp(-dt * 3.0);

      // Update visible scenes
      for (const scale of SCALE_ORDER) {
        const controller = this.scenes[scale];
        if (controller.group.visible) {
          const targetY =
            !this.transition.active && scale === this.state.scaleLevel
              ? floatTarget
              : 0;
          controller.group.position.y +=
            (targetY - controller.group.position.y) * floatLerp;
          controller.update(dt, this.elapsed, this.state);
        } else if (controller.group.position.y !== 0) {
          controller.group.position.y = 0;
        }
      }

      // Throttled hover raycast
      if (this.pendingHoverEvent && !this.isDragging && now - this.lastHoverCast > 45) {
        this.lastHoverCast = now;
        const e = this.pendingHoverEvent;
        this.pendingHoverEvent = null;
        this.performHoverRaycast(e);
      }

      // Render with Bloom
      this.composer.render();

      // Throttled label projection (~30fps)
      if (now - this.lastLabelEmit >= 33) {
        this.lastLabelEmit = now;
        this.projectLabels();
        this.emit();
      } else if (
        (this.state.scaleLevel === 'neuron' ||
          this.state.scaleLevel === 'synapse') &&
        now - this.lastTelemetryEmit >= 55
      ) {
        this.lastTelemetryEmit = now;
        this.pullTelemetry();
        this.emit();
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private pullTelemetry(): void {
    this.neuronTelemetry = this.neuronScene.getTelemetry();
    this.synapseTelemetry = this.synapseScene.getTelemetry();
  }

  private projectLabels(): void {
    if (!this.state.layers.labels || this.transition.active) {
      if (this.labels.length > 0) this.labels = [];
      return;
    }

    const activeScene = this.scenes[this.state.scaleLevel];
    const anchors = activeScene.getLabelAnchors?.(this.state);
    if (!anchors || anchors.length === 0) {
      if (this.labels.length > 0) this.labels = [];
      return;
    }

    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const projected: ProjectedLabel[] = [];

    for (const anchor of anchors) {
      this.projVec.copy(anchor.position).project(this.camera);
      const inFront =
        this.projVec.z >= -1 &&
        this.projVec.z <= 1 &&
        this.projVec.x >= -1.05 &&
        this.projVec.x <= 1.05 &&
        this.projVec.y >= -1.05 &&
        this.projVec.y <= 1.05;

      const x = (this.projVec.x * 0.5 + 0.5) * width;
      const y = (-this.projVec.y * 0.5 + 0.5) * height;

      projected.push({
        id: anchor.id,
        name: anchor.name,
        x,
        y,
        visible: inFront,
        category: anchor.category,
        selected: anchor.id === this.state.selectedStructureId,
      });
    }

    this.labels = projected;
    this.pullTelemetry();
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  /* ==========================================================================
   * Raycasting, Scroll-Through Dive, Resize, and Keyboard Shortcuts
   * ======================================================================== */

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pickAtEvent(e: PointerEvent): string | null {
    if (this.transition.active) return null;
    const activeScene = this.scenes[this.state.scaleLevel];
    const pickables = activeScene.getPickables();
    if (pickables.length === 0) return null;

    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(pickables, true);

    for (const hit of hits) {
      if (!hit.object.visible) continue;
      const id = activeScene.resolvePick(hit);
      if (id) return id;
    }
    return null;
  }

  private handlePointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.isDragging) return;
    this.pendingHoverEvent = e;
  }

  private performHoverRaycast(e: PointerEvent): void {
    const id = this.pickAtEvent(e);
    this.renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
    if (id !== this.state.hoveredStructureId) {
      this.state = { ...this.state, hoveredStructureId: id };
      this.emit();
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    if (!this.pointerDownPos) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    this.pointerDownPos = null;

    // Click threshold < 5px travel (distinguish click from orbit drag)
    if (Math.hypot(dx, dy) >= 5) return;

    const id = this.pickAtEvent(e);
    if (id) {
      this.state = { ...this.state, selectedStructureId: id };
      // Interactive biophysics shortcut: clicking dendrites/spines triggers EPSP
      if (
        this.state.scaleLevel === 'neuron' &&
        (id === 'neuron_spines' ||
          id === 'neuron_apical_dendrite' ||
          id === 'neuron_basal_dendrite')
      ) {
        this.neuronScene.injectEPSP();
        this.pullTelemetry();
      }
      this.options.onStructureSelected?.(id);
      this.emit();
    }
  }

  private handlePointerLeave(): void {
    this.pendingHoverEvent = null;
    if (this.state.hoveredStructureId !== null) {
      this.state = { ...this.state, hoveredStructureId: null };
      this.renderer.domElement.style.cursor = 'grab';
      this.emit();
    }
  }

  private handleWheel(e: WheelEvent): void {
    if (this.transition.active) return;

    const now = performance.now();
    this.lastWheelTime = now;

    const preset = SCALE_PRESETS[this.state.scaleLevel];
    const dist = this.camera.position.distanceTo(this.controls.target);
    const scaleIdx = SCALE_ORDER.indexOf(this.state.scaleLevel);

    // Scrolling in (negative deltaY) near minDistance dives to next scale
    if (e.deltaY < -4 && dist <= preset.minDist + 0.5 && scaleIdx < SCALE_ORDER.length - 1) {
      this.inwardOverscroll += 1;
      this.outwardOverscroll = 0;
      if (this.inwardOverscroll >= 2) {
        const nextScale = SCALE_ORDER[scaleIdx + 1];
        const diveRegion = this.state.selectedStructureId ?? undefined;
        this.diveToScale(nextScale, diveRegion);
      }
    } else if (e.deltaY > 4 && dist >= preset.maxDist - 0.5 && scaleIdx > 0) {
      // Scrolling out (positive deltaY) near maxDistance backs out to parent scale
      this.outwardOverscroll += 1;
      this.inwardOverscroll = 0;
      if (this.outwardOverscroll >= 2) {
        const prevScale = SCALE_ORDER[scaleIdx - 1];
        this.diveToScale(prevScale);
      }
    } else {
      this.inwardOverscroll = 0;
      this.outwardOverscroll = 0;
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    const isTyping =
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable);

    // Cmd/Ctrl + K works even inside inputs if search closed, toggles spotlight
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.setState({ searchOpen: !this.state.searchOpen });
      return;
    }

    if (e.key === 'Escape') {
      if (this.state.searchOpen) {
        this.setState({ searchOpen: false });
      } else if (this.state.selectedStructureId) {
        this.setState({ selectedStructureId: null });
      }
      return;
    }

    if (isTyping) return;

    const key = e.key.toLowerCase();
    if (key === 'h') {
      this.setState({ cinemaMode: !this.state.cinemaMode });
    } else if (key === 'r') {
      this.resetCamera();
    } else if (key === '1') {
      this.diveToScale('macro');
    } else if (key === '2') {
      this.diveToScale('column');
    } else if (key === '3') {
      this.diveToScale('neuron');
    } else if (key === '4') {
      this.diveToScale('synapse');
    } else if (e.code === 'Space') {
      if (this.state.scaleLevel === 'neuron') {
        e.preventDefault();
        this.injectEPSP();
      } else if (this.state.scaleLevel === 'synapse') {
        e.preventDefault();
        this.fireSynapsePulse();
      }
    }
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
    this.bokeh.setPixelRatio(dpr);
  }
}

// Re-export macro scene type helper so callers can check readiness if needed
export type { MacroBrainScene };
