import * as THREE from 'three';
import type {
  BrainAppState,
  DiveTarget,
  LabelAnchor,
  SceneController,
} from '../types/brain';

interface LayerDef {
  id: string;
  name: string;
  yMin: number;
  yMax: number;
  color: string;
  accentHex: number;
}

const COLUMN_W = 4.8;
const COLUMN_H = 7.2;
const COLUMN_D = 4.8;
const HERO_POS = new THREE.Vector3(0, -1.2, 0);

const LAYER_DEFS: readonly LayerDef[] = [
  { id: 'layer_1', name: 'Layer I — Molecular', yMin: 2.85, yMax: 3.6, color: '#93c5fd', accentHex: 0x93c5fd },
  { id: 'layer_2', name: 'Layer II — External Granular', yMin: 2.05, yMax: 2.85, color: '#a5b4fc', accentHex: 0xa5b4fc },
  { id: 'layer_3', name: 'Layer III — External Pyramidal', yMin: 0.8, yMax: 2.05, color: '#c4b5fd', accentHex: 0xc4b5fd },
  { id: 'layer_4', name: 'Layer IV — Internal Granular', yMin: -0.1, yMax: 0.8, color: '#fbbf24', accentHex: 0xfbbf24 },
  { id: 'layer_5', name: 'Layer V — Internal Pyramidal', yMin: -1.55, yMax: -0.1, color: '#fb923c', accentHex: 0xfb923c },
  { id: 'layer_6', name: 'Layer VI — Multiform', yMin: -2.65, yMax: -1.55, color: '#38bdf8', accentHex: 0x38bdf8 },
];

interface LayerVisual {
  def: LayerDef;
  hitMesh: THREE.Mesh;
  slabMat: THREE.MeshBasicMaterial;
  rimMat: THREE.LineBasicMaterial;
  planeMat: THREE.MeshBasicMaterial;
  flash: number;
}

interface PulseParticle {
  curve: THREE.CatmullRomCurve3;
  speed: number;
  phase: number;
  color: THREE.Color;
  size: number;
  layerTrigger?: string;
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

function buildPyramidalSomaGeometry(): THREE.BufferGeometry {
  // Teardrop / pyramidal soma pointing upward (+Y)
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.11),
    new THREE.Vector2(0.075, -0.095),
    new THREE.Vector2(0.095, -0.03),
    new THREE.Vector2(0.068, 0.05),
    new THREE.Vector2(0.032, 0.11),
    new THREE.Vector2(0.0, 0.145),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.computeVertexNormals();
  return geo;
}

function buildBiconcaveRBCGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.012),
    new THREE.Vector2(0.03, 0.015),
    new THREE.Vector2(0.058, 0.028),
    new THREE.Vector2(0.076, 0.018),
    new THREE.Vector2(0.079, 0.0),
    new THREE.Vector2(0.076, -0.018),
    new THREE.Vector2(0.058, -0.028),
    new THREE.Vector2(0.03, -0.015),
    new THREE.Vector2(0.0, -0.012),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.computeVertexNormals();
  return geo;
}

export class CorticalColumnScene implements SceneController {
  public readonly group = new THREE.Group();

  private readonly pickables: THREE.Object3D[] = [];
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly fadeEntries: FadeEntry[] = [];
  private readonly layerVisuals = new Map<string, LayerVisual>();

  private readonly pulseParticles: PulseParticle[] = [];
  private pulseMesh!: THREE.InstancedMesh;
  private rbcMesh!: THREE.InstancedMesh;
  private rbcCurve!: THREE.CatmullRomCurve3;
  private readonly rbcCount = 24;

  private beaconRingOuter!: THREE.Mesh;
  private beaconRingInner!: THREE.Mesh;
  private heroSomaMat!: THREE.MeshPhysicalMaterial;
  private fadeAlpha = 1;

  private readonly dummy = new THREE.Object3D();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpTan = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color();
  private readonly upVec = new THREE.Vector3(0, 1, 0);

  private readonly glassUniforms = {
    uFade: { value: 1.0 },
    uTime: { value: 0.0 },
    uColor: { value: new THREE.Color(0x6fb4ff) },
  };

  constructor() {
    this.group.name = 'CorticalColumnScene';
    const rand = createSeededRandom(42071);

    this.buildTissueVolumeAndLayers();
    this.buildHeroL5PyramidalNeuron();
    this.buildCellPopulations(rand);
    this.buildMicroCapillaryAndAstrocytes(rand);
    this.buildWhiteMatterAndThalamocorticalAfferents(rand);
    this.buildMicrocircuitPulses(rand);
  }

