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
  depthUm: string;
}

const COLUMN_RADIUS = 2.48;
const HERO_POS = new THREE.Vector3(0, -1.2, 0);

const LAYER_DEFS: readonly LayerDef[] = [
  { id: 'layer_1', name: 'Layer I — Molecular', yMin: 2.85, yMax: 3.6, color: '#93c5fd', accentHex: 0x7dd3fc, depthUm: '250 µm' },
  { id: 'layer_2', name: 'Layer II — External Granular', yMin: 2.05, yMax: 2.85, color: '#818cf8', accentHex: 0x818cf8, depthUm: '550 µm' },
  { id: 'layer_3', name: 'Layer III — External Pyramidal', yMin: 0.8, yMax: 2.05, color: '#c084fc', accentHex: 0xc084fc, depthUm: '1050 µm' },
  { id: 'layer_4', name: 'Layer IV — Internal Granular', yMin: -0.1, yMax: 0.8, color: '#fbbf24', accentHex: 0xfbbf24, depthUm: '1400 µm' },
  { id: 'layer_5', name: 'Layer V — Internal Pyramidal', yMin: -1.55, yMax: -0.1, color: '#fb7185', accentHex: 0xfb7185, depthUm: '1950 µm' },
  { id: 'layer_6', name: 'Layer VI — Multiform', yMin: -2.65, yMax: -1.55, color: '#2dd4bf', accentHex: 0x2dd4bf, depthUm: '2400 µm' },
];

interface LayerVisual {
  def: LayerDef;
  hitMesh: THREE.Mesh;
  slabMat: THREE.MeshBasicMaterial;
  sheetUniforms: {
    uTime: { value: number };
    uFade: { value: number };
    uHighlight: { value: number };
    uColor: { value: THREE.Color };
  };
  flash: number;
}

interface CometPulse {
  curve: THREE.CatmullRomCurve3;
  speed: number;
  phase: number;
  color: THREE.Color;
  length: number;
  radius: number;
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
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.12),
    new THREE.Vector2(0.072, -0.1),
    new THREE.Vector2(0.098, -0.032),
    new THREE.Vector2(0.07, 0.048),
    new THREE.Vector2(0.03, 0.115),
    new THREE.Vector2(0.0, 0.155),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.computeVertexNormals();
  return geo;
}

function buildBiconcaveRBCGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.011),
    new THREE.Vector2(0.03, 0.014),
    new THREE.Vector2(0.056, 0.026),
    new THREE.Vector2(0.074, 0.017),
    new THREE.Vector2(0.078, 0.0),
    new THREE.Vector2(0.074, -0.017),
    new THREE.Vector2(0.056, -0.026),
    new THREE.Vector2(0.03, -0.014),
    new THREE.Vector2(0.0, -0.011),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.computeVertexNormals();
  return geo;
}

function buildCometGeometry(): THREE.BufferGeometry {
  // Teardrop comet pointing along +Y (bright head at +0.5, fading tail at -0.5)
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.5),
    new THREE.Vector2(0.012, -0.35),
    new THREE.Vector2(0.032, -0.1),
    new THREE.Vector2(0.062, 0.16),
    new THREE.Vector2(0.078, 0.34),
    new THREE.Vector2(0.052, 0.455),
    new THREE.Vector2(0.0, 0.5),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Append a curved tapered ribbon-tube into flat arrays for efficient single-draw-call rendering
 * of 100+ gracefully arching organic dendrites and forked willow canopy tufts.
 */
function appendTaperedSpline(
  positions: number[],
  normals: number[],
  colors: number[],
  indices: number[],
  curve: THREE.CatmullRomCurve3,
  rStart: number,
  rEnd: number,
  cStart: THREE.Color,
  cEnd: THREE.Color,
  tubularSegs: number,
  radialSegs = 5,
): void {
  const baseVert = positions.length / 3;
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const pt = new THREE.Vector3();
  const n = new THREE.Vector3();
  const col = new THREE.Color();

  for (let i = 0; i <= tubularSegs; i++) {
    const u = i / tubularSegs;
    curve.getPointAt(u, pt);
    const r = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(u, 0.8));
    col.lerpColors(cStart, cEnd, u);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j < radialSegs; j++) {
      const ang = (j / radialSegs) * Math.PI * 2;
      n.copy(N).multiplyScalar(Math.cos(ang)).addScaledVector(B, Math.sin(ang)).normalize();
      positions.push(pt.x + n.x * r, pt.y + n.y * r, pt.z + n.z * r);
      normals.push(n.x, n.y, n.z);
      colors.push(col.r, col.g, col.b);
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const jn = (j + 1) % radialSegs;
      const a = baseVert + i * radialSegs + j;
      const b = baseVert + (i + 1) * radialSegs + j;
      const c = baseVert + (i + 1) * radialSegs + jn;
      const d = baseVert + i * radialSegs + jn;
      indices.push(a, b, d, b, c, d);
    }
  }
}

export class CorticalColumnScene implements SceneController {
  public readonly group = new THREE.Group();

  private readonly pickables: THREE.Object3D[] = [];
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly fadeEntries: FadeEntry[] = [];
  private readonly layerVisuals = new Map<string, LayerVisual>();

  private readonly cometPulses: CometPulse[] = [];
  private cometMesh!: THREE.InstancedMesh;
  private rbcMesh!: THREE.InstancedMesh;
  private rbcCurve!: THREE.CatmullRomCurve3;
  private readonly rbcCount = 24;

