import * as THREE from 'three';
import { ENEMIES, PORTALS, STATIC_WORLD_ENTITIES, TAILED_BEASTS, TOWNS } from './data';
import { createEnemy3DModel } from './hero3d';
import { ProceduralTexturePack } from './textures3d';
import { RegionId, Town } from './types';
import { getTownCityHalfExtents, getWorldMap, isTownRegion, TileType } from './world';

export const TILE_UNIT = 2.2;

export type WorldCollider =
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'obb'; x: number; z: number; hx: number; hz: number; cos: number; sin: number };

export interface SpatialColliderIndex {
  cellSize: number;
  colliders: WorldCollider[];
  cells: Map<number, number[]>;
  visited: Int32Array;
  stamp: number;
}

function cellKey(cx: number, cz: number): number {
  return ((cx + 512) << 12) | (cz + 512);
}

function buildSpatialColliderIndex(colliders: WorldCollider[]): SpatialColliderIndex {
  const cellSize = 12;
  const cells = new Map<number, number[]>();

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    let minX: number;
    let maxX: number;
    let minZ: number;
    let maxZ: number;
    if (c.kind === 'circle') {
      minX = c.x - c.r;
      maxX = c.x + c.r;
      minZ = c.z - c.r;
      maxZ = c.z + c.r;
    } else {
      const extX = Math.abs(c.cos) * c.hx + Math.abs(c.sin) * c.hz;
      const extZ = Math.abs(c.sin) * c.hx + Math.abs(c.cos) * c.hz;
      minX = c.x - extX;
      maxX = c.x + extX;
      minZ = c.z - extZ;
      maxZ = c.z + extZ;
    }
    const cMinX = Math.floor(minX / cellSize);
    const cMaxX = Math.floor(maxX / cellSize);
    const cMinZ = Math.floor(minZ / cellSize);
    const cMaxZ = Math.floor(maxZ / cellSize);
    for (let cx = cMinX; cx <= cMaxX; cx++) {
      for (let cz = cMinZ; cz <= cMaxZ; cz++) {
        const key = cellKey(cx, cz);
        let bucket = cells.get(key);
        if (!bucket) {
          bucket = [];
          cells.set(key, bucket);
        }
        bucket.push(i);
      }
    }
  }

  return {
    cellSize,
    colliders,
    cells,
    visited: new Int32Array(colliders.length),
    stamp: 0,
  };
}

export function resolveWorldCollisions(
  pos: { x: number; z: number },
  radius: number,
  index: SpatialColliderIndex
): void {
  const { cellSize, colliders, cells, visited } = index;
  for (let pass = 0; pass < 2; pass++) {
    index.stamp++;
    const stamp = index.stamp;
    const cMinX = Math.floor((pos.x - radius - 0.5) / cellSize);
    const cMaxX = Math.floor((pos.x + radius + 0.5) / cellSize);
    const cMinZ = Math.floor((pos.z - radius - 0.5) / cellSize);
    const cMaxZ = Math.floor((pos.z + radius + 0.5) / cellSize);

    for (let cx = cMinX; cx <= cMaxX; cx++) {
      for (let cz = cMinZ; cz <= cMaxZ; cz++) {
        const bucket = cells.get(cellKey(cx, cz));
        if (!bucket) continue;
        for (let bi = 0; bi < bucket.length; bi++) {
          const idx = bucket[bi];
          if (visited[idx] === stamp) continue;
          visited[idx] = stamp;

          const c = colliders[idx];
          if (c.kind === 'circle') {
            const dx = pos.x - c.x;
            const dz = pos.z - c.z;
            const minDist = c.r + radius;
            const distSq = dx * dx + dz * dz;
            if (distSq < minDist * minDist) {
              if (distSq > 1e-6) {
                const dist = Math.sqrt(distSq);
                const push = minDist - dist;
                pos.x += (dx / dist) * push;
                pos.z += (dz / dist) * push;
              } else {
                pos.z += minDist;
              }
            }
          } else {
            const dx = pos.x - c.x;
            const dz = pos.z - c.z;
            // Transform world offset into OBB local space (inverse of Y-rotation)
            const lx = dx * c.cos - dz * c.sin;
            const lz = dx * c.sin + dz * c.cos;

            const clampedX = lx < -c.hx ? -c.hx : lx > c.hx ? c.hx : lx;
            const clampedZ = lz < -c.hz ? -c.hz : lz > c.hz ? c.hz : lz;
            const vx = lx - clampedX;
            const vz = lz - clampedZ;
            const distSq = vx * vx + vz * vz;

            let plx = 0;
            let plz = 0;
            if (distSq > 1e-8) {
              if (distSq < radius * radius) {
                const dist = Math.sqrt(distSq);
                const pen = radius - dist;
                plx = (vx / dist) * pen;
                plz = (vz / dist) * pen;
              }
            } else {
              const penX = c.hx - Math.abs(lx);
              const penZ = c.hz - Math.abs(lz);
              if (penX < penZ) {
                plx = (lx >= 0 ? 1 : -1) * (penX + radius);
              } else {
                plz = (lz >= 0 ? 1 : -1) * (penZ + radius);
              }
            }

            if (plx !== 0 || plz !== 0) {
              pos.x += plx * c.cos + plz * c.sin;
              pos.z += -plx * c.sin + plz * c.cos;
            }
          }
        }
      }
    }
  }
}

export function gridToWorld(gx: number, gy: number): { x: number; z: number } {
  return { x: gx * TILE_UNIT, z: gy * TILE_UNIT };
}

export function worldToGrid(wx: number, wz: number): { gx: number; gy: number } {
  return { gx: Math.round(wx / TILE_UNIT), gy: Math.round(wz / TILE_UNIT) };
}

export function getRawTileHeight(tile: TileType, gx: number, gy: number): number {
  const swell =
    Math.sin(gx * 0.22) * Math.cos(gy * 0.24) * 0.42 +
    Math.sin(gx * 0.55 + gy * 0.35) * 0.14;
  switch (tile) {
    case 'water':
      return -0.85;
    case 'dead_void':
      return -2.6;
    case 'mountain':
      return 3.2 + Math.abs(Math.sin(gx * 0.65 + gy * 0.52)) * 2.1;
    case 'wall':
      return 2.6;
    case 'tree':
      return 0.45 + swell;
    case 'forest':
      return 0.3 + swell;
    case 'snow':
      return 0.72 + swell;
    case 'ash':
    case 'lava_crack':
      return 0.34 + swell * 0.75;
    case 'sand':
      return 0.08 + swell * 0.6;
    case 'bridge':
      return 0.24;
    case 'road':
    case 'town_plaza':
    case 'town_gate':
    case 'floor_stone':
    case 'portal':
    case 'dead_ground':
      return 0.14;
    default:
      return 0.18 + swell;
  }
}

export function sampleGroundHeight(region: RegionId, wx: number, wz: number): number {
  const map = getWorldMap(region);
  const fx = THREE.MathUtils.clamp(wx / TILE_UNIT, 0, map.width - 1.001);
  const fz = THREE.MathUtils.clamp(wz / TILE_UNIT, 0, map.height - 1.001);
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const x1 = Math.min(map.width - 1, x0 + 1);
  const z1 = Math.min(map.height - 1, z0 + 1);
  const tx = fx - x0;
  const tz = fz - z0;

  const h00 = getRawTileHeight(map.tiles[z0][x0], x0, z0);
  const h10 = getRawTileHeight(map.tiles[z0][x1], x1, z0);
  const h01 = getRawTileHeight(map.tiles[z1][x0], x0, z1);
  const h11 = getRawTileHeight(map.tiles[z1][x1], x1, z1);

  const hx0 = h00 + (h10 - h00) * tx;
  const hx1 = h01 + (h11 - h01) * tx;
  return hx0 + (hx1 - hx0) * tz;
}

function getTileColor(tile: TileType): number {
  switch (tile) {
    case 'grass':
      return 0x458b4b;
    case 'forest':
      return 0x2f6838;
    case 'tree':
      return 0x27572e;
    case 'road':
      return 0x9b8466;
    case 'bridge':
      return 0x8f5b32;
    case 'water':
      return 0x1d4ed8;
    case 'sand':
      return 0xdab272;
    case 'mountain':
      return 0x6b6b76;
    case 'snow':
      return 0xe2ecf7;
    case 'ash':
      return 0x3b3143;
    case 'lava_crack':
      return 0xe04222;
    case 'wall':
      return 0x2f2940;
    case 'floor_stone':
      return 0x526277;
    case 'town_plaza':
      return 0xaa9579;
    case 'town_gate':
      return 0xc89d4e;
    case 'portal':
      return 0x7e22ce;
    case 'dead_ground':
      return 0x341c4a;
    case 'dead_void':
      return 0x0b0512;
  }
}

function createGableRoofGeo(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2 - 0.35, 0);
  shape.lineTo(0, height);
  shape.lineTo(width / 2 + 0.35, 0);
  shape.lineTo(width / 2 + 0.22, -0.14);
  shape.lineTo(0, height - 0.2);
  shape.lineTo(-width / 2 - 0.22, -0.14);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depth + 0.55,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -(depth + 0.55) / 2);
  return geo;
}

