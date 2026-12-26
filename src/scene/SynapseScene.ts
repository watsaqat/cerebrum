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
  name: string;
}

const NT_STYLES: Record<NeurotransmitterType, NTStyle> = {
  glutamate: { hex: 0xfbbf24, emissiveHex: 0xd97706, ionHex: 0xfef08a, name: 'Glutamate' },
  gaba: { hex: 0x22d3ee, emissiveHex: 0x0891b2, ionHex: 0x67e8f9, name: 'GABA' },
  dopamine: { hex: 0xe879f9, emissiveHex: 0xa21caf, ionHex: 0xf0abfc, name: 'Dopamine' },
  serotonin: { hex: 0x34d399, emissiveHex: 0x059669, ionHex: 0x6ee7b7, name: 'Serotonin' },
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
    desc: 'Ca²⁺ pores snap open along the active zone rim; extracellular calcium ions flood into the terminal.',
    duration: 1.25,
  },
  {
    title: '3 · SNARE Fusion & Exocytosis',
    desc: 'Synaptotagmin senses Ca²⁺, zipping SNARE coils tight. Docked vesicles fuse into omega-pits releasing neurotransmitter.',
    duration: 1.35,
  },
  {
    title: '4 · Diffusion & Receptor Binding',
    desc: 'Molecules diffuse across the 20 nm cleft and bind AMPA/NMDA/GABA_A receptors, gating postsynaptic ion currents.',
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
  coreMat: THREE.MeshStandardMaterial;
  basePos: THREE.Vector3;
  pool: 'docked' | 'ready' | 'reserve';
  phase: number;
}

interface AMPARecord {
  group: THREE.Group;
  homePos: THREE.Vector3;
  psdSlotPos: THREE.Vector3;
  isReserve: boolean;
  insertedProgress: number;
}

interface NMDARecord {
  group: THREE.Group;
  pos: THREE.Vector3;
  mgSphere: THREE.Mesh;
  mgBaseY: number;
  mgEject: number;
}

interface NTParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  origin: THREE.Vector3;
  targetReceptor: THREE.Vector3;
  reuptakeTarget: THREE.Vector3;
  bound: boolean;
  active: boolean;
  phase: number;
}

interface IonParticle {
  pos: THREE.Vector3;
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

function buildBoutonShellGeometry(): THREE.BufferGeometry {
  // Inverted teardrop presynaptic terminal with flat active zone at y = 0.82
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.82),
    new THREE.Vector2(1.45, 0.82),
    new THREE.Vector2(1.98, 0.94),
    new THREE.Vector2(2.26, 1.38),
    new THREE.Vector2(2.2, 2.08),
    new THREE.Vector2(1.82, 2.86),
    new THREE.Vector2(1.16, 3.55),
    new THREE.Vector2(0.68, 4.15),
    new THREE.Vector2(0.62, 4.55),
  ];
  const geo = new THREE.LatheGeometry(pts, 40);
  geo.computeVertexNormals();
  return geo;
}

function buildPostSpineGeometry(): THREE.BufferGeometry {
  // Mushroom-cup postsynaptic dendritic spine rising from y = -4.2 to y = -0.82
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.68, -4.3),
    new THREE.Vector2(0.76, -3.5),
    new THREE.Vector2(0.95, -2.75),
    new THREE.Vector2(1.62, -2.05),
    new THREE.Vector2(2.24, -1.45),
    new THREE.Vector2(2.3, -1.02),
    new THREE.Vector2(1.95, -0.84),
    new THREE.Vector2(1.38, -0.82),
    new THREE.Vector2(0.0, -0.82),
  ];
  const geo = new THREE.LatheGeometry(pts, 40);
  geo.computeVertexNormals();
  return geo;
}

function buildAstrocyteEndfootGeometry(): THREE.BufferGeometry {
  // Crescent wing hugging the left side of the cleft
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -1.35),
    new THREE.Vector2(0.45, -1.2),
    new THREE.Vector2(0.62, -0.7),
    new THREE.Vector2(0.68, 0.0),
    new THREE.Vector2(0.62, 0.7),
    new THREE.Vector2(0.45, 1.2),
    new THREE.Vector2(0.0, 1.35),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.scale(0.85, 1.0, 2.25);
  geo.computeVertexNormals();
  return geo;
}

