import * as THREE from 'three';
import { createWoodSignTexture } from './textures';

export interface NightWindowRef {
  material: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  emissiveColor: THREE.Color;
  maxIntensity: number;
}

export interface AnimatedFish {
  mesh: THREE.Group;
  centerX: number;
  centerZ: number;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
}

export interface AnimatedActor {
  mesh: THREE.Object3D;
  type: 'bob' | 'sway' | 'peck' | 'wiggle';
  baseY: number;
  baseRot: number;
  speed: number;
  phase: number;
}

export interface FarmBuildContext {
  maxAnisotropy: number;
  waterTexture: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  nightGlows: NightWindowRef[];
  nightLights: { light: THREE.PointLight; maxIntensity: number }[];
  animatedFish: AnimatedFish[];
  animatedActors: AnimatedActor[];
  materialsToDispose: THREE.Material[];
  geometriesToDispose: THREE.BufferGeometry[];
  texturesToDispose: THREE.Texture[];
}

function makeMat(
  ctx: FarmBuildContext,
  params: THREE.MeshStandardMaterialParameters,
): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    flatShading: true,
    roughness: 0.78,
    metalness: 0.04,
    ...params,
  });
  ctx.materialsToDispose.push(m);
  return m;
}

function makeGeo<T extends THREE.BufferGeometry>(ctx: FarmBuildContext, g: T): T {
  ctx.geometriesToDispose.push(g);
  return g;
}

function enableShadow(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

export function addContactShadow(
  ctx: FarmBuildContext,
  group: THREE.Group,
  width: number,
  depth: number,
  opacity = 0.65,
) {
  const geo = makeGeo(ctx, new THREE.PlaneGeometry(width, depth));
  const mat = new THREE.MeshBasicMaterial({
    map: ctx.contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity,
  });
  ctx.materialsToDispose.push(mat);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  group.add(mesh);
}

function addNightWindow(
  ctx: FarmBuildContext,
  parent: THREE.Object3D,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotY = 0,
  frameColor = 0xffffff,
  glowHex = 0xffcf6b,
  maxIntensity = 2.4,
) {
  const frameMat = makeMat(ctx, { color: frameColor, roughness: 0.65 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7ec3e8,
    roughness: 0.2,
    metalness: 0.15,
    emissive: new THREE.Color(glowHex),
    emissiveIntensity: 0,
  });
  ctx.materialsToDispose.push(glassMat);
  ctx.nightGlows.push({
    material: glassMat,
    baseColor: new THREE.Color(0x7ec3e8),
    emissiveColor: new THREE.Color(glowHex),
    maxIntensity,
  });

  const g = new THREE.Group();
  const frame = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.12)), frameMat);
  const glass = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(w, h, 0.14)), glassMat);
  const barH = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(w + 0.04, 0.06, 0.17)), frameMat);
  const barV = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.06, h + 0.04, 0.17)), frameMat);
  g.add(frame, glass, barH, barV);
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  parent.add(g);
}

function addNightBulb(
  ctx: FarmBuildContext,
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  radius = 0.16,
  glowHex = 0xffd27a,
  maxEmissive = 3.2,
  withPointLight = false,
  lightIntensity = 7,
  lightDistance = 12,
) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    roughness: 0.25,
    metalness: 0.05,
    emissive: new THREE.Color(glowHex),
    emissiveIntensity: 0.08,
  });
  ctx.materialsToDispose.push(mat);
  ctx.nightGlows.push({
    material: mat,
    baseColor: new THREE.Color(0xfff3c4),
    emissiveColor: new THREE.Color(glowHex),
    maxIntensity: maxEmissive,
  });
  const bulb = new THREE.Mesh(makeGeo(ctx, new THREE.IcosahedronGeometry(radius, 0)), mat);
  bulb.position.set(x, y, z);
  parent.add(bulb);

  if (withPointLight) {
    const pt = new THREE.PointLight(glowHex, 0, lightDistance, 1.5);
    pt.position.set(x, y - 0.05, z);
    parent.add(pt);
    ctx.nightLights.push({ light: pt, maxIntensity: lightIntensity });
  }
  return bulb;
}

// ---------- Signs & Fences ----------

export function buildWoodenSign(
  ctx: FarmBuildContext,
  lines: string[],
  width: number,
  height: number,
  postHeight: number,
  options?: {
    bgTop?: string;
    bgBottom?: string;
    textColor?: string;
    fontSize?: number;
    withLight?: boolean;
  },
): THREE.Group {
  const group = new THREE.Group();
  const postMat = makeMat(ctx, { color: 0x8b4a20, roughness: 0.88 });
  const capMat = makeMat(ctx, { color: 0x6b3413, roughness: 0.8 });
  const boardBackMat = makeMat(ctx, { color: 0x7c3f18, roughness: 0.85 });

  const tex = createWoodSignTexture(
    lines,
    {
      width: 512,
      height: Math.round((height / width) * 512),
      bgTop: options?.bgTop,
      bgBottom: options?.bgBottom,
      textColor: options?.textColor,
      fontSize: options?.fontSize,
    },
    ctx.maxAnisotropy,
  );
  ctx.texturesToDispose.push(tex);
  const faceMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.72,
    metalness: 0.02,
  });
  ctx.materialsToDispose.push(faceMat);

  const postOffsetX = width * 0.36;
  const postGeo = makeGeo(ctx, new THREE.BoxGeometry(0.32, postHeight, 0.32));
  [-postOffsetX, postOffsetX].forEach((px) => {
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(px, postHeight / 2, -0.04);
    group.add(post);

    const cap = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.42, 0.14, 0.42)), capMat);
    cap.position.set(px, postHeight + 0.06, -0.04);
    group.add(cap);
  });

  // Main board body
  const boardGeo = makeGeo(ctx, new THREE.BoxGeometry(width, height, 0.24));
  const board = new THREE.Mesh(boardGeo, [
    boardBackMat,
    boardBackMat,
    boardBackMat,
    boardBackMat,
    faceMat,
    faceMat,
  ]);
  board.position.set(0, postHeight - height * 0.46, 0.12);
  group.add(board);

  // Cute grassy base tufts
  const tuftMat = makeMat(ctx, { color: 0x4eab3c, roughness: 0.85 });
  for (let i = 0; i < 6; i++) {
    const cone = new THREE.Mesh(makeGeo(ctx, new THREE.ConeGeometry(0.16, 0.42, 5)), tuftMat);
    cone.position.set(
      (i % 2 === 0 ? -postOffsetX : postOffsetX) + (Math.random() - 0.5) * 0.6,
      0.2,
      (Math.random() - 0.5) * 0.4,
    );
    cone.rotation.z = (Math.random() - 0.5) * 0.3;
    group.add(cone);
  }

  // Optional warm little lamps flanking the entrance sign
  if (options?.withLight) {
    const armMat = makeMat(ctx, { color: 0x4b3621, roughness: 0.55, metalness: 0.35 });
    [-postOffsetX, postOffsetX].forEach((px, idx) => {
      const arm = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.1, 0.1, 0.55)), armMat);
      arm.position.set(px, postHeight - 0.18, 0.32);
      group.add(arm);
      const hood = new THREE.Mesh(makeGeo(ctx, new THREE.ConeGeometry(0.24, 0.2, 6)), armMat);
      hood.position.set(px, postHeight - 0.26, 0.52);
      group.add(hood);
      addNightBulb(ctx, group, px, postHeight - 0.42, 0.52, 0.14, 0xffd166, 3.0, idx === 0, 8, 12);
    });
  }

  addContactShadow(ctx, group, width + 1.2, 2.2, 0.6);
  enableShadow(group, true, true);
  return group;
}

export function buildFenceSegment(ctx: FarmBuildContext, length: number): THREE.Group {
  const group = new THREE.Group();
  const woodMain = makeMat(ctx, { color: 0xc87d3b, roughness: 0.85 });
  const woodAlt = makeMat(ctx, { color: 0xb1682b, roughness: 0.86 });
  const railMat = makeMat(ctx, { color: 0x8f4e1d, roughness: 0.88 });

  // Horizontal rails
  [0.55, 1.35].forEach((ry) => {
    const rail = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(length, 0.18, 0.16)), railMat);
    rail.position.set(0, ry, -0.06);
    group.add(rail);
  });

  // Vertical rounded-top pickets
  const picketCount = Math.max(3, Math.floor(length / 0.52));
  const step = length / picketCount;
  for (let i = 0; i < picketCount; i++) {
    const px = -length / 2 + step * (i + 0.5);
    const h = 1.68 + (i % 3 === 1 ? 0.14 : i % 2 === 0 ? 0.04 : -0.06);
    const picket = new THREE.Mesh(
      makeGeo(ctx, new THREE.BoxGeometry(0.36, h, 0.14)),
      i % 2 === 0 ? woodMain : woodAlt,
    );
    picket.position.set(px, h / 2, 0.04);
    group.add(picket);

    const tip = new THREE.Mesh(
      makeGeo(ctx, new THREE.ConeGeometry(0.24, 0.24, 4)),
      i % 2 === 0 ? woodMain : woodAlt,
    );
    tip.rotation.y = Math.PI / 4;
    tip.position.set(px, h + 0.11, 0.04);
    group.add(tip);
  }

  // Thick end posts
  [-length / 2, length / 2].forEach((px) => {
    const post = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.32, 2.05, 0.32)), railMat);
    post.position.set(px, 1.02, 0);
    group.add(post);
  });

  enableShadow(group, true, true);
  return group;
}

// ---------- Center Zone ----------

