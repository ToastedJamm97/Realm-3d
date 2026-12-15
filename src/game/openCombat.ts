import * as THREE from 'three';
import { ENEMIES, STATIC_WORLD_ENTITIES, TAILED_BEASTS } from './data';
import { getComputedStats } from './engine';
import { createEnemy3DModel } from './hero3d';
import { ProceduralTexturePack } from './textures3d';
import { EnemyIntent, EnemyTemplate, PlayerState, RegionId, Skill } from './types';
import { getBiomeEnemyPool, getTownAt, getWorldMap, isTileWalkable } from './world';
import { gridToWorld, sampleGroundHeight, TILE_UNIT } from './world3dTerrain';

export interface LiveEnemyActor {
  uid: string;
  template: EnemyTemplate;
  kind: 'roaming' | 'boss' | 'beast' | 'bounty' | 'trial';
  beastId?: string;
  trialId?: string;
  hp: number;
  maxHp: number;
  wx: number;
  wz: number;
  wy: number;
  spawnWx: number;
  spawnWz: number;
  yaw: number;
  state: 'patrol' | 'chase' | 'windup' | 'recover' | 'stunned';
  stateTimer: number;
  patrolAngle: number;
  intent: EnemyIntent;
  hitFlashTimer: number;
  knockVx: number;
  knockVz: number;
  model: THREE.Group;
  telegraphRing: THREE.Mesh;
  hpBarGroup: THREE.Group;
  hpBarFill: THREE.Mesh;
}

export interface CombatVfxInstance {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  kind: 'slash' | 'ring' | 'pillar' | 'spark';
  vy?: number;
  vx?: number;
  vz?: number;
}

let spawnSeq = 1;

export function pickEnemyIntent(enemy: EnemyTemplate): EnemyIntent {
  const r = Math.random();
  if (enemy.isBoss && r < 0.36) return 'heavy_strike';
  if (r < 0.24) return 'heavy_strike';
  if (
    r < 0.42 &&
    (enemy.spriteKind === 'cultist' ||
      enemy.spriteKind === 'sovereign' ||
      enemy.isTailedBeast)
  ) {
    return 'dark_spell';
  }
  return 'normal_attack';
}

export function spawnEnemyActor(
  template: EnemyTemplate,
  kind: 'roaming' | 'boss' | 'beast' | 'bounty' | 'trial',
  region: RegionId,
  gx: number,
  gy: number,
  tex: ProceduralTexturePack,
  beastId?: string,
  trialId?: string
): LiveEnemyActor {
  spawnSeq += 1;
  const wp = gridToWorld(gx, gy);
  const gh = sampleGroundHeight(region, wp.x, wp.z);

  let tails = 1;
  let primary = template.primaryColor;
  let accent = template.accentColor;
  if (kind === 'beast' && beastId) {
    const b = TAILED_BEASTS.find((tb) => tb.id === beastId);
    if (b) {
      tails = b.tails;
      primary = b.color;
      accent = b.accentColor;
    }
  }

  const model = createEnemy3DModel(
    template.spriteKind,
    primary,
    accent,
    tails,
    Boolean(template.isBoss),
    tex,
    beastId || template.tailedBeastId
  );
  model.position.set(wp.x, gh, wp.z);

  // Telegraph ring on ground
  const ringRadius = template.isBoss ? 2.1 : 1.35;
  const ringGeo = new THREE.RingGeometry(ringRadius * 0.72, ringRadius, 28);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const telegraphRing = new THREE.Mesh(ringGeo, ringMat);
  telegraphRing.position.y = 0.08;
  model.add(telegraphRing);

  // Overhead compact 3D HP bar
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.y = template.isBoss ? 3.5 : 2.55;
  const barW = template.isBoss ? 2.0 : 1.3;
  const bgMat = new THREE.MeshBasicMaterial({ color: 0x090b12, side: THREE.DoubleSide });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(barW + 0.08, 0.2), bgMat);
  const fillGeo = new THREE.PlaneGeometry(barW, 0.13);
  const fillMat = new THREE.MeshBasicMaterial({
    color: template.isBoss ? 0xe11d48 : 0xf43f5e,
    side: THREE.DoubleSide,
  });
  const hpBarFill = new THREE.Mesh(fillGeo, fillMat);
  hpBarFill.position.z = 0.01;
  hpBarGroup.add(bg, hpBarFill);
  hpBarGroup.visible = Boolean(template.isBoss);
  model.add(hpBarGroup);

  return {
    uid: `actor_${template.id}_${spawnSeq}`,
    template,
    kind,
    beastId,
    trialId,
    hp: template.maxHp,
    maxHp: template.maxHp,
    wx: wp.x,
    wz: wp.z,
    wy: gh,
    spawnWx: wp.x,
    spawnWz: wp.z,
    yaw: Math.random() * Math.PI * 2,
    state: 'patrol',
    stateTimer: 0.4 + Math.random() * 1.4,
    patrolAngle: Math.random() * Math.PI * 2,
    intent: pickEnemyIntent(template),
    hitFlashTimer: 0,
    knockVx: 0,
    knockVz: 0,
    model,
    telegraphRing,
    hpBarGroup,
    hpBarFill,
  };
}

