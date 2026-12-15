import * as THREE from 'three';
import { TOWNS } from './data';
import { ProceduralTexturePack } from './textures3d';
import { RegionId, Town } from './types';
import { getWorldMap, isTileWalkable } from './world';
import { gridToWorld, sampleGroundHeight, TILE_UNIT, worldToGrid } from './world3dTerrain';

export interface AmbientLifeController {
  group: THREE.Group;
  update: (dt: number, elapsed: number, heroWx: number, heroWz: number) => void;
  resolveNpcCollision: (pos: { x: number; z: number }, heroRadius: number) => void;
  dispose: () => void;
}

interface TownNpcActor {
  root: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  wx: number;
  wz: number;
  yaw: number;
  waypoints: { x: number; z: number }[];
  wpIndex: number;
  speed: number;
  pauseTimer: number;
  phase: number;
}

interface SkyBirdActor {
  root: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  baseY: number;
  angularSpeed: number;
  angle: number;
  flapSpeed: number;
  phase: number;
}

interface WildCritterActor {
  kind: 'deer' | 'rabbit';
  root: THREE.Group;
  headGroup: THREE.Group;
  legs: THREE.Mesh[];
  wx: number;
  wz: number;
  homeWx: number;
  homeWz: number;
  yaw: number;
  state: 'idle' | 'wander' | 'flee';
  timer: number;
  phase: number;
}

function getTownGuardColors(town: Town): { armor: number; tabard: number; plume: number } {
  switch (town.faction) {
    case 'Solar':
      return { armor: 0xd4d4d8, tabard: 0xd97706, plume: 0xfef08a };
    case 'Iron':
      return { armor: 0x64748b, tabard: 0x0284c7, plume: 0x38bdf8 };
    case 'Shadow':
      return { armor: 0x27272a, tabard: 0x7e22ce, plume: 0xf43f5e };
    default:
      return {
        armor: 0x94a3b8,
        tabard: town.kind === 'Harbor' ? 0x0f766e : 0xb45309,
        plume: 0xfde68a,
      };
  }
}