function getFactionPalette(town: Town): {
  roof: number;
  accent: number;
  plaster: number;
  stone: number;
  banner: number;
} {
  switch (town.faction) {
    case 'Solar':
      return {
        roof: 0xd97706,
        accent: 0xfef08a,
        plaster: 0xf4ead5,
        stone: 0xc2b9a7,
        banner: 0xf59e0b,
      };
    case 'Iron':
      return {
        roof: 0x475569,
        accent: 0x38bdf8,
        plaster: 0xd6d3cd,
        stone: 0x7c828d,
        banner: 0x0284c7,
      };
    case 'Shadow':
      return {
        roof: 0x581c87,
        accent: 0xf43f5e,
        plaster: 0x4a4054,
        stone: 0x3b3347,
        banner: 0x9333ea,
      };
    default:
      return {
        roof: town.kind === 'Harbor' ? 0x0f766e : 0x9a3412,
        accent: 0xfde68a,
        plaster: 0xe8dec9,
        stone: 0x8a8b94,
        banner: town.kind === 'Harbor' ? 0x0d9488 : 0xb45309,
      };
  }
}

function createFantasyHouse(
  town: Town,
  variant: 'cottage' | 'manor' | 'tavern' | 'smithy' | 'keep',
  tex: ProceduralTexturePack,
  animatedNodes: THREE.Object3D[]
): THREE.Group {
  const house = new THREE.Group();
  const pal = getFactionPalette(town);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: pal.stone,
    map: tex.stoneWallAlbedo,
    bumpMap: tex.stoneWallBump,
    bumpScale: 0.08,
    roughness: 0.88,
  });
  const plasterMat = new THREE.MeshStandardMaterial({
    color: pal.plaster,
    map: tex.fabricAlbedo,
    roughness: 0.82,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    color: 0x4f3018,
    map: tex.barkAlbedo,
    roughness: 0.78,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: pal.roof,
    map: tex.roofShingleAlbedo,
    roughness: 0.62,
    metalness: 0.14,
  });
  const glowGlassMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: town.faction === 'Shadow' ? 0xc084fc : 0xf59e0b,
    emissiveIntensity: 1.05,
    roughness: 0.25,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: pal.banner,
    map: tex.fabricAlbedo,
    side: THREE.DoubleSide,
    roughness: 0.7,
  });

  const dims =
    variant === 'keep'
      ? { w: 4.9, h: 4.0, d: 4.4, roofH: 2.1 }
      : variant === 'manor'
        ? { w: 3.9, h: 3.05, d: 3.4, roofH: 1.65 }
        : variant === 'tavern'
          ? { w: 4.1, h: 2.75, d: 3.3, roofH: 1.55 }
          : variant === 'smithy'
            ? { w: 3.4, h: 2.05, d: 2.8, roofH: 1.25 }
            : { w: 2.85, h: 2.1, d: 2.55, roofH: 1.3 };

  const { w, h, d, roofH } = dims;

  // Stone foundation plinth
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.58, d + 0.34), stoneMat);
  foundation.position.y = 0.29;
  foundation.castShadow = true;
  foundation.receiveShadow = true;
  house.add(foundation);

  // Main Structure (Stone lower for keeps, plaster for houses/taverns)
  const bodyMat = variant === 'keep' ? stoneMat : plasterMat;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  body.position.y = 0.58 + h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  house.add(body);

  // Timber Corner Pillars & Story Crossbeam
  for (const cx of [-w / 2, w / 2]) {
    for (const cz of [-d / 2, d / 2]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, h + 0.12, 8), timberMat);
      post.position.set(cx, 0.58 + h / 2, cz);
      house.add(post);
    }
  }
  const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.15, d + 0.14), timberMat);
  crossBeam.position.y = 0.58 + h * 0.52;
  house.add(crossBeam);

  // Overhanging Beveled Gable Roof
  const roof = new THREE.Mesh(createGableRoofGeo(w, roofH, d), roofMat);
  roof.position.y = 0.58 + h;
  roof.castShadow = true;
  house.add(roof);

  // Stone Chimney
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.55, 6), stoneMat);
  chimney.position.set(w * 0.28, 0.58 + h + roofH * 0.65, -d * 0.2);
  chimney.castShadow = true;
  house.add(chimney);

  // Arched Wooden Door + Porch Canopy
  const door = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 0.78, 6, 10), timberMat);
  door.scale.set(1, 1, 0.36);
  door.position.set(0, 1.0, d / 2 + 0.04);
  const porch = new THREE.Mesh(createGableRoofGeo(1.28, 0.48, 0.72), roofMat);
  porch.position.set(0, 1.85, d / 2 + 0.36);
  house.add(door, porch);

  // Glowing Leaded Windows (front & sides, plus 2nd-floor windows for taller buildings)
  const floorHeights = h > 2.6 ? [1.65, 2.75] : [1.62];
  for (const wy of floorHeights) {
    for (const wx of [-w * 0.31, w * 0.31]) {
      const win = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.12, 10), glowGlassMat);
      win.rotation.x = Math.PI / 2;
      win.position.set(wx, wy, d / 2 + 0.03);
      house.add(win);
    }
  }

  if (variant === 'keep') {
    // Twin spire turrets + fluttering faction banner
    for (const sx of [-w * 0.48, w * 0.48]) {
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, h + 1.5, 10), stoneMat);
      turret.position.set(sx, (h + 1.5) / 2, -d * 0.36);
      turret.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.84, 1.45, 10), roofMat);
      cap.position.set(sx, h + 1.5 + 0.72, -d * 0.36);
      cap.castShadow = true;
      house.add(turret, cap);
    }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.3, 6), timberMat);
    pole.position.set(0, 0.58 + h + roofH + 1.0, 0);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.62, 4, 1), bannerMat);
    flag.position.set(0.58, 0.58 + h + roofH + 1.75, 0);
    flag.name = 'bannerFlag';
    animatedNodes.push(flag);
    house.add(pole, flag);
  } else if (variant === 'tavern') {
    // Hanging Tavern Lantern Sign
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.85), timberMat);
    bracket.position.set(w * 0.38, 2.35, d / 2 + 0.42);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.55), bannerMat);
    signBoard.position.set(w * 0.38, 2.04, d / 2 + 0.72);
    const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), glowGlassMat);
    lantern.position.set(w * 0.38, 1.74, d / 2 + 0.72);
    lantern.name = 'lanternGlow';
    animatedNodes.push(lantern);
    house.add(bracket, signBoard, lantern);
  } else if (variant === 'smithy') {
    // Outdoor Forge Hearth & Glowing Embers + Anvil
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.9), stoneMat);
    hearth.position.set(w / 2 + 0.72, 0.425, 0.1);
    const coals = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xfb923c })
    );
    coals.scale.set(1, 0.55, 1);
    coals.position.set(w / 2 + 0.72, 0.88, 0.1);
    coals.name = 'lanternGlow';
    animatedNodes.push(coals);
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      map: tex.metalAlbedo,
      metalness: 0.85,
      roughness: 0.35,
    });
    const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 0.32), metalMat);
    anvil.position.set(w / 2 + 0.72, 0.45, 1.15);
    house.add(hearth, coals, anvil);
  }

  return house;
}

function createMarketStall(
  awningColorA: number,
  awningColorB: number,
  tex: ProceduralTexturePack
): THREE.Group {
  const stall = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x5c361a,
    map: tex.barkAlbedo,
    roughness: 0.82,
  });
  const clothA = new THREE.MeshStandardMaterial({
    color: awningColorA,
    map: tex.fabricAlbedo,
    roughness: 0.75,
  });
  const clothB = new THREE.MeshStandardMaterial({
    color: awningColorB,
    map: tex.fabricAlbedo,
    roughness: 0.75,
  });

  const counter = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.78, 0.95), woodMat);
  counter.position.y = 0.39;
  counter.castShadow = true;
  stall.add(counter);

  for (const px of [-1.05, 1.05]) {
    for (const pz of [-0.42, 0.42]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.25, 6), woodMat);
      post.position.set(px, 1.125, pz);
      stall.add(post);
    }
  }

  // Striped canopy segments
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.09, 1.35),
      i % 2 === 0 ? clothA : clothB
    );
    seg.position.set(-0.96 + i * 0.48, 2.22, 0.06);
    seg.rotation.x = 0.16;
    seg.castShadow = true;
    stall.add(seg);
  }

  // Crates & barrels beside stall
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.54), woodMat);
  crate.position.set(1.42, 0.27, 0.15);
  crate.castShadow = true;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.65, 10), woodMat);
  barrel.position.set(-1.38, 0.325, 0.22);
  barrel.castShadow = true;
  stall.add(crate, barrel);

  // Warm lantern hanging from front beam
  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  lantern.position.set(0, 1.98, 0.58);
  stall.add(lantern);

  return stall;
}