export function disposeEnemyActor(actor: LiveEnemyActor): void {
  actor.model.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material.dispose();
    }
  });
}

export function generateRegionEnemyActors(
  region: RegionId,
  sealedBeastIds: string[],
  defeatedBossIds: string[],
  tex: ProceduralTexturePack
): LiveEnemyActor[] {
  const actors: LiveEnemyActor[] = [];

  // 1. Static Bosses & Eight Tailed Beasts
  for (const ent of STATIC_WORLD_ENTITIES) {
    if (ent.region !== region) continue;
    if (ent.kind === 'beast' && ent.beastId) {
      if (sealedBeastIds.includes(ent.beastId)) continue;
      const tpl = ent.enemyTemplateId ? ENEMIES[ent.enemyTemplateId] : undefined;
      if (tpl) {
        actors.push(spawnEnemyActor(tpl, 'beast', region, ent.x, ent.y, tex, ent.beastId));
      }
    } else if (ent.kind === 'boss' && ent.enemyTemplateId) {
      if (defeatedBossIds.includes(ent.enemyTemplateId)) continue;
      const tpl = ENEMIES[ent.enemyTemplateId];
      if (tpl) {
        actors.push(spawnEnemyActor(tpl, 'boss', region, ent.x, ent.y, tex));
      }
    }
  }

  // 2. Live Roaming Biome Enemies across walkable terrain outside safe towns
  const map = getWorldMap(region);
  const targetRoamingCount = region === 'overworld' ? 54 : 16;
  let attempts = 0;
  const placed: { gx: number; gy: number }[] = [];

  while (actors.length < targetRoamingCount + 4 && attempts < 900) {
    attempts += 1;
    const gx = 3 + Math.floor(Math.random() * (map.width - 6));
    const gy = 3 + Math.floor(Math.random() * (map.height - 6));
    const tile = map.tiles[gy][gx];
    if (!isTileWalkable(tile)) continue;
    if (tile === 'town_plaza' || tile === 'town_gate' || tile === 'portal') continue;

    // Keep clear of all town centers
    if (getTownAt(region, gx, gy)) continue;
    const tooCloseToTown =
      region === 'overworld' && Math.hypot(gx - 36, gy - 90) < 10; // Oakhaven starter gate
    if (tooCloseToTown) continue;

    // Spread enemies out nicely
    if (placed.some((p) => Math.hypot(p.gx - gx, p.gy - gy) < (region === 'overworld' ? 12 : 6))) {
      continue;
    }

    const pool = getBiomeEnemyPool(region, gx, gy);
    const tplId = pool[Math.floor(Math.random() * pool.length)];
    const tpl = ENEMIES[tplId];
    if (!tpl) continue;

    placed.push({ gx, gy });
    actors.push(spawnEnemyActor(tpl, 'roaming', region, gx, gy, tex));
  }

  return actors;
}