export function createAmbientLifeForRegion(
  region: RegionId,
  tex: ProceduralTexturePack
): AmbientLifeController {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const npcs: TownNpcActor[] = [];
  const birds: SkyBirdActor[] = [];
  const critters: WildCritterActor[] = [];

  const map = getWorldMap(region);

  // Shared Geometries & Materials
  const skinMat = track(new THREE.MeshStandardMaterial({ color: 0xe6b894, roughness: 0.68 }));
  const darkPantsMat = track(
    new THREE.MeshStandardMaterial({ color: 0x292524, map: tex.fabricAlbedo, roughness: 0.85 })
  );
  const leatherMat = track(
    new THREE.MeshStandardMaterial({ color: 0x6b3e1b, map: tex.barkAlbedo, roughness: 0.82 })
  );
  const hairMats = [0x292524, 0x5c361a, 0xb45309, 0x94a3b8].map((c) =>
    track(new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }))
  );
  const tunicMats = [0x0f766e, 0xb45309, 0x1d4ed8, 0xbe123c, 0x4d7c0f, 0x7c2d12, 0x6d28d9].map(
    (c) =>
      track(new THREE.MeshStandardMaterial({ color: c, map: tex.fabricAlbedo, roughness: 0.78 }))
  );

  const npcTorsoGeo = track(new THREE.BoxGeometry(0.46, 0.58, 0.28));
  const npcHeadGeo = track(new THREE.SphereGeometry(0.19, 8, 8));
  const npcHairGeo = track(new THREE.SphereGeometry(0.205, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58));
  const npcLimbGeo = track(new THREE.BoxGeometry(0.14, 0.48, 0.14));
  const npcHatBrimGeo = track(new THREE.CylinderGeometry(0.32, 0.34, 0.05, 10));
  const npcHelmGeo = track(new THREE.SphereGeometry(0.22, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62));
  const npcSpearShaftGeo = track(new THREE.CylinderGeometry(0.028, 0.028, 1.85, 6));
  const npcSpearTipGeo = track(new THREE.ConeGeometry(0.075, 0.26, 4));
  const npcPackGeo = track(new THREE.BoxGeometry(0.34, 0.36, 0.18));

  const buildTownHumanoid = (
    role: 'guard' | 'villager' | 'merchant',
    town: Town,
    variantIdx: number
  ): Omit<TownNpcActor, 'wx' | 'wz' | 'yaw' | 'waypoints' | 'wpIndex' | 'speed' | 'pauseTimer' | 'phase'> => {
    const root = new THREE.Group();
    const guardCols = getTownGuardColors(town);
    const torsoMat =
      role === 'guard'
        ? track(
            new THREE.MeshStandardMaterial({
              color: guardCols.tabard,
              map: tex.fabricAlbedo,
              roughness: 0.65,
            })
          )
        : tunicMats[variantIdx % tunicMats.length];

    const limbArmMat =
      role === 'guard'
        ? track(
            new THREE.MeshStandardMaterial({
              color: guardCols.armor,
              map: tex.metalAlbedo,
              metalness: 0.72,
              roughness: 0.36,
            })
          )
        : torsoMat;

    const legL = new THREE.Mesh(npcLimbGeo, darkPantsMat);
    legL.position.set(-0.12, 0.24, 0);
    legL.castShadow = true;
    const legR = new THREE.Mesh(npcLimbGeo, darkPantsMat);
    legR.position.set(0.12, 0.24, 0);
    legR.castShadow = true;

    const torso = new THREE.Mesh(npcTorsoGeo, torsoMat);
    torso.position.y = 0.77;
    torso.castShadow = true;

    const armL = new THREE.Mesh(npcLimbGeo, limbArmMat);
    armL.position.set(-0.31, 0.74, 0);
    const armR = new THREE.Mesh(npcLimbGeo, limbArmMat);
    armR.position.set(0.31, 0.74, 0);

    const head = new THREE.Mesh(npcHeadGeo, skinMat);
    head.position.y = 1.25;
    head.castShadow = true;

    root.add(legL, legR, torso, armL, armR, head);

    if (role === 'guard') {
      const helmMat = limbArmMat;
      const helm = new THREE.Mesh(npcHelmGeo, helmMat);
      helm.position.y = 1.29;
      const plumeMat = track(
        new THREE.MeshStandardMaterial({ color: guardCols.plume, roughness: 0.5 })
      );
      const plume = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.24), plumeMat);
      plume.position.set(0, 1.5, -0.02);
      disposables.push(plume.geometry);

      const spearShaft = new THREE.Mesh(npcSpearShaftGeo, leatherMat);
      spearShaft.position.set(0, 0.28, 0.16);
      const spearTip = new THREE.Mesh(npcSpearTipGeo, helmMat);
      spearTip.position.set(0, 1.28, 0.16);
      armR.add(spearShaft, spearTip);
      root.add(helm, plume);
    } else {
      const hair = new THREE.Mesh(npcHairGeo, hairMats[variantIdx % hairMats.length]);
      hair.position.y = 1.28;
      root.add(hair);
      if (role === 'merchant') {
        const hat = new THREE.Mesh(npcHatBrimGeo, leatherMat);
        hat.position.y = 1.41;
        const pack = new THREE.Mesh(npcPackGeo, leatherMat);
        pack.position.set(0, 0.8, -0.22);
        root.add(hat, pack);
      }
    }

    return { root, legL, legR, armL, armR };
  };

  // 1. Living Townspeople, Merchants & Patrolling Guards in every town/city (Overworld)
  if (region === 'overworld') {
    for (let tIdx = 0; tIdx < TOWNS.length; tIdx++) {
      const town = TOWNS[tIdx];
      const centerWp = gridToWorld(town.x, town.y);
      const half =
        town.kind === 'Capital'
          ? 9
          : town.kind === 'Fortress' || town.kind === 'Harbor' || town.kind === 'Town'
            ? 7
            : 6;
      const gateDist = Math.max(8.5, half * TILE_UNIT - 2.4);
      const innerR = 2.75;

      // Clear street & plaza routes carefully avoiding fountain (r < 2.1) and building plots
      const plazaLoop = [
        { x: centerWp.x - innerR, z: centerWp.z - innerR },
        { x: centerWp.x + innerR, z: centerWp.z - innerR },
        { x: centerWp.x + innerR, z: centerWp.z + innerR },
        { x: centerWp.x - innerR, z: centerWp.z + innerR },
      ];
      const avenueCrossNS = [
        { x: centerWp.x - 0.85, z: centerWp.z - gateDist },
        { x: centerWp.x - 1.35, z: centerWp.z - innerR },
        { x: centerWp.x - 0.85, z: centerWp.z + innerR },
        { x: centerWp.x - 0.85, z: centerWp.z + gateDist },
      ];
      const avenueCrossEW = [
        { x: centerWp.x - gateDist, z: centerWp.z + 0.85 },
        { x: centerWp.x - innerR, z: centerWp.z + 1.35 },
        { x: centerWp.x + innerR, z: centerWp.z + 1.35 },
        { x: centerWp.x + gateDist, z: centerWp.z + 0.85 },
      ];
      const marketWalk = [
        { x: centerWp.x - 3.0, z: centerWp.z - 1.6 },
        { x: centerWp.x + 3.0, z: centerWp.z - 1.6 },
        { x: centerWp.x + 3.0, z: centerWp.z + 1.8 },
        { x: centerWp.x - 3.0, z: centerWp.z + 1.8 },
      ];

      const guardCount =
        town.kind === 'Capital'
          ? 4
          : town.kind === 'Town' || town.kind === 'Harbor' || town.kind === 'Fortress'
            ? 3
            : 1;
      const civilianCount =
        town.kind === 'Capital'
          ? 6
          : town.kind === 'Town' || town.kind === 'Harbor' || town.kind === 'Fortress'
            ? 4
            : 3;

      const total = guardCount + civilianCount;
      for (let i = 0; i < total; i++) {
        const isGuard = i < guardCount;
        const role: 'guard' | 'villager' | 'merchant' = isGuard
          ? 'guard'
          : i % 2 === 0
            ? 'merchant'
            : 'villager';
        const model = buildTownHumanoid(role, town, tIdx * 7 + i);

        let waypoints: { x: number; z: number }[];
        if (isGuard) {
          if (i === 0) {
            // South Gate Sentry Patrol
            waypoints = [
              { x: centerWp.x - 1.8, z: centerWp.z + gateDist },
              { x: centerWp.x + 1.8, z: centerWp.z + gateDist },
              { x: centerWp.x + 1.4, z: centerWp.z + gateDist - 3.5 },
              { x: centerWp.x - 1.4, z: centerWp.z + gateDist - 3.5 },
            ];
          } else if (i === 1) {
            // North Gate Sentry Patrol
            waypoints = [
              { x: centerWp.x + 1.8, z: centerWp.z - gateDist },
              { x: centerWp.x - 1.8, z: centerWp.z - gateDist },
              { x: centerWp.x - 1.4, z: centerWp.z - gateDist + 3.5 },
              { x: centerWp.x + 1.4, z: centerWp.z - gateDist + 3.5 },
            ];
          } else if (i === 2) {
            waypoints = avenueCrossEW;
          } else {
            waypoints = avenueCrossNS;
          }
        } else {
          const idx = i - guardCount;
          if (idx % 3 === 0) waypoints = plazaLoop;
          else if (idx % 3 === 1) waypoints = marketWalk;
          else waypoints = idx % 2 === 0 ? avenueCrossNS : avenueCrossEW;
        }

        const startIdx = (i + tIdx) % waypoints.length;
        const startPt = waypoints[startIdx];
        const sy = sampleGroundHeight(region, startPt.x, startPt.z);
        model.root.position.set(startPt.x, sy, startPt.z);
        group.add(model.root);

        npcs.push({
          ...model,
          wx: startPt.x,
          wz: startPt.z,
          yaw: 0,
          waypoints,
          wpIndex: (startIdx + 1) % waypoints.length,
          speed: isGuard ? 1.85 : 1.35 + (i % 3) * 0.18,
          pauseTimer: (i % 4) * 0.45,
          phase: i * 1.4 + tIdx * 0.7,
        });
      }
    }
  }

  // 2. Soaring Flocks of Birds (Overworld) / Spectral Ravens (Dead Realm)
  if (region === 'overworld' || region === 'dead_realm') {
    const birdCount = region === 'overworld' ? 24 : 10;
    const birdColor = region === 'dead_realm' ? 0x1e1b2e : 0xf1f5f9;
    const birdAccent = region === 'dead_realm' ? 0xa855f7 : 0x475569;

    const birdMat = track(
      new THREE.MeshStandardMaterial({ color: birdColor, roughness: 0.7, side: THREE.DoubleSide })
    );
    const birdWingMat = track(
      new THREE.MeshStandardMaterial({ color: birdAccent, roughness: 0.65, side: THREE.DoubleSide })
    );
    const birdBodyGeo = track(new THREE.ConeGeometry(0.11, 0.52, 5));
    birdBodyGeo.rotateX(Math.PI / 2);
    const birdWingGeo = track(new THREE.BoxGeometry(0.55, 0.03, 0.24));
    birdWingGeo.translate(0.275, 0, 0);

    const spreadW = map.width * TILE_UNIT;
    const spreadH = map.height * TILE_UNIT;

    for (let i = 0; i < birdCount; i++) {
      const root = new THREE.Group();
      const body = new THREE.Mesh(birdBodyGeo, birdMat);
      const wingL = new THREE.Mesh(birdWingGeo, birdWingMat);
      wingL.rotation.y = Math.PI;
      const wingR = new THREE.Mesh(birdWingGeo, birdWingMat);
      root.add(body, wingL, wingR);

      // Anchor flocks around towns or scenic plains
      const anchorTown = region === 'overworld' ? TOWNS[i % TOWNS.length] : null;
      const anchor = anchorTown
        ? gridToWorld(anchorTown.x, anchorTown.y)
        : {
            x: spreadW * (0.25 + ((i * 37) % 50) / 100),
            z: spreadH * (0.25 + ((i * 53) % 50) / 100),
          };
      const baseY = 11.5 + (i % 6) * 1.35;
      const radiusX = 12 + (i % 5) * 4.5;
      const radiusZ = 10 + ((i + 2) % 5) * 4.2;
      const angle = (i / birdCount) * Math.PI * 2;
      root.position.set(
        anchor.x + Math.cos(angle) * radiusX,
        baseY,
        anchor.z + Math.sin(angle) * radiusZ
      );
      group.add(root);

      birds.push({
        root,
        wingL,
        wingR,
        centerX: anchor.x,
        centerZ: anchor.z,
        radiusX,
        radiusZ,
        baseY,
        angularSpeed: (i % 2 === 0 ? 1 : -1) * (0.24 + (i % 4) * 0.05),
        angle,
        flapSpeed: 7.5 + (i % 4) * 1.1,
        phase: i * 1.3,
      });
    }
  }

  // 3. Gentle Wild Deer & Hopping Rabbits (Overworld wilds)
  if (region === 'overworld') {
    const deerFurMat = track(new THREE.MeshStandardMaterial({ color: 0x9a5b32, roughness: 0.85 }));
    const deerBellyMat = track(new THREE.MeshStandardMaterial({ color: 0xe7d3b8, roughness: 0.85 }));
    const antlerMat = track(new THREE.MeshStandardMaterial({ color: 0xd6c7b2, roughness: 0.7 }));
    const rabbitMat = track(new THREE.MeshStandardMaterial({ color: 0xb08968, roughness: 0.82 }));
    const snowHareMat = track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.78 }));

    const deerBodyGeo = track(new THREE.BoxGeometry(0.54, 0.48, 1.05));
    const deerLegGeo = track(new THREE.BoxGeometry(0.11, 0.52, 0.11));
    const deerNeckGeo = track(new THREE.BoxGeometry(0.22, 0.44, 0.22));
    const deerHeadGeo = track(new THREE.BoxGeometry(0.24, 0.22, 0.36));
    const antlerGeo = track(new THREE.CylinderGeometry(0.025, 0.035, 0.38, 5));

    const rabbitBodyGeo = track(new THREE.SphereGeometry(0.22, 8, 6));
    const rabbitHeadGeo = track(new THREE.SphereGeometry(0.15, 7, 6));
    const rabbitEarGeo = track(new THREE.BoxGeometry(0.05, 0.24, 0.07));

    const deerSpots: { gx: number; gy: number; isSnow: boolean }[] = [];
    let attempt = 0;
    while (deerSpots.length < 28 && attempt < 900) {
      attempt++;
      const gx = 8 + ((attempt * 73) % (map.width - 16));
      const gy = 8 + ((attempt * 137) % (map.height - 16));
      const tile = map.tiles[gy][gx];
      if (tile !== 'grass' && tile !== 'forest' && tile !== 'snow') continue;
      // Keep clear of town walls & portals
      const nearTown = TOWNS.some((t) => Math.abs(t.x - gx) <= 13 && Math.abs(t.y - gy) <= 13);
      if (nearTown) continue;
      deerSpots.push({ gx, gy, isSnow: tile === 'snow' });
    }

    for (let i = 0; i < deerSpots.length; i++) {
      const spot = deerSpots[i];
      const wp = gridToWorld(spot.gx, spot.gy);
      const gh = sampleGroundHeight(region, wp.x, wp.z);
      const isDeer = i < 15;

      const root = new THREE.Group();
      const headGroup = new THREE.Group();
      const legs: THREE.Mesh[] = [];

      if (isDeer) {
        const body = new THREE.Mesh(deerBodyGeo, deerFurMat);
        body.position.y = 0.68;
        body.castShadow = true;
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), deerBellyMat);
        tail.position.set(0, 0.8, -0.54);
        disposables.push(tail.geometry);

        const legOffsets = [
          [-0.18, 0.26, 0.36],
          [0.18, 0.26, 0.36],
          [-0.18, 0.26, -0.36],
          [0.18, 0.26, -0.36],
        ];
        for (const [lx, ly, lz] of legOffsets) {
          const leg = new THREE.Mesh(deerLegGeo, deerFurMat);
          leg.position.set(lx, ly, lz);
          leg.castShadow = true;
          legs.push(leg);
          root.add(leg);
        }

        headGroup.position.set(0, 0.85, 0.42);
        const neck = new THREE.Mesh(deerNeckGeo, deerFurMat);
        neck.position.set(0, 0.18, 0.08);
        neck.rotation.x = 0.25;
        const head = new THREE.Mesh(deerHeadGeo, deerFurMat);
        head.position.set(0, 0.4, 0.24);
        headGroup.add(neck, head);

        if (i % 2 === 0) {
          const antL = new THREE.Mesh(antlerGeo, antlerMat);
          antL.position.set(-0.12, 0.64, 0.16);
          antL.rotation.z = 0.35;
          const antR = new THREE.Mesh(antlerGeo, antlerMat);
          antR.position.set(0.12, 0.64, 0.16);
          antR.rotation.z = -0.35;
          headGroup.add(antL, antR);
        }

        root.add(body, tail, headGroup);
      } else {
        const mat = spot.isSnow ? snowHareMat : rabbitMat;
        const body = new THREE.Mesh(rabbitBodyGeo, mat);
        body.scale.set(0.95, 0.85, 1.25);
        body.position.y = 0.2;
        body.castShadow = true;
        headGroup.position.set(0, 0.28, 0.22);
        const head = new THREE.Mesh(rabbitHeadGeo, mat);
        const earL = new THREE.Mesh(rabbitEarGeo, mat);
        earL.position.set(-0.06, 0.2, -0.02);
        earL.rotation.z = 0.15;
        const earR = new THREE.Mesh(rabbitEarGeo, mat);
        earR.position.set(0.06, 0.2, -0.02);
        earR.rotation.z = -0.15;
        headGroup.add(head, earL, earR);
        root.add(body, headGroup);
      }

      root.position.set(wp.x, gh, wp.z);
      group.add(root);

      critters.push({
        kind: isDeer ? 'deer' : 'rabbit',
        root,
        headGroup,
        legs,
        wx: wp.x,
        wz: wp.z,
        homeWx: wp.x,
        homeWz: wp.z,
        yaw: (i * 1.1) % (Math.PI * 2),
        state: 'idle',
        timer: 1.5 + (i % 4) * 0.9,
        phase: i * 0.85,
      });
    }
  }

  return {
    group,
    update: (dt: number, elapsed: number, heroWx: number, heroWz: number) => {
      // Animate Townspeople & Guards
      for (const npc of npcs) {
        const dHeroX = heroWx - npc.wx;
        const dHeroZ = heroWz - npc.wz;
        const heroDistSq = dHeroX * dHeroX + dHeroZ * dHeroZ;
        const yieldToHero = heroDistSq < 1.15 * 1.15;

        if (npc.pauseTimer > 0 || yieldToHero) {
          if (npc.pauseTimer > 0) npc.pauseTimer -= dt;
          npc.legL.rotation.x = THREE.MathUtils.damp(npc.legL.rotation.x, 0, 10, dt);
          npc.legR.rotation.x = THREE.MathUtils.damp(npc.legR.rotation.x, 0, 10, dt);
          npc.armL.rotation.x = THREE.MathUtils.damp(npc.armL.rotation.x, 0, 10, dt);
          npc.armR.rotation.x = THREE.MathUtils.damp(npc.armR.rotation.x, 0, 10, dt);
          if (yieldToHero) {
            const lookYaw = Math.atan2(dHeroX, dHeroZ);
            const diff = Math.atan2(Math.sin(lookYaw - npc.yaw), Math.cos(lookYaw - npc.yaw));
            npc.yaw += diff * Math.min(1, dt * 6);
          }
        } else {
          const target = npc.waypoints[npc.wpIndex];
          const dx = target.x - npc.wx;
          const dz = target.z - npc.wz;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.35) {
            npc.wpIndex = (npc.wpIndex + 1) % npc.waypoints.length;
            npc.pauseTimer = 0.7 + ((npc.wpIndex + Math.floor(npc.phase)) % 3) * 0.55;
          } else {
            const step = Math.min(dist, npc.speed * dt);
            npc.wx += (dx / dist) * step;
            npc.wz += (dz / dist) * step;
            const targetYaw = Math.atan2(dx, dz);
            const diff = Math.atan2(Math.sin(targetYaw - npc.yaw), Math.cos(targetYaw - npc.yaw));
            npc.yaw += diff * Math.min(1, dt * 8);

            const swing = Math.sin(elapsed * 6.5 + npc.phase) * 0.48;
            npc.legL.rotation.x = swing;
            npc.legR.rotation.x = -swing;
            npc.armL.rotation.x = -swing * 0.7;
            npc.armR.rotation.x = swing * 0.55;
          }
        }
        const gy = sampleGroundHeight(region, npc.wx, npc.wz);
        npc.root.position.set(npc.wx, gy, npc.wz);
        npc.root.rotation.y = npc.yaw;
      }

      // Animate Soaring Flocks
      for (const b of birds) {
        b.angle += b.angularSpeed * dt;
        const nextAngle = b.angle + Math.sign(b.angularSpeed) * 0.05;
        const bx = b.centerX + Math.cos(b.angle) * b.radiusX;
        const bz = b.centerZ + Math.sin(b.angle) * b.radiusZ;
        const nx = b.centerX + Math.cos(nextAngle) * b.radiusX;
        const nz = b.centerZ + Math.sin(nextAngle) * b.radiusZ;
        const by = b.baseY + Math.sin(elapsed * 0.9 + b.phase) * 1.15;

        b.root.position.set(bx, by, bz);
        b.root.rotation.y = Math.atan2(nx - bx, nz - bz);
        b.root.rotation.z = Math.sin(elapsed * 1.2 + b.phase) * 0.14;

        // Alternate gliding & wing flaps
        const flapCycle = Math.sin(elapsed * 0.8 + b.phase) > -0.25;
        const flap = flapCycle ? Math.sin(elapsed * b.flapSpeed + b.phase) * 0.65 : 0.14;
        b.wingL.rotation.z = -flap;
        b.wingR.rotation.z = flap;
      }

      // Animate Wild Deer & Rabbits
      for (const c of critters) {
        const dHeroX = c.wx - heroWx;
        const dHeroZ = c.wz - heroWz;
        const distHero = Math.hypot(dHeroX, dHeroZ);

        if (distHero < 6.4 && c.state !== 'flee') {
          c.state = 'flee';
          c.timer = 1.6;
          c.yaw = Math.atan2(dHeroX, dHeroZ);
        }

        c.timer -= dt;
        let hopY = 0;

        if (c.state === 'idle') {
          if (c.kind === 'deer') {
            // Gentle grazing dip
            c.headGroup.rotation.x = 0.25 + Math.max(0, Math.sin(elapsed * 1.6 + c.phase)) * 0.48;
          }
          for (const leg of c.legs) {
            leg.rotation.x = THREE.MathUtils.damp(leg.rotation.x, 0, 8, dt);
          }
          if (c.timer <= 0) {
            c.state = 'wander';
            c.timer = 1.8 + ((c.phase * 1.7) % 1.8);
            const toHome = Math.hypot(c.homeWx - c.wx, c.homeWz - c.wz);
            if (toHome > 9) {
              c.yaw = Math.atan2(c.homeWx - c.wx, c.homeWz - c.wz);
            } else {
              c.yaw += (Math.sin(elapsed * 3.1 + c.phase) > 0 ? 1 : -1) * 1.1;
            }
          }
        } else {
          const spd = c.state === 'flee' ? (c.kind === 'deer' ? 5.6 : 4.2) : c.kind === 'deer' ? 1.6 : 1.35;
          const nx = c.wx + Math.sin(c.yaw) * spd * dt;
          const nz = c.wz + Math.cos(c.yaw) * spd * dt;
          const g = worldToGrid(nx, nz);
          if (
            g.gx >= 2 &&
            g.gx < map.width - 2 &&
            g.gy >= 2 &&
            g.gy < map.height - 2 &&
            isTileWalkable(map.tiles[g.gy][g.gx]) &&
            map.tiles[g.gy][g.gx] !== 'town_plaza' &&
            map.tiles[g.gy][g.gx] !== 'town_gate'
          ) {
            c.wx = nx;
            c.wz = nz;
          } else {
            c.yaw += Math.PI * 0.65;
          }

          if (c.kind === 'deer') {
            c.headGroup.rotation.x = THREE.MathUtils.damp(c.headGroup.rotation.x, 0, 8, dt);
            const stride = Math.sin(elapsed * (c.state === 'flee' ? 13 : 6.5) + c.phase) * 0.55;
            if (c.legs.length === 4) {
              c.legs[0].rotation.x = stride;
              c.legs[1].rotation.x = -stride;
              c.legs[2].rotation.x = -stride;
              c.legs[3].rotation.x = stride;
            }
          } else {
            hopY = Math.abs(Math.sin(elapsed * (c.state === 'flee' ? 13 : 8) + c.phase)) * 0.34;
          }

          if (c.timer <= 0) {
            c.state = 'idle';
            c.timer = 2.0 + ((c.phase * 2.3) % 2.4);
          }
        }

        const gy = sampleGroundHeight(region, c.wx, c.wz);
        c.root.position.set(c.wx, gy + hopY, c.wz);
        c.root.rotation.y = c.yaw;
      }
    },
    resolveNpcCollision: (pos: { x: number; z: number }, heroRadius: number) => {
      const minDist = 0.36 + heroRadius;
      const minDistSq = minDist * minDist;
      for (let i = 0; i < npcs.length; i++) {
        const npc = npcs[i];
        const dx = pos.x - npc.wx;
        const dz = pos.z - npc.wz;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDistSq) {
          if (dSq > 1e-6) {
            const d = Math.sqrt(dSq);
            const push = minDist - d;
            pos.x += (dx / d) * push;
            pos.z += (dz / d) * push;
          } else {
            pos.z += minDist;
          }
        }
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
