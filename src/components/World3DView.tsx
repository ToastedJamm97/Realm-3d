import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ENEMIES, ITEMS, SKILLS } from '../game/data';
import { canUseSkillForPath, getComputedStats } from '../game/engine';
import { AmbientLifeController, createAmbientLifeForRegion } from '../game/ambientLife';
import { soundEngine } from '../game/audio';
import { createHero3D, Hero3DRig } from '../game/hero3d';
import {
  CombatVfxInstance,
  computePlayerBasicHit,
  computeSkillHit,
  computeVoidStepHit,
  disposeEnemyActor,
  generateRegionEnemyActors,
  LiveEnemyActor,
  pickEnemyIntent,
  spawnEnemyActor,
  spawnSingleRoamingEnemyNear,
} from '../game/openCombat';
import {
  createAtmosphericSkyDome,
  createProceduralTexturePack,
  ProceduralTexturePack,
} from '../game/textures3d';
import {
  CombatCommand,
  Direction,
  EnemyTemplate,
  EngagedTargetHud,
  PlayerState,
  RegionId,
} from '../game/types';
import { getTownAt, getWorldMap, isTileWalkable } from '../game/world';
import {
  buildRegion3D,
  BuiltRegion3D,
  gridToWorld,
  resolveWorldCollisions,
  sampleGroundHeight,
  TILE_UNIT,
  worldToGrid,
} from '../game/world3dTerrain';

const _desiredCamPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _colPos = { x: 0, z: 0 };

const REGION_ATMOSPHERE: Record<
  RegionId,
  {
    skyTop: number;
    skyHorizon: number;
    fog: number;
    fogDensity: number;
    sunColor: number;
    sunInt: number;
    hemiSky: number;
    hemiGround: number;
  }
> = {
  overworld: {
    skyTop: 0x255799,
    skyHorizon: 0x99c4ea,
    fog: 0x89b4db,
    fogDensity: 0.0095,
    sunColor: 0xfff1d6,
    sunInt: 2.15,
    hemiSky: 0xaad0f5,
    hemiGround: 0x3b4d2b,
  },
  sunken_crypt: {
    skyTop: 0x090d1a,
    skyHorizon: 0x1e293b,
    fog: 0x131b2b,
    fogDensity: 0.025,
    sunColor: 0xa5b4fc,
    sunInt: 1.45,
    hemiSky: 0x475569,
    hemiGround: 0x0f172a,
  },
  frost_cavern: {
    skyTop: 0x2c567a,
    skyHorizon: 0xb9dcf4,
    fog: 0x8cb8d9,
    fogDensity: 0.018,
    sunColor: 0xe0f2fe,
    sunInt: 1.95,
    hemiSky: 0xbae6fd,
    hemiGround: 0x334155,
  },
  obsidian_vault: {
    skyTop: 0x170709,
    skyHorizon: 0x5c1d18,
    fog: 0x2d1112,
    fogDensity: 0.023,
    sunColor: 0xfb923c,
    sunInt: 1.85,
    hemiSky: 0x9a3412,
    hemiGround: 0x1c1917,
  },
  dead_realm: {
    skyTop: 0x0c0418,
    skyHorizon: 0x3b1363,
    fog: 0x220c3b,
    fogDensity: 0.021,
    sunColor: 0xd8b4fe,
    sunInt: 1.7,
    hemiSky: 0x7e22ce,
    hemiGround: 0x120621,
  },
};

export interface InputVectorRef {
  x: number;
  y: number;
}

interface World3DViewProps {
  player: PlayerState;
  paused: boolean;
  inputRef: React.MutableRefObject<InputVectorRef>;
  guardActiveRef: React.MutableRefObject<boolean>;
  voidChargeRef?: React.MutableRefObject<{ active: boolean; ratio: number }>;
  commandRef: React.MutableRefObject<CombatCommand | null>;
  onStepTile: (gx: number, gy: number, facing: Direction) => void;
  onCombatLog: (msg: string) => void;
  onTargetChange: (target: EngagedTargetHud | null) => void;
  onApplyPlayerPatch: (updater: (prev: PlayerState) => PlayerState) => void;
  onEnemyDefeated: (
    enemy: EnemyTemplate,
    kind: 'roaming' | 'boss' | 'beast' | 'bounty' | 'trial',
    beastId?: string
  ) => void;
  onTrialCompleted?: (trialId: string) => void;
  onPlayerDefeated: () => void;
}