export function buildCoralVineArch(ctx: FarmBuildContext): THREE.Group {
  const group = new THREE.Group();
  const frameMat = makeMat(ctx, { color: 0xf4eee5, roughness: 0.55, metalness: 0.12 });
  const leafDark = makeMat(ctx, { color: 0x2f8545, roughness: 0.85 });
  const leafBright = makeMat(ctx, { color: 0x4fb358, roughness: 0.82 });
  const flowerPink = makeMat(ctx, { color: 0xff6da6, roughness: 0.65 });
  const flowerLight = makeMat(ctx, { color: 0xffb3cf, roughness: 0.65 });
  const flowerDeep = makeMat(ctx, { color: 0xe63b7e, roughness: 0.68 });
  const baseMat = makeMat(ctx, { color: 0xb97542, roughness: 0.8 });

  // Terracotta planter bases on both legs
  [-2.05, 2.05].forEach((x) => {
    const box = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.85, 0.58, 1.15)), baseMat);
    box.position.set(x, 0.29, 0);
    group.add(box);
    const soil = new THREE.Mesh(
      makeGeo(ctx, new THREE.BoxGeometry(0.72, 0.1, 1.0)),
      makeMat(ctx, { color: 0x5f3c23, roughness: 0.95 }),
    );
    soil.position.set(x, 0.6, 0);
    group.add(soil);
  });

  // Trellis legs (front & back pairs)
  [-2.05, 2.05].forEach((x) => {
    [-0.36, 0.36].forEach((z) => {
      const leg = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.08, 0.08, 2.1, 6)), frameMat);
      leg.position.set(x, 1.35, z);
      group.add(leg);
    });
  });

  // Arched top rails
  [-0.36, 0.36].forEach((z) => {
    const arch = new THREE.Mesh(makeGeo(ctx, new THREE.TorusGeometry(2.05, 0.08, 6, 18, Math.PI)), frameMat);
    arch.position.set(0, 2.38, z);
    group.add(arch);
  });

  // Cross slats along arch
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI;
    const x = Math.cos(a) * 2.05;
    const y = 2.38 + Math.sin(a) * 2.05;
    const bar = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.08, 0.08, 0.8)), frameMat);
    bar.position.set(x, y, 0);
    group.add(bar);
  }

  // Lush foliage & coral vine pink flower clusters draping over arch
  const leafGeo = makeGeo(ctx, new THREE.DodecahedronGeometry(0.32, 0));
  const flowerGeo = makeGeo(ctx, new THREE.IcosahedronGeometry(0.18, 0));
  const flowers = [flowerPink, flowerLight, flowerDeep];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    const a = t * Math.PI;
    const r = 2.08 + Math.sin(i * 2.7) * 0.14;
    const cx = Math.cos(a) * r;
    const cy = 2.38 + Math.sin(a) * r;
    const cz = (i % 2 === 0 ? 1 : -1) * (0.28 + (i % 3) * 0.12);

    const leaf = new THREE.Mesh(leafGeo, i % 2 === 0 ? leafDark : leafBright);
    leaf.position.set(cx, cy, cz);
    leaf.scale.setScalar(0.8 + (i % 3) * 0.25);
    group.add(leaf);

    for (let f = 0; f < 2; f++) {
      const fl = new THREE.Mesh(flowerGeo, flowers[(i + f) % flowers.length]);
      fl.position.set(
        cx + Math.cos(i * 1.9 + f) * 0.26,
        cy + Math.sin(i * 1.3 + f) * 0.2,
        cz + (f === 0 ? 0.22 : -0.22),
      );
      fl.scale.setScalar(0.75 + ((i + f) % 3) * 0.22);
      group.add(fl);
    }

    // Fairy lights along the arch that sparkle at night
    if (i % 3 === 0) {
      addNightBulb(
        ctx,
        group,
        Math.cos(a) * 1.9,
        2.32 + Math.sin(a) * 1.9,
        i % 2 === 0 ? 0.44 : -0.44,
        0.09,
        0xffe49e,
        3.2,
        i === 12,
        10,
        13,
      );
    }
  }

  // Side climbing foliage on pillars
  [-2.05, 2.05].forEach((sideX, sIdx) => {
    for (let h = 0; h < 6; h++) {
      const ly = 0.8 + h * 0.28;
      const leaf = new THREE.Mesh(leafGeo, h % 2 === 0 ? leafBright : leafDark);
      leaf.position.set(sideX + (sIdx === 0 ? -0.14 : 0.14), ly, (h % 2 === 0 ? 0.35 : -0.35));
      leaf.scale.setScalar(0.72);
      group.add(leaf);
      const fl = new THREE.Mesh(flowerGeo, flowers[h % 3]);
      fl.position.set(sideX + (sIdx === 0 ? -0.24 : 0.24), ly + 0.08, (h % 2 === 0 ? 0.46 : -0.46));
      group.add(fl);
    }
  });

  addContactShadow(ctx, group, 5.6, 2.6, 0.55);
  enableShadow(group, true, true);
  return group;
}

export function buildChrysanthemumGarden(ctx: FarmBuildContext): THREE.Group {
  const group = new THREE.Group();
  const bedMat = makeMat(ctx, { color: 0x8d5b32, roughness: 0.88 });
  const soilMat = makeMat(ctx, { color: 0x5c3a21, roughness: 0.95 });
  const stemMat = makeMat(ctx, { color: 0x3b8c3b, roughness: 0.85 });
  const petalYellow = makeMat(ctx, { color: 0xfacc15, roughness: 0.58 });
  const petalGold = makeMat(ctx, { color: 0xf59e0b, roughness: 0.6 });
  const centerMat = makeMat(ctx, { color: 0xb45309, roughness: 0.72 });
  const potMat = makeMat(ctx, { color: 0xc96b42, roughness: 0.76 });

  // Raised planter box
  const frame = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(2.8, 0.34, 2.4)), bedMat);
  frame.position.y = 0.17;
  group.add(frame);
  const soil = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(2.54, 0.12, 2.14)), soilMat);
  soil.position.y = 0.35;
  group.add(soil);

  // Cute dense golden chrysanthemum flowers
  const bloomGeo = makeGeo(ctx, new THREE.IcosahedronGeometry(0.2, 0));
  for (let gx = -1; gx <= 1; gx += 0.66) {
    for (let gz = -0.8; gz <= 0.8; gz += 0.65) {
      const h = 0.55 + Math.random() * 0.65;
      const stem = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.035, 0.045, h, 5)), stemMat);
      stem.position.set(gx, 0.36 + h / 2, gz);
      group.add(stem);

      const bloom = new THREE.Mesh(bloomGeo, (gx + gz) > 0 ? petalYellow : petalGold);
      bloom.position.set(gx, 0.38 + h, gz);
      bloom.scale.set(1.2, 0.72, 1.2);
      group.add(bloom);

      const dot = new THREE.Mesh(makeGeo(ctx, new THREE.SphereGeometry(0.08, 6, 5)), centerMat);
      dot.position.set(gx, 0.45 + h, gz);
      group.add(dot);
    }
  }

  // Tiered ceramic pots on side matching PDF
  [
    [-1.75, 0, 0.5, 0.9],
    [-1.85, 0, -0.45, 1.15],
  ].forEach(([px, py, pz, s]) => {
    const pot = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.28 * s, 0.2 * s, 0.38 * s, 7)), potMat);
    pot.position.set(px, py + 0.19 * s, pz);
    group.add(pot);
    const bush = new THREE.Mesh(makeGeo(ctx, new THREE.DodecahedronGeometry(0.32 * s, 0)), stemMat);
    bush.position.set(px, py + 0.52 * s, pz);
    group.add(bush);
    for (let k = 0; k < 3; k++) {
      const fl = new THREE.Mesh(bloomGeo, k % 2 === 0 ? petalYellow : petalGold);
      fl.position.set(px + Math.cos(k * 2.1) * 0.18 * s, py + 0.74 * s, pz + Math.sin(k * 2.1) * 0.18 * s);
      group.add(fl);
    }
  });

  addContactShadow(ctx, group, 4.4, 3.2, 0.55);
  enableShadow(group, true, true);
  return group;
}

export function buildLimeGarden(ctx: FarmBuildContext): THREE.Group {
  const group = new THREE.Group();
  const potMat = makeMat(ctx, { color: 0xc25e36, roughness: 0.74 });
  const soilMat = makeMat(ctx, { color: 0x5c3c24, roughness: 0.95 });
  const trunkMat = makeMat(ctx, { color: 0x7c4f2b, roughness: 0.9 });
  const leafMat = makeMat(ctx, { color: 0x3b9d3f, roughness: 0.76 });
  const limeMat = makeMat(ctx, { color: 0xa3e635, roughness: 0.42 });

  const potCoords = [
    [-0.85, 0.55, 0.95],
    [0.75, 0.5, 1.08],
    [0.0, -0.75, 1.2],
  ];

  potCoords.forEach(([px, pz, scale]) => {
    const pot = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.46 * scale, 0.34 * scale, 0.52 * scale, 8)), potMat);
    pot.position.set(px, 0.26 * scale, pz);
    group.add(pot);

    const rim = new THREE.Mesh(makeGeo(ctx, new THREE.TorusGeometry(0.46 * scale, 0.06 * scale, 6, 8)), potMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(px, 0.5 * scale, pz);
    group.add(rim);

    const soil = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.4 * scale, 0.4 * scale, 0.08, 8)), soilMat);
    soil.position.set(px, 0.49 * scale, pz);
    group.add(soil);

    const trunk = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.06 * scale, 0.09 * scale, 0.95 * scale, 6)), trunkMat);
    trunk.position.set(px, 0.92 * scale, pz);
    group.add(trunk);

    const crown = new THREE.Mesh(makeGeo(ctx, new THREE.DodecahedronGeometry(0.68 * scale, 0)), leafMat);
    crown.position.set(px, 1.56 * scale, pz);
    crown.scale.set(1.05, 0.95, 1.05);
    group.add(crown);

    // Bright green hanging limes!
    for (let l = 0; l < 5; l++) {
      const a = (l / 5) * Math.PI * 2 + scale;
      const lime = new THREE.Mesh(makeGeo(ctx, new THREE.IcosahedronGeometry(0.11 * scale, 0)), limeMat);
      lime.position.set(px + Math.cos(a) * 0.56 * scale, (1.42 + (l % 2) * 0.22) * scale, pz + Math.sin(a) * 0.56 * scale);
      group.add(lime);
    }
  });

  addContactShadow(ctx, group, 3.6, 3.2, 0.55);
  enableShadow(group, true, true);
  return group;
}

