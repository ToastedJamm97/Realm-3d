import * as THREE from 'three';
import { ITEMS, TAILED_BEASTS } from './data';
import { ProceduralTexturePack } from './textures3d';
import { LootTier, PlayerState } from './types';

function getWeaponTierHex(tier?: LootTier): number {
  switch (tier) {
    case 'Iron':
      return 0xdbeafe;
    case 'Steel':
      return 0x38bdf8;
    case 'Mythril':
      return 0x34d399;
    case 'Legendary':
      return 0xfb923c;
    case 'God':
      return 0xfef08a;
    default:
      return 0xd97706;
  }
}

function createSculptedBladeGeo(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.055, 0.08);
  shape.lineTo(0.045, 0.82);
  shape.lineTo(0, 1.02);
  shape.lineTo(-0.045, 0.82);
  shape.lineTo(-0.055, 0.08);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  geo.center();
  geo.rotateX(Math.PI / 2);
  return geo;
}

function createCurvedCloakGeo(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.68, 1.05, 6, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i); // +0.525 top .. -0.525 bottom
    const t = (0.525 - y) / 1.05; // 0 top .. 1 bottom
    // Flare wider near hem and curve gently backward
    pos.setX(i, x * (0.72 + t * 0.55));
    const zCurve = -t * t * 0.28 + Math.cos(x * 4.5) * 0.035 * t;
    pos.setZ(i, zCurve);
  }
  geo.translate(0, -0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

function createOrganicRockGeo(radius: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n =
      1 +
      0.22 * Math.sin(vx * 3.1 + seed) * Math.cos(vy * 2.7 - seed) +
      0.14 * Math.sin(vz * 4.2 + seed * 1.7);
    pos.setXYZ(i, vx * n, vy * n, vz * n);
  }
  geo.computeVertexNormals();
  return geo;
}

function createKatanaBladeGeo(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.036, 0.04);
  shape.lineTo(0.042, 0.52);
  shape.lineTo(0.068, 0.92);
  shape.lineTo(0.045, 1.12);
  shape.lineTo(0.008, 0.92);
  shape.lineTo(-0.012, 0.52);
  shape.lineTo(-0.014, 0.04);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  geo.center();
  geo.rotateX(Math.PI / 2);
  return geo;
}