function createTownCenterpiece(
  town: Town,
  tex: ProceduralTexturePack,
  animatedNodes: THREE.Object3D[]
): THREE.Group {
  const g = new THREE.Group();
  const pal = getFactionPalette(town);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: pal.stone,
    map: tex.stoneWallAlbedo,
    bumpMap: tex.stoneWallBump,
    bumpScale: 0.08,
    roughness: 0.72,
  });

  if (town.faction === 'Iron') {
    // Great Anvil & Blazing Brazier Monument
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.1, 0.48, 8), stoneMat);
    plinth.position.y = 0.24;
    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 0.78, 0.65, 8),
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        map: tex.metalAlbedo,
        metalness: 0.85,
        roughness: 0.35,
      })
    );
    basin.position.y = 0.8;
    const fire = new THREE.Mesh(
      new THREE.ConeGeometry(0.65, 1.35, 8),
      new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.9 })
    );
    fire.position.y = 1.65;
    fire.name = 'campFlame';
    animatedNodes.push(fire);
    g.add(plinth, basin, fire);
  } else if (town.faction === 'Shadow') {
    // Arcane Obsidian Spire & Violet Flame
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 2.05, 0.45, 8), stoneMat);
    plinth.position.y = 0.225;
    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(0.55, 2.6, 6),
      new THREE.MeshStandardMaterial({
        color: 0x1e1b2e,
        roughness: 0.3,
        metalness: 0.65,
      })
    );
    spire.position.y = 1.7;
    spire.castShadow = true;
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshBasicMaterial({ color: 0xc084fc })
    );
    orb.position.y = 3.35;
    orb.name = 'floatingCrystal';
    animatedNodes.push(orb);
    g.add(plinth, spire, orb);
  } else {
    // Grand Carved Stone Fountain with shimmering water plume
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.24, 8, 20), stoneMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.34;
    rim.castShadow = true;
    const pool = new THREE.Mesh(
      new THREE.CylinderGeometry(1.38, 1.38, 0.34, 18),
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        roughness: 0.12,
        clearcoat: 0.9,
        transparent: true,
        opacity: 0.86,
      })
    );
    pool.position.y = 0.22;
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.55, 10), stoneMat);
    column.position.y = 0.95;
    const topBasin = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.32, 0.28, 12), stoneMat);
    topBasin.position.y = 1.62;
    const finial = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.3, 0),
      new THREE.MeshStandardMaterial({
        color: town.faction === 'Solar' ? 0xfbbf24 : 0x67e8f9,
        emissive: town.faction === 'Solar' ? 0xd97706 : 0x0284c7,
        emissiveIntensity: 0.8,
        metalness: 0.7,
        roughness: 0.2,
      })
    );
    finial.position.y = 2.25;
    finial.name = 'floatingCrystal';
    animatedNodes.push(finial);
    g.add(rim, pool, column, topBasin, finial);
  }

  return g;
}

function createStreetLamp(tex: ProceduralTexturePack, animatedNodes: THREE.Object3D[]): THREE.Group {
  const lamp = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x374151,
    map: tex.metalAlbedo,
    metalness: 0.75,
    roughness: 0.4,
  });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.35, 6), postMat);
  pole.position.y = 1.175;
  pole.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.06), postMat);
  arm.position.set(0.2, 2.28, 0);
  const bulb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.15, 0),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  bulb.position.set(0.38, 2.1, 0);
  bulb.name = 'lanternGlow';
  animatedNodes.push(bulb);
  lamp.add(pole, arm, bulb);
  return lamp;
}

function createFortifiedPerimeter(
  town: Town,
  halfX: number,
  halfY: number,
  tex: ProceduralTexturePack,
  animatedNodes: THREE.Object3D[],
  originX: number,
  originZ: number,
  colliders: WorldCollider[]
): THREE.Group {
  const g = new THREE.Group();
  const pal = getFactionPalette(town);
  const Rx = halfX * TILE_UNIT - 0.55;
  const Rz = halfY * TILE_UNIT - 0.55;
  const gateHalfWidth = 3.8;
  const isFortified = town.kind === 'Capital' || town.kind === 'Fortress';

  const stoneMat = new THREE.MeshStandardMaterial({
    color: pal.stone,
    map: tex.stoneWallAlbedo,
    bumpMap: tex.stoneWallBump,
    bumpScale: 0.1,
    roughness: 0.88,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: pal.roof,
    map: tex.roofShingleAlbedo,
    roughness: 0.65,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    color: 0x5c3818,
    map: tex.barkAlbedo,
    roughness: 0.82,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: pal.banner,
    map: tex.fabricAlbedo,
    side: THREE.DoubleSide,
    roughness: 0.7,
  });

  if (isFortified) {
    const segLenX = Rx - gateHalfWidth;
    const segLenZ = Rz - gateHalfWidth;
    const wallH = town.kind === 'Capital' ? 3.5 : 2.95;
    const wallT = 0.95;

    // 4 Corner Watchtowers with flags
    for (const cx of [-Rx, Rx]) {
      for (const cz of [-Rz, Rz]) {
        const tower = new THREE.Mesh(
          new THREE.CylinderGeometry(1.45, 1.65, wallH + 2.3, 10),
          stoneMat
        );
        tower.position.set(cx, (wallH + 2.3) / 2, cz);
        tower.castShadow = true;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(1.75, 1.95, 10), roofMat);
        cap.position.set(cx, wallH + 2.3 + 0.96, cz);
        cap.castShadow = true;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.9, 6), timberMat);
        pole.position.set(cx, wallH + 4.7, cz);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.6, 3, 1), bannerMat);
        flag.position.set(cx + 0.56, wallH + 5.2, cz);
        flag.name = 'bannerFlag';
        animatedNodes.push(flag);
        g.add(tower, cap, pole, flag);
        colliders.push({ kind: 'circle', x: originX + cx, z: originZ + cz, r: 1.65 });
      }
    }

    const midX = gateHalfWidth + segLenX / 2;
    const midZ = gateHalfWidth + segLenZ / 2;
    const wallConfigs = [
      { x: -midX, z: -Rz, w: segLenX, d: wallT },
      { x: midX, z: -Rz, w: segLenX, d: wallT },
      { x: -midX, z: Rz, w: segLenX, d: wallT },
      { x: midX, z: Rz, w: segLenX, d: wallT },
      { x: -Rx, z: -midZ, w: wallT, d: segLenZ },
      { x: -Rx, z: midZ, w: wallT, d: segLenZ },
      { x: Rx, z: -midZ, w: wallT, d: segLenZ },
      { x: Rx, z: midZ, w: wallT, d: segLenZ },
    ];
    for (const wc of wallConfigs) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(wc.w, wallH, wc.d), stoneMat);
      wall.position.set(wc.x, wallH / 2, wc.z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      g.add(wall);
      colliders.push({
        kind: 'obb',
        x: originX + wc.x,
        z: originZ + wc.z,
        hx: wc.w / 2,
        hz: wc.d / 2,
        cos: 1,
        sin: 0,
      });
    }

    // Twin-pillar stone Gatehouses at N/S/E/W entrances
    for (const gz of [-Rz, Rz]) {
      for (const gx of [-gateHalfWidth, gateHalfWidth]) {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.58, 0.68, wallH + 1.2, 8),
          stoneMat
        );
        pillar.position.set(gx, (wallH + 1.2) / 2, gz);
        pillar.castShadow = true;
        const brazier = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 8, 6),
          new THREE.MeshBasicMaterial({ color: pal.accent })
        );
        brazier.position.set(gx, wallH + 1.38, gz);
        brazier.name = 'lanternGlow';
        animatedNodes.push(brazier);
        g.add(pillar, brazier);
        colliders.push({ kind: 'circle', x: originX + gx, z: originZ + gz, r: 0.68 });
      }
    }
    for (const gx of [-Rx, Rx]) {
      for (const gz of [-gateHalfWidth, gateHalfWidth]) {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.58, 0.68, wallH + 1.2, 8),
          stoneMat
        );
        pillar.position.set(gx, (wallH + 1.2) / 2, gz);
        pillar.castShadow = true;
        const brazier = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 8, 6),
          new THREE.MeshBasicMaterial({ color: pal.accent })
        );
        brazier.position.set(gx, wallH + 1.38, gz);
        brazier.name = 'lanternGlow';
        animatedNodes.push(brazier);
        g.add(pillar, brazier);
        colliders.push({ kind: 'circle', x: originX + gx, z: originZ + gz, r: 0.68 });
      }
    }
  } else {
    // Town / Village / Harbor wooden fence rails & corner lantern posts
    for (const cx of [-Rx, Rx]) {
      for (const cz of [-Rz, Rz]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.85, 6), timberMat);
        post.position.set(cx, 0.925, cz);
        const cap = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.18, 0),
          new THREE.MeshBasicMaterial({ color: 0xfef08a })
        );
        cap.position.set(cx, 1.95, cz);
        g.add(post, cap);
        colliders.push({ kind: 'circle', x: originX + cx, z: originZ + cz, r: 0.3 });
      }
    }
    const segLenX = Rx - gateHalfWidth;
    const segLenZ = Rz - gateHalfWidth;
    const midX = gateHalfWidth + segLenX / 2;
    const midZ = gateHalfWidth + segLenZ / 2;
    const fenceConfigs = [
      { x: -midX, z: Rz, w: segLenX, d: 0.16 },
      { x: midX, z: Rz, w: segLenX, d: 0.16 },
      { x: -midX, z: -Rz, w: segLenX, d: 0.16 },
      { x: midX, z: -Rz, w: segLenX, d: 0.16 },
      { x: -Rx, z: -midZ, w: 0.16, d: segLenZ },
      { x: -Rx, z: midZ, w: 0.16, d: segLenZ },
      { x: Rx, z: -midZ, w: 0.16, d: segLenZ },
      { x: Rx, z: midZ, w: 0.16, d: segLenZ },
    ];
    for (const fc of fenceConfigs) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(fc.w, 0.14, fc.d), timberMat);
      rail.position.set(fc.x, 0.78, fc.z);
      const railLow = new THREE.Mesh(new THREE.BoxGeometry(fc.w, 0.12, fc.d), timberMat);
      railLow.position.set(fc.x, 0.38, fc.z);
      g.add(rail, railLow);
      colliders.push({
        kind: 'obb',
        x: originX + fc.x,
        z: originZ + fc.z,
        hx: fc.w / 2,
        hz: fc.d / 2 + 0.15,
        cos: 1,
        sin: 0,
      });
    }
  }

  // Carved Welcome Archway at South Main Entrance
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.9, 0, Rz),
    new THREE.Vector3(-2.6, 3.1, Rz),
    new THREE.Vector3(0, 4.15, Rz),
    new THREE.Vector3(2.6, 3.1, Rz),
    new THREE.Vector3(2.9, 0, Rz),
  ]);
  const arch = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 22, 0.3, 8, false), stoneMat);
  arch.castShadow = true;
  const lanternOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  lanternOrb.position.set(0, 3.45, Rz);
  lanternOrb.name = 'lanternGlow';
  animatedNodes.push(lanternOrb);
  g.add(arch, lanternOrb);
  colliders.push({ kind: 'circle', x: originX - 2.9, z: originZ + Rz, r: 0.38 });
  colliders.push({ kind: 'circle', x: originX + 2.9, z: originZ + Rz, r: 0.38 });

  return g;
}