  private registerMat<T extends THREE.Material>(mat: T, baseOpacity: number): T {
    this.disposables.push(mat);
    this.fadeEntries.push({ mat, baseOpacity });
    return mat;
  }

  private registerGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.disposables.push(geo);
    return geo;
  }

  private buildTissueVolumeAndLayers(): void {
    // Translucent glass prism volume enclosing the 6-layer minicolumn
    const boxGeo = this.registerGeo(new THREE.BoxGeometry(COLUMN_W, COLUMN_H, COLUMN_D));
    const glassShader = new THREE.ShaderMaterial({
      uniforms: this.glassUniforms,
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
        uniform float uFade;
        uniform float uTime;
        uniform vec3 uColor;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
          float fresnel = pow(1.0 - ndv, 2.6);
          float hGrad = smoothstep(-3.6, 3.6, vLocalPos.y);
          vec3 tint = mix(vec3(0.08, 0.14, 0.28), uColor, hGrad * 0.6 + 0.15);
          float shimmer = 0.92 + 0.08 * sin(vLocalPos.y * 5.0 - uTime * 0.8);
          float alpha = (0.045 + 0.19 * fresnel) * shimmer * uFade;
          gl_FragColor = vec4(tint * (0.75 + 0.85 * fresnel), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    this.disposables.push(glassShader);
    this.fadeEntries.push({ mat: glassShader, baseOpacity: 1, isShader: true });

    const volumeMesh = new THREE.Mesh(boxGeo, glassShader);
    volumeMesh.renderOrder = 2;
    this.group.add(volumeMesh);

    // Delicate architectural wireframe outline of the column
    const edgeGeo = this.registerGeo(new THREE.EdgesGeometry(boxGeo));
    const edgeMat = this.registerMat(
      new THREE.LineBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      }),
      0.22,
    );
    this.group.add(new THREE.LineSegments(edgeGeo, edgeMat));

    // White matter subcortical floor slab (-3.6 to -2.65)
    const wmGeo = this.registerGeo(new THREE.BoxGeometry(COLUMN_W - 0.06, 0.92, COLUMN_D - 0.06));
    const wmMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x1e2b45,
        emissive: 0x0c223f,
        emissiveIntensity: 0.55,
        roughness: 0.55,
        metalness: 0.05,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
      0.34,
    );
    const wmMesh = new THREE.Mesh(wmGeo, wmMat);
    wmMesh.position.y = -3.125;
    this.group.add(wmMesh);

    // Pial top cap luminous film
    const piaGeo = this.registerGeo(new THREE.PlaneGeometry(COLUMN_W - 0.04, COLUMN_D - 0.04));
    const piaMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      0.14,
    );
    const piaMesh = new THREE.Mesh(piaGeo, piaMat);
    piaMesh.rotation.x = -Math.PI / 2;
    piaMesh.position.y = 3.59;
    this.group.add(piaMesh);

    // Clickable layers I-VI with subtle separator planes + highlight rims
    const sepGeo = this.registerGeo(new THREE.PlaneGeometry(COLUMN_W - 0.06, COLUMN_D - 0.06));
    for (const def of LAYER_DEFS) {
      const h = def.yMax - def.yMin;
      const yMid = (def.yMin + def.yMax) * 0.5;

      // Invisible/tinted clickable volumetric slab
      const slabGeo = this.registerGeo(new THREE.BoxGeometry(COLUMN_W, h - 0.02, COLUMN_D));
      const slabMat = this.registerMat(
        new THREE.MeshBasicMaterial({
          color: def.accentHex,
          transparent: true,
          opacity: 0.02,
          depthWrite: false,
        }),
        0.02,
      );
      const hitMesh = new THREE.Mesh(slabGeo, slabMat);
      hitMesh.position.y = yMid;
      hitMesh.userData.structureId = def.id;
      this.group.add(hitMesh);
      this.pickables.push(hitMesh);

      // Horizontal shimmering plane at bottom boundary of layer
      const planeMat = this.registerMat(
        new THREE.MeshBasicMaterial({
          color: def.accentHex,
          transparent: true,
          opacity: 0.11,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
        0.11,
      );
      const sepPlane = new THREE.Mesh(sepGeo, planeMat);
      sepPlane.rotation.x = -Math.PI / 2;
      sepPlane.position.y = def.yMin;
      this.group.add(sepPlane);

      // Layer boundary perimeter rectangle
      const halfW = COLUMN_W * 0.5;
      const halfD = COLUMN_D * 0.5;
      const rimPts = [
        new THREE.Vector3(-halfW, def.yMin, -halfD),
        new THREE.Vector3(halfW, def.yMin, -halfD),
        new THREE.Vector3(halfW, def.yMin, halfD),
        new THREE.Vector3(-halfW, def.yMin, halfD),
        new THREE.Vector3(-halfW, def.yMin, -halfD),
      ];
      const rimGeo = this.registerGeo(new THREE.BufferGeometry().setFromPoints(rimPts));
      const rimMat = this.registerMat(
        new THREE.LineBasicMaterial({
          color: def.accentHex,
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
        }),
        0.36,
      );
      this.group.add(new THREE.Line(rimGeo, rimMat));

      this.layerVisuals.set(def.id, {
        def,
        hitMesh,
        slabMat,
        rimMat,
        planeMat,
        flash: 0,
      });
    }
  }

  private buildHeroL5PyramidalNeuron(): void {
    const heroGroup = new THREE.Group();
    heroGroup.position.copy(HERO_POS);

    // Sculpted glowing giant L5 pyramidal soma
    const somaGeo = this.registerGeo(buildPyramidalSomaGeometry());
    this.heroSomaMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffedd5,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.05,
        roughness: 0.18,
        metalness: 0.1,
        clearcoat: 1.0,
        clearcoatRoughness: 0.12,
        transparent: true,
        opacity: 0.96,
      }),
      0.96,
    );
    const heroSoma = new THREE.Mesh(somaGeo, this.heroSomaMat);
    heroSoma.scale.set(2.35, 2.55, 2.35);
    heroSoma.userData.structureId = 'layer_5';
    heroGroup.add(heroSoma);
    this.pickables.push(heroSoma);

    const processMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xd97706,
        emissiveIntensity: 0.72,
        roughness: 0.3,
        transparent: true,
        opacity: 0.94,
      }),
      0.94,
    );

    // Tall apical dendrite climbing cleanly from L5 (-1.2) all the way up to Layer I (+3.45)
    const apicalCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.25, 0),
      new THREE.Vector3(0.05, 1.35, -0.06),
      new THREE.Vector3(-0.08, 2.65, 0.08),
      new THREE.Vector3(0.02, 3.85, -0.03),
      new THREE.Vector3(0.0, 4.45, 0.0),
    ]);
    heroGroup.add(
      new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(apicalCurve, 28, 0.042, 8, false)), processMat),
    );

    // Lush Layer I apical tuft branches
    const tuftAngles = [0.2, 1.3, 2.4, 3.7, 4.8, 5.7];
    for (let i = 0; i < tuftAngles.length; i++) {
      const a = tuftAngles[i];
      const r = 0.75 + (i % 2) * 0.35;
      const tuftCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 4.05 + (i % 2) * 0.15, 0),
        new THREE.Vector3(Math.cos(a) * r * 0.55, 4.48, Math.sin(a) * r * 0.55),
        new THREE.Vector3(Math.cos(a) * r, 4.65 + (i % 3) * 0.07, Math.sin(a) * r),
      ]);
      heroGroup.add(
        new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(tuftCurve, 12, 0.018, 6, false)), processMat),
      );
    }

    // Oblique apical collaterals in L3/L4
    const obliqueHeights = [1.4, 1.9, 2.4, 2.9];
    obliqueHeights.forEach((h, i) => {
      const a = i * 1.6 + 0.5;
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, h, 0),
        new THREE.Vector3(Math.cos(a) * 0.42, h + 0.18, Math.sin(a) * 0.42),
        new THREE.Vector3(Math.cos(a) * 0.82, h + 0.34, Math.sin(a) * 0.82),
      ]);
      heroGroup.add(
        new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(c, 10, 0.016, 6, false)), processMat),
      );
    });

    // Spreading basal dendrite skirt
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.25;
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 0.14, -0.14, Math.sin(a) * 0.14),
        new THREE.Vector3(Math.cos(a) * 0.52, -0.35, Math.sin(a) * 0.52),
        new THREE.Vector3(Math.cos(a) * 0.96, -0.58 - (i % 2) * 0.12, Math.sin(a) * 0.96),
      ]);
      heroGroup.add(
        new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(c, 10, 0.021, 6, false)), processMat),
      );
    }

    // Descending axon plunging into subcortical white matter
    const axonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.24, 0),
      new THREE.Vector3(0.08, -1.05, -0.05),
      new THREE.Vector3(0.24, -1.9, 0.08),
      new THREE.Vector3(0.45, -2.35, 0.18),
    ]);
    const axonMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x67e8f9,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.78,
        roughness: 0.3,
        transparent: true,
        opacity: 0.92,
      }),
      0.92,
    );
    heroGroup.add(
      new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(axonCurve, 18, 0.024, 7, false)), axonMat),
    );

    // Subtle concentric dive-beacon rings orbiting the hero L5 neuron
    const outerRingGeo = this.registerGeo(new THREE.TorusGeometry(0.62, 0.014, 8, 48));
    const outerRingMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.65,
    );
    this.beaconRingOuter = new THREE.Mesh(outerRingGeo, outerRingMat);
    this.beaconRingOuter.rotation.x = Math.PI / 2;
    heroGroup.add(this.beaconRingOuter);

    const innerRingGeo = this.registerGeo(new THREE.TorusGeometry(0.42, 0.011, 8, 40));
    const innerRingMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.55,
    );
    this.beaconRingInner = new THREE.Mesh(innerRingGeo, innerRingMat);
    this.beaconRingInner.rotation.x = Math.PI / 2 - 0.35;
    heroGroup.add(this.beaconRingInner);

    this.group.add(heroGroup);
  }

  private buildCellPopulations(rand: () => number): void {
    const halfSpan = 2.02;

    // --- 1. Pyramidal Neurons (Layers II, III, V, VI) ---
    const pyrPlacements: Array<{ x: number; y: number; z: number; scale: number; topY: number; color: number }> = [];
    const layerSpecs = [
      { count: 32, yMin: 2.12, yMax: 2.76, scale: 0.72, topY: 3.38, color: 0xa5b4fc },
      { count: 34, yMin: 0.9, yMax: 1.96, scale: 0.92, topY: 3.45, color: 0xc4b5fd },
      { count: 22, yMin: -1.42, yMax: -0.22, scale: 1.25, topY: 3.46, color: 0xfdba74 },
      { count: 20, yMin: -2.52, yMax: -1.68, scale: 0.85, topY: 0.55, color: 0x7dd3fc },
    ];

    for (const spec of layerSpecs) {
      for (let i = 0; i < spec.count; i++) {
        let x = (rand() - 0.5) * 2 * halfSpan;
        let z = (rand() - 0.5) * 2 * halfSpan;
        const y = spec.yMin + rand() * (spec.yMax - spec.yMin);
        // Keep central hero L5 neuron clear for silhouette clarity
        if (Math.hypot(x - HERO_POS.x, z - HERO_POS.z) < 0.72 && Math.abs(y - HERO_POS.y) < 0.95) {
          x += x >= 0 ? 0.85 : -0.85;
          z += z >= 0 ? 0.45 : -0.45;
        }
        pyrPlacements.push({ x, y, z, scale: spec.scale * (0.88 + rand() * 0.28), topY: spec.topY - rand() * 0.25, color: spec.color });
      }
    }

    const pyrSomaGeo = this.registerGeo(buildPyramidalSomaGeometry());
    const pyrMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x3b2f63,
        emissiveIntensity: 0.45,
        roughness: 0.32,
        metalness: 0.1,
        transparent: true,
        opacity: 0.9,
      }),
      0.9,
    );
    const pyrSomas = new THREE.InstancedMesh(pyrSomaGeo, pyrMat, pyrPlacements.length);
    pyrSomas.instanceMatrix.setUsage(THREE.StaticDrawUsage);

    const shaftGeo = this.registerGeo(new THREE.CylinderGeometry(0.008, 0.02, 1, 5));
    const shaftMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
      0.34,
    );
    const pyrShafts = new THREE.InstancedMesh(shaftGeo, shaftMat, pyrPlacements.length);

    // Subtle basal dendrite arms (2 cross legs per pyramid = 216 instanced twigs)
    const twigGeo = this.registerGeo(new THREE.CylinderGeometry(0.006, 0.011, 0.42, 4));
    const pyrTwigs = new THREE.InstancedMesh(twigGeo, shaftMat, pyrPlacements.length * 2);

    pyrPlacements.forEach((p, idx) => {
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      this.dummy.scale.setScalar(p.scale);
      this.dummy.updateMatrix();
      pyrSomas.setMatrixAt(idx, this.dummy.matrix);
      this.tmpColor.setHex(p.color);
      pyrSomas.setColorAt(idx, this.tmpColor);

      const len = Math.max(0.25, p.topY - p.y);
      this.dummy.position.set(p.x, p.y + len * 0.5, p.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(p.scale * 0.85, len, p.scale * 0.85);
      this.dummy.updateMatrix();
      pyrShafts.setMatrixAt(idx, this.dummy.matrix);
      pyrShafts.setColorAt(idx, this.tmpColor);

      for (let t = 0; t < 2; t++) {
        const ang = rand() * Math.PI * 2;
        this.dummy.position.set(
          p.x + Math.cos(ang) * 0.14 * p.scale,
          p.y - 0.11 * p.scale,
          p.z + Math.sin(ang) * 0.14 * p.scale,
        );
        this.dummy.rotation.set(Math.sin(ang) * 0.95, ang, -Math.cos(ang) * 0.95);
        this.dummy.scale.setScalar(p.scale);
        this.dummy.updateMatrix();
        pyrTwigs.setMatrixAt(idx * 2 + t, this.dummy.matrix);
        pyrTwigs.setColorAt(idx * 2 + t, this.tmpColor);
      }
    });
    pyrSomas.instanceMatrix.needsUpdate = true;
    pyrShafts.instanceMatrix.needsUpdate = true;
    pyrTwigs.instanceMatrix.needsUpdate = true;
    if (pyrSomas.instanceColor) pyrSomas.instanceColor.needsUpdate = true;
    if (pyrShafts.instanceColor) pyrShafts.instanceColor.needsUpdate = true;
    if (pyrTwigs.instanceColor) pyrTwigs.instanceColor.needsUpdate = true;
    this.group.add(pyrSomas, pyrShafts, pyrTwigs);

    // --- 2. Layer IV Spiny Stellate Cells (~36 warm golden spheres) ---
    const stellateCount = 36;
    const stellateGeo = this.registerGeo(new THREE.IcosahedronGeometry(0.068, 1));
    const stellateMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.72,
        roughness: 0.25,
        transparent: true,
        opacity: 0.92,
      }),
      0.92,
    );
    const stellates = new THREE.InstancedMesh(stellateGeo, stellateMat, stellateCount);
    for (let i = 0; i < stellateCount; i++) {
      this.dummy.position.set(
        (rand() - 0.5) * 2 * halfSpan,
        -0.02 + rand() * 0.74,
        (rand() - 0.5) * 2 * halfSpan,
      );
      this.dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      this.dummy.scale.setScalar(0.8 + rand() * 0.5);
      this.dummy.updateMatrix();
      stellates.setMatrixAt(i, this.dummy.matrix);
    }
    stellates.instanceMatrix.needsUpdate = true;
    this.group.add(stellates);

    // --- 3. GABAergic Basket / Chandelier Interneurons (~26 cyan-violet glowing cells) ---
    const interCount = 26;
    const interGeo = this.registerGeo(new THREE.OctahedronGeometry(0.072, 1));
    const interMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x67e8f9,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.95,
        roughness: 0.22,
        transparent: true,
        opacity: 0.92,
      }),
      0.92,
    );
    const interneurons = new THREE.InstancedMesh(interGeo, interMat, interCount);
    for (let i = 0; i < interCount; i++) {
      this.dummy.position.set(
        (rand() - 0.5) * 2 * halfSpan,
        -2.2 + rand() * 5.05,
        (rand() - 0.5) * 2 * halfSpan,
      );
      this.dummy.rotation.set(rand() * 2, rand() * 2, 0);
      this.dummy.scale.setScalar(0.75 + rand() * 0.48);
      this.dummy.updateMatrix();
      interneurons.setMatrixAt(i, this.dummy.matrix);
    }
    interneurons.instanceMatrix.needsUpdate = true;
    this.group.add(interneurons);

    // --- 4. Oligodendrocytes in Layer VI & White Matter (10 slate-cyan cells) ---
    const oligoCount = 10;
    const oligoGeo = this.registerGeo(new THREE.SphereGeometry(0.088, 12, 10));
    const oligoMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xa5f3fc,
        emissive: 0x0284c7,
        emissiveIntensity: 0.65,
        roughness: 0.35,
        transparent: true,
        opacity: 0.9,
      }),
      0.9,
    );
    const oligos = new THREE.InstancedMesh(oligoGeo, oligoMat, oligoCount);
    for (let i = 0; i < oligoCount; i++) {
      this.dummy.position.set(
        (rand() - 0.5) * 2 * (halfSpan - 0.2),
        -3.35 + rand() * 1.45,
        (rand() - 0.5) * 2 * (halfSpan - 0.2),
      );
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(0.85 + rand() * 0.35);
      this.dummy.updateMatrix();
      oligos.setMatrixAt(i, this.dummy.matrix);
    }
    oligos.instanceMatrix.needsUpdate = true;
    this.group.add(oligos);
  }

  private buildMicroCapillaryAndAstrocytes(rand: () => number): void {
    // Graceful translucent cortical micro-capillary winding diagonally from pia to WM
    this.rbcCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.85, 3.65, -0.95),
      new THREE.Vector3(-1.55, 2.35, -0.4),
      new THREE.Vector3(-1.18, 0.85, 0.48),
      new THREE.Vector3(-1.35, -0.85, 0.72),
      new THREE.Vector3(-1.7, -2.35, 0.15),
      new THREE.Vector3(-1.82, -3.55, -0.25),
    ]);
    const capGeo = this.registerGeo(new THREE.TubeGeometry(this.rbcCurve, 44, 0.145, 14, false));
    const capMat = this.registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xfca5a5,
        emissive: 0x7f1d1d,
        emissiveIntensity: 0.35,
        roughness: 0.18,
        transmission: 0.0,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
      0.28,
    );
    this.group.add(new THREE.Mesh(capGeo, capMat));

    // Drifting crimson red blood cells inside the capillary lumen
    const rbcGeo = this.registerGeo(buildBiconcaveRBCGeometry());
    const rbcMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0x991b1b,
        emissiveIntensity: 0.6,
        roughness: 0.35,
        transparent: true,
        opacity: 0.94,
      }),
      0.94,
    );
    this.rbcMesh = new THREE.InstancedMesh(rbcGeo, rbcMat, this.rbcCount);
    this.group.add(this.rbcMesh);

    // Star-shaped Astrocytes with endfeet hugging the micro-capillary
    const astroMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x5eead4,
        emissive: 0x0f766e,
        emissiveIntensity: 0.78,
        roughness: 0.28,
        transparent: true,
        opacity: 0.92,
      }),
      0.92,
    );
    const astroSomaGeo = this.registerGeo(new THREE.IcosahedronGeometry(0.085, 1));
    const capSamples = [0.16, 0.32, 0.48, 0.65, 0.8];
    capSamples.forEach((u, i) => {
      const capPt = this.rbcCurve.getPointAt(u);
      const offsetAng = i * 1.45 + 0.4;
      const somaPos = new THREE.Vector3(
        capPt.x + Math.cos(offsetAng) * 0.48,
        capPt.y + (rand() - 0.5) * 0.18,
        capPt.z + Math.sin(offsetAng) * 0.48,
      );
      const soma = new THREE.Mesh(astroSomaGeo, astroMat);
      soma.position.copy(somaPos);
      this.group.add(soma);

      // Endfoot arm grasping capillary wall
      const footMid = somaPos.clone().lerp(capPt, 0.5).add(new THREE.Vector3(0, 0.08, 0));
      const footCurve = new THREE.CatmullRomCurve3([somaPos, footMid, capPt]);
      this.group.add(
        new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(footCurve, 8, 0.018, 6, false)), astroMat),
      );
      // 4 stellate radiating branches
      for (let b = 0; b < 4; b++) {
        const ang = offsetAng + Math.PI * 0.5 + b * 1.3;
        const tip = somaPos.clone().add(
          new THREE.Vector3(Math.cos(ang) * 0.34, (b % 2 === 0 ? 1 : -1) * 0.2, Math.sin(ang) * 0.34),
        );
        const bc = new THREE.CatmullRomCurve3([somaPos, somaPos.clone().lerp(tip, 0.55), tip]);
        this.group.add(
          new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(bc, 6, 0.011, 5, false)), astroMat),
        );
      }
    });
  }

  private buildWhiteMatterAndThalamocorticalAfferents(rand: () => number): void {
    // Translucent descending myelinated axon bundle ribbons in WM
    const wmFiberMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      }),
      0.22,
    );
    for (let i = 0; i < 16; i++) {
      const x0 = (rand() - 0.5) * 4.0;
      const z0 = (rand() - 0.5) * 4.0;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x0, -2.1 - rand() * 0.3, z0),
        new THREE.Vector3(x0 * 0.9, -2.95, z0 * 0.9 + (rand() - 0.5) * 0.4),
        new THREE.Vector3(x0 * 0.72, -3.55, z0 * 0.72 + (rand() - 0.5) * 0.6),
      ]);
      this.group.add(
        new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(curve, 12, 0.015, 5, false)), wmFiberMat),
      );
    }

    // Golden ascending thalamocortical afferent fibers terminating in Layer IV
    const tcMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xfcd34d,
        emissive: 0xd97706,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
      0.75,
    );
    const tcTargets = [
      new THREE.Vector3(1.15, 0.38, 0.85),
      new THREE.Vector3(1.35, 0.25, -0.75),
      new THREE.Vector3(-0.35, 0.42, 1.25),
      new THREE.Vector3(0.45, 0.35, -1.2),
    ];
    for (const target of tcTargets) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(target.x * 1.15, -3.55, target.z * 1.15),
        new THREE.Vector3(target.x * 0.9, -1.8, target.z * 0.95),
        new THREE.Vector3(target.x * 1.05, -0.35, target.z * 0.85),
        target,
      ]);
      this.group.add(
        new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(curve, 24, 0.022, 6, false)), tcMat),
      );
    }
  }

  private buildMicrocircuitPulses(rand: () => number): void {
    const gold = new THREE.Color(0xfbbf24);
    const violet = new THREE.Color(0xc084fc);
    const peach = new THREE.Color(0xfb923c);
    const cyan = new THREE.Color(0x22d3ee);

    // 1. Thalamocortical golden pulses entering WM -> Layer IV
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const r = 0.8 + rand() * 0.9;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x * 1.05, -3.5, z * 1.05),
        new THREE.Vector3(x * 0.9, -1.6, z * 0.9),
        new THREE.Vector3(x, 0.35 + rand() * 0.25, z),
      ]);
      this.pulseParticles.push({
        curve,
        speed: 0.32 + rand() * 0.14,
        phase: (i / 12) * 0.9,
        color: gold,
        size: 0.075,
        layerTrigger: 'layer_4',
      });
    }

    // 2. Ascending Layer IV -> Layers II/III excitatory feed
    for (let i = 0; i < 10; i++) {
      const x = (rand() - 0.5) * 3.0;
      const z = (rand() - 0.5) * 3.0;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x, 0.25, z),
        new THREE.Vector3(x * 0.92, 1.35, z * 0.92),
        new THREE.Vector3(x * 0.85, 2.55, z * 0.85),
      ]);
      this.pulseParticles.push({
        curve,
        speed: 0.38 + rand() * 0.12,
        phase: 0.22 + (i / 10) * 0.85,
        color: violet,
        size: 0.068,
        layerTrigger: 'layer_3',
      });
    }

    // 3. Descending Layer II/III -> Layer V -> White Matter output cascade
    for (let i = 0; i < 10; i++) {
      const nearHero = i < 3;
      const x = nearHero ? 0.02 * (i - 1) : (rand() - 0.5) * 2.9;
      const z = nearHero ? 0.02 * (i - 1) : (rand() - 0.5) * 2.9;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x, 2.35, z),
        new THREE.Vector3(x, 0.65, z),
        new THREE.Vector3(x, -1.18, z),
        new THREE.Vector3(x + 0.35, -3.5, z + 0.15),
      ]);
      this.pulseParticles.push({
        curve,
        speed: 0.28 + rand() * 0.12,
        phase: 0.5 + (i / 10) * 0.9,
        color: peach,
        size: nearHero ? 0.095 : 0.072,
        layerTrigger: 'layer_5',
      });
    }

    // 4. Lateral GABAergic cyan inhibitory flashes across L2/3 & L5
    const inhibYs = [2.35, 1.35, -0.75, -1.25];
    for (let i = 0; i < 10; i++) {
      const y = inhibYs[i % inhibYs.length] + (rand() - 0.5) * 0.22;
      const a0 = rand() * Math.PI * 2;
      const a1 = a0 + 1.8 + rand() * 0.9;
      const r = 0.65 + rand() * 1.1;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a0) * r, y, Math.sin(a0) * r),
        new THREE.Vector3(Math.cos((a0 + a1) * 0.5) * r * 0.45, y + 0.08, Math.sin((a0 + a1) * 0.5) * r * 0.45),
        new THREE.Vector3(Math.cos(a1) * r, y, Math.sin(a1) * r),
      ]);
      this.pulseParticles.push({
        curve,
        speed: 0.46 + rand() * 0.18,
        phase: rand(),
        color: cyan,
        size: 0.062,
      });
    }

    const pulseGeo = this.registerGeo(new THREE.SphereGeometry(1, 10, 8));
    const pulseMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.95,
    );
    this.pulseMesh = new THREE.InstancedMesh(pulseGeo, pulseMat, this.pulseParticles.length);
    this.pulseParticles.forEach((p, idx) => {
      this.pulseMesh.setColorAt(idx, p.color);
    });
    if (this.pulseMesh.instanceColor) this.pulseMesh.instanceColor.needsUpdate = true;
    this.group.add(this.pulseMesh);
  }

  public update(dt: number, elapsed: number, state: BrainAppState): void {
    const clampedDt = Math.max(0, Math.min(0.05, dt));
    this.glassUniforms.uTime.value = elapsed;

    // Gentle beacon animation on central L5 hero pyramidal cell
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.6);
    this.beaconRingOuter.scale.setScalar(1.0 + 0.12 * pulse);
    this.beaconRingOuter.rotation.z = elapsed * 0.35;
    this.beaconRingInner.rotation.z = -elapsed * 0.55;
    this.heroSomaMat.emissiveIntensity = 0.85 + 0.45 * pulse;

    // Animate drifting red blood cells inside the cortical micro-capillary
    for (let i = 0; i < this.rbcCount; i++) {
      const u = (i / this.rbcCount + elapsed * 0.095) % 1.0;
      this.rbcCurve.getPointAt(u, this.tmpPos);
      this.rbcCurve.getTangentAt(u, this.tmpTan);
      this.dummy.position.copy(this.tmpPos);
      this.dummy.quaternion.setFromUnitVectors(this.upVec, this.tmpTan);
      this.dummy.rotateX(elapsed * 0.8 + i * 0.5);
      this.dummy.scale.setScalar(1.0);
      this.dummy.updateMatrix();
      this.rbcMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.rbcMesh.instanceMatrix.needsUpdate = true;

    // Decay layer microcircuit flash
    for (const lv of this.layerVisuals.values()) {
      lv.flash = Math.max(0, lv.flash - clampedDt * 1.9);
    }

    // Animate traveling laminar microcircuit impulses
    for (let i = 0; i < this.pulseParticles.length; i++) {
      const p = this.pulseParticles[i];
      const prevU = (p.phase + Math.max(0, elapsed - clampedDt) * p.speed) % 1.0;
      const u = (p.phase + elapsed * p.speed) % 1.0;
      p.curve.getPointAt(u, this.tmpPos);

      if (p.layerTrigger && prevU < 0.88 && u >= 0.88) {
        const lv = this.layerVisuals.get(p.layerTrigger);
        if (lv) lv.flash = Math.min(1.0, lv.flash + 0.25);
      }

      const env = Math.sin(u * Math.PI);
      const scale = p.size * (0.45 + 0.9 * env);
      this.dummy.position.copy(this.tmpPos);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.pulseMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.pulseMesh.instanceMatrix.needsUpdate = true;

    // Layer hover & selection highlights
    for (const [id, lv] of this.layerVisuals.entries()) {
      const isSelected = state.selectedStructureId === id;
      const isHovered = state.hoveredStructureId === id;
      const slabTarget = isSelected ? 0.16 : isHovered ? 0.1 : 0.018 + lv.flash * 0.05;
      const rimTarget = isSelected ? 0.95 : isHovered ? 0.72 : 0.32 + lv.flash * 0.25;
      const planeTarget = isSelected ? 0.34 : isHovered ? 0.22 : 0.1 + lv.flash * 0.12;

      lv.slabMat.opacity = slabTarget * this.fadeAlpha;
      lv.rimMat.opacity = rimTarget * this.fadeAlpha;
      lv.planeMat.opacity = planeTarget * this.fadeAlpha;
    }
  }

  public setFade(alpha: number): void {
    this.fadeAlpha = Math.max(0, Math.min(1, alpha));
    this.group.visible = this.fadeAlpha > 0.004;
    this.glassUniforms.uFade.value = this.fadeAlpha;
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

  public getDiveTarget(): DiveTarget {
    return {
      position: HERO_POS.clone(),
      normal: new THREE.Vector3(0, 0, 1),
    };
  }

  public getLabelAnchors(_state: BrainAppState): LabelAnchor[] {
    const anchors: LabelAnchor[] = LAYER_DEFS.map((def) => ({
      id: def.id,
      name: def.name,
      position: new THREE.Vector3(COLUMN_W * 0.54, (def.yMin + def.yMax) * 0.5, 0),
      category: 'layer',
    }));
    anchors.push({
      id: 'layer_5',
      name: 'Hero L5 Pyramidal Cell',
      position: new THREE.Vector3(0, -1.2, 0.72),
      category: 'neuron',
    });
    return anchors;
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }
}