function createShinobiCoatTailGeo(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.84, 1.05, 8, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = (0.525 - y) / 1.05; // 0 top .. 1 bottom
    pos.setX(i, x * (0.7 + t * 0.62));
    const zCurve = -t * t * 0.34 + Math.sin(x * 6.5) * 0.04 * t;
    pos.setZ(i, zCurve);
  }
  geo.translate(0, -0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

function createJadeEmblemTexture(bgColor: string, metalRim = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 128, 64);

  if (metalRim) {
    const grad = ctx.createLinearGradient(0, 0, 128, 64);
    grad.addColorStop(0, '#94a3b8');
    grad.addColorStop(0.5, '#cbd5e1');
    grad.addColorStop(1, '#64748b');
    ctx.fillStyle = grad;
    ctx.fillRect(4, 4, 120, 56);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 120, 56);

    // Side rivets
    ctx.fillStyle = '#475569';
    for (const rx of [14, 114]) {
      for (const ry of [14, 50]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Hidden Jade Swirl Emblem
  ctx.save();
  ctx.translate(64, 34);
  ctx.strokeStyle = '#22c55e';
  ctx.shadowColor = '#4ade80';
  ctx.shadowBlur = 8;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let a = 0; a < Math.PI * 3.15; a += 0.14) {
    const r = 1.8 + a * 1.95;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r * 0.85;
    if (a === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Leaf tail
  ctx.beginPath();
  ctx.moveTo(15, -3);
  ctx.lineTo(25, -13);
  ctx.lineTo(13, -11);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createKurogankaiFaceTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e5b896';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle nose/cheek shading
  ctx.fillStyle = 'rgba(130, 82, 58, 0.22)';
  ctx.fillRect(123, 124, 10, 32);

  // Dark blood/shadow Kurogankai markings streaming down from eyes
  ctx.strokeStyle = '#180c1c';
  ctx.lineCap = 'round';
  for (const ex of [92, 164]) {
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(ex, 128);
    ctx.lineTo(ex + (ex < 128 ? -4 : 5), 166);
    ctx.stroke();

    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(ex + (ex < 128 ? 8 : -8), 129);
    ctx.lineTo(ex + (ex < 128 ? 10 : -11), 154);
    ctx.stroke();

    // Glowing Violet 2-Tomoe Kurogankai Eye
    ctx.fillStyle = '#0f0a14';
    ctx.beginPath();
    ctx.ellipse(ex, 118, 16, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#a855f7';
    ctx.beginPath();
    ctx.arc(ex, 118, 8.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1e1b29';
    ctx.beginPath();
    ctx.arc(ex, 118, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // 2 Tomoe dots
    ctx.fillStyle = '#09050f';
    ctx.beginPath();
    ctx.arc(ex - 4.5, 115, 1.8, 0, Math.PI * 2);
    ctx.arc(ex + 4.5, 121, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Eye catchlight
    ctx.fillStyle = '#f5d0fe';
    ctx.beginPath();
    ctx.arc(ex - 2.5, 115, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Serious mouth line
  ctx.strokeStyle = '#8b5a42';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(116, 174);
  ctx.lineTo(140, 173);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface Hero3DRig {
  root: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  cloak: THREE.Mesh;
  auraRing: THREE.Mesh;
  triggerSlash: (comboStep?: number) => void;
  triggerSkillPose: () => void;
  triggerHitRecoil: () => void;
  setVoidStepState: (charging: boolean, chargeRatio: number, dashing: boolean) => void;
  setBerserkState: (active: boolean) => void;
  setGuardState: (guarding: boolean, parryWindow: boolean) => void;
  updateVisuals: (player: PlayerState) => void;
  animate: (dt: number, isMoving: boolean, elapsed: number) => void;
  dispose: () => void;
}

export function createHero3D(
  initialPlayer: PlayerState,
  tex?: ProceduralTexturePack
): Hero3DRig {
  const root = new THREE.Group();

  // Contact shadow disc
  const shadowGeo = new THREE.CircleGeometry(0.68, 24);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    })
  );
  shadow.position.y = 0.03;
  root.add(shadow);

  // Ground Black Lightning Aura Ring
  const auraGeo = new THREE.RingGeometry(0.68, 0.9, 32);
  auraGeo.rotateX(-Math.PI / 2);
  const auraMat = new THREE.MeshBasicMaterial({
    color: 0x9333ea,
    transparent: true,
    opacity: 0.25,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const auraRing = new THREE.Mesh(auraGeo, auraMat);
  auraRing.position.y = 0.05;
  root.add(auraRing);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const fabricMap = tex?.fabricAlbedo || null;
  const metalMap = tex?.metalAlbedo || null;

  const trenchMat = new THREE.MeshStandardMaterial({
    color: 0x13151d,
    roughness: 0.82,
    metalness: 0.08,
    map: fabricMap,
  });
  const cloakMat = new THREE.MeshStandardMaterial({
    color: 0x0e1017,
    roughness: 0.86,
    metalness: 0.05,
    side: THREE.DoubleSide,
    map: fabricMap,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x171820,
    roughness: 0.72,
    metalness: 0.15,
    map: fabricMap,
  });
  const bracerMat = new THREE.MeshStandardMaterial({
    color: 0x262936,
    roughness: 0.34,
    metalness: 0.74,
    map: metalMap,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x1e1d26,
    roughness: 0.65,
    metalness: 0.16,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x0b0c12,
    roughness: 0.72,
    metalness: 0.14,
  });

  const faceTex = createKurogankaiFaceTexture();
  const faceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: faceTex,
    roughness: 0.62,
    metalness: 0.02,
  });

  const plateTex = createJadeEmblemTexture('#64748b', true);
  const headbandPlateMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    map: plateTex,
    metalness: 0.86,
    roughness: 0.22,
  });

  const sleeveCrestTex = createJadeEmblemTexture('#13151d', false);
  const sleeveCrestMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: sleeveCrestTex,
    roughness: 0.75,
  });

  // 1. Dark Shinobi Boots & Legs
  const makeLeg = (xOff: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOff, 0.65, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.27, 6, 10), trenchMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    const bootProfile = [
      new THREE.Vector2(0, -0.65),
      new THREE.Vector2(0.125, -0.65),
      new THREE.Vector2(0.108, -0.44),
      new THREE.Vector2(0.128, -0.34),
      new THREE.Vector2(0.098, -0.34),
    ];
    const boot = new THREE.Mesh(new THREE.LatheGeometry(bootProfile, 12), bootMat);
    boot.castShadow = true;
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), bootMat);
    toe.scale.set(0.95, 0.62, 1.35);
    toe.position.set(0, -0.58, 0.07);
    leg.add(thigh, boot, toe);
    return leg;
  };
  const leftLeg = makeLeg(-0.17);
  const rightLeg = makeLeg(0.17);
  bodyGroup.add(leftLeg, rightLeg);

  // 2. Sculpted Black Shinobi Trench Coat Torso + High Upturned Collar
  const torsoProfile = [
    new THREE.Vector2(0.35, 0.42),
    new THREE.Vector2(0.24, 0.74),
    new THREE.Vector2(0.29, 1.06),
    new THREE.Vector2(0.28, 1.25),
    new THREE.Vector2(0.18, 1.31),
  ];
  const tunicTorso = new THREE.Mesh(new THREE.LatheGeometry(torsoProfile, 16), trenchMat);
  tunicTorso.scale.set(1.06, 1, 0.78);
  tunicTorso.castShadow = true;
  bodyGroup.add(tunicTorso);

  // Signature High Upturned Trench Collar covering lower chin/neck
  const collarProfile = [
    new THREE.Vector2(0.19, 1.22),
    new THREE.Vector2(0.24, 1.34),
    new THREE.Vector2(0.28, 1.46),
    new THREE.Vector2(0.25, 1.47),
    new THREE.Vector2(0.21, 1.34),
  ];
  const highCollar = new THREE.Mesh(
    new THREE.LatheGeometry(collarProfile, 16, Math.PI * 0.14, Math.PI * 1.72),
    trenchMat
  );
  highCollar.rotation.y = Math.PI * 0.5;
  highCollar.castShadow = true;
  bodyGroup.add(highCollar);

  // Dark Utility Belt + Silver Buckle
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.045, 8, 18), leatherMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.04, 0.8, 1);
  belt.position.y = 0.78;
  bodyGroup.add(belt);

  const buckle = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.055, 0),
    bracerMat
  );
  buckle.position.set(0, 0.78, 0.22);
  bodyGroup.add(buckle);

  // Flowing Jagged Black Trench Cloak Tails
  const cloak = new THREE.Mesh(createShinobiCoatTailGeo(), cloakMat);
  cloak.position.set(0, 1.26, -0.2);
  cloak.rotation.x = 0.16;
  cloak.castShadow = true;
  bodyGroup.add(cloak);

  // 3. Sculpted Head + Kurogankai Face + Hidden Jade Headband + Spiky Black Hair
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.52, 0.02);
  bodyGroup.add(headGroup);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 14), faceMat);
  headMesh.scale.set(0.92, 1.04, 0.96);
  headMesh.rotation.y = -Math.PI / 2;
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Glowing 3D Violet Eye Accents so Kurogankai pops from camera distance
  const eyeGlowMat = new THREE.MeshBasicMaterial({ color: 0xc084fc });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeGlowMat);
  eyeL.position.set(-0.072, 0.015, 0.194);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.072;
  headGroup.add(eyeL, eyeR);

  // Dark Cloth Forehead Headband Band
  const bandRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.214, 0.212, 0.088, 18, 1, true),
    leatherMat
  );
  bandRing.position.set(0, 0.095, 0);
  bandRing.rotation.x = -0.06;
  headGroup.add(bandRing);

  // Brushed Steel Forehead Plate with Hidden Jade Swirl
  const plateGeo = new THREE.CylinderGeometry(
    0.222,
    0.222,
    0.078,
    12,
    1,
    true,
    -0.46,
    0.92
  );
  const foreheadPlate = new THREE.Mesh(plateGeo, headbandPlateMat);
  foreheadPlate.position.set(0, 0.095, 0.004);
  foreheadPlate.rotation.x = -0.06;
  headGroup.add(foreheadPlate);

  // Fluttering Back Headband Ties
  const tieGeo = new THREE.ConeGeometry(0.032, 0.34, 5);
  const tieL = new THREE.Mesh(tieGeo, leatherMat);
  tieL.position.set(-0.08, 0.04, -0.32);
  tieL.rotation.x = -Math.PI * 0.68;
  tieL.rotation.z = 0.25;
  const tieR = tieL.clone();
  tieR.position.x = 0.08;
  tieR.rotation.z = -0.25;
  headGroup.add(tieL, tieR);

  // Multi-Layered Spiky Windswept Raven-Black Hair
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.222, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.64),
    hairMat
  );
  hairCap.position.set(0, 0.04, -0.02);
  hairCap.rotation.x = -0.22;
  headGroup.add(hairCap);

  const spikeConfigs: Array<{ pos: [number, number, number]; rot: [number, number, number]; r: number; h: number }> = [
    // Crown & Top swept spikes
    { pos: [0, 0.26, -0.03], rot: [-0.35, 0, 0], r: 0.085, h: 0.32 },
    { pos: [-0.1, 0.24, -0.02], rot: [-0.28, 0, 0.45], r: 0.078, h: 0.3 },
    { pos: [0.1, 0.24, -0.02], rot: [-0.28, 0, -0.45], r: 0.078, h: 0.3 },
    { pos: [-0.17, 0.19, -0.06], rot: [-0.45, 0, 0.78], r: 0.072, h: 0.28 },
    { pos: [0.17, 0.19, -0.06], rot: [-0.45, 0, -0.78], r: 0.072, h: 0.28 },
    // Back windswept mane spikes
    { pos: [0, 0.16, -0.22], rot: [-1.1, 0, 0], r: 0.09, h: 0.34 },
    { pos: [-0.13, 0.13, -0.2], rot: [-1.05, 0.25, 0.55], r: 0.078, h: 0.3 },
    { pos: [0.13, 0.13, -0.2], rot: [-1.05, -0.25, -0.55], r: 0.078, h: 0.3 },
    { pos: [-0.14, 0.0, -0.21], rot: [-1.35, 0.2, 0.48], r: 0.072, h: 0.27 },
    { pos: [0.14, 0.0, -0.21], rot: [-1.35, -0.2, -0.48], r: 0.072, h: 0.27 },
    // Side temple & forehead framing locks
    { pos: [-0.18, 0.05, 0.08], rot: [0.45, 0, 0.85], r: 0.055, h: 0.24 },
    { pos: [0.18, 0.05, 0.08], rot: [0.45, 0, -0.85], r: 0.055, h: 0.24 },
    { pos: [-0.11, 0.16, 0.16], rot: [1.1, 0, 0.35], r: 0.048, h: 0.21 },
    { pos: [0.11, 0.16, 0.16], rot: [1.1, 0, -0.35], r: 0.048, h: 0.21 },
    { pos: [0.02, 0.18, 0.18], rot: [1.25, 0, -0.12], r: 0.042, h: 0.19 },
  ];
  for (const s of spikeConfigs) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(s.r, s.h, 5), hairMat);
    spike.position.set(...s.pos);
    spike.rotation.set(...s.rot);
    spike.castShadow = true;
    headGroup.add(spike);
  }

  // 4. Sculpted Sleeves, Armored Shinobi Bracers & Jade Sleeve Patch
  const makeArm = (xOff: number, isLeft: boolean) => {
    const arm = new THREE.Group();
    arm.position.set(xOff, 1.19, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.25, 6, 10), trenchMat);
    sleeve.position.y = -0.17;
    sleeve.castShadow = true;
    const bracer = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.2, 6, 10), bracerMat);
    bracer.position.y = -0.41;
    arm.add(sleeve, bracer);

    if (isLeft) {
      // Hidden Jade Emblem patch on left sleeve
      const patch = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.085), sleeveCrestMat);
      patch.position.set(-0.098, -0.15, 0);
      patch.rotation.y = -Math.PI / 2;
      arm.add(patch);
    }
    return arm;
  };
  const leftArm = makeArm(-0.37, true);
  const rightArm = makeArm(0.37, false);

  // 5. Custom Curved Katana — Raikō in Right Hand
  const swordGroup = new THREE.Group();
  swordGroup.position.set(0, -0.5, 0.1);
  const tsuba = new THREE.Mesh(
    new THREE.CylinderGeometry(0.082, 0.082, 0.02, 12),
    new THREE.MeshStandardMaterial({ color: 0xa855f7, metalness: 0.88, roughness: 0.22 })
  );
  tsuba.rotation.x = Math.PI / 2;
  tsuba.position.z = 0.08;

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.24, 8), leatherMat);
  grip.rotation.x = Math.PI / 2;
  grip.position.z = -0.04;

  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    metalness: 0.92,
    roughness: 0.14,
    emissive: 0x7e22ce,
    emissiveIntensity: 0.42,
    map: metalMap,
  });
  const bladeMesh = new THREE.Mesh(createKatanaBladeGeo(), bladeMat);
  bladeMesh.position.z = 0.62;
  bladeMesh.castShadow = true;
  swordGroup.add(tsuba, grip, bladeMesh);
  rightArm.add(swordGroup);

  bodyGroup.add(leftArm, rightArm);

  // 6. Dark Path: Crackling Dark-Purple & Black Lightning Arcs
  const lightningGroup = new THREE.Group();
  const lightningMat = new THREE.MeshBasicMaterial({
    color: 0x7e22ce,
    transparent: true,
    opacity: 0.88,
  });
  const blackLightningMat = new THREE.MeshBasicMaterial({
    color: 0x06020e,
    transparent: true,
    opacity: 0.96,
  });
  const arcCurves = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.46, 0.65, -0.15),
      new THREE.Vector3(-0.56, 0.95, 0.12),
      new THREE.Vector3(-0.4, 1.25, -0.05),
      new THREE.Vector3(-0.52, 1.56, 0.14),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.45, 0.55, 0.18),
      new THREE.Vector3(0.58, 0.92, -0.08),
      new THREE.Vector3(0.42, 1.28, 0.16),
      new THREE.Vector3(0.5, 1.58, -0.1),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.25, 0.22, -0.35),
      new THREE.Vector3(0.05, 0.68, -0.46),
      new THREE.Vector3(0.28, 1.15, -0.36),
    ]),
  ];
  const bolts: THREE.Group[] = [];
  for (const c of arcCurves) {
    const pair = new THREE.Group();
    const purpleArc = new THREE.Mesh(
      new THREE.TubeGeometry(c, 12, 0.024, 5, false),
      lightningMat
    );
    const blackCore = new THREE.Mesh(
      new THREE.TubeGeometry(c, 12, 0.013, 5, false),
      blackLightningMat
    );
    pair.add(purpleArc, blackCore);
    lightningGroup.add(pair);
    bolts.push(pair);
  }
  bodyGroup.add(lightningGroup);

  // 6b. Light Path: Level-Scaling Golden Aura Ribbons & Sacred Halo
  const lightAuraGroup = new THREE.Group();
  const goldenAuraMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.45,
  });
  const goldenRibbonCurves = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.48, 0.12, 0.15),
      new THREE.Vector3(-0.55, 0.72, -0.15),
      new THREE.Vector3(-0.36, 1.38, 0.12),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.48, 0.12, -0.15),
      new THREE.Vector3(0.55, 0.72, 0.15),
      new THREE.Vector3(0.36, 1.38, -0.12),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.1, -0.46),
      new THREE.Vector3(0.18, 0.78, -0.48),
      new THREE.Vector3(-0.12, 1.44, -0.38),
    ]),
  ];
  for (const gc of goldenRibbonCurves) {
    const ribbon = new THREE.Mesh(
      new THREE.TubeGeometry(gc, 14, 0.02, 6, false),
      goldenAuraMat
    );
    lightAuraGroup.add(ribbon);
  }
  lightAuraGroup.visible = false;
  bodyGroup.add(lightAuraGroup);

  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 0.46, -0.02);
  haloGroup.rotation.x = -0.16;
  const haloInnerMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.9,
  });
  const haloOuterMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.72,
  });
  const haloInnerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.31, 0.022, 8, 28),
    haloInnerMat
  );
  haloInnerRing.rotation.x = Math.PI / 2;
  const haloOuterRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.012, 6, 32),
    haloOuterMat
  );
  haloOuterRing.rotation.x = Math.PI / 2;
  haloGroup.add(haloInnerRing, haloOuterRing);
  const haloStarGeo = new THREE.OctahedronGeometry(0.044, 0);
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2;
    const star = new THREE.Mesh(haloStarGeo, haloInnerMat);
    star.position.set(Math.cos(ang) * 0.42, 0, Math.sin(ang) * 0.42);
    haloGroup.add(star);
  }
  haloGroup.visible = false;
  headGroup.add(haloGroup);

  // 7. Real-time Guard / Parry Energy Barrier Sphere
  const guardDomeMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    wireframe: true,
    depthWrite: false,
  });
  const guardDome = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), guardDomeMat);
  guardDome.position.y = 1.05;
  guardDome.visible = false;
  root.add(guardDome);

  let walkPhase = 0;
  let slashTimer = 0;
  let slashDuration = 0.28;
  let slashComboStep = 0;
  let skillTimer = 0;
  let hitTimer = 0;
  let isGuarding = false;
  let isVoidCharging = false;
  let voidChargeRatio = 0;
  let isVoidDashing = false;
  let isBerserkActive = false;
  let currentPath: 'Light' | 'Dark' = initialPlayer.originPath;
  let currentLevel = initialPlayer.level;
  let baseBladeEmissive = 0.35;
  let baseAuraOpacity = 0.26;
  let baseAuraHex = 0x581c87;
  let baseAuraScale = 1.0;
  let baseLightningHex = 0x7e22ce;

  const triggerSlash = (comboStep = 0) => {
    slashComboStep = ((comboStep % 3) + 3) % 3;
    slashDuration = slashComboStep === 2 ? 0.36 : 0.28;
    slashTimer = slashDuration;
  };

  const triggerSkillPose = () => {
    skillTimer = 0.42;
  };

  const triggerHitRecoil = () => {
    hitTimer = 0.24;
  };

  const setVoidStepState = (charging: boolean, chargeRatio: number, dashing: boolean) => {
    isVoidCharging = charging;
    voidChargeRatio = Math.max(0, Math.min(1, chargeRatio));
    isVoidDashing = dashing;
  };

  const setBerserkState = (active: boolean) => {
    isBerserkActive = active && currentPath === 'Dark';
  };

  const setGuardState = (guarding: boolean, parryWindow: boolean) => {
    isGuarding = guarding;
    guardDome.visible = guarding;
    if (guarding) {
      guardDomeMat.color.setHex(parryWindow ? 0xfef08a : 0x38bdf8);
      guardDomeMat.opacity = parryWindow ? 0.55 : 0.28;
    }
  };

  const updateVisuals = (player: PlayerState) => {
    currentPath = player.originPath;
    currentLevel = player.level;
    const lvlProgress = Math.max(0, Math.min(1, (player.level - 1) / 7));

    // Keep iconic dark shinobi silhouette; subtly tint cloak by alignment
    const cloakHex =
      player.originPath === 'Light'
        ? 0x181c26
        : player.reputation <= -35
          ? 0x160b16
          : 0x0e1017;
    cloakMat.color.setHex(cloakHex);

    const weapon = player.inventory.find((i) => i.uid === player.equippedWeaponUid);
    const tier = weapon ? ITEMS[weapon.templateId]?.tier : 'Bronze';
    const wHex = getWeaponTierHex(tier);
    bladeMat.color.setHex(tier === 'Bronze' ? 0xdbeafe : wHex);

    if (tier === 'Legendary' || tier === 'God') {
      bladeMat.emissive.setHex(wHex);
      baseBladeEmissive = tier === 'God' ? 0.78 : 0.48;
    } else if (player.originPath === 'Light') {
      bladeMat.emissive.setHex(0xfbbf24);
      baseBladeEmissive = 0.18 + lvlProgress * 0.42;
    } else {
      bladeMat.emissive.setHex(0x6b21a8);
      baseBladeEmissive = 0.36;
    }
    bladeMat.emissiveIntensity = baseBladeEmissive;

    if (player.originPath === 'Light') {
      // Light Path: Golden Aura + Sacred Halo unlocked & amplified as level increases
      lightningGroup.visible = false;
      baseAuraHex = player.level >= 5 ? 0xfde047 : 0xfbbf24;
      baseAuraOpacity = 0.2 + lvlProgress * 0.56;
      baseAuraScale = 0.92 + lvlProgress * 0.46;

      lightAuraGroup.visible = player.level >= 2;
      goldenAuraMat.opacity = player.level >= 2 ? 0.28 + lvlProgress * 0.54 : 0;

      haloGroup.visible = player.level >= 2;
      if (haloGroup.visible) {
        const haloScale = 0.76 + Math.min(1, (player.level - 2) / 6) * 0.36;
        haloGroup.scale.setScalar(haloScale);
        haloInnerMat.opacity = 0.65 + lvlProgress * 0.32;
        haloOuterRing.visible = player.level >= 4;
        haloOuterMat.opacity = player.level >= 4 ? 0.45 + lvlProgress * 0.42 : 0;
      }
    } else {
      // Dark Path: Dark Purple Aura + Black Lightning (plus Berserker crimson surge)
      haloGroup.visible = false;
      lightAuraGroup.visible = false;
      lightningGroup.visible = true;

      if (isBerserkActive || player.fury >= 100) {
        baseAuraHex = 0xe11d48;
        baseAuraOpacity = 0.68;
        baseAuraScale = 1.24;
        baseLightningHex = 0xf43f5e;
      } else if (player.fury >= 50) {
        baseAuraHex = 0x7e22ce;
        baseAuraOpacity = 0.54;
        baseAuraScale = 1.12;
        baseLightningHex = 0xa855f7;
      } else {
        baseAuraHex = 0x581c87;
        baseAuraOpacity = 0.36 + lvlProgress * 0.2;
        baseAuraScale = 1.0 + lvlProgress * 0.16;
        baseLightningHex = 0x7e22ce;
      }
    }

    auraMat.color.setHex(baseAuraHex);
    auraMat.opacity = baseAuraOpacity;
    lightningMat.color.setHex(baseLightningHex);
  };

  const animate = (dt: number, isMoving: boolean, elapsed: number) => {
    if (slashTimer > 0) slashTimer = Math.max(0, slashTimer - dt);
    if (skillTimer > 0) skillTimer = Math.max(0, skillTimer - dt);
    if (hitTimer > 0) hitTimer = Math.max(0, hitTimer - dt);

    let targetBodyX = 0;
    let targetBodyY = 0;
    let targetBodyZ = 0;
    let targetBodyPitch = 0;
    let targetBodyYaw = 0;
    let targetBodyRoll = 0;

    if (isVoidDashing) {
      // Sleek forward Black Flash dash pose
      targetBodyPitch = 0.46;
      targetBodyY = -0.14;
      leftLeg.rotation.x = 0.62;
      rightLeg.rotation.x = -0.74;
      leftArm.rotation.x = 0.88;
      leftArm.rotation.y = 0;
      leftArm.rotation.z = -0.25;
      rightArm.rotation.x = 1.05;
      rightArm.rotation.y = 0.35;
      rightArm.rotation.z = -0.35;
      cloak.rotation.x = 1.08;
    } else if (isVoidCharging) {
      // Shinobi Void Step crouch-charge pose: knees bent, katana drawn at hip, hand seal forward
      const c = voidChargeRatio;
      const tremor = Math.sin(elapsed * 38) * 0.02 * c;
      targetBodyY = -0.12 - c * 0.22;
      targetBodyPitch = 0.22 + c * 0.26;
      targetBodyYaw = -0.32 - c * 0.16;
      leftLeg.rotation.x = -0.45 - c * 0.25;
      rightLeg.rotation.x = 0.48 + c * 0.25;
      leftArm.rotation.x = -1.05;
      leftArm.rotation.y = 0.42;
      leftArm.rotation.z = 0.15;
      rightArm.rotation.x = 0.72 + tremor;
      rightArm.rotation.y = -0.55;
      rightArm.rotation.z = -0.32;
      cloak.rotation.x = 0.55 + c * 0.35;
    } else if (isMoving) {
      walkPhase += dt * 11.6;
      const swing = Math.sin(walkPhase) * 0.62;
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = isGuarding ? -1.05 : -swing * 0.72;
      leftArm.rotation.y = isGuarding ? -0.35 : 0;
      leftArm.rotation.z = isGuarding ? 0.2 : 0.08;
      if (slashTimer <= 0 && skillTimer <= 0) {
        rightArm.rotation.x = isGuarding ? -1.15 : swing * 0.58 - 0.18;
        rightArm.rotation.y = isGuarding ? 0.65 : 0;
        rightArm.rotation.z = isGuarding ? 0.72 : -0.06;
      }
      targetBodyPitch = isGuarding ? 0.12 : 0.1;
      targetBodyY = Math.abs(Math.sin(walkPhase * 2)) * 0.06;
      cloak.rotation.x = 0.44 + Math.abs(Math.sin(walkPhase)) * 0.18;
    } else {
      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, isGuarding ? -0.25 : 0, 12, dt);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, isGuarding ? 0.22 : 0, 12, dt);
      leftArm.rotation.x = THREE.MathUtils.damp(
        leftArm.rotation.x,
        isGuarding ? -1.08 : 0.06,
        12,
        dt
      );
      leftArm.rotation.y = THREE.MathUtils.damp(leftArm.rotation.y, isGuarding ? -0.38 : 0, 12, dt);
      leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, isGuarding ? 0.22 : 0.08, 12, dt);
      if (slashTimer <= 0 && skillTimer <= 0) {
        rightArm.rotation.x = THREE.MathUtils.damp(
          rightArm.rotation.x,
          isGuarding ? -1.18 : -0.12,
          12,
          dt
        );
        rightArm.rotation.y = THREE.MathUtils.damp(
          rightArm.rotation.y,
          isGuarding ? 0.68 : -0.1,
          12,
          dt
        );
        rightArm.rotation.z = THREE.MathUtils.damp(
          rightArm.rotation.z,
          isGuarding ? 0.76 : -0.06,
          12,
          dt
        );
      }
      cloak.rotation.x = THREE.MathUtils.damp(
        cloak.rotation.x,
        0.18 + Math.sin(elapsed * 2.2) * 0.04,
        8,
        dt
      );
      targetBodyY = (isGuarding ? -0.08 : 0) + Math.sin(elapsed * 2.2) * 0.022;
      targetBodyPitch = isGuarding ? 0.1 : 0;
    }

    // 3-Hit Full-Body Katana Combo Kinematics
    if (slashTimer > 0) {
      const rawP = 1 - slashTimer / slashDuration;
      // Snappy ease-out curve so swing accelerates cleanly through the arc
      const p = 1 - Math.pow(1 - rawP, 2.2);

      if (slashComboStep === 0) {
        // Hit 1: Diagonal Forehand Cross-Slash with torso twist & step-in
        rightArm.rotation.x = THREE.MathUtils.lerp(-1.95, 0.55, p);
        rightArm.rotation.y = THREE.MathUtils.lerp(-1.05, 1.15, p);
        rightArm.rotation.z = THREE.MathUtils.lerp(0.68, 0.25, p);
        leftArm.rotation.x = THREE.MathUtils.lerp(-0.3, 0.52, p);
        leftArm.rotation.y = THREE.MathUtils.lerp(0.1, -0.45, p);
        targetBodyYaw = THREE.MathUtils.lerp(-0.46, 0.58, p);
        targetBodyPitch = 0.24 * Math.sin(rawP * Math.PI);
        targetBodyZ = 0.24 * Math.sin(rawP * Math.PI);
        cloak.rotation.x = 0.76;
      } else if (slashComboStep === 1) {
        // Hit 2: Reverse Backhand Horizontal Cleave
        rightArm.rotation.x = THREE.MathUtils.lerp(-0.92, -0.32, p);
        rightArm.rotation.y = THREE.MathUtils.lerp(1.32, -1.35, p);
        rightArm.rotation.z = THREE.MathUtils.lerp(-0.78, -0.38, p);
        leftArm.rotation.x = THREE.MathUtils.lerp(0.35, -0.68, p);
        leftArm.rotation.z = 0.42;
        targetBodyYaw = THREE.MathUtils.lerp(0.54, -0.62, p);
        targetBodyPitch = 0.2 * Math.sin(rawP * Math.PI);
        targetBodyZ = 0.28 * Math.sin(rawP * Math.PI);
        cloak.rotation.x = 0.82;
      } else {
        // Hit 3: Leaping Overhead Black-Flash Slam Finisher
        const hop = Math.sin(rawP * Math.PI);
        if (rawP < 0.34) {
          const w = rawP / 0.34;
          rightArm.rotation.x = THREE.MathUtils.lerp(-1.1, -2.75, w);
          rightArm.rotation.y = 0;
          rightArm.rotation.z = 0.08;
          leftArm.rotation.x = THREE.MathUtils.lerp(-0.2, -2.1, w);
          targetBodyPitch = THREE.MathUtils.lerp(0.1, -0.22, w);
        } else {
          const s = (rawP - 0.34) / 0.66;
          rightArm.rotation.x = THREE.MathUtils.lerp(-2.75, 0.92, s);
          rightArm.rotation.y = THREE.MathUtils.lerp(0, 0.28, s);
          rightArm.rotation.z = 0.14;
          leftArm.rotation.x = THREE.MathUtils.lerp(-2.1, 0.45, s);
          targetBodyPitch = THREE.MathUtils.lerp(-0.22, 0.44, s);
        }
        targetBodyY += hop * 0.36;
        targetBodyZ = hop * 0.34;
        targetBodyRoll = Math.sin(rawP * Math.PI) * 0.1;
        cloak.rotation.x = 0.95;
      }
    }

    // Skill / Jutsu Channel & Unleash Pose
    if (skillTimer > 0) {
      const sp = 1 - skillTimer / 0.42;
      leftArm.rotation.x = -1.48;
      leftArm.rotation.y = 0.25;
      leftArm.rotation.z = -0.15;
      if (slashTimer <= 0) {
        rightArm.rotation.x = THREE.MathUtils.lerp(-1.85, 0.45, sp);
        rightArm.rotation.y = THREE.MathUtils.lerp(-0.8, 1.0, sp);
        rightArm.rotation.z = 0.32;
      }
      targetBodyPitch = Math.max(targetBodyPitch, 0.24 * Math.sin(sp * Math.PI));
      cloak.rotation.x = Math.max(cloak.rotation.x, 0.88);
    }

    // Damage Recoil Flinch
    if (hitTimer > 0) {
      const hp = Math.sin((hitTimer / 0.24) * Math.PI);
      targetBodyPitch -= 0.36 * hp;
      targetBodyZ -= 0.18 * hp;
    }

    // Apply smoothed body transforms & keep head focused forward on target
    bodyGroup.position.x = THREE.MathUtils.damp(bodyGroup.position.x, targetBodyX, 22, dt);
    bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, targetBodyY, 22, dt);
    bodyGroup.position.z = THREE.MathUtils.damp(bodyGroup.position.z, targetBodyZ, 22, dt);
    bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, targetBodyPitch, 22, dt);
    bodyGroup.rotation.y = THREE.MathUtils.damp(bodyGroup.rotation.y, targetBodyYaw, 24, dt);
    bodyGroup.rotation.z = THREE.MathUtils.damp(bodyGroup.rotation.z, targetBodyRoll, 22, dt);

    headGroup.rotation.y = -bodyGroup.rotation.y * 0.72;
    headGroup.rotation.x = -bodyGroup.rotation.x * 0.45;

    if (guardDome.visible) {
      guardDome.rotation.y = elapsed * 2.2;
    }

    // Dynamic blade & lightning intensity during attacks / Void Step charge
    const flare =
      slashTimer > 0 || skillTimer > 0
        ? 0.55
        : isVoidDashing
          ? 0.85
          : isVoidCharging
            ? 0.2 + voidChargeRatio * 0.9
            : 0;
    bladeMat.emissiveIntensity = baseBladeEmissive + flare;

    if (haloGroup.visible) {
      haloGroup.rotation.y = elapsed * 1.15;
      haloGroup.position.y = 0.46 + Math.sin(elapsed * 2.4) * 0.025;
    }
    if (lightAuraGroup.visible) {
      lightAuraGroup.rotation.y = -elapsed * 1.7;
    }

    if (isVoidCharging) {
      const chargeCol = currentPath === 'Light' ? 0xfef08a : voidChargeRatio > 0.75 ? 0xe879f9 : 0x7e22ce;
      auraMat.color.setHex(chargeCol);
      auraMat.opacity = 0.45 + voidChargeRatio * 0.5;
      auraRing.scale.setScalar(baseAuraScale * (1 + voidChargeRatio * 0.72));
      lightningMat.color.setHex(voidChargeRatio > 0.75 ? 0xe879f9 : 0x9333ea);
      auraRing.rotation.z = elapsed * (3.5 + voidChargeRatio * 6.5);
      lightningGroup.rotation.y = elapsed * (6.0 + voidChargeRatio * 10.0);
    } else if (isVoidDashing) {
      auraMat.color.setHex(currentPath === 'Light' ? 0xfef08a : 0xa855f7);
      auraMat.opacity = 0.85;
      auraRing.scale.setScalar(baseAuraScale * 1.45);
      lightningMat.color.setHex(0xc084fc);
      auraRing.rotation.z = elapsed * 9.0;
      lightningGroup.rotation.y = elapsed * 14.0;
    } else if (isBerserkActive && currentPath === 'Dark') {
      auraMat.color.setHex(0xe11d48);
      auraMat.opacity = 0.74 + Math.sin(elapsed * 12) * 0.14;
      auraRing.scale.setScalar(1.32 + Math.sin(elapsed * 10) * 0.08);
      lightningMat.color.setHex(0xf43f5e);
      auraRing.rotation.z = elapsed * 5.2;
      lightningGroup.rotation.y = elapsed * 7.8;
    } else {
      auraMat.color.setHex(baseAuraHex);
      auraMat.opacity = baseAuraOpacity + (skillTimer > 0 ? 0.35 : 0);
      auraRing.scale.setScalar(
        THREE.MathUtils.damp(auraRing.scale.x, baseAuraScale * (skillTimer > 0 ? 1.3 : 1.0), 12, dt)
      );
      lightningMat.color.setHex(baseLightningHex);
      auraRing.rotation.z = elapsed * (currentPath === 'Light' ? 1.1 + currentLevel * 0.1 : 1.5);
      lightningGroup.rotation.y = elapsed * 3.2;
    }

    if (lightningGroup.visible) {
      for (let i = 0; i < bolts.length; i++) {
        bolts[i].visible =
          isVoidCharging || isVoidDashing || isBerserkActive || Math.sin(elapsed * 18 + i * 2.1) > -0.35;
      }
    }
  };

  const dispose = () => {
    faceTex.dispose();
    plateTex.dispose();
    sleeveCrestTex.dispose();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  updateVisuals(initialPlayer);
  return {
    root,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    cloak,
    auraRing,
    triggerSlash,
    triggerSkillPose,
    triggerHitRecoil,
    setVoidStepState,
    setBerserkState,
    setGuardState,
    updateVisuals,
    animate,
    dispose,
  };
}