function createTetramerRosette(
  geoSubunit: THREE.BufferGeometry,
  mat: THREE.Material,
  radius: number,
  structureId: string,
  pickables: THREE.Object3D[],
): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const sub = new THREE.Mesh(geoSubunit, mat);
    sub.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    sub.userData.structureId = structureId;
    g.add(sub);
    pickables.push(sub);
  }
  return g;
}

function createPentamerChannel(
  geoSubunit: THREE.BufferGeometry,
  mat: THREE.Material,
  radius: number,
  structureId: string,
  pickables: THREE.Object3D[],
): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const sub = new THREE.Mesh(geoSubunit, mat);
    sub.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    sub.userData.structureId = structureId;
    g.add(sub);
    pickables.push(sub);
  }
  return g;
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
  private readonly gabaGroups: THREE.Group[] = [];
  private readonly ampaMat!: THREE.MeshPhysicalMaterial;
  private readonly nmdaMat!: THREE.MeshPhysicalMaterial;
  private readonly gabaMat!: THREE.MeshPhysicalMaterial;
  private readonly transporterMats: THREE.MeshStandardMaterial[] = [];

  private spineGroup!: THREE.Group;
  private psdMesh!: THREE.Mesh;
  private psdMat!: THREE.MeshPhysicalMaterial;
  private cleftGlowMat!: THREE.MeshBasicMaterial;
  private astroMat!: THREE.MeshPhysicalMaterial;

  private readonly ntCount = 320;
  private readonly ntParticles: NTParticle[] = [];
  private ntMesh!: THREE.InstancedMesh;
  private ntMat!: THREE.MeshBasicMaterial;

  private readonly caIonCount = 48;
  private readonly postIonCount = 64;
  private readonly ionParticles: IonParticle[] = [];
  private ionMesh!: THREE.InstancedMesh;

  private readonly boutonUniforms = {
    uTime: { value: 0.0 },
    uDepol: { value: 0.0 },
    uFade: { value: 1.0 },
    uRimColor: { value: new THREE.Color(0x60a5fa) },
  };
  private readonly spineUniforms = {
    uTime: { value: 0.0 },
    uExcite: { value: 0.0 },
    uFade: { value: 1.0 },
    uRimColor: { value: new THREE.Color(0x818cf8) },
  };

  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();

  constructor() {
    this.group.name = 'SynapseScene';
    const rand = createSeededRandom(314159);

    this.ampaMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xfdba74,
        emissive: 0xea580c,
        emissiveIntensity: 0.58,
        roughness: 0.2,
        clearcoat: 0.9,
        transparent: true,
        opacity: 0.95,
      }),
      0.95,
    );
    this.nmdaMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x818cf8,
        emissive: 0x4338ca,
        emissiveIntensity: 0.72,
        roughness: 0.18,
        clearcoat: 0.95,
        transparent: true,
        opacity: 0.96,
      }),
      0.96,
    );
    this.gabaMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x22d3ee,
        emissive: 0x0e7490,
        emissiveIntensity: 0.75,
        roughness: 0.2,
        clearcoat: 0.92,
        transparent: true,
        opacity: 0.92,
      }),
      0.92,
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

  private registerMat<T extends THREE.Material>(mat: T, baseOpacity: number): T {
    this.disposables.push(mat);
    this.fadeEntries.push({ mat, baseOpacity });
    return mat;
  }

  private buildPresynapticBouton(rand: () => number): void {
    // Glass Fresnel outer shell
    const boutonMat = new THREE.ShaderMaterial({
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
        uniform vec3 uRimColor;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
          float fresnel = pow(1.0 - ndv, 2.2);
          float wave = 0.5 + 0.5 * sin(vLocalPos.y * 3.8 + uTime * 7.0);
          vec3 depolCol = vec3(1.0, 0.82, 0.36);
          vec3 rim = mix(uRimColor, depolCol, uDepol * (0.65 + 0.35 * wave));
          vec3 col = mix(vec3(0.05, 0.09, 0.22), rim, fresnel * 0.88 + 0.06);
          col += rim * (fresnel * 0.58 + uDepol * 0.38);
          float alpha = (0.065 + 0.38 * fresnel + uDepol * 0.09) * uFade;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    this.disposables.push(boutonMat);
    this.fadeEntries.push({ mat: boutonMat, baseOpacity: 1, isShader: true });

    const boutonMesh = new THREE.Mesh(this.registerGeo(buildBoutonShellGeometry()), boutonMat);
    boutonMesh.userData.structureId = 'synapse_bouton';
    boutonMesh.renderOrder = 3;
    this.group.add(boutonMesh);
    this.pickables.push(boutonMesh);

    // Subtle internal mitochondria (3 organelles floating high in terminal)
    const mitoGeo = this.registerGeo(new THREE.CapsuleGeometry(0.18, 0.42, 8, 16));
    const mitoMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xfb923c,
        emissive: 0x9a3412,
        emissiveIntensity: 0.55,
        roughness: 0.32,
        transparent: true,
        opacity: 0.85,
      }),
      0.85,
    );
    const mitoPos = [
      new THREE.Vector3(-0.95, 2.75, -0.45),
      new THREE.Vector3(0.95, 2.95, -0.35),
      new THREE.Vector3(0.1, 3.35, 0.55),
    ];
    mitoPos.forEach((p, idx) => {
      const m = new THREE.Mesh(mitoGeo, mitoMat);
      m.position.copy(p);
      m.rotation.set(0.6 + idx * 0.5, idx * 1.1, 0.9 - idx * 0.4);
      this.group.add(m);
    });

    // Delicate filamentous actin cytoskeleton struts inside bouton
    const actinMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0x64748b,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
      0.24,
    );
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 1.55, 0.95, Math.sin(a) * 1.55),
        new THREE.Vector3(Math.cos(a + 0.35) * 1.65, 2.0, Math.sin(a + 0.35) * 1.65),
        new THREE.Vector3(Math.cos(a + 0.1) * 0.72, 3.45, Math.sin(a + 0.1) * 0.72),
      ]);
      this.group.add(
        new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(c, 16, 0.014, 5, false)), actinMat),
      );
    }

    // Active zone shimmering disc at y = 0.84
    const azGeo = this.registerGeo(new THREE.RingGeometry(0.1, 1.48, 36));
    const azMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.18,
    );
    const azDisc = new THREE.Mesh(azGeo, azMat);
    azDisc.rotation.x = -Math.PI / 2;
    azDisc.position.y = 0.84;
    this.group.add(azDisc);

    // 42 Spherical Synaptic Vesicles (8 docked, 12 ready-releasable, 22 reserve)
    const vesShellGeo = this.registerGeo(new THREE.SphereGeometry(0.185, 16, 14));
    const vesCoreGeo = this.registerGeo(new THREE.SphereGeometry(0.115, 12, 10));
    const vesShellMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xe2e8f0,
        roughness: 0.15,
        metalness: 0.05,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
      0.34,
    );

    const addVesicle = (pos: THREE.Vector3, pool: 'docked' | 'ready' | 'reserve', idx: number) => {
      const g = new THREE.Group();
      g.position.copy(pos);
      const coreMat = this.registerMat(
        new THREE.MeshStandardMaterial({
          color: NT_STYLES.glutamate.hex,
          emissive: NT_STYLES.glutamate.emissiveHex,
          emissiveIntensity: 0.95,
          roughness: 0.25,
          transparent: true,
          opacity: 0.92,
        }),
        0.92,
      );
      const core = new THREE.Mesh(vesCoreGeo, coreMat);
      core.userData.structureId = 'synapse_vesicles';
      const shell = new THREE.Mesh(vesShellGeo, vesShellMat);
      shell.userData.structureId = 'synapse_vesicles';
      g.add(core, shell);
      this.group.add(g);
      this.pickables.push(shell);
      this.vesicles.push({ group: g, coreMat, basePos: pos.clone(), pool, phase: idx * 0.7 });
    };

    // 8 Docked vesicles + coiled SNARE complexes beneath each
    const snareGeo = this.registerGeo(new THREE.TorusGeometry(0.16, 0.02, 7, 18));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.18;
      const r = i % 2 === 0 ? 0.56 : 1.04;
      const vx = Math.cos(a) * r;
      const vz = Math.sin(a) * r;
      addVesicle(new THREE.Vector3(vx, 1.09, vz), 'docked', i);

      // SNARE coiled-coil triple-helix collar linking vesicle to active zone
      const snareMat = this.registerMat(
        new THREE.MeshStandardMaterial({
          color: 0xf43f5e,
          emissive: 0xbe123c,
          emissiveIntensity: 0.75,
          roughness: 0.25,
          transparent: true,
          opacity: 0.95,
        }),
        0.95,
      );
      this.snareMats.push(snareMat);
      const snareRing = new THREE.Mesh(snareGeo, snareMat);
      snareRing.rotation.x = Math.PI / 2;
      snareRing.position.set(vx, 0.91, vz);
      snareRing.userData.structureId = 'synapse_snare';
      this.group.add(snareRing);
      this.pickables.push(snareRing);

      // 3 braided vertical SNARE tethers
      const tetherColors = [0xfbbf24, 0x34d399, 0xf43f5e];
      for (let t = 0; t < 3; t++) {
        const ta = a + (t / 3) * Math.PI * 2;
        const tetherMat = this.registerMat(
          new THREE.MeshStandardMaterial({
            color: tetherColors[t],
            emissive: tetherColors[t],
            emissiveIntensity: 0.45,
            roughness: 0.3,
            transparent: true,
            opacity: 0.9,
          }),
          0.9,
        );
        const tc = new THREE.CatmullRomCurve3([
          new THREE.Vector3(vx + Math.cos(ta) * 0.14, 0.84, vz + Math.sin(ta) * 0.14),
          new THREE.Vector3(vx + Math.cos(ta + 0.5) * 0.17, 0.95, vz + Math.sin(ta + 0.5) * 0.17),
          new THREE.Vector3(vx + Math.cos(ta) * 0.12, 1.04, vz + Math.sin(ta) * 0.12),
        ]);
        const tMesh = new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(tc, 6, 0.016, 5, false)), tetherMat);
        tMesh.userData.structureId = 'synapse_snare';
        this.group.add(tMesh);
      }
    }

    // 12 Ready-releasable pool vesicles
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + rand() * 0.35;
      const r = 0.32 + (i % 3) * 0.48;
      const y = 1.52 + (i % 2) * 0.32;
      addVesicle(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), 'ready', i + 8);
    }

    // 22 Reserve pool vesicles
    for (let i = 0; i < 22; i++) {
      const a = i * 2.39996; // golden angle spiral packing
      const r = Math.sqrt((i + 0.5) / 22) * 1.48;
      const y = 2.15 + (i % 4) * 0.28 + rand() * 0.12;
      addVesicle(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), 'reserve', i + 20);
    }

    // 12 Sculpted Voltage-Gated Ca2+ Channel pores along presynaptic active-zone rim
    const caGeo = this.registerGeo(new THREE.CylinderGeometry(0.088, 0.105, 0.26, 10, 1, true));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = 1.62;
      const caMat = this.registerMat(
        new THREE.MeshStandardMaterial({
          color: 0x2dd4bf,
          emissive: 0x0d9488,
          emissiveIntensity: 0.72,
          roughness: 0.2,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.94,
        }),
        0.94,
      );
      this.caChannelMats.push(caMat);
      const pore = new THREE.Mesh(caGeo, caMat);
      pore.position.set(Math.cos(a) * r, 0.88, Math.sin(a) * r);
      pore.rotation.z = -Math.cos(a) * 0.22;
      pore.rotation.x = Math.sin(a) * 0.22;
      pore.userData.structureId = 'synapse_calcium_channel';
      this.group.add(pore);
      this.pickables.push(pore);
    }
  }

  private buildSynapticCleft(): void {
    // 20 nm cleft represented clearly as translucent ionic volume (leaves receptor tops unobstructed to raycasts)
    const cleftGeo = this.registerGeo(new THREE.CylinderGeometry(1.92, 1.98, 1.0, 32));
    this.cleftGlowMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.045,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.045,
    );
    const cleftMesh = new THREE.Mesh(cleftGeo, this.cleftGlowMat);
    cleftMesh.position.y = 0.1;
    cleftMesh.userData.structureId = 'synapse_cleft';
    this.group.add(cleftMesh);
    this.pickables.push(cleftMesh);

    // Subtle trans-synaptic adhesion bridges (neurexin-neuroligin) framing the cleft periphery
    const bridgeMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
      0.16,
    );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      const r = 1.72;
      const bc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * r, 0.82, Math.sin(a) * r),
        new THREE.Vector3(Math.cos(a + 0.08) * (r + 0.08), 0, Math.sin(a + 0.08) * (r + 0.08)),
        new THREE.Vector3(Math.cos(a) * r, -0.82, Math.sin(a) * r),
      ]);
      this.group.add(
        new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(bc, 8, 0.012, 5, false)), bridgeMat),
      );
    }
  }

  private buildPostsynapticSpine(rand: () => number): void {
    this.spineGroup = new THREE.Group();

    const spineMat = new THREE.ShaderMaterial({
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
          vec3 hot = vec3(1.0, 0.78, 0.34);
          vec3 rim = mix(uRimColor, hot, uExcite);
          vec3 col = mix(vec3(0.05, 0.08, 0.20), rim, fresnel * 0.88 + 0.06);
          col += rim * (fresnel * 0.52 + uExcite * 0.32);
          float alpha = (0.08 + 0.40 * fresnel + uExcite * 0.08) * uFade;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    this.disposables.push(spineMat);
    this.fadeEntries.push({ mat: spineMat, baseOpacity: 1, isShader: true });

    const spineShell = new THREE.Mesh(this.registerGeo(buildPostSpineGeometry()), spineMat);
    spineShell.userData.structureId = 'synapse_psd';
    spineShell.renderOrder = 3;
    this.spineGroup.add(spineShell);
    this.pickables.push(spineShell);

    // Thickened Postsynaptic Density (PSD) luminous crystalline disc beneath top membrane
    const psdGeo = this.registerGeo(new THREE.CylinderGeometry(1.62, 1.48, 0.22, 36));
    this.psdMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xa78bfa,
        emissive: 0x4c1d95,
        emissiveIntensity: 0.58,
        roughness: 0.28,
        metalness: 0.18,
        clearcoat: 0.9,
        transparent: true,
        opacity: 0.68,
      }),
      0.68,
    );
    this.psdMesh = new THREE.Mesh(psdGeo, this.psdMat);
    this.psdMesh.position.y = -0.96;
    this.psdMesh.userData.structureId = 'synapse_psd';
    this.spineGroup.add(this.psdMesh);
    this.pickables.push(this.psdMesh);

    // 10 Docked AMPA Tetrameric Rosettes + 8 Intracellular Reserve AMPA endosomes (traffic into PSD during LTP!)
    const ampaSubGeo = this.registerGeo(new THREE.CapsuleGeometry(0.052, 0.16, 6, 10));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.15;
      const r = i % 2 === 0 ? 0.48 : 0.96;
      const p = new THREE.Vector3(Math.cos(a) * r, -0.78, Math.sin(a) * r);
      const rg = createTetramerRosette(ampaSubGeo, this.ampaMat, 0.088, 'synapse_ampa', this.pickables);
      rg.position.copy(p);
      this.spineGroup.add(rg);
      this.ampaReceptors.push({
        group: rg,
        homePos: p.clone(),
        psdSlotPos: p.clone(),
        isReserve: false,
        insertedProgress: 1.0,
      });
    }

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.38;
      const home = new THREE.Vector3(Math.cos(a) * (0.45 + (i % 2) * 0.4), -1.85 - (i % 3) * 0.25, Math.sin(a) * (0.45 + (i % 2) * 0.4));
      const slot = new THREE.Vector3(Math.cos(a) * 1.28, -0.78, Math.sin(a) * 1.28);
      const rg = createTetramerRosette(ampaSubGeo, this.ampaMat, 0.082, 'synapse_ampa', this.pickables);
      rg.position.copy(home);
      this.spineGroup.add(rg);
      this.ampaReceptors.push({
        group: rg,
        homePos: home,
        psdSlotPos: slot,
        isReserve: true,
        insertedProgress: 0.0,
      });
    }

    // 6 Taller NMDA Receptor Tetramers plugged with glowing magenta Mg2+ spheres!
    const nmdaSubGeo = this.registerGeo(new THREE.CapsuleGeometry(0.06, 0.28, 6, 10));
    const mgGeo = this.registerGeo(new THREE.SphereGeometry(0.085, 16, 14));
    const mgMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        emissive: 0xdb2777,
        emissiveIntensity: 1.45,
        roughness: 0.12,
        transparent: true,
        opacity: 0.98,
      }),
      0.98,
    );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.52;
      const r = 0.72 + (i % 2) * 0.14;
      const pos = new THREE.Vector3(Math.cos(a) * r, -0.72, Math.sin(a) * r);
      const nGroup = createTetramerRosette(nmdaSubGeo, this.nmdaMat, 0.098, 'synapse_nmda', this.pickables);
      nGroup.position.copy(pos);
      this.spineGroup.add(nGroup);

      const mgSphere = new THREE.Mesh(mgGeo, mgMat);
      mgSphere.position.set(pos.x, pos.y + 0.16, pos.z);
      mgSphere.userData.structureId = 'synapse_nmda';
      this.spineGroup.add(mgSphere);
      this.pickables.push(mgSphere);

      this.nmdaReceptors.push({
        group: nGroup,
        pos,
        mgSphere,
        mgBaseY: pos.y + 0.16,
        mgEject: 0,
      });
    }

    // 6 Pentameric Cyan GABA_A Chloride Channels around periphery (prominent in GABA mode!)
    const gabaSubGeo = this.registerGeo(new THREE.CapsuleGeometry(0.055, 0.22, 6, 10));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const r = 1.56 + (rand() - 0.5) * 0.06;
      const gGroup = createPentamerChannel(gabaSubGeo, this.gabaMat, 0.11, 'synapse_gaba', this.pickables);
      gGroup.position.set(Math.cos(a) * r, -0.76, Math.sin(a) * r);
      this.spineGroup.add(gGroup);
      this.gabaGroups.push(gGroup);
    }

    this.group.add(this.spineGroup);
  }

  private buildAstrocyteEndfoot(): void {
    const astroGroup = new THREE.Group();
    astroGroup.position.set(-2.65, 0.0, 0.0);

    this.astroMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x2dd4bf,
        emissive: 0x0f766e,
        emissiveIntensity: 0.58,
        roughness: 0.28,
        clearcoat: 0.72,
        transparent: true,
        opacity: 0.72,
      }),
      0.72,
    );
    const body = new THREE.Mesh(this.registerGeo(buildAstrocyteEndfootGeometry()), this.astroMat);
    body.userData.structureId = 'synapse_astrocyte_reuptake';
    astroGroup.add(body);
    this.pickables.push(body);

    // 8 Active Reuptake Transporter Pores (EAAT / GAT) studded on the cleft-facing surface
    const poreGeo = this.registerGeo(new THREE.TorusGeometry(0.11, 0.036, 8, 18));
    for (let i = 0; i < 8; i++) {
      const tMat = this.registerMat(
        new THREE.MeshStandardMaterial({
          color: 0x99f6e4,
          emissive: 0x14b8a6,
          emissiveIntensity: 0.78,
          roughness: 0.2,
          transparent: true,
          opacity: 0.95,
        }),
        0.95,
      );
      this.transporterMats.push(tMat);
      const pore = new THREE.Mesh(poreGeo, tMat);
      pore.position.set(0.55, -0.78 + (i % 4) * 0.52, i < 4 ? -0.45 : 0.45);
      pore.rotation.y = Math.PI / 2;
      pore.userData.structureId = 'synapse_astrocyte_reuptake';
      astroGroup.add(pore);
      this.pickables.push(pore);
    }

    this.group.add(astroGroup);
  }

  private buildNeurotransmitterAndIonPools(rand: () => number): void {
    const ntGeo = this.registerGeo(new THREE.SphereGeometry(0.044, 8, 6));
    this.ntMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: NT_STYLES.glutamate.hex,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.95,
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
        vel: new THREE.Vector3(),
        origin,
        targetReceptor,
        reuptakeTarget,
        bound: false,
        active: false,
        phase: rand() * Math.PI * 2,
      });
    }
    this.group.add(this.ntMesh);

    // Ion particles (presynaptic Ca2+ influx + postsynaptic Na+/Ca2+ or Cl- influx)
    const ionGeo = this.registerGeo(new THREE.SphereGeometry(0.048, 8, 6));
    const ionMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.95,
    );
    this.ionMesh = new THREE.InstancedMesh(ionGeo, ionMat, this.caIonCount + this.postIonCount);
    for (let i = 0; i < this.caIonCount + this.postIonCount; i++) {
      this.ionMesh.setColorAt(i, this.tmpColor.setHex(0xfef08a));
    }
    if (this.ionMesh.instanceColor) this.ionMesh.instanceColor.needsUpdate = true;

    for (let i = 0; i < this.caIonCount; i++) {
      const a = (i / this.caIonCount) * Math.PI * 2;
      const start = new THREE.Vector3(Math.cos(a) * 1.72, 0.42, Math.sin(a) * 1.72);
      const end = new THREE.Vector3(Math.cos(a) * 0.85, 1.55 + rand() * 0.55, Math.sin(a) * 0.85);
      this.ionParticles.push({ pos: start.clone(), start, end, t: rand(), speed: 0.85 + rand() * 0.65, kind: 'ca_pre' });
    }
    for (let i = 0; i < this.postIonCount; i++) {
      const a = rand() * Math.PI * 2;
      const r = 0.25 + rand() * 1.2;
      const start = new THREE.Vector3(Math.cos(a) * r, -0.58, Math.sin(a) * r);
      const end = new THREE.Vector3(Math.cos(a) * r * 0.72, -2.55 - rand() * 0.75, Math.sin(a) * r * 0.72);
      this.ionParticles.push({ pos: start.clone(), start, end, t: rand(), speed: 0.9 + rand() * 0.7, kind: 'post_influx' });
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
    if (partial.neurotransmitter) {
      this.neurotransmitter = partial.neurotransmitter;
    }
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
    // Sync config cleanly if React updated state externally
    if (state.neurotransmitter !== this.neurotransmitter) {
      this.neurotransmitter = state.neurotransmitter;
    }
    this.timeScale = state.synapseTimeScale;
    this.autoFire = state.synapseAutoFire;

    const scaledDt = clampedDt * this.timeScale;
    const ntStyle = NT_STYLES[this.neurotransmitter];

    // Advance 6-stage molecular cascade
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

    // LTP Hebbian plasticity progression (Mg2+ ejection, reserve AMPA insertion, spine growth)
    this.ltpStrength = THREE.MathUtils.lerp(
      this.ltpStrength,
      this.ltpTarget,
      Math.min(1, clampedDt * 1.45),
    );
    this.ltpSurgeTimer = Math.max(0, this.ltpSurgeTimer - clampedDt);

    const ltpNorm = THREE.MathUtils.clamp((this.ltpStrength - 1.0) / 1.4, 0, 1);
    const spineScale = 1.0 + ltpNorm * 0.16;
    this.spineGroup.scale.set(spineScale, 1.0 + ltpNorm * 0.05, spineScale);
    this.psdMesh.scale.set(1.0 + ltpNorm * 0.14, 1.0 + ltpNorm * 0.65, 1.0 + ltpNorm * 0.14);
    this.psdMat.emissiveIntensity =
      0.72 + ltpNorm * 0.95 + (this.cascadeStep === 4 ? 0.55 : 0);

    // Highlight GABA_A channels prominently in GABA mode
    const isGABA = this.neurotransmitter === 'gaba';
    this.gabaGroups.forEach((g) => {
      const targetS = isGABA ? 1.42 : 0.92;
      g.scale.setScalar(THREE.MathUtils.lerp(g.scale.x, targetS, Math.min(1, clampedDt * 4.0)));
    });
    this.gabaMat.emissiveIntensity = isGABA ? 1.45 : 0.55;
    this.ampaMat.emissiveIntensity =
      (isGABA ? 0.28 : 0.62) + (this.cascadeStep === 4 && !isGABA ? 0.85 : 0) + ltpNorm * 0.55;
    this.nmdaMat.emissiveIntensity =
      (isGABA ? 0.28 : 0.72) + (this.mgBlockCleared ? 1.0 : 0);

    // Update intracellular reserve AMPA receptor trafficking into the PSD!
    for (const r of this.ampaReceptors) {
      if (!r.isReserve) continue;
      const targetP = ltpNorm > 0.08 ? Math.min(1, ltpNorm * 1.15) : 0;
      r.insertedProgress = THREE.MathUtils.lerp(
        r.insertedProgress,
        targetP,
        Math.min(1, clampedDt * 1.8),
      );
      r.group.position.lerpVectors(r.homePos, r.psdSlotPos, r.insertedProgress);
    }

    // Update NMDA Mg2+ plugs (sit snugly inside pore at rest; physically eject spinning during LTP!)
    for (let i = 0; i < this.nmdaReceptors.length; i++) {
      const n = this.nmdaReceptors[i];
      const targetEject = this.mgBlockCleared ? 1.0 : 0.0;
      n.mgEject = THREE.MathUtils.lerp(n.mgEject, targetEject, Math.min(1, clampedDt * 3.0));
      n.mgSphere.position.set(
        n.pos.x + Math.sin(elapsed * 2.2 + i) * 0.14 * n.mgEject,
        n.mgBaseY + n.mgEject * (0.95 + 0.16 * Math.sin(elapsed * 3.0 + i)),
        n.pos.z + Math.cos(elapsed * 2.2 + i) * 0.14 * n.mgEject,
      );
    }

    // Update membrane shader uniforms
    this.boutonUniforms.uTime.value = elapsed;
    this.boutonUniforms.uDepol.value =
      this.cascadeStep === 1 ? 1.0 : this.cascadeStep === 2 ? 0.55 : 0.08;
    this.spineUniforms.uTime.value = elapsed;
    this.spineUniforms.uExcite.value =
      this.cascadeStep === 4 ? (isGABA ? 0.35 : 0.95) : this.ltpSurgeTimer > 0 ? 1.0 : 0.05;
    this.spineUniforms.uRimColor.value.setHex(isGABA ? 0x06b6d4 : 0x818cf8);

    // Update vesicle colors + breathing + omega fusion dip during Stage 3
    for (const v of this.vesicles) {
      v.coreMat.color.setHex(ntStyle.hex);
      v.coreMat.emissive.setHex(ntStyle.emissiveHex);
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

    // SNARE coils glow white-gold during exocytosis zippering
    for (const sm of this.snareMats) {
      sm.emissiveIntensity = this.cascadeStep === 3 ? 2.2 : this.cascadeStep === 2 ? 1.15 : 0.65;
    }

    // Voltage-gated Ca2+ pores blaze open in Stage 2
    for (const cm of this.caChannelMats) {
      cm.emissiveIntensity = this.cascadeStep === 2 ? 2.3 : this.cascadeStep === 1 ? 1.15 : 0.65;
      cm.color.setHex(this.cascadeStep === 2 ? 0xfef08a : 0x2dd4bf);
    }

    // Astrocyte reuptake transporters pulse during Stage 5
    for (const tm of this.transporterMats) {
      tm.emissiveIntensity = this.cascadeStep === 5 ? 2.1 : 0.72;
    }
    this.astroMat.emissiveIntensity =
      this.cascadeStep === 5 ? 0.95 : state.selectedStructureId === 'synapse_astrocyte_reuptake' ? 1.15 : 0.55;

    // Cleft volumetric glow intensifies when filled with neurotransmitter
    this.cleftGlowMat.color.setHex(ntStyle.hex);
    this.cleftGlowMat.opacity =
      (this.cascadeStep === 3 || this.cascadeStep === 4 ? 0.1 : 0.028) * this.fadeAlpha;

    // Update 320 instanced neurotransmitter molecules
    this.ntMat.color.setHex(ntStyle.hex);
    for (let i = 0; i < this.ntCount; i++) {
      const p = this.ntParticles[i];
      p.bound = false;
      if (this.cascadeStep <= 2) {
        p.active = false;
        p.pos.copy(p.origin);
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.setScalar(0.001);
        this.dummy.updateMatrix();
        this.ntMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      } else if (this.cascadeStep === 3) {
        p.active = true;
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
        p.active = true;
        const frac = Math.min(1, this.cascadeTimer / (CASCADE_STEPS[4].duration * 0.65));
        p.pos.lerpVectors(p.pos, p.targetReceptor, Math.min(1, scaledDt * 3.8));
        p.pos.x += Math.sin(elapsed * 9.0 + p.phase) * 0.012 * (1 - frac);
        p.pos.z += Math.cos(elapsed * 8.5 + p.phase * 1.4) * 0.012 * (1 - frac);
        p.bound = p.pos.distanceTo(p.targetReceptor) < 0.22;
        this.dummy.scale.setScalar(p.bound ? 1.25 : 1.0);
      } else {
        // Stage 5: swept cleanly sideways into Astrocyte Endfoot reuptake transporters!
        p.active = true;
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

    // Update presynaptic Ca2+ influx and postsynaptic Na+/Ca2+/Cl- ion streams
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
      ion.pos.lerpVectors(ion.start, ion.end, ion.t);
      const env = Math.sin(ion.t * Math.PI);
      this.dummy.position.copy(ion.pos);
      this.dummy.scale.setScalar(0.75 + 0.9 * env);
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