export const World3DView: React.FC<World3DViewProps> = ({
  player,
  paused,
  inputRef,
  guardActiveRef,
  voidChargeRef,
  commandRef,
  onStepTile,
  onCombatLog,
  onTargetChange,
  onApplyPlayerPatch,
  onEnemyDefeated,
  onTrialCompleted,
  onPlayerDefeated,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef(player);
  const pausedRef = useRef(paused);

  const callbacksRef = useRef({
    onStepTile,
    onCombatLog,
    onTargetChange,
    onApplyPlayerPatch,
    onEnemyDefeated,
    onTrialCompleted,
    onPlayerDefeated,
  });

  playerRef.current = player;
  pausedRef.current = paused;
  callbacksRef.current = {
    onStepTile,
    onCombatLog,
    onTargetChange,
    onApplyPlayerPatch,
    onEnemyDefeated,
    onTrialCompleted,
    onPlayerDefeated,
  };

  const worldStateRef = useRef({
    region: player.region,
    gx: player.x,
    gy: player.y,
    wx: player.x * TILE_UNIT,
    wz: player.y * TILE_UNIT,
    yaw: 0,
    camYaw: 0,
    camDist: 14.5,
    camPitch: 0.56,
    sealedKey: player.sealedBeastIds.join(','),
    bossKey: player.defeatedBossIds.join(','),
    chestKey: player.openedChestIds.join(','),
  });

  const sceneCtxRef = useRef<{
    scene: THREE.Scene;
    heroRig: Hero3DRig;
    rebuildRegion: (r: RegionId) => void;
  } | null>(null);

  // Sync hero visuals or external teleport/region changes
  useEffect(() => {
    const ws = worldStateRef.current;
    const sc = sceneCtxRef.current;
    if (!sc) return;

    sc.heroRig.updateVisuals(player);

    const newSealed = player.sealedBeastIds.join(',');
    const newBoss = player.defeatedBossIds.join(',');
    const newChest = player.openedChestIds.join(',');

    ws.sealedKey = newSealed;
    ws.bossKey = newBoss;

    if (
      ws.region !== player.region ||
      ws.chestKey !== newChest
    ) {
      ws.region = player.region;
      ws.chestKey = newChest;
      sc.rebuildRegion(player.region);
    }

    const distTiles = Math.hypot(ws.wx / TILE_UNIT - player.x, ws.wz / TILE_UNIT - player.y);
    if (distTiles > 2.4) {
      const wp = gridToWorld(player.x, player.y);
      ws.wx = wp.x;
      ws.wz = wp.z;
      ws.gx = player.x;
      ws.gy = player.y;
      const gh = sampleGroundHeight(player.region, ws.wx, ws.wz);
      sc.heroRig.root.position.set(ws.wx, gh, ws.wz);
    }
  }, [player]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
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
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const texPack: ProceduralTexturePack = createProceduralTexturePack(
      renderer.capabilities.getMaxAnisotropy()
    );

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      52,
      (container.clientWidth || 800) / (container.clientHeight || 600),
      0.5,
      320
    );

    const initialAtm = REGION_ATMOSPHERE[playerRef.current.region];
    const skyDome = createAtmosphericSkyDome(
      initialAtm.skyTop,
      initialAtm.skyHorizon,
      initialAtm.sunColor
    );
    scene.add(skyDome);

    const hemi = new THREE.HemisphereLight(initialAtm.hemiSky, initialAtm.hemiGround, 0.9);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(initialAtm.sunColor, initialAtm.sunInt);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 90;
    const d = 28;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);
    scene.add(sun.target);

    const heroRig = createHero3D(playerRef.current, texPack);
    const startWp = gridToWorld(playerRef.current.x, playerRef.current.y);
    worldStateRef.current.wx = startWp.x;
    worldStateRef.current.wz = startWp.z;
    const startH = sampleGroundHeight(playerRef.current.region, startWp.x, startWp.z);
    heroRig.root.position.set(startWp.x, startH, startWp.z);
    scene.add(heroRig.root);

    let builtRegion: BuiltRegion3D | null = null;
    let ambientLife: AmbientLifeController | null = null;
    let enemyActors: LiveEnemyActor[] = [];
    const vfxList: CombatVfxInstance[] = [];

    const clearActors = () => {
      for (const a of enemyActors) {
        scene.remove(a.model);
        disposeEnemyActor(a);
      }
      enemyActors = [];
    };

    const spawnSlashVfx = (
      wx: number,
      wy: number,
      wz: number,
      yaw: number,
      colorHex: number,
      scale = 1,
      comboStep = 0
    ) => {
      const tiltZ =
        comboStep === 0 ? -0.44 : comboStep === 1 ? 0.36 : Math.PI * 0.44;
      const heightOff = comboStep === 2 ? 1.25 : 1.05;

      // Outer energy crescent wave
      const geoOuter = new THREE.TorusGeometry(2.15 * scale, 0.11 * scale, 6, 20, Math.PI * 0.92);
      geoOuter.rotateX(Math.PI / 2);
      const matOuter = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const meshOuter = new THREE.Mesh(geoOuter, matOuter);
      meshOuter.position.set(wx, wy + heightOff, wz);
      meshOuter.rotation.y = yaw - Math.PI * 0.46;
      meshOuter.rotation.z = tiltZ;
      scene.add(meshOuter);
      vfxList.push({ mesh: meshOuter, life: 0.25, maxLife: 0.25, kind: 'slash' });

      // Inner bright katana edge core
      const geoCore = new THREE.TorusGeometry(1.98 * scale, 0.042 * scale, 5, 18, Math.PI * 0.82);
      geoCore.rotateX(Math.PI / 2);
      const matCore = new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const meshCore = new THREE.Mesh(geoCore, matCore);
      meshCore.position.set(wx, wy + heightOff, wz);
      meshCore.rotation.y = yaw - Math.PI * 0.41;
      meshCore.rotation.z = tiltZ;
      scene.add(meshCore);
      vfxList.push({ mesh: meshCore, life: 0.2, maxLife: 0.2, kind: 'slash' });
    };

    const spawnShockwaveVfx = (wx: number, wy: number, wz: number, colorHex: number, maxLife = 0.42) => {
      const geo = new THREE.RingGeometry(0.4, 0.9, 28);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(wx, wy + 0.12, wz);
      scene.add(mesh);
      vfxList.push({ mesh, life: maxLife, maxLife, kind: 'ring' });
    };

    const spawnDashTrailVfx = (
      wx: number,
      wy: number,
      wz: number,
      yaw: number,
      chargeRatio: number
    ) => {
      const geo = new THREE.TorusGeometry(0.68 + chargeRatio * 0.3, 0.055, 6, 18);
      const mat = new THREE.MeshBasicMaterial({
        color: chargeRatio > 0.65 ? 0xe879f9 : 0xa855f7,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(wx, wy + 0.95, wz);
      mesh.rotation.y = yaw;
      scene.add(mesh);
      vfxList.push({ mesh, life: 0.28, maxLife: 0.28, kind: 'ring' });
    };

    const spawnBurstSparks = (wx: number, wy: number, wz: number, colorHex: number, count = 8) => {
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 2.5 + Math.random() * 4.5;
        const geo = new THREE.OctahedronGeometry(0.14, 0);
        const mat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.95,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(wx, wy + 1.0, wz);
        scene.add(mesh);
        vfxList.push({
          mesh,
          life: 0.48,
          maxLife: 0.48,
          kind: 'spark',
          vx: Math.cos(ang) * spd,
          vy: 2.2 + Math.random() * 3.0,
          vz: Math.sin(ang) * spd,
        });
      }
    };

    const rebuildRegion = (r: RegionId) => {
      if (builtRegion) {
        scene.remove(builtRegion.group);
        builtRegion.dispose();
      }
      if (ambientLife) {
        scene.remove(ambientLife.group);
        ambientLife.dispose();
        ambientLife = null;
      }
      clearActors();
      const p = playerRef.current;
      builtRegion = buildRegion3D(
        r,
        p.sealedBeastIds,
        p.defeatedBossIds,
        p.openedChestIds,
        texPack
      );
      scene.add(builtRegion.group);
      ambientLife = createAmbientLifeForRegion(r, texPack);
      scene.add(ambientLife.group);

      enemyActors = generateRegionEnemyActors(
        r,
        p.sealedBeastIds,
        p.defeatedBossIds,
        texPack
      );
      for (const a of enemyActors) {
        scene.add(a.model);
      }
      callbacksRef.current.onTargetChange(null);

      const atm = REGION_ATMOSPHERE[r];
      scene.background = new THREE.Color(atm.skyHorizon);
      scene.fog = new THREE.FogExp2(atm.fog, atm.fogDensity);
      const skyMat = skyDome.material as THREE.ShaderMaterial;
      skyMat.uniforms.topColor.value.setHex(atm.skyTop);
      skyMat.uniforms.bottomColor.value.setHex(atm.skyHorizon);
      skyMat.uniforms.sunColor.value.setHex(atm.sunColor);

      sun.color.setHex(atm.sunColor);
      sun.intensity = atm.sunInt;
      hemi.color.setHex(atm.hemiSky);
      hemi.groundColor.setHex(atm.hemiGround);
    };

    rebuildRegion(playerRef.current.region);
    sceneCtxRef.current = { scene, heroRig, rebuildRegion };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    camera.position.set(startWp.x, startH + 9.5, startWp.z + 12.2);
    camera.lookAt(startWp.x, startH + 1.2, startWp.z);

    // Multi-touch friendly orbit drag + pinch zoom + desktop wheel zoom
    const pointers = new Map<number, { x: number; y: number }>();
    let prevPinchDist = 0;

    const getPinchDist = () => {
      const vals = Array.from(pointers.values());
      if (vals.length < 2) return 0;
      return Math.hypot(vals[0].x - vals[1].x, vals[0].y - vals[1].y);
    };

    const onPointerDown = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) prevPinchDist = getPinchDist();
    };

    const onPointerMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size === 1) {
        worldStateRef.current.camYaw -= dx * 0.0072;
        worldStateRef.current.camPitch = THREE.MathUtils.clamp(
          worldStateRef.current.camPitch + dy * 0.0042,
          0.26,
          1.12
        );
      } else if (pointers.size >= 2) {
        const dist = getPinchDist();
        if (prevPinchDist > 0 && dist > 0) {
          const delta = prevPinchDist - dist;
          worldStateRef.current.camDist = THREE.MathUtils.clamp(
            worldStateRef.current.camDist + delta * 0.035,
            8,
            26
          );
        }
        prevPinchDist = dist;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) prevPinchDist = 0;
    };

    const onWheel = (e: WheelEvent) => {
      worldStateRef.current.camDist = THREE.MathUtils.clamp(
        worldStateRef.current.camDist + e.deltaY * 0.012,
        8,
        26
      );
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    domEl.addEventListener('wheel', onWheel, { passive: true });

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    domEl.addEventListener('webglcontextlost', onContextLost);

    const resize = () => {
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 600;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    // Real-Time Open-World Combat State
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let lastCommandSeq = 0;
    let attackCooldown = 0;
    let comboStep = 0;
    let comboResetTimer = 0;
    let dodgeCooldown = 0;
    let dodgeTimer = 0;
    let dodgeSpeed = 27.0;
    let dodgeCharge = 0;
    let dodgeDx = 0;
    let dodgeDz = 0;
    let dashTrailTimer = 0;
    let chargeSparkTimer = 0;
    const dashHitUids = new Set<string>();
    let iFrameTimer = 0;
    let parryWindowTimer = 0;
    let wasGuarding = false;
    let shieldBuffTimer = 0;
    let berserkTimer = 0;
    let respawnTimer = 0;
    let bountyCheckTimer = 14;
    let hudSyncTimer = 0;
    let engagedUid: string | null = null;
    let deadTriggered = false;

    const removeAndRewardEnemy = (actor: LiveEnemyActor) => {
      spawnBurstSparks(actor.wx, actor.wy, actor.wz, 0xc084fc, 12);
      scene.remove(actor.model);
      disposeEnemyActor(actor);
      enemyActors = enemyActors.filter((e) => e.uid !== actor.uid);
      if (engagedUid === actor.uid) {
        engagedUid = null;
        callbacksRef.current.onTargetChange(null);
      }
      callbacksRef.current.onEnemyDefeated(actor.template, actor.kind, actor.beastId);
      if (actor.trialId && !enemyActors.some((e) => e.trialId === actor.trialId)) {
        callbacksRef.current.onTrialCompleted?.(actor.trialId);
      }
    };

    const findNearestEnemy = (maxDist: number): LiveEnemyActor | null => {
      const ws = worldStateRef.current;
      let best: LiveEnemyActor | null = null;
      let bestD = maxDist;
      for (const a of enemyActors) {
        const dist = Math.hypot(a.wx - ws.wx, a.wz - ws.wz);
        if (dist < bestD) {
          bestD = dist;
          best = a;
        }
      }
      return best;
    };

    const handleCombatCommand = (cmd: CombatCommand) => {
      const ws = worldStateRef.current;
      const p = playerRef.current;
      const stats = getComputedStats(p);

      if (cmd.type === 'attack') {
        if (attackCooldown > 0) return;
        const currentStep = comboStep;
        comboStep = (comboStep + 1) % 3;
        comboResetTimer = 0.85;
        attackCooldown = currentStep === 2 ? 0.42 : 0.31;
        soundEngine.sfx('slash');
        heroRig.triggerSlash(currentStep);

        // Soft auto-aim toward closest enemy within melee reach
        const target = findNearestEnemy(6.4);
        if (target) {
          ws.yaw = Math.atan2(target.wx - ws.wx, target.wz - ws.wz);
        }

        const gh = heroRig.root.position.y;
        const slashColor = currentStep === 2 ? 0xe879f9 : 0xc084fc;
        spawnSlashVfx(
          ws.wx,
          gh,
          ws.wz,
          ws.yaw,
          slashColor,
          currentStep === 2 ? 1.24 : 1.0,
          currentStep
        );
        if (currentStep === 2) {
          spawnShockwaveVfx(ws.wx, gh, ws.wz, 0xa855f7, 0.3);
        }

        const fx = Math.sin(ws.yaw);
        const fz = Math.cos(ws.yaw);
        const reach = currentStep === 2 ? 5.1 : 4.6;
        const hitTargets = enemyActors.filter((a) => {
          const dx = a.wx - ws.wx;
          const dz = a.wz - ws.wz;
          const dist = Math.hypot(dx, dz);
          if (dist > reach) return false;
          if (dist < 1.9) return true;
          const dot = (dx / dist) * fx + (dz / dist) * fz;
          return dot >= -0.15;
        });

        let totalHeal = 0;
        let totalFury = 0;
        const hitMsgs: string[] = [];
        const defeatedList: LiveEnemyActor[] = [];

        for (const a of hitTargets) {
          const hit = computePlayerBasicHit(p, a.template);
          const berserkMult = p.originPath === 'Dark' && berserkTimer > 0 ? 1.35 : 1.0;
          const comboDmg = Math.round(
            hit.dmg * (currentStep === 2 ? 1.18 : 1.0) * berserkMult
          );
          a.hp = Math.max(0, a.hp - comboDmg);
          a.hitFlashTimer = 0.18;
          a.hpBarGroup.visible = true;
          a.hpBarFill.scale.x = Math.max(0.01, a.hp / a.maxHp);
          const dist = Math.max(0.4, Math.hypot(a.wx - ws.wx, a.wz - ws.wz));
          const knockForce = currentStep === 2 ? 9.2 : 6.6;
          a.knockVx = ((a.wx - ws.wx) / dist) * knockForce;
          a.knockVz = ((a.wz - ws.wz) / dist) * knockForce;
          if (a.state === 'patrol') {
            a.state = 'chase';
            a.stateTimer = 0.25;
          }
          engagedUid = a.uid;
          totalHeal += hit.lifestealHeal;
          totalFury += hit.furyGain;
          spawnBurstSparks(
            a.wx,
            a.wy,
            a.wz,
            hit.isCrit ? 0xfbbf24 : slashColor,
            hit.isCrit || currentStep === 2 ? 9 : 5
          );
          hitMsgs.push(`${a.template.name} -${comboDmg}${hit.isCrit ? ' CRIT!' : ''}`);

          if (a.hp <= 0) {
            defeatedList.push(a);
          }
        }

        if (totalHeal > 0 || totalFury > 0) {
          callbacksRef.current.onApplyPlayerPatch((prev) => {
            const st = getComputedStats(prev);
            return {
              ...prev,
              hp: Math.min(st.maxHp, prev.hp + totalHeal),
              fury: Math.min(100, prev.fury + totalFury),
            };
          });
        }
        if (hitMsgs.length > 0) {
          callbacksRef.current.onCombatLog(hitMsgs.slice(0, 2).join(' · '));
        }
        for (const def of defeatedList) {
          removeAndRewardEnemy(def);
        }
      } else if (cmd.type === 'dodge') {
        if (dodgeCooldown > 0) return;
        const charge = THREE.MathUtils.clamp(cmd.charge ?? 0, 0, 1);
        dodgeCharge = charge;
        const dodgeDuration = 0.16 + charge * 0.28;
        dodgeSpeed = 26.0 + charge * 26.0;
        dodgeCooldown = 0.85 + charge * 0.55;
        dodgeTimer = dodgeDuration;
        iFrameTimer = dodgeDuration + 0.28;
        dashTrailTimer = 0;
        dashHitUids.clear();
        soundEngine.sfx('shadow');

        const inp = inputRef.current;
        const mag = Math.hypot(inp.x, inp.y);
        if (mag > 0.1) {
          const sinY = Math.sin(ws.camYaw);
          const cosY = Math.cos(ws.camYaw);
          const nx = inp.x / mag;
          const ny = inp.y / mag;
          dodgeDx = nx * cosY + ny * sinY;
          dodgeDz = -nx * sinY + ny * cosY;
          const len = Math.hypot(dodgeDx, dodgeDz) || 1;
          dodgeDx /= len;
          dodgeDz /= len;
          ws.yaw = Math.atan2(dodgeDx, dodgeDz);
        } else {
          dodgeDx = Math.sin(ws.yaw);
          dodgeDz = Math.cos(ws.yaw);
        }
        const gh = heroRig.root.position.y;
        spawnShockwaveVfx(ws.wx, gh, ws.wz, charge > 0.65 ? 0xe879f9 : 0xa855f7, 0.34);
        spawnBurstSparks(ws.wx, gh, ws.wz, 0xc084fc, Math.round(7 + charge * 9));
        callbacksRef.current.onCombatLog(
          charge >= 0.75
            ? 'Full-Charge Void Step! Black Lightning Blitz!'
            : charge >= 0.25
              ? 'Charged Void Step! Surging forward with lightning!'
              : 'Void Step! Quick black-lightning dash.'
        );
      } else if (cmd.type === 'skill') {
        const skill = SKILLS[cmd.skillId];
        if (!skill) return;
        if (!canUseSkillForPath(p.originPath, skill)) {
          callbacksRef.current.onCombatLog(
            `Sealed! Path of ${p.originPath} cannot cast ${skill.name}.`
          );
          return;
        }
        if (p.mp < skill.manaCost) {
          callbacksRef.current.onCombatLog(`Not enough MP for ${skill.name}!`);
          return;
        }
        if (skill.furyCost && p.fury < skill.furyCost) {
          callbacksRef.current.onCombatLog(`Need ${skill.furyCost} Fury for ${skill.name}!`);
          return;
        }
        if (attackCooldown > 0.12) return;
        attackCooldown = 0.42;

        if (skill.isBerserkUnleash && p.originPath === 'Dark') {
          berserkTimer = 10.0;
          heroRig.setBerserkState(true);
        }

        if (skill.school === 'light') soundEngine.sfx('light');
        else if (skill.isBerserkUnleash) soundEngine.sfx('fury');
        else if (skill.school === 'shadow') soundEngine.sfx('shadow');
        else soundEngine.sfx('slash');

        heroRig.triggerSkillPose();
        if (skill.powerMultiplier > 0) {
          heroRig.triggerSlash(2);
        }
        const nearest = findNearestEnemy(8.5);
        if (nearest && skill.powerMultiplier > 0) {
          ws.yaw = Math.atan2(nearest.wx - ws.wx, nearest.wz - ws.wz);
        }

        const vfxColor =
          skill.school === 'light'
            ? 0xfef08a
            : skill.isBerserkUnleash
              ? 0xf43f5e
              : skill.school === 'beast'
                ? 0x34d399
                : 0xa855f7;

        const gh = heroRig.root.position.y;
        spawnShockwaveVfx(ws.wx, gh, ws.wz, vfxColor, 0.45);
        if (skill.powerMultiplier > 0) {
          spawnSlashVfx(ws.wx, gh, ws.wz, ws.yaw, vfxColor, 1.4, 2);
        }

        let healTotal = skill.healAmount ? skill.healAmount + Math.round(stats.mag * 0.7) : 0;
        if (skill.shieldTurns) {
          shieldBuffTimer = Math.max(shieldBuffTimer, skill.shieldTurns * 3.5);
        }

        const hitRadius = skill.isBerserkUnleash || skill.school === 'light' ? 7.2 : 6.0;
        const defeatedList: LiveEnemyActor[] = [];
        const logs: string[] = [];

        if (skill.powerMultiplier > 0) {
          for (const a of enemyActors) {
            const dist = Math.hypot(a.wx - ws.wx, a.wz - ws.wz);
            if (dist > hitRadius) continue;

            const res = computeSkillHit(p, skill, a.template);
            a.hp = Math.max(0, a.hp - res.dmg);
            a.hitFlashTimer = 0.22;
            a.hpBarGroup.visible = true;
            a.hpBarFill.scale.x = Math.max(0.01, a.hp / a.maxHp);
            const kDist = Math.max(0.5, dist);
            a.knockVx = ((a.wx - ws.wx) / kDist) * 8.5;
            a.knockVz = ((a.wz - ws.wz) / kDist) * 8.5;
            if (res.stunned) {
              a.state = 'stunned';
              a.stateTimer = 2.4;
            } else if (a.state === 'patrol') {
              a.state = 'chase';
            }
            engagedUid = a.uid;
            healTotal += res.lifestealHeal;
            spawnBurstSparks(a.wx, a.wy, a.wz, vfxColor, 8);
            logs.push(
              `${a.template.name} -${res.dmg}${res.stunned ? ' (STUN!)' : ''}`
            );
            if (a.hp <= 0) defeatedList.push(a);
          }
        }

        callbacksRef.current.onApplyPlayerPatch((prev) => {
          const st = getComputedStats(prev);
          const furyGain = st.hasShadowAffinity ? skill.furyGain || 0 : 0;
          return {
            ...prev,
            mp: Math.max(0, prev.mp - skill.manaCost),
            hp: Math.min(st.maxHp, prev.hp + healTotal),
            fury: st.hasShadowAffinity
              ? Math.max(
                  0,
                  Math.min(100, prev.fury - (skill.furyCost || 0) + furyGain)
                )
              : 0,
          };
        });

        const berserkBanner =
          skill.isBerserkUnleash && p.originPath === 'Dark' ? ' [BERSERKER MODE 10s!]' : '';
        callbacksRef.current.onCombatLog(
          logs.length > 0
            ? `${skill.name}${berserkBanner}: ${logs.slice(0, 2).join(' · ')}`
            : `${skill.name}${berserkBanner} activated!`
        );
        for (const def of defeatedList) {
          removeAndRewardEnemy(def);
        }
      } else if (cmd.type === 'potion') {
        const inv = p.inventory.find((i) => i.uid === cmd.uid);
        if (!inv) return;
        const tpl = ITEMS[inv.templateId];
        if (!tpl) return;
        soundEngine.sfx('heal');
        spawnShockwaveVfx(ws.wx, heroRig.root.position.y, ws.wz, 0x34d399, 0.38);

        callbacksRef.current.onApplyPlayerPatch((prev) => {
          const st = getComputedStats(prev);
          const nextInv = prev.inventory
            .map((item) =>
              item.uid === cmd.uid ? { ...item, quantity: item.quantity - 1 } : item
            )
            .filter((item) => item.quantity > 0);
          return {
            ...prev,
            inventory: nextInv,
            hp: Math.min(st.maxHp, prev.hp + (tpl.healHp || 0)),
            mp: Math.min(st.maxMp, prev.mp + (tpl.healMp || 0)),
            fury: st.hasShadowAffinity
              ? Math.min(100, prev.fury + (tpl.gainFury || 0))
              : 0,
          };
        });
        callbacksRef.current.onCombatLog(`Used ${tpl.name}!`);
      } else if (cmd.type === 'spawn_trial') {
        if (enemyActors.some((e) => e.trialId === cmd.trialId)) {
          callbacksRef.current.onCombatLog('Trial enemies are already active nearby!');
          return;
        }
        soundEngine.sfx('fury');
        const map = getWorldMap(ws.region);
        const wpCenter = gridToWorld(cmd.x, cmd.y);
        const ghCenter = sampleGroundHeight(ws.region, wpCenter.x, wpCenter.z);
        spawnShockwaveVfx(wpCenter.x, ghCenter, wpCenter.z, 0xf59e0b, 0.55);

        let idxOffset = 0;
        for (const groupSpec of cmd.enemies) {
          const tpl = ENEMIES[groupSpec.templateId];
          if (!tpl) continue;
          for (let c = 0; c < groupSpec.count; c++) {
            const ang = (idxOffset / 4) * Math.PI * 2 + 0.5;
            idxOffset += 1;
            let gx = THREE.MathUtils.clamp(Math.round(cmd.x + Math.cos(ang) * 3), 2, map.width - 3);
            let gy = THREE.MathUtils.clamp(Math.round(cmd.y + Math.sin(ang) * 3), 2, map.height - 3);
            if (!isTileWalkable(map.tiles[gy][gx])) {
              gx = cmd.x;
              gy = cmd.y;
            }
            const actor = spawnEnemyActor(tpl, 'trial', ws.region, gx, gy, texPack, undefined, cmd.trialId);
            actor.state = 'chase';
            scene.add(actor.model);
            enemyActors.push(actor);
          }
        }
        callbacksRef.current.onCombatLog('Trial Obelisk awakened! Defeat the summoned challengers!');
      }
    };

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(0.08, clock.getDelta());
      const elapsed = clock.elapsedTime;
      const ws = worldStateRef.current;
      const p = playerRef.current;

      if (p.hp > 0) deadTriggered = false;

      if (!pausedRef.current && p.hp > 0) {
        if (attackCooldown > 0) attackCooldown = Math.max(0, attackCooldown - dt);
        if (comboResetTimer > 0) {
          comboResetTimer = Math.max(0, comboResetTimer - dt);
          if (comboResetTimer === 0) comboStep = 0;
        }
        if (dodgeCooldown > 0) dodgeCooldown = Math.max(0, dodgeCooldown - dt);
        if (iFrameTimer > 0) iFrameTimer = Math.max(0, iFrameTimer - dt);
        if (shieldBuffTimer > 0) shieldBuffTimer = Math.max(0, shieldBuffTimer - dt);
        if (berserkTimer > 0) berserkTimer = Math.max(0, berserkTimer - dt);
        heroRig.setBerserkState(p.originPath === 'Dark' && berserkTimer > 0);

        // Guard & Timed Parry Window
        const guarding = guardActiveRef.current;
        if (guarding && !wasGuarding) {
          parryWindowTimer = 0.45;
        } else if (!guarding) {
          parryWindowTimer = 0;
        } else if (parryWindowTimer > 0) {
          parryWindowTimer = Math.max(0, parryWindowTimer - dt);
        }
        wasGuarding = guarding;
        heroRig.setGuardState(guarding, parryWindowTimer > 0);

        // Void Step charge state visual feedback
        const isVoidCharging = Boolean(voidChargeRef?.current.active && dodgeTimer <= 0);
        const voidChargeRatio = voidChargeRef?.current.ratio ?? 0;
        heroRig.setVoidStepState(isVoidCharging, voidChargeRatio, dodgeTimer > 0);
        if (isVoidCharging) {
          chargeSparkTimer -= dt;
          if (chargeSparkTimer <= 0) {
            chargeSparkTimer = 0.16 - voidChargeRatio * 0.08;
            spawnBurstSparks(
              ws.wx,
              heroRig.root.position.y,
              ws.wz,
              voidChargeRatio > 0.7 ? 0xf5d0fe : 0xa855f7,
              2
            );
          }
        }

        // Consume Combat Commands from React HUD / Keyboard
        const cmd = commandRef.current;
        if (cmd && cmd.seq !== lastCommandSeq) {
          lastCommandSeq = cmd.seq;
          commandRef.current = null;
          handleCombatCommand(cmd);
        }

        // Player Movement (Void Step dash OR normal camera-relative stick/WASD)
        const map = getWorldMap(ws.region);
        let isMoving = false;
        let moveDx = 0;
        let moveDz = 0;
        let speed = 11.5;

        if (dodgeTimer > 0) {
          dodgeTimer = Math.max(0, dodgeTimer - dt);
          isMoving = true;
          moveDx = dodgeDx;
          moveDz = dodgeDz;
          speed = dodgeSpeed;

          dashTrailTimer -= dt;
          if (dashTrailTimer <= 0) {
            dashTrailTimer = 0.045;
            spawnDashTrailVfx(ws.wx, heroRig.root.position.y, ws.wz, ws.yaw, dodgeCharge);
          }

          // Deal light lightning-void damage once per enemy dashed near/through
          const dashRadius = 2.4 + dodgeCharge * 0.65;
          const dashDefeated: LiveEnemyActor[] = [];
          const dashHits: string[] = [];
          let dashFury = 0;
          for (const a of enemyActors) {
            if (dashHitUids.has(a.uid)) continue;
            const dist = Math.hypot(a.wx - ws.wx, a.wz - ws.wz);
            if (dist <= dashRadius) {
              dashHitUids.add(a.uid);
              const vHit = computeVoidStepHit(p, a.template, dodgeCharge);
              a.hp = Math.max(0, a.hp - vHit.dmg);
              a.hitFlashTimer = 0.18;
              a.hpBarGroup.visible = true;
              a.hpBarFill.scale.x = Math.max(0.01, a.hp / a.maxHp);
              const dSafe = Math.max(0.4, dist);
              a.knockVx = ((a.wx - ws.wx) / dSafe) * (4.8 + dodgeCharge * 3.2);
              a.knockVz = ((a.wz - ws.wz) / dSafe) * (4.8 + dodgeCharge * 3.2);
              if (a.state === 'patrol') {
                a.state = 'chase';
                a.stateTimer = 0.25;
              }
              engagedUid = a.uid;
              dashFury += vHit.furyGain;
              spawnBurstSparks(
                a.wx,
                a.wy,
                a.wz,
                dodgeCharge > 0.65 ? 0xf5d0fe : 0xc084fc,
                Math.round(5 + dodgeCharge * 5)
              );
              dashHits.push(`${a.template.name} -${vHit.dmg}`);
              if (a.hp <= 0) dashDefeated.push(a);
            }
          }
          if (dashFury > 0) {
            callbacksRef.current.onApplyPlayerPatch((prev) => ({
              ...prev,
              fury: Math.min(100, prev.fury + dashFury),
            }));
          }
          if (dashHits.length > 0) {
            soundEngine.sfx('slash');
            callbacksRef.current.onCombatLog(`Void Step Surge: ${dashHits.slice(0, 2).join(' · ')}`);
          }
          for (const def of dashDefeated) {
            removeAndRewardEnemy(def);
          }
        } else {
          const inp = inputRef.current;
          const mag = Math.hypot(inp.x, inp.y);
          if (mag > 0.06) {
            isMoving = true;
            const clampedMag = Math.min(1, mag);
            const berserkSpeedMult = p.originPath === 'Dark' && berserkTimer > 0 ? 1.25 : 1;
            speed =
              (isVoidCharging ? 5.2 : guarding ? 6.0 : 11.8 * berserkSpeedMult) * clampedMag;
            const sinY = Math.sin(ws.camYaw);
            const cosY = Math.cos(ws.camYaw);
            const nxInp = inp.x / mag;
            const nyInp = inp.y / mag;
            moveDx = nxInp * cosY + nyInp * sinY;
            moveDz = -nxInp * sinY + nyInp * cosY;
            const len = Math.hypot(moveDx, moveDz) || 1;
            moveDx /= len;
            moveDz /= len;
          }
        }

        const isPointWalkable = (wx: number, wz: number): boolean => {
          const g = worldToGrid(wx, wz);
          return (
            g.gx >= 0 &&
            g.gx < map.width &&
            g.gy >= 0 &&
            g.gy < map.height &&
            isTileWalkable(map.tiles[g.gy][g.gx])
          );
        };

        const isRadiusWalkable = (wx: number, wz: number, pad: number): boolean =>
          isPointWalkable(wx, wz) &&
          isPointWalkable(wx + pad, wz) &&
          isPointWalkable(wx - pad, wz) &&
          isPointWalkable(wx, wz + pad) &&
          isPointWalkable(wx, wz - pad);

        const HERO_RADIUS = 0.48;
        const TERRAIN_PAD = 0.34;

        if (isMoving) {
          const totalDist = speed * dt;
          const subSteps = Math.max(1, Math.ceil(totalDist / 0.3));
          const stepX = (moveDx * totalDist) / subSteps;
          const stepZ = (moveDz * totalDist) / subSteps;

          for (let s = 0; s < subSteps; s++) {
            const strictNow = isRadiusWalkable(ws.wx, ws.wz, TERRAIN_PAD);
            const candX = ws.wx + stepX;
            if (
              strictNow
                ? isRadiusWalkable(candX, ws.wz, TERRAIN_PAD)
                : isPointWalkable(candX, ws.wz)
            ) {
              ws.wx = candX;
            }
            const candZ = ws.wz + stepZ;
            if (
              strictNow
                ? isRadiusWalkable(ws.wx, candZ, TERRAIN_PAD)
                : isPointWalkable(ws.wx, candZ)
            ) {
              ws.wz = candZ;
            }

            _colPos.x = ws.wx;
            _colPos.z = ws.wz;
            if (builtRegion) {
              resolveWorldCollisions(_colPos, HERO_RADIUS, builtRegion.colliderIndex);
            }
            if (dodgeTimer <= 0 && ambientLife) {
              ambientLife.resolveNpcCollision(_colPos, HERO_RADIUS);
            }
            if (isPointWalkable(_colPos.x, _colPos.z)) {
              ws.wx = _colPos.x;
              ws.wz = _colPos.z;
            }
          }

          if (dodgeTimer <= 0) {
            const targetYaw = Math.atan2(moveDx, moveDz);
            let diff = targetYaw - ws.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            ws.yaw += diff * Math.min(1, dt * 13);
          }

          const currGrid = worldToGrid(ws.wx, ws.wz);
          if (currGrid.gx !== ws.gx || currGrid.gy !== ws.gy) {
            ws.gx = currGrid.gx;
            ws.gy = currGrid.gy;
            const facing: Direction =
              Math.abs(moveDx) > Math.abs(moveDz)
                ? moveDx > 0
                  ? 'right'
                  : 'left'
                : moveDz > 0
                  ? 'down'
                  : 'up';
            callbacksRef.current.onStepTile(currGrid.gx, currGrid.gy, facing);
          }
        } else {
          // Even when idle, ensure NPCs or obstacles never overlap the hero
          _colPos.x = ws.wx;
          _colPos.z = ws.wz;
          if (builtRegion) {
            resolveWorldCollisions(_colPos, HERO_RADIUS, builtRegion.colliderIndex);
          }
          if (dodgeTimer <= 0 && ambientLife) {
            ambientLife.resolveNpcCollision(_colPos, HERO_RADIUS);
          }
          if (isPointWalkable(_colPos.x, _colPos.z)) {
            ws.wx = _colPos.x;
            ws.wz = _colPos.z;
          }
        }

        // Prevent walking straight through standing enemies (Void Step still dashes past them)
        if (dodgeTimer <= 0 && enemyActors.length > 0) {
          for (let ei = 0; ei < enemyActors.length; ei++) {
            const ea = enemyActors[ei];
            const minSep = ea.template.isBoss ? 1.15 : 0.88;
            const dx = ws.wx - ea.wx;
            const dz = ws.wz - ea.wz;
            const dSq = dx * dx + dz * dz;
            if (dSq < minSep * minSep && dSq > 1e-6) {
              const d = Math.sqrt(dSq);
              const push = minSep - d;
              const px = ws.wx + (dx / d) * push;
              const pz = ws.wz + (dz / d) * push;
              if (isPointWalkable(px, pz)) {
                ws.wx = px;
                ws.wz = pz;
              }
            }
          }
          if (builtRegion) {
            _colPos.x = ws.wx;
            _colPos.z = ws.wz;
            resolveWorldCollisions(_colPos, HERO_RADIUS, builtRegion.colliderIndex);
            if (isPointWalkable(_colPos.x, _colPos.z)) {
              ws.wx = _colPos.x;
              ws.wz = _colPos.z;
            }
          }
        }

        const heroTile = map.tiles[ws.gy]?.[ws.gx];
        const playerInTown =
          heroTile === 'town_plaza' ||
          heroTile === 'town_gate' ||
          Boolean(getTownAt(ws.region, ws.gx, ws.gy));

        // Periodic Roaming Respawn + Reputation Bounty Hunter Ambush
        respawnTimer += dt;
        if (respawnTimer > 14) {
          respawnTimer = 0;
          const roamingCount = enemyActors.filter((e) => e.kind === 'roaming').length;
          const cap = ws.region === 'overworld' ? 50 : 14;
          if (roamingCount < cap) {
            const spawned = spawnSingleRoamingEnemyNear(ws.region, ws.wx, ws.wz, texPack);
            if (spawned) {
              scene.add(spawned.model);
              enemyActors.push(spawned);
            }
          }
        }

        bountyCheckTimer -= dt;
        if (bountyCheckTimer <= 0) {
          bountyCheckTimer = 26;
          if (!playerInTown && !enemyActors.some((e) => e.kind === 'bounty')) {
            if (p.reputation <= -45 || p.reputation >= 45) {
              const hunterId =
                p.reputation <= -45 ? 'hunter_royal_marshal' : 'hunter_shadow_assassin';
              const tpl = ENEMIES[hunterId];
              const angle = Math.random() * Math.PI * 2;
              const gx = THREE.MathUtils.clamp(
                Math.round(ws.wx / TILE_UNIT + Math.cos(angle) * 6),
                2,
                map.width - 3
              );
              const gy = THREE.MathUtils.clamp(
                Math.round(ws.wz / TILE_UNIT + Math.sin(angle) * 6),
                2,
                map.height - 3
              );
              if (tpl && isTileWalkable(map.tiles[gy][gx])) {
                const hunter = spawnEnemyActor(tpl, 'bounty', ws.region, gx, gy, texPack);
                hunter.state = 'chase';
                scene.add(hunter.model);
                enemyActors.push(hunter);
                callbacksRef.current.onCombatLog(
                  p.reputation <= -45
                    ? 'A Royal Bounty Marshal ambushes you!'
                    : 'A Vaelkor Shadow Hunter hunts your renown!'
                );
              }
            }
          }
        }

        // Update Live Enemy AI & Combat Collisions
        for (let i = enemyActors.length - 1; i >= 0; i--) {
          const a = enemyActors[i];

          // Knockback & Hit Flash
          if (Math.abs(a.knockVx) > 0.1 || Math.abs(a.knockVz) > 0.1) {
            const nx = a.wx + a.knockVx * dt;
            const nz = a.wz + a.knockVz * dt;
            const tg = worldToGrid(nx, nz);
            if (
              tg.gx >= 1 &&
              tg.gx < map.width - 1 &&
              tg.gy >= 1 &&
              tg.gy < map.height - 1 &&
              isTileWalkable(map.tiles[tg.gy][tg.gx])
            ) {
              a.wx = nx;
              a.wz = nz;
            }
            a.knockVx *= Math.exp(-10 * dt);
            a.knockVz *= Math.exp(-10 * dt);
          }

          if (a.hitFlashTimer > 0) {
            a.hitFlashTimer = Math.max(0, a.hitFlashTimer - dt);
            a.model.scale.setScalar(1 + Math.sin(a.hitFlashTimer * 40) * 0.08);
          } else {
            a.model.scale.setScalar(1);
          }

          const dxP = ws.wx - a.wx;
          const dzP = ws.wz - a.wz;
          const distP = Math.hypot(dxP, dzP);
          const aggroRange = a.template.isBoss ? 15 : 12.5;
          const attackReach = a.template.isBoss ? 3.9 : 2.95;
          const leashDist = a.template.isBoss ? 22 : 28;
          const distHome = Math.hypot(a.wx - a.spawnWx, a.wz - a.spawnWz);

          const ringMat = a.telegraphRing.material as THREE.MeshBasicMaterial;

          if (a.state === 'stunned') {
            a.stateTimer -= dt;
            ringMat.color.setHex(0x38bdf8);
            ringMat.opacity = 0.45;
            if (a.stateTimer <= 0) {
              a.state = 'chase';
            }
          } else if (playerInTown || distHome > leashDist) {
            a.state = 'patrol';
            ringMat.opacity = 0;
            if (distHome > 2.0) {
              const hx = a.spawnWx - a.wx;
              const hz = a.spawnWz - a.wz;
              const hd = Math.hypot(hx, hz) || 1;
              a.wx += (hx / hd) * 4.5 * dt;
              a.wz += (hz / hd) * 4.5 * dt;
              a.yaw = Math.atan2(hx, hz);
            }
          } else if (a.state === 'patrol') {
            ringMat.opacity = 0;
            a.stateTimer -= dt;
            if (a.stateTimer <= 0) {
              a.patrolAngle += (Math.random() - 0.5) * 2.4;
              a.stateTimer = 1.6 + Math.random() * 1.8;
            }
            const pSpeed = 1.35;
            const nx = a.wx + Math.sin(a.patrolAngle) * pSpeed * dt;
            const nz = a.wz + Math.cos(a.patrolAngle) * pSpeed * dt;
            const pg = worldToGrid(nx, nz);
            if (
              pg.gx >= 1 &&
              pg.gx < map.width - 1 &&
              pg.gy >= 1 &&
              pg.gy < map.height - 1
            ) {
              const patrolTile = map.tiles[pg.gy][pg.gx];
              if (
                isTileWalkable(patrolTile) &&
                patrolTile !== 'town_plaza' &&
                patrolTile !== 'town_gate' &&
                Math.hypot(nx - a.spawnWx, nz - a.spawnWz) < 6.5
              ) {
                a.wx = nx;
                a.wz = nz;
                a.yaw = a.patrolAngle;
              }
            }
            if (distP < aggroRange) {
              a.state = 'chase';
              engagedUid = a.uid;
            }
          } else if (a.state === 'chase') {
            ringMat.opacity = 0;
            a.yaw = Math.atan2(dxP, dzP);
            if (distP > aggroRange * 1.5 && a.hp === a.maxHp) {
              a.state = 'patrol';
            } else if (distP <= attackReach) {
              a.state = 'windup';
              a.intent = pickEnemyIntent(a.template);
              a.stateTimer = a.intent === 'heavy_strike' ? 0.85 : 0.68;
              engagedUid = a.uid;
            } else {
              const cSpeed = 3.8 + a.template.speed * 0.14;
              const nx = a.wx + (dxP / (distP || 1)) * cSpeed * dt;
              const nz = a.wz + (dzP / (distP || 1)) * cSpeed * dt;
              const cg = worldToGrid(nx, nz);
              if (
                cg.gx >= 1 &&
                cg.gx < map.width - 1 &&
                cg.gy >= 1 &&
                cg.gy < map.height - 1
              ) {
                const chaseTile = map.tiles[cg.gy][cg.gx];
                if (
                  isTileWalkable(chaseTile) &&
                  chaseTile !== 'town_plaza' &&
                  chaseTile !== 'town_gate' &&
                  !getTownAt(ws.region, cg.gx, cg.gy)
                ) {
                  a.wx = nx;
                  a.wz = nz;
                }
              }
            }
            if (builtRegion) {
              _colPos.x = a.wx;
              _colPos.z = a.wz;
              resolveWorldCollisions(_colPos, 0.55, builtRegion.colliderIndex);
              if (isPointWalkable(_colPos.x, _colPos.z)) {
                a.wx = _colPos.x;
                a.wz = _colPos.z;
              }
            }
          } else if (a.state === 'windup') {
            a.yaw = Math.atan2(dxP, dzP);
            a.stateTimer -= dt;
            const isHeavy = a.intent === 'heavy_strike' || a.intent === 'dark_spell';
            ringMat.color.setHex(isHeavy ? 0xf43f5e : 0xf59e0b);
            ringMat.opacity = 0.45 + Math.sin(elapsed * 22) * 0.25;

            if (a.stateTimer <= 0) {
              ringMat.opacity = 0;
              const strikeRange = a.intent === 'dark_spell' ? 6.2 : attackReach + 1.15;
              if (distP <= strikeRange && !deadTriggered) {
                if (iFrameTimer > 0) {
                  callbacksRef.current.onCombatLog(`Evaded ${a.template.name}'s strike!`);
                } else if (parryWindowTimer > 0) {
                  // PERFECT PARRY!
                  soundEngine.sfx('parry');
                  const cStats = getComputedStats(playerRef.current);
                  const counterDmg = Math.max(
                    10,
                    Math.round((cStats.atk * 1.2 - a.template.def * 0.25) * (1 + cStats.parryBonus))
                  );
                  a.hp = Math.max(0, a.hp - counterDmg);
                  a.hpBarGroup.visible = true;
                  a.hpBarFill.scale.x = Math.max(0.01, a.hp / a.maxHp);
                  a.state = 'stunned';
                  a.stateTimer = 2.4;
                  spawnShockwaveVfx(ws.wx, heroRig.root.position.y, ws.wz, 0xfef08a, 0.4);
                  spawnBurstSparks(a.wx, a.wy, a.wz, 0xfef08a, 10);
                  callbacksRef.current.onApplyPlayerPatch((prev) => {
                    const st = getComputedStats(prev);
                    return {
                      ...prev,
                      mp: Math.min(st.maxMp, prev.mp + 10),
                      fury: st.hasShadowAffinity ? Math.min(100, prev.fury + 18) : prev.fury,
                    };
                  });
                  callbacksRef.current.onCombatLog(
                    `PARRY! Countered ${a.template.name} for ${counterDmg} DMG & stunned!`
                  );
                  if (a.hp <= 0) {
                    removeAndRewardEnemy(a);
                    continue;
                  }
                } else {
                  const cStats = getComputedStats(playerRef.current);
                  const mult =
                    a.intent === 'heavy_strike' ? 1.55 : a.intent === 'dark_spell' ? 1.3 : 1.0;
                  let raw = Math.max(3, Math.round(a.template.atk * mult - cStats.def * 0.55));
                  if (guardActiveRef.current) {
                    soundEngine.sfx('block');
                    raw = Math.max(1, Math.round(raw * 0.35));
                    callbacksRef.current.onCombatLog(`Blocked ${a.template.name} (-${raw} HP).`);
                  } else {
                    if (shieldBuffTimer > 0) raw = Math.max(1, Math.round(raw * 0.5));
                    soundEngine.sfx('hit');
                    heroRig.triggerHitRecoil();
                    callbacksRef.current.onCombatLog(`${a.template.name} hits you for ${raw} DMG!`);
                  }
                  spawnBurstSparks(ws.wx, heroRig.root.position.y, ws.wz, 0xf43f5e, 6);

                  const nextHp = Math.max(0, playerRef.current.hp - raw);
                  callbacksRef.current.onApplyPlayerPatch((prev) => {
                    const st = getComputedStats(prev);
                    return {
                      ...prev,
                      hp: Math.max(0, prev.hp - raw),
                      fury: st.hasShadowAffinity ? Math.min(100, prev.fury + 10) : prev.fury,
                    };
                  });
                  if (nextHp <= 0) {
                    deadTriggered = true;
                    callbacksRef.current.onPlayerDefeated();
                  }
                }
              }
              if (a.state !== 'stunned') {
                a.state = 'recover';
                a.stateTimer = 1.15;
              }
            }
          } else if (a.state === 'recover') {
            ringMat.opacity = 0;
            a.stateTimer -= dt;
            if (a.stateTimer <= 0) {
              a.state = distP <= aggroRange * 1.4 ? 'chase' : 'patrol';
            }
          }

          // Update 3D position, combat body/weapon animations, tails sway & billboard HP bar
          a.wy = sampleGroundHeight(ws.region, a.wx, a.wz);
          a.model.position.set(a.wx, a.wy + Math.sin(elapsed * 2.6 + i) * 0.04, a.wz);
          a.model.rotation.y = a.yaw;

          const enemyBody = a.model.getObjectByName('enemyBody');
          const enemyWeapon = a.model.getObjectByName('enemyWeapon');
          if (enemyBody) {
            let targetPitch = 0;
            let targetRoll = 0;
            let targetZ = 0;
            let targetY = 0;
            let weaponPitch = 0;

            if (a.state === 'windup') {
              const windDur = a.intent === 'heavy_strike' ? 0.85 : 0.68;
              const wp = 1 - Math.max(0, a.stateTimer) / windDur;
              targetPitch = -0.34 * wp;
              targetZ = -0.22 * wp;
              weaponPitch = -1.35 * wp;
            } else if (a.state === 'recover' && a.stateTimer > 0.85) {
              // Fast forward lunge immediately after strike
              const strikeP = (1.15 - a.stateTimer) / 0.3;
              const snap = Math.sin(Math.min(1, strikeP) * Math.PI);
              targetPitch = 0.42 * snap;
              targetZ = 0.48 * snap;
              weaponPitch = 1.15 * snap;
            } else if (a.state === 'stunned') {
              targetPitch = 0.32;
              targetRoll = Math.sin(elapsed * 9 + i) * 0.16;
              targetY = -0.14;
              weaponPitch = 0.45;
            } else if (a.state === 'chase') {
              targetPitch = 0.14;
              targetY = Math.abs(Math.sin(elapsed * 9.5 + i)) * 0.12;
              weaponPitch = Math.sin(elapsed * 9.5 + i) * 0.16;
            }

            if (a.hitFlashTimer > 0) {
              const hpRecoil = a.hitFlashTimer / 0.18;
              targetPitch -= 0.4 * hpRecoil;
              targetZ -= 0.2 * hpRecoil;
            }

            enemyBody.rotation.x = THREE.MathUtils.damp(enemyBody.rotation.x, targetPitch, 18, dt);
            enemyBody.rotation.z = THREE.MathUtils.damp(enemyBody.rotation.z, targetRoll, 16, dt);
            enemyBody.position.z = THREE.MathUtils.damp(enemyBody.position.z, targetZ, 20, dt);
            enemyBody.position.y = THREE.MathUtils.damp(enemyBody.position.y, targetY, 16, dt);
            if (enemyWeapon) {
              enemyWeapon.rotation.x = THREE.MathUtils.damp(
                enemyWeapon.rotation.x,
                weaponPitch,
                22,
                dt
              );
            }
          }

          const tails = a.model.getObjectByName('tailsGroup');
          if (tails) {
            tails.rotation.y = Math.sin(elapsed * 2.4 + i) * 0.18;
            tails.rotation.x = Math.cos(elapsed * 1.7 + i) * 0.08;
          }
          const wingsGroup = a.model.getObjectByName('wingsGroup');
          if (wingsGroup) {
            const wingL = wingsGroup.getObjectByName('wingL');
            const wingR = wingsGroup.getObjectByName('wingR');
            const flap = Math.sin(elapsed * 3.8 + i) * 0.22;
            if (wingL) wingL.rotation.z = flap;
            if (wingR) wingR.rotation.z = -flap;
          }
          const eclipseRing = a.model.getObjectByName('eclipseRing');
          if (eclipseRing) {
            eclipseRing.rotation.z = elapsed * 1.4;
            eclipseRing.rotation.y = Math.sin(elapsed * 1.1 + i) * 0.25;
          }
          if (a.hpBarGroup.visible) {
            a.hpBarGroup.lookAt(camera.position);
          }
        }

        // Sync engaged target HUD ~10x/sec
        hudSyncTimer += dt;
        if (hudSyncTimer >= 0.1) {
          hudSyncTimer = 0;
          let targetActor = engagedUid
            ? enemyActors.find((e) => e.uid === engagedUid)
            : undefined;
          if (!targetActor || Math.hypot(targetActor.wx - ws.wx, targetActor.wz - ws.wz) > 20) {
            targetActor = findNearestEnemy(11) || undefined;
            engagedUid = targetActor ? targetActor.uid : null;
          }
          if (targetActor) {
            callbacksRef.current.onTargetChange({
              uid: targetActor.uid,
              name: targetActor.template.name,
              level: targetActor.template.level,
              hp: targetActor.hp,
              maxHp: targetActor.maxHp,
              isBoss: Boolean(targetActor.template.isBoss),
              isTailedBeast: Boolean(targetActor.template.isTailedBeast),
              state: targetActor.state,
              intent: targetActor.intent,
            });
          } else {
            callbacksRef.current.onTargetChange(null);
          }
        }

        const groundY = sampleGroundHeight(ws.region, ws.wx, ws.wz);
        heroRig.root.position.set(
          ws.wx,
          THREE.MathUtils.damp(heroRig.root.position.y, groundY, 16, dt),
          ws.wz
        );
        heroRig.root.rotation.y = ws.yaw;
        heroRig.animate(dt, isMoving, elapsed);
      } else {
        heroRig.animate(dt, false, elapsed);
      }

      // Animate & Expire Combat VFX
      for (let i = vfxList.length - 1; i >= 0; i--) {
        const v = vfxList[i];
        v.life -= dt;
        const t = 1 - Math.max(0, v.life) / v.maxLife;
        const mat = v.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - t) * 0.9;
        if (v.kind === 'slash') {
          v.mesh.rotation.y += dt * 11;
          v.mesh.scale.setScalar(1 + t * 0.25);
        } else if (v.kind === 'ring') {
          v.mesh.scale.setScalar(1 + t * 7.5);
        } else if (v.kind === 'spark') {
          v.mesh.position.x += (v.vx || 0) * dt;
          v.mesh.position.y += (v.vy || 0) * dt;
          v.mesh.position.z += (v.vz || 0) * dt;
          if (v.vy !== undefined) v.vy -= 9.5 * dt;
        }
        if (v.life <= 0) {
          scene.remove(v.mesh);
          v.mesh.geometry.dispose();
          mat.dispose();
          vfxList.splice(i, 1);
        }
      }

      // Sky Dome, Water Waves, Portals, Shrines & Atmospheric Spores
      skyDome.position.set(ws.wx, 0, ws.wz);
      (skyDome.material as THREE.ShaderMaterial).uniforms.time.value = elapsed;

      ambientLife?.update(dt, elapsed, ws.wx, ws.wz);

      if (builtRegion) {
        if (builtRegion.waterShaderRef.uniforms) {
          builtRegion.waterShaderRef.uniforms.time.value = elapsed;
        }
        if (builtRegion.particles) {
          builtRegion.particles.position.y = Math.sin(elapsed * 0.75) * 0.35;
          builtRegion.particles.position.x = Math.cos(elapsed * 0.32) * 0.3;
        }
        for (const node of builtRegion.animatedNodes) {
          if (node.name === 'portalShaderVortex') {
            const mat = (node as THREE.Mesh).material as THREE.ShaderMaterial;
            if (mat.uniforms?.time) mat.uniforms.time.value = elapsed;
            node.rotation.z = elapsed * 0.45;
          } else if (node.name === 'floatingCrystal') {
            node.rotation.y = elapsed * 1.6;
            node.position.y = 2.45 + Math.sin(elapsed * 2.5) * 0.16;
          } else if (node.name === 'campFlame') {
            const flick = 0.9 + Math.sin(elapsed * 14) * 0.12;
            node.scale.set(1, flick, 1);
          } else if (node.name === 'trialRing') {
            node.rotation.y = elapsed * 1.4;
            node.rotation.z = elapsed * 0.85;
          } else if (node.name === 'bannerFlag') {
            node.rotation.y = Math.sin(elapsed * 4.5 + node.id) * 0.24;
          } else if (node.name === 'harborBoat') {
            node.position.y = -0.25 + Math.sin(elapsed * 1.6) * 0.14;
            node.rotation.z = Math.sin(elapsed * 1.2) * 0.045;
          } else if (node.name === 'watermillWheel') {
            node.rotation.z -= dt * 1.35;
          } else if (node.name === 'lanternGlow') {
            const glowPulse = 0.92 + Math.sin(elapsed * 9 + node.id) * 0.08;
            node.scale.setScalar(glowPulse);
          }
        }
      }

      // Follow Sun Shadow Frustum with Hero
      sun.position.set(ws.wx + 18, heroRig.root.position.y + 32, ws.wz + 14);
      sun.target.position.set(ws.wx, heroRig.root.position.y, ws.wz);
      sun.target.updateMatrixWorld();

      // Smooth Damped Third-Person Chase Camera
      const horizDist = Math.cos(ws.camPitch) * ws.camDist;
      const vertDist = Math.sin(ws.camPitch) * ws.camDist;
      _desiredCamPos.set(
        ws.wx + Math.sin(ws.camYaw) * horizDist,
        heroRig.root.position.y + 1.5 + vertDist,
        ws.wz + Math.cos(ws.camYaw) * horizDist
      );
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, 9, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, 9, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, 9, dt);
      _lookTarget.set(ws.wx, heroRig.root.position.y + 1.35, ws.wz);
      camera.lookAt(_lookTarget);

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    if (isSoftwareGl) frameId = window.setTimeout(tick, 16);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      domEl.removeEventListener('wheel', onWheel);
      domEl.removeEventListener('webglcontextlost', onContextLost);
      for (const v of vfxList) {
        scene.remove(v.mesh);
        v.mesh.geometry.dispose();
        (v.mesh.material as THREE.Material).dispose();
      }
      clearActors();
      if (ambientLife) ambientLife.dispose();
      if (builtRegion) builtRegion.dispose();
      heroRig.dispose();
      skyDome.geometry.dispose();
      (skyDome.material as THREE.Material).dispose();
      texPack.dispose();
      envTex.dispose();
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, [commandRef, guardActiveRef, inputRef, voidChargeRef]);

  return (
    <div
      ref={mountRef}
      className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
      aria-label="3D Open World Viewport"
    />
  );
};