export function spawnSingleRoamingEnemyNear(
  region: RegionId,
  avoidWx: number,
  avoidWz: number,
  tex: ProceduralTexturePack
): LiveEnemyActor | null {
  const map = getWorldMap(region);
  for (let i = 0; i < 40; i++) {
    const gx = 3 + Math.floor(Math.random() * (map.width - 6));
    const gy = 3 + Math.floor(Math.random() * (map.height - 6));
    const tile = map.tiles[gy][gx];
    if (!isTileWalkable(tile)) continue;
    if (tile === 'town_plaza' || tile === 'town_gate' || tile === 'portal') continue;
    if (getTownAt(region, gx, gy)) continue;

    const distToPlayer = Math.hypot(gx * TILE_UNIT - avoidWx, gy * TILE_UNIT - avoidWz);
    if (distToPlayer < 22) continue;

    const pool = getBiomeEnemyPool(region, gx, gy);
    const tplId = pool[Math.floor(Math.random() * pool.length)];
    const tpl = ENEMIES[tplId];
    if (!tpl) continue;
    return spawnEnemyActor(tpl, 'roaming', region, gx, gy, tex);
  }
  return null;
}

export function computePlayerBasicHit(
  player: PlayerState,
  enemy: EnemyTemplate
): { dmg: number; isCrit: boolean; lifestealHeal: number; furyGain: number } {
  const stats = getComputedStats(player);
  const isCrit = Math.random() * 100 < stats.crit;
  let dmg = Math.max(6, Math.round(stats.atk * 1.12 - enemy.def * 0.45 + Math.random() * 5));
  if (isCrit) dmg = Math.round(dmg * 1.55);

  const lifestealHeal =
    stats.lifesteal > 0 ? Math.max(1, Math.round(dmg * (stats.lifesteal / 100))) : 0;
  let furyGain = 0;
  if (stats.hasShadowAffinity) {
    const wpnId = player.inventory.find((i) => i.uid === player.equippedWeaponUid)?.templateId;
    furyGain = wpnId === 'wpn_nightfang' ? 22 : 12;
  }
  return { dmg, isCrit, lifestealHeal, furyGain };
}

export function computeSkillHit(
  player: PlayerState,
  skill: Skill,
  enemy: EnemyTemplate
): { dmg: number; lifestealHeal: number; stunned: boolean } {
  const stats = getComputedStats(player);
  if (skill.powerMultiplier <= 0) {
    return { dmg: 0, lifestealHeal: 0, stunned: false };
  }
  const basePower =
    skill.school === 'light'
      ? stats.mag * (1 + stats.lightBonus)
      : skill.school === 'shadow'
        ? stats.mag * 0.78 + stats.atk * 0.48
        : skill.school === 'beast'
          ? Math.max(stats.atk, stats.mag)
          : stats.atk;
  const mit = skill.ignoresDefense ? 0 : enemy.def * 0.42;
  const dmg = Math.max(10, Math.round(basePower * skill.powerMultiplier - mit));
  const lifestealHeal = skill.lifestealRatio
    ? Math.max(2, Math.round(dmg * skill.lifestealRatio))
    : 0;
  const stunned = Boolean(skill.stunChance && Math.random() < skill.stunChance);
  return { dmg, lifestealHeal, stunned };
}

export function computeVoidStepHit(
  player: PlayerState,
  enemy: EnemyTemplate,
  charge: number
): { dmg: number; furyGain: number } {
  const stats = getComputedStats(player);
  const c = Math.max(0, Math.min(1, charge));
  const raw =
    (stats.atk * 0.34 + stats.mag * 0.22) * (0.72 + c * 0.85) - enemy.def * 0.25;
  const dmg = Math.max(4, Math.round(raw));
  const furyGain = stats.hasShadowAffinity ? Math.round(4 + c * 8) : 0;
  return { dmg, furyGain };
}