function buildBespokeTailedBeast(
  bodyPivot: THREE.Group,
  beastId: string | undefined,
  tailsCount: number,
  mainMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  eyeMat: THREE.MeshBasicMaterial,
  tex?: ProceduralTexturePack
): void {
  const scale = beastId === 'beast_8' ? 1.66 : beastId === 'beast_6' ? 1.6 : 1.48;
  const tailsGroup = new THREE.Group();
  tailsGroup.name = 'tailsGroup';

  if (beastId === 'beast_1') {
    // 1. Raijinoku — The Thunder Sovereign (Golden Lightning Wolf/Lion + Jagged Bolts + 1 Tail)
    const hideMat = new THREE.MeshStandardMaterial({
      color: 0x241a0e,
      roughness: 0.72,
      metalness: 0.22,
      map: tex?.fabricAlbedo || null,
    });
    const goldArmorMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      metalness: 0.78,
      roughness: 0.22,
    });
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    const spine = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.78 * scale, -0.78 * scale),
      new THREE.Vector3(0, 1.15 * scale, -0.05 * scale),
      new THREE.Vector3(0, 1.38 * scale, 0.62 * scale),
    ]);
    const torso = new THREE.Mesh(new THREE.TubeGeometry(spine, 14, 0.44 * scale, 10, false), hideMat);
    torso.castShadow = true;

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.58 * scale, 12, 10), goldArmorMat);
    chest.position.set(0, 1.24 * scale, 0.42 * scale);
    chest.scale.set(1.05, 0.95, 1.08);
    chest.castShadow = true;

    // Fierce wolf head & snout
    const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42 * scale, 1), hideMat);
    skull.position.set(0, 1.56 * scale, 0.9 * scale);
    skull.scale.set(0.92, 0.85, 1.18);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.24 * scale, 0.58 * scale, 8), goldArmorMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 1.48 * scale, 1.34 * scale);

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.075 * scale, 8, 8), sparkMat);
    eyeL.position.set(-0.18 * scale, 1.62 * scale, 1.22 * scale);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.18 * scale;

    // Jagged Golden Thunder Mane Spikes
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11 * scale, 0.72 * scale, 5), goldArmorMat);
      spike.position.set(
        Math.cos(ang) * 0.44 * scale,
        1.52 * scale + Math.sin(ang) * 0.42 * scale,
        0.64 * scale
      );
      spike.rotation.z = ang - Math.PI / 2;
      spike.rotation.x = -0.35;
      bodyPivot.add(spike);
    }

    // 4 Muscular Clawed Limbs
    for (const lx of [-0.42 * scale, 0.42 * scale]) {
      for (const lz of [-0.55 * scale, 0.48 * scale]) {
        const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.16 * scale, 0.62 * scale, 6, 8), hideMat);
        limb.position.set(lx, 0.46 * scale, lz);
        limb.castShadow = true;
        const guard = new THREE.Mesh(new THREE.ConeGeometry(0.15 * scale, 0.36 * scale, 5), goldArmorMat);
        guard.position.set(lx * 1.12, 0.74 * scale, lz + 0.08 * scale);
        guard.rotation.z = lx > 0 ? -0.45 : 0.45;
        bodyPivot.add(limb, guard);
      }
    }

    // Crackling 3D Lightning Bolts arcing around body
    const boltSpecs = [
      [
        new THREE.Vector3(-0.75 * scale, 0.5 * scale, 0.3 * scale),
        new THREE.Vector3(-1.05 * scale, 1.3 * scale, 0.05 * scale),
        new THREE.Vector3(-0.55 * scale, 1.9 * scale, 0.35 * scale),
        new THREE.Vector3(-0.95 * scale, 2.45 * scale, -0.1 * scale),
      ],
      [
        new THREE.Vector3(0.75 * scale, 0.6 * scale, 0.2 * scale),
        new THREE.Vector3(1.1 * scale, 1.45 * scale, -0.1 * scale),
        new THREE.Vector3(0.6 * scale, 2.0 * scale, 0.25 * scale),
        new THREE.Vector3(0.95 * scale, 2.5 * scale, -0.2 * scale),
      ],
    ];
    for (const pts of boltSpecs) {
      const bolt = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), 10, 0.045 * scale, 5, false),
        sparkMat
      );
      bodyPivot.add(bolt);
    }

    // 1 Jagged Thunder Tail
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.78 * scale, -0.78 * scale),
      new THREE.Vector3(0.28 * scale, 1.35 * scale, -1.52 * scale),
      new THREE.Vector3(-0.22 * scale, 2.15 * scale, -1.25 * scale),
      new THREE.Vector3(0.1 * scale, 2.75 * scale, -0.82 * scale),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 14, 0.12 * scale, 7, false), goldArmorMat);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.22 * scale, 0), sparkMat);
    tip.position.set(0.1 * scale, 2.75 * scale, -0.82 * scale);
    tailsGroup.add(tail, tip);

    bodyPivot.add(torso, chest, skull, snout, eyeL, eyeR, tailsGroup);
    return;
  }

  if (beastId === 'beast_2') {
    // 2. Suigetsuro — The Abyss Leviathan (Coiled Sea Serpent Dragon + Cyan Fins + 2 Tails)
    const scaleMat = new THREE.MeshStandardMaterial({
      color: 0x0c2461,
      roughness: 0.34,
      metalness: 0.42,
    });
    const finMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.72,
      roughness: 0.22,
      metalness: 0.3,
    });
    const aquaGlow = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });

    // Tall S-coiled Sea Serpent Body rising from an abyssal water vortex
    const coilCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.65 * scale, 0.28 * scale, -0.75 * scale),
      new THREE.Vector3(0.85 * scale, 0.45 * scale, -0.25 * scale),
      new THREE.Vector3(0.62 * scale, 1.15 * scale, 0.55 * scale),
      new THREE.Vector3(-0.55 * scale, 1.78 * scale, 0.15 * scale),
      new THREE.Vector3(0, 2.38 * scale, 0.58 * scale),
    ]);
    const serpentBody = new THREE.Mesh(new THREE.TubeGeometry(coilCurve, 28, 0.34 * scale, 10, false), scaleMat);
    serpentBody.castShadow = true;

    // Glowing Cyan Dorsal Spine Fins along the coil
    for (let i = 0; i < 10; i++) {
      const t = 0.1 + (i / 9) * 0.85;
      const pt = coilCurve.getPoint(t);
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.11 * scale, 0.48 * scale, 4), finMat);
      fin.position.set(pt.x, pt.y + 0.32 * scale, pt.z - 0.12 * scale);
      fin.rotation.x = -0.5;
      bodyPivot.add(fin);
    }

    // Draconic Serpent Skull + Swept Cheek Fins + Whiskers
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4 * scale, 1), scaleMat);
    head.position.set(0, 2.48 * scale, 0.9 * scale);
    head.scale.set(0.88, 0.78, 1.45);
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.09 * scale, 0.75 * scale, 5), finMat);
    hornL.position.set(-0.24 * scale, 2.78 * scale, 0.65 * scale);
    hornL.rotation.set(-0.85, 0, 0.35);
    const hornR = hornL.clone();
    hornR.position.x = 0.24 * scale;
    hornR.rotation.z = -0.35;

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.075 * scale, 8, 8), aquaGlow);
    eyeL.position.set(-0.2 * scale, 2.55 * scale, 1.28 * scale);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.2 * scale;

    // Swirling Water Vortex Base Ring
    const vortex = new THREE.Mesh(new THREE.TorusGeometry(1.18 * scale, 0.11 * scale, 8, 24), finMat);
    vortex.rotation.x = Math.PI / 2;
    vortex.position.y = 0.16 * scale;

    // 2 Sinuous Aquatic Ribbon Tails
    for (const dir of [-1, 1]) {
      const tCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.65 * scale, 0.28 * scale, -0.75 * scale),
        new THREE.Vector3(dir * 0.95 * scale, 0.9 * scale, -1.35 * scale),
        new THREE.Vector3(dir * 1.42 * scale, 1.75 * scale, -1.05 * scale),
        new THREE.Vector3(dir * 1.2 * scale, 2.35 * scale, -0.65 * scale),
      ]);
      const tMesh = new THREE.Mesh(new THREE.TubeGeometry(tCurve, 14, 0.12 * scale, 8, false), scaleMat);
      const tFin = new THREE.Mesh(new THREE.ConeGeometry(0.24 * scale, 0.58 * scale, 4), finMat);
      tFin.position.set(dir * 1.2 * scale, 2.45 * scale, -0.65 * scale);
      tailsGroup.add(tMesh, tFin);
    }

    bodyPivot.add(serpentBody, head, hornL, hornR, eyeL, eyeR, vortex, tailsGroup);
    return;
  }

  if (beastId === 'beast_3') {
    // 3. Fūjinra — The Sky Devourer (Icy-White Winged Storm Wolf/Griffin + Huge Wings + 3 Tails)
    const frostFur = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.52,
      metalness: 0.18,
    });
    const galeCyan = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 0.48,
      roughness: 0.28,
    });
    const eyeBlue = new THREE.MeshBasicMaterial({ color: 0xbae6fd });

    const spine = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.86 * scale, -0.72 * scale),
      new THREE.Vector3(0, 1.18 * scale, 0),
      new THREE.Vector3(0, 1.42 * scale, 0.62 * scale),
    ]);
    const torso = new THREE.Mesh(new THREE.TubeGeometry(spine, 14, 0.44 * scale, 10, false), frostFur);
    torso.castShadow = true;
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.56 * scale, 12, 10), frostFur);
    chest.position.set(0, 1.24 * scale, 0.35 * scale);

    const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4 * scale, 1), frostFur);
    skull.position.set(0, 1.62 * scale, 0.88 * scale);
    skull.scale.set(0.9, 0.84, 1.28);
    const crestL = new THREE.Mesh(new THREE.ConeGeometry(0.11 * scale, 0.68 * scale, 5), galeCyan);
    crestL.position.set(-0.2 * scale, 1.94 * scale, 0.74 * scale);
    crestL.rotation.set(-0.75, 0, 0.28);
    const crestR = crestL.clone();
    crestR.position.x = 0.2 * scale;
    crestR.rotation.z = -0.28;

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.075 * scale, 8, 8), eyeBlue);
    eyeL.position.set(-0.18 * scale, 1.68 * scale, 1.24 * scale);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.18 * scale;

    for (const lx of [-0.38 * scale, 0.38 * scale]) {
      for (const lz of [-0.52 * scale, 0.46 * scale]) {
        const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.15 * scale, 0.62 * scale, 6, 8), frostFur);
        limb.position.set(lx, 0.48 * scale, lz);
        limb.castShadow = true;
        bodyPivot.add(limb);
      }
    }

    // Giant Feathered Storm Wings (named 'wingsGroup' for gentle wing-beat animation)
    const wingsGroup = new THREE.Group();
    wingsGroup.name = 'wingsGroup';
    wingsGroup.position.set(0, 1.42 * scale, 0.18 * scale);

    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.name = side < 0 ? 'wingL' : 'wingR';
      wing.position.set(side * 0.38 * scale, 0, 0);

      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.95 * scale, 0.72 * scale, -0.25 * scale),
        new THREE.Vector3(side * 1.85 * scale, 1.05 * scale, -0.55 * scale),
      ]);
      const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 10, 0.085 * scale, 6, false), frostFur);
      wing.add(arm);

      for (let f = 0; f < 6; f++) {
        const t = 0.2 + (f / 5) * 0.8;
        const pt = armCurve.getPoint(t);
        const fLen = (1.35 - f * 0.1) * scale;
        const feather = new THREE.Mesh(
          new THREE.BoxGeometry(0.24 * scale, fLen, 0.04 * scale),
          f % 2 === 0 ? frostFur : galeCyan
        );
        feather.position.set(pt.x + side * 0.12 * scale, pt.y - fLen * 0.35, pt.z - 0.18 * scale);
        feather.rotation.z = side * (0.45 + f * 0.12);
        feather.rotation.x = 0.28;
        feather.castShadow = true;
        wing.add(feather);
      }
      wingsGroup.add(wing);
    }

    // 3 Sweeping Cloud-Plume Tails
    for (let t = 0; t < 3; t++) {
      const spread = (t - 1) * 0.92;
      const tCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.88 * scale, -0.72 * scale),
        new THREE.Vector3(spread * 0.75 * scale, 1.25 * scale, -1.45 * scale),
        new THREE.Vector3(spread * 1.35 * scale, 1.98 * scale, -1.15 * scale),
      ]);
      const tail = new THREE.Mesh(
        new THREE.TubeGeometry(tCurve, 12, 0.13 * scale, 8, false),
        t === 1 ? galeCyan : frostFur
      );
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.18 * scale, 0.45 * scale, 6), galeCyan);
      tip.position.set(spread * 1.35 * scale, 2.05 * scale, -1.15 * scale);
      tailsGroup.add(tail, tip);
    }

    bodyPivot.add(torso, chest, skull, crestL, crestR, eyeL, eyeR, wingsGroup, tailsGroup);
    return;
  }

  if (beastId === 'beast_4') {
    // 4. Kagehō — The Shadow Monarch (Pitch-Black Void Panther/Wolf + Purple Smoke Tendrils + 4 Tails)
    const voidFur = new THREE.MeshStandardMaterial({
      color: 0x090612,
      roughness: 0.62,
      metalness: 0.32,
    });
    const shadowGlow = new THREE.MeshStandardMaterial({
      color: 0x7e22ce,
      emissive: 0x9333ea,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });
    const eyeViolet = new THREE.MeshBasicMaterial({ color: 0xe879f9 });

    const spine = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.72 * scale, -0.78 * scale),
      new THREE.Vector3(0, 1.05 * scale, -0.08 * scale),
      new THREE.Vector3(0, 1.18 * scale, 0.68 * scale),
    ]);
    const torso = new THREE.Mesh(new THREE.TubeGeometry(spine, 14, 0.42 * scale, 10, false), voidFur);
    torso.castShadow = true;

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.54 * scale, 12, 10), voidFur);
    chest.position.set(0, 1.08 * scale, 0.42 * scale);

    // Jagged Obsidian Shoulder Spikes
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11 * scale, 0.56 * scale, 4), i % 2 === 0 ? voidFur : shadowGlow);
      sp.position.set((i % 2 === 0 ? -0.35 : 0.35) * scale, (1.35 + (i % 3) * 0.16) * scale, (0.35 - i * 0.18) * scale);
      sp.rotation.x = -0.65;
      bodyPivot.add(sp);
    }

    const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38 * scale, 1), voidFur);
    skull.position.set(0, 1.38 * scale, 0.96 * scale);
    skull.scale.set(0.92, 0.82, 1.25);
    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.11 * scale, 0.44 * scale, 4), voidFur);
    earL.position.set(-0.2 * scale, 1.72 * scale, 0.84 * scale);
    earL.rotation.x = -0.3;
    const earR = earL.clone();
    earR.position.x = 0.2 * scale;

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08 * scale, 8, 8), eyeViolet);
    eyeL.position.set(-0.18 * scale, 1.44 * scale, 1.32 * scale);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.18 * scale;

    for (const lx of [-0.4 * scale, 0.4 * scale]) {
      for (const lz of [-0.55 * scale, 0.48 * scale]) {
        const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.15 * scale, 0.55 * scale, 6, 8), voidFur);
        limb.position.set(lx, 0.42 * scale, lz);
        limb.castShadow = true;
        bodyPivot.add(limb);
      }
    }

    // 4 Shadow-Smoke Tendril Tails
    for (let t = 0; t < 4; t++) {
      const spread = (t / 3 - 0.5) * 1.95;
      const tCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.75 * scale, -0.76 * scale),
        new THREE.Vector3(spread * 0.7 * scale, 1.35 * scale, -1.45 * scale),
        new THREE.Vector3(spread * 1.35 * scale, 2.05 * scale, -1.05 * scale),
        new THREE.Vector3(spread * 1.15 * scale, 2.55 * scale, -0.65 * scale),
      ]);
      const tail = new THREE.Mesh(
        new THREE.TubeGeometry(tCurve, 14, 0.11 * scale, 7, false),
        t % 2 === 0 ? voidFur : shadowGlow
      );
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 8, 8), eyeViolet);
      orb.position.set(spread * 1.15 * scale, 2.55 * scale, -0.65 * scale);
      tailsGroup.add(tail, orb);
    }

    bodyPivot.add(torso, chest, skull, earL, earR, eyeL, eyeR, tailsGroup);
    return;
  }

  if (beastId === 'beast_5') {
    // 5. Enshōra — The Flame Sovereign (Molten Magma Lion/Tiger + Blazing Fire Mane + 5 Tails)
    const charMat = new THREE.MeshStandardMaterial({
      color: 0x1c1210,
      roughness: 0.85,
      map: tex?.stoneWallAlbedo || null,
    });
    const magmaMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.95,
      roughness: 0.25,
    });
    const crimsonManeMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.7,
      roughness: 0.35,
    });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    const spine = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.84 * scale, -0.74 * scale),
      new THREE.Vector3(0, 1.15 * scale, 0),
      new THREE.Vector3(0, 1.38 * scale, 0.62 * scale),
    ]);
    const torso = new THREE.Mesh(new THREE.TubeGeometry(spine, 14, 0.48 * scale, 10, false), charMat);
    torso.castShadow = true;

    const magmaCore = new THREE.Mesh(new THREE.SphereGeometry(0.5 * scale, 10, 8), magmaMat);
    magmaCore.position.set(0, 1.14 * scale, 0.12 * scale);

    const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42 * scale, 1), charMat);
    skull.position.set(0, 1.54 * scale, 0.88 * scale);
    skull.scale.set(1.02, 0.9, 1.18);

    // Blazing Radial Fire Mane
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.16 * scale, 0.78 * scale, 5),
        i % 2 === 0 ? crimsonManeMat : magmaMat
      );
      flame.position.set(
        Math.cos(ang) * 0.48 * scale,
        1.52 * scale + Math.sin(ang) * 0.45 * scale,
        0.65 * scale
      );
      flame.rotation.z = ang - Math.PI / 2;
      flame.rotation.x = -0.35;
      bodyPivot.add(flame);
    }

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08 * scale, 8, 8), emberMat);
    eyeL.position.set(-0.2 * scale, 1.62 * scale, 1.24 * scale);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.2 * scale;

    for (const lx of [-0.42 * scale, 0.42 * scale]) {
      for (const lz of [-0.52 * scale, 0.48 * scale]) {
        const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.18 * scale, 0.58 * scale, 6, 8), charMat);
        limb.position.set(lx, 0.46 * scale, lz);
        limb.castShadow = true;
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.14 * scale, 0.4 * scale, 0.14 * scale), magmaMat);
        seam.position.set(lx, 0.5 * scale, lz + 0.12 * scale);
        bodyPivot.add(limb, seam);
      }
    }

    // 5 Fiery Flame Tails
    for (let t = 0; t < 5; t++) {
      const spread = (t / 4 - 0.5) * 2.15;
      const tCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.85 * scale, -0.74 * scale),
        new THREE.Vector3(spread * 0.75 * scale, 1.38 * scale, -1.45 * scale),
        new THREE.Vector3(spread * 1.4 * scale, 2.15 * scale, -1.05 * scale),
      ]);
      const tail = new THREE.Mesh(
        new THREE.TubeGeometry(tCurve, 12, 0.12 * scale, 7, false),
        t % 2 === 0 ? magmaMat : crimsonManeMat
      );
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.17 * scale, 8, 8), emberMat);
      tip.position.set(spread * 1.4 * scale, 2.15 * scale, -1.05 * scale);
      tailsGroup.add(tail, tip);
    }

    bodyPivot.add(torso, magmaCore, skull, eyeL, eyeR, tailsGroup);
    return;
  }

  if (beastId === 'beast_6') {
    // 6. Doragan — The Earth Colossus (Armored Basalt Stone Behemoth + Jagged Plates + 6 Tails)
    const basaltMat = new THREE.MeshStandardMaterial({
      color: 0x3b3733,
      roughness: 0.92,
      metalness: 0.14,
      map: tex?.stoneWallAlbedo || null,
    });
    const slabMat = new THREE.MeshStandardMaterial({
      color: 0x57534e,
      roughness: 0.86,
      metalness: 0.2,
    });
    const amberMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });

    const torso = new THREE.Mesh(createOrganicRockGeo(0.84 * scale, 1.7), basaltMat);
    torso.position.set(0, 1.08 * scale, 0);
    torso.scale.set(1.22, 0.85, 1.38);
    torso.castShadow = true;

    // Jagged Back Stone Armor Plates & Spires
    for (let i = 0; i < 8; i++) {
      const px = ((i % 3) - 1) * 0.42 * scale;
      const pz = (0.45 - Math.floor(i / 3) * 0.48) * scale;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.24 * scale, 0.72 * scale, 5), slabMat);
      spire.position.set(px, 1.65 * scale, pz);
      spire.rotation.x = -0.32;
      spire.rotation.z = -px * 0.35;
      spire.castShadow = true;
      bodyPivot.add(spire);
    }

    const skull = new THREE.Mesh(createOrganicRockGeo(0.45 * scale, 4.2), slabMat);
    skull.position.set(0, 1.18 * scale, 1.05 * scale);
    skull.scale.set(1.05, 0.82, 1.25);

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.085 * scale, 8, 8), amberMat);
    eyeL.position.set(-0.22 * scale, 1.26 * scale, 1.46 * scale);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.22 * scale;

    // Heavy Armored Colossus Legs
    for (const lx of [-0.62 * scale, 0.62 * scale]) {
      for (const lz of [-0.58 * scale, 0.56 * scale]) {
        const leg = new THREE.Mesh(createOrganicRockGeo(0.3 * scale, lx + lz), basaltMat);
        leg.scale.set(0.95, 1.45, 0.95);
        leg.position.set(lx, 0.46 * scale, lz);
        leg.castShadow = true;
        bodyPivot.add(leg);
      }
    }

    // 6 Segmented Stone-Crystal Tails
    for (let t = 0; t < 6; t++) {
      const spread = (t / 5 - 0.5) * 2.3;
      const tCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.95 * scale, -0.88 * scale),
        new THREE.Vector3(spread * 0.75 * scale, 1.28 * scale, -1.55 * scale),
        new THREE.Vector3(spread * 1.38 * scale, 1.92 * scale, -1.18 * scale),
      ]);
      const tail = new THREE.Mesh(new THREE.TubeGeometry(tCurve, 10, 0.14 * scale, 6, false), basaltMat);
      const club = new THREE.Mesh(new THREE.OctahedronGeometry(0.2 * scale, 0), amberMat);
      club.position.set(spread * 1.38 * scale, 1.92 * scale, -1.18 * scale);
      tailsGroup.add(tail, club);
    }

    bodyPivot.add(torso, skull, eyeL, eyeR, tailsGroup);
    return;
  }

  if (beastId === 'beast_7') {
    // 7. Seishinrei — The Spirit Weaver (Luminous Lavender Kitsune + Third-Eye + 7 Radiant Tails)
    const pearlFur = new THREE.MeshStandardMaterial({
      color: 0xede9fe,
      emissive: 0x5b21b6,
      emissiveIntensity: 0.22,
      roughness: 0.36,
      metalness: 0.2,
    });
    const spiritViolet = new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      emissive: 0xa855f7,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });
    const starCore = new THREE.MeshBasicMaterial({ color: 0xf5d0fe });

    const spine = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.82 * scale, -0.72 * scale),
      new THREE.Vector3(0, 1.12 * scale, 0),
      new THREE.Vector3(0, 1.38 * scale, 0.58 * scale),
    ]);
    const torso = new THREE.Mesh(new THREE.TubeGeometry(spine, 14, 0.34 * scale, 10, false), pearlFur);
    torso.castShadow = true;

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.44 * scale, 12, 10), pearlFur);
    chest.position.set(0, 1.16 * scale, 0.35 * scale);

    // Sleek Kitsune Fox Head + Tall Ears + Third-Eye Jewel
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32 * scale, 12, 10), pearlFur);
    head.position.set(0, 1.54 * scale, 0.8 * scale);
    const muzzle = new THREE.Mesh(new THREE.ConeGeometry(0.16 * scale, 0.45 * scale, 8), pearlFur);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 1.48 * scale, 1.14 * scale);

    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.12 * scale, 0.56 * scale, 5), spiritViolet);
    earL.position.set(-0.18 * scale, 1.92 * scale, 0.74 * scale);
    earL.rotation.z = 0.24;
    const earR = earL.clone();
    earR.position.x = 0.18 * scale;
    earR.rotation.z = -0.24;

    const thirdEye = new THREE.Mesh(new THREE.OctahedronGeometry(0.08 * scale, 0), starCore);
    thirdEye.position.set(0, 1.69 * scale, 1.08 * scale);

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.065 * scale, 8, 8), starCore);
    eyeL.position.set(-0.14 * scale, 1.56 * scale, 1.06 * scale);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.14 * scale;

    for (const lx of [-0.28 * scale, 0.28 * scale]) {
      for (const lz of [-0.48 * scale, 0.44 * scale]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11 * scale, 0.62 * scale, 6, 8), pearlFur);
        leg.position.set(lx, 0.44 * scale, lz);
        leg.castShadow = true;
        bodyPivot.add(leg);
      }
    }

    // Floating Celestial Halo Ring
    const spiritHalo = new THREE.Mesh(new THREE.TorusGeometry(0.78 * scale, 0.045 * scale, 8, 28), spiritViolet);
    spiritHalo.position.set(0, 1.72 * scale, 0.15 * scale);
    spiritHalo.rotation.x = 0.35;
    spiritHalo.name = 'eclipseRing';

    // Grand Fan of 7 Luminous Spirit Fox Tails
    for (let t = 0; t < 7; t++) {
      const angle = ((t / 6) - 0.5) * 2.15;
      const spreadX = Math.sin(angle) * 1.45;
      const heightY = 1.9 + Math.cos(angle) * 0.78;
      const tCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.85 * scale, -0.72 * scale),
        new THREE.Vector3(spreadX * 0.65 * scale, 1.35 * scale, -1.48 * scale),
        new THREE.Vector3(spreadX * 1.18 * scale, heightY * scale, -1.08 * scale),
      ]);
      const tail = new THREE.Mesh(
        new THREE.TubeGeometry(tCurve, 14, 0.13 * scale, 8, false),
        t % 2 === 0 ? pearlFur : spiritViolet
      );
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.18 * scale, 0.42 * scale, 7), starCore);
      tip.position.set(spreadX * 1.18 * scale, (heightY + 0.12) * scale, -1.08 * scale);
      tailsGroup.add(tail, tip);
    }

    bodyPivot.add(torso, chest, head, muzzle, earL, earR, thirdEye, eyeL, eyeR, spiritHalo, tailsGroup);
    return;
  }

  // 8. Mugenshi — The Void Origin (Abyssal Void Dragon-Fiend + Floating Black-Hole Eclipse + 8 Tails)
  const abyssArmor = new THREE.MeshStandardMaterial({
    color: 0x06040b,
    roughness: 0.44,
    metalness: 0.58,
  });
  const voidFissure = new THREE.MeshStandardMaterial({
    color: 0x7e22ce,
    emissive: 0x9333ea,
    emissiveIntensity: 0.92,
    roughness: 0.2,
  });
  const voidWhite = new THREE.MeshBasicMaterial({ color: 0xf3e8ff });

  const spine = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.82 * scale, -0.78 * scale),
    new THREE.Vector3(0, 1.25 * scale, -0.05 * scale),
    new THREE.Vector3(0, 1.62 * scale, 0.58 * scale),
  ]);
  const torso = new THREE.Mesh(new THREE.TubeGeometry(spine, 14, 0.5 * scale, 10, false), abyssArmor);
  torso.castShadow = true;

  const chest = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62 * scale, 1), abyssArmor);
  chest.position.set(0, 1.32 * scale, 0.36 * scale);

  // Abyssal Dragon Skull & Swept Obsidian Horns
  const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.44 * scale, 1), abyssArmor);
  skull.position.set(0, 1.78 * scale, 0.86 * scale);
  skull.scale.set(0.92, 0.85, 1.32);

  for (const sx of [-1, 1]) {
    const hCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.22 * scale, 1.98 * scale, 0.78 * scale),
      new THREE.Vector3(sx * 0.52 * scale, 2.42 * scale, 0.55 * scale),
      new THREE.Vector3(sx * 0.42 * scale, 2.75 * scale, 0.88 * scale),
    ]);
    const horn = new THREE.Mesh(new THREE.TubeGeometry(hCurve, 8, 0.08 * scale, 6, false), voidFissure);
    bodyPivot.add(horn);
  }

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08 * scale, 8, 8), voidWhite);
  eyeL.position.set(-0.2 * scale, 1.84 * scale, 1.28 * scale);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.2 * scale;

  for (const lx of [-0.46 * scale, 0.46 * scale]) {
    for (const lz of [-0.55 * scale, 0.48 * scale]) {
      const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.17 * scale, 0.65 * scale, 6, 8), abyssArmor);
      limb.position.set(lx, 0.48 * scale, lz);
      limb.castShadow = true;
      bodyPivot.add(limb);
    }
  }

  // Floating Black-Hole Singularity Eclipse behind Mugenshi's shoulders
  const singularityCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.55 * scale, 18, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000 })
  );
  singularityCore.position.set(0, 2.45 * scale, -0.25 * scale);
  const eclipseRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.72 * scale, 0.065 * scale, 10, 32),
    voidFissure
  );
  eclipseRing.position.set(0, 2.45 * scale, -0.25 * scale);
  eclipseRing.name = 'eclipseRing';

  // 8 Massive Void Origin Tails
  const count = Math.max(1, tailsCount);
  for (let t = 0; t < count; t++) {
    const spread = count === 1 ? 0 : (t / (count - 1) - 0.5) * 2.5;
    const tCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.85 * scale, -0.78 * scale),
      new THREE.Vector3(spread * 0.78 * scale, 1.48 * scale, -1.55 * scale),
      new THREE.Vector3(spread * 1.42 * scale, 2.28 * scale, -1.15 * scale),
      new THREE.Vector3(spread * 1.58 * scale, 2.82 * scale, -0.75 * scale),
    ]);
    const tail = new THREE.Mesh(
      new THREE.TubeGeometry(tCurve, 14, 0.12 * scale, 7, false),
      t % 2 === 0 ? voidFissure : abyssArmor
    );
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.15 * scale, 8, 8), voidWhite);
    orb.position.set(spread * 1.58 * scale, 2.82 * scale, -0.75 * scale);
    tailsGroup.add(tail, orb);
  }

  bodyPivot.add(torso, chest, skull, eyeL, eyeR, singularityCore, eclipseRing, tailsGroup);
}