// ---------- Left Zone Buildings & Ponds ----------

export function buildThaiPavilion(ctx: FarmBuildContext): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = makeMat(ctx, { color: 0xb0b8b0, roughness: 0.9 });
  const woodMat = makeMat(ctx, { color: 0x7c4824, roughness: 0.8 });
  const woodLight = makeMat(ctx, { color: 0xa46636, roughness: 0.78 });
  const roofGreen = makeMat(ctx, { color: 0x2f8e68, roughness: 0.62 });
  const roofTrim = makeMat(ctx, { color: 0xe5b84b, roughness: 0.42, metalness: 0.4 });

  // Raised octagonal deck base
  const deck = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(2.55, 2.75, 0.45, 8)), stoneMat);
  deck.position.y = 0.225;
  group.add(deck);

  const floor = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(2.35, 2.35, 0.14, 8)), woodLight);
  floor.position.y = 0.48;
  group.add(floor);

  // Small front step
  const step = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(1.4, 0.22, 0.55)), stoneMat);
  step.position.set(0, 0.11, 2.68);
  group.add(step);

  // 6 sturdy wooden pillars
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const px = Math.cos(a) * 1.95;
    const pz = Math.sin(a) * 1.95;
    const pillar = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.11, 0.13, 2.2, 6)), woodMat);
    pillar.position.set(px, 1.6, pz);
    group.add(pillar);
  }

  // Railings & benches around 5 sides (leave front open)
  for (let i = 0; i < 6; i++) {
    if (i === 1) continue; // front entrance
    const a1 = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const a2 = ((i + 1) / 6) * Math.PI * 2 + Math.PI / 6;
    const mx = ((Math.cos(a1) + Math.cos(a2)) / 2) * 1.92;
    const mz = ((Math.sin(a1) + Math.sin(a2)) / 2) * 1.92;
    const bench = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(1.6, 0.14, 0.46)), woodLight);
    bench.position.set(mx * 0.85, 0.9, mz * 0.85);
    bench.rotation.y = -((a1 + a2) / 2) + Math.PI / 2;
    group.add(bench);

    const rail = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(1.9, 0.1, 0.1)), woodMat);
    rail.position.set(mx, 1.38, mz);
    rail.rotation.y = -((a1 + a2) / 2) + Math.PI / 2;
    group.add(rail);
  }

  // Sweeping two-tier jade Thai roof
  const lowerRoof = new THREE.Mesh(makeGeo(ctx, new THREE.ConeGeometry(3.25, 1.35, 8)), roofGreen);
  lowerRoof.position.y = 3.22;
  group.add(lowerRoof);

  const upperRoof = new THREE.Mesh(makeGeo(ctx, new THREE.ConeGeometry(1.6, 1.15, 8)), roofGreen);
  upperRoof.position.y = 4.02;
  group.add(upperRoof);

  const finial = new THREE.Mesh(makeGeo(ctx, new THREE.ConeGeometry(0.18, 0.85, 6)), roofTrim);
  finial.position.y = 4.82;
  group.add(finial);

  const rimBand = new THREE.Mesh(makeGeo(ctx, new THREE.TorusGeometry(3.05, 0.08, 5, 8)), roofTrim);
  rimBand.rotation.x = Math.PI / 2;
  rimBand.rotation.z = Math.PI / 8;
  rimBand.position.y = 2.6;
  group.add(rimBand);

  // Hanging glowing lantern inside pavilion
  const cord = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.03, 0.03, 0.55, 5)), woodMat);
  cord.position.set(0, 2.55, 0);
  group.add(cord);
  addNightBulb(ctx, group, 0, 2.18, 0, 0.24, 0xffcc66, 3.6, true, 16, 14);

  addContactShadow(ctx, group, 6.4, 6.4, 0.65);
  enableShadow(group, true, true);
  return group;
}

export function buildFishPond(
  ctx: FarmBuildContext,
  rx: number,
  rz: number,
  variant: 'koi' | 'catfish',
  worldX: number,
  worldZ: number,
): THREE.Group {
  const group = new THREE.Group();
  const bankMat = makeMat(ctx, { color: 0xcfa56f, roughness: 0.92 });
  const rockMat = makeMat(ctx, { color: 0x8b959a, roughness: 0.88 });
  const padMat = makeMat(ctx, { color: 0x3f9f46, roughness: 0.72 });
  const reedMat = makeMat(ctx, { color: 0x5d8d35, roughness: 0.85 });
  const lotusMat = makeMat(ctx, { color: 0xff8ab8, roughness: 0.6 });

  // Sand/earth outer rim
  const rim = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(rx + 0.45, rx + 0.68, 0.26, 14)), bankMat);
  rim.scale.set(1, 1, rz / rx);
  rim.position.y = 0.06;
  group.add(rim);

  // Animated water surface
  const waterMat = new THREE.MeshStandardMaterial({
    map: ctx.waterTexture,
    color: variant === 'catfish' ? 0x2299aa : 0x38bdf8,
    roughness: 0.24,
    metalness: 0.12,
  });
  ctx.materialsToDispose.push(waterMat);
  const water = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(rx, rx, 0.22, 14)), waterMat);
  water.scale.set(1, 1, rz / rx);
  water.position.y = 0.1;
  group.add(water);

  // Decorative stones around rim
  const rockGeo = makeGeo(ctx, new THREE.DodecahedronGeometry(0.28, 0));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.2;
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.set(
      Math.cos(a) * (rx + 0.2),
      0.16,
      Math.sin(a) * (rz + 0.2),
    );
    rock.scale.set(0.8 + (i % 3) * 0.25, 0.6 + (i % 2) * 0.25, 0.8 + (i % 2) * 0.2);
    group.add(rock);
  }

  // Tall grass reeds along back edge
  for (let r = 0; r < 6; r++) {
    const a = -Math.PI * 0.85 + r * 0.26;
    const blade = new THREE.Mesh(makeGeo(ctx, new THREE.ConeGeometry(0.08, 0.85 + (r % 2) * 0.28, 4)), reedMat);
    blade.position.set(Math.cos(a) * (rx + 0.1), 0.45, Math.sin(a) * (rz + 0.1));
    blade.rotation.z = (r % 2 === 0 ? 1 : -1) * 0.15;
    group.add(blade);
  }

  // Lily pads & lotus flower
  for (let p = 0; p < 3; p++) {
    const px = (p - 1) * (rx * 0.42);
    const pz = ((p % 2) - 0.5) * (rz * 0.52);
    const pad = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.32, 0.32, 0.04, 8, 1, false, 0, Math.PI * 1.85)), padMat);
    pad.position.set(px, 0.24, pz);
    pad.rotation.y = p * 2;
    group.add(pad);

    if (p === 1) {
      const lotus = new THREE.Mesh(makeGeo(ctx, new THREE.IcosahedronGeometry(0.14, 0)), lotusMat);
      lotus.position.set(px, 0.32, pz);
      lotus.scale.set(1.1, 0.7, 1.1);
      group.add(lotus);
    }
  }

  // Swimming low-poly fish
  const fishCount = 3;
  const fishColors = variant === 'catfish' ? [0x3b4856, 0x4b5563, 0x334155] : [0xf97316, 0xfacc15, 0xf43f5e];
  for (let f = 0; f < fishCount; f++) {
    const fg = new THREE.Group();
    const fMat = makeMat(ctx, { color: fishColors[f % fishColors.length], roughness: 0.4 });
    const body = new THREE.Mesh(makeGeo(ctx, new THREE.ConeGeometry(0.13, 0.42, 5)), fMat);
    body.rotation.x = Math.PI / 2;
    fg.add(body);
    const tail = new THREE.Mesh(makeGeo(ctx, new THREE.ConeGeometry(0.12, 0.2, 4)), fMat);
    tail.rotation.x = -Math.PI / 2;
    tail.position.z = -0.22;
    fg.add(tail);
    fg.position.set(0, 0.24, 0);
    group.add(fg);

    ctx.animatedFish.push({
      mesh: fg,
      centerX: worldX * 0, // local inside group
      centerZ: worldZ * 0,
      rx: rx * 0.48,
      rz: rz * 0.45,
      speed: 0.55 + f * 0.18,
      phase: f * 2.1,
    });
  }

  enableShadow(group, false, true);
  return group;
}

