import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FARM_LOCATIONS, FarmLocation, OVERVIEW_CAMERA } from '../data/locations';
import {
  buildBananaTree,
  buildBodhiTree,
  buildCanalAndBridge,
  buildCassavaPlot,
  buildChickenCoop,
  buildChrysanthemumGarden,
  buildCompostShed,
  buildCoralVineArch,
  buildFarmhouse,
  buildFenceSegment,
  buildFishPond,
  buildFrogPond,
  buildLemongrassField,
  buildLimeGarden,
  buildMushroomBarn,
  buildPigPen,
  buildRestroom,
  buildSoursopTree,
  buildStreetLamp,
  buildThaiPavilion,
  buildVegGardenRight,
  buildVegPatchLeft,
  buildWoodenSign,
  FarmBuildContext,
} from './farmBuilders';
import { createContactShadowTexture, createGrassTexture, createWaterTexture } from './textures';

export interface LabelProjectionCallbacks {
  getLabelElement: (id: string) => HTMLButtonElement | null;
}

const _projVec = new THREE.Vector3();
const _tmpColor = new THREE.Color();
const _sunPos = new THREE.Vector3();
const _moonPos = new THREE.Vector3();
const _dummy = new THREE.Object3D();

const SKY_STOPS = [
  { h: 0, sky: '#0b1530', fog: '#111f42', hemiSky: '#465d9c', hemiGnd: '#182436', sunCol: '#9bb8ff', sunInt: 0.45, hemiInt: 0.58, exp: 0.92, night: 1.0 },
  { h: 5.5, sky: '#243568', fog: '#3a4b7d', hemiSky: '#8fa4dc', hemiGnd: '#334048', sunCol: '#ffb88c', sunInt: 0.75, hemiInt: 0.72, exp: 0.98, night: 0.72 },
  { h: 7.0, sky: '#ffbe8f', fog: '#ffd4ae', hemiSky: '#ffd9b8', hemiGnd: '#6b8e57', sunCol: '#ffd08f', sunInt: 1.65, hemiInt: 1.02, exp: 1.06, night: 0.12 },
  { h: 10.0, sky: '#85d6ff', fog: '#c6edff', hemiSky: '#b7ecff', hemiGnd: '#6fa454', sunCol: '#fff6e0', sunInt: 2.15, hemiInt: 1.18, exp: 1.08, night: 0.0 },
  { h: 13.5, sky: '#72ccff', fog: '#bfeaff', hemiSky: '#c4f0ff', hemiGnd: '#72a856', sunCol: '#fff8ea', sunInt: 2.3, hemiInt: 1.24, exp: 1.1, night: 0.0 },
  { h: 16.5, sky: '#8fd2f7', fog: '#d7ecfa', hemiSky: '#ffe5c4', hemiGnd: '#6b944f', sunCol: '#ffdfaa', sunInt: 1.95, hemiInt: 1.1, exp: 1.08, night: 0.0 },
  { h: 18.2, sky: '#ff9673', fog: '#ffb993', hemiSky: '#ffbe9c', hemiGnd: '#536d45', sunCol: '#ff9f66', sunInt: 1.35, hemiInt: 0.88, exp: 1.02, night: 0.35 },
  { h: 19.6, sky: '#2d356b', fog: '#3a4173', hemiSky: '#6d78c2', hemiGnd: '#222b38', sunCol: '#8fa6eb', sunInt: 0.58, hemiInt: 0.65, exp: 0.96, night: 0.86 },
  { h: 24.0, sky: '#0b1530', fog: '#111f42', hemiSky: '#465d9c', hemiGnd: '#182436', sunCol: '#9bb8ff', sunInt: 0.45, hemiInt: 0.58, exp: 0.92, night: 1.0 },
];