  private beaconRingOuter!: THREE.Mesh;
  private beaconRingInner!: THREE.Mesh;
  private fadeAlpha = 1;

  private readonly dummy = new THREE.Object3D();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpTan = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color();
  private readonly upVec = new THREE.Vector3(0, 1, 0);

  private readonly sharedUniforms = {
    uFade: { value: 1.0 },
    uTime: { value: 0.0 },
  };
  private readonly heroSomaUniforms = {
    uFade: { value: 1.0 },
    uTime: { value: 0.0 },
    uPulse: { value: 0.0 },
  };

  constructor() {
    this.group.name = 'CorticalColumnScene';
    const rand = createSeededRandom(42071);

    this.buildLaserSheetStrata();
    this.buildHeroL5PyramidalNeuron();
    this.buildBrainbowCellPopulations(rand);
    this.buildMicroCapillaryAndAstrocytes(rand);
    this.buildWhiteMatterAndThalamocorticalAfferents(rand);
    this.buildSynapticPuncta(rand);
    this.buildCometMicrocircuitPulses(rand);
  }

  private registerMat<T extends THREE.Material>(mat: T, baseOpacity: number, isShader = false): T {
    this.disposables.push(mat);
    this.fadeEntries.push({ mat, baseOpacity, isShader });
    return mat;
  }