function createPortHarborShip(
  tex: ProceduralTexturePack,
  animatedNodes: THREE.Object3D[]
): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6b3e1b,
    map: tex.barkAlbedo,
    roughness: 0.82,
  });
  const sailMat = new THREE.MeshStandardMaterial({
    color: 0xf5ebd6,
    map: tex.fabricAlbedo,
    side: THREE.DoubleSide,
    roughness: 0.72,
  });

  // Pier extending east from the harbor beach out into deep water
  const deck = new THREE.Mesh(new THREE.BoxGeometry(20.0, 0.36, 3.8), woodMat);
  deck.position.set(53.0, 0.35, 3.6);
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);
  for (let px = 44.5; px <= 61.5; px += 3.4) {
    for (const pz of [1.9, 5.3]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 2.4, 7), woodMat);
      piling.position.set(px, -0.35, pz);
      g.add(piling);
    }
  }

  // Moored Sailing Ship
  const ship = new THREE.Group();
  ship.name = 'harborBoat';
  const hull = new THREE.Mesh(new THREE.CapsuleGeometry(1.5, 4.8, 6, 12), woodMat);
  hull.rotation.x = Math.PI / 2;
  hull.scale.set(1.05, 1.0, 0.72);
  hull.position.y = 0.2;
  hull.castShadow = true;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 5.6, 8), woodMat);
  mast.position.y = 2.9;
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.9, 4, 2), sailMat);
  sail.position.set(0, 3.4, 0.24);
  sail.name = 'bannerFlag';
  animatedNodes.push(sail);
  const pennant = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.48),
    new THREE.MeshStandardMaterial({ color: 0x0d9488, side: THREE.DoubleSide })
  );
  pennant.position.set(0.55, 5.4, 0);
  ship.add(hull, mast, sail, pennant);
  ship.position.set(66.5, -0.25, 4.4);
  ship.rotation.y = 0.25;
  animatedNodes.push(ship);
  g.add(ship);
  return g;
}

function createSculptedFoliageGeo(radius: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n = 1 + 0.2 * Math.sin(vx * 2.5 + seed) * Math.cos(vz * 2.5 - seed);
    pos.setXYZ(i, vx * n, vy * (n * 0.82), vz * n);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSwirlingPortalMesh(
  label: string,
  tex: ProceduralTexturePack,
  isPathway = false
): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: isPathway ? 0x94a3b8 : 0x475569,
    map: tex.stoneWallAlbedo,
    bumpMap: tex.stoneWallBump,
    bumpScale: 0.1,
    roughness: 0.78,
  });

  if (isPathway) {
    // Grand Road-End Pathway Gateway with twin lantern pillars, stone crossbeam & golden-cyan travel veil
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.65, 0.34, 14), stoneMat);
    dais.position.y = 0.17;
    dais.receiveShadow = true;
    g.add(dais);

    const lanternMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      metalness: 0.75,
      roughness: 0.28,
    });
    for (const sx of [-1.85, 1.85]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 3.9, 8), stoneMat);
      pillar.position.set(sx, 1.95, 0);
      pillar.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.34, 0.86), trimMat);
      cap.position.set(sx, 4.02, 0);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), lanternMat);
      orb.position.set(sx, 4.46, 0);
      orb.name = 'lanternGlow';
      g.add(pillar, cap, orb);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.56, 0.74), stoneMat);
    lintel.position.set(0, 3.85, 0);
    lintel.castShadow = true;
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), trimMat);
    crest.position.set(0, 4.35, 0);
    g.add(lintel, crest);

    const vortexMat = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      uniforms: {
        time: { value: 0 },
        colorA: { value: new THREE.Color(0x0284c7) },
        colorB: { value: new THREE.Color(0xfef08a) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float time;
        uniform vec3 colorA;
        uniform vec3 colorB;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float wave = sin(p.y * 7.0 - time * 3.8 + sin(p.x * 4.0) * 1.4) * 0.5 + 0.5;
          float edge = smoothstep(1.0, 0.45, abs(p.x)) * smoothstep(1.0, 0.5, abs(p.y));
          vec3 col = mix(colorA, colorB, wave * 0.75);
          float alpha = (0.38 + wave * 0.36) * edge;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const gateVeil = new THREE.Mesh(new THREE.PlaneGeometry(3.05, 3.35), vortexMat);
    gateVeil.position.set(0, 1.95, 0);
    gateVeil.name = 'portalShaderVortex';
    g.add(gateVeil);

    g.userData.label = label;
    return g;
  }

  // Curved Runic Stone Archway (TubeGeometry arch) for Dungeon / Dead Realm Portals
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.35, 0, 0),
    new THREE.Vector3(-1.25, 2.2, 0),
    new THREE.Vector3(0, 3.25, 0),
    new THREE.Vector3(1.25, 2.2, 0),
    new THREE.Vector3(1.35, 0, 0),
  ]);
  const arch = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 22, 0.32, 8, false), stoneMat);
  arch.castShadow = true;
  g.add(arch);

  const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.05, 0.35, 14), stoneMat);
  dais.position.y = 0.175;
  dais.receiveShadow = true;
  g.add(dais);

  // Swirling GLSL Energy Vortex
  const vortexMat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      time: { value: 0 },
      colorA: { value: new THREE.Color(0x6d28d9) },
      colorB: { value: new THREE.Color(0xf0abfc) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform vec3 colorA;
      uniform vec3 colorB;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float angle = atan(p.y, p.x);
        float swirl = sin(angle * 4.0 + r * 9.0 - time * 4.5) * 0.5 + 0.5;
        float core = 1.0 - smoothstep(0.0, 0.95, r);
        vec3 col = mix(colorA, colorB, swirl * 0.7 + core * 0.5);
        float alpha = (0.55 + swirl * 0.35) * (1.0 - smoothstep(0.78, 1.0, r));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const vortexPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.7), vortexMat);
  vortexPlane.position.set(0, 1.6, 0);
  vortexPlane.name = 'portalShaderVortex';
  g.add(vortexPlane);

  g.userData.label = label;
  return g;
}

export interface BuiltRegion3D {
  group: THREE.Group;
  animatedNodes: THREE.Object3D[];
  waterShaderRef: { uniforms: { time: { value: number } } | null };
  particles?: THREE.Points;
  colliderIndex: SpatialColliderIndex;
  dispose: () => void;
}