export function buildFrogPond(ctx: FarmBuildContext): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = makeMat(ctx, { color: 0x7b868e, roughness: 0.9 });
  const padMat = makeMat(ctx, { color: 0x3ea342, roughness: 0.72 });
  const frogMat = makeMat(ctx, { color: 0x65d34f, roughness: 0.52 });
  const frogBelly = makeMat(ctx, { color: 0xd9f99d, roughness: 0.65 });
  const eyeWhite = makeMat(ctx, { color: 0xffffff, roughness: 0.25 });
  const eyeDark = makeMat(ctx, { color: 0x111827, roughness: 0.2 });

  const waterMat = new THREE.MeshStandardMaterial({
    map: ctx.waterTexture,
    color: 0x22c5d3,
    roughness: 0.24,
    metalness: 0.1,
  });
  ctx.materialsToDispose.push(waterMat);
  const water = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(1.7, 1.7, 0.22, 12)), waterMat);
  water.position.y = 0.11;
  group.add(water);

  // Cute stone ring
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const stone = new THREE.Mesh(makeGeo(ctx, new THREE.DodecahedronGeometry(0.32, 0)), stoneMat);
    stone.position.set(Math.cos(a) * 1.78, 0.2, Math.sin(a) * 1.78);
    stone.scale.set(1.0, 0.68, 0.85);
    group.add(stone);
  }

  // Two cute plump green low-poly frogs sitting on lily pads
  [
    [-0.48, 0.25, 0.7],
    [0.55, -0.35, -1.6],
  ].forEach(([fx, fz, rotY], idx) => {
    const pad = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.55, 0.55, 0.05, 9, 1, false, 0, Math.PI * 1.85)), padMat);
    pad.position.set(fx, 0.25, fz);
    pad.rotation.y = rotY;
    group.add(pad);

    const frog = new THREE.Group();
    const body = new THREE.Mesh(makeGeo(ctx, new THREE.IcosahedronGeometry(0.24, 0)), frogMat);
    body.scale.set(1.15, 0.82, 1.0);
    body.position.y = 0.2;
    frog.add(body);
    const belly = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.26, 0.12, 0.26)), frogBelly);
    belly.position.set(0, 0.12, 0.1);
    frog.add(belly);
    [-0.13, 0.13].forEach((ex) => {
      const e = new THREE.Mesh(makeGeo(ctx, new THREE.SphereGeometry(0.08, 6, 5)), eyeWhite);
      e.position.set(ex, 0.36, 0.14);
      frog.add(e);
      const pupil = new THREE.Mesh(makeGeo(ctx, new THREE.SphereGeometry(0.04, 5, 4)), eyeDark);
      pupil.position.set(ex, 0.37, 0.2);
      frog.add(pupil);
    });
    frog.position.set(fx, 0.27, fz);
    frog.rotation.y = rotY;
    group.add(frog);

    ctx.animatedActors.push({
      mesh: frog,
      type: 'bob',
      baseY: 0.27,
      baseRot: rotY,
      speed: 2.2 + idx * 0.7,
      phase: idx * 1.8,
    });
  });

  enableShadow(group, true, true);
  return group;
}

export function buildPigPen(ctx: FarmBuildContext): THREE.Group {
  const group = new THREE.Group();
  const groundMat = makeMat(ctx, { color: 0xb98c58, roughness: 0.96 });
  const mudMat = makeMat(ctx, { color: 0x7c5332, roughness: 0.88 });
  const fenceMat = makeMat(ctx, { color: 0xc28044, roughness: 0.84 });
  const roofMat = makeMat(ctx, { color: 0xd97706, roughness: 0.7 });
  const pigPink = makeMat(ctx, { color: 0xffa8c2, roughness: 0.68 });
  const snoutMat = makeMat(ctx, { color: 0xf472a0, roughness: 0.62 });
  const eyeMat = makeMat(ctx, { color: 0x1f2937, roughness: 0.2 });

  // Ground pad
  const pad = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(4.4, 0.14, 3.6)), groundMat);
  pad.position.y = 0.07;
  group.add(pad);

  const mud = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(1.1, 1.1, 0.08, 9)), mudMat);
  mud.scale.set(1.2, 1, 0.8);
  mud.position.set(-0.7, 0.13, 0.55);
  group.add(mud);

  // Fence perimeter
  const fencePosts = [
    [-2.05, -1.65],
    [0, -1.65],
    [2.05, -1.65],
    [-2.05, 1.65],
    [0, 1.65],
    [2.05, 1.65],
    [-2.05, 0],
    [2.05, 0],
  ];
  fencePosts.forEach(([px, pz]) => {
    const p = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.18, 1.15, 0.18)), fenceMat);
    p.position.set(px, 0.62, pz);
    group.add(p);
  });
  [0.42, 0.85].forEach((ry) => {
    [-1.65, 1.65].forEach((rz) => {
      const rail = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(4.2, 0.12, 0.1)), fenceMat);
      rail.position.set(0, ry, rz);
      group.add(rail);
    });
    [-2.05, 2.05].forEach((rx) => {
      const rail = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.1, 0.12, 3.4)), fenceMat);
      rail.position.set(rx, ry, 0);
      group.add(rail);
    });
  });

  // Cute shelter roof in back-left corner
  const roof = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(2.4, 0.16, 1.85)), roofMat);
  roof.position.set(-0.95, 1.98, -0.82);
  roof.rotation.x = 0.22;
  group.add(roof);
  [
    [-1.95, -1.55, 2.1],
    [0.05, -1.55, 2.1],
    [-1.95, -0.05, 1.75],
    [0.05, -0.05, 1.75],
  ].forEach(([px, pz, h]) => {
    const post = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.14, h, 0.14)), fenceMat);
    post.position.set(px, h / 2 + 0.1, pz);
    group.add(post);
  });

  // Feeding trough
  const trough = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(1.15, 0.32, 0.45)), fenceMat);
  trough.position.set(1.15, 0.26, -0.95);
  group.add(trough);

  // Adorable low-poly mama pig & baby pig!
  function makePig(scale: number, x: number, z: number, rotY: number) {
    const pg = new THREE.Group();
    const body = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.95, 0.72, 1.35)), pigPink);
    body.position.y = 0.52;
    pg.add(body);
    const head = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.76, 0.68, 0.68)), pigPink);
    head.position.set(0, 0.68, 0.78);
    pg.add(head);
    const snout = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.4, 0.26, 0.18)), snoutMat);
    snout.position.set(0, 0.58, 1.15);
    pg.add(snout);
    [-0.2, 0.2].forEach((ex) => {
      const eye = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.09, 0.09, 0.06)), eyeMat);
      eye.position.set(ex, 0.79, 1.12);
      pg.add(eye);
      const ear = new THREE.Mesh(makeGeo(ctx, new THREE.ConeGeometry(0.14, 0.26, 4)), snoutMat);
      ear.position.set(ex * 1.4, 1.08, 0.72);
      ear.rotation.z = ex > 0 ? -0.35 : 0.35;
      pg.add(ear);
    });
    [
      [-0.28, -0.4],
      [0.28, -0.4],
      [-0.28, 0.42],
      [0.28, 0.42],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.22, 0.28, 0.22)), snoutMat);
      leg.position.set(lx, 0.14, lz);
      pg.add(leg);
    });
    pg.scale.setScalar(scale);
    pg.position.set(x, 0.14, z);
    pg.rotation.y = rotY;
    group.add(pg);
    ctx.animatedActors.push({
      mesh: pg,
      type: 'wiggle',
      baseY: 0.14,
      baseRot: rotY,
      speed: 1.8 + scale,
      phase: x,
    });
  }

  makePig(0.95, 0.72, 0.42, 0.55);
  makePig(0.55, -0.78, 0.48, 1.85);

  addContactShadow(ctx, group, 5.2, 4.4, 0.55);
  enableShadow(group, true, true);
  return group;
}

export function buildCompostShed(ctx: FarmBuildContext): THREE.Group {
  const group = new THREE.Group();
  const baseMat = makeMat(ctx, { color: 0x9ca3af, roughness: 0.9 });
  const wallMat = makeMat(ctx, { color: 0xe6f2f2, roughness: 0.8 });
  const accentMat = makeMat(ctx, { color: 0x2c8c99, roughness: 0.68 });
  const roofMat = makeMat(ctx, { color: 0xe07a3d, roughness: 0.66 });
  const woodMat = makeMat(ctx, { color: 0x8b5a2b, roughness: 0.86 });
  const sackMat = makeMat(ctx, { color: 0xd9b382, roughness: 0.9 });

  const foundation = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(4.2, 0.28, 3.3)), baseMat);
  foundation.position.y = 0.14;
  group.add(foundation);

  const walls = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(3.8, 2.1, 2.9)), wallMat);
  walls.position.y = 1.32;
  group.add(walls);

  // Teal lower wainscoting band
  const band = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(3.86, 0.65, 2.96)), accentMat);
  band.position.y = 0.6;
  group.add(band);

  // Pitched roof
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-2.35, 0);
  roofShape.lineTo(0, 1.25);
  roofShape.lineTo(2.35, 0);
  roofShape.closePath();
  const roofGeo = makeGeo(
    ctx,
    new THREE.ExtrudeGeometry(roofShape, { depth: 3.4, bevelEnabled: false }),
  );
  roofGeo.translate(0, 0, -1.7);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 2.34;
  group.add(roof);

  // Cute chimney
  const chimney = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.45, 1.15, 0.45)), roofMat);
  chimney.position.set(1.15, 3.4, -0.5);
  group.add(chimney);

  // Wide wooden door
  const door = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.95, 1.45, 0.12)), woodMat);
  door.position.set(-0.75, 1.0, 1.46);
  group.add(door);

  // Glowing windows at night
  addNightWindow(ctx, group, 0.68, 0.62, 0.85, 1.5, 1.46, 0, 0x2c8c99);
  addNightWindow(ctx, group, 0.68, 0.62, 1.92, 1.5, 0, Math.PI / 2, 0x2c8c99);
  addNightWindow(ctx, group, 0.68, 0.62, -1.92, 1.5, 0, -Math.PI / 2, 0x2c8c99);

  // Compost bins & fertilizer sacks outside
  for (let s = 0; s < 3; s++) {
    const sack = new THREE.Mesh(makeGeo(ctx, new THREE.DodecahedronGeometry(0.28, 0)), sackMat);
    sack.scale.set(0.9, 1.15, 0.85);
    sack.position.set(0.8 + (s % 2) * 0.48, 0.36 + (s === 2 ? 0.36 : 0), 1.95);
    group.add(sack);
  }

  addNightBulb(ctx, group, -0.75, 1.98, 1.72, 0.12, 0xffd27a, 3.0, true, 7, 10);
  addContactShadow(ctx, group, 5.2, 4.2, 0.65);
  enableShadow(group, true, true);
  return group;
}