function lerpSkyStop(hour: number) {
  const h = ((hour % 24) + 24) % 24;
  let a = SKY_STOPS[0];
  let b = SKY_STOPS[SKY_STOPS.length - 1];
  for (let i = 0; i < SKY_STOPS.length - 1; i++) {
    if (h >= SKY_STOPS[i].h && h <= SKY_STOPS[i + 1].h) {
      a = SKY_STOPS[i];
      b = SKY_STOPS[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, b.h - a.h);
  const t = THREE.MathUtils.clamp((h - a.h) / span, 0, 1);
  return {
    sky: new THREE.Color(a.sky).lerp(new THREE.Color(b.sky), t),
    fog: new THREE.Color(a.fog).lerp(new THREE.Color(b.fog), t),
    hemiSky: new THREE.Color(a.hemiSky).lerp(new THREE.Color(b.hemiSky), t),
    hemiGnd: new THREE.Color(a.hemiGnd).lerp(new THREE.Color(b.hemiGnd), t),
    sunCol: new THREE.Color(a.sunCol).lerp(new THREE.Color(b.sunCol), t),
    sunInt: THREE.MathUtils.lerp(a.sunInt, b.sunInt, t),
    hemiInt: THREE.MathUtils.lerp(a.hemiInt, b.hemiInt, t),
    exp: THREE.MathUtils.lerp(a.exp, b.exp, t),
    night: THREE.MathUtils.lerp(a.night, b.night, t),
  };
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class FarmSceneEngine {
  private container: HTMLElement;
  private labelCallbacks: LabelProjectionCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private ctx: FarmBuildContext;

  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.Fog;
  private sunOrb: THREE.Mesh;
  private moonOrb: THREE.Mesh;
  private stars: THREE.Points;
  private starsMat: THREE.PointsMaterial;
  private fireflies: THREE.Points;
  private firefliesMat: THREE.PointsMaterial;
  private fireflyBase: Float32Array;
  private clouds: THREE.Group[] = [];
  private cloudMat: THREE.MeshStandardMaterial;

  private timeOfDay = 10.5;
  private nightFactor = 0;
  private showLabels = true;
  private selectedId: string | null = null;

  private flyTargetPos: THREE.Vector3 | null = null;
  private flyTargetLook: THREE.Vector3 | null = null;

  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private elapsed = 0;
  private resizeObserver: ResizeObserver;
  private locationMap = new Map<string, FarmLocation>();

  constructor(
    container: HTMLElement,
    labelCallbacks: LabelProjectionCallbacks,
    initialHour = 10.5,
  ) {
    this.container = container;
    this.labelCallbacks = labelCallbacks;
    this.timeOfDay = initialHour;
    this.isSoftwareGl = detectSoftwareGl();

    FARM_LOCATIONS.forEach((l) => this.locationMap.set(l.id, l));

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#85d6ff');
    this.fog = new THREE.Fog('#c6edff', 58, 138);
    this.scene.fog = this.fog;

    // Studio environment reflections for subtle PBR polish
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.42;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.4, 240);
    this.camera.position.set(...OVERVIEW_CAMERA.position);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = true;
    this.controls.enableZoom = true;
    this.controls.enableRotate = true;
    this.controls.minDistance = 8.5;
    this.controls.maxDistance = 74;
    this.controls.maxPolarAngle = Math.PI * 0.465; // stay nicely above ground
    this.controls.target.set(...OVERVIEW_CAMERA.target);
    this.controls.update();

    this.controls.addEventListener('start', () => {
      // Cancel scripted fly-to as soon as user interacts
      this.flyTargetPos = null;
      this.flyTargetLook = null;
    });

    // Context shared with procedural builders
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const waterTexture = createWaterTexture(maxAniso);
    const contactShadowTex = createContactShadowTexture();
    this.ctx = {
      maxAnisotropy: maxAniso,
      waterTexture,
      contactShadowTex,
      nightGlows: [],
      nightLights: [],
      animatedFish: [],
      animatedActors: [],
      materialsToDispose: [],
      geometriesToDispose: [],
      texturesToDispose: [waterTexture, contactShadowTex, envTex],
    };

    // Lights
    this.hemiLight = new THREE.HemisphereLight('#b7ecff', '#6fa454', 1.18);
    this.hemiLight.position.set(0, 45, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff6e0', 2.2);
    this.sunLight.position.set(28, 38, 22);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.left = -36;
    this.sunLight.shadow.camera.right = 36;
    this.sunLight.shadow.camera.top = 30;
    this.sunLight.shadow.camera.bottom = -30;
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 110;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight('#b0d8ff', 0.52);
    this.fillLight.position.set(-28, 18, -20);
    this.scene.add(this.fillLight);

    // Sky props: Sun, Moon, Stars, Clouds, Fireflies
    const sunGeo = new THREE.IcosahedronGeometry(3.2, 1);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
    this.sunOrb = new THREE.Mesh(sunGeo, sunMat);
    this.scene.add(this.sunOrb);
    this.ctx.geometriesToDispose.push(sunGeo);
    this.ctx.materialsToDispose.push(sunMat);

    const moonGeo = new THREE.IcosahedronGeometry(2.5, 1);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    this.moonOrb = new THREE.Mesh(moonGeo, moonMat);
    this.scene.add(this.moonOrb);
    this.ctx.geometriesToDispose.push(moonGeo);
    this.ctx.materialsToDispose.push(moonMat);

    // Starfield
    const starCount = 260;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 82 + Math.random() * 28;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42 + 0.06;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r + 14;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starsMat = new THREE.PointsMaterial({
      color: 0xfff8dc,
      size: 1.25,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.stars = new THREE.Points(starGeo, this.starsMat);
    this.scene.add(this.stars);
    this.ctx.geometriesToDispose.push(starGeo);
    this.ctx.materialsToDispose.push(this.starsMat);

    // Gentle Fireflies for night magic
    const ffCount = 55;
    const ffPos = new Float32Array(ffCount * 3);
    this.fireflyBase = new Float32Array(ffCount * 3);
    for (let i = 0; i < ffCount; i++) {
      const fx = (Math.random() - 0.5) * 44;
      const fy = 0.8 + Math.random() * 3.6;
      const fz = (Math.random() - 0.5) * 30;
      ffPos[i * 3] = fx;
      ffPos[i * 3 + 1] = fy;
      ffPos[i * 3 + 2] = fz;
      this.fireflyBase[i * 3] = fx;
      this.fireflyBase[i * 3 + 1] = fy;
      this.fireflyBase[i * 3 + 2] = fz;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    this.firefliesMat = new THREE.PointsMaterial({
      color: 0xffe46b,
      size: 0.42,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.fireflies = new THREE.Points(ffGeo, this.firefliesMat);
    this.scene.add(this.fireflies);
    this.ctx.geometriesToDispose.push(ffGeo);
    this.ctx.materialsToDispose.push(this.firefliesMat);

    // Fluffy stylized low-poly clouds
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0,
      flatShading: true,
    });
    this.ctx.materialsToDispose.push(this.cloudMat);
    this.buildClouds();

    // Build terrain, footpaths, perimeter hills & trees, and all farm landmarks!
    this.buildTerrainAndPaths();
    this.buildFarmWorld();
    this.buildStreetLamps();
    this.buildOuterForest();

    // Pre-compile shaders on GPU devices for zero hitch
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Apply initial lighting
    this.setTimeOfDay(this.timeOfDay);

    // Context loss safety
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.updateLabels();
    this.startLoop();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.stopLoop();
  };

  private handleContextRestored = () => {
    this.startLoop();
  };

  private buildClouds() {
    const puffGeo = new THREE.IcosahedronGeometry(1, 0);
    this.ctx.geometriesToDispose.push(puffGeo);
    const cloudSpecs: [number, number, number, number][] = [
      [-28, 22, -26, 2.2],
      [12, 25, -34, 2.6],
      [34, 20, -18, 1.9],
      [-42, 24, 6, 2.1],
      [40, 23, 18, 2.3],
      [-10, 27, 22, 1.7],
    ];
    cloudSpecs.forEach(([x, y, z, s], idx) => {
      const g = new THREE.Group();
      const parts: [number, number, number, number][] = [
        [0, 0, 0, 1.4],
        [-1.3, -0.2, 0.2, 1.0],
        [1.35, -0.15, -0.1, 1.05],
        [0.45, 0.65, 0.1, 0.9],
      ];
      parts.forEach(([px, py, pz, r]) => {
        const m = new THREE.Mesh(puffGeo, this.cloudMat);
        m.position.set(px, py, pz);
        m.scale.set(r * 1.15, r * 0.78, r);
        g.add(m);
      });
      g.position.set(x, y, z);
      g.scale.setScalar(s);
      g.userData = { speed: 0.45 + (idx % 3) * 0.2, startX: x };
      this.scene.add(g);
      this.clouds.push(g);
    });
  }

  private buildTerrainAndPaths() {
    const grassTex = createGrassTexture(this.ctx.maxAnisotropy);
    this.ctx.texturesToDispose.push(grassTex);

    // Wide meadow ground plane fading seamlessly into horizon fog
    const groundGeo = new THREE.PlaneGeometry(240, 240);
    const groundMat = new THREE.MeshStandardMaterial({
      map: grassTex,
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
    });
    this.ctx.geometriesToDispose.push(groundGeo);
    this.ctx.materialsToDispose.push(groundMat);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Subtle elevated farm terrace border pad (clean diorama heart)
    const padGeo = new THREE.BoxGeometry(52, 0.08, 37);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x91d868,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.ctx.geometriesToDispose.push(padGeo);
    this.ctx.materialsToDispose.push(padMat);
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(0, 0.01, 1.0);
    pad.receiveShadow = true;
    this.scene.add(pad);

    // Rolling soft green hills framing the far horizon (natural outdoor perimeter!)
    const hillMat = new THREE.MeshStandardMaterial({
      color: 0x6ec052,
      roughness: 0.94,
      flatShading: true,
    });
    const hillMatFar = new THREE.MeshStandardMaterial({
      color: 0x5da949,
      roughness: 0.95,
      flatShading: true,
    });
    this.ctx.materialsToDispose.push(hillMat, hillMatFar);
    const hillGeo = new THREE.IcosahedronGeometry(1, 1);
    this.ctx.geometriesToDispose.push(hillGeo);

    const hills: [number, number, number, number, number, boolean][] = [
      [-46, -2.2, -38, 22, 8.5, true],
      [-10, -2.5, -48, 28, 10.5, true],
      [34, -2.2, -40, 25, 9.2, true],
      [54, -2.0, -8, 19, 7.2, false],
      [-54, -2.0, -6, 18, 6.8, false],
      [52, -2.2, 30, 21, 6.4, false],
      [-50, -2.2, 32, 22, 6.2, false],
    ];
    hills.forEach(([x, y, z, sx, sy, far]) => {
      const h = new THREE.Mesh(hillGeo, far ? hillMatFar : hillMat);
      h.position.set(x, y, z);
      h.scale.set(sx, sy, sx * 0.78);
      h.receiveShadow = true;
      this.scene.add(h);
    });

    // Cream dirt footpaths connecting entrance to every farm zone
    const pathMat = new THREE.MeshStandardMaterial({
      color: 0xeed9b3,
      roughness: 0.94,
      flatShading: true,
    });
    this.ctx.materialsToDispose.push(pathMat);

    const addPathRect = (x: number, z: number, w: number, d: number, rotY = 0) => {
      const g = new THREE.BoxGeometry(w, 0.09, d);
      this.ctx.geometriesToDispose.push(g);
      const m = new THREE.Mesh(g, pathMat);
      m.position.set(x, 0.055, z);
      m.rotation.y = rotY;
      m.receiveShadow = true;
      this.scene.add(m);
    };

    // Main central entrance axis (south → arch → north cottage)
    addPathRect(0, 11.2, 3.6, 11.6);
    addPathRect(0, -2.2, 2.8, 17.5);
    // Horizontal cross boulevard connecting Left zone (pig pen/pavilion) ↔ Center ↔ Right (canal bridge)
    addPathRect(-9.2, 7.6, 18.0, 2.1);
    addPathRect(6.2, 7.6, 12.2, 2.1);
    // Back avenue linking mushroom barn ↔ lemongrass ↔ cassava ↔ cottage ↔ restroom ↔ bodhi tree
    addPathRect(-4.5, -9.8, 35.0, 1.8);
    // Left inner path up to compost shed, chicken coop, barn
    addPathRect(-16.8, -1.8, 1.9, 20.5);
    // Right path from bridge toward raised veg garden & bodhi tree
    addPathRect(16.2, -1.8, 1.9, 13.5);
    // Stepping stones right outside main entrance sign
    for (let i = 0; i < 4; i++) {
      const st = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.72, 0.09, 7),
        pathMat,
      );
      st.position.set(0, 0.05, 18.2 + i * 1.55);
      st.receiveShadow = true;
      this.scene.add(st);
      this.ctx.geometriesToDispose.push(st.geometry);
    }
  }

  private buildFarmWorld() {
    const place = (obj: THREE.Object3D, x: number, z: number, rotY = 0) => {
      obj.position.set(x, 0, z);
      obj.rotation.y = rotY;
      this.scene.add(obj);
      return obj;
    };

    // --- FRONT (SOUTH) ---
    place(
      buildWoodenSign(this.ctx, ['ชีววิถี', 'เด็กเกษตร', 'พะเยา'], 6.2, 3.6, 4.4, {
        bgTop: '#B96C2E',
        bgBottom: '#8E491A',
        textColor: '#FFF7E0',
        fontSize: 82,
        withLight: true,
      }),
      0,
      16.5,
    );

    // Front wooden fences flanking entrance
    place(buildFenceSegment(this.ctx, 11.2), -10.2, 16.5);
    place(buildFenceSegment(this.ctx, 11.2), 10.2, 16.5);

    // Left & Right sufficiency economy signs
    place(
      buildWoodenSign(
        this.ctx,
        ['ศูนย์การเรียนรู้', 'เศรษฐกิจพอเพียง'],
        4.6,
        2.35,
        3.2,
        {
          bgTop: '#C47A3C',
          bgBottom: '#93501E',
          textColor: '#FFF9EB',
          fontSize: 56,
        },
      ),
      -19.5,
      16.5,
    );
    place(
      buildWoodenSign(
        this.ctx,
        ['ศูนย์การเรียนรู้', 'เศรษฐกิจพอเพียง'],
        4.6,
        2.35,
        3.2,
        {
          bgTop: '#C47A3C',
          bgBottom: '#93501E',
          textColor: '#FFF9EB',
          fontSize: 56,
        },
      ),
      19.5,
      16.5,
    );

    // --- CENTER ZONE ---
    place(buildCoralVineArch(this.ctx), 0, 5.2);
    place(buildChrysanthemumGarden(this.ctx), -4.0, 3.6);
    place(buildLimeGarden(this.ctx), 4.2, 3.2);

    // --- LEFT ZONE ---
    // 3 ponds in front row matching PDF
    place(buildFishPond(this.ctx, 2.5, 1.85, 'catfish', -18.2, 11.2), -18.2, 11.2);
    place(buildFishPond(this.ctx, 2.35, 1.75, 'koi', -12.6, 11.2), -12.6, 11.2);
    place(buildFishPond(this.ctx, 2.35, 1.75, 'koi', -7.2, 11.2), -7.2, 11.2);

    place(buildPigPen(this.ctx), -20.2, 5.8, 0.08);
    place(buildThaiPavilion(this.ctx), -12.2, 5.2);
    place(buildCompostShed(this.ctx), -20.6, -0.3, 0.14);
    place(buildVegPatchLeft(this.ctx), -8.6, -0.6, -0.1);
    place(buildChickenCoop(this.ctx), -20.8, -6.2, 0.12);
    place(buildFrogPond(this.ctx), -14.2, -5.2);
    place(buildFishPond(this.ctx, 2.15, 1.65, 'koi', -8.0, -7.8), -8.0, -7.8);
    place(buildMushroomBarn(this.ctx), -20.4, -13.0, 0.08);
    place(buildLemongrassField(this.ctx), -13.6, -13.0);
    place(buildCassavaPlot(this.ctx), -7.2, -13.0);
    place(buildFarmhouse(this.ctx), -1.0, -13.0);
    place(buildRestroom(this.ctx), 4.6, -12.8);

    // --- RIGHT ZONE ---
    place(
      buildWoodenSign(this.ctx, ['ยินดีต้อนรับ'], 2.8, 1.15, 2.35, {
        bgTop: '#C97F3A',
        bgBottom: '#9A541F',
        textColor: '#FFFBEB',
        fontSize: 64,
      }),
      3.8,
      7.6,
      -0.25,
    );

    place(buildCanalAndBridge(this.ctx), 0, 0);

    // Banana trees along canal & center-right
    place(buildBananaTree(this.ctx, 1.05), 8.2, 6.2, 0.4);
    place(buildBananaTree(this.ctx, 1.15), 11.4, 4.4, 1.8);
    place(buildBananaTree(this.ctx, 0.95), 14.4, 9.6, -0.6);

    place(buildVegGardenRight(this.ctx), 12.0, -4.8, -0.04);
    place(buildBodhiTree(this.ctx), 11.6, -13.0);

    // Lush Soursop (ทุเรียนเทศ) orchard grove on far right matching PDF!
    const soursopCoords: [number, number, number][] = [
      [19.2, -9.8, 1.05],
      [21.6, -6.2, 1.12],
      [19.6, -1.8, 1.0],
      [22.4, 2.6, 1.1],
      [21.2, 7.6, 0.96],
      [22.8, 11.8, 0.92],
    ];
    soursopCoords.forEach(([sx, sz, sc], idx) => {
      place(buildSoursopTree(this.ctx, sc), sx, sz, idx * 1.1);
    });
  }

  private buildStreetLamps() {
    // Strategic glowing streetlamps along paths (only 5 carry real PointLights for crisp speed + rich pools)
    const lampSpecs: [number, number, boolean][] = [
      [-3.2, 13.8, true],
      [3.2, 13.8, false],
      [-2.8, 7.8, false],
      [-15.8, 7.8, true],
      [-6.8, 6.2, false],
      [-16.4, -2.5, true],
      [-16.4, -9.6, false],
      [-3.8, -9.6, false],
      [8.2, -9.6, true],
      [15.6, -2.0, false],
      [15.8, 3.0, true],
      [10.2, 9.2, false],
    ];
    lampSpecs.forEach(([lx, lz, hasLight]) => {
      const lamp = buildStreetLamp(this.ctx, hasLight);
      lamp.position.set(lx, 0, lz);
      this.scene.add(lamp);
    });
  }

  private buildOuterForest() {
    // Cheerful varied low-poly trees framing the outer perimeter using InstancedMesh
    const treeCount = 68;
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 2.0, 5);
    const crownGeo = new THREE.IcosahedronGeometry(1.45, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x7c4f2b,
      roughness: 0.92,
      flatShading: true,
    });
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.84,
      flatShading: true,
    });
    this.ctx.geometriesToDispose.push(trunkGeo, crownGeo);
    this.ctx.materialsToDispose.push(trunkMat, crownMat);

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    trunks.receiveShadow = true;
    crowns.castShadow = !this.isSoftwareGl;
    crowns.receiveShadow = true;

    const palette = [0x3ca044, 0x55b84f, 0x2f8545, 0x67c454, 0x4ca948];
    let placed = 0;
    for (let i = 0; i < treeCount * 3 && placed < treeCount; i++) {
      const angle = (i / (treeCount * 1.6)) * Math.PI * 2 + Math.random() * 0.25;
      const distX = 30 + Math.random() * 18;
      const distZ = 22 + Math.random() * 16;
      const tx = Math.cos(angle) * distX;
      const tz = Math.sin(angle) * distZ;
      // Leave wide clear approach view right in front of the main entrance sign!
      if (tz > 14 && Math.abs(tx) < 12) continue;

      const s = 0.82 + Math.random() * 0.65;
      _dummy.position.set(tx, s * 1.0, tz);
      _dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      trunks.setMatrixAt(placed, _dummy.matrix);

      _dummy.position.set(tx, s * 2.75, tz);
      _dummy.scale.set(s * 1.05, s * (0.9 + Math.random() * 0.3), s * 1.05);
      _dummy.updateMatrix();
      crowns.setMatrixAt(placed, _dummy.matrix);

      _tmpColor.setHex(palette[placed % palette.length]);
      crowns.setColorAt(placed, _tmpColor);
      placed++;
    }
    trunks.count = placed;
    crowns.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    this.scene.add(trunks, crowns);
  }

  public setTimeOfDay(hour: number) {
    this.timeOfDay = THREE.MathUtils.clamp(hour, 0, 24);
    const s = lerpSkyStop(this.timeOfDay);
    this.nightFactor = s.night;

    (this.scene.background as THREE.Color).copy(s.sky);
    this.fog.color.copy(s.fog);
    this.hemiLight.color.copy(s.hemiSky);
    this.hemiLight.groundColor.copy(s.hemiGnd);
    this.hemiLight.intensity = s.hemiInt;
    this.sunLight.color.copy(s.sunCol);
    this.sunLight.intensity = s.sunInt;
    this.renderer.toneMappingExposure = s.exp;
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.45, 0.14, s.night);

    // Move Sun & Moon along a graceful arc
    const dayAngle = ((this.timeOfDay - 6) / 12) * Math.PI;
    const sunElev = Math.sin(dayAngle);
    _sunPos.set(Math.cos(dayAngle) * 58, Math.max(-18, sunElev * 48), -34);
    this.sunOrb.position.copy(_sunPos);
    this.sunOrb.visible = sunElev > -0.15;

    const moonAngle = dayAngle + Math.PI;
    const moonElev = Math.sin(moonAngle);
    _moonPos.set(Math.cos(moonAngle) * 58, Math.max(-18, moonElev * 44), -36);
    this.moonOrb.position.copy(_moonPos);
    this.moonOrb.visible = moonElev > -0.1;

    if (sunElev > 0.05) {
      this.sunLight.position.set(
        Math.cos(dayAngle) * 32,
        Math.max(12, sunElev * 42),
        22,
      );
    } else {
      // Soft moonlight key from above-left
      this.sunLight.position.set(-18, 30, 20);
    }

    // Tint clouds nicely for sunset / night
    this.cloudMat.color.setHex(0xffffff).lerp(s.fog, s.night * 0.65);

    // Fade in stars & fireflies at dusk/night!
    this.starsMat.opacity = Math.pow(s.night, 1.4) * 0.95;
    this.firefliesMat.opacity = Math.pow(s.night, 1.2) * 0.9;

    // Illuminate EVERY building window, pavilion lantern, entrance lamp, arch fairy light & streetlamp!
    const glowAmount = THREE.MathUtils.smoothstep(s.night, 0.15, 0.85);
    this.ctx.nightGlows.forEach((g) => {
      g.material.emissiveIntensity = g.maxIntensity * glowAmount;
      g.material.color.copy(g.baseColor).lerp(g.emissiveColor, glowAmount * 0.72);
    });
    this.ctx.nightLights.forEach((l) => {
      l.light.intensity = l.maxIntensity * glowAmount;
    });
  }

  public setShowLabels(show: boolean) {
    this.showLabels = show;
    this.updateLabels();
  }

  public setSelectedLocation(id: string | null) {
    this.selectedId = id;
    this.updateLabels();
  }

  public flyToLocation(id: string) {
    const loc = this.locationMap.get(id);
    if (!loc) return;
    const tx = loc.position[0] + (loc.targetOffset?.[0] ?? 0);
    const ty = loc.position[1] + (loc.targetOffset?.[1] ?? 0.6);
    const tz = loc.position[2] + (loc.targetOffset?.[2] ?? 0);
    this.flyTargetLook = new THREE.Vector3(tx, ty, tz);
    this.flyTargetPos = new THREE.Vector3(
      loc.position[0] + loc.cameraOffset[0],
      loc.position[1] + loc.cameraOffset[1],
      loc.position[2] + loc.cameraOffset[2],
    );
    this.selectedId = id;
    this.updateLabels();
  }

  public resetView() {
    this.flyTargetPos = new THREE.Vector3(...OVERVIEW_CAMERA.position);
    this.flyTargetLook = new THREE.Vector3(...OVERVIEW_CAMERA.target);
    this.selectedId = null;
    this.updateLabels();
  }

  private handleResize() {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.updateLabels();
  }

  private updateLabels() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const camPos = this.camera.position;

    for (let i = 0; i < FARM_LOCATIONS.length; i++) {
      const loc = FARM_LOCATIONS[i];
      const el = this.labelCallbacks.getLabelElement(loc.id);
      if (!el) continue;

      if (!this.showLabels) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }

      _projVec.set(loc.position[0], loc.position[1] + loc.labelOffset, loc.position[2]);
      const dist = camPos.distanceTo(_projVec);
      _projVec.project(this.camera);

      // Hide if behind camera or far out of bounds
      if (
        _projVec.z > 1 ||
        _projVec.z < -1 ||
        _projVec.x < -1.06 ||
        _projVec.x > 1.06 ||
        _projVec.y < -1.06 ||
        _projVec.y > 1.08
      ) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }

      const sx = (_projVec.x * 0.5 + 0.5) * w;
      const sy = (-_projVec.y * 0.5 + 0.5) * h;
      const isSelected = loc.id === this.selectedId;
      const scale = isSelected
        ? 1.08
        : THREE.MathUtils.clamp(1.06 - (dist - 16) * 0.0085, 0.78, 1.0);

      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%) scale(${scale.toFixed(2)})`;
      el.style.zIndex = isSelected ? '35' : String(Math.round(Math.max(1, 30 - dist * 0.35)));
      el.style.opacity = isSelected ? '1' : dist > 78 ? '0.65' : '0.96';
      el.style.pointerEvents = 'auto';
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private startLoop() {
    this.stopLoop();
    this.lastTime = performance.now();
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.08, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.elapsed += dt;

      // Smooth water ripple scroll
      this.ctx.waterTexture.offset.y -= dt * 0.12;
      this.ctx.waterTexture.offset.x += dt * 0.03;

      // Swim fish smoothly inside each pond
      for (let i = 0; i < this.ctx.animatedFish.length; i++) {
        const f = this.ctx.animatedFish[i];
        const a = this.elapsed * f.speed + f.phase;
        const nx = Math.cos(a) * f.rx;
        const nz = Math.sin(a) * f.rz;
        f.mesh.position.x = nx;
        f.mesh.position.z = nz;
        const dx = -Math.sin(a) * f.rx;
        const dz = Math.cos(a) * f.rz;
        f.mesh.rotation.y = Math.atan2(dx, dz);
      }

      // Cute subtle bobbing/pecking/wiggling animals
      for (let i = 0; i < this.ctx.animatedActors.length; i++) {
        const act = this.ctx.animatedActors[i];
        const t = this.elapsed * act.speed + act.phase;
        if (act.type === 'bob') {
          act.mesh.position.y = act.baseY + Math.max(0, Math.sin(t)) * 0.08;
        } else if (act.type === 'peck') {
          act.mesh.rotation.x = Math.max(0, Math.sin(t * 1.4)) * 0.25;
        } else if (act.type === 'wiggle') {
          act.mesh.rotation.y = act.baseRot + Math.sin(t * 0.7) * 0.16;
        }
      }

      // Gentle drifting clouds
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        c.position.x += dt * (c.userData.speed as number);
        if (c.position.x > 64) c.position.x = -64;
      }

      // Subtle floating fireflies at night
      if (this.nightFactor > 0.1) {
        const arr = this.fireflies.geometry.attributes.position.array as Float32Array;
        for (let i = 0; i < arr.length / 3; i++) {
          const i3 = i * 3;
          arr[i3] = this.fireflyBase[i3] + Math.sin(this.elapsed * 0.8 + i) * 0.65;
          arr[i3 + 1] = this.fireflyBase[i3 + 1] + Math.cos(this.elapsed * 1.2 + i * 1.7) * 0.4;
          arr[i3 + 2] = this.fireflyBase[i3 + 2] + Math.cos(this.elapsed * 0.7 + i * 0.9) * 0.65;
        }
        this.fireflies.geometry.attributes.position.needsUpdate = true;
      }

      // Smooth exponential damping camera fly-to
      if (this.flyTargetPos && this.flyTargetLook) {
        const lambda = this.isSoftwareGl ? 10 : 5.2;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.flyTargetPos.x, lambda, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.flyTargetPos.y, lambda, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.flyTargetPos.z, lambda, dt);

        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.flyTargetLook.x, lambda, dt);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.flyTargetLook.y, lambda, dt);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.flyTargetLook.z, lambda, dt);

        if (
          this.camera.position.distanceTo(this.flyTargetPos) < 0.08 &&
          this.controls.target.distanceTo(this.flyTargetLook) < 0.06
        ) {
          this.flyTargetPos = null;
          this.flyTargetLook = null;
        }
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this.updateLabels();

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private stopLoop() {
    if (this.frameId) {
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
      this.frameId = 0;
    }
  }

  public dispose() {
    this.disposed = true;
    this.stopLoop();
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.ctx.geometriesToDispose.forEach((g) => g.dispose());
    this.ctx.materialsToDispose.forEach((m) => m.dispose());
    this.ctx.texturesToDispose.forEach((t) => t.dispose());

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