export function buildRegion3D(
  region: RegionId,
  sealedBeastIds: string[],
  defeatedBossIds: string[],
  openedChestIds: string[],
  tex: ProceduralTexturePack
): BuiltRegion3D {
  const map = getWorldMap(region);
  const group = new THREE.Group();
  const animatedNodes: THREE.Object3D[] = [];
  const disposables: { dispose: () => void }[] = [];
  const colliders: WorldCollider[] = [];

  // 1. Smoothly Interpolated Textured Terrain
  const cols = map.width;
  const rows = map.height;
  const geom = new THREE.BufferGeometry();
  const positions = new Float32Array(cols * rows * 3);
  const colors = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];
  const tmpCol = new THREE.Color();

  // Compute smoothed heightfield pass for natural rolling slopes
  const rawHeights = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      rawHeights[y * cols + x] = getRawTileHeight(map.tiles[y][x], x, y);
    }
  }

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      const tile = map.tiles[y][x];
      // Blend with immediate neighbors for smooth organic slopes
      let sum = rawHeights[idx] * 2;
      let count = 2;
      for (const [ox, oy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const nx = x + ox;
        const ny = y + oy;
        if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
          sum += rawHeights[ny * cols + nx];
          count += 1;
        }
      }
      positions[idx * 3] = x * TILE_UNIT;
      positions[idx * 3 + 1] = sum / count;
      positions[idx * 3 + 2] = y * TILE_UNIT;

      uvs[idx * 2] = x / cols;
      uvs[idx * 2 + 1] = y / rows;

      tmpCol.setHex(getTileColor(tile));
      const jitter = ((x * 37 + y * 17) % 7) * 0.012 - 0.032;
      tmpCol.offsetHSL(0, 0, jitter);
      colors[idx * 3] = tmpCol.r;
      colors[idx * 3 + 1] = tmpCol.g;
      colors[idx * 3 + 2] = tmpCol.b;
    }
  }

  for (let y = 0; y < rows - 1; y++) {
    for (let x = 0; x < cols - 1; x++) {
      const a = y * cols + x;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  disposables.push(geom);

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: tex.terrainAlbedo,
    bumpMap: tex.terrainBump,
    bumpScale: 0.14,
    roughness: 0.9,
    metalness: 0.03,
  });
  disposables.push(terrainMat);

  const terrainMesh = new THREE.Mesh(geom, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 2. Animated Wave Water / Dead Realm Abyss Plane
  const waterShaderRef: { uniforms: { time: { value: number } } | null } = { uniforms: null };
  if (
    region === 'oakhaven' ||
    region === 'millbrook' ||
    region === 'sunspire' ||
    region === 'thornwick' ||
    region === 'port_brine' ||
    region === 'dead_realm'
  ) {
    const waterGeo = new THREE.PlaneGeometry(cols * TILE_UNIT + 90, rows * TILE_UNIT + 90, 64, 48);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: region === 'dead_realm' ? 0x3b0764 : 0x1d4ed8,
      roughness: 0.12,
      metalness: 0.35,
      clearcoat: 0.9,
      transparent: true,
      opacity: region === 'dead_realm' ? 0.88 : 0.82,
    });
    waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.time = { value: 0 };
      waterShaderRef.uniforms = shader.uniforms as { time: { value: number } };
      shader.vertexShader = 'uniform float time;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        transformed.y += sin(position.x * 0.35 + time * 1.8) * 0.11 + cos(position.z * 0.3 + time * 1.4) * 0.09;
        `
      );
    };
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.set(
      (cols * TILE_UNIT) / 2,
      region === 'dead_realm' ? -1.35 : -0.35,
      (rows * TILE_UNIT) / 2
    );
    waterMesh.receiveShadow = true;
    group.add(waterMesh);
    disposables.push(waterGeo, waterMat);
  }

  // 3. Organic Multi-Crown Trees, Snowy Pines, Wildflowers, Desert Cacti, Abyss Crystals & Roadside Lanterns (Instanced)
  const treeCoords: { x: number; y: number; h: number }[] = [];
  const snowPineCoords: { x: number; y: number; h: number }[] = [];
  const wallCoords: { x: number; y: number; h: number }[] = [];
  const flowerCoords: { x: number; y: number; h: number; seed: number }[] = [];
  const grassTuftCoords: { x: number; y: number; h: number; seed: number }[] = [];
  const desertPropCoords: { x: number; y: number; h: number; seed: number }[] = [];
  const crystalCoords: { x: number; y: number; h: number; seed: number; isDead: boolean }[] = [];
  const roadPostCoords: { x: number; y: number; h: number }[] = [];

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const t = map.tiles[y][x];
      const h = sampleGroundHeight(region, x * TILE_UNIT, y * TILE_UNIT);
      const hash = ((x * 73856093) ^ (y * 19349663)) >>> 0;

      if (t === 'tree') {
        treeCoords.push({ x, y, h });
      } else if (t === 'wall') {
        wallCoords.push({ x, y, h: getRawTileHeight(t, x, y) });
      } else if (t === 'grass' || t === 'forest') {
        if (hash % 5 === 0) {
          grassTuftCoords.push({ x, y, h, seed: hash });
        }
        if (hash % 11 === 0) {
          flowerCoords.push({ x, y, h, seed: hash });
        }
        if (t === 'forest' && hash % 7 === 0) {
          treeCoords.push({ x, y, h });
        }
      } else if (t === 'snow' && hash % 19 === 0) {
        snowPineCoords.push({ x, y, h });
      } else if (t === 'sand' && hash % 29 === 0) {
        desertPropCoords.push({ x, y, h, seed: hash });
      } else if ((t === 'ash' || t === 'dead_ground') && hash % 26 === 0) {
        crystalCoords.push({ x, y, h, seed: hash, isDead: t === 'dead_ground' });
      } else if (t === 'road' && x % 9 === 0 && y % 6 === 0) {
        roadPostCoords.push({ x, y, h });
      }
    }
  }

  if (treeCoords.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 1.8, 7);
    trunkGeo.translate(0, 0.85, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x6b472b,
      map: tex.barkAlbedo,
      roughness: 0.9,
    });

    const crownMainGeo = createSculptedFoliageGeo(1.05, 1.2);
    crownMainGeo.translate(0, 2.25, 0);
    const crownSideGeo = createSculptedFoliageGeo(0.72, 2.7);
    crownSideGeo.translate(0.45, 1.9, 0.25);
    const crownTopGeo = createSculptedFoliageGeo(0.68, 4.1);
    crownTopGeo.translate(-0.28, 2.75, -0.2);

    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x24783a,
      map: tex.terrainAlbedo,
      roughness: 0.82,
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
    const cMain = new THREE.InstancedMesh(crownMainGeo, leafMat, treeCoords.length);
    const cSide = new THREE.InstancedMesh(crownSideGeo, leafMat, treeCoords.length);
    const cTop = new THREE.InstancedMesh(crownTopGeo, leafMat, treeCoords.length);
    trunks.castShadow = true;
    cMain.castShadow = true;

    const dummy = new THREE.Object3D();
    const instCol = new THREE.Color();
    treeCoords.forEach((tc, i) => {
      const s = 0.86 + ((tc.x * 13 + tc.y * 7) % 10) * 0.035;
      const ox = ((tc.x * 31) % 7) * 0.1 - 0.3;
      const oz = ((tc.y * 19) % 7) * 0.1 - 0.3;
      const tx = tc.x * TILE_UNIT + ox;
      const tz = tc.y * TILE_UNIT + oz;
      dummy.position.set(tx, tc.h - 0.12, tz);
      dummy.rotation.y = (tc.x + tc.y) * 0.9;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      cMain.setMatrixAt(i, dummy.matrix);
      cSide.setMatrixAt(i, dummy.matrix);
      cTop.setMatrixAt(i, dummy.matrix);

      instCol.setHex(0x277d3e).offsetHSL(((tc.x % 5) - 2) * 0.015, 0, ((tc.y % 4) - 2) * 0.025);
      cMain.setColorAt(i, instCol);
      cSide.setColorAt(i, instCol);
      cTop.setColorAt(i, instCol);
      colliders.push({ kind: 'circle', x: tx, z: tz, r: 0.56 * s });
    });
    [trunks, cMain, cSide, cTop].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    });
    group.add(trunks, cMain, cSide, cTop);
    disposables.push(trunkGeo, trunkMat, crownMainGeo, crownSideGeo, crownTopGeo, leafMat);
  }

  // Snowy Northern Pine Trees
  if (snowPineCoords.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.12, 0.22, 1.3, 6);
    trunkGeo.translate(0, 0.65, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3322, roughness: 0.9 });
    const tier1Geo = new THREE.ConeGeometry(0.95, 1.65, 7);
    tier1Geo.translate(0, 1.7, 0);
    const tier2Geo = new THREE.ConeGeometry(0.7, 1.45, 7);
    tier2Geo.translate(0, 2.55, 0);
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x265c4b, roughness: 0.75 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, snowPineCoords.length);
    const t1 = new THREE.InstancedMesh(tier1Geo, pineMat, snowPineCoords.length);
    const t2 = new THREE.InstancedMesh(tier2Geo, pineMat, snowPineCoords.length);
    t1.castShadow = true;

    const dummy = new THREE.Object3D();
    snowPineCoords.forEach((sc, i) => {
      const s = 0.85 + ((sc.x + sc.y) % 5) * 0.09;
      const sx = sc.x * TILE_UNIT;
      const sz = sc.y * TILE_UNIT;
      dummy.position.set(sx, sc.h - 0.1, sz);
      dummy.rotation.y = sc.x * 0.7;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      t1.setMatrixAt(i, dummy.matrix);
      t2.setMatrixAt(i, dummy.matrix);
      colliders.push({ kind: 'circle', x: sx, z: sz, r: 0.55 * s });
    });
    [trunks, t1, t2].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    });
    group.add(trunks, t1, t2);
    disposables.push(trunkGeo, trunkMat, tier1Geo, tier2Geo, pineMat);
  }

  // Lush Grass Tufts & Wildflowers
  if (grassTuftCoords.length > 0) {
    const tuftGeo = new THREE.ConeGeometry(0.18, 0.52, 5);
    tuftGeo.translate(0, 0.24, 0);
    const tuftMat = new THREE.MeshStandardMaterial({ color: 0x4d9e44, roughness: 0.85 });
    const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, grassTuftCoords.length);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    grassTuftCoords.forEach((gc, i) => {
      const ox = ((gc.seed % 11) - 5) * 0.14;
      const oz = (((gc.seed >>> 4) % 11) - 5) * 0.14;
      const s = 0.7 + (gc.seed % 5) * 0.14;
      dummy.position.set(gc.x * TILE_UNIT + ox, gc.h - 0.05, gc.y * TILE_UNIT + oz);
      dummy.rotation.set(0.08, (gc.seed % 6) * 1.0, 0.06);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      tufts.setMatrixAt(i, dummy.matrix);
      col.setHex(0x4ea845).offsetHSL(((gc.seed % 7) - 3) * 0.012, 0, ((gc.seed % 5) - 2) * 0.03);
      tufts.setColorAt(i, col);
    });
    tufts.instanceMatrix.needsUpdate = true;
    if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
    tufts.computeBoundingSphere();
    group.add(tufts);
    disposables.push(tuftGeo, tuftMat);
  }

  if (flowerCoords.length > 0) {
    const flGeo = new THREE.OctahedronGeometry(0.16, 0);
    flGeo.translate(0, 0.34, 0);
    const flMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
    const flowers = new THREE.InstancedMesh(flGeo, flMat, flowerCoords.length);
    const dummy = new THREE.Object3D();
    const palette = [0xfef08a, 0xf472b6, 0x7dd3fc, 0xfb923c, 0xfef9c3];
    const col = new THREE.Color();
    flowerCoords.forEach((fc, i) => {
      const ox = ((fc.seed % 9) - 4) * 0.16;
      const oz = (((fc.seed >>> 3) % 9) - 4) * 0.16;
      dummy.position.set(fc.x * TILE_UNIT + ox, fc.h, fc.y * TILE_UNIT + oz);
      dummy.rotation.y = fc.seed * 0.1;
      dummy.scale.setScalar(0.75 + (fc.seed % 4) * 0.14);
      dummy.updateMatrix();
      flowers.setMatrixAt(i, dummy.matrix);
      col.setHex(palette[fc.seed % palette.length]);
      flowers.setColorAt(i, col);
    });
    flowers.instanceMatrix.needsUpdate = true;
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
    flowers.computeBoundingSphere();
    group.add(flowers);
    disposables.push(flGeo, flMat);
  }

  // Desert Cacti
  if (desertPropCoords.length > 0) {
    const cactusGeo = new THREE.CapsuleGeometry(0.18, 1.05, 5, 8);
    cactusGeo.translate(0, 0.72, 0);
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x3f8f4e, roughness: 0.8 });
    const cacti = new THREE.InstancedMesh(cactusGeo, cactusMat, desertPropCoords.length);
    cacti.castShadow = true;
    const dummy = new THREE.Object3D();
    desertPropCoords.forEach((dc, i) => {
      const s = 0.8 + (dc.seed % 4) * 0.15;
      const dx = dc.x * TILE_UNIT;
      const dz = dc.y * TILE_UNIT;
      dummy.position.set(dx, dc.h - 0.05, dz);
      dummy.rotation.y = dc.seed * 0.5;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      cacti.setMatrixAt(i, dummy.matrix);
      colliders.push({ kind: 'circle', x: dx, z: dz, r: 0.34 * s });
    });
    cacti.instanceMatrix.needsUpdate = true;
    cacti.computeBoundingSphere();
    group.add(cacti);
    disposables.push(cactusGeo, cactusMat);
  }

  // Ashlands / Dead Realm Glowing Crystals
  if (crystalCoords.length > 0) {
    const crysGeo = new THREE.ConeGeometry(0.24, 1.25, 5);
    crysGeo.translate(0, 0.55, 0);
    const crysMat = new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      emissive: 0x7e22ce,
      emissiveIntensity: 0.6,
      roughness: 0.25,
    });
    const crystals = new THREE.InstancedMesh(crysGeo, crysMat, crystalCoords.length);
    const dummy = new THREE.Object3D();
    crystalCoords.forEach((cc, i) => {
      const cx = cc.x * TILE_UNIT;
      const cz = cc.y * TILE_UNIT;
      dummy.position.set(cx, cc.h - 0.08, cz);
      dummy.rotation.set(0.18, cc.seed * 0.4, -0.15);
      dummy.scale.setScalar(cc.isDead ? 1.15 : 0.85);
      dummy.updateMatrix();
      crystals.setMatrixAt(i, dummy.matrix);
      colliders.push({ kind: 'circle', x: cx, z: cz, r: cc.isDead ? 0.38 : 0.3 });
    });
    crystals.instanceMatrix.needsUpdate = true;
    crystals.computeBoundingSphere();
    group.add(crystals);
    disposables.push(crysGeo, crysMat);
  }

  // Roadside Timber Waypoint Lanterns
  if (roadPostCoords.length > 0) {
    const postGeo = new THREE.CylinderGeometry(0.06, 0.08, 1.9, 6);
    postGeo.translate(0, 0.95, 0);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x5c361a, roughness: 0.85 });
    const orbGeo = new THREE.OctahedronGeometry(0.16, 0);
    orbGeo.translate(0, 2.02, 0);
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    const posts = new THREE.InstancedMesh(postGeo, postMat, roadPostCoords.length);
    const orbs = new THREE.InstancedMesh(orbGeo, orbMat, roadPostCoords.length);
    const dummy = new THREE.Object3D();
    roadPostCoords.forEach((rp, i) => {
      const rx = rp.x * TILE_UNIT + 1.35;
      const rz = rp.y * TILE_UNIT + 1.35;
      dummy.position.set(rx, rp.h, rz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      posts.setMatrixAt(i, dummy.matrix);
      orbs.setMatrixAt(i, dummy.matrix);
      colliders.push({ kind: 'circle', x: rx, z: rz, r: 0.2 });
    });
    posts.instanceMatrix.needsUpdate = true;
    orbs.instanceMatrix.needsUpdate = true;
    posts.computeBoundingSphere();
    orbs.computeBoundingSphere();
    group.add(posts, orbs);
    disposables.push(postGeo, postMat, orbGeo, orbMat);
  }

  if (wallCoords.length > 0) {
    // Organic rock/ice cavern walls instead of raw boxes
    const rockGeo = createSculptedFoliageGeo(1.42, 3.3);
    rockGeo.scale(1.0, 2.1, 1.0);
    rockGeo.translate(0, 1.4, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: region === 'frost_cavern' ? 0x64748b : 0x38324a,
      map: tex.stoneWallAlbedo,
      bumpMap: tex.stoneWallBump,
      bumpScale: 0.16,
      roughness: 0.88,
    });
    const walls = new THREE.InstancedMesh(rockGeo, rockMat, wallCoords.length);
    const dummy = new THREE.Object3D();
    wallCoords.forEach((wc, i) => {
      dummy.position.set(wc.x * TILE_UNIT, 0, wc.y * TILE_UNIT);
      dummy.rotation.y = (wc.x * 3 + wc.y * 5) * 0.6;
      dummy.updateMatrix();
      walls.setMatrixAt(i, dummy.matrix);
    });
    walls.instanceMatrix.needsUpdate = true;
    walls.computeBoundingSphere();
    group.add(walls);
    disposables.push(rockGeo, rockMat);
  }

  // 4. Expansive Multi-District Architectural Towns & Fortified Cities
  for (const town of TOWNS) {
    if (town.region !== region) continue;
    const townGroup = new THREE.Group();
    const wp = gridToWorld(town.x, town.y);
    const gh = sampleGroundHeight(region, wp.x, wp.z);
    townGroup.position.set(wp.x, gh, wp.z);

    const { hx: halfX, hy: halfY } = getTownCityHalfExtents(town);

    // Perimeter Walls/Fences + Watchtowers + Welcome Arch
    townGroup.add(
      createFortifiedPerimeter(town, halfX, halfY, tex, animatedNodes, wp.x, wp.z, colliders)
    );

    // Central Faction Landmark (Fountain / Great Anvil Brazier / Obsidian Spire) + Guild Beacon Ring
    townGroup.add(createTownCenterpiece(town, tex, animatedNodes));
    const guildBeaconRing = new THREE.Mesh(
      new THREE.RingGeometry(4.4, 4.9, 36),
      new THREE.MeshBasicMaterial({
        color: town.faction === 'Shadow' ? 0xc084fc : 0xfbbf24,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    guildBeaconRing.rotation.x = -Math.PI / 2;
    guildBeaconRing.position.y = 0.09;
    townGroup.add(guildBeaconRing);
    colliders.push({
      kind: 'circle',
      x: wp.x,
      z: wp.z,
      r: town.faction === 'Iron' ? 2.05 : town.faction === 'Shadow' ? 2.0 : 2.2,
    });

    // Multi-District Buildings Layout (clear of main avenues |dx|<4.5,|dz|<4.5 and inner ring streets)
    const buildingSpecs: {
      dx: number;
      dz: number;
      rot: number;
      variant: 'cottage' | 'manor' | 'tavern' | 'smithy' | 'keep';
    }[] =
      town.kind === 'Capital'
        ? [
            // Inner Noble & Guild Quarters
            { dx: -10.5, dz: -12.5, rot: 0.1, variant: 'keep' },
            { dx: 10.5, dz: -12.5, rot: -0.1, variant: 'manor' },
            { dx: -18.5, dz: -7.5, rot: Math.PI / 2, variant: 'tavern' },
            { dx: 18.5, dz: -7.5, rot: -Math.PI / 2, variant: 'smithy' },
            { dx: -10.0, dz: 11.5, rot: Math.PI, variant: 'manor' },
            { dx: 10.0, dz: 11.5, rot: Math.PI, variant: 'tavern' },
            { dx: -18.5, dz: 8.0, rot: Math.PI / 2, variant: 'cottage' },
            { dx: 18.5, dz: 8.0, rot: -Math.PI / 2, variant: 'smithy' },
            // Middle Market & Artisan Wards
            { dx: -28.0, dz: -11.0, rot: 0, variant: 'manor' },
            { dx: 28.0, dz: -11.0, rot: 0, variant: 'keep' },
            { dx: -28.0, dz: -21.0, rot: 0.2, variant: 'cottage' },
            { dx: 28.0, dz: -21.0, rot: -0.2, variant: 'cottage' },
            { dx: -12.0, dz: -22.5, rot: 0, variant: 'smithy' },
            { dx: 12.0, dz: -22.5, rot: 0, variant: 'cottage' },
            { dx: -28.0, dz: 12.0, rot: Math.PI, variant: 'tavern' },
            { dx: 28.0, dz: 12.0, rot: Math.PI, variant: 'manor' },
            { dx: -28.0, dz: 22.0, rot: Math.PI - 0.15, variant: 'cottage' },
            { dx: 28.0, dz: 22.0, rot: -Math.PI + 0.15, variant: 'cottage' },
            { dx: -12.5, dz: 22.5, rot: Math.PI, variant: 'cottage' },
            { dx: 12.5, dz: 22.5, rot: Math.PI, variant: 'smithy' },
          ]
        : town.kind === 'Town' || town.kind === 'Harbor' || town.kind === 'Fortress'
          ? [
              { dx: -9.5, dz: -10.5, rot: 0.12, variant: 'keep' },
              { dx: 9.5, dz: -10.5, rot: -0.12, variant: 'tavern' },
              { dx: -19.5, dz: -7.5, rot: Math.PI / 2, variant: 'smithy' },
              { dx: 19.5, dz: -7.5, rot: -Math.PI / 2, variant: 'manor' },
              { dx: -9.5, dz: 9.5, rot: Math.PI, variant: 'manor' },
              { dx: 9.5, dz: 9.5, rot: Math.PI, variant: 'cottage' },
              { dx: -19.5, dz: 8.0, rot: Math.PI / 2, variant: 'cottage' },
              { dx: 19.5, dz: 8.0, rot: -Math.PI / 2, variant: 'tavern' },
              { dx: -22.0, dz: -17.0, rot: 0, variant: 'cottage' },
              { dx: 22.0, dz: -17.0, rot: 0, variant: 'cottage' },
              { dx: -11.0, dz: -17.5, rot: 0, variant: 'smithy' },
              { dx: 11.0, dz: -17.5, rot: 0, variant: 'cottage' },
              { dx: -22.0, dz: 16.5, rot: Math.PI, variant: 'cottage' },
              { dx: 22.0, dz: 16.5, rot: Math.PI, variant: 'smithy' },
              { dx: -11.0, dz: 17.5, rot: Math.PI, variant: 'cottage' },
              { dx: 11.0, dz: 17.5, rot: Math.PI, variant: 'manor' },
            ]
          : [
              { dx: -8.5, dz: -8.5, rot: 0.15, variant: 'tavern' },
              { dx: 8.5, dz: -8.5, rot: -0.15, variant: 'smithy' },
              { dx: -16.5, dz: -6.5, rot: Math.PI / 2, variant: 'manor' },
              { dx: 16.5, dz: -6.5, rot: -Math.PI / 2, variant: 'cottage' },
              { dx: -8.5, dz: 8.5, rot: Math.PI, variant: 'manor' },
              { dx: 8.5, dz: 8.5, rot: Math.PI, variant: 'cottage' },
              { dx: -16.5, dz: 7.5, rot: Math.PI / 2, variant: 'cottage' },
              { dx: 16.5, dz: 7.5, rot: -Math.PI / 2, variant: 'tavern' },
              { dx: -14.0, dz: -14.0, rot: 0, variant: 'cottage' },
              { dx: 14.0, dz: -14.0, rot: 0, variant: 'cottage' },
              { dx: -14.0, dz: 14.0, rot: Math.PI, variant: 'cottage' },
              { dx: 14.0, dz: 14.0, rot: Math.PI, variant: 'smithy' },
            ];

    for (const b of buildingSpecs) {
      const mesh = createFantasyHouse(town, b.variant, tex, animatedNodes);
      mesh.position.set(b.dx, 0, b.dz);
      mesh.rotation.y = b.rot;
      townGroup.add(mesh);

      const cos = Math.cos(b.rot);
      const sin = Math.sin(b.rot);
      const [hx, hz] =
        b.variant === 'keep'
          ? [2.62, 2.38]
          : b.variant === 'manor'
            ? [2.12, 1.88]
            : b.variant === 'tavern'
              ? [2.22, 1.82]
              : b.variant === 'smithy'
                ? [1.88, 1.58]
                : [1.6, 1.44];
      colliders.push({
        kind: 'obb',
        x: wp.x + b.dx,
        z: wp.z + b.dz,
        hx,
        hz,
        cos,
        sin,
      });
      if (b.variant === 'keep') {
        for (const sx of [-4.9 * 0.48, 4.9 * 0.48]) {
          const sz = -4.4 * 0.36;
          colliders.push({
            kind: 'circle',
            x: wp.x + b.dx + sx * cos + sz * sin,
            z: wp.z + b.dz - sx * sin + sz * cos,
            r: 0.72,
          });
        }
      } else if (b.variant === 'smithy') {
        const lx = 3.4 / 2 + 0.72;
        const lz = 0.55;
        colliders.push({
          kind: 'obb',
          x: wp.x + b.dx + lx * cos + lz * sin,
          z: wp.z + b.dz - lx * sin + lz * cos,
          hx: 0.62,
          hz: 0.92,
          cos,
          sin,
        });
      }
    }

    // Colorful Market Stalls around the central plaza
    const pal = getFactionPalette(town);
    const stallSpots =
      town.kind === 'Capital'
        ? [
            { x: -5.4, z: -4.8, rot: 0.45, c1: pal.banner, c2: 0xfef3c7 },
            { x: 5.4, z: -4.8, rot: -0.45, c1: 0x0d9488, c2: 0xfef3c7 },
            { x: -5.4, z: 4.8, rot: 2.65, c1: 0xd97706, c2: 0xfef3c7 },
            { x: 5.4, z: 4.8, rot: -2.65, c1: 0xbe123c, c2: 0xfef3c7 },
            { x: -13.5, z: -5.4, rot: 0, c1: pal.roof, c2: 0xe2e8f0 },
            { x: 13.5, z: -5.4, rot: 0, c1: 0x1d4ed8, c2: 0xfef3c7 },
            { x: -13.5, z: 5.4, rot: Math.PI, c1: 0x0f766e, c2: 0xfef3c7 },
            { x: 13.5, z: 5.4, rot: Math.PI, c1: pal.banner, c2: 0xfef3c7 },
          ]
        : [
            { x: -5.4, z: -4.6, rot: 0.45, c1: pal.banner, c2: 0xfef3c7 },
            { x: 5.4, z: -4.6, rot: -0.45, c1: 0x0d9488, c2: 0xfef3c7 },
            { x: -5.4, z: 4.6, rot: 2.65, c1: 0x1d4ed8, c2: 0xfef3c7 },
            { x: 5.4, z: 4.6, rot: -2.65, c1: 0xd97706, c2: 0xfef3c7 },
          ];

    for (const st of stallSpots) {
      const stall = createMarketStall(st.c1, st.c2, tex);
      stall.position.set(st.x, 0, st.z);
      stall.rotation.y = st.rot;
      townGroup.add(stall);
      colliders.push({
        kind: 'obb',
        x: wp.x + st.x,
        z: wp.z + st.z,
        hx: 1.56,
        hz: 0.56,
        cos: Math.cos(st.rot),
        sin: Math.sin(st.rot),
      });
    }

    // Avenue Streetlamps lining both N-S and E-W main boulevards
    const lampOffsets = [
      { x: -3.2, z: -9.5 },
      { x: 3.2, z: -9.5 },
      { x: -3.2, z: 9.5 },
      { x: 3.2, z: 9.5 },
      { x: -3.2, z: -21.0 },
      { x: 3.2, z: -21.0 },
      { x: -3.2, z: 21.0 },
      { x: 3.2, z: 21.0 },
      { x: -12.0, z: -3.2 },
      { x: 12.0, z: -3.2 },
      { x: -12.0, z: 3.2 },
      { x: 12.0, z: 3.2 },
    ];
    for (const lo of lampOffsets) {
      const lamp = createStreetLamp(tex, animatedNodes);
      lamp.position.set(lo.x, 0, lo.z);
      townGroup.add(lamp);
      colliders.push({ kind: 'circle', x: wp.x + lo.x, z: wp.z + lo.z, r: 0.24 });
    }

    // Special Settlement Landmarks: Port Brine Pier & Ship + Millbrook Waterwheel
    if (town.id === 'port_brine') {
      townGroup.add(createPortHarborShip(tex, animatedNodes));
    } else if (town.id === 'millbrook') {
      const wheelMat = new THREE.MeshStandardMaterial({
        color: 0x6b3e1b,
        map: tex.barkAlbedo,
        roughness: 0.85,
      });
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.22, 6, 12), wheelMat);
      wheel.position.set(-51.0, 1.6, -5.2);
      wheel.name = 'watermillWheel';
      animatedNodes.push(wheel);
      townGroup.add(wheel);
      colliders.push({ kind: 'circle', x: wp.x - 51.0, z: wp.z - 5.2, r: 1.15 });
    }

    group.add(townGroup);
    townGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        disposables.push(obj.geometry);
        if (Array.isArray(obj.material)) disposables.push(...obj.material);
        else disposables.push(obj.material);
      }
    });
  }

  // 5. Road-End Pathway Gates & Swirling GLSL Dungeon Portals
  const activeTown = TOWNS.find((t) => t.region === region);
  for (const p of PORTALS) {
    if (p.fromRegion !== region) continue;
    const isPathway = Boolean(p.isPathway);
    const gate = createSwirlingPortalMesh(p.label, tex, isPathway);
    const wp = gridToWorld(p.fromX, p.fromY);
    const gh = sampleGroundHeight(region, wp.x, wp.z);
    gate.position.set(wp.x, gh, wp.z);
    const gateYaw = activeTown
      ? Math.atan2(activeTown.x - p.fromX, activeTown.y - p.fromY)
      : 0;
    gate.rotation.y = gateYaw;
    group.add(gate);
    const vortex = gate.getObjectByName('portalShaderVortex');
    if (vortex) animatedNodes.push(vortex);
    gate.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        disposables.push(obj.geometry);
        if (Array.isArray(obj.material)) disposables.push(...obj.material);
        else disposables.push(obj.material);
        if (obj.name === 'lanternGlow') animatedNodes.push(obj);
      }
    });
    const pillarOff = isPathway ? 1.85 : 1.35;
    const cosY = Math.cos(gateYaw);
    const sinY = Math.sin(gateYaw);
    colliders.push({
      kind: 'circle',
      x: wp.x - pillarOff * cosY,
      z: wp.z + pillarOff * sinY,
      r: 0.44,
    });
    colliders.push({
      kind: 'circle',
      x: wp.x + pillarOff * cosY,
      z: wp.z - pillarOff * sinY,
      r: 0.44,
    });
  }

  // 6. Sculpted Chests, Shrines, Ore Veins, Campfires, Trial Obelisks & Field NPCs
  for (const ent of STATIC_WORLD_ENTITIES) {
    if (ent.region !== region) continue;
    if (ent.kind === 'boss' || ent.kind === 'beast' || ent.kind === 'enemy') continue;

    const wp = gridToWorld(ent.x, ent.y);
    const gh = sampleGroundHeight(region, wp.x, wp.z);

    if (ent.kind === 'chest') {
      colliders.push({
        kind: 'obb',
        x: wp.x,
        z: wp.z,
        hx: 0.62,
        hz: 0.48,
        cos: 1,
        sin: 0,
      });
      const opened = openedChestIds.includes(ent.id);
      const chest = new THREE.Group();
      const woodMat = new THREE.MeshStandardMaterial({
        color: opened ? 0x57534e : 0x7c3e18,
        map: tex.barkAlbedo,
        roughness: 0.78,
      });
      const goldMat = new THREE.MeshStandardMaterial({
        color: opened ? 0x78716c : 0xfbbf24,
        map: tex.metalAlbedo,
        metalness: 0.88,
        roughness: 0.22,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.82), woodMat);
      base.position.y = 0.275;
      base.castShadow = true;
      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.41, 0.41, 1.12, 10, 1, false, 0, Math.PI),
        woodMat
      );
      lid.rotation.z = Math.PI / 2;
      lid.position.y = opened ? 0.72 : 0.55;
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 6, 14), goldMat);
      trim.position.y = 0.52;
      trim.rotation.y = Math.PI / 2;
      chest.add(base, lid, trim);
      chest.position.set(wp.x, gh, wp.z);
      group.add(chest);
    } else if (ent.kind === 'shrine') {
      const shrine = new THREE.Group();
      const stoneMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        map: tex.stoneWallAlbedo,
        roughness: 0.48,
      });
      const crystalMat = new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.95,
        roughness: 0.12,
        clearcoat: 1.0,
      });
      const steps = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.35, 0.42, 12), stoneMat);
      steps.position.y = 0.21;
      const obelisk = new THREE.Mesh(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.48, 0.4),
            new THREE.Vector2(0.32, 1.2),
            new THREE.Vector2(0.38, 1.65),
            new THREE.Vector2(0.18, 1.85),
          ],
          10
        ),
        stoneMat
      );
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), crystalMat);
      crystal.position.y = 2.45;
      crystal.name = 'floatingCrystal';
      shrine.add(steps, obelisk, crystal);
      shrine.position.set(wp.x, gh, wp.z);
      group.add(shrine);
      animatedNodes.push(crystal);
      colliders.push({ kind: 'circle', x: wp.x, z: wp.z, r: 1.05 });
    } else if (ent.kind === 'ore_vein') {
      const oreGroup = new THREE.Group();
      const oreCol =
        ent.oreKind === 'mythril'
          ? 0x38bdf8
          : ent.oreKind === 'beast'
            ? 0xf59e0b
            : ent.oreKind === 'soul'
              ? 0xc084fc
              : 0xd97706;
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0x57534e,
        map: tex.stoneWallAlbedo,
        roughness: 0.88,
      });
      const crystalMat = new THREE.MeshPhysicalMaterial({
        color: oreCol,
        emissive: oreCol,
        emissiveIntensity: 0.65,
        metalness: 0.45,
        roughness: 0.18,
        clearcoat: 0.9,
      });
      const boulder = new THREE.Mesh(createSculptedFoliageGeo(0.95, 2.4), rockMat);
      boulder.scale.set(1.2, 0.72, 1.1);
      boulder.position.y = 0.35;
      boulder.castShadow = true;
      oreGroup.add(boulder);

      const shardOffsets = [
        { x: 0, y: 0.9, z: 0, rx: 0.1, rz: 0.1, h: 1.05, r: 0.24 },
        { x: 0.42, y: 0.68, z: 0.25, rx: 0.35, rz: -0.45, h: 0.78, r: 0.18 },
        { x: -0.38, y: 0.72, z: -0.22, rx: -0.3, rz: 0.4, h: 0.82, r: 0.19 },
        { x: 0.12, y: 0.62, z: -0.42, rx: -0.42, rz: -0.15, h: 0.68, r: 0.16 },
      ];
      for (const so of shardOffsets) {
        const spire = new THREE.Mesh(new THREE.ConeGeometry(so.r, so.h, 6), crystalMat);
        spire.position.set(so.x, so.y, so.z);
        spire.rotation.set(so.rx, 0, so.rz);
        spire.castShadow = true;
        oreGroup.add(spire);
      }
      oreGroup.position.set(wp.x, gh, wp.z);
      group.add(oreGroup);
      colliders.push({ kind: 'circle', x: wp.x, z: wp.z, r: 0.95 });
    } else if (ent.kind === 'campfire') {
      const camp = new THREE.Group();
      const stoneMat = new THREE.MeshStandardMaterial({
        color: 0x6b7280,
        map: tex.stoneWallAlbedo,
        roughness: 0.9,
      });
      const logMat = new THREE.MeshStandardMaterial({
        color: 0x451a03,
        map: tex.barkAlbedo,
        roughness: 0.86,
      });
      const flameMat = new THREE.MeshBasicMaterial({
        color: 0xfb923c,
        transparent: true,
        opacity: 0.9,
      });
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), stoneMat);
        pebble.position.set(Math.cos(ang) * 0.78, 0.12, Math.sin(ang) * 0.78);
        camp.add(pebble);
      }
      for (let i = 0; i < 3; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.15, 6), logMat);
        log.rotation.z = Math.PI / 2 - 0.18;
        log.rotation.y = (i / 3) * Math.PI;
        log.position.y = 0.18;
        camp.add(log);
      }
      const flameGroup = new THREE.Group();
      flameGroup.name = 'campFlame';
      const outerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.95, 7), flameMat);
      outerFlame.position.y = 0.58;
      const innerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.58, 6), coreMat);
      innerFlame.position.y = 0.45;
      flameGroup.add(outerFlame, innerFlame);
      camp.add(flameGroup);
      camp.position.set(wp.x, gh, wp.z);
      group.add(camp);
      animatedNodes.push(flameGroup);
      colliders.push({ kind: 'circle', x: wp.x, z: wp.z, r: 0.82 });
    } else if (ent.kind === 'trial_obelisk') {
      const trial = new THREE.Group();
      const darkStone = new THREE.MeshStandardMaterial({
        color: 0x27272a,
        map: tex.stoneWallAlbedo,
        roughness: 0.55,
        metalness: 0.25,
      });
      const runeGold = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.9,
        metalness: 0.75,
        roughness: 0.22,
      });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.55, 0.42, 8), darkStone);
      base.position.y = 0.21;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.58, 2.75, 4), darkStone);
      spire.position.y = 1.75;
      spire.castShadow = true;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.06, 8, 24), runeGold);
      halo.position.y = 2.05;
      halo.rotation.x = Math.PI * 0.35;
      halo.name = 'trialRing';
      const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), runeGold);
      cap.position.y = 3.45;
      trial.add(base, spire, halo, cap);
      trial.position.set(wp.x, gh, wp.z);
      group.add(trial);
      animatedNodes.push(halo);
      colliders.push({ kind: 'circle', x: wp.x, z: wp.z, r: 1.15 });
    } else if (ent.kind === 'field_npc') {
      const npc = new THREE.Group();
      const cloakMat = new THREE.MeshStandardMaterial({
        color: 0x0f766e,
        map: tex.fabricAlbedo,
        roughness: 0.78,
      });
      const leatherMat = new THREE.MeshStandardMaterial({
        color: 0x78350f,
        map: tex.barkAlbedo,
        roughness: 0.82,
      });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xe5b896, roughness: 0.65 });
      const lanternMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

      const robe = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.25, 10), cloakMat);
      robe.position.y = 0.625;
      robe.castShadow = true;
      const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.36, 4, 8), cloakMat);
      chest.position.y = 1.2;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), skinMat);
      head.position.y = 1.68;
      const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.06, 12), leatherMat);
      hatBrim.position.y = 1.84;
      const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.34, 10), leatherMat);
      hatCone.position.y = 2.02;
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.9, 6), leatherMat);
      staff.position.set(0.45, 0.95, 0.15);
      const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), lanternMat);
      lantern.position.set(0.45, 1.95, 0.15);
      npc.add(robe, chest, head, hatBrim, hatCone, staff, lantern);
      npc.position.set(wp.x, gh, wp.z);
      group.add(npc);
      colliders.push({ kind: 'circle', x: wp.x, z: wp.z, r: 0.52 });
    }
  }

  // 7. Atmospheric Floating Spores / Fireflies / Embers
  const particleCount = isTownRegion(region) ? 420 : 180;
  const pPos = new Float32Array(particleCount * 3);
  const spreadW = cols * TILE_UNIT;
  const spreadH = rows * TILE_UNIT;
  for (let i = 0; i < particleCount; i++) {
    pPos[i * 3] = Math.random() * spreadW;
    pPos[i * 3 + 1] = 1.1 + Math.random() * 6.5;
    pPos[i * 3 + 2] = Math.random() * spreadH;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pColor =
    region === 'dead_realm'
      ? 0xd8b4fe
      : region === 'frost_cavern'
        ? 0xbae6fd
        : region === 'obsidian_vault'
          ? 0xfb923c
          : 0xfde68a;
  const pMat = new THREE.PointsMaterial({
    size: 0.62,
    map: tex.sparkleSprite,
    color: pColor,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const particles = new THREE.Points(pGeo, pMat);
  group.add(particles);
  disposables.push(pGeo, pMat);

  return {
    group,
    animatedNodes,
    waterShaderRef,
    particles,
    colliderIndex: buildSpatialColliderIndex(colliders),
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