export function buildChickenCoop(ctx: FarmBuildContext): THREE.Group {
  const group = new THREE.Group();
  const woodDark = makeMat(ctx, { color: 0x8a5832, roughness: 0.86 });
  const woodLight = makeMat(ctx, { color: 0xc9965d, roughness: 0.82 });
  const roofMat = makeMat(ctx, { color: 0x6b7280, roughness: 0.6, metalness: 0.25 });
  const wireMat = makeMat(ctx, { color: 0xd1d5db, roughness: 0.45, metalness: 0.55 });
  const strawMat = makeMat(ctx, { color: 0xefc358, roughness: 0.92 });
  const henWhite = makeMat(ctx, { color: 0xfffaf0, roughness: 0.72 });
  const henBrown = makeMat(ctx, { color: 0xc26d38, roughness: 0.74 });
  const combRed = makeMat(ctx, { color: 0xe11d48, roughness: 0.55 });
  const beakMat = makeMat(ctx, { color: 0xf59e0b, roughness: 0.5 });

  // Coop base & back box
  const floor = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(3.6, 0.2, 2.4)), woodDark);
  floor.position.y = 0.1;
  group.add(floor);

  const backWall = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(3.4, 2.1, 0.24)), woodLight);
  backWall.position.set(0, 1.2, -1.02);
  group.add(backWall);

  [-1.6, 1.6].forEach((sx) => {
    const side = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.24, 2.1, 2.2)), woodLight);
    side.position.set(sx, 1.2, 0);
    group.add(side);
  });

  // Wire mesh grid bars on front
  for (let i = -1.2; i <= 1.21; i += 0.4) {
    const bar = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.025, 0.025, 1.9, 4)), wireMat);
    bar.position.set(i, 1.15, 1.05);
    group.add(bar);
  }
  const midBar = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(3.4, 0.08, 0.08)), woodDark);
  midBar.position.set(0, 1.15, 1.05);
  group.add(midBar);

  // Slanted corrugated roof
  const roof = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(4.1, 0.18, 2.95)), roofMat);
  roof.position.set(0, 2.38, 0);
  roof.rotation.x = 0.16;
  group.add(roof);

  // Straw inside & small cozy bulb
  const straw = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(2.9, 0.14, 1.7)), strawMat);
  straw.position.set(0, 0.25, -0.1);
  group.add(straw);
  addNightBulb(ctx, group, 0, 2.02, 0.1, 0.14, 0xffd27a, 3.0, true, 7, 9);

  // 3 adorable low-poly chickens pecking in front
  function makeChicken(isBrown: boolean, x: number, z: number, rotY: number) {
    const cg = new THREE.Group();
    const body = new THREE.Mesh(
      makeGeo(ctx, new THREE.BoxGeometry(0.38, 0.34, 0.5)),
      isBrown ? henBrown : henWhite,
    );
    body.position.y = 0.3;
    cg.add(body);
    const head = new THREE.Mesh(
      makeGeo(ctx, new THREE.BoxGeometry(0.24, 0.24, 0.24)),
      isBrown ? henBrown : henWhite,
    );
    head.position.set(0, 0.52, 0.22);
    cg.add(head);
    const comb = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.06, 0.12, 0.14)), combRed);
    comb.position.set(0, 0.68, 0.22);
    cg.add(comb);
    const beak = new THREE.Mesh(makeGeo(ctx, new THREE.ConeGeometry(0.06, 0.14, 4)), beakMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.5, 0.38);
    cg.add(beak);
    [-0.1, 0.1].forEach((lx) => {
      const leg = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.05, 0.18, 0.05)), beakMat);
      leg.position.set(lx, 0.09, 0.02);
      cg.add(leg);
    });
    cg.position.set(x, 0, z);
    cg.rotation.y = rotY;
    group.add(cg);

    ctx.animatedActors.push({
      mesh: cg,
      type: 'peck',
      baseY: 0,
      baseRot: rotY,
      speed: 2.5 + Math.abs(x),
      phase: x * 3,
    });
  }

  makeChicken(false, -0.8, 1.85, 0.6);
  makeChicken(true, 0.15, 2.05, -0.4);
  makeChicken(false, 1.05, 1.72, 1.2);

  addContactShadow(ctx, group, 4.8, 3.8, 0.6);
  enableShadow(group, true, true);
  return group;
}

export function buildMushroomBarn(ctx: FarmBuildContext): THREE.Group {
  const group = new THREE.Group();
  const redWall = makeMat(ctx, { color: 0xb8382c, roughness: 0.78 });
  const trimWhite = makeMat(ctx, { color: 0xfff8ef, roughness: 0.72 });
  const roofDark = makeMat(ctx, { color: 0x5c3428, roughness: 0.72 });
  const metalMat = makeMat(ctx, { color: 0x374151, roughness: 0.35, metalness: 0.7 });
  const capMat = makeMat(ctx, { color: 0xf4e4cf, roughness: 0.8 });
  const logMat = makeMat(ctx, { color: 0x7c4f2b, roughness: 0.92 });

  // Gambrel barn silhouette via ExtrudeGeometry!
  const barnShape = new THREE.Shape();
  barnShape.moveTo(-2.15, 0);
  barnShape.lineTo(2.15, 0);
  barnShape.lineTo(2.15, 2.25);
  barnShape.lineTo(1.52, 3.55);
  barnShape.lineTo(0, 4.35);
  barnShape.lineTo(-1.52, 3.55);
  barnShape.lineTo(-2.15, 2.25);
  barnShape.closePath();

  const bodyGeo = makeGeo(
    ctx,
    new THREE.ExtrudeGeometry(barnShape, { depth: 3.8, bevelEnabled: false }),
  );
  bodyGeo.translate(0, 0, -1.9);
  const body = new THREE.Mesh(bodyGeo, redWall);
  group.add(body);

  // Gambrel roof overhang slab segments
  const roofSegs: [number, number, number, number][] = [
    [-1.92, 2.94, 1.62, 1.12],
    [-0.78, 3.98, 1.82, 0.46],
    [0.78, 3.98, 1.82, -0.46],
    [1.92, 2.94, 1.62, -1.12],
  ];
  roofSegs.forEach(([x, y, w, rot]) => {
    const seg = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(w, 0.2, 4.25)), roofDark);
    seg.position.set(x, y, 0);
    seg.rotation.z = rot;
    group.add(seg);
  });

  // White corner trim posts
  [-2.12, 2.12].forEach((x) => {
    [-1.88, 1.88].forEach((z) => {
      const trim = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.18, 2.25, 0.18)), trimWhite);
      trim.position.set(x, 1.12, z);
      group.add(trim);
    });
  });

  // Iconic double barn doors with white X cross-braces
  const doorFrame = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(1.78, 1.85, 0.14)), trimWhite);
  doorFrame.position.set(0, 0.94, 1.9);
  group.add(doorFrame);
  const doorInner = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(1.5, 1.65, 0.18)), redWall);
  doorInner.position.set(0, 0.92, 1.91);
  group.add(doorInner);
  [-0.38, 0.38].forEach((dx) => {
    const x1 = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.1, 1.68, 0.22)), trimWhite);
    x1.position.set(dx, 0.92, 1.92);
    x1.rotation.z = 0.44;
    group.add(x1);
    const x2 = x1.clone();
    x2.rotation.z = -0.44;
    group.add(x2);
  });

  // Glowing loft hay door window & side windows
  addNightWindow(ctx, group, 0.95, 0.95, 0, 2.95, 1.91, 0, 0xfff8ef, 0xffd068, 2.7);
  addNightWindow(ctx, group, 0.62, 0.62, -1.4, 1.25, 1.91, 0, 0xfff8ef);
  addNightWindow(ctx, group, 0.62, 0.62, 1.4, 1.25, 1.91, 0, 0xfff8ef);
  addNightWindow(ctx, group, 0.68, 0.62, -2.16, 1.35, -0.7, -Math.PI / 2, 0xfff8ef);
  addNightWindow(ctx, group, 0.68, 0.62, 2.16, 1.35, 0.6, Math.PI / 2, 0xfff8ef);

  // Cute weathervane on top
  const vanePole = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.05, 0.05, 0.8, 5)), metalMat);
  vanePole.position.set(0, 4.72, 0);
  group.add(vanePole);
  const vaneArrow = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.75, 0.08, 0.06)), metalMat);
  vaneArrow.position.set(0, 5.05, 0);
  group.add(vaneArrow);

  // Cute mushroom logs & little mushrooms clustered outside!
  for (let m = 0; m < 4; m++) {
    const mx = 2.65 + (m % 2) * 0.55;
    const mz = -0.3 + Math.floor(m / 2) * 0.9;
    const log = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.22, 0.24, 0.85, 6)), logMat);
    log.rotation.z = Math.PI / 2;
    log.position.set(mx, 0.22, mz);
    group.add(log);
    const cap = new THREE.Mesh(makeGeo(ctx, new THREE.ConeGeometry(0.2, 0.16, 6)), capMat);
    cap.position.set(mx, 0.54, mz);
    group.add(cap);
  }

  addNightBulb(ctx, group, 0, 2.02, 2.2, 0.14, 0xffd068, 3.0, true, 10, 12);
  addContactShadow(ctx, group, 6.2, 5.4, 0.68);
  enableShadow(group, true, true);
  return group;
}

