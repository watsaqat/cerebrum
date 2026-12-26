import * as THREE from 'three';
import type {
  BrainAppState,
  DiveTarget,
  LabelAnchor,
  NeuronSceneController,
  NeuronTelemetry,
} from '../types/brain';
import { HodgkinHuxleySolver } from './hodgkinHuxley';

const SOMA_CENTER = new THREE.Vector3(-0.8, -0.3, 0);
const HERO_SPINE_POS = new THREE.Vector3(2.4, 2.2, 0.8);
const HERO_SPINE_BASE = new THREE.Vector3(2.18, 1.98, 0.65);

interface FadeEntry {
  mat: THREE.Material;
  baseOpacity: number;
  isShader?: boolean;
}

interface DendriteBranchRecord {
  curve: THREE.CatmullRomCurve3;
  rStart: number;
  rEnd: number;
  isApical: boolean;
}

interface DendriticWave {
  curve: THREE.CatmullRomCurve3;
  progress: number; // 1 -> 0 inward toward soma
  speed: number;
  isExcitatory: boolean;
  size: number;
}

interface AxonPulse {
  progress: number; // 0 -> 1 along axon curve
  velocity: number;
  saltatoryNodeIdx: number;
  saltatoryTimer: number;
  demyelinated: boolean;
  amplitude: number;
}

interface SheathRecord {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  baseQuat: THREE.Quaternion;
  mat: THREE.MeshPhysicalMaterial;
  lesionRing: THREE.Mesh;
  lesionMat: THREE.MeshBasicMaterial;
  scatterDir: THREE.Vector3;
}

interface MitoRecord {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  phase: number;
  amp: number;
}

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildTaperedTubeGeometry(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  rStart: number,
  rEnd: number,
  radialSegments = 8,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pt = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, pt);
    // Smooth organic taper (slightly flared base, sleek tip)
    const r = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(u, 0.82));
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radialSegments; j++) {
      const ang = (j / radialSegments) * Math.PI * 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      v.copy(pt).addScaledVector(N, r * cos).addScaledVector(B, r * sin);
      positions.push(v.x, v.y, v.z);
      uvs.push(u, j / radialSegments);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSomaGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -1.06),
    new THREE.Vector2(0.36, -0.98),
    new THREE.Vector2(0.76, -0.78),
    new THREE.Vector2(1.06, -0.45),
    new THREE.Vector2(1.16, -0.05),
    new THREE.Vector2(1.0, 0.36),
    new THREE.Vector2(0.68, 0.72),
    new THREE.Vector2(0.34, 1.0),
    new THREE.Vector2(0.16, 1.24),
    new THREE.Vector2(0.0, 1.3),
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  // Subtle organic pyramidal asymmetry
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const lobe = 1.0 + 0.08 * Math.cos(ang * 3.0) * (1.0 - Math.abs(y) * 0.55);
    pos.setXYZ(i, x * lobe, y, z * lobe * 0.94);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildMushroomSpineGeometry(): THREE.BufferGeometry {
  // Narrow neck + plump mushroom head pointing along +Y
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.036, 0.0),
    new THREE.Vector2(0.022, 0.08),
    new THREE.Vector2(0.024, 0.145),
    new THREE.Vector2(0.058, 0.185),
    new THREE.Vector2(0.082, 0.225),
    new THREE.Vector2(0.072, 0.268),
    new THREE.Vector2(0.04, 0.295),
    new THREE.Vector2(0.0, 0.305),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.computeVertexNormals();
  return geo;
}

function buildMyelinSheathGeometry(length: number, radius: number): THREE.BufferGeometry {
  const half = length * 0.5;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.068, -half),
    new THREE.Vector2(radius * 0.72, -half + 0.06),
    new THREE.Vector2(radius, -half + 0.15),
    new THREE.Vector2(radius * 1.03, 0),
    new THREE.Vector2(radius, half - 0.15),
    new THREE.Vector2(radius * 0.72, half - 0.06),
    new THREE.Vector2(0.068, half),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.computeVertexNormals();
  return geo;
}

export class HeroNeuronScene implements NeuronSceneController {
  public readonly group = new THREE.Group();

  private readonly hh = new HodgkinHuxleySolver();
  private readonly pickables: THREE.Object3D[] = [];
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly fadeEntries: FadeEntry[] = [];
  private readonly highlightMats = new Map<string, Array<{ mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial; baseEmissive: number }>>();

  private readonly dendriteBranches: DendriteBranchRecord[] = [];
  private readonly dendriticWaves: DendriticWave[] = [];
  private readonly axonPulses: AxonPulse[] = [];
  private readonly sheaths: SheathRecord[] = [];
  private readonly nodePositions: THREE.Vector3[] = [];
  private readonly nodeFlashes: number[] = [];
  private readonly nodeMats: THREE.MeshStandardMaterial[] = [];
  private readonly mitochondria: MitoRecord[] = [];

  private axonCurve!: THREE.CatmullRomCurve3;
  private somaShaderMat!: THREE.ShaderMaterial;
  private hillockMat!: THREE.MeshStandardMaterial;
  private nucleusMat!: THREE.MeshPhysicalMaterial;
  private heroSpineHalo!: THREE.Mesh;
  private heroSpineMat!: THREE.MeshPhysicalMaterial;
  private waveMesh!: THREE.InstancedMesh;
  private axonPulseMesh!: THREE.InstancedMesh;
  private ipspRingMesh!: THREE.Mesh;
  private ipspRingMat!: THREE.MeshBasicMaterial;
  private ipspFlash = 0;

  private readonly maxWaves = 24;
  private readonly maxAxonPulses = 12;
  private demyelinatedBlend = 0;
  private fadeAlpha = 1;

  private readonly dummy = new THREE.Object3D();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpTan = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color();
  private readonly upVec = new THREE.Vector3(0, 1, 0);

  private readonly somaUniforms = {
    uTime: { value: 0.0 },
    uDepol: { value: 0.0 }, // -1 hyperpolarized .. 0 rest .. +1 peak spike
    uHover: { value: 0.0 },
    uFade: { value: 1.0 },
  };

  constructor() {
    this.group.name = 'HeroNeuronScene';
    const rand = createSeededRandom(90127);

    this.buildSomaAndOrganelles();
    this.buildDendriticArborAndSpines(rand);
    this.buildAxonHillockAndMyelinatedAxon();
    this.buildGlialCompanions();
    this.buildWavePools();
  }