export function createEnemy3DModel(
  spriteKind: string,
  primaryColor: string,
  accentColor: string,
  tailsCount = 1,
  isBoss = false,
  tex?: ProceduralTexturePack,
  beastId?: string
): THREE.Group {
  const group = new THREE.Group();
  const c = new THREE.Color(primaryColor);
  const a = new THREE.Color(accentColor);

  const mainMat = new THREE.MeshStandardMaterial({
    color: c,
    roughness: 0.55,
    metalness: 0.28,
    map: tex?.fabricAlbedo || null,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: a,
    roughness: 0.25,
    metalness: 0.72,
    emissive: a,
    emissiveIntensity: isBoss ? 0.42 : 0.14,
    map: tex?.metalAlbedo || null,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: isBoss ? 0xf43f5e : 0xfef08a });
  const scale = isBoss ? 1.32 : 1.0;

  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'enemyBody';
  group.add(bodyPivot);

  if (spriteKind === 'slime') {
    const gelGeo = new THREE.SphereGeometry(0.76, 18, 14);
    const pos = gelGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const flare = y < 0 ? 1.25 - y * 0.25 : 0.92;
      pos.setX(i, pos.getX(i) * flare);
      pos.setZ(i, pos.getZ(i) * flare);
      if (y < -0.25) pos.setY(i, -0.25);
    }
    gelGeo.computeVertexNormals();
    const body = new THREE.Mesh(
      gelGeo,
      new THREE.MeshPhysicalMaterial({
        color: c,
        roughness: 0.14,
        metalness: 0.04,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.86,
      })
    );
    body.position.y = 0.28;
    body.castShadow = true;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 1), accentMat);
    core.position.y = 0.45;
    bodyPivot.add(body, core);
  } else if (spriteKind === 'wolf') {
    // Organic spine + tapered chest/muzzle + curved bushy tail
    const spine = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.62, -0.62),
      new THREE.Vector3(0, 0.72, 0),
      new THREE.Vector3(0, 0.86, 0.56),
    ]);
    const body = new THREE.Mesh(new THREE.TubeGeometry(spine, 12, 0.28, 10, false), mainMat);
    body.castShadow = true;
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.58, 10), mainMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.92, 0.88);
    const earGeo = new THREE.ConeGeometry(0.09, 0.26, 6);
    const earL = new THREE.Mesh(earGeo, accentMat);
    earL.position.set(-0.14, 1.15, 0.62);
    const earR = earL.clone();
    earR.position.x = 0.14;

    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.65, -0.6),
      new THREE.Vector3(0, 0.82, -0.95),
      new THREE.Vector3(0.08, 1.05, -1.1),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 8, 0.11, 8, false), accentMat);

    for (const lx of [-0.18, 0.18]) {
      for (const lz of [-0.45, 0.42]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.42, 5, 8), mainMat);
        leg.position.set(lx, 0.3, lz);
        leg.castShadow = true;
        bodyPivot.add(leg);
      }
    }
    bodyPivot.add(body, snout, earL, earR, tail);
  } else if (spriteKind === 'golem') {
    // Sculpted jagged crag colossus
    const torso = new THREE.Mesh(createOrganicRockGeo(0.75 * scale, 1.3), mainMat);
    torso.position.y = 1.28 * scale;
    torso.scale.set(1.15, 1.1, 0.85);
    torso.castShadow = true;
    const head = new THREE.Mesh(createOrganicRockGeo(0.36 * scale, 4.1), accentMat);
    head.position.y = 2.1 * scale;
    const armL = new THREE.Mesh(createOrganicRockGeo(0.32 * scale, 2.7), mainMat);
    armL.scale.set(0.75, 1.8, 0.75);
    armL.position.set(-0.85 * scale, 1.15 * scale, 0.1 * scale);
    const armR = new THREE.Mesh(createOrganicRockGeo(0.32 * scale, 6.2), mainMat);
    armR.name = 'enemyWeapon';
    armR.scale.set(0.75, 1.8, 0.75);
    armR.position.set(0.85 * scale, 1.15 * scale, 0.1 * scale);
    const legL = new THREE.Mesh(createOrganicRockGeo(0.28 * scale, 3.4), mainMat);
    legL.scale.set(0.85, 1.4, 0.85);
    legL.position.set(-0.34 * scale, 0.42 * scale, 0);
    const legR = legL.clone();
    legR.position.x = 0.34 * scale;
    bodyPivot.add(torso, head, armL, armR, legL, legR);
  } else if (spriteKind === 'beast') {
    buildBespokeTailedBeast(bodyPivot, beastId, tailsCount, mainMat, accentMat, eyeMat, tex);
  } else if (spriteKind === 'shinobi') {
    // Rival Shinobi: Tactical Jonin/Anbu Vest, Face Mask, Metal Headband Plate, Flowing Scarf & Katana
    const darkClothMat = new THREE.MeshStandardMaterial({
      color: 0x11131a,
      roughness: 0.72,
      map: tex?.fabricAlbedo || null,
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xdfb18b, roughness: 0.65 });
    const shinobiEyeMat = new THREE.MeshBasicMaterial({ color: a });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48 * scale, 0.62 * scale, 0.28 * scale), mainMat);
    torso.position.y = 1.06 * scale;
    torso.castShadow = true;

    const chestStrap = new THREE.Mesh(new THREE.BoxGeometry(0.5 * scale, 0.14 * scale, 0.31 * scale), darkClothMat);
    chestStrap.position.y = 0.82 * scale;

    const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.11 * scale, 0.52 * scale, 5, 8), darkClothMat);
    legL.position.set(-0.15 * scale, 0.38 * scale, 0);
    legL.castShadow = true;
    const legR = legL.clone();
    legR.position.x = 0.15 * scale;

    const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.085 * scale, 0.44 * scale, 5, 8), darkClothMat);
    armL.position.set(-0.34 * scale, 1.04 * scale, 0.04 * scale);
    armL.rotation.x = -0.35;
    const armR = new THREE.Mesh(new THREE.CapsuleGeometry(0.085 * scale, 0.44 * scale, 5, 8), darkClothMat);
    armR.position.set(0.34 * scale, 1.04 * scale, 0.06 * scale);
    armR.rotation.x = -0.5;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21 * scale, 12, 10), skinMat);
    head.position.y = 1.56 * scale;
    head.castShadow = true;

    const mask = new THREE.Mesh(
      new THREE.CylinderGeometry(0.218 * scale, 0.214 * scale, 0.14 * scale, 12),
      darkClothMat
    );
    mask.position.y = 1.49 * scale;

    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.224 * scale, 0.22 * scale, 0.075 * scale, 12),
      mainMat
    );
    band.position.y = 1.65 * scale;

    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.18 * scale, 0.068 * scale, 0.04 * scale),
      accentMat
    );
    plate.position.set(0, 1.65 * scale, 0.215 * scale);

    // Spiky shinobi hair silhouette
    for (let s = 0; s < 5; s++) {
      const ang = (s / 4 - 0.5) * 1.4;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08 * scale, 0.26 * scale, 5), darkClothMat);
      spike.position.set(Math.sin(ang) * 0.16 * scale, 1.78 * scale, -0.04 * scale);
      spike.rotation.set(-0.55, 0, -ang * 0.8);
      bodyPivot.add(spike);
    }

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.03 * scale, 6, 6), shinobiEyeMat);
    eyeL.position.set(-0.072 * scale, 1.58 * scale, 0.195 * scale);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.072 * scale;

    // Flowing Shinobi Scarf Tails (animated by tailsGroup sway)
    const scarfGroup = new THREE.Group();
    scarfGroup.name = 'tailsGroup';
    const scarfCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.22 * scale, 0.065 * scale, 6, 14),
      mainMat
    );
    scarfCollar.rotation.x = Math.PI / 2;
    scarfCollar.position.set(0, 1.38 * scale, 0);
    const scarfTailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.36 * scale, -0.18 * scale),
      new THREE.Vector3(0.14 * scale, 1.24 * scale, -0.58 * scale),
      new THREE.Vector3(-0.08 * scale, 1.04 * scale, -0.92 * scale),
    ]);
    const scarfTail = new THREE.Mesh(
      new THREE.TubeGeometry(scarfTailCurve, 10, 0.055 * scale, 6, false),
      accentMat
    );
    scarfGroup.add(scarfCollar, scarfTail);

    // Dual-Handed / Forearm Shinobi Katana
    const weaponPivot = new THREE.Group();
    weaponPivot.name = 'enemyWeapon';
    weaponPivot.position.set(0.38 * scale, 0.92 * scale, 0.2 * scale);
    const katana = new THREE.Mesh(createKatanaBladeGeo(), accentMat);
    katana.scale.setScalar(scale * 0.95);
    katana.position.set(0, -0.08 * scale, 0.48 * scale);
    weaponPivot.add(katana);

    bodyPivot.add(
      torso,
      chestStrap,
      legL,
      legR,
      armL,
      armR,
      head,
      mask,
      band,
      plate,
      eyeL,
      eyeR,
      scarfGroup,
      weaponPivot
    );
  } else {
    // Sculpted Humanoid Warriors / Knights / Cultists / Sovereign Malakor
    const profile = [
      new THREE.Vector2(0.38 * scale, 0.48 * scale),
      new THREE.Vector2(0.28 * scale, 0.9 * scale),
      new THREE.Vector2(0.36 * scale, 1.32 * scale),
      new THREE.Vector2(0.28 * scale, 1.54 * scale),
      new THREE.Vector2(0.14 * scale, 1.64 * scale),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(profile, 14), mainMat);
    torso.scale.set(1.08, 1, 0.8);
    torso.castShadow = true;

    const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.13 * scale, 0.5 * scale, 6, 8), mainMat);
    legL.position.set(-0.2 * scale, 0.38 * scale, 0);
    const legR = legL.clone();
    legR.position.x = 0.2 * scale;

    const paulGeo = new THREE.SphereGeometry(0.22 * scale, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65);
    const paulL = new THREE.Mesh(paulGeo, accentMat);
    paulL.position.set(-0.46 * scale, 1.48 * scale, 0);
    paulL.rotation.z = 0.38;
    const paulR = paulL.clone();
    paulR.position.x = 0.46 * scale;
    paulR.rotation.z = -0.38;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24 * scale, 12, 10), accentMat);
    head.position.y = 1.84 * scale;
    head.castShadow = true;

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.042 * scale, 6, 6), eyeMat);
    eyeL.position.set(-0.085 * scale, 1.86 * scale, 0.22 * scale);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.085 * scale;

    const cape = new THREE.Mesh(createCurvedCloakGeo(), mainMat);
    cape.scale.setScalar(scale * 1.15);
    cape.position.set(0, 1.58 * scale, -0.24 * scale);
    cape.rotation.x = 0.2;

    const weaponPivot = new THREE.Group();
    weaponPivot.name = 'enemyWeapon';
    weaponPivot.position.set(0.56 * scale, 1.38 * scale, 0.14 * scale);
    const weapon = new THREE.Mesh(createSculptedBladeGeo(), accentMat);
    weapon.scale.setScalar(scale * 1.25);
    weapon.position.set(0, -0.2 * scale, 0.38 * scale);
    weapon.rotation.x = -0.55;
    weaponPivot.add(weapon);

    bodyPivot.add(torso, legL, legR, paulL, paulR, head, eyeL, eyeR, cape, weaponPivot);

    if (spriteKind === 'sovereign') {
      const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.24 * scale, 0.045 * scale, 8, 16), accentMat);
      crownRing.rotation.x = Math.PI / 2;
      crownRing.position.y = 2.06 * scale;
      bodyPivot.add(crownRing);
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055 * scale, 0.34 * scale, 5), accentMat);
        spike.position.set(Math.cos(ang) * 0.22 * scale, 2.24 * scale, Math.sin(ang) * 0.22 * scale);
        bodyPivot.add(spike);
      }
    }
  }

  const cShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.88 * scale, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false })
  );
  cShadow.position.y = 0.03;
  group.add(cShadow);

  return group;
}