export function buildLemongrassField(ctx: FarmBuildContext): THREE.Group {
  const group = new THREE.Group();
  const soilMat = makeMat(ctx, { color: 0x6f4a2a, roughness: 0.96 });
  const bladeA = makeMat(ctx, { color: 0x65a30d, roughness: 0.78 });
  const bladeB = makeMat(ctx, { color: 0x84cc16, roughness: 0.76 });

  const bed = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(4.4, 0.24, 3.2)), soilMat);
  bed.position.y = 0.12;
  group.add(bed);

  const bladeGeo = makeGeo(ctx, new THREE.ConeGeometry(0.11, 1.45, 4));
  for (let r = -1; r <= 1; r++) {
    for (let c = -2; c <= 2; c++) {
      const tuft = new THREE.Group();
      for (let b = 0; b < 5; b++) {
        const blade = new THREE.Mesh(bladeGeo, b % 2 === 0 ? bladeA : bladeB);
        const angle = (b / 5) * Math.PI * 2;
        blade.position.set(Math.cos(angle) * 0.1, 0.72, Math.sin(angle) * 0.1);
        blade.rotation.z = Math.cos(angle) * 0.28;
        blade.rotation.x = Math.sin(angle) * 0.28;
        tuft.add(blade);
      }
      tuft.position.set(c * 0.78, 0.22, r * 0.88);
      group.add(tuft);
    }
  }

  addContactShadow(ctx, group, 5.0, 3.8, 0.45);
  enableShadow(group, true, true);
  return group;
}

export function buildCassavaPlot(ctx: FarmBuildContext): THREE.Group {
  const group = new THREE.Group();
  const soilMat = makeMat(ctx, { color: 0x7b4c28, roughness: 0.96 });
  const stemMat = makeMat(ctx, { color: 0x8f6b47, roughness: 0.9 });
  const leafDark = makeMat(ctx, { color: 0x15803d, roughness: 0.76 });
  const leafMid = makeMat(ctx, { color: 0x22a34a, roughness: 0.74 });

  // Furrowed earth rows
  for (let rz = -1; rz <= 1; rz++) {
    const mound = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(4.2, 0.34, 0.75)), soilMat);
    mound.position.set(0, 0.17, rz * 1.05);
    group.add(mound);

    for (let cx = -1.5; cx <= 1.51; cx += 0.98) {
      const plant = new THREE.Group();
      const stem = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.05, 0.08, 1.3, 5)), stemMat);
      stem.position.y = 0.65;
      plant.add(stem);

      // Palmate radiating leaf crowns
      for (let l = 0; l < 6; l++) {
        const a = (l / 6) * Math.PI * 2;
        const leaf = new THREE.Mesh(makeGeo(ctx, new THREE.ConeGeometry(0.18, 0.78, 4)), l % 2 === 0 ? leafDark : leafMid);
        leaf.position.set(Math.cos(a) * 0.28, 1.28 + (l % 2) * 0.12, Math.sin(a) * 0.28);
        leaf.rotation.z = -Math.cos(a) * 1.15;
        leaf.rotation.x = Math.sin(a) * 1.15;
        plant.add(leaf);
      }
      plant.position.set(cx, 0.32, rz * 1.05);
      group.add(plant);
    }
  }

  addContactShadow(ctx, group, 4.9, 3.8, 0.45);
  enableShadow(group, true, true);
  return group;
}

export function buildVegPatchLeft(ctx: FarmBuildContext): THREE.Group {
  const group = new THREE.Group();
  const soilMat = makeMat(ctx, { color: 0x6b4426, roughness: 0.95 });
  const cabbageMat = makeMat(ctx, { color: 0x4ade80, roughness: 0.76 });
  const lettuceMat = makeMat(ctx, { color: 0x86efac, roughness: 0.74 });
  const carrotTop = makeMat(ctx, { color: 0x22c55e, roughness: 0.76 });
  const carrotMat = makeMat(ctx, { color: 0xf97316, roughness: 0.62 });

  for (let r = -1; r <= 1; r++) {
    const mound = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(3.6, 0.28, 0.76)), soilMat);
    mound.position.set(0, 0.14, r * 0.95);
    group.add(mound);

    for (let cx = -1.35; cx <= 1.36; cx += 0.68) {
      if (r === -1) {
        const cab = new THREE.Mesh(makeGeo(ctx, new THREE.IcosahedronGeometry(0.24, 0)), cabbageMat);
        cab.scale.set(1.1, 0.8, 1.1);
        cab.position.set(cx, 0.42, r * 0.95);
        group.add(cab);
      } else if (r === 0) {
        const letu = new THREE.Mesh(makeGeo(ctx, new THREE.DodecahedronGeometry(0.22, 0)), lettuceMat);
        letu.position.set(cx, 0.44, r * 0.95);
        group.add(letu);
      } else {
        const tip = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.08, 0.05, 0.16, 6)), carrotMat);
        tip.position.set(cx, 0.34, r * 0.95);
        group.add(tip);
        const top = new THREE.Mesh(makeGeo(ctx, new THREE.ConeGeometry(0.14, 0.36, 4)), carrotTop);
        top.position.set(cx, 0.56, r * 0.95);
        group.add(top);
      }
    }
  }

  enableShadow(group, true, true);
  return group;
}

export function buildFarmhouse(ctx: FarmBuildContext): THREE.Group {
  const group = new THREE.Group();
  const baseMat = makeMat(ctx, { color: 0xb8b2a6, roughness: 0.9 });
  const wallMat = makeMat(ctx, { color: 0xfff3dc, roughness: 0.8 });
  const roofMat = makeMat(ctx, { color: 0xe6724c, roughness: 0.66 });
  const roofTrim = makeMat(ctx, { color: 0x9c4221, roughness: 0.72 });
  const woodMat = makeMat(ctx, { color: 0x9b5a2e, roughness: 0.82 });
  const flowerRed = makeMat(ctx, { color: 0xf43f5e, roughness: 0.65 });
  const bushMat = makeMat(ctx, { color: 0x4ca948, roughness: 0.82 });

  // Stone foundation
  const base = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(4.1, 0.32, 3.6)), baseMat);
  base.position.y = 0.16;
  group.add(base);

  // Cream cottage body
  const body = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(3.75, 2.35, 3.25)), wallMat);
  body.position.y = 1.48;
  group.add(body);

  // Pitched cozy roof
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-2.35, 0);
  roofShape.lineTo(0, 1.85);
  roofShape.lineTo(2.35, 0);
  roofShape.closePath();
  const roofGeo = makeGeo(
    ctx,
    new THREE.ExtrudeGeometry(roofShape, { depth: 3.85, bevelEnabled: false }),
  );
  roofGeo.translate(0, 0, -1.925);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 2.6;
  group.add(roof);

  // Ridge cap
  const ridge = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.28, 0.22, 3.92)), roofTrim);
  ridge.position.y = 4.46;
  group.add(ridge);

  // Chimney
  const chimney = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.55, 1.35, 0.55)), roofTrim);
  chimney.position.set(1.15, 3.72, -0.5);
  group.add(chimney);

  // Cute arched wooden door & porch
  const doorFrame = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(1.06, 1.62, 0.14)), roofTrim);
  doorFrame.position.set(0, 1.12, 1.64);
  group.add(doorFrame);
  const door = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.86, 1.48, 0.18)), woodMat);
  door.position.set(0, 1.06, 1.65);
  group.add(door);

  const step = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(1.4, 0.22, 0.72)), baseMat);
  step.position.set(0, 0.11, 2.02);
  group.add(step);

  // Glowing cottage windows all around
  addNightWindow(ctx, group, 0.68, 0.68, -1.12, 1.42, 1.64, 0, 0x9c4221, 0xffd272, 2.8);
  addNightWindow(ctx, group, 0.68, 0.68, 1.12, 1.42, 1.64, 0, 0x9c4221, 0xffd272, 2.8);
  addNightWindow(ctx, group, 0.72, 0.72, 0, 3.2, 1.93, 0, 0x9c4221, 0xffd272, 2.8);
  addNightWindow(ctx, group, 0.78, 0.68, -1.89, 1.5, 0, -Math.PI / 2, 0x9c4221, 0xffd272, 2.8);
  addNightWindow(ctx, group, 0.78, 0.68, 1.89, 1.5, 0, Math.PI / 2, 0x9c4221, 0xffd272, 2.8);
  addNightWindow(ctx, group, 0.78, 0.68, 0, 1.5, -1.64, Math.PI, 0x9c4221, 0xffd272, 2.8);

  // Cute bushes & flower dots around base
  [-1.65, 1.65].forEach((bx) => {
    const bush = new THREE.Mesh(makeGeo(ctx, new THREE.DodecahedronGeometry(0.45, 0)), bushMat);
    bush.position.set(bx, 0.35, 1.85);
    group.add(bush);
    const fl = new THREE.Mesh(makeGeo(ctx, new THREE.IcosahedronGeometry(0.11, 0)), flowerRed);
    fl.position.set(bx + 0.12, 0.68, 2.02);
    group.add(fl);
  });

  // Warm porch lantern
  addNightBulb(ctx, group, 0.78, 1.82, 1.92, 0.14, 0xffcf66, 3.4, true, 12, 13);
  addContactShadow(ctx, group, 5.6, 5.2, 0.65);
  enableShadow(group, true, true);
  return group;
}