  private registerGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.disposables.push(geo);
    return geo;
  }

  private registerMat<T extends THREE.Material>(mat: T, baseOpacity: number): T {
    this.disposables.push(mat);
    this.fadeEntries.push({ mat, baseOpacity });
    return mat;
  }

  private registerHighlight(
    structureId: string,
    mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
    baseEmissive: number,
  ): void {
    const arr = this.highlightMats.get(structureId) ?? [];
    arr.push({ mat, baseEmissive });
    this.highlightMats.set(structureId, arr);
  }

  private buildSomaAndOrganelles(): void {
    const somaGroup = new THREE.Group();
    somaGroup.position.copy(SOMA_CENTER);

    // Sculpted translucent Fresnel glass-membrane soma
    this.somaShaderMat = new THREE.ShaderMaterial({
      uniforms: this.somaUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uDepol;
        uniform float uHover;
        uniform float uFade;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
          float fresnel = pow(1.0 - ndv, 2.15);

          vec3 restRim = vec3(0.42, 0.72, 1.0);
          vec3 restCore = vec3(0.24, 0.16, 0.44);
          vec3 spikeRim = vec3(1.0, 0.86, 0.42);
          vec3 spikeCore = vec3(0.95, 0.48, 0.14);
          vec3 inhibRim = vec3(0.18, 0.86, 1.0);
          vec3 inhibCore = vec3(0.05, 0.34, 0.58);

          float dep = clamp(uDepol, 0.0, 1.0);
          float hyp = clamp(-uDepol, 0.0, 1.0);

          vec3 rimColor = mix(restRim, spikeRim, dep);
          rimColor = mix(rimColor, inhibRim, hyp);
          vec3 coreColor = mix(restCore, spikeCore, dep);
          coreColor = mix(coreColor, inhibCore, hyp);

          float bioRipple = 0.92 + 0.08 * sin(vLocalPos.y * 6.0 - uTime * 2.4 + vLocalPos.x * 4.0);
          vec3 col = mix(coreColor, rimColor, fresnel * 0.92 + 0.08) * bioRipple;
          col += rimColor * (fresnel * (0.65 + 0.8 * dep) + uHover * 0.35);

          float alpha = (0.19 + 0.62 * fresnel + dep * 0.14) * uFade;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    this.disposables.push(this.somaShaderMat);
    this.fadeEntries.push({ mat: this.somaShaderMat, baseOpacity: 1, isShader: true });

    const somaMesh = new THREE.Mesh(this.registerGeo(buildSomaGeometry()), this.somaShaderMat);
    somaMesh.userData.structureId = 'neuron_soma';
    somaMesh.renderOrder = 3;
    somaGroup.add(somaMesh);
    this.pickables.push(somaMesh);

    // Subtle IPSP inhibitory shockwave ring around soma
    const ipspGeo = this.registerGeo(new THREE.TorusGeometry(1.38, 0.045, 10, 48));
    this.ipspRingMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.0,
    );
    this.ipspRingMesh = new THREE.Mesh(ipspGeo, this.ipspRingMat);
    this.ipspRingMesh.rotation.x = Math.PI * 0.42;
    somaGroup.add(this.ipspRingMesh);

    // Nucleus (sapphire-violet) + radiant Nucleolus (pearl-magenta)
    this.nucleusMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x8b5cf6,
        emissive: 0x4c1d95,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.08,
        clearcoat: 0.9,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
      0.72,
    );
    const nucleus = new THREE.Mesh(this.registerGeo(new THREE.SphereGeometry(0.5, 28, 24)), this.nucleusMat);
    nucleus.position.set(0, -0.02, 0);
    nucleus.userData.structureId = 'neuron_nucleus';
    somaGroup.add(nucleus);
    this.pickables.push(nucleus);
    this.registerHighlight('neuron_nucleus', this.nucleusMat, 0.85);

    const nucleolusMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xfdf2f8,
        emissive: 0xe879f9,
        emissiveIntensity: 1.5,
        roughness: 0.2,
        transparent: true,
        opacity: 0.96,
      }),
      0.96,
    );
    const nucleolus = new THREE.Mesh(this.registerGeo(new THREE.SphereGeometry(0.18, 18, 16)), nucleolusMat);
    nucleolus.position.set(0.08, 0.04, 0.06);
    nucleolus.userData.structureId = 'neuron_nucleus';
    somaGroup.add(nucleolus);
    this.pickables.push(nucleolus);

    // Rough ER / Nissl bodies: stacked golden-rose lamellar ribbons hugging nucleus
    const erMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xfda4af,
        emissive: 0xbe123c,
        emissiveIntensity: 0.58,
        roughness: 0.35,
        transparent: true,
        opacity: 0.82,
      }),
      0.82,
    );
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2 + 0.3;
      const r = 0.64 + (i % 2) * 0.08;
      const erGeo = this.registerGeo(new THREE.TorusGeometry(r, 0.048, 8, 24, Math.PI * 0.72));
      const er = new THREE.Mesh(erGeo, erMat);
      er.rotation.set(0.45 * Math.sin(ang), ang, 0.65 * Math.cos(ang));
      er.position.y = -0.18 + (i - 2) * 0.14;
      er.userData.structureId = 'neuron_soma';
      somaGroup.add(er);
    }

    // Drifting Mitochondria inside the soma
    const mitoGeo = this.registerGeo(new THREE.CapsuleGeometry(0.065, 0.16, 6, 12));
    const mitoMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xfcd34d,
        emissive: 0xd97706,
        emissiveIntensity: 0.8,
        roughness: 0.28,
        transparent: true,
        opacity: 0.9,
      }),
      0.9,
    );
    const mitoOffsets = [
      new THREE.Vector3(0.68, 0.28, 0.32),
      new THREE.Vector3(-0.72, -0.12, 0.34),
      new THREE.Vector3(0.55, -0.42, -0.36),
      new THREE.Vector3(-0.56, 0.45, -0.25),
      new THREE.Vector3(0.18, -0.68, 0.42),
      new THREE.Vector3(-0.2, 0.66, 0.3),
    ];
    mitoOffsets.forEach((p, i) => {
      const m = new THREE.Mesh(mitoGeo, mitoMat);
      m.position.copy(p);
      m.rotation.set(i * 0.7, i * 1.1, i * 0.5);
      somaGroup.add(m);
      this.mitochondria.push({ mesh: m, basePos: p.clone(), phase: i * 1.35, amp: 0.055 });
    });

    this.group.add(somaGroup);
  }

  private buildDendriticArborAndSpines(rand: () => number): void {
    const apicalMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xc4b5fd,
        emissive: 0x5b21b6,
        emissiveIntensity: 0.42,
        roughness: 0.28,
        metalness: 0.06,
        clearcoat: 0.8,
        transparent: true,
        opacity: 0.9,
      }),
      0.9,
    );
    this.registerHighlight('neuron_apical_dendrite', apicalMat, 0.42);

    const basalMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x93c5fd,
        emissive: 0x1e40af,
        emissiveIntensity: 0.42,
        roughness: 0.3,
        metalness: 0.06,
        clearcoat: 0.75,
        transparent: true,
        opacity: 0.9,
      }),
      0.9,
    );
    this.registerHighlight('neuron_basal_dendrite', basalMat, 0.42);

    const addBranch = (
      pts: THREE.Vector3[],
      rStart: number,
      rEnd: number,
      isApical: boolean,
      tubularSegs = 22,
    ): THREE.CatmullRomCurve3 => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = this.registerGeo(buildTaperedTubeGeometry(curve, tubularSegs, rStart, rEnd, 9));
      const mesh = new THREE.Mesh(geo, isApical ? apicalMat : basalMat);
      mesh.userData.structureId = isApical ? 'neuron_apical_dendrite' : 'neuron_basal_dendrite';
      this.group.add(mesh);
      this.pickables.push(mesh);
      this.dendriteBranches.push({ curve, rStart, rEnd, isApical });
      return curve;
    };

    // Main Apical Dendrite Trunk ascending gracefully from soma apex
    const mainApical = addBranch(
      [
        new THREE.Vector3(-0.8, 0.82, 0.0),
        new THREE.Vector3(-0.55, 1.85, 0.08),
        new THREE.Vector3(-0.18, 2.95, 0.14),
        new THREE.Vector3(0.32, 3.95, 0.12),
        new THREE.Vector3(0.72, 4.78, 0.05),
      ],
      0.24,
      0.085,
      true,
      34,
    );

    // Hero oblique branch passing right beneath HERO_SPINE_POS (2.4, 2.2, 0.8)
    addBranch(
      [
        mainApical.getPointAt(0.24),
        new THREE.Vector3(0.45, 1.72, 0.32),
        new THREE.Vector3(1.38, 1.88, 0.5),
        HERO_SPINE_BASE.clone(),
        new THREE.Vector3(3.1, 2.32, 0.92),
        new THREE.Vector3(3.75, 2.72, 0.72),
      ],
      0.115,
      0.032,
      true,
      24,
    );

    // Additional oblique collaterals
    const obliqueSpecs = [
      { t: 0.36, dirs: [new THREE.Vector3(-1.4, 2.55, 0.55), new THREE.Vector3(-2.7, 3.1, 0.85)] },
      { t: 0.48, dirs: [new THREE.Vector3(0.95, 3.05, -0.75), new THREE.Vector3(2.2, 3.45, -1.35)] },
      { t: 0.62, dirs: [new THREE.Vector3(-1.1, 3.65, -0.55), new THREE.Vector3(-2.45, 4.15, -0.95)] },
      { t: 0.72, dirs: [new THREE.Vector3(1.55, 4.05, 0.68), new THREE.Vector3(2.75, 4.45, 1.15)] },
    ];
    for (const ob of obliqueSpecs) {
      const origin = mainApical.getPointAt(ob.t);
      const b = addBranch([origin, ob.dirs[0], ob.dirs[1]], 0.09, 0.024, true, 18);
      // Secondary fork
      const forkStart = b.getPointAt(0.55);
      const tip = ob.dirs[1].clone().add(new THREE.Vector3((rand() - 0.5) * 1.1, 0.65, (rand() - 0.5) * 0.9));
      addBranch([forkStart, forkStart.clone().lerp(tip, 0.5).add(new THREE.Vector3(0, 0.25, 0)), tip], 0.045, 0.016, true, 12);
    }

    // Lush Apical Terminal Tuft
    const tuftOrigin = mainApical.getPointAt(0.94);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.15;
      const spread = 1.65 + (i % 2) * 0.75;
      const mid = tuftOrigin.clone().add(new THREE.Vector3(Math.cos(a) * spread * 0.52, 0.58 + (i % 2) * 0.18, Math.sin(a) * spread * 0.42));
      const end = tuftOrigin.clone().add(new THREE.Vector3(Math.cos(a) * spread, 1.05 + (i % 3) * 0.24, Math.sin(a) * spread * 0.72));
      addBranch([tuftOrigin, mid, end], 0.072, 0.018, true, 16);
      // Sub-tuftlet
      const subEnd = end.clone().add(new THREE.Vector3(Math.cos(a + 0.5) * 0.7, 0.45, Math.sin(a + 0.5) * 0.55));
      addBranch([mid, mid.clone().lerp(subEnd, 0.5), subEnd], 0.036, 0.012, true, 10);
    }

    // 6 Spreading Basal Dendrites radiating around the soma base
    const basalAngles = [2.6, 3.3, 4.05, 5.15, 0.35, 1.55];
    basalAngles.forEach((ang, i) => {
      const origin = SOMA_CENTER.clone().add(new THREE.Vector3(Math.cos(ang) * 0.85, -0.52 - (i % 2) * 0.15, Math.sin(ang) * 0.78));
      const reach = 2.6 + (i % 3) * 0.55;
      const mid = origin.clone().add(new THREE.Vector3(Math.cos(ang) * reach * 0.48, -0.55 - (i % 2) * 0.2, Math.sin(ang) * reach * 0.46));
      const end = origin.clone().add(new THREE.Vector3(Math.cos(ang) * reach, -1.15 + (i % 3) * 0.28, Math.sin(ang) * reach * 0.82));
      const bCurve = addBranch([origin, mid, end], 0.12, 0.025, false, 18);

      // Bifurcating child twigs
      for (const side of [-1, 1]) {
        const start = bCurve.getPointAt(0.45 + (side > 0 ? 0.12 : 0));
        const subAng = ang + side * (0.48 + rand() * 0.25);
        const subEnd = start.clone().add(new THREE.Vector3(Math.cos(subAng) * 1.45, -0.4 + side * 0.35, Math.sin(subAng) * 1.25));
        addBranch([start, start.clone().lerp(subEnd, 0.55), subEnd], 0.056, 0.015, false, 12);
      }
    });

    // --- 280+ Instanced Mushroom-Shaped Dendritic Spines ---
    const spineGeo = this.registerGeo(buildMushroomSpineGeometry());
    const spineMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xd97706,
        emissiveIntensity: 0.52,
        roughness: 0.24,
        metalness: 0.08,
        transparent: true,
        opacity: 0.94,
      }),
      0.94,
    );
    this.registerHighlight('neuron_spines', spineMat, 0.52);

    const spineTransforms: THREE.Matrix4[] = [];
    const spineColors: THREE.Color[] = [];
    const pt = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const radial = new THREE.Vector3();
    const ortho = new THREE.Vector3();

    for (const br of this.dendriteBranches) {
      const count = br.curve.getLength() > 3.2 ? 14 : br.curve.getLength() > 1.8 ? 9 : 6;
      for (let i = 0; i < count; i++) {
        const u = 0.14 + (i / Math.max(1, count - 1)) * 0.8 + (rand() - 0.5) * 0.04;
        const uc = Math.max(0.08, Math.min(0.95, u));
        br.curve.getPointAt(uc, pt);
        br.curve.getTangentAt(uc, tan).normalize();

        // Build perpendicular frame
        ortho.set(Math.abs(tan.y) < 0.9 ? 0 : 1, Math.abs(tan.y) < 0.9 ? 1 : 0, 0);
        const n1 = new THREE.Vector3().crossVectors(tan, ortho).normalize();
        const n2 = new THREE.Vector3().crossVectors(tan, n1).normalize();
        const phi = rand() * Math.PI * 2;
        radial.copy(n1).multiplyScalar(Math.cos(phi)).addScaledVector(n2, Math.sin(phi)).normalize();

        const localR = THREE.MathUtils.lerp(br.rStart, br.rEnd, Math.pow(uc, 0.82));
        this.dummy.position.copy(pt).addScaledVector(radial, localR * 0.88);
        this.dummy.quaternion.setFromUnitVectors(this.upVec, radial);
        this.dummy.scale.setScalar(0.75 + rand() * 0.55);
        this.dummy.updateMatrix();
        spineTransforms.push(this.dummy.matrix.clone());

        spineColors.push(
          br.isApical
            ? new THREE.Color().setHSL(0.11 + rand() * 0.04, 0.92, 0.72)
            : new THREE.Color().setHSL(0.54 + rand() * 0.08, 0.85, 0.74),
        );
      }
    }

    const spinesMesh = new THREE.InstancedMesh(spineGeo, spineMat, spineTransforms.length);
    spineTransforms.forEach((m, idx) => {
      spinesMesh.setMatrixAt(idx, m);
      spinesMesh.setColorAt(idx, spineColors[idx]);
    });
    spinesMesh.instanceMatrix.needsUpdate = true;
    if (spinesMesh.instanceColor) spinesMesh.instanceColor.needsUpdate = true;
    spinesMesh.userData.structureId = 'neuron_spines';
    this.group.add(spinesMesh);
    this.pickables.push(spinesMesh);

    // Highlighted Hero Dendritic Spine at (2.4, 2.2, 0.8) for Scale 4 dive target!
    const spineDir = HERO_SPINE_POS.clone().sub(HERO_SPINE_BASE);
    const spineLen = spineDir.length();
    this.heroSpineMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xfef3c7,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.25,
        roughness: 0.16,
        metalness: 0.12,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.98,
      }),
      0.98,
    );
    const heroSpine = new THREE.Mesh(this.registerGeo(buildMushroomSpineGeometry()), this.heroSpineMat);
    heroSpine.position.copy(HERO_SPINE_BASE);
    heroSpine.quaternion.setFromUnitVectors(this.upVec, spineDir.clone().normalize());
    heroSpine.scale.set(1.45, spineLen / 0.25, 1.45);
    heroSpine.userData.structureId = 'neuron_spines';
    this.group.add(heroSpine);
    this.pickables.push(heroSpine);

    const haloGeo = this.registerGeo(new THREE.TorusGeometry(0.32, 0.014, 8, 36));
    const haloMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.8,
    );
    this.heroSpineHalo = new THREE.Mesh(haloGeo, haloMat);
    this.heroSpineHalo.position.copy(HERO_SPINE_POS);
    this.heroSpineHalo.lookAt(9.5, 2.5, 11.5);
    this.group.add(this.heroSpineHalo);
  }

  private buildAxonHillockAndMyelinatedAxon(): void {
    // Flared Axon Hillock / Axon Initial Segment (AIS)
    const hillockCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.8, -1.16, 0.0),
      new THREE.Vector3(-0.7, -1.62, 0.03),
      new THREE.Vector3(-0.55, -2.08, 0.06),
    ]);
    this.hillockMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xd97706,
        emissiveIntensity: 0.72,
        roughness: 0.22,
        metalness: 0.15,
        transparent: true,
        opacity: 0.94,
      }),
      0.94,
    );
    this.registerHighlight('neuron_hillock', this.hillockMat, 0.72);
    const hillockMesh = new THREE.Mesh(
      this.registerGeo(buildTaperedTubeGeometry(hillockCurve, 14, 0.34, 0.11, 14)),
      this.hillockMat,
    );
    hillockMesh.userData.structureId = 'neuron_hillock';
    this.group.add(hillockMesh);
    this.pickables.push(hillockMesh);

    // Sweeping myelinated axon core
    this.axonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.55, -2.08, 0.06),
      new THREE.Vector3(-0.08, -3.12, 0.18),
      new THREE.Vector3(1.55, -3.55, 0.14),
      new THREE.Vector3(3.45, -2.95, -0.14),
      new THREE.Vector3(5.05, -1.85, -0.05),
      new THREE.Vector3(6.25, -0.82, 0.12),
      new THREE.Vector3(7.05, -0.35, 0.18),
    ]);
    const bareAxonMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xb45309,
        emissiveIntensity: 0.48,
        roughness: 0.3,
        transparent: true,
        opacity: 0.95,
      }),
      0.95,
    );
    const axonCore = new THREE.Mesh(
      this.registerGeo(new THREE.TubeGeometry(this.axonCurve, 72, 0.068, 12, false)),
      bareAxonMat,
    );
    axonCore.userData.structureId = 'neuron_ranvier';
    this.group.add(axonCore);

    // 7 Segmented Pearl-Cyan Myelin Sheaths separated by 6 golden Nodes of Ranvier
    const totalLen = this.axonCurve.getLength();
    const sheathCount = 7;
    const startU = 0.03;
    const endU = 0.93;
    const gapU = 0.034;
    const sheathSpanU = (endU - startU - gapU * (sheathCount - 1)) / sheathCount;
    const sheathWorldLen = sheathSpanU * totalLen;

    const naBeadGeo = this.registerGeo(new THREE.SphereGeometry(0.022, 7, 6));
    const naBeadMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.9,
      }),
      0.9,
    );

    const lesionGeo = this.registerGeo(new THREE.TorusGeometry(0.24, 0.032, 8, 28));

    const sheathCenters: THREE.Vector3[] = [];
    for (let i = 0; i < sheathCount; i++) {
      const uMid = startU + i * (sheathSpanU + gapU) + sheathSpanU * 0.5;
      const pos = this.axonCurve.getPointAt(uMid);
      const tan = this.axonCurve.getTangentAt(uMid).normalize();
      sheathCenters.push(pos.clone());

      const mat = this.registerMat(
        new THREE.MeshPhysicalMaterial({
          color: 0xa5f3fc,
          emissive: 0x0e7490,
          emissiveIntensity: 0.55,
          roughness: 0.16,
          metalness: 0.08,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
          transparent: true,
          opacity: 0.88,
        }),
        0.88,
      );
      this.registerHighlight('neuron_myelin', mat, 0.55);

      const mesh = new THREE.Mesh(
        this.registerGeo(buildMyelinSheathGeometry(sheathWorldLen * 0.96, 0.215)),
        mat,
      );
      mesh.position.copy(pos);
      mesh.quaternion.setFromUnitVectors(this.upVec, tan);
      mesh.userData.structureId = 'neuron_myelin';
      this.group.add(mesh);
      this.pickables.push(mesh);

      // Hidden amber lesion ring revealed only in demyelinated mode
      const lesionMat = this.registerMat(
        new THREE.MeshBasicMaterial({
          color: 0xf97316,
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
        0.0,
      );
      const lesionRing = new THREE.Mesh(lesionGeo, lesionMat);
      lesionRing.position.copy(pos);
      lesionRing.quaternion.setFromUnitVectors(this.upVec, tan);
      lesionRing.rotateX(Math.PI / 2);
      this.group.add(lesionRing);

      const scatterDir = new THREE.Vector3(
        Math.sin(i * 2.1),
        Math.cos(i * 1.7) * 0.8,
        Math.cos(i * 2.9) * 0.9,
      ).normalize();
      this.sheaths.push({
        mesh,
        basePos: pos.clone(),
        baseQuat: mesh.quaternion.clone(),
        mat,
        lesionRing,
        lesionMat,
        scatterDir,
      });

      // Node of Ranvier between sheath i and i+1
      if (i < sheathCount - 1) {
        const nodeU = startU + (i + 1) * sheathSpanU + (i + 0.5) * gapU;
        const nPos = this.axonCurve.getPointAt(nodeU);
        const nTan = this.axonCurve.getTangentAt(nodeU).normalize();
        this.nodePositions.push(nPos.clone());
        this.nodeFlashes.push(0);

        const nodeMat = this.registerMat(
          new THREE.MeshStandardMaterial({
            color: 0xfde68a,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.95,
            roughness: 0.2,
            transparent: true,
            opacity: 0.96,
          }),
          0.96,
        );
        this.registerHighlight('neuron_ranvier', nodeMat, 0.95);
        this.nodeMats.push(nodeMat);

        const nodeRing = new THREE.Mesh(
          this.registerGeo(new THREE.TorusGeometry(0.115, 0.036, 10, 22)),
          nodeMat,
        );
        nodeRing.position.copy(nPos);
        nodeRing.quaternion.setFromUnitVectors(this.upVec, nTan);
        nodeRing.rotateX(Math.PI / 2);
        nodeRing.userData.structureId = 'neuron_ranvier';
        this.group.add(nodeRing);
        this.pickables.push(nodeRing);

        // Ring of tiny voltage-gated Na+ channel beads around each Node
        const perp1 = new THREE.Vector3(0, 1, 0).cross(nTan).normalize();
        if (perp1.lengthSq() < 0.01) perp1.set(1, 0, 0);
        const perp2 = new THREE.Vector3().crossVectors(nTan, perp1).normalize();
        for (let b = 0; b < 8; b++) {
          const ang = (b / 8) * Math.PI * 2;
          const bead = new THREE.Mesh(naBeadGeo, naBeadMat);
          bead.position
            .copy(nPos)
            .addScaledVector(perp1, Math.cos(ang) * 0.145)
            .addScaledVector(perp2, Math.sin(ang) * 0.145);
          this.group.add(bead);
        }
      }
    }

    // Distal branching Axon Terminal Boutons
    const endPos = this.axonCurve.getPointAt(1);
    const termMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xfde68a,
        emissive: 0xd97706,
        emissiveIntensity: 0.72,
        roughness: 0.22,
        clearcoat: 0.9,
        transparent: true,
        opacity: 0.92,
      }),
      0.92,
    );
    const termOffsets = [
      new THREE.Vector3(0.85, 0.55, 0.22),
      new THREE.Vector3(1.05, -0.25, -0.35),
      new THREE.Vector3(0.65, -0.82, 0.42),
    ];
    for (const off of termOffsets) {
      const tip = endPos.clone().add(off);
      const tc = new THREE.CatmullRomCurve3([endPos, endPos.clone().lerp(tip, 0.5).add(new THREE.Vector3(0, 0.12, 0)), tip]);
      this.group.add(
        new THREE.Mesh(this.registerGeo(buildTaperedTubeGeometry(tc, 10, 0.06, 0.032, 8)), termMat),
      );
      const bouton = new THREE.Mesh(this.registerGeo(new THREE.SphereGeometry(0.15, 16, 12)), termMat);
      bouton.position.copy(tip);
      this.group.add(bouton);
    }

    // Sculpted Oligodendrocyte clasping 4 adjacent myelin sheaths with cytoplasmic arms
    const oligoPos = new THREE.Vector3(2.45, -4.55, 1.05);
    const oligoMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x67e8f9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.68,
        roughness: 0.22,
        clearcoat: 0.85,
        transparent: true,
        opacity: 0.92,
      }),
      0.92,
    );
    this.registerHighlight('neuron_oligodendrocyte', oligoMat, 0.68);
    const oligoSoma = new THREE.Mesh(this.registerGeo(new THREE.IcosahedronGeometry(0.42, 2)), oligoMat);
    oligoSoma.position.copy(oligoPos);
    oligoSoma.scale.set(1.12, 0.88, 1.0);
    oligoSoma.userData.structureId = 'neuron_oligodendrocyte';
    this.group.add(oligoSoma);
    this.pickables.push(oligoSoma);

    for (const idx of [1, 2, 3, 4]) {
      const target = sheathCenters[idx];
      if (!target) continue;
      const mid = oligoPos.clone().lerp(target, 0.5).add(new THREE.Vector3(0, -0.15, 0.28));
      const armCurve = new THREE.CatmullRomCurve3([oligoPos, mid, target]);
      const armMesh = new THREE.Mesh(
        this.registerGeo(buildTaperedTubeGeometry(armCurve, 14, 0.075, 0.036, 8)),
        oligoMat,
      );
      armMesh.userData.structureId = 'neuron_oligodendrocyte';
      this.group.add(armMesh);
      this.pickables.push(armMesh);
    }
  }

  private buildGlialCompanions(): void {
    // Sculpted star-shaped Astrocyte hovering beside basal/soma perimeter
    const astroPos = new THREE.Vector3(-3.65, 1.15, -0.95);
    const astroMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x5eead4,
        emissive: 0x0f766e,
        emissiveIntensity: 0.65,
        roughness: 0.26,
        clearcoat: 0.7,
        transparent: true,
        opacity: 0.9,
      }),
      0.9,
    );
    this.registerHighlight('neuron_astrocyte', astroMat, 0.65);

    const astroSoma = new THREE.Mesh(this.registerGeo(new THREE.IcosahedronGeometry(0.38, 2)), astroMat);
    astroSoma.position.copy(astroPos);
    astroSoma.userData.structureId = 'neuron_astrocyte';
    this.group.add(astroSoma);
    this.pickables.push(astroSoma);

    const armTips = [
      new THREE.Vector3(-2.0, 0.4, -0.35),
      new THREE.Vector3(-2.35, -0.35, -0.18),
      new THREE.Vector3(-4.85, 2.05, -0.55),
      new THREE.Vector3(-4.95, 0.5, -1.65),
      new THREE.Vector3(-3.2, 2.65, -1.25),
      new THREE.Vector3(-3.1, -0.25, -1.8),
      new THREE.Vector3(-4.2, 1.9, 0.35),
      new THREE.Vector3(-2.85, 1.15, 0.45),
    ];
    armTips.forEach((tip, i) => {
      const mid = astroPos.clone().lerp(tip, 0.52).add(new THREE.Vector3(0, (i % 2 === 0 ? 1 : -1) * 0.16, 0.08));
      const c = new THREE.CatmullRomCurve3([astroPos, mid, tip]);
      const mesh = new THREE.Mesh(
        this.registerGeo(buildTaperedTubeGeometry(c, 12, 0.082, 0.02, 7)),
        astroMat,
      );
      mesh.userData.structureId = 'neuron_astrocyte';
      this.group.add(mesh);
      this.pickables.push(mesh);
    });
  }

  private buildWavePools(): void {
    const waveGeo = this.registerGeo(new THREE.SphereGeometry(1, 12, 10));
    const waveMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.96,
    );
    this.waveMesh = new THREE.InstancedMesh(waveGeo, waveMat, this.maxWaves);
    for (let i = 0; i < this.maxWaves; i++) {
      this.waveMesh.setColorAt(i, this.tmpColor.setHex(0xfbbf24));
    }
    if (this.waveMesh.instanceColor) this.waveMesh.instanceColor.needsUpdate = true;
    this.waveMesh.count = 0;
    this.group.add(this.waveMesh);

    const apGeo = this.registerGeo(new THREE.SphereGeometry(1, 16, 12));
    const apMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.98,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.98,
    );
    this.axonPulseMesh = new THREE.InstancedMesh(apGeo, apMat, this.maxAxonPulses);
    for (let i = 0; i < this.maxAxonPulses; i++) {
      this.axonPulseMesh.setColorAt(i, this.tmpColor.setHex(0xfef08a));
    }
    if (this.axonPulseMesh.instanceColor) this.axonPulseMesh.instanceColor.needsUpdate = true;
    this.axonPulseMesh.count = 0;
    this.group.add(this.axonPulseMesh);
  }

  private spawnDendriticWave(isExcitatory: boolean, nearPoint?: THREE.Vector3): void {
    if (this.dendriteBranches.length === 0) return;
    let bestBranch = this.dendriteBranches[Math.floor(Math.random() * this.dendriteBranches.length)];
    if (nearPoint) {
      let bestDist = Infinity;
      for (const b of this.dendriteBranches) {
        const d = b.curve.getPointAt(0.6).distanceToSquared(nearPoint);
        if (d < bestDist) {
          bestDist = d;
          bestBranch = b;
        }
      }
    }
    this.dendriticWaves.push({
      curve: bestBranch.curve,
      progress: 1.0,
      speed: isExcitatory ? 1.35 : 1.5,
      isExcitatory,
      size: isExcitatory ? 0.14 : 0.16,
    });
    if (this.dendriticWaves.length > this.maxWaves) {
      this.dendriticWaves.shift();
    }
  }

  private spawnAxonPulse(): void {
    const demyel = this.hh.isDemyelinated();
    this.axonPulses.push({
      progress: 0.0,
      velocity: demyel ? 0.24 : 2.1, // ~4 m/s crawl vs ~80 m/s saltatory leap
      saltatoryNodeIdx: 0,
      saltatoryTimer: 0,
      demyelinated: demyel,
      amplitude: 1.0,
    });
    if (this.axonPulses.length > this.maxAxonPulses) {
      this.axonPulses.shift();
    }
  }

  public injectEPSP(amplitude = 28): void {
    this.hh.injectEPSP(amplitude);
    // Spawn 2 converging warm amber EPSP waves along dendrites
    this.spawnDendriticWave(true);
    this.spawnDendriticWave(true);
  }

  public injectIPSP(amplitude = 22): void {
    this.hh.injectIPSP(amplitude);
    this.ipspFlash = 1.0;
    this.spawnDendriticWave(false);
  }

  public triggerBurst(count = 4): void {
    this.hh.triggerBurst(count);
    for (let i = 0; i < 3; i++) {
      this.spawnDendriticWave(true);
    }
  }

  public setDemyelinated(demyelinated: boolean): void {
    this.hh.setDemyelinated(demyelinated);
  }

  public getTelemetry(): NeuronTelemetry {
    return this.hh.getTelemetry();
  }

  public update(dt: number, elapsed: number, state: BrainAppState): void {
    const clampedDt = Math.max(0, Math.min(0.05, dt));
    if (this.hh.isDemyelinated() !== state.demyelinated) {
      this.hh.setDemyelinated(state.demyelinated);
    }

    this.hh.step(clampedDt);
    const telem = this.hh.getTelemetry();
    const newSpikes = this.hh.consumeSpikes();
    for (let i = 0; i < newSpikes; i++) {
      this.spawnAxonPulse();
    }

    // Update soma membrane Fresnel shader depolarization (-82..+40 mV mapped cleanly)
    const vm = telem.membranePotentialMv;
    const depolNorm =
      vm >= -68.0
        ? THREE.MathUtils.clamp((vm + 68.0) / 96.0, 0, 1)
        : -THREE.MathUtils.clamp((-68.0 - vm) / 14.0, 0, 1);

    this.somaUniforms.uTime.value = elapsed;
    this.somaUniforms.uDepol.value = depolNorm;
    this.somaUniforms.uHover.value =
      state.hoveredStructureId === 'neuron_soma' || state.selectedStructureId === 'neuron_soma'
        ? 1.0
        : 0.0;

    // Hillock flares brilliantly during AP initiation
    this.hillockMat.emissiveIntensity =
      0.72 + Math.max(0, depolNorm) * 2.1 + (state.selectedStructureId === 'neuron_hillock' ? 0.5 : 0);

    // IPSP shockwave halo
    this.ipspFlash = Math.max(0, this.ipspFlash - clampedDt * 2.0);
    this.ipspRingMat.opacity = this.ipspFlash * 0.72 * this.fadeAlpha;
    this.ipspRingMesh.scale.setScalar(1.0 + (1.0 - this.ipspFlash) * 0.85);

    // Hero dendritic spine halo pulse
    const hPulse = 0.5 + 0.5 * Math.sin(elapsed * 3.1);
    this.heroSpineHalo.scale.setScalar(1.0 + 0.16 * hPulse);
    this.heroSpineMat.emissiveIntensity = 1.05 + 0.55 * hPulse;

    // Gentle organelle drift inside soma
    for (const m of this.mitochondria) {
      m.mesh.position.set(
        m.basePos.x + Math.sin(elapsed * 0.85 + m.phase) * m.amp,
        m.basePos.y + Math.cos(elapsed * 0.72 + m.phase * 1.2) * m.amp,
        m.basePos.z + Math.sin(elapsed * 0.65 + m.phase * 0.7) * m.amp,
      );
      m.mesh.rotation.z += clampedDt * 0.22;
    }

    // Animate demyelination dissolving / lesion glow
    const targetDem = state.demyelinated ? 1.0 : 0.0;
    this.demyelinatedBlend = THREE.MathUtils.lerp(
      this.demyelinatedBlend,
      targetDem,
      Math.min(1, clampedDt * 3.8),
    );
    this.sheaths.forEach((s, idx) => {
      const b = this.demyelinatedBlend;
      const fragOffset = b * (0.28 + 0.08 * Math.sin(elapsed * 2.0 + idx));
      s.mesh.position.copy(s.basePos).addScaledVector(s.scatterDir, fragOffset);
      s.mesh.quaternion.copy(s.baseQuat);
      s.mesh.rotateZ(b * 0.35 * (idx % 2 === 0 ? 1 : -1));
      s.mesh.scale.set(1.0 - b * 0.42, 1.0 - b * 0.55, 1.0 - b * 0.42);
      s.mat.opacity = (0.88 - b * 0.58) * this.fadeAlpha;
      s.mat.color.setHex(b > 0.35 ? 0xfdba74 : 0xa5f3fc);
      s.mat.emissive.setHex(b > 0.35 ? 0x9a3412 : 0x0e7490);
      s.lesionMat.opacity = b * (0.38 + 0.25 * Math.sin(elapsed * 4.2 + idx * 1.1)) * this.fadeAlpha;
    });

    // Update converging EPSP / IPSP dendritic waves
    const aliveWaves: DendriticWave[] = [];
    for (let i = 0; i < this.dendriticWaves.length; i++) {
      const w = this.dendriticWaves[i];
      w.progress -= clampedDt * w.speed;
      if (w.progress > 0) {
        aliveWaves.push(w);
      }
    }
    this.dendriticWaves.length = 0;
    this.dendriticWaves.push(...aliveWaves);

    this.waveMesh.count = Math.min(this.maxWaves, this.dendriticWaves.length);
    for (let i = 0; i < this.waveMesh.count; i++) {
      const w = this.dendriticWaves[i];
      w.curve.getPointAt(Math.max(0, Math.min(1, w.progress)), this.tmpPos);
      const env = Math.sin(w.progress * Math.PI);
      this.dummy.position.copy(this.tmpPos);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(w.size * (0.55 + 0.9 * env));
      this.dummy.updateMatrix();
      this.waveMesh.setMatrixAt(i, this.dummy.matrix);
      this.tmpColor.setHex(w.isExcitatory ? 0xfbbf24 : 0x22d3ee);
      this.waveMesh.setColorAt(i, this.tmpColor);
    }
    this.waveMesh.instanceMatrix.needsUpdate = true;
    if (this.waveMesh.instanceColor) this.waveMesh.instanceColor.needsUpdate = true;

    // Decay Node of Ranvier flashes
    for (let i = 0; i < this.nodeFlashes.length; i++) {
      this.nodeFlashes[i] = Math.max(0, this.nodeFlashes[i] - clampedDt * 3.8);
      this.nodeMats[i].emissiveIntensity =
        0.9 + this.nodeFlashes[i] * 2.8 + (state.selectedStructureId === 'neuron_ranvier' ? 0.45 : 0);
    }

    // Update Action Potential propagation (Saltatory leap vs slow attenuated demyelinated crawl)
    const alivePulses: AxonPulse[] = [];
    for (let i = 0; i < this.axonPulses.length; i++) {
      const p = this.axonPulses[i];
      if (!p.demyelinated) {
        p.saltatoryTimer += clampedDt;
        const stepInterval = 0.068; // rapid discontinuous node-to-node jump!
        if (p.saltatoryTimer >= stepInterval) {
          p.saltatoryTimer = 0;
          if (p.saltatoryNodeIdx < this.nodeFlashes.length) {
            this.nodeFlashes[p.saltatoryNodeIdx] = 1.0;
          }
          p.saltatoryNodeIdx += 1;
        }
        const frac = p.saltatoryTimer / stepInterval;
        p.progress = (p.saltatoryNodeIdx + frac * 0.25) / (this.nodePositions.length + 1);
        p.amplitude = 1.0;
      } else {
        p.progress += clampedDt * p.velocity;
        p.amplitude = Math.max(0.22, 1.0 - p.progress * 0.85);
      }

      if (p.progress < 1.0) {
        alivePulses.push(p);
      }
    }
    this.axonPulses.length = 0;
    this.axonPulses.push(...alivePulses);

    this.axonPulseMesh.count = Math.min(this.maxAxonPulses, this.axonPulses.length);
    for (let i = 0; i < this.axonPulseMesh.count; i++) {
      const p = this.axonPulses[i];
      const u = Math.max(0, Math.min(1, p.progress));
      if (!p.demyelinated && p.saltatoryNodeIdx < this.nodePositions.length) {
        this.tmpPos.copy(this.nodePositions[p.saltatoryNodeIdx]);
      } else {
        this.axonCurve.getPointAt(u, this.tmpPos);
      }
      this.dummy.position.copy(this.tmpPos);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar((p.demyelinated ? 0.16 : 0.24) * p.amplitude);
      this.dummy.updateMatrix();
      this.axonPulseMesh.setMatrixAt(i, this.dummy.matrix);
      this.tmpColor.setHex(p.demyelinated ? 0xf97316 : 0xfef08a);
      this.axonPulseMesh.setColorAt(i, this.tmpColor);
    }
    this.axonPulseMesh.instanceMatrix.needsUpdate = true;
    if (this.axonPulseMesh.instanceColor) this.axonPulseMesh.instanceColor.needsUpdate = true;

    // Subtle hover/select highlight across registered materials
    for (const [id, list] of this.highlightMats.entries()) {
      if (id === 'neuron_hillock' || id === 'neuron_ranvier') continue;
      const boost =
        state.selectedStructureId === id ? 0.55 : state.hoveredStructureId === id ? 0.3 : 0.0;
      for (const item of list) {
        item.mat.emissiveIntensity = item.baseEmissive + boost;
      }
    }
    void this.tmpTan;
  }

  public setFade(alpha: number): void {
    this.fadeAlpha = Math.max(0, Math.min(1, alpha));
    this.group.visible = this.fadeAlpha > 0.004;
    this.somaUniforms.uFade.value = this.fadeAlpha;
    for (const entry of this.fadeEntries) {
      if (entry.isShader) continue;
      if ('opacity' in entry.mat) {
        entry.mat.opacity = entry.baseOpacity * this.fadeAlpha;
      }
    }
  }

  public getPickables(): THREE.Object3D[] {
    return this.pickables;
  }

  public resolvePick(hit: THREE.Intersection): string | null {
    const id = hit.object.userData.structureId;
    if (typeof id === 'string') {
      // Clicking any dendrite or spine triggers an excitatory EPSP wave right at that site!
      if (
        id === 'neuron_apical_dendrite' ||
        id === 'neuron_basal_dendrite' ||
        id === 'neuron_spines'
      ) {
        this.hh.injectEPSP(28);
        this.spawnDendriticWave(true, hit.point);
      } else if (id === 'neuron_soma') {
        this.hh.injectEPSP(26);
      }
      return id;
    }
    return null;
  }

  public getDiveTarget(): DiveTarget {
    return {
      position: HERO_SPINE_POS.clone(),
      normal: HERO_SPINE_POS.clone().sub(HERO_SPINE_BASE).normalize(),
    };
  }

  public getLabelAnchors(_state: BrainAppState): LabelAnchor[] {
    return [
      { id: 'neuron_soma', name: 'Soma', position: SOMA_CENTER.clone().add(new THREE.Vector3(-1.3, 0.1, 0)), category: 'neuron' },
      { id: 'neuron_nucleus', name: 'Nucleus & Nucleolus', position: SOMA_CENTER.clone().add(new THREE.Vector3(0.45, 0.55, 0.65)), category: 'neuron' },
      { id: 'neuron_apical_dendrite', name: 'Apical Dendrite', position: new THREE.Vector3(0.35, 3.85, 0.25), category: 'neuron' },
      { id: 'neuron_spines', name: 'Hero Spine (Dive)', position: HERO_SPINE_POS.clone().add(new THREE.Vector3(0.35, 0.42, 0)), category: 'neuron' },
      { id: 'neuron_hillock', name: 'Axon Hillock (AIS)', position: new THREE.Vector3(-0.7, -1.75, 0.35), category: 'neuron' },
      { id: 'neuron_myelin', name: 'Myelin Sheath', position: new THREE.Vector3(1.55, -3.15, 0.2), category: 'neuron' },
      { id: 'neuron_ranvier', name: 'Node of Ranvier', position: new THREE.Vector3(3.75, -2.55, -0.05), category: 'neuron' },
      { id: 'neuron_oligodendrocyte', name: 'Oligodendrocyte', position: new THREE.Vector3(2.45, -4.55, 1.45), category: 'neuron' },
      { id: 'neuron_astrocyte', name: 'Astrocyte', position: new THREE.Vector3(-3.65, 1.85, -0.8), category: 'neuron' },
    ];
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }
}
