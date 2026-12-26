import * as THREE from 'three';
import type {
  BrainAppState,
  LabelAnchor,
  NeurotransmitterType,
  SynapseConfigPartial,
  SynapseSceneController,
  SynapseTelemetry,
} from '../types/brain';

interface NTStyle {
  hex: number;
  emissiveHex: number;
  ionHex: number;
}

const NT_STYLES: Record<NeurotransmitterType, NTStyle> = {
  glutamate: { hex: 0xfbbf24, emissiveHex: 0xd97706, ionHex: 0xfef08a },
  gaba: { hex: 0x22d3ee, emissiveHex: 0x0891b2, ionHex: 0x67e8f9 },
  dopamine: { hex: 0xe879f9, emissiveHex: 0xa21caf, ionHex: 0xf0abfc },
  serotonin: { hex: 0x34d399, emissiveHex: 0x059669, ionHex: 0x6ee7b7 },
};

const CASCADE_STEPS: ReadonlyArray<{ title: string; desc: string; duration: number }> = [
  {
    title: '0 · Resting Membrane',
    desc: 'Terminal polarized at −70 mV. Docked vesicles primed by SNARE zippers; NMDA pores plugged by Mg²⁺ ions.',
    duration: 1.4,
  },
  {
    title: '1 · Presynaptic AP Arrival',
    desc: 'Depolarizing action potential wave sweeps down the axon bouton, priming voltage-gated Ca²⁺ channels.',
    duration: 1.1,
  },
  {
    title: '2 · Voltage-Gated Ca²⁺ Influx',
    desc: 'Ca²⁺ pores snap open along the active zone rim; extracellular calcium ions arc into the terminal.',
    duration: 1.25,
  },
  {
    title: '3 · SNARE Fusion & Exocytosis',
    desc: 'Synaptotagmin senses Ca²⁺, zipping SNARE coils tight. Docked vesicles fuse into omega-pits releasing neurotransmitter.',
    duration: 1.35,
  },
  {
    title: '4 · Diffusion & Receptor Binding',
    desc: 'Molecules diffuse across the 20 nm cleft and bind AMPA/NMDA/GABA_A receptors, gating postsynaptic ion beams.',
    duration: 1.85,
  },
  {
    title: '5 · Reuptake & Endocytosis',
    desc: 'Perisynaptic astrocyte transporters sweep the cleft clear while empty vesicles recycle back into the reserve pool.',
    duration: 1.7,
  },
];

interface VesicleRecord {
  group: THREE.Group;
  granuleMat: THREE.MeshBasicMaterial;
  basePos: THREE.Vector3;
  pool: 'docked' | 'ready' | 'reserve';
  phase: number;
}

interface AMPARecord {
  group: THREE.Group;
  beamMat: THREE.MeshBasicMaterial;
  homePos: THREE.Vector3;
  psdSlotPos: THREE.Vector3;
  isReserve: boolean;
  insertedProgress: number;
}

interface NMDARecord {
  group: THREE.Group;
  pos: THREE.Vector3;
  mgSphere: THREE.Mesh;
  beamMat: THREE.MeshBasicMaterial;
  mgBaseY: number;
  mgEject: number;
}

interface GABARecord {
  group: THREE.Group;
  beamMat: THREE.MeshBasicMaterial;
}

interface NTParticle {
  pos: THREE.Vector3;
  origin: THREE.Vector3;
  targetReceptor: THREE.Vector3;
  reuptakeTarget: THREE.Vector3;
  bound: boolean;
  phase: number;
}

interface IonArcParticle {
  pos: THREE.Vector3;
  curve: THREE.CatmullRomCurve3 | null;
  start: THREE.Vector3;
  end: THREE.Vector3;
  t: number;
  speed: number;
  kind: 'ca_pre' | 'post_influx';
}

interface FadeEntry {
  mat: THREE.Material;
  baseOpacity: number;
  isShader?: boolean;
}

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function applyOrganicDisplacement(geo: THREE.BufferGeometry, amp: number, freq: number): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.08) continue;
    // Keep active-zone / PSD flats very clean while softly sculpting outer walls
    const edgeMask = Math.min(1.0, Math.abs(Math.abs(y) - 0.82) * 1.45);
    const wave =
      Math.sin(x * freq + y * 1.3) * Math.cos(z * freq * 1.1) +
      0.5 * Math.sin(z * freq * 2.1 - y * 2.2);
    const scale = 1.0 + amp * edgeMask * wave;
    pos.setXYZ(i, x * scale, y, z * scale);
  }
  geo.computeVertexNormals();
}

function buildBoutonShellGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.82),
    new THREE.Vector2(1.45, 0.82),
    new THREE.Vector2(1.98, 0.94),
    new THREE.Vector2(2.26, 1.38),
    new THREE.Vector2(2.22, 2.08),
    new THREE.Vector2(1.84, 2.86),
    new THREE.Vector2(1.18, 3.55),
    new THREE.Vector2(0.68, 4.15),
    new THREE.Vector2(0.62, 4.55),
  ];
  const geo = new THREE.LatheGeometry(pts, 48);
  applyOrganicDisplacement(geo, 0.032, 1.9);
  return geo;
}

function buildPostSpineGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.68, -4.3),
    new THREE.Vector2(0.76, -3.5),
    new THREE.Vector2(0.95, -2.75),
    new THREE.Vector2(1.62, -2.05),
    new THREE.Vector2(2.26, -1.45),
    new THREE.Vector2(2.32, -1.02),
    new THREE.Vector2(1.96, -0.84),
    new THREE.Vector2(1.38, -0.82),
    new THREE.Vector2(0.0, -0.82),
  ];
  const geo = new THREE.LatheGeometry(pts, 48);
  applyOrganicDisplacement(geo, 0.03, 1.85);
  return geo;
}

function buildAstrocyteEndfootGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -1.35),
    new THREE.Vector2(0.45, -1.2),
    new THREE.Vector2(0.64, -0.7),
    new THREE.Vector2(0.7, 0.0),
    new THREE.Vector2(0.64, 0.7),
    new THREE.Vector2(0.45, 1.2),
    new THREE.Vector2(0.0, 1.35),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.scale(0.84, 1.0, 2.25);
  applyOrganicDisplacement(geo, 0.045, 2.2);
  return geo;
}

function buildChaliceSubunitGeometry(height: number, topFlare: number): THREE.BufferGeometry {
  // Organic hourglass / clamshell chalice domain (extracellular top cup -> TM waist -> intracellular base)
  const h = height * 0.5;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -h),
    new THREE.Vector2(topFlare * 0.65, -h * 0.9),
    new THREE.Vector2(topFlare * 0.58, -h * 0.45),
    new THREE.Vector2(topFlare * 0.36, -h * 0.05),
    new THREE.Vector2(topFlare * 0.42, h * 0.28),
    new THREE.Vector2(topFlare * 0.95, h * 0.68),
    new THREE.Vector2(topFlare * 1.0, h * 0.92),
    new THREE.Vector2(topFlare * 0.58, h),
    new THREE.Vector2(0.0, h * 0.85),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.computeVertexNormals();
  return geo;
}