export function buildRestroom(ctx: FarmBuildContext): THREE.Group {
  const group = new THREE.Group();
  const baseMat = makeMat(ctx, { color: 0x94a3b8, roughness: 0.85 });
  const bodyMat = makeMat(ctx, { color: 0x60a5fa, roughness: 0.68 });
  const doorMat = makeMat(ctx, { color: 0x3b82f6, roughness: 0.62 });
  const roofMat = makeMat(ctx, { color: 0x1e40af, roughness: 0.6 });
  const trimMat = makeMat(ctx, { color: 0xf8fafc, roughness: 0.68 });

  const tex = createWoodSignTexture(
    ['ห้องน้ำ'],
    {
      width: 256,
      height: 96,
      bgTop: '#1E40AF',
      bgBottom: '#1D4ED8',
      textColor: '#FFFFFF',
      borderColor: '#FFFFFF',
      fontSize: 48,
    },
    ctx.maxAnisotropy,
  );
  ctx.texturesToDispose.push(tex);
  const signMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 });
  ctx.materialsToDispose.push(signMat);

  const base = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(2.3, 0.2, 2.2)), baseMat);
  base.position.y = 0.1;
  group.add(base);

  const body = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(1.95, 2.65, 1.85)), bodyMat);
  body.position.y = 1.52;
  group.add(body);

  const door = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(1.12, 1.98, 0.12)), doorMat);
  door.position.set(0, 1.2, 0.94);
  group.add(door);

  const handle = new THREE.Mesh(makeGeo(ctx, new THREE.SphereGeometry(0.06, 6, 5)), trimMat);
  handle.position.set(0.38, 1.15, 1.03);
  group.add(handle);

  const roof = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(2.28, 0.34, 2.18)), roofMat);
  roof.position.y = 2.98;
  group.add(roof);

  const sign = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(1.22, 0.46, 0.08)), signMat);
  sign.position.set(0, 2.45, 0.96);
  group.add(sign);

  addNightBulb(ctx, group, 0, 2.8, 1.16, 0.11, 0xe0f2fe, 3.0, true, 6, 9);
  addContactShadow(ctx, group, 3.2, 3.0, 0.58);
  enableShadow(group, true, true);
  return group;
}

// ---------- Right Zone ----------

export function buildVegGardenRight(ctx: FarmBuildContext): THREE.Group {
  const group = new THREE.Group();
  const timberMat = makeMat(ctx, { color: 0x9c6639, roughness: 0.88 });
  const soilMat = makeMat(ctx, { color: 0x5c3c24, roughness: 0.95 });
  const pathMat = makeMat(ctx, { color: 0xe6d4b3, roughness: 0.9 });
  const shedMat = makeMat(ctx, { color: 0x5b9bd5, roughness: 0.7 });
  const roofMat = makeMat(ctx, { color: 0x3b6ea5, roughness: 0.65 });
  const cabGreen = makeMat(ctx, { color: 0x4ade80, roughness: 0.76 });
  const darkGreen = makeMat(ctx, { color: 0x16a34a, roughness: 0.76 });
  const tomatoRed = makeMat(ctx, { color: 0xef4444, roughness: 0.5 });
  const sunYellow = makeMat(ctx, { color: 0xfacc15, roughness: 0.55 });
  const sunBrown = makeMat(ctx, { color: 0x713f12, roughness: 0.8 });

  // Main raised timber box matching the lush PDF illustration
  const frame = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(6.6, 0.48, 5.2)), timberMat);
  frame.position.y = 0.24;
  group.add(frame);

  const soil = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(6.1, 0.16, 4.7)), soilMat);
  soil.position.y = 0.44;
  group.add(soil);

  // Inner cross path
  const pX = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(6.12, 0.18, 0.45)), pathMat);
  pX.position.y = 0.45;
  group.add(pX);
  const pZ = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.45, 0.18, 4.72)), pathMat);
  pZ.position.y = 0.45;
  group.add(pZ);

  // Cute tiny blue tool shed in back-left corner
  const shed = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(1.35, 1.35, 1.25)), shedMat);
  shed.position.set(-2.15, 1.18, -1.55);
  group.add(shed);
  const sRoof = new THREE.Mesh(makeGeo(ctx, new THREE.ConeGeometry(1.15, 0.72, 4)), roofMat);
  sRoof.rotation.y = Math.PI / 4;
  sRoof.position.set(-2.15, 2.2, -1.55);
  group.add(sRoof);

  // Cabbages (front-left quadrant)
  for (let cx = -2.3; cx <= -0.9; cx += 0.68) {
    for (let cz = 0.75; cz <= 1.8; cz += 0.65) {
      const cab = new THREE.Mesh(makeGeo(ctx, new THREE.IcosahedronGeometry(0.26, 0)), cabGreen);
      cab.scale.set(1.1, 0.82, 1.1);
      cab.position.set(cx, 0.68, cz);
      group.add(cab);
    }
  }

  // Red tomatoes on stakes (front-right quadrant)
  for (let tx = 0.85; tx <= 2.35; tx += 0.72) {
    for (let tz = 0.8; tz <= 1.7; tz += 0.8) {
      const bush = new THREE.Mesh(makeGeo(ctx, new THREE.DodecahedronGeometry(0.28, 0)), darkGreen);
      bush.position.set(tx, 0.85, tz);
      group.add(bush);
      const tom = new THREE.Mesh(makeGeo(ctx, new THREE.SphereGeometry(0.09, 6, 5)), tomatoRed);
      tom.position.set(tx + 0.16, 0.92, tz + 0.14);
      group.add(tom);
      const tom2 = tom.clone();
      tom2.position.set(tx - 0.15, 0.78, tz + 0.16);
      group.add(tom2);
    }
  }

  // Cheerful sunflowers along the back-right edge!
  for (let i = 0; i < 4; i++) {
    const sx = 0.65 + i * 0.68;
    const sz = -1.65;
    const stalk = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.05, 0.06, 1.45, 5)), darkGreen);
    stalk.position.set(sx, 1.24, sz);
    group.add(stalk);
    const petals = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.32, 0.32, 0.08, 8)), sunYellow);
    petals.rotation.x = Math.PI / 2 - 0.25;
    petals.position.set(sx, 1.98, sz);
    group.add(petals);
    const core = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.16, 0.16, 0.1, 7)), sunBrown);
    core.rotation.x = Math.PI / 2 - 0.25;
    core.position.set(sx, 1.98, sz + 0.02);
    group.add(core);
  }

  addContactShadow(ctx, group, 7.6, 6.2, 0.55);
  enableShadow(group, true, true);
  return group;
}

export function buildBananaTree(ctx: FarmBuildContext, scale = 1): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = makeMat(ctx, { color: 0x89a949, roughness: 0.84 });
  const leafMat = makeMat(ctx, { color: 0x4fb345, roughness: 0.74 });
  const leafDark = makeMat(ctx, { color: 0x368c32, roughness: 0.78 });
  const bananaMat = makeMat(ctx, { color: 0xfacc15, roughness: 0.52 });

  const trunk = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.15, 0.26, 2.75, 6)), trunkMat);
  trunk.position.y = 1.38;
  group.add(trunk);

  // Broad arching banana fronds
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const frond = new THREE.Mesh(
      makeGeo(ctx, new THREE.BoxGeometry(0.46, 0.06, 1.85)),
      i % 2 === 0 ? leafMat : leafDark,
    );
    frond.position.set(Math.cos(a) * 0.82, 2.78 + (i % 2) * 0.18, Math.sin(a) * 0.82);
    frond.rotation.order = 'YXZ';
    frond.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
    frond.rotation.x = 0.42 + (i % 3) * 0.1;
    group.add(frond);
  }

  // Cute hanging yellow banana bunch
  for (let b = 0; b < 3; b++) {
    const tier = new THREE.Mesh(makeGeo(ctx, new THREE.TorusGeometry(0.16, 0.065, 5, 6, Math.PI * 1.2)), bananaMat);
    tier.position.set(0.32, 2.28 - b * 0.16, 0.18);
    tier.rotation.x = Math.PI / 2;
    group.add(tier);
  }

  group.scale.setScalar(scale);
  addContactShadow(ctx, group, 2.4 * scale, 2.4 * scale, 0.5);
  enableShadow(group, true, true);
  return group;
}