  private registerGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.disposables.push(geo);
    return geo;
  }

  private createConfocalSomaShader(fallbackHex: number, rimBoost = 1.15): THREE.ShaderMaterial {
    return this.registerMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uFade: this.sharedUniforms.uFade,
          uTime: this.sharedUniforms.uTime,
          uFallbackColor: { value: new THREE.Color(fallbackHex) },
          uRimBoost: { value: rimBoost },
        },
        vertexShader: /* glsl */ `
          varying vec3 vNormalW;
          varying vec3 vViewDir;
          varying vec3 vCol;
          varying vec3 vWorldPos;
          uniform vec3 uFallbackColor;
          void main() {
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
              vCol = uFallbackColor;
            #endif
            vWorldPos = wp.xyz;
            vViewDir = normalize(cameraPosition - wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uFade;
          uniform float uTime;
          uniform float uRimBoost;
          varying vec3 vNormalW;
          varying vec3 vViewDir;
          varying vec3 vCol;
          varying vec3 vWorldPos;
          void main() {
            float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
            float fresnel = pow(1.0 - ndv, 1.85);
            float shimmer = 0.88 + 0.12 * sin(uTime * 1.9 + vWorldPos.x * 2.5 + vWorldPos.y * 1.8);
            vec3 core = vCol * 0.18;
            vec3 rim = mix(vCol, vec3(1.0, 0.96, 0.90), 0.35) * uRimBoost;
            vec3 col = mix(core, rim, fresnel * 0.88 + 0.12) * shimmer;
            // Nucleus pinpoint inner bioluminescence
            col += vCol * pow(ndv, 3.8) * 0.45;
            float alpha = (0.34 + 0.58 * fresnel) * uFade;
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

  private buildLaserSheetStrata(): void {
    // Minimal vertical glass edge hairlines at the 4 outer corners only (no boxy cube!)
    const cornerPositions = [
      [-COLUMN_RADIUS, -COLUMN_RADIUS],
      [COLUMN_RADIUS, -COLUMN_RADIUS],
      [COLUMN_RADIUS, COLUMN_RADIUS],
      [-COLUMN_RADIUS, COLUMN_RADIUS],
    ];
    const spineMat = this.registerMat(
      new THREE.ShaderMaterial({
        uniforms: { uFade: this.sharedUniforms.uFade },
        vertexShader: /* glsl */ `
          varying float vY;
          void main() {
            vY = position.y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uFade;
          varying float vY;
          void main() {
            float fadeEnd = smoothstep(-3.65, -2.5, vY) * (1.0 - smoothstep(2.9, 3.7, vY));
            gl_FragColor = vec4(vec3(0.32, 0.62, 0.95), 0.24 * fadeEnd * uFade);
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
      1.0,
      true,
    );
    for (const [cx, cz] of cornerPositions) {
      const geo = this.registerGeo(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(cx, -3.62, cz),
          new THREE.Vector3(cx, 3.65, cz),
        ]),
      );
      this.group.add(new THREE.Line(geo, spineMat));
    }

    // Subtle 0 -> 2400 um caliper depth tick marks on front-right spine
    const tickPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const ty = THREE.MathUtils.lerp(3.6, -2.65, i / 12);
      const len = i % 2 === 0 ? 0.22 : 0.11;
      tickPts.push(new THREE.Vector3(COLUMN_RADIUS, ty, COLUMN_RADIUS));
      tickPts.push(new THREE.Vector3(COLUMN_RADIUS + len, ty, COLUMN_RADIUS));
    }
    const tickGeo = this.registerGeo(new THREE.BufferGeometry().setFromPoints(tickPts));
    const tickMat = this.registerMat(
      new THREE.LineBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
      0.34,
    );
    this.group.add(new THREE.LineSegments(tickGeo, tickMat));

    // Radial-fade gossamer confocal laser-sheet shader generator
    const sheetGeo = this.registerGeo(new THREE.PlaneGeometry(6.0, 6.0));
    const addLaserSheet = (
      y: number,
      accentHex: number,
    ): {
      uTime: { value: number };
      uFade: { value: number };
      uHighlight: { value: number };
      uColor: { value: THREE.Color };
    } => {
      const uniforms = {
        uTime: { value: 0 },
        uFade: { value: 1 },
        uHighlight: { value: 0 },
        uColor: { value: new THREE.Color(accentHex) },
      };
      const mat = this.registerMat(
        new THREE.ShaderMaterial({
          uniforms,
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
            uniform float uHighlight;
            uniform vec3 uColor;
            varying vec2 vUv;
            void main() {
              vec2 p = vUv * 2.0 - 1.0;
              float r = length(p);
              float radial = 1.0 - smoothstep(0.30, 0.96, r);
              float rings = 0.5 + 0.5 * sin(r * 22.0 - uTime * 1.15);
              float caustic = 0.65 + 0.35 * sin(p.x * 7.5 + uTime * 0.6) * cos(p.y * 6.5 - uTime * 0.45);
              float rim = smoothstep(0.72, 0.80, r) * (1.0 - smoothstep(0.80, 0.87, r));
              float alpha = (radial * (0.042 + 0.025 * rings * caustic) + rim * (0.14 + uHighlight * 0.35) + radial * uHighlight * 0.16) * uFade;
              vec3 col = uColor * (0.58 + 0.45 * caustic + uHighlight * 0.85);
              gl_FragColor = vec4(col, alpha);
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
      const plane = new THREE.Mesh(sheetGeo, mat);
      plane.rotation.x = -Math.PI / 2;
      plane.position.y = y;
      this.group.add(plane);
      return uniforms;
    };

    // Delicate pial surface laser veil
    addLaserSheet(3.6, 0x93c5fd);

    // Clickable layer volumes (invisible at rest so radial sheets dominate cleanly!)
    for (const def of LAYER_DEFS) {
      const h = def.yMax - def.yMin;
      const yMid = (def.yMin + def.yMax) * 0.5;
      const slabGeo = this.registerGeo(new THREE.BoxGeometry(4.6, h - 0.02, 4.6));
      const slabMat = this.registerMat(
        new THREE.MeshBasicMaterial({
          color: def.accentHex,
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
        }),
        0.0,
      );
      const hitMesh = new THREE.Mesh(slabGeo, slabMat);
      hitMesh.position.y = yMid;
      hitMesh.userData.structureId = def.id;
      this.group.add(hitMesh);
      this.pickables.push(hitMesh);

      const sheetUniforms = addLaserSheet(def.yMin, def.accentHex);

      this.layerVisuals.set(def.id, {
        def,
        hitMesh,
        slabMat,
        sheetUniforms,
        flash: 0,
      });
    }
  }

  private buildHeroL5PyramidalNeuron(): void {
    const heroGroup = new THREE.Group();
    heroGroup.position.copy(HERO_POS);

    // Radiant thin-film confocal hero L5 soma
    const somaMat = this.registerMat(
      new THREE.ShaderMaterial({
        uniforms: this.heroSomaUniforms,
        vertexShader: /* glsl */ `
          varying vec3 vNormalW;
          varying vec3 vViewDir;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vNormalW = normalize(mat3(modelMatrix) * normal);
            vViewDir = normalize(cameraPosition - wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uFade;
          uniform float uTime;
          uniform float uPulse;
          varying vec3 vNormalW;
          varying vec3 vViewDir;
          void main() {
            float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
            float fresnel = pow(1.0 - ndv, 1.75);
            vec3 gold = vec3(1.0, 0.72, 0.28);
            vec3 rose = vec3(0.95, 0.42, 0.48);
            vec3 core = vec3(0.42, 0.14, 0.08);
            vec3 col = mix(core, mix(gold, rose, fresnel * 0.45), 0.25 + fresnel * 0.85);
            col += vec3(1.0, 0.90, 0.62) * (pow(ndv, 3.0) * 0.42 + uPulse * 0.55);
            gl_FragColor = vec4(col * (1.0 + uPulse * 0.35), (0.62 + 0.36 * fresnel) * uFade);
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
      1.0,
      true,
    );
    const heroSoma = new THREE.Mesh(this.registerGeo(buildPyramidalSomaGeometry()), somaMat);
    heroSoma.scale.set(2.4, 2.65, 2.4);
    heroSoma.userData.structureId = 'layer_5';
    heroGroup.add(heroSoma);
    this.pickables.push(heroSoma);

    const posArr: number[] = [];
    const norArr: number[] = [];
    const colArr: number[] = [];
    const idxArr: number[] = [];
    const cGold = new THREE.Color(0xfbbf24);
    const cRose = new THREE.Color(0xfda4af);
    const cTip = new THREE.Color(0xfef3c7);

    // Gracefully S-curving apical dendrite climbing cleanly to Layer I willow canopy
    const apicalCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.24, 0),
      new THREE.Vector3(0.14, 1.38, -0.1),
      new THREE.Vector3(-0.14, 2.68, 0.12),
      new THREE.Vector3(0.08, 3.85, -0.06),
      new THREE.Vector3(0.0, 4.48, 0.0),
    ]);
    appendTaperedSpline(posArr, norArr, colArr, idxArr, apicalCurve, 0.052, 0.018, cGold, cTip, 30, 7);

    // Ethereal forked Layer I willow canopy
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.22;
      const r = 0.85 + (i % 2) * 0.42;
      const tuft = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.02 * Math.cos(a), 3.98 + (i % 2) * 0.16, 0.02 * Math.sin(a)),
        new THREE.Vector3(Math.cos(a) * r * 0.55, 4.48, Math.sin(a) * r * 0.55),
        new THREE.Vector3(Math.cos(a + 0.18) * r, 4.62 + (i % 3) * 0.08, Math.sin(a + 0.18) * r),
      ]);
      appendTaperedSpline(posArr, norArr, colArr, idxArr, tuft, 0.022, 0.006, cGold, cTip, 12, 5);
      // Secondary weeping fork
      const mid = tuft.getPointAt(0.55);
      const tip2 = new THREE.Vector3(
        mid.x + Math.cos(a - 0.55) * 0.48,
        mid.y + 0.24,
        mid.z + Math.sin(a - 0.55) * 0.48,
      );
      appendTaperedSpline(posArr, norArr, colArr, idxArr, new THREE.CatmullRomCurve3([mid, tip2]), 0.012, 0.004, cRose, cTip, 6, 4);
    }

    // Oblique collaterals
    [1.42, 1.98, 2.52, 3.05].forEach((h, i) => {
      const a = i * 1.58 + 0.55;
      const c = new THREE.CatmullRomCurve3([
        apicalCurve.getPointAt(h / 4.5),
        new THREE.Vector3(Math.cos(a) * 0.48, h + 0.22, Math.sin(a) * 0.48),
        new THREE.Vector3(Math.cos(a + 0.2) * 0.92, h + 0.4, Math.sin(a + 0.2) * 0.92),
      ]);
      appendTaperedSpline(posArr, norArr, colArr, idxArr, c, 0.018, 0.005, cRose, cTip, 10, 5);
    });

    // Spreading basal skirt
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.28;
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 0.14, -0.14, Math.sin(a) * 0.14),
        new THREE.Vector3(Math.cos(a) * 0.56, -0.36, Math.sin(a) * 0.56),
        new THREE.Vector3(Math.cos(a + 0.16) * 1.05, -0.62 - (i % 2) * 0.12, Math.sin(a + 0.16) * 1.05),
      ]);
      appendTaperedSpline(posArr, norArr, colArr, idxArr, c, 0.025, 0.006, cGold, cRose, 10, 5);
    }

    const arborGeo = this.registerGeo(new THREE.BufferGeometry());
    arborGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    arborGeo.setAttribute('normal', new THREE.Float32BufferAttribute(norArr, 3));
    arborGeo.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
    arborGeo.setIndex(idxArr);
    const arborMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.85,
    );
    heroGroup.add(new THREE.Mesh(arborGeo, arborMat));

    // Descending glowing cyan-aquamarine axon
    const axonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.24, 0),
      new THREE.Vector3(0.1, -1.05, -0.06),
      new THREE.Vector3(0.26, -1.9, 0.1),
      new THREE.Vector3(0.48, -2.38, 0.2),
    ]);
    const axonMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.82,
    );
    heroGroup.add(new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(axonCurve, 20, 0.024, 6, false)), axonMat));

    // Ethereal dive beacon rings
    const outerRingGeo = this.registerGeo(new THREE.TorusGeometry(0.66, 0.011, 8, 56));
    const outerRingMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.56,
    );
    this.beaconRingOuter = new THREE.Mesh(outerRingGeo, outerRingMat);
    this.beaconRingOuter.rotation.x = Math.PI / 2;
    heroGroup.add(this.beaconRingOuter);

    const innerRingGeo = this.registerGeo(new THREE.TorusGeometry(0.44, 0.008, 8, 48));
    const innerRingMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.48,
    );
    this.beaconRingInner = new THREE.Mesh(innerRingGeo, innerRingMat);
    this.beaconRingInner.rotation.x = Math.PI / 2 - 0.32;
    heroGroup.add(this.beaconRingInner);

    this.group.add(heroGroup);
  }

  private buildBrainbowCellPopulations(rand: () => number): void {
    const halfSpan = 1.98;
    const jewelPalette = [
      0x38bdf8, // electric sapphire
      0xa78bfa, // amethyst violet
      0xf472b6, // rose magenta
      0xfbbf24, // champagne gold
      0x2dd4bf, // iridescent aquamarine
    ];

    const pyrPlacements: Array<{ x: number; y: number; z: number; scale: number; topY: number; color: number }> = [];
    const layerSpecs = [
      { count: 30, yMin: 2.12, yMax: 2.75, scale: 0.72, topY: 3.44, palette: [0x38bdf8, 0x818cf8, 0x2dd4bf] },
      { count: 34, yMin: 0.9, yMax: 1.96, scale: 0.94, topY: 3.5, palette: [0xa78bfa, 0xe879f9, 0x60a5fa] },
      { count: 22, yMin: -1.42, yMax: -0.22, scale: 1.24, topY: 3.52, palette: [0xfb7185, 0xfbbf24, 0xfdba74] },
      { count: 20, yMin: -2.52, yMax: -1.68, scale: 0.86, topY: 0.55, palette: [0x2dd4bf, 0x38bdf8, 0x818cf8] },
    ];

    for (const spec of layerSpecs) {
      for (let i = 0; i < spec.count; i++) {
        // Soft cylindrical distribution matches radial laser sheets!
        const ang = rand() * Math.PI * 2;
        const rad = Math.sqrt(rand()) * halfSpan;
        let x = Math.cos(ang) * rad;
        let z = Math.sin(ang) * rad;
        const y = spec.yMin + rand() * (spec.yMax - spec.yMin);
        if (Math.hypot(x - HERO_POS.x, z - HERO_POS.z) < 0.72 && Math.abs(y - HERO_POS.y) < 0.95) {
          x += x >= 0 ? 0.8 : -0.8;
          z += z >= 0 ? 0.45 : -0.45;
        }
        pyrPlacements.push({
          x,
          y,
          z,
          scale: spec.scale * (0.86 + rand() * 0.3),
          topY: spec.topY - rand() * 0.25,
          color: spec.palette[Math.floor(rand() * spec.palette.length)],
        });
      }
    }

    const pyrSomaGeo = this.registerGeo(buildPyramidalSomaGeometry());
    const pyrMat = this.createConfocalSomaShader(0xa78bfa, 1.18);
    const pyrSomas = new THREE.InstancedMesh(pyrSomaGeo, pyrMat, pyrPlacements.length);

    // Build ONE merged geometry of gracefully curving organic apical splines + forked willow tufts!
    const posArr: number[] = [];
    const norArr: number[] = [];
    const colArr: number[] = [];
    const idxArr: number[] = [];
    const cBase = new THREE.Color();
    const cTip = new THREE.Color();

    pyrPlacements.forEach((p, idx) => {
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      this.dummy.scale.setScalar(p.scale);
      this.dummy.updateMatrix();
      pyrSomas.setMatrixAt(idx, this.dummy.matrix);
      this.tmpColor.setHex(p.color);
      pyrSomas.setColorAt(idx, this.tmpColor);

      const h = Math.max(0.45, p.topY - p.y);
      const swayX = (rand() - 0.5) * 0.42;
      const swayZ = (rand() - 0.5) * 0.42;
      const spline = new THREE.CatmullRomCurve3([
        new THREE.Vector3(p.x, p.y + 0.08 * p.scale, p.z),
        new THREE.Vector3(p.x + swayX * 0.45, p.y + h * 0.38, p.z - swayZ * 0.35),
        new THREE.Vector3(p.x - swayX * 0.35, p.y + h * 0.72, p.z + swayZ * 0.45),
        new THREE.Vector3(p.x + swayX * 0.2, p.topY, p.z + swayZ * 0.2),
      ]);
      cBase.setHex(p.color).multiplyScalar(0.55);
      cTip.setHex(p.color).lerp(new THREE.Color(0xffffff), 0.32).multiplyScalar(0.75);
      appendTaperedSpline(posArr, norArr, colArr, idxArr, spline, 0.015 * p.scale, 0.005 * p.scale, cBase, cTip, 8, 4);

      // Forked willow canopy crown at Layer I for cells reaching near pia
      if (p.topY > 3.0) {
        const apex = spline.getPointAt(0.84);
        for (let f = 0; f < 2; f++) {
          const fa = rand() * Math.PI * 2;
          const tip = new THREE.Vector3(
            apex.x + Math.cos(fa) * (0.28 + rand() * 0.26),
            p.topY + 0.08 + rand() * 0.12,
            apex.z + Math.sin(fa) * (0.28 + rand() * 0.26),
          );
          appendTaperedSpline(posArr, norArr, colArr, idxArr, new THREE.CatmullRomCurve3([apex, tip]), 0.008 * p.scale, 0.003, cTip, cTip, 4, 4);
        }
      }
    });

    pyrSomas.instanceMatrix.needsUpdate = true;
    if (pyrSomas.instanceColor) pyrSomas.instanceColor.needsUpdate = true;
    this.group.add(pyrSomas);

    const arborGeo = this.registerGeo(new THREE.BufferGeometry());
    arborGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    arborGeo.setAttribute('normal', new THREE.Float32BufferAttribute(norArr, 3));
    arborGeo.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
    arborGeo.setIndex(idxArr);
    const arborMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.44,
    );
    this.group.add(new THREE.Mesh(arborGeo, arborMat));

    // Layer IV Spiny Stellate Cells (champagne-gold confocal globes)
    const stellateCount = 38;
    const stellateGeo = this.registerGeo(new THREE.SphereGeometry(0.068, 12, 10));
    const stellateMat = this.createConfocalSomaShader(0xfbbf24, 1.25);
    const stellates = new THREE.InstancedMesh(stellateGeo, stellateMat, stellateCount);
    for (let i = 0; i < stellateCount; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 1.92;
      this.dummy.position.set(Math.cos(a) * r, -0.04 + rand() * 0.78, Math.sin(a) * r);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(0.82 + rand() * 0.48);
      this.dummy.updateMatrix();
      stellates.setMatrixAt(i, this.dummy.matrix);
      this.tmpColor.setHex(i % 3 === 0 ? 0xfde68a : 0xfbbf24);
      stellates.setColorAt(i, this.tmpColor);
    }
    stellates.instanceMatrix.needsUpdate = true;
    if (stellates.instanceColor) stellates.instanceColor.needsUpdate = true;
    this.group.add(stellates);

    // GABAergic Basket / Chandelier Interneurons (cyan & rose-violet confocal jewels)
    const interCount = 28;
    const interGeo = this.registerGeo(new THREE.IcosahedronGeometry(0.072, 1));
    const interMat = this.createConfocalSomaShader(0x22d3ee, 1.3);
    const interneurons = new THREE.InstancedMesh(interGeo, interMat, interCount);
    for (let i = 0; i < interCount; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 1.95;
      this.dummy.position.set(Math.cos(a) * r, -2.2 + rand() * 5.05, Math.sin(a) * r);
      this.dummy.rotation.set(rand() * 2, rand() * 2, 0);
      this.dummy.scale.setScalar(0.75 + rand() * 0.5);
      this.dummy.updateMatrix();
      interneurons.setMatrixAt(i, this.dummy.matrix);
      this.tmpColor.setHex(i % 2 === 0 ? 0x22d3ee : 0xe879f9);
      interneurons.setColorAt(i, this.tmpColor);
    }
    interneurons.instanceMatrix.needsUpdate = true;
    if (interneurons.instanceColor) interneurons.instanceColor.needsUpdate = true;
    this.group.add(interneurons);

    // Oligodendrocytes in Layer VI & White Matter
    const oligoCount = 10;
    const oligoGeo = this.registerGeo(new THREE.SphereGeometry(0.088, 12, 10));
    const oligoMat = this.createConfocalSomaShader(0x7dd3fc, 1.15);
    const oligos = new THREE.InstancedMesh(oligoGeo, oligoMat, oligoCount);
    for (let i = 0; i < oligoCount; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 1.8;
      this.dummy.position.set(Math.cos(a) * r, -3.3 + rand() * 1.4, Math.sin(a) * r);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(0.85 + rand() * 0.35);
      this.dummy.updateMatrix();
      oligos.setMatrixAt(i, this.dummy.matrix);
      this.tmpColor.setHex(jewelPalette[i % 2 === 0 ? 0 : 4]);
      oligos.setColorAt(i, this.tmpColor);
    }
    oligos.instanceMatrix.needsUpdate = true;
    if (oligos.instanceColor) oligos.instanceColor.needsUpdate = true;
    this.group.add(oligos);
  }

  private buildMicroCapillaryAndAstrocytes(rand: () => number): void {
    this.rbcCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.82, 3.65, -0.92),
      new THREE.Vector3(-1.52, 2.35, -0.38),
      new THREE.Vector3(-1.18, 0.85, 0.46),
      new THREE.Vector3(-1.32, -0.85, 0.7),
      new THREE.Vector3(-1.68, -2.35, 0.14),
      new THREE.Vector3(-1.8, -3.55, -0.25),
    ]);
    const capGeo = this.registerGeo(new THREE.TubeGeometry(this.rbcCurve, 48, 0.14, 14, false));
    const capMat = this.registerMat(
      new THREE.ShaderMaterial({
        uniforms: { uFade: this.sharedUniforms.uFade },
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
            float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.9);
            vec3 col = mix(vec3(0.18, 0.02, 0.04), vec3(0.95, 0.34, 0.42), fr);
            gl_FragColor = vec4(col, (0.09 + 0.38 * fr) * uFade);
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
      1.0,
      true,
    );
    this.group.add(new THREE.Mesh(capGeo, capMat));

    const rbcGeo = this.registerGeo(buildBiconcaveRBCGeometry());
    const rbcMat = this.registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0x9f1239,
        emissiveIntensity: 0.75,
        roughness: 0.32,
        transparent: true,
        opacity: 0.92,
      }),
      0.92,
    );
    this.rbcMesh = new THREE.InstancedMesh(rbcGeo, rbcMat, this.rbcCount);
    this.group.add(this.rbcMesh);

    const astroMat = this.createConfocalSomaShader(0x34d399, 1.25);
    const astroBranchMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0x2dd4bf,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.65,
    );
    const astroSomaGeo = this.registerGeo(new THREE.IcosahedronGeometry(0.088, 1));
    [0.16, 0.34, 0.5, 0.68, 0.82].forEach((u, i) => {
      const capPt = this.rbcCurve.getPointAt(u);
      const offsetAng = i * 1.48 + 0.4;
      const somaPos = new THREE.Vector3(
        capPt.x + Math.cos(offsetAng) * 0.48,
        capPt.y + (rand() - 0.5) * 0.16,
        capPt.z + Math.sin(offsetAng) * 0.48,
      );
      const soma = new THREE.Mesh(astroSomaGeo, astroMat);
      soma.position.copy(somaPos);
      this.group.add(soma);

      const footCurve = new THREE.CatmullRomCurve3([
        somaPos,
        somaPos.clone().lerp(capPt, 0.5).add(new THREE.Vector3(0, 0.08, 0)),
        capPt,
      ]);
      this.group.add(
        new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(footCurve, 8, 0.015, 5, false)), astroBranchMat),
      );
      for (let b = 0; b < 4; b++) {
        const ang = offsetAng + Math.PI * 0.5 + b * 1.3;
        const tip = somaPos.clone().add(
          new THREE.Vector3(Math.cos(ang) * 0.36, (b % 2 === 0 ? 1 : -1) * 0.22, Math.sin(ang) * 0.36),
        );
        const bc = new THREE.CatmullRomCurve3([somaPos, somaPos.clone().lerp(tip, 0.55), tip]);
        this.group.add(
          new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(bc, 6, 0.009, 4, false)), astroBranchMat),
        );
      }
    });
  }

  private buildWhiteMatterAndThalamocorticalAfferents(rand: () => number): void {
    // Silky curving subcortical myelinated fibers emerging cleanly downward
    const wmFiberMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.2,
    );
    for (let i = 0; i < 18; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 2.0;
      const x0 = Math.cos(a) * r;
      const z0 = Math.sin(a) * r;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x0, -2.05 - rand() * 0.35, z0),
        new THREE.Vector3(x0 * 0.88, -2.95, z0 * 0.88 + (rand() - 0.5) * 0.4),
        new THREE.Vector3(x0 * 0.68, -3.65, z0 * 0.68 + (rand() - 0.5) * 0.55),
      ]);
      this.group.add(
        new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(curve, 14, 0.012, 4, false)), wmFiberMat),
      );
    }

    // Golden ascending thalamocortical afferent vines sweeping gracefully into Layer IV
    const tcMat = this.registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      0.55,
    );
    const tcTargets = [
      new THREE.Vector3(1.12, 0.38, 0.82),
      new THREE.Vector3(1.32, 0.26, -0.72),
      new THREE.Vector3(-0.34, 0.44, 1.2),
      new THREE.Vector3(0.45, 0.35, -1.18),
    ];
    for (const target of tcTargets) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(target.x * 1.15, -3.6, target.z * 1.15),
        new THREE.Vector3(target.x * 0.85, -1.85, target.z * 0.95),
        new THREE.Vector3(target.x * 1.08, -0.4, target.z * 0.8),
        target,
      ]);
      this.group.add(
        new THREE.Mesh(this.registerGeo(new THREE.TubeGeometry(curve, 26, 0.02, 6, false)), tcMat),
      );
    }
  }

  private buildSynapticPuncta(rand: () => number): void {
    // 420 microscopic twinkling synaptic puncta suspended across Layers I-VI
    const count = 420;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const sizes = new Float32Array(count);
    const palette = [
      new THREE.Color(0xfde68a), // gold
      new THREE.Color(0x67e8f9), // cyan
      new THREE.Color(0xc4b5fd), // violet
      new THREE.Color(0xfda4af), // rose
    ];

    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 2.28;
      // Slightly denser in L1 neuropil and L4 thalamocortical band
      const roll = rand();
      const y =
        roll < 0.22
          ? 2.85 + rand() * 0.72
          : roll < 0.44
            ? -0.1 + rand() * 0.9
            : -2.65 + rand() * 5.6;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(a) * r;

      const c = palette[Math.floor(rand() * palette.length)];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      phases[i] = rand() * Math.PI * 2;
      sizes[i] = 16.0 + rand() * 24.0;
    }

    const geo = this.registerGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    const mat = this.registerMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: this.sharedUniforms.uTime,
          uFade: this.sharedUniforms.uFade,
        },
        vertexShader: /* glsl */ `
          attribute vec3 aColor;
          attribute float aPhase;
          attribute float aSize;
          uniform float uTime;
          varying vec3 vColor;
          varying float vTwinkle;
          void main() {
            vColor = aColor;
            vTwinkle = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 2.1 + aPhase * 3.0), 2.2);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp(aSize / max(1.0, -mv.z) * (0.7 + 0.5 * vTwinkle), 1.5, 9.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uFade;
          varying vec3 vColor;
          varying float vTwinkle;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            if (d > 1.0) discard;
            float glow = exp(-d * d * 4.5);
            gl_FragColor = vec4(vColor * (0.7 + 0.6 * vTwinkle), glow * vTwinkle * 0.72 * uFade);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      1.0,
      true,
    );
    this.group.add(new THREE.Points(geo, mat));
  }

  private buildCometMicrocircuitPulses(rand: () => number): void {
    const gold = new THREE.Color(0xfef08a);
    const violet = new THREE.Color(0xd8b4fe);
    const rose = new THREE.Color(0xfda4af);
    const cyan = new THREE.Color(0x67e8f9);

    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const r = 0.75 + rand() * 0.92;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      this.cometPulses.push({
        curve: new THREE.CatmullRomCurve3([
          new THREE.Vector3(x * 1.05, -3.55, z * 1.05),
          new THREE.Vector3(x * 0.88, -1.65, z * 0.88),
          new THREE.Vector3(x, 0.35 + rand() * 0.25, z),
        ]),
        speed: 0.32 + rand() * 0.14,
        phase: (i / 12) * 0.9,
        color: gold,
        length: 0.62,
        radius: 0.72,
        layerTrigger: 'layer_4',
      });
    }

    for (let i = 0; i < 10; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 1.65;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      this.cometPulses.push({
        curve: new THREE.CatmullRomCurve3([
          new THREE.Vector3(x, 0.25, z),
          new THREE.Vector3(x * 0.9, 1.38, z * 0.9),
          new THREE.Vector3(x * 0.82, 2.58, z * 0.82),
        ]),
        speed: 0.38 + rand() * 0.12,
        phase: 0.22 + (i / 10) * 0.85,
        color: violet,
        length: 0.56,
        radius: 0.64,
        layerTrigger: 'layer_3',
      });
    }

    for (let i = 0; i < 10; i++) {
      const nearHero = i < 3;
      const x = nearHero ? 0.02 * (i - 1) : (rand() - 0.5) * 2.7;
      const z = nearHero ? 0.02 * (i - 1) : (rand() - 0.5) * 2.7;
      this.cometPulses.push({
        curve: new THREE.CatmullRomCurve3([
          new THREE.Vector3(x, 2.38, z),
          new THREE.Vector3(x, 0.65, z),
          new THREE.Vector3(x, -1.18, z),
          new THREE.Vector3(x + 0.35, -3.55, z + 0.15),
        ]),
        speed: 0.28 + rand() * 0.12,
        phase: 0.5 + (i / 10) * 0.9,
        color: rose,
        length: nearHero ? 0.85 : 0.62,
        radius: nearHero ? 0.95 : 0.68,
        layerTrigger: 'layer_5',
      });
    }

    const inhibYs = [2.35, 1.35, -0.75, -1.25];
    for (let i = 0; i < 10; i++) {
      const y = inhibYs[i % inhibYs.length] + (rand() - 0.5) * 0.22;
      const a0 = rand() * Math.PI * 2;
      const a1 = a0 + 1.8 + rand() * 0.9;
      const r = 0.65 + rand() * 1.1;
      this.cometPulses.push({
        curve: new THREE.CatmullRomCurve3([
          new THREE.Vector3(Math.cos(a0) * r, y, Math.sin(a0) * r),
          new THREE.Vector3(Math.cos((a0 + a1) * 0.5) * r * 0.45, y + 0.08, Math.sin((a0 + a1) * 0.5) * r * 0.45),
          new THREE.Vector3(Math.cos(a1) * r, y, Math.sin(a1) * r),
        ]),
        speed: 0.46 + rand() * 0.18,
        phase: rand(),
        color: cyan,
        length: 0.52,
        radius: 0.58,
      });
    }

    const cometGeo = this.registerGeo(buildCometGeometry());
    const cometMat = this.registerMat(
      new THREE.ShaderMaterial({
        uniforms: { uFade: this.sharedUniforms.uFade },
        vertexShader: /* glsl */ `
          varying float vTail;
          varying vec3 vCol;
          void main() {
            vTail = clamp(position.y + 0.5, 0.0, 1.0);
            #ifdef USE_INSTANCING_COLOR
              vCol = instanceColor;
            #else
              vCol = vec3(1.0, 0.92, 0.6);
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
            float alpha = pow(vTail, 1.9) * uFade;
            vec3 headCol = mix(vCol, vec3(1.0, 0.98, 0.92), smoothstep(0.65, 1.0, vTail));
            gl_FragColor = vec4(headCol * (0.65 + 1.15 * vTail), alpha * 0.96);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      1.0,
      true,
    );
    this.cometMesh = new THREE.InstancedMesh(cometGeo, cometMat, this.cometPulses.length);
    this.cometPulses.forEach((p, idx) => {
      this.cometMesh.setColorAt(idx, p.color);
    });
    if (this.cometMesh.instanceColor) this.cometMesh.instanceColor.needsUpdate = true;
    this.group.add(this.cometMesh);
  }

  public update(dt: number, elapsed: number, state: BrainAppState): void {
    const clampedDt = Math.max(0, Math.min(0.05, dt));
    this.sharedUniforms.uTime.value = elapsed;
    this.heroSomaUniforms.uTime.value = elapsed;

    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.6);
    this.heroSomaUniforms.uPulse.value = pulse;
    this.beaconRingOuter.scale.setScalar(1.0 + 0.12 * pulse);
    this.beaconRingOuter.rotation.z = elapsed * 0.35;
    this.beaconRingInner.rotation.z = -elapsed * 0.55;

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

    for (const lv of this.layerVisuals.values()) {
      lv.flash = Math.max(0, lv.flash - clampedDt * 1.9);
    }

    // Elongated tangent-oriented comet impulses
    for (let i = 0; i < this.cometPulses.length; i++) {
      const p = this.cometPulses[i];
      const prevU = (p.phase + Math.max(0, elapsed - clampedDt) * p.speed) % 1.0;
      const u = (p.phase + elapsed * p.speed) % 1.0;
      p.curve.getPointAt(u, this.tmpPos);
      p.curve.getTangentAt(u, this.tmpTan).normalize();

      if (p.layerTrigger && prevU < 0.88 && u >= 0.88) {
        const lv = this.layerVisuals.get(p.layerTrigger);
        if (lv) lv.flash = Math.min(1.0, lv.flash + 0.3);
      }

      const env = Math.sin(u * Math.PI);
      this.dummy.position.copy(this.tmpPos);
      this.dummy.quaternion.setFromUnitVectors(this.upVec, this.tmpTan);
      this.dummy.scale.set(p.radius * (0.4 + 0.7 * env), p.length * (0.45 + 0.85 * env), p.radius * (0.4 + 0.7 * env));
      this.dummy.updateMatrix();
      this.cometMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.cometMesh.instanceMatrix.needsUpdate = true;

    for (const [id, lv] of this.layerVisuals.entries()) {
      const isSelected = state.selectedStructureId === id;
      const isHovered = state.hoveredStructureId === id;
      lv.sheetUniforms.uTime.value = elapsed;
      lv.sheetUniforms.uFade.value = this.fadeAlpha;
      lv.sheetUniforms.uHighlight.value = isSelected ? 1.0 : isHovered ? 0.6 : lv.flash * 0.45;
      lv.slabMat.opacity = (isSelected ? 0.06 : isHovered ? 0.035 : 0.0) * this.fadeAlpha;
    }
  }

  public setFade(alpha: number): void {
    this.fadeAlpha = Math.max(0, Math.min(1, alpha));
    this.group.visible = this.fadeAlpha > 0.004;
    this.sharedUniforms.uFade.value = this.fadeAlpha;
    this.heroSomaUniforms.uFade.value = this.fadeAlpha;
    for (const lv of this.layerVisuals.values()) {
      lv.sheetUniforms.uFade.value = this.fadeAlpha;
    }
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
      name: `${def.name} · ${def.depthUm}`,
      position: new THREE.Vector3(COLUMN_RADIUS + 0.34, (def.yMin + def.yMax) * 0.5, 0),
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