function buildCaChannelBarrelGeometry(): THREE.BufferGeometry {
  // Double-flanged toroidal transmembrane barrel pore
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.055, -0.15),
    new THREE.Vector2(0.115, -0.145),
    new THREE.Vector2(0.125, -0.09),
    new THREE.Vector2(0.088, -0.04),
    new THREE.Vector2(0.082, 0.0),
    new THREE.Vector2(0.088, 0.04),
    new THREE.Vector2(0.125, 0.09),
    new THREE.Vector2(0.115, 0.145),
    new THREE.Vector2(0.055, 0.15),
    new THREE.Vector2(0.046, 0.08),
    new THREE.Vector2(0.046, -0.08),
    new THREE.Vector2(0.055, -0.15),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.computeVertexNormals();
  return geo;
}

function createChaliceRosette(
  subunitCount: number,
  geoSubunit: THREE.BufferGeometry,
  mat: THREE.Material,
  radius: number,
  structureId: string,
  pickables: THREE.Object3D[],
  beamGeo: THREE.BufferGeometry,
  beamColorHex: number,
  disposables: Array<{ dispose(): void }>,
): { group: THREE.Group; beamMat: THREE.MeshBasicMaterial } {
  const g = new THREE.Group();
  for (let i = 0; i < subunitCount; i++) {
    const a = (i / subunitCount) * Math.PI * 2 + (subunitCount === 4 ? Math.PI * 0.25 : 0);
    const sub = new THREE.Mesh(geoSubunit, mat);
    sub.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    sub.rotation.z = -Math.cos(a) * 0.14;
    sub.rotation.x = Math.sin(a) * 0.14;
    sub.userData.structureId = structureId;
    g.add(sub);
    pickables.push(sub);
  }
  // Vertical gated ion beam shooting downward inside pore when receptor activates
  const beamMat = new THREE.MeshBasicMaterial({
    color: beamColorHex,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  disposables.push(beamMat);
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = -0.34;
  g.add(beam);
  return { group: g, beamMat };
}

export class SynapseScene implements SynapseSceneController {
  public readonly group = new THREE.Group();

  private readonly pickables: THREE.Object3D[] = [];
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly fadeEntries: FadeEntry[] = [];

  private neurotransmitter: NeurotransmitterType = 'glutamate';
  private timeScale = 1.0;
  private autoFire = true;

  private cascadeStep = 0;
  private cascadeTimer = 0;
  private manualHold = false;
  private ltpStrength = 1.0;
  private ltpTarget = 1.0;
  private mgBlockCleared = false;
  private ltpSurgeTimer = 0;
  private fadeAlpha = 1;

  private readonly vesicles: VesicleRecord[] = [];
  private readonly snareMats: THREE.MeshStandardMaterial[] = [];
  private readonly caChannelMats: THREE.MeshStandardMaterial[] = [];
  private readonly ampaReceptors: AMPARecord[] = [];
  private readonly nmdaReceptors: NMDARecord[] = [];
  private readonly gabaReceptors: GABARecord[] = [];
  private readonly ampaMat!: THREE.MeshPhysicalMaterial;
  private readonly nmdaMat!: THREE.MeshPhysicalMaterial;
  private readonly gabaMat!: THREE.MeshPhysicalMaterial;
  private readonly transporterMats: THREE.MeshStandardMaterial[] = [];
  private readonly psdWebMats: THREE.MeshBasicMaterial[] = [];

  private spineGroup!: THREE.Group;
  private psdDomeGroup!: THREE.Group;
  private cleftVeilMat!: THREE.ShaderMaterial;

  private readonly ntCount = 320;
  private readonly ntParticles: NTParticle[] = [];
  private ntMesh!: THREE.InstancedMesh;
  private ntMat!: THREE.MeshBasicMaterial;

  private readonly caIonCount = 48;
  private readonly postIonCount = 64;
  private readonly ionParticles: IonArcParticle[] = [];
  private ionMesh!: THREE.InstancedMesh;

  private readonly boutonUniforms = {
    uTime: { value: 0.0 },
    uDepol: { value: 0.0 },
    uFade: { value: 1.0 },
  };
  private readonly spineUniforms = {
    uTime: { value: 0.0 },
    uExcite: { value: 0.0 },
    uFade: { value: 1.0 },
    uRimColor: { value: new THREE.Color(0x6366f1) },
  };
  private readonly psdUniforms = {
    uTime: { value: 0.0 },
    uLtp: { value: 0.0 },
    uFade: { value: 1.0 },
  };
  private readonly astroUniforms = {
    uTime: { value: 0.0 },
    uActive: { value: 0.0 },
    uFade: { value: 1.0 },
  };
  private readonly cleftUniforms = {
    uTime: { value: 0.0 },
    uFade: { value: 1.0 },
    uActive: { value: 0.0 },
    uColor: { value: new THREE.Color(0xfbbf24) },
  };
  private readonly vesicleShellUniforms = {
    uFade: { value: 1.0 },
    uTime: { value: 0.0 },
  };

  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();

  constructor() {
    this.group.name = 'SynapseScene';
    const rand = createSeededRandom(314159);

    this.ampaMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xfdba74,
        emissive: 0xc2410c,
        emissiveIntensity: 0.62,
        roughness: 0.16,
        metalness: 0.14,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.94,
      }),
      0.94,
    );
    this.nmdaMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x818cf8,
        emissive: 0x3730a3,
        emissiveIntensity: 0.78,
        roughness: 0.14,
        metalness: 0.16,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.95,
      }),
      0.95,
    );
    this.gabaMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x22d3ee,
        emissive: 0x0e7490,
        emissiveIntensity: 0.8,
        roughness: 0.16,
        metalness: 0.12,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.94,
      }),
      0.94,
    );

    this.buildPresynapticBouton(rand);
    this.buildSynapticCleft();
    this.buildPostsynapticSpine(rand);
    this.buildAstrocyteEndfoot();
    this.buildNeurotransmitterAndIonPools(rand);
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

  private buildPresynapticBouton(rand: () => number): void {
    // Iridescent lipid-bilayer Fresnel glass membrane shell (linear HDR deep sapphire core)
    const boutonMat = this.registerMat(
      new THREE.ShaderMaterial({
        uniforms: this.boutonUniforms,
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
          uniform float uFade;
          varying vec3 vNormalW;
          varying vec3 vViewDir;
          varying vec3 vLocalPos;
          void main() {
            float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
            float fresnel = pow(1.0 - ndv, 2.25);
            float iridT = 0.5 + 0.5 * sin(ndv * 4.5 + vLocalPos.y * 1.1 - uTime * 0.6);
            vec3 rimBase = mix(vec3(0.08, 0.58, 0.96), vec3(0.62, 0.34, 0.88), iridT);
            vec3 depolGold = vec3(1.15, 0.80, 0.30);
            float wave = 0.5 + 0.5 * sin(vLocalPos.y * 4.0 + uTime * 7.5);
            vec3 rim = mix(rimBase, depolGold, uDepol * (0.6 + 0.4 * wave));
            float caustic = 0.86 + 0.14 * sin(vLocalPos.x * 5.0 + uTime * 1.3) * cos(vLocalPos.z * 4.5 - uTime * 0.9);
            vec3 core = vec3(0.008, 0.016, 0.048);
            vec3 col = mix(core, rim, fresnel * 0.88 + 0.08) * caustic;
            col += rim * (fresnel * 0.58 + uDepol * 0.34);
            float alpha = (0.055 + 0.38 * fresnel + uDepol * 0.08) * uFade;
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

    const boutonMesh = new THREE.Mesh(this.registerGeo(buildBoutonShellGeometry()), boutonMat);
    boutonMesh.userData.structureId = 'synapse_bouton';
    boutonMesh.renderOrder = 3;
    this.group.add(boutonMesh);
    this.pickables.push(boutonMesh);

    // Internal mitochondria
    const mitoGeo = this.registerGeo(new THREE.CapsuleGeometry(0.16, 0.42, 8, 16));
    const mitoMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xfb923c,
        emissive: 0x9a3412,
        emissiveIntensity: 0.62,
        roughness: 0.28,
        transparent: true,
        opacity: 0.82,
      }),
      0.82,
    );
    [
      new THREE.Vector3(-0.98, 2.75, -0.45),
      new THREE.Vector3(0.95, 2.95, -0.35),
      new THREE.Vector3(0.12, 3.35, 0.55),
    ].forEach((p, idx) => {
      const m = new THREE.Mesh(mitoGeo, mitoMat);
      m.position.copy(p);
      m.rotation.set(0.6 + idx * 0.5, idx * 1.1, 0.9 - idx * 0.4);
      this.group.add(m);
    });

    // Delicate filamentous actin cytoskeleton arcs
    const actinMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0x64748b,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
      0.16,
    );
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 1.55, 0.95, Math.sin(a) * 1.55),
        new THREE.Vector3(Math.cos(a + 0.35) * 1.65, 2.0, Math.sin(a + 0.35) * 1.65),
        new THREE.Vector3(Math.cos(a + 0.1) * 0.72, 3.45, Math.sin(a + 0.1) * 0.72),
      ]);
      this.group.add(
        new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(c, 16, 0.011, 5, false)), actinMat),
      );
    }

    // Active zone soft concentric radial shimmer
    const azGeo = this.registerGeo(new THREE.RingGeometry(0.08, 1.48, 40));
    const azMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.14,
    );
    const azDisc = new THREE.Mesh(azGeo, azMat);
    azDisc.rotation.x = -Math.PI / 2;
    azDisc.position.y = 0.84;
    this.group.add(azDisc);

    // 42 Double-Walled Fresnel Lipid Vesicles containing clustered micro-granules!
    const vesShellGeo = this.registerGeo(new THREE.SphereGeometry(0.185, 20, 16));
    const vesInnerGeo = this.registerGeo(new THREE.SphereGeometry(0.148, 14, 12));
    const granGeo = this.registerGeo(new THREE.SphereGeometry(0.036, 7, 6));

    const vesOuterMat = this.registerMat(
      new THREE.ShaderMaterial({
        uniforms: this.vesicleShellUniforms,
        vertexShader: /* glsl */ `
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vN = normalize(mat3(modelMatrix) * normal);
            vV = normalize(cameraPosition - wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uFade;
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.1);
            vec3 rim = mix(vec3(0.45, 0.72, 0.98), vec3(0.95, 0.86, 0.78), fr);
            gl_FragColor = vec4(rim, (0.04 + 0.48 * fr) * uFade);
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
      1.0,
      true,
    );
    const vesInnerMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
      }),
      0.08,
    );
    const granuleOffsets = [
      new THREE.Vector3(0.042, 0.03, 0.025),
      new THREE.Vector3(-0.045, 0.02, -0.02),
      new THREE.Vector3(0.01, -0.042, 0.035),
      new THREE.Vector3(-0.02, -0.03, -0.042),
      new THREE.Vector3(0.0, 0.015, 0.0),
    ];

    const addVesicle = (pos: THREE.Vector3, pool: 'docked' | 'ready' | 'reserve', idx: number) => {
      const g = new THREE.Group();
      g.position.copy(pos);

      const granuleMat = this.registerMat(
        new THREE.MeshBasicMaterial({
          color: NT_STYLES.glutamate.hex,
          transparent: true,
          opacity: 0.94,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
        0.94,
      );
      for (const off of granuleOffsets) {
        const dot = new THREE.Mesh(granGeo, granuleMat);
        dot.position.copy(off);
        g.add(dot);
      }

      const innerWall = new THREE.Mesh(vesInnerGeo, vesInnerMat);
      const outerWall = new THREE.Mesh(vesShellGeo, vesOuterMat);
      outerWall.userData.structureId = 'synapse_vesicles';
      g.add(innerWall, outerWall);
      this.group.add(g);
      this.pickables.push(outerWall);
      this.vesicles.push({ group: g, granuleMat, basePos: pos.clone(), pool, phase: idx * 0.7 });
    };

    // 8 Docked vesicles + refined ruby-gold-emerald braided SNARE triple-helix coils
    const snareRingGeo = this.registerGeo(new THREE.TorusGeometry(0.165, 0.016, 8, 22));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.18;
      const r = i % 2 === 0 ? 0.56 : 1.04;
      const vx = Math.cos(a) * r;
      const vz = Math.sin(a) * r;
      addVesicle(new THREE.Vector3(vx, 1.09, vz), 'docked', i);

      const snareMat = this.registerMat(
        new THREE.MeshStandardMaterial({
          color: 0xf43f5e,
          emissive: 0xbe123c,
          emissiveIntensity: 0.85,
          roughness: 0.2,
          metalness: 0.25,
          transparent: true,
          opacity: 0.95,
        }),
        0.95,
      );
      this.snareMats.push(snareMat);
      const snareRing = new THREE.Mesh(snareRingGeo, snareMat);
      snareRing.rotation.x = Math.PI / 2;
      snareRing.position.set(vx, 0.9, vz);
      snareRing.userData.structureId = 'synapse_snare';
      this.group.add(snareRing);
      this.pickables.push(snareRing);

      // Intertwined triple-helix braided ruby, gold, and jade strands
      const strandColors = [0xf43f5e, 0xfbbf24, 0x34d399];
      for (let t = 0; t < 3; t++) {
        const strandPts: THREE.Vector3[] = [];
        for (let s = 0; s <= 10; s++) {
          const frac = s / 10;
          const theta = a + (t / 3) * Math.PI * 2 + frac * Math.PI * 1.65;
          const rad = THREE.MathUtils.lerp(0.155, 0.125, frac);
          strandPts.push(new THREE.Vector3(vx + Math.cos(theta) * rad, 0.835 + frac * 0.22, vz + Math.sin(theta) * rad));
        }
        const strandMat = this.registerMat(
          new THREE.MeshStandardMaterial({
            color: strandColors[t],
            emissive: strandColors[t],
            emissiveIntensity: 0.55,
            roughness: 0.22,
            transparent: true,
            opacity: 0.92,
          }),
          0.92,
        );
        const sMesh = new THREE.Mesh(
          this.registerGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strandPts), 14, 0.013, 5, false)),
          strandMat,
        );
        sMesh.userData.structureId = 'synapse_snare';
        this.group.add(sMesh);
      }
    }

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + rand() * 0.35;
      const r = 0.32 + (i % 3) * 0.48;
      const y = 1.52 + (i % 2) * 0.32;
      addVesicle(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), 'ready', i + 8);
    }
    for (let i = 0; i < 22; i++) {
      const a = i * 2.39996;
      const r = Math.sqrt((i + 0.5) / 22) * 1.48;
      const y = 2.15 + (i % 4) * 0.28 + rand() * 0.12;
      addVesicle(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), 'reserve', i + 20);
    }

    // 12 Sleek Sapphire Toroidal Voltage-Gated Ca2+ Channel Barrels
    const caGeo = this.registerGeo(buildCaChannelBarrelGeometry());
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = 1.62;
      const caMat = this.registerMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x2dd4bf,
          emissive: 0x0f766e,
          emissiveIntensity: 0.78,
          roughness: 0.16,
          metalness: 0.22,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.96,
        }),
        0.96,
      );
      this.caChannelMats.push(caMat);
      const pore = new THREE.Mesh(caGeo, caMat);
      pore.position.set(Math.cos(a) * r, 0.87, Math.sin(a) * r);
      pore.rotation.z = -Math.cos(a) * 0.22;
      pore.rotation.x = Math.sin(a) * 0.22;
      pore.userData.structureId = 'synapse_calcium_channel';
      this.group.add(pore);
      this.pickables.push(pore);
    }
  }

  private buildSynapticCleft(): void {
    // Invisible raycast cylinder so clicking the 20 nm gap picks 'synapse_cleft' without blocking receptors!
    const cleftHitGeo = this.registerGeo(new THREE.CylinderGeometry(1.9, 1.95, 1.0, 24));
    const cleftHitMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0.0,
        colorWrite: false,
        depthWrite: false,
      }),
      0.0,
    );
    const cleftHit = new THREE.Mesh(cleftHitGeo, cleftHitMat);
    cleftHit.position.y = 0.1;
    cleftHit.userData.structureId = 'synapse_cleft';
    this.group.add(cleftHit);
    this.pickables.push(cleftHit);

    // Whisper-soft radial light veil floating horizontally in the center of the 20 nm cleft
    const veilGeo = this.registerGeo(new THREE.PlaneGeometry(4.4, 4.4));
    this.cleftVeilMat = this.registerMat(
      new THREE.ShaderMaterial({
        uniforms: this.cleftUniforms,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uFade;
          uniform float uActive;
          uniform vec3 uColor;
          varying vec2 vUv;
          void main() {
            float r = length(vUv * 2.0 - 1.0);
            float soft = exp(-r * r * 3.8);
            float pulse = 0.8 + 0.2 * sin(r * 12.0 - uTime * 3.0);
            float alpha = soft * (0.04 + 0.14 * uActive) * pulse * uFade;
            gl_FragColor = vec4(uColor * (0.65 + 0.6 * uActive), alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
      1.0,
      true,
    );
    const veil = new THREE.Mesh(veilGeo, this.cleftVeilMat);
    veil.rotation.x = -Math.PI / 2;
    veil.position.y = 0.0;
    this.group.add(veil);

    // 14 Delicate gossamer vertical Neurexin–Neuroligin adhesion filaments spanning the 20 nm cleft
    const filMat = this.registerMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: this.cleftUniforms.uTime,
          uFade: this.cleftUniforms.uFade,
        },
        vertexShader: /* glsl */ `
          varying float vY;
          void main() {
            vY = position.y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uFade;
          varying float vY;
          void main() {
            float shimmer = 0.55 + 0.45 * sin(vY * 5.0 - uTime * 2.1);
            float midFade = 0.35 + 0.65 * abs(vY) / 0.82;
            vec3 col = mix(vec3(0.42, 0.72, 1.0), vec3(0.95, 0.72, 0.48), 0.5 + 0.5 * sin(vY * 2.8));
            gl_FragColor = vec4(col, 0.24 * shimmer * midFade * uFade);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      1.0,
      true,
    );

    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.14;
      const r = i % 2 === 0 ? 1.72 : 1.48;
      const sway = (i % 2 === 0 ? 1 : -1) * 0.08;
      const fc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * r, 0.82, Math.sin(a) * r),
        new THREE.Vector3(Math.cos(a + sway) * (r + 0.05), 0.26, Math.sin(a + sway) * (r + 0.05)),
        new THREE.Vector3(Math.cos(a - sway * 0.6) * (r - 0.03), -0.26, Math.sin(a - sway * 0.6) * (r - 0.03)),
        new THREE.Vector3(Math.cos(a) * r, -0.82, Math.sin(a) * r),
      ]);
      this.group.add(
        new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(fc, 14, 0.008, 4, false)), filMat),
      );
    }
  }

  private buildPostsynapticSpine(rand: () => number): void {
    this.spineGroup = new THREE.Group();

    const spineMat = this.registerMat(
      new THREE.ShaderMaterial({
        uniforms: this.spineUniforms,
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
          uniform float uExcite;
          uniform float uFade;
          uniform vec3 uRimColor;
          varying vec3 vNormalW;
          varying vec3 vViewDir;
          varying vec3 vLocalPos;
          void main() {
            float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
            float fresnel = pow(1.0 - ndv, 2.2);
            vec3 irid = mix(uRimColor, vec3(0.92, 0.50, 0.42), 0.35 + 0.3 * sin(vLocalPos.y * 2.1 - uTime * 0.7));
            vec3 hot = vec3(1.1, 0.76, 0.30);
            vec3 rim = mix(irid, hot, uExcite * 0.85);
            vec3 core = vec3(0.008, 0.012, 0.038);
            vec3 col = mix(core, rim, fresnel * 0.88 + 0.06);
            col += rim * (fresnel * 0.52 + uExcite * 0.28);
            float alpha = (0.065 + 0.38 * fresnel + uExcite * 0.07) * uFade;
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

    const spineShell = new THREE.Mesh(this.registerGeo(buildPostSpineGeometry()), spineMat);
    spineShell.userData.structureId = 'synapse_psd';
    spineShell.renderOrder = 3;
    this.spineGroup.add(spineShell);
    this.pickables.push(spineShell);

    // Sculpted Curved PSD Dome + Layered Golden-Violet Filamentous PSD-95 Protein Web!
    this.psdDomeGroup = new THREE.Group();
    const domeGeo = this.registerGeo(new THREE.SphereGeometry(1.9, 36, 18, 0, Math.PI * 2, 0, 0.92));
    domeGeo.scale(1.0, 0.28, 1.0);
    const domeMat = this.registerMat(
      new THREE.ShaderMaterial({
        uniforms: this.psdUniforms,
        vertexShader: /* glsl */ `
          varying vec3 vLocal;
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            vLocal = position;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vN = normalize(mat3(modelMatrix) * normal);
            vV = normalize(cameraPosition - wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uLtp;
          uniform float uFade;
          varying vec3 vLocal;
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            float r = length(vLocal.xz) / 1.52;
            float radial = 1.0 - smoothstep(0.45, 1.02, r);
            float web = 0.65 + 0.35 * sin(vLocal.x * 9.0 + uTime) * cos(vLocal.z * 9.0 - uTime * 0.8);
            vec3 base = mix(vec3(0.24, 0.10, 0.56), vec3(0.95, 0.66, 0.24), clamp(uLtp * 0.85, 0.0, 1.0));
            float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
            vec3 col = base * (0.48 + 0.52 * web) + vec3(1.0, 0.86, 0.48) * (fr * 0.28 + uLtp * 0.38);
            gl_FragColor = vec4(col, radial * (0.28 + 0.18 * uLtp) * uFade);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      1.0,
      true,
    );
    const domeMesh = new THREE.Mesh(domeGeo, domeMat);
    domeMesh.position.y = -1.36;
    domeMesh.userData.structureId = 'synapse_psd';
    this.psdDomeGroup.add(domeMesh);
    this.pickables.push(domeMesh);

    // 14 Interwoven curved golden-violet PSD-95 filamentous protein scaffolding arcs
    const webColors = [0xa78bfa, 0xfbbf24, 0xf472b6, 0x818cf8];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const rSpan = 1.1 + (i % 3) * 0.22;
      const yEdge = -1.06 - (i % 2) * 0.1;
      const pts = [
        new THREE.Vector3(Math.cos(a) * rSpan, yEdge, Math.sin(a) * rSpan),
        new THREE.Vector3(Math.cos(a + 0.85) * rSpan * 0.48, -0.89 - (i % 3) * 0.05, Math.sin(a + 0.85) * rSpan * 0.48),
        new THREE.Vector3(Math.cos(a + 2.2) * rSpan * 0.55, -0.94 - (i % 2) * 0.06, Math.sin(a + 2.2) * rSpan * 0.55),
        new THREE.Vector3(Math.cos(a + 3.1) * rSpan, yEdge, Math.sin(a + 3.1) * rSpan),
      ];
      const wMat = this.registerMat(
        new THREE.MeshBasicMaterial({
          color: webColors[i % webColors.length],
          transparent: true,
          opacity: 0.46,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
        0.46,
      );
      this.psdWebMats.push(wMat);
      const fiber = new THREE.Mesh(
        this.registerGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.014, 5, false)),
        wMat,
      );
      fiber.userData.structureId = 'synapse_psd';
      this.psdDomeGroup.add(fiber);
    }
    this.spineGroup.add(this.psdDomeGroup);

    // Shared vertical ion beam cylinder geometry piercing down from receptor pores
    const beamGeo = this.registerGeo(new THREE.CylinderGeometry(0.032, 0.088, 0.82, 12, 1, true));

    // 10 Docked + 8 Reserve Trafficking AMPA Chalice Tetramers
    const ampaSubGeo = this.registerGeo(buildChaliceSubunitGeometry(0.32, 0.072));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.15;
      const r = i % 2 === 0 ? 0.48 : 0.96;
      const p = new THREE.Vector3(Math.cos(a) * r, -0.78, Math.sin(a) * r);
      const { group: rg, beamMat } = createChaliceRosette(4, ampaSubGeo, this.ampaMat, 0.082, 'synapse_ampa', this.pickables, beamGeo, 0xfbbf24, this.disposables);
      rg.position.copy(p);
      this.spineGroup.add(rg);
      this.ampaReceptors.push({
        group: rg,
        beamMat,
        homePos: p.clone(),
        psdSlotPos: p.clone(),
        isReserve: false,
        insertedProgress: 1.0,
      });
    }

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.38;
      const home = new THREE.Vector3(
        Math.cos(a) * (0.45 + (i % 2) * 0.4),
        -1.85 - (i % 3) * 0.24,
        Math.sin(a) * (0.45 + (i % 2) * 0.4),
      );
      const slot = new THREE.Vector3(Math.cos(a) * 1.28, -0.78, Math.sin(a) * 1.28);
      const { group: rg, beamMat } = createChaliceRosette(4, ampaSubGeo, this.ampaMat, 0.078, 'synapse_ampa', this.pickables, beamGeo, 0xfbbf24, this.disposables);
      rg.position.copy(home);
      this.spineGroup.add(rg);
      this.ampaReceptors.push({
        group: rg,
        beamMat,
        homePos: home,
        psdSlotPos: slot,
        isReserve: true,
        insertedProgress: 0.0,
      });
    }

    // 6 Taller NMDA Chalice Tetramers plugged with ejectable magenta Mg2+ spheres
    const nmdaSubGeo = this.registerGeo(buildChaliceSubunitGeometry(0.46, 0.082));
    const mgGeo = this.registerGeo(new THREE.SphereGeometry(0.084, 18, 16));
    const mgMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        emissive: 0xdb2777,
        emissiveIntensity: 1.65,
        roughness: 0.12,
        transparent: true,
        opacity: 0.98,
      }),
      0.98,
    );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.52;
      const r = 0.72 + (i % 2) * 0.14;
      const pos = new THREE.Vector3(Math.cos(a) * r, -0.71, Math.sin(a) * r);
      const { group: nGroup, beamMat } = createChaliceRosette(4, nmdaSubGeo, this.nmdaMat, 0.095, 'synapse_nmda', this.pickables, beamGeo, 0xfde68a, this.disposables);
      nGroup.position.copy(pos);
      this.spineGroup.add(nGroup);

      const mgSphere = new THREE.Mesh(mgGeo, mgMat);
      mgSphere.position.set(pos.x, pos.y + 0.19, pos.z);
      mgSphere.userData.structureId = 'synapse_nmda';
      this.spineGroup.add(mgSphere);
      this.pickables.push(mgSphere);

      this.nmdaReceptors.push({
        group: nGroup,
        pos,
        mgSphere,
        beamMat,
        mgBaseY: pos.y + 0.19,
        mgEject: 0,
      });
    }

    // 6 Pentameric Cyan GABA_A Chalice Chloride Channels
    const gabaSubGeo = this.registerGeo(buildChaliceSubunitGeometry(0.38, 0.072));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const r = 1.56 + (rand() - 0.5) * 0.05;
      const { group: gGroup, beamMat } = createChaliceRosette(5, gabaSubGeo, this.gabaMat, 0.105, 'synapse_gaba', this.pickables, beamGeo, 0x22d3ee, this.disposables);
      gGroup.position.set(Math.cos(a) * r, -0.76, Math.sin(a) * r);
      this.spineGroup.add(gGroup);
      this.gabaReceptors.push({ group: gGroup, beamMat });
    }

    this.group.add(this.spineGroup);
  }

  private buildAstrocyteEndfoot(): void {
    const astroGroup = new THREE.Group();
    astroGroup.position.set(-2.65, 0.0, 0.0);

    // Custom organic Fresnel glass astrocyte shader (deep-jade core + aquamarine rim)
    const astroMat = this.registerMat(
      new THREE.ShaderMaterial({
        uniforms: this.astroUniforms,
        vertexShader: /* glsl */ `
          varying vec3 vN;
          varying vec3 vV;
          varying vec3 vLocal;
          void main() {
            vLocal = position;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vN = normalize(mat3(modelMatrix) * normal);
            vV = normalize(cameraPosition - wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uActive;
          uniform float uFade;
          varying vec3 vN;
          varying vec3 vV;
          varying vec3 vLocal;
          void main() {
            float ndv = abs(dot(normalize(vN), normalize(vV)));
            float fresnel = pow(1.0 - ndv, 1.85);
            float shimmer = 0.9 + 0.1 * sin(vLocal.y * 4.2 + uTime * 2.1);
            vec3 core = vec3(0.005, 0.048, 0.042);
            vec3 rim = vec3(0.14, 0.90, 0.72);
            vec3 col = mix(core, rim, fresnel * 0.88 + 0.08) * shimmer;
            col += rim * (fresnel * 0.48 + uActive * 0.35);
            float alpha = (0.18 + 0.56 * fresnel + uActive * 0.08) * uFade;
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
    const body = new THREE.Mesh(this.registerGeo(buildAstrocyteEndfootGeometry()), astroMat);
    body.userData.structureId = 'synapse_astrocyte_reuptake';
    astroGroup.add(body);
    this.pickables.push(body);

    // 8 sleek double-ring EAAT/GAT reuptake transporter pores
    const outerPoreGeo = this.registerGeo(new THREE.TorusGeometry(0.118, 0.024, 8, 22));
    const innerPoreGeo = this.registerGeo(new THREE.TorusGeometry(0.068, 0.015, 7, 18));
    for (let i = 0; i < 8; i++) {
      const tMat = this.registerMat(
        new THREE.MeshStandardMaterial({
          color: 0x99f6e4,
          emissive: 0x14b8a6,
          emissiveIntensity: 0.85,
          roughness: 0.18,
          transparent: true,
          opacity: 0.96,
        }),
        0.96,
      );
      this.transporterMats.push(tMat);
      const pore = new THREE.Group();
      pore.position.set(0.55, -0.78 + (i % 4) * 0.52, i < 4 ? -0.45 : 0.45);
      pore.rotation.y = Math.PI / 2;
      const outer = new THREE.Mesh(outerPoreGeo, tMat);
      const inner = new THREE.Mesh(innerPoreGeo, tMat);
      outer.userData.structureId = 'synapse_astrocyte_reuptake';
      inner.userData.structureId = 'synapse_astrocyte_reuptake';
      pore.add(outer, inner);
      astroGroup.add(pore);
      this.pickables.push(outer);
    }

    this.group.add(astroGroup);
  }

  private buildNeurotransmitterAndIonPools(rand: () => number): void {
    const ntGeo = this.registerGeo(new THREE.SphereGeometry(0.042, 8, 6));
    this.ntMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: NT_STYLES.glutamate.hex,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.96,
    );
    this.ntMesh = new THREE.InstancedMesh(ntGeo, this.ntMat, this.ntCount);

    for (let i = 0; i < this.ntCount; i++) {
      const dockVes = this.vesicles[i % 8];
      const origin = dockVes.basePos.clone().add(
        new THREE.Vector3((rand() - 0.5) * 0.14, -0.22, (rand() - 0.5) * 0.14),
      );
      const recA = rand() * Math.PI * 2;
      const recR = 0.35 + rand() * 1.15;
      const targetReceptor = new THREE.Vector3(Math.cos(recA) * recR, -0.66, Math.sin(recA) * recR);
      const reuptakeTarget = new THREE.Vector3(-2.1, (rand() - 0.5) * 1.25, (rand() - 0.5) * 0.9);
      this.ntParticles.push({
        pos: origin.clone(),
        origin,
        targetReceptor,
        reuptakeTarget,
        bound: false,
        phase: rand() * Math.PI * 2,
      });
    }
    this.group.add(this.ntMesh);

    const ionGeo = this.registerGeo(new THREE.SphereGeometry(0.046, 8, 6));
    const ionMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.96,
    );
    this.ionMesh = new THREE.InstancedMesh(ionGeo, ionMat, this.caIonCount + this.postIonCount);
    for (let i = 0; i < this.caIonCount + this.postIonCount; i++) {
      this.ionMesh.setColorAt(i, this.tmpColor.setHex(0xfef08a));
    }
    if (this.ionMesh.instanceColor) this.ionMesh.instanceColor.needsUpdate = true;

    // Arcing presynaptic Ca2+ ion streams curving cleanly through the 12 toroidal channels into the docked pool!
    for (let i = 0; i < this.caIonCount; i++) {
      const ch = i % 12;
      const a = (ch / 12) * Math.PI * 2;
      const p0 = new THREE.Vector3(Math.cos(a) * 1.88, 0.42, Math.sin(a) * 1.88);
      const p1 = new THREE.Vector3(Math.cos(a) * 1.62, 0.92, Math.sin(a) * 1.62);
      const p2 = new THREE.Vector3(Math.cos(a + 0.14) * 1.12, 1.38 + rand() * 0.25, Math.sin(a + 0.14) * 1.12);
      const p3 = new THREE.Vector3(Math.cos(a + 0.22) * (0.55 + rand() * 0.35), 1.2 + rand() * 0.65, Math.sin(a + 0.22) * (0.55 + rand() * 0.35));
      const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
      this.ionParticles.push({ pos: p0.clone(), curve, start: p0, end: p3, t: rand(), speed: 0.95 + rand() * 0.55, kind: 'ca_pre' });
    }
    for (let i = 0; i < this.postIonCount; i++) {
      const a = rand() * Math.PI * 2;
      const r = 0.25 + rand() * 1.2;
      const start = new THREE.Vector3(Math.cos(a) * r, -0.58, Math.sin(a) * r);
      const end = new THREE.Vector3(Math.cos(a) * r * 0.72, -2.65 - rand() * 0.75, Math.sin(a) * r * 0.72);
      this.ionParticles.push({ pos: start.clone(), curve: null, start, end, t: rand(), speed: 0.9 + rand() * 0.7, kind: 'post_influx' });
    }
    this.group.add(this.ionMesh);
  }

  public firePulse(): void {
    this.manualHold = false;
    this.cascadeStep = 1;
    this.cascadeTimer = 0;
  }

  public triggerLTP(): void {
    this.neurotransmitter = 'glutamate';
    this.mgBlockCleared = true;
    this.ltpTarget = 2.4;
    this.ltpSurgeTimer = 3.2;
    this.manualHold = false;
    this.cascadeStep = 3;
    this.cascadeTimer = 0;
  }

  public stepCascade(): void {
    this.manualHold = true;
    this.cascadeStep = (this.cascadeStep + 1) % CASCADE_STEPS.length;
    this.cascadeTimer = 0;
  }

  public setConfig(partial: SynapseConfigPartial): void {
    if (partial.neurotransmitter) this.neurotransmitter = partial.neurotransmitter;
    if (typeof partial.timeScale === 'number') {
      this.timeScale = Math.max(0.2, Math.min(2.0, partial.timeScale));
    }
    if (typeof partial.autoFire === 'boolean') {
      this.autoFire = partial.autoFire;
      if (partial.autoFire) this.manualHold = false;
    }
  }

  public getTelemetry(): SynapseTelemetry {
    const step = CASCADE_STEPS[this.cascadeStep] ?? CASCADE_STEPS[0];
    const boundCount = this.ntParticles.reduce((acc, p) => acc + (p.bound ? 1 : 0), 0);
    const vesiclesDocked = this.cascadeStep === 3 ? 2 : this.cascadeStep === 4 ? 4 : 8;
    return {
      neurotransmitter: this.neurotransmitter,
      cascadeStep: this.cascadeStep,
      stepTitle: step.title,
      stepDescription: step.desc,
      vesiclesDocked,
      receptorsBound: Math.min(18, Math.round(boundCount / 14)),
      ltpStrength: Number(this.ltpStrength.toFixed(2)),
      mgBlockCleared: this.mgBlockCleared,
      timeScale: this.timeScale,
      autoFire: this.autoFire,
    };
  }

  public update(dt: number, elapsed: number, state: BrainAppState): void {
    const clampedDt = Math.max(0, Math.min(0.05, dt));
    if (state.neurotransmitter !== this.neurotransmitter) {
      this.neurotransmitter = state.neurotransmitter;
    }
    this.timeScale = state.synapseTimeScale;
    this.autoFire = state.synapseAutoFire;

    const scaledDt = clampedDt * this.timeScale;
    const ntStyle = NT_STYLES[this.neurotransmitter];

    if (!this.manualHold && (this.autoFire || this.cascadeStep > 0)) {
      this.cascadeTimer += scaledDt;
      const dur = CASCADE_STEPS[this.cascadeStep].duration;
      if (this.cascadeTimer >= dur) {
        this.cascadeTimer = 0;
        if (this.cascadeStep < 5) {
          this.cascadeStep += 1;
        } else {
          this.cascadeStep = this.autoFire ? 1 : 0;
        }
      }
    }

    this.ltpStrength = THREE.MathUtils.lerp(
      this.ltpStrength,
      this.ltpTarget,
      Math.min(1, clampedDt * 1.45),
    );
    this.ltpSurgeTimer = Math.max(0, this.ltpSurgeTimer - clampedDt);

    const ltpNorm = THREE.MathUtils.clamp((this.ltpStrength - 1.0) / 1.4, 0, 1);
    const spineScale = 1.0 + ltpNorm * 0.16;
    this.spineGroup.scale.set(spineScale, 1.0 + ltpNorm * 0.05, spineScale);
    this.psdDomeGroup.scale.set(1.0 + ltpNorm * 0.14, 1.0 + ltpNorm * 0.35, 1.0 + ltpNorm * 0.14);

    this.psdUniforms.uTime.value = elapsed;
    this.psdUniforms.uLtp.value = ltpNorm;
    this.psdUniforms.uFade.value = this.fadeAlpha;
    for (const wm of this.psdWebMats) {
      wm.opacity = (0.38 + ltpNorm * 0.42 + (this.cascadeStep === 4 ? 0.22 : 0)) * this.fadeAlpha;
    }

    const isGABA = this.neurotransmitter === 'gaba';
    const gatingOpen = this.cascadeStep === 4 || this.ltpSurgeTimer > 0;
    this.gabaReceptors.forEach((gr) => {
      const targetS = isGABA ? 1.42 : 0.92;
      gr.group.scale.setScalar(THREE.MathUtils.lerp(gr.group.scale.x, targetS, Math.min(1, clampedDt * 4.0)));
      gr.beamMat.opacity = (isGABA && gatingOpen ? 0.42 : 0.0) * this.fadeAlpha;
    });
    this.gabaMat.emissiveIntensity = isGABA ? 1.45 : 0.6;
    this.ampaMat.emissiveIntensity =
      (isGABA ? 0.28 : 0.62) + (this.cascadeStep === 4 && !isGABA ? 0.85 : 0) + ltpNorm * 0.55;
    this.nmdaMat.emissiveIntensity =
      (isGABA ? 0.28 : 0.78) + (this.mgBlockCleared ? 1.05 : 0);

    for (const r of this.ampaReceptors) {
      if (r.isReserve) {
        const targetP = ltpNorm > 0.08 ? Math.min(1, ltpNorm * 1.15) : 0;
        r.insertedProgress = THREE.MathUtils.lerp(
          r.insertedProgress,
          targetP,
          Math.min(1, clampedDt * 1.8),
        );
        r.group.position.lerpVectors(r.homePos, r.psdSlotPos, r.insertedProgress);
      }
      const openAmp = !isGABA && gatingOpen ? r.insertedProgress * (0.28 + ltpNorm * 0.22) : 0.0;
      r.beamMat.opacity = openAmp * this.fadeAlpha;
    }

    for (let i = 0; i < this.nmdaReceptors.length; i++) {
      const n = this.nmdaReceptors[i];
      const targetEject = this.mgBlockCleared ? 1.0 : 0.0;
      n.mgEject = THREE.MathUtils.lerp(n.mgEject, targetEject, Math.min(1, clampedDt * 3.0));
      n.mgSphere.position.set(
        n.pos.x + Math.sin(elapsed * 2.2 + i) * 0.14 * n.mgEject,
        n.mgBaseY + n.mgEject * (0.95 + 0.16 * Math.sin(elapsed * 3.0 + i)),
        n.pos.z + Math.cos(elapsed * 2.2 + i) * 0.14 * n.mgEject,
      );
      const nmdaBeam = !isGABA && this.mgBlockCleared ? (this.ltpSurgeTimer > 0 ? 0.58 : 0.24) : 0.0;
      n.beamMat.opacity = nmdaBeam * this.fadeAlpha;
    }

    this.boutonUniforms.uTime.value = elapsed;
    this.boutonUniforms.uDepol.value =
      this.cascadeStep === 1 ? 1.0 : this.cascadeStep === 2 ? 0.55 : 0.08;
    this.spineUniforms.uTime.value = elapsed;
    this.spineUniforms.uExcite.value =
      this.cascadeStep === 4 ? (isGABA ? 0.35 : 0.92) : this.ltpSurgeTimer > 0 ? 1.0 : 0.05;
    this.spineUniforms.uRimColor.value.setHex(isGABA ? 0x06b6d4 : 0x6366f1);

    this.cleftUniforms.uTime.value = elapsed;
    this.cleftUniforms.uFade.value = this.fadeAlpha;
    this.cleftUniforms.uActive.value = this.cascadeStep === 3 || this.cascadeStep === 4 ? 1.0 : 0.0;
    this.cleftUniforms.uColor.value.setHex(ntStyle.hex);

    this.vesicleShellUniforms.uTime.value = elapsed;
    this.vesicleShellUniforms.uFade.value = this.fadeAlpha;

    for (const v of this.vesicles) {
      v.granuleMat.color.setHex(ntStyle.hex);
      const bob = Math.sin(elapsed * 2.0 + v.phase) * 0.03;
      if (v.pool === 'docked' && this.cascadeStep === 3) {
        const fuse = Math.sin(Math.min(1, this.cascadeTimer / 0.9) * Math.PI);
        v.group.position.set(v.basePos.x, v.basePos.y - fuse * 0.22, v.basePos.z);
        v.group.scale.set(1.0 + fuse * 0.35, 1.0 - fuse * 0.45, 1.0 + fuse * 0.35);
      } else {
        v.group.position.set(v.basePos.x, v.basePos.y + bob, v.basePos.z);
        v.group.scale.setScalar(1.0);
      }
    }

    for (const sm of this.snareMats) {
      sm.emissiveIntensity = this.cascadeStep === 3 ? 2.3 : this.cascadeStep === 2 ? 1.15 : 0.72;
    }

    for (const cm of this.caChannelMats) {
      cm.emissiveIntensity = this.cascadeStep === 2 ? 2.4 : this.cascadeStep === 1 ? 1.18 : 0.72;
      cm.color.setHex(this.cascadeStep === 2 ? 0xfef08a : 0x2dd4bf);
    }

    for (const tm of this.transporterMats) {
      tm.emissiveIntensity = this.cascadeStep === 5 ? 2.2 : 0.78;
    }
    this.astroUniforms.uTime.value = elapsed;
    this.astroUniforms.uActive.value =
      this.cascadeStep === 5 ? 1.0 : state.selectedStructureId === 'synapse_astrocyte_reuptake' ? 0.8 : 0.0;
    this.astroUniforms.uFade.value = this.fadeAlpha;

    // 320 instanced neurotransmitter spheres
    this.ntMat.color.setHex(ntStyle.hex);
    for (let i = 0; i < this.ntCount; i++) {
      const p = this.ntParticles[i];
      p.bound = false;
      if (this.cascadeStep <= 2) {
        p.pos.copy(p.origin);
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.setScalar(0.001);
        this.dummy.updateMatrix();
        this.ntMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      } else if (this.cascadeStep === 3) {
        const frac = Math.min(1, this.cascadeTimer / CASCADE_STEPS[3].duration);
        p.pos.lerpVectors(
          p.origin,
          new THREE.Vector3(
            p.origin.x * 1.45 + Math.sin(elapsed * 5 + p.phase) * 0.25,
            THREE.MathUtils.lerp(0.75, -0.1, frac),
            p.origin.z * 1.45 + Math.cos(elapsed * 5 + p.phase) * 0.25,
          ),
          frac,
        );
        this.dummy.scale.setScalar(1.0);
      } else if (this.cascadeStep === 4) {
        const frac = Math.min(1, this.cascadeTimer / (CASCADE_STEPS[4].duration * 0.65));
        p.pos.lerpVectors(p.pos, p.targetReceptor, Math.min(1, scaledDt * 3.8));
        p.pos.x += Math.sin(elapsed * 9.0 + p.phase) * 0.012 * (1 - frac);
        p.pos.z += Math.cos(elapsed * 8.5 + p.phase * 1.4) * 0.012 * (1 - frac);
        p.bound = p.pos.distanceTo(p.targetReceptor) < 0.22;
        this.dummy.scale.setScalar(p.bound ? 1.25 : 1.0);
      } else {
        p.pos.lerp(p.reuptakeTarget, Math.min(1, scaledDt * 2.6));
        const d = p.pos.distanceTo(p.reuptakeTarget);
        this.dummy.scale.setScalar(Math.min(1.0, d * 1.4));
      }
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.ntMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.ntMesh.instanceMatrix.needsUpdate = true;

    // Arcing presynaptic Ca2+ ion streams & postsynaptic ion influx
    const showPreCa = this.cascadeStep === 2;
    const showPostInflux = this.cascadeStep === 4 || this.ltpSurgeTimer > 0;
    for (let i = 0; i < this.ionParticles.length; i++) {
      const ion = this.ionParticles[i];
      const active = ion.kind === 'ca_pre' ? showPreCa : showPostInflux;
      if (!active) {
        this.dummy.scale.setScalar(0.001);
        this.dummy.position.set(0, -100, 0);
        this.dummy.updateMatrix();
        this.ionMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      ion.t = (ion.t + scaledDt * ion.speed * (this.ltpSurgeTimer > 0 ? 1.6 : 1.0)) % 1.0;
      if (ion.curve) {
        ion.curve.getPointAt(ion.t, ion.pos);
      } else {
        ion.pos.lerpVectors(ion.start, ion.end, ion.t);
      }
      const env = Math.sin(ion.t * Math.PI);
      this.dummy.position.copy(ion.pos);
      this.dummy.scale.setScalar(0.72 + 0.95 * env);
      this.dummy.updateMatrix();
      this.ionMesh.setMatrixAt(i, this.dummy.matrix);
      this.tmpColor.setHex(
        ion.kind === 'ca_pre'
          ? 0xfef08a
          : this.ltpSurgeTimer > 0
            ? 0xfbbf24
            : ntStyle.ionHex,
      );
      this.ionMesh.setColorAt(i, this.tmpColor);
    }
    this.ionMesh.instanceMatrix.needsUpdate = true;
    if (this.ionMesh.instanceColor) this.ionMesh.instanceColor.needsUpdate = true;
  }

  public setFade(alpha: number): void {
    this.fadeAlpha = Math.max(0, Math.min(1, alpha));
    this.group.visible = this.fadeAlpha > 0.004;
    this.boutonUniforms.uFade.value = this.fadeAlpha;
    this.spineUniforms.uFade.value = this.fadeAlpha;
    this.psdUniforms.uFade.value = this.fadeAlpha;
    this.astroUniforms.uFade.value = this.fadeAlpha;
    this.cleftUniforms.uFade.value = this.fadeAlpha;
    this.vesicleShellUniforms.uFade.value = this.fadeAlpha;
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
    return typeof id === 'string' ? id : null;
  }

  public getLabelAnchors(_state: BrainAppState): LabelAnchor[] {
    return [
      { id: 'synapse_bouton', name: 'Presynaptic Bouton', position: new THREE.Vector3(2.35, 2.55, 0), category: 'synapse' },
      { id: 'synapse_vesicles', name: 'Synaptic Vesicles', position: new THREE.Vector3(0.0, 2.05, 1.55), category: 'synapse' },
      { id: 'synapse_calcium_channel', name: 'Ca²⁺ Channel', position: new THREE.Vector3(1.85, 0.95, 0.85), category: 'synapse' },
      { id: 'synapse_snare', name: 'SNARE Complex', position: new THREE.Vector3(0.85, 0.95, 1.05), category: 'synapse' },
      { id: 'synapse_cleft', name: 'Synaptic Cleft (20 nm)', position: new THREE.Vector3(2.15, 0.0, 0), category: 'synapse' },
      { id: 'synapse_ampa', name: 'AMPA Receptor', position: new THREE.Vector3(1.25, -0.78, 0.95), category: 'synapse' },
      {
        id: 'synapse_nmda',
        name: this.mgBlockCleared ? 'NMDA (Mg²⁺ Cleared)' : 'NMDA (Mg²⁺ Block)',
        position: new THREE.Vector3(0.25, -0.42, 0.95),
        category: 'synapse',
      },
      { id: 'synapse_gaba', name: 'GABA_A Channel', position: new THREE.Vector3(1.75, -0.75, -0.85), category: 'synapse' },
      { id: 'synapse_psd', name: 'Postsynaptic Density', position: new THREE.Vector3(1.95, -1.2, 0.45), category: 'synapse' },
      { id: 'synapse_astrocyte_reuptake', name: 'Astrocyte Reuptake', position: new THREE.Vector3(-2.75, 1.35, 0), category: 'synapse' },
    ];
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }
}