export function buildSoursopTree(ctx: FarmBuildContext, scale = 1): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = makeMat(ctx, { color: 0x7c4e2a, roughness: 0.9 });
  const leafA = makeMat(ctx, { color: 0x3b9a43, roughness: 0.8 });
  const leafB = makeMat(ctx, { color: 0x5bbd53, roughness: 0.78 });
  const fruitMat = makeMat(ctx, { color: 0x84cc16, roughness: 0.56 });

  const trunk = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.22, 0.34, 2.25, 6)), trunkMat);
  trunk.position.y = 1.12;
  group.add(trunk);

  const puffs: [number, number, number, number][] = [
    [0, 2.95, 0, 1.38],
    [-0.85, 2.55, 0.45, 0.88],
    [0.85, 2.65, -0.4, 0.95],
    [0.2, 3.65, 0.35, 0.85],
    [-0.35, 2.75, -0.75, 0.85],
  ];
  puffs.forEach(([x, y, z, r], i) => {
    const puff = new THREE.Mesh(makeGeo(ctx, new THREE.IcosahedronGeometry(r, 0)), i % 2 === 0 ? leafA : leafB);
    puff.position.set(x, y, z);
    group.add(puff);
  });

  // Hanging spiky-looking green soursop (ทุเรียนเทศ) fruits
  for (let f = 0; f < 4; f++) {
    const a = (f / 4) * Math.PI * 2 + 0.4;
    const fruit = new THREE.Mesh(makeGeo(ctx, new THREE.IcosahedronGeometry(0.22, 0)), fruitMat);
    fruit.scale.set(0.85, 1.25, 0.85);
    fruit.position.set(Math.cos(a) * 0.95, 2.08 + (f % 2) * 0.25, Math.sin(a) * 0.95);
    group.add(fruit);
  }

  group.scale.setScalar(scale);
  addContactShadow(ctx, group, 3.4 * scale, 3.4 * scale, 0.52);
  enableShadow(group, true, true);
  return group;
}

export function buildBodhiTree(ctx: FarmBuildContext): THREE.Group {
  const group = new THREE.Group();
  const baseMat = makeMat(ctx, { color: 0xc2c5aa, roughness: 0.9 });
  const trunkMat = makeMat(ctx, { color: 0x7c5432, roughness: 0.9 });
  const clothMat = makeMat(ctx, { color: 0xf59e0b, roughness: 0.72 });
  const leafDark = makeMat(ctx, { color: 0x2f853c, roughness: 0.8 });
  const leafMid = makeMat(ctx, { color: 0x4ca948, roughness: 0.78 });
  const leafLight = makeMat(ctx, { color: 0x74c956, roughness: 0.76 });

  // Stone circular bench/planter ring
  const ring = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(2.35, 2.55, 0.46, 10)), baseMat);
  ring.position.y = 0.23;
  group.add(ring);

  // Thick sacred buttressed trunk
  const trunk = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.55, 1.05, 3.4, 7)), trunkMat);
  trunk.position.y = 1.95;
  group.add(trunk);

  // Golden ceremonial ribbon wrapped around trunk
  const ribbon = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.76, 0.82, 0.42, 7)), clothMat);
  ribbon.position.y = 1.75;
  group.add(ribbon);

  // Broad majestic branches & sprawling canopy
  const puffs: [number, number, number, number, THREE.Material][] = [
    [0, 5.15, 0, 2.15, leafMid],
    [-1.75, 4.35, 0.55, 1.65, leafDark],
    [1.82, 4.45, -0.45, 1.72, leafDark],
    [-0.95, 4.75, -1.42, 1.55, leafMid],
    [1.05, 4.82, 1.38, 1.48, leafLight],
    [0.15, 6.22, -0.2, 1.42, leafLight],
    [-1.25, 5.65, 0.25, 1.28, leafLight],
    [1.35, 5.55, 0.35, 1.22, leafMid],
  ];
  puffs.forEach(([x, y, z, r, mat]) => {
    const p = new THREE.Mesh(makeGeo(ctx, new THREE.DodecahedronGeometry(r, 0)), mat);
    p.position.set(x, y, z);
    p.scale.set(1.08, 0.84, 1.08);
    group.add(p);
  });

  // Gentle soft golden lanterns around base stone ring at night
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.6;
    addNightBulb(ctx, group, Math.cos(a) * 2.15, 0.72, Math.sin(a) * 2.15, 0.14, 0xffd27a, 3.0, i === 0, 8, 11);
  }

  addContactShadow(ctx, group, 7.6, 7.6, 0.68);
  enableShadow(group, true, true);
  return group;
}

export function buildCanalAndBridge(ctx: FarmBuildContext): THREE.Group {
  const group = new THREE.Group();
  const bankMat = makeMat(ctx, { color: 0xdfb479, roughness: 0.92 });
  const rockMat = makeMat(ctx, { color: 0x8d99a0, roughness: 0.88 });
  const bridgeWood = makeMat(ctx, { color: 0x9c5a2c, roughness: 0.8 });
  const railWood = makeMat(ctx, { color: 0x6f3b19, roughness: 0.82 });
  const padMat = makeMat(ctx, { color: 0x3ea642, roughness: 0.72 });

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(6.2, 0.08, 10.6),
    new THREE.Vector3(10.2, 0.08, 9.2),
    new THREE.Vector3(13.8, 0.08, 5.2),
    new THREE.Vector3(17.6, 0.08, 1.8),
    new THREE.Vector3(21.2, 0.08, -2.8),
  ]);

  const samples = 26;
  const pts = curve.getPoints(samples);
  const up = new THREE.Vector3(0, 1, 0);

  // Build sandy outer bank strip & inner smooth water ribbon
  function makeRibbon(halfWidth: number, y: number, material: THREE.Material) {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= samples; i++) {
      const p = pts[i];
      const t = curve.getTangent(i / samples).normalize();
      const side = new THREE.Vector3().crossVectors(up, t).normalize();
      const l = p.clone().addScaledVector(side, halfWidth);
      const r = p.clone().addScaledVector(side, -halfWidth);
      positions.push(l.x, y, l.z, r.x, y, r.z);
      const v = (i / samples) * 4;
      uvs.push(0, v, 1, v);
      if (i < samples) {
        const idx = i * 2;
        indices.push(idx, idx + 1, idx + 2, idx + 1, idx + 3, idx + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    ctx.geometriesToDispose.push(geo);
    return new THREE.Mesh(geo, material);
  }

  const banks = makeRibbon(1.92, 0.08, bankMat);
  const waterMat = new THREE.MeshStandardMaterial({
    map: ctx.waterTexture,
    color: 0x38bdf8,
    roughness: 0.22,
    metalness: 0.14,
  });
  ctx.materialsToDispose.push(waterMat);
  const water = makeRibbon(1.38, 0.12, waterMat);
  group.add(banks, water);

  // Pebbles along canal banks
  const pebbleGeo = makeGeo(ctx, new THREE.DodecahedronGeometry(0.24, 0));
  for (let i = 0; i < samples; i += 2) {
    const p = pts[i];
    const t = curve.getTangent(i / samples).normalize();
    const side = new THREE.Vector3().crossVectors(up, t).normalize();
    const dir = i % 4 === 0 ? 1 : -1;
    const rock = new THREE.Mesh(pebbleGeo, rockMat);
    rock.position.copy(p).addScaledVector(side, dir * 1.72);
    rock.position.y = 0.15;
    rock.scale.set(0.9 + (i % 3) * 0.25, 0.55, 0.8 + (i % 2) * 0.3);
    group.add(rock);
  }

  // Lily pads floating along canal
  [4, 11, 20].forEach((idx) => {
    const p = pts[idx];
    const pad = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.32, 0.32, 0.04, 8)), padMat);
    pad.position.set(p.x, 0.16, p.z);
    group.add(pad);
  });

  // Cute arched wooden footbridge crossing mid-canal
  const bridge = new THREE.Group();
  for (let i = -3; i <= 3; i++) {
    const archY = 0.44 - (i * i) * 0.025;
    const plank = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.42, 0.1, 2.0)), bridgeWood);
    plank.position.set(i * 0.48, archY, 0);
    plank.rotation.z = -i * 0.06;
    bridge.add(plank);
  }
  [-0.92, 0.92].forEach((rz) => {
    [-1.4, -0.45, 0.45, 1.4].forEach((px) => {
      const post = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(0.12, 0.82, 0.12)), railWood);
      post.position.set(px, 0.72, rz);
      bridge.add(post);
    });
    const rail = new THREE.Mesh(makeGeo(ctx, new THREE.BoxGeometry(3.1, 0.1, 0.1)), railWood);
    rail.position.set(0, 1.1, rz);
    bridge.add(rail);
  });
  bridge.position.set(13.8, 0.08, 5.2);
  bridge.rotation.y = Math.PI / 4;
  group.add(bridge);

  enableShadow(group, true, true);
  return group;
}

// ---------- Streetlamps ----------

export function buildStreetLamp(ctx: FarmBuildContext, withPointLight = false): THREE.Group {
  const group = new THREE.Group();
  const baseMat = makeMat(ctx, { color: 0x6b7280, roughness: 0.85 });
  const poleMat = makeMat(ctx, { color: 0x5c3820, roughness: 0.72 });
  const capMat = makeMat(ctx, { color: 0x374151, roughness: 0.45, metalness: 0.5 });

  const base = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.2, 0.26, 0.28, 6)), baseMat);
  base.position.y = 0.14;
  group.add(base);

  const pole = new THREE.Mesh(makeGeo(ctx, new THREE.CylinderGeometry(0.08, 0.11, 2.75, 6)), poleMat);
  pole.position.y = 1.62;
  group.add(pole);

  const cap = new THREE.Mesh(makeGeo(ctx, new THREE.ConeGeometry(0.32, 0.22, 6)), capMat);
  cap.position.y = 3.16;
  group.add(cap);

  addNightBulb(ctx, group, 0, 2.92, 0, 0.17, 0xffd275, 3.8, withPointLight, 11, 14);
  enableShadow(group, true, true);
  return group;
}
