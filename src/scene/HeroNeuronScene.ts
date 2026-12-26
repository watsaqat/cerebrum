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
  uniforms: {
    uTime: { value: number };
    uFade: { value: number };
    uDemyel: { value: number };
    uHover: { value: number };
  };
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
  const branchT: number[] = [];
  const indices: number[] = [];
  const pt = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, pt);
    const r = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(u, 0.82));
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radialSegments; j++) {
      const ang = (j / radialSegments) * Math.PI * 2;
      v.copy(pt)
        .addScaledVector(N, r * Math.cos(ang))
        .addScaledVector(B, r * Math.sin(ang));
      positions.push(v.x, v.y, v.z);
      uvs.push(u, j / radialSegments);
      branchT.push(u);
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
  geo.setAttribute('aBranchT', new THREE.Float32BufferAttribute(branchT, 1));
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
  const geo = new THREE.LatheGeometry(pts, 40);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const lobe = 1.0 + 0.085 * Math.cos(ang * 3.0) * (1.0 - Math.abs(y) * 0.52);
    pos.setXYZ(i, x * lobe, y, z * lobe * 0.94);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildSlimGlassSpineGeometry(): THREE.BufferGeometry {
  // 35% slimmer refined mushroom-cup dendritic spine pointing along +Y
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.022, 0.0),
    new THREE.Vector2(0.014, 0.095),
    new THREE.Vector2(0.015, 0.165),
    new THREE.Vector2(0.036, 0.21),
    new THREE.Vector2(0.054, 0.245),
    new THREE.Vector2(0.048, 0.282),
    new THREE.Vector2(0.026, 0.305),
    new THREE.Vector2(0.0, 0.312),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.computeVertexNormals();
  return geo;
}

function buildMyelinSheathGeometry(length: number, radius: number): THREE.BufferGeometry {
  const half = length * 0.5;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.072, -half),
    new THREE.Vector2(radius * 0.72, -half + 0.065),
    new THREE.Vector2(radius, -half + 0.16),
    new THREE.Vector2(radius * 1.04, 0),
    new THREE.Vector2(radius, half - 0.16),
    new THREE.Vector2(radius * 0.72, half - 0.065),
    new THREE.Vector2(0.072, half),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.computeVertexNormals();
  return geo;
}

function buildCometGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.5),
    new THREE.Vector2(0.014, -0.35),
    new THREE.Vector2(0.036, -0.08),
    new THREE.Vector2(0.074, 0.18),
    new THREE.Vector2(0.092, 0.36),
    new THREE.Vector2(0.058, 0.46),
    new THREE.Vector2(0.0, 0.5),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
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
  private readonly nodeHaloMats: THREE.MeshBasicMaterial[] = [];
  private readonly mitochondria: MitoRecord[] = [];

  private axonCurve!: THREE.CatmullRomCurve3;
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
    uDepol: { value: 0.0 },
    uHover: { value: 0.0 },
    uFade: { value: 1.0 },
  };
  private readonly apicalUniforms = {
    uTime: { value: 0.0 },
    uDepol: { value: 0.0 },
    uHover: { value: 0.0 },
    uFade: { value: 1.0 },
    uBaseColor: { value: new THREE.Color(0x3b2a86) },
    uTipColor: { value: new THREE.Color(0x67e8f9) },
    uAccentColor: { value: new THREE.Color(0xf472b6) },
  };
  private readonly basalUniforms = {
    uTime: { value: 0.0 },
    uDepol: { value: 0.0 },
    uHover: { value: 0.0 },
    uFade: { value: 1.0 },
    uBaseColor: { value: new THREE.Color(0x164e8a) },
    uTipColor: { value: new THREE.Color(0x2dd4bf) },
    uAccentColor: { value: new THREE.Color(0x93c5fd) },
  };
  private readonly sharedFadeUniform = { value: 1.0 };
  private readonly sharedTimeUniform = { value: 0.0 };

  constructor() {
    this.group.name = 'HeroNeuronScene';
    const rand = createSeededRandom(90127);

    this.buildGhostBackgroundForest(rand);
    this.buildSomaAndOrganelles();
    this.buildDendriticArborAndSpines(rand);
    this.buildAxonHillockAndMyelinatedAxon();
    this.buildGlialCompanions();
    this.buildCometWavePools();
  }

  private registerGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.disposables.push(geo);
    return geo;
  }

  private registerMat<T extends THREE.Material>(mat: T, baseOpacity: number, isShader = false): T {
    this.disposables.push(mat);
    this.fadeEntries.push({ mat, baseOpacity, isShader });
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

  private buildGhostBackgroundForest(rand: () => number): void {
    // 7 ultra-faint large-scale ghost neighboring pyramidal neurons & curved axonal filaments behind hero
    const ghostMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0x3b82f6,
        transparent: true,
        opacity: 0.075,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.075,
    );
    const ghostSpecs = [
      { pos: [-11.5, -2.5, -13.5], s: 1.35 },
      { pos: [11.0, -0.5, -16.0], s: 1.5 },
      { pos: [-5.5, 4.5, -19.5], s: 1.1 },
      { pos: [5.0, -4.0, -14.5], s: 1.25 },
      { pos: [-15.0, 2.0, -21.0], s: 1.65 },
      { pos: [15.5, 3.2, -23.0], s: 1.7 },
      { pos: [0.5, 6.2, -22.5], s: 1.3 },
    ];
    const somaGeo = this.registerGeo(buildSomaGeometry());
    for (const gs of ghostSpecs) {
      const g = new THREE.Group();
      g.position.set(gs.pos[0], gs.pos[1], gs.pos[2]);
      g.scale.setScalar(gs.s);
      g.rotation.y = (rand() - 0.5) * 1.4;
      const soma = new THREE.Mesh(somaGeo, ghostMat);
      g.add(soma);

      const trunk = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 1.0, 0),
        new THREE.Vector3((rand() - 0.5) * 0.9, 4.0, (rand() - 0.5) * 0.5),
        new THREE.Vector3((rand() - 0.5) * 1.6, 7.2, 0),
      ]);
      g.add(new THREE.Mesh(this.registerGeo(buildTaperedTubeGeometry(trunk, 14, 0.22, 0.05, 6)), ghostMat));

      for (let b = 0; b < 3; b++) {
        const tip = trunk.getPointAt(0.7 + b * 0.1).clone().add(
          new THREE.Vector3((b - 1) * 2.2, 1.4 + rand(), (rand() - 0.5) * 1.5),
        );
        g.add(new THREE.Mesh(this.registerGeo(buildTaperedTubeGeometry(new THREE.CatmullRomCurve3([trunk.getPointAt(0.75), tip]), 8, 0.08, 0.02, 5)), ghostMat));
      }
      const axon = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -1.0, 0),
        new THREE.Vector3((rand() - 0.5) * 2.4, -5.0, (rand() - 0.5) * 1.5),
        new THREE.Vector3((rand() - 0.5) * 5.0, -9.0, 0),
      ]);
      g.add(new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(axon, 14, 0.05, 5, false)), ghostMat));
      this.group.add(g);
    }
  }

  private buildSomaAndOrganelles(): void {
    const somaGroup = new THREE.Group();
    somaGroup.position.copy(SOMA_CENTER);

    // Physical thin-film iridescent glass membrane shader (linear HDR values for gallery dark-field)
    const somaShaderMat = this.registerMat(
      new THREE.ShaderMaterial({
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
            float fresnel = pow(1.0 - ndv, 2.0);

            // Thin-film interference palette shifts seamlessly across viewing angle
            float phase = ndv * 5.2 + vLocalPos.y * 1.4 - uTime * 0.65;
            vec3 filmA = vec3(0.08, 0.72, 0.88); // electric turquoise
            vec3 filmB = vec3(0.46, 0.16, 0.82); // royal amethyst
            vec3 filmC = vec3(0.92, 0.48, 0.32); // rose-gold champagne
            vec3 irid = mix(filmA, filmB, 0.5 + 0.5 * sin(phase));
            irid = mix(irid, filmC, pow(0.5 + 0.5 * cos(phase * 0.75 + 1.2), 2.2) * 0.62);

            vec3 restCore = vec3(0.015, 0.012, 0.055);
            vec3 spikeRim = vec3(1.15, 0.82, 0.34);
            vec3 spikeCore = vec3(0.28, 0.09, 0.02);
            vec3 inhibRim = vec3(0.10, 0.88, 1.05);
            vec3 inhibCore = vec3(0.008, 0.06, 0.14);

            float dep = clamp(uDepol, 0.0, 1.0);
            float hyp = clamp(-uDepol, 0.0, 1.0);

            vec3 rim = mix(irid, spikeRim, dep);
            rim = mix(rim, inhibRim, hyp);
            vec3 core = mix(restCore, spikeCore, dep);
            core = mix(core, inhibCore, hyp);

            float lipid = 0.90 + 0.10 * sin(vLocalPos.y * 8.0 - uTime * 2.2 + vLocalPos.x * 5.0);
            vec3 col = mix(core, rim, fresnel * 0.9 + 0.1) * lipid;
            col += rim * (fresnel * (0.58 + 0.82 * dep) + uHover * 0.35);

            float alpha = (0.14 + 0.62 * fresnel + dep * 0.12) * uFade;
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
      }),
      1.0,
      true,
    );

    const somaMesh = new THREE.Mesh(this.registerGeo(buildSomaGeometry()), somaShaderMat);
    somaMesh.userData.structureId = 'neuron_soma';
    somaMesh.renderOrder = 3;
    somaGroup.add(somaMesh);
    this.pickables.push(somaMesh);

    const ipspGeo = this.registerGeo(new THREE.TorusGeometry(1.42, 0.04, 10, 56));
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

    // Glowing jewel Nucleus + magenta-pearl Nucleolus
    this.nucleusMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x7c3aed,
        emissive: 0x3b0764,
        emissiveIntensity: 0.95,
        roughness: 0.18,
        metalness: 0.1,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      }),
      0.68,
    );
    const nucleus = new THREE.Mesh(this.registerGeo(new THREE.SphereGeometry(0.48, 32, 28)), this.nucleusMat);
    nucleus.userData.structureId = 'neuron_nucleus';
    somaGroup.add(nucleus);
    this.pickables.push(nucleus);
    this.registerHighlight('neuron_nucleus', this.nucleusMat, 0.95);

    const nucleolusMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xfdf4ff,
        emissive: 0xe879f9,
        emissiveIntensity: 1.85,
        roughness: 0.15,
        transparent: true,
        opacity: 0.98,
      }),
      0.98,
    );
    const nucleolus = new THREE.Mesh(this.registerGeo(new THREE.SphereGeometry(0.165, 18, 16)), nucleolusMat);
    nucleolus.position.set(0.08, 0.04, 0.06);
    nucleolus.userData.structureId = 'neuron_nucleus';
    somaGroup.add(nucleolus);
    this.pickables.push(nucleolus);

    // Rough ER / Nissl stacked rose-gold ribbons
    const erMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xfb7185,
        emissive: 0x9f1239,
        emissiveIntensity: 0.62,
        roughness: 0.28,
        transparent: true,
        opacity: 0.78,
      }),
      0.78,
    );
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2 + 0.3;
      const r = 0.63 + (i % 2) * 0.08;
      const erGeo = this.registerGeo(new THREE.TorusGeometry(r, 0.042, 8, 28, Math.PI * 0.72));
      const er = new THREE.Mesh(erGeo, erMat);
      er.rotation.set(0.45 * Math.sin(ang), ang, 0.65 * Math.cos(ang));
      er.position.y = -0.18 + (i - 2) * 0.14;
      er.userData.structureId = 'neuron_soma';
      somaGroup.add(er);
    }

    // Drifting golden Mitochondria
    const mitoGeo = this.registerGeo(new THREE.CapsuleGeometry(0.058, 0.15, 6, 12));
    const mitoMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xfcd34d,
        emissive: 0xd97706,
        emissiveIntensity: 0.85,
        roughness: 0.24,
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

  private createDendriteShaderMaterial(uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
    return this.registerMat(
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: /* glsl */ `
          attribute float aBranchT;
          varying float vT;
          varying vec3 vNormalW;
          varying vec3 vViewDir;
          void main() {
            vT = aBranchT;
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
          uniform vec3 uBaseColor;
          uniform vec3 uTipColor;
          uniform vec3 uAccentColor;
          varying float vT;
          varying vec3 vNormalW;
          varying vec3 vViewDir;
          void main() {
            float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
            float fresnel = pow(1.0 - ndv, 1.75);
            vec3 grad = mix(uBaseColor, uTipColor, smoothstep(0.0, 1.0, vT));
            grad = mix(grad, uAccentColor, fresnel * 0.55);
            // Traveling golden depolarization sheen pulsing gently inward along dendrites
            float wave = pow(0.5 + 0.5 * sin(vT * 9.0 + uTime * 3.8), 6.0);
            float dep = clamp(uDepol, 0.0, 1.0);
            vec3 gold = vec3(1.1, 0.80, 0.34);
            vec3 col = grad * (0.28 + 0.88 * fresnel) + gold * (wave * 0.22 + dep * 0.38) + grad * uHover * 0.4;
            float alpha = (0.48 + 0.44 * fresnel) * uFade;
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
      1.0,
      true,
    );
  }

  private buildDendriticArborAndSpines(rand: () => number): void {
    const apicalMat = this.createDendriteShaderMaterial(this.apicalUniforms);
    const basalMat = this.createDendriteShaderMaterial(this.basalUniforms);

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

    const mainApical = addBranch(
      [
        new THREE.Vector3(-0.8, 0.82, 0.0),
        new THREE.Vector3(-0.55, 1.85, 0.08),
        new THREE.Vector3(-0.18, 2.95, 0.14),
        new THREE.Vector3(0.32, 3.95, 0.12),
        new THREE.Vector3(0.72, 4.78, 0.05),
      ],
      0.22,
      0.072,
      true,
      36,
    );

    // Hero oblique branch cradling HERO_SPINE_POS (2.4, 2.2, 0.8)
    addBranch(
      [
        mainApical.getPointAt(0.24),
        new THREE.Vector3(0.45, 1.72, 0.32),
        new THREE.Vector3(1.38, 1.88, 0.5),
        HERO_SPINE_BASE.clone(),
        new THREE.Vector3(3.1, 2.32, 0.92),
        new THREE.Vector3(3.82, 2.75, 0.72),
      ],
      0.105,
      0.024,
      true,
      26,
    );

    const obliqueSpecs = [
      { t: 0.36, dirs: [new THREE.Vector3(-1.4, 2.55, 0.55), new THREE.Vector3(-2.75, 3.12, 0.86)] },
      { t: 0.48, dirs: [new THREE.Vector3(0.95, 3.05, -0.75), new THREE.Vector3(2.25, 3.48, -1.35)] },
      { t: 0.62, dirs: [new THREE.Vector3(-1.1, 3.65, -0.55), new THREE.Vector3(-2.5, 4.18, -0.95)] },
      { t: 0.72, dirs: [new THREE.Vector3(1.55, 4.05, 0.68), new THREE.Vector3(2.8, 4.48, 1.15)] },
    ];
    for (const ob of obliqueSpecs) {
      const origin = mainApical.getPointAt(ob.t);
      const b = addBranch([origin, ob.dirs[0], ob.dirs[1]], 0.082, 0.02, true, 18);
      const forkStart = b.getPointAt(0.55);
      const tip = ob.dirs[1].clone().add(new THREE.Vector3((rand() - 0.5) * 1.15, 0.68, (rand() - 0.5) * 0.9));
      addBranch([forkStart, forkStart.clone().lerp(tip, 0.5).add(new THREE.Vector3(0, 0.26, 0)), tip], 0.04, 0.012, true, 12);
    }

    // Lush Botanical Filigree Apical Terminal Tuft (Primary -> Secondary -> Delicate Tertiary Tendrils)
    const tuftOrigin = mainApical.getPointAt(0.94);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.15;
      const spread = 1.65 + (i % 2) * 0.75;
      const mid = tuftOrigin.clone().add(new THREE.Vector3(Math.cos(a) * spread * 0.52, 0.58 + (i % 2) * 0.18, Math.sin(a) * spread * 0.42));
      const end = tuftOrigin.clone().add(new THREE.Vector3(Math.cos(a) * spread, 1.05 + (i % 3) * 0.24, Math.sin(a) * spread * 0.72));
      addBranch([tuftOrigin, mid, end], 0.064, 0.014, true, 16);

      const subEnd = end.clone().add(new THREE.Vector3(Math.cos(a + 0.52) * 0.72, 0.48, Math.sin(a + 0.52) * 0.55));
      const sec = addBranch([mid, mid.clone().lerp(subEnd, 0.5), subEnd], 0.032, 0.009, true, 10);

      // Delicate tertiary botanical tendrils
      for (const s of [-1, 1]) {
        const tStart = sec.getPointAt(s > 0 ? 0.85 : 0.45);
        const tAng = a + s * 0.65;
        const tEnd = tStart.clone().add(new THREE.Vector3(Math.cos(tAng) * 0.58, 0.36 + rand() * 0.24, Math.sin(tAng) * 0.42));
        addBranch([tStart, tStart.clone().lerp(tEnd, 0.55).add(new THREE.Vector3(0, 0.12, 0)), tEnd], 0.016, 0.005, true, 8);
      }
    }

    // 6 Spreading Basal Dendrites
    const basalAngles = [2.6, 3.3, 4.05, 5.15, 0.35, 1.55];
    basalAngles.forEach((ang, i) => {
      const origin = SOMA_CENTER.clone().add(new THREE.Vector3(Math.cos(ang) * 0.85, -0.52 - (i % 2) * 0.15, Math.sin(ang) * 0.78));
      const reach = 2.6 + (i % 3) * 0.55;
      const mid = origin.clone().add(new THREE.Vector3(Math.cos(ang) * reach * 0.48, -0.55 - (i % 2) * 0.2, Math.sin(ang) * reach * 0.46));
      const end = origin.clone().add(new THREE.Vector3(Math.cos(ang) * reach, -1.15 + (i % 3) * 0.28, Math.sin(ang) * reach * 0.82));
      const bCurve = addBranch([origin, mid, end], 0.105, 0.02, false, 18);

      for (const side of [-1, 1]) {
        const start = bCurve.getPointAt(0.45 + (side > 0 ? 0.12 : 0));
        const subAng = ang + side * (0.48 + rand() * 0.25);
        const subEnd = start.clone().add(new THREE.Vector3(Math.cos(subAng) * 1.48, -0.4 + side * 0.35, Math.sin(subAng) * 1.25));
        addBranch([start, start.clone().lerp(subEnd, 0.55), subEnd], 0.048, 0.011, false, 12);
      }
    });

    // --- 280+ Slim Translucent Golden-Rose Fresnel Glass Spines with Sparkling PSD Tips ---
    const spineGeo = this.registerGeo(buildSlimGlassSpineGeometry());
    const spineMat = this.registerMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uFade: this.sharedFadeUniform,
          uTime: this.sharedTimeUniform,
        },
        vertexShader: /* glsl */ `
          varying float vLocalY;
          varying vec3 vNormalW;
          varying vec3 vViewDir;
          varying vec3 vCol;
          void main() {
            vLocalY = position.y;
            #ifdef USE_INSTANCING
              vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
              vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
            #else
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vNormalW = normalize(mat3(modelMatrix) * normal);
            #endif
            #ifdef USE_INSTANCING_COLOR
              vCol = instanceColor;
            #else
              vCol = vec3(1.0, 0.72, 0.45);
            #endif
            vViewDir = normalize(cameraPosition - wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uFade;
          uniform float uTime;
          varying float vLocalY;
          varying vec3 vNormalW;
          varying vec3 vViewDir;
          varying vec3 vCol;
          void main() {
            float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
            float fresnel = pow(1.0 - ndv, 1.8);
            float psdTip = smoothstep(0.245, 0.308, vLocalY);
            vec3 col = mix(vCol * 0.25, vCol * 1.12, fresnel * 0.85 + 0.15);
            col += vec3(1.2, 0.96, 0.65) * psdTip * (0.65 + 0.25 * sin(uTime * 3.0 + vCol.r * 10.0));
            float alpha = (0.28 + 0.56 * fresnel + psdTip * 0.35) * uFade;
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
      1.0,
      true,
    );

    const spineTransforms: THREE.Matrix4[] = [];
    const spineColors: THREE.Color[] = [];
    const pt = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const radial = new THREE.Vector3();
    const ortho = new THREE.Vector3();

    for (const br of this.dendriteBranches) {
      const len = br.curve.getLength();
      if (len < 0.75) continue;
      const count = len > 3.2 ? 15 : len > 1.8 ? 9 : 5;
      for (let i = 0; i < count; i++) {
        const u = 0.14 + (i / Math.max(1, count - 1)) * 0.8 + (rand() - 0.5) * 0.04;
        const uc = Math.max(0.08, Math.min(0.95, u));
        br.curve.getPointAt(uc, pt);
        br.curve.getTangentAt(uc, tan).normalize();

        ortho.set(Math.abs(tan.y) < 0.9 ? 0 : 1, Math.abs(tan.y) < 0.9 ? 1 : 0, 0);
        const n1 = new THREE.Vector3().crossVectors(tan, ortho).normalize();
        const n2 = new THREE.Vector3().crossVectors(tan, n1).normalize();
        const phi = rand() * Math.PI * 2;
        radial.copy(n1).multiplyScalar(Math.cos(phi)).addScaledVector(n2, Math.sin(phi)).normalize();

        const localR = THREE.MathUtils.lerp(br.rStart, br.rEnd, Math.pow(uc, 0.82));
        this.dummy.position.copy(pt).addScaledVector(radial, localR * 0.88);
        this.dummy.quaternion.setFromUnitVectors(this.upVec, radial);
        this.dummy.scale.setScalar(0.58 + rand() * 0.56);
        this.dummy.updateMatrix();
        spineTransforms.push(this.dummy.matrix.clone());

        spineColors.push(
          br.isApical
            ? new THREE.Color().setHSL(0.05 + rand() * 0.08, 0.92, 0.72) // rose-gold champagne
            : new THREE.Color().setHSL(0.5 + rand() * 0.09, 0.88, 0.7), // opal aquamarine-cyan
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
        emissiveIntensity: 1.4,
        roughness: 0.14,
        metalness: 0.12,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.96,
      }),
      0.96,
    );
    const heroSpine = new THREE.Mesh(this.registerGeo(buildSlimGlassSpineGeometry()), this.heroSpineMat);
    heroSpine.position.copy(HERO_SPINE_BASE);
    heroSpine.quaternion.setFromUnitVectors(this.upVec, spineDir.clone().normalize());
    heroSpine.scale.set(1.75, spineLen / 0.255, 1.75);
    heroSpine.userData.structureId = 'neuron_spines';
    this.group.add(heroSpine);
    this.pickables.push(heroSpine);

    const haloGeo = this.registerGeo(new THREE.TorusGeometry(0.32, 0.011, 8, 42));
    const haloMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.78,
    );
    this.heroSpineHalo = new THREE.Mesh(haloGeo, haloMat);
    this.heroSpineHalo.position.copy(HERO_SPINE_POS);
    this.heroSpineHalo.lookAt(12.2, 2.8, 14.5);
    this.group.add(this.heroSpineHalo);
  }

  private buildAxonHillockAndMyelinatedAxon(): void {
    const hillockCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.8, -1.16, 0.0),
      new THREE.Vector3(-0.7, -1.62, 0.03),
      new THREE.Vector3(-0.55, -2.08, 0.06),
    ]);
    this.hillockMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xd97706,
        emissiveIntensity: 0.82,
        roughness: 0.22,
        metalness: 0.15,
        transparent: true,
        opacity: 0.94,
      }),
      0.94,
    );
    this.registerHighlight('neuron_hillock', this.hillockMat, 0.82);
    const hillockMesh = new THREE.Mesh(
      this.registerGeo(buildTaperedTubeGeometry(hillockCurve, 14, 0.34, 0.105, 14)),
      this.hillockMat,
    );
    hillockMesh.userData.structureId = 'neuron_hillock';
    this.group.add(hillockMesh);
    this.pickables.push(hillockMesh);

    this.axonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.55, -2.08, 0.06),
      new THREE.Vector3(-0.08, -3.12, 0.18),
      new THREE.Vector3(1.55, -3.55, 0.14),
      new THREE.Vector3(3.45, -2.95, -0.14),
      new THREE.Vector3(5.05, -1.85, -0.05),
      new THREE.Vector3(6.25, -0.82, 0.12),
      new THREE.Vector3(7.05, -0.35, 0.18),
    ]);
    // Incandescent golden axon core clearly visible right through every lamellar glass myelin sheath!
    const bareAxonMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.92,
      }),
      0.92,
    );
    const axonCore = new THREE.Mesh(
      this.registerGeo(new THREE.TubeGeometry(this.axonCurve, 76, 0.066, 12, false)),
      bareAxonMat,
    );
    axonCore.userData.structureId = 'neuron_ranvier';
    this.group.add(axonCore);

    // 7 Lamellar Glass Myelin Sheaths + 6 golden Nodes of Ranvier
    const totalLen = this.axonCurve.getLength();
    const sheathCount = 7;
    const startU = 0.03;
    const endU = 0.93;
    const gapU = 0.034;
    const sheathSpanU = (endU - startU - gapU * (sheathCount - 1)) / sheathCount;
    const sheathWorldLen = sheathSpanU * totalLen;

    const naBeadGeo = this.registerGeo(new THREE.SphereGeometry(0.02, 7, 6));
    const naBeadMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef3c7,
        transparent: true,
        opacity: 0.92,
      }),
      0.92,
    );
    const lesionGeo = this.registerGeo(new THREE.TorusGeometry(0.24, 0.028, 8, 28));
    const haloGeo = this.registerGeo(new THREE.TorusGeometry(0.185, 0.01, 8, 28));

    const sheathCenters: THREE.Vector3[] = [];
    for (let i = 0; i < sheathCount; i++) {
      const uMid = startU + i * (sheathSpanU + gapU) + sheathSpanU * 0.5;
      const pos = this.axonCurve.getPointAt(uMid);
      const tan = this.axonCurve.getTangentAt(uMid).normalize();
      sheathCenters.push(pos.clone());

      const uniforms = {
        uTime: { value: 0.0 },
        uFade: { value: 1.0 },
        uDemyel: { value: 0.0 },
        uHover: { value: 0.0 },
      };
      const myelinShader = this.registerMat(
        new THREE.ShaderMaterial({
          uniforms,
          vertexShader: /* glsl */ `
            varying vec2 vUv;
            varying vec3 vNormalW;
            varying vec3 vViewDir;
            void main() {
              vUv = uv;
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vNormalW = normalize(mat3(modelMatrix) * normal);
              vViewDir = normalize(cameraPosition - wp.xyz);
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: /* glsl */ `
            uniform float uTime;
            uniform float uFade;
            uniform float uDemyel;
            uniform float uHover;
            varying vec2 vUv;
            varying vec3 vNormalW;
            varying vec3 vViewDir;
            void main() {
              float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
              float fresnel = pow(1.0 - ndv, 1.75);
              // Helical lamellar lipid-wrap bands along the sheath length
              float spiral = 0.5 + 0.5 * sin(vUv.y * 34.0 + vUv.x * 18.84 - uTime * 0.4);
              float pearl = smoothstep(0.35, 0.9, spiral);

              vec3 healthyRim = vec3(0.18, 0.85, 0.96);
              vec3 healthyCore = vec3(0.02, 0.16, 0.24);
              vec3 lesionRim = vec3(0.98, 0.42, 0.12);
              vec3 lesionCore = vec3(0.24, 0.06, 0.02);

              vec3 rim = mix(healthyRim, lesionRim, uDemyel);
              vec3 core = mix(healthyCore, lesionCore, uDemyel);
              vec3 col = mix(core, rim, fresnel * 0.88 + 0.12);
              col += rim * (pearl * 0.22 + uHover * 0.35);

              // Translucent middle exposes incandescent golden axon core cleanly inside!
              float alpha = mix(0.16 + 0.56 * fresnel + pearl * 0.12, 0.08 + 0.28 * fresnel, uDemyel) * uFade;
              gl_FragColor = vec4(col, alpha);
            }
          `,
          transparent: true,
          depthWrite: false,
          side: THREE.FrontSide,
        }),
        1.0,
        true,
      );

      const mesh = new THREE.Mesh(
        this.registerGeo(buildMyelinSheathGeometry(sheathWorldLen * 0.96, 0.225)),
        myelinShader,
      );
      mesh.position.copy(pos);
      mesh.quaternion.setFromUnitVectors(this.upVec, tan);
      mesh.userData.structureId = 'neuron_myelin';
      mesh.renderOrder = 2;
      this.group.add(mesh);
      this.pickables.push(mesh);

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
        uniforms,
        lesionRing,
        lesionMat,
        scatterDir,
      });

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
            emissiveIntensity: 1.0,
            roughness: 0.16,
            transparent: true,
            opacity: 0.96,
          }),
          0.96,
        );
        this.registerHighlight('neuron_ranvier', nodeMat, 1.0);
        this.nodeMats.push(nodeMat);

        const nodeRing = new THREE.Mesh(
          this.registerGeo(new THREE.TorusGeometry(0.115, 0.032, 10, 24)),
          nodeMat,
        );
        nodeRing.position.copy(nPos);
        nodeRing.quaternion.setFromUnitVectors(this.upVec, nTan);
        nodeRing.rotateX(Math.PI / 2);
        nodeRing.userData.structureId = 'neuron_ranvier';
        this.group.add(nodeRing);
        this.pickables.push(nodeRing);

        // Delicate golden ion-channel halo ring around each Node of Ranvier
        const haloMat = this.registerMat(
          new THREE.MeshBasicMaterial({
            color: 0xfef08a,
            transparent: true,
            opacity: 0.34,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
          0.34,
        );
        this.nodeHaloMats.push(haloMat);
        const nodeHalo = new THREE.Mesh(haloGeo, haloMat);
        nodeHalo.position.copy(nPos);
        nodeHalo.quaternion.setFromUnitVectors(this.upVec, nTan);
        nodeHalo.rotateX(Math.PI / 2);
        this.group.add(nodeHalo);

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

    // Distal Axon Terminal Boutons
    const endPos = this.axonCurve.getPointAt(1);
    const termMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xfde68a,
        emissive: 0xd97706,
        emissiveIntensity: 0.78,
        roughness: 0.2,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.92,
      }),
      0.92,
    );
    const termOffsets = [
      new THREE.Vector3(0.88, 0.56, 0.22),
      new THREE.Vector3(1.08, -0.24, -0.35),
      new THREE.Vector3(0.68, -0.82, 0.42),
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

    // Sculpted Oligodendrocyte clasping 4 adjacent myelin sheaths
    const oligoPos = new THREE.Vector3(2.45, -4.55, 1.05);
    const oligoMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0369a1,
        emissiveIntensity: 0.72,
        roughness: 0.18,
        clearcoat: 0.95,
        transparent: true,
        opacity: 0.88,
      }),
      0.88,
    );
    this.registerHighlight('neuron_oligodendrocyte', oligoMat, 0.72);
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
        this.registerGeo(buildTaperedTubeGeometry(armCurve, 14, 0.072, 0.032, 8)),
        oligoMat,
      );
      armMesh.userData.structureId = 'neuron_oligodendrocyte';
      this.group.add(armMesh);
      this.pickables.push(armMesh);
    }
  }

  private buildGlialCompanions(): void {
    const astroPos = new THREE.Vector3(-3.65, 1.15, -0.95);
    const astroMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x2dd4bf,
        emissive: 0x0f766e,
        emissiveIntensity: 0.7,
        roughness: 0.22,
        clearcoat: 0.85,
        transparent: true,
        opacity: 0.86,
      }),
      0.86,
    );
    this.registerHighlight('neuron_astrocyte', astroMat, 0.7);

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
        this.registerGeo(buildTaperedTubeGeometry(c, 12, 0.078, 0.018, 7)),
        astroMat,
      );
      mesh.userData.structureId = 'neuron_astrocyte';
      this.group.add(mesh);
      this.pickables.push(mesh);
    });
  }

  private buildCometWavePools(): void {
    const cometGeo = this.registerGeo(buildCometGeometry());
    const cometShader = this.registerMat(
      new THREE.ShaderMaterial({
        uniforms: { uFade: this.sharedFadeUniform },
        vertexShader: /* glsl */ `
          varying float vTail;
          varying vec3 vCol;
          void main() {
            vTail = clamp(position.y + 0.5, 0.0, 1.0);
            #ifdef USE_INSTANCING_COLOR
              vCol = instanceColor;
            #else
              vCol = vec3(1.0, 0.88, 0.42);
            #endif
            vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uFade;
          varying float vTail;
          varying vec3 vCol;
          void main() {
            float alpha = pow(vTail, 1.85) * uFade;
            vec3 headCol = mix(vCol, vec3(1.0, 0.98, 0.90), smoothstep(0.6, 1.0, vTail));
            gl_FragColor = vec4(headCol * (0.7 + 1.25 * vTail), alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      1.0,
      true,
    );

    this.waveMesh = new THREE.InstancedMesh(cometGeo, cometShader, this.maxWaves);
    for (let i = 0; i < this.maxWaves; i++) {
      this.waveMesh.setColorAt(i, this.tmpColor.setHex(0xfbbf24));
    }
    if (this.waveMesh.instanceColor) this.waveMesh.instanceColor.needsUpdate = true;
    this.waveMesh.count = 0;
    this.group.add(this.waveMesh);

    this.axonPulseMesh = new THREE.InstancedMesh(cometGeo, cometShader, this.maxAxonPulses);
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
      size: isExcitatory ? 0.95 : 1.05,
    });
    if (this.dendriticWaves.length > this.maxWaves) {
      this.dendriticWaves.shift();
    }
  }

  private spawnAxonPulse(): void {
    const demyel = this.hh.isDemyelinated();
    this.axonPulses.push({
      progress: 0.0,
      velocity: demyel ? 0.24 : 2.1,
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

    const vm = telem.membranePotentialMv;
    const depolNorm =
      vm >= -68.0
        ? THREE.MathUtils.clamp((vm + 68.0) / 96.0, 0, 1)
        : -THREE.MathUtils.clamp((-68.0 - vm) / 14.0, 0, 1);

    this.sharedTimeUniform.value = elapsed;
    this.somaUniforms.uTime.value = elapsed;
    this.somaUniforms.uDepol.value = depolNorm;
    this.somaUniforms.uHover.value =
      state.hoveredStructureId === 'neuron_soma' || state.selectedStructureId === 'neuron_soma'
        ? 1.0
        : 0.0;

    this.apicalUniforms.uTime.value = elapsed;
    this.apicalUniforms.uDepol.value = Math.max(0, depolNorm);
    this.apicalUniforms.uHover.value =
      state.selectedStructureId === 'neuron_apical_dendrite' || state.hoveredStructureId === 'neuron_apical_dendrite' ? 1 : 0;
    this.basalUniforms.uTime.value = elapsed;
    this.basalUniforms.uDepol.value = Math.max(0, depolNorm);
    this.basalUniforms.uHover.value =
      state.selectedStructureId === 'neuron_basal_dendrite' || state.hoveredStructureId === 'neuron_basal_dendrite' ? 1 : 0;

    this.hillockMat.emissiveIntensity =
      0.8 + Math.max(0, depolNorm) * 2.2 + (state.selectedStructureId === 'neuron_hillock' ? 0.5 : 0);

    this.ipspFlash = Math.max(0, this.ipspFlash - clampedDt * 2.0);
    this.ipspRingMat.opacity = this.ipspFlash * 0.72 * this.fadeAlpha;
    this.ipspRingMesh.scale.setScalar(1.0 + (1.0 - this.ipspFlash) * 0.85);

    const hPulse = 0.5 + 0.5 * Math.sin(elapsed * 3.1);
    this.heroSpineHalo.scale.setScalar(1.0 + 0.16 * hPulse);
    this.heroSpineMat.emissiveIntensity = 1.15 + 0.58 * hPulse;

    for (const m of this.mitochondria) {
      m.mesh.position.set(
        m.basePos.x + Math.sin(elapsed * 0.85 + m.phase) * m.amp,
        m.basePos.y + Math.cos(elapsed * 0.72 + m.phase * 1.2) * m.amp,
        m.basePos.z + Math.sin(elapsed * 0.65 + m.phase * 0.7) * m.amp,
      );
      m.mesh.rotation.z += clampedDt * 0.22;
    }

    const targetDem = state.demyelinated ? 1.0 : 0.0;
    this.demyelinatedBlend = THREE.MathUtils.lerp(
      this.demyelinatedBlend,
      targetDem,
      Math.min(1, clampedDt * 3.8),
    );
    const myelinHover =
      state.selectedStructureId === 'neuron_myelin' || state.hoveredStructureId === 'neuron_myelin' ? 1 : 0;
    this.sheaths.forEach((s, idx) => {
      const b = this.demyelinatedBlend;
      const fragOffset = b * (0.28 + 0.08 * Math.sin(elapsed * 2.0 + idx));
      s.mesh.position.copy(s.basePos).addScaledVector(s.scatterDir, fragOffset);
      s.mesh.quaternion.copy(s.baseQuat);
      s.mesh.rotateZ(b * 0.35 * (idx % 2 === 0 ? 1 : -1));
      s.mesh.scale.set(1.0 - b * 0.42, 1.0 - b * 0.55, 1.0 - b * 0.42);
      s.uniforms.uTime.value = elapsed;
      s.uniforms.uFade.value = this.fadeAlpha;
      s.uniforms.uDemyel.value = b;
      s.uniforms.uHover.value = myelinHover;
      s.lesionMat.opacity = b * (0.38 + 0.25 * Math.sin(elapsed * 4.2 + idx * 1.1)) * this.fadeAlpha;
    });

    // Update converging EPSP/IPSP comet waves (oriented inward toward soma!)
    const aliveWaves: DendriticWave[] = [];
    for (let i = 0; i < this.dendriticWaves.length; i++) {
      const w = this.dendriticWaves[i];
      w.progress -= clampedDt * w.speed;
      if (w.progress > 0) aliveWaves.push(w);
    }
    this.dendriticWaves.length = 0;
    this.dendriticWaves.push(...aliveWaves);

    this.waveMesh.count = Math.min(this.maxWaves, this.dendriticWaves.length);
    for (let i = 0; i < this.waveMesh.count; i++) {
      const w = this.dendriticWaves[i];
      const u = Math.max(0, Math.min(1, w.progress));
      w.curve.getPointAt(u, this.tmpPos);
      w.curve.getTangentAt(u, this.tmpTan).negate().normalize(); // inward toward soma!
      const env = Math.sin(u * Math.PI);
      this.dummy.position.copy(this.tmpPos);
      this.dummy.quaternion.setFromUnitVectors(this.upVec, this.tmpTan);
      this.dummy.scale.set(0.85 * (0.5 + 0.7 * env), w.size * (0.45 + 0.85 * env), 0.85 * (0.5 + 0.7 * env));
      this.dummy.updateMatrix();
      this.waveMesh.setMatrixAt(i, this.dummy.matrix);
      this.tmpColor.setHex(w.isExcitatory ? 0xfbbf24 : 0x22d3ee);
      this.waveMesh.setColorAt(i, this.tmpColor);
    }
    this.waveMesh.instanceMatrix.needsUpdate = true;
    if (this.waveMesh.instanceColor) this.waveMesh.instanceColor.needsUpdate = true;

    for (let i = 0; i < this.nodeFlashes.length; i++) {
      this.nodeFlashes[i] = Math.max(0, this.nodeFlashes[i] - clampedDt * 3.8);
      this.nodeMats[i].emissiveIntensity =
        0.95 + this.nodeFlashes[i] * 3.1 + (state.selectedStructureId === 'neuron_ranvier' ? 0.45 : 0);
      this.nodeHaloMats[i].opacity = (0.3 + this.nodeFlashes[i] * 0.65) * this.fadeAlpha;
    }

    // Comet-tail AP pulses leaping node-to-node or crawling along bare axon
    const alivePulses: AxonPulse[] = [];
    for (let i = 0; i < this.axonPulses.length; i++) {
      const p = this.axonPulses[i];
      if (!p.demyelinated) {
        p.saltatoryTimer += clampedDt;
        const stepInterval = 0.068;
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
        p.amplitude = Math.max(0.24, 1.0 - p.progress * 0.85);
      }
      if (p.progress < 1.0) alivePulses.push(p);
    }
    this.axonPulses.length = 0;
    this.axonPulses.push(...alivePulses);

    this.axonPulseMesh.count = Math.min(this.maxAxonPulses, this.axonPulses.length);
    for (let i = 0; i < this.axonPulseMesh.count; i++) {
      const p = this.axonPulses[i];
      const u = Math.max(0, Math.min(1, p.progress));
      if (!p.demyelinated && p.saltatoryNodeIdx < this.nodePositions.length) {
        this.tmpPos.copy(this.nodePositions[p.saltatoryNodeIdx]);
        this.axonCurve.getTangentAt(u, this.tmpTan).normalize();
      } else {
        this.axonCurve.getPointAt(u, this.tmpPos);
        this.axonCurve.getTangentAt(u, this.tmpTan).normalize();
      }
      this.dummy.position.copy(this.tmpPos);
      this.dummy.quaternion.setFromUnitVectors(this.upVec, this.tmpTan);
      const rad = (p.demyelinated ? 1.15 : 1.75) * p.amplitude;
      const len = (p.demyelinated ? 0.72 : 1.45) * p.amplitude;
      this.dummy.scale.set(rad, len, rad);
      this.dummy.updateMatrix();
      this.axonPulseMesh.setMatrixAt(i, this.dummy.matrix);
      this.tmpColor.setHex(p.demyelinated ? 0xf97316 : 0xfef08a);
      this.axonPulseMesh.setColorAt(i, this.tmpColor);
    }
    this.axonPulseMesh.instanceMatrix.needsUpdate = true;
    if (this.axonPulseMesh.instanceColor) this.axonPulseMesh.instanceColor.needsUpdate = true;

    for (const [id, list] of this.highlightMats.entries()) {
      if (id === 'neuron_hillock' || id === 'neuron_ranvier') continue;
      const boost =
        state.selectedStructureId === id ? 0.55 : state.hoveredStructureId === id ? 0.3 : 0.0;
      for (const item of list) {
        item.mat.emissiveIntensity = item.baseEmissive + boost;
      }
    }
  }

  public setFade(alpha: number): void {
    this.fadeAlpha = Math.max(0, Math.min(1, alpha));
    this.group.visible = this.fadeAlpha > 0.004;
    this.sharedFadeUniform.value = this.fadeAlpha;
    this.somaUniforms.uFade.value = this.fadeAlpha;
    this.apicalUniforms.uFade.value = this.fadeAlpha;
    this.basalUniforms.uFade.value = this.fadeAlpha;
    for (const s of this.sheaths) s.uniforms.uFade.value = this.fadeAlpha;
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
