import { PORTALS, STATIC_WORLD_ENTITIES, TOWNS } from './data';
import { Portal, RegionId, Town } from './types';

export type TileType =
  | 'grass'
  | 'forest'
  | 'tree'
  | 'road'
  | 'water'
  | 'bridge'
  | 'sand'
  | 'mountain'
  | 'snow'
  | 'ash'
  | 'lava_crack'
  | 'wall'
  | 'floor_stone'
  | 'town_plaza'
  | 'town_gate'
  | 'portal'
  | 'dead_ground'
  | 'dead_void';

export interface RegionConfig {
  id: RegionId;
  name: string;
  subtitle: string;
  width: number;
  height: number;
  musicTheme: 'overworld' | 'dungeon' | 'dead_realm';
  ambientTint: string;
}

export const REGION_INFO: Record<RegionId, RegionConfig> = {
  oakhaven: {
    id: 'oakhaven',
    name: 'Oakhaven & Elderwood',
    subtitle: 'Timber Town · Lush Meadows & Rogue Shinobi Trails',
    width: 200,
    height: 136,
    musicTheme: 'overworld',
    ambientTint: 'rgba(0,0,0,0)',
  },
  millbrook: {
    id: 'millbrook',
    name: 'Millbrook Crossing',
    subtitle: 'River Valley · Stone Bridges & Rival Brigands',
    width: 200,
    height: 136,
    musicTheme: 'overworld',
    ambientTint: 'rgba(0,0,0,0)',
  },
  sunspire: {
    id: 'sunspire',
    name: 'Sunspire Capital',
    subtitle: 'Solar Kingdom · Golden Plains & Mirage Dunes',
    width: 210,
    height: 144,
    musicTheme: 'overworld',
    ambientTint: 'rgba(255, 220, 140, 0.04)',
  },
  amberfield: {
    id: 'amberfield',
    name: 'Amberfield Terraces',
    subtitle: 'Sunlit Foothills · Dawn Shrines & Sunken Crypt Gate',
    width: 200,
    height: 136,
    musicTheme: 'overworld',
    ambientTint: 'rgba(0,0,0,0)',
  },
  port_brine: {
    id: 'port_brine',
    name: 'Port Brine Harbor',
    subtitle: 'Eastern Sea-Mist City · Reef Isles & Mist Shinobi',
    width: 200,
    height: 136,
    musicTheme: 'overworld',
    ambientTint: 'rgba(14, 116, 144, 0.06)',
  },
  ironhold: {
    id: 'ironhold',
    name: 'Ironhold Citadel',
    subtitle: 'Mountain Capital · Great Forges & Starry Frost Peaks',
    width: 210,
    height: 144,
    musicTheme: 'overworld',
    ambientTint: 'rgba(148, 163, 184, 0.06)',
  },
  frostgate: {
    id: 'frostgate',
    name: 'Frostgate Garrison',
    subtitle: 'Alpine Snowfields · White Pass & Frost Cavern Gate',
    width: 200,
    height: 136,
    musicTheme: 'overworld',
    ambientTint: 'rgba(186, 230, 253, 0.08)',
  },
  thornwick: {
    id: 'thornwick',
    name: 'Thornwick Glade',
    subtitle: 'Whispering Woods · Enchanted Waters & Abyssal Lair',
    width: 200,
    height: 136,
    musicTheme: 'overworld',
    ambientTint: 'rgba(22, 101, 52, 0.06)',
  },
  vaelkor: {
    id: 'vaelkor',
    name: 'Vaelkor Citadel',
    subtitle: 'Shadow Capital · Ashland Wastes & Shadow Jonin',
    width: 210,
    height: 144,
    musicTheme: 'overworld',
    ambientTint: 'rgba(88, 28, 135, 0.1)',
  },
  ashenford: {
    id: 'ashenford',
    name: 'Ashenford Bastion',
    subtitle: 'Volcanic Frontier · Rift Wastes & Dead Realm Gate',
    width: 200,
    height: 136,
    musicTheme: 'overworld',
    ambientTint: 'rgba(127, 29, 29, 0.1)',
  },
  sunken_crypt: {
    id: 'sunken_crypt',
    name: 'Sunken Crypt',
    subtitle: 'Drowned Catacombs · 6-Tail Lair',
    width: 54,
    height: 42,
    musicTheme: 'dungeon',
    ambientTint: 'rgba(18, 28, 48, 0.2)',
  },
  frost_cavern: {
    id: 'frost_cavern',
    name: 'Frost Cavern',
    subtitle: 'Glacial Hollows · 5-Tail Lair',
    width: 54,
    height: 42,
    musicTheme: 'dungeon',
    ambientTint: 'rgba(14, 48, 72, 0.16)',
  },
  obsidian_vault: {
    id: 'obsidian_vault',
    name: 'Obsidian Vault',
    subtitle: 'Volcanic Ruins · 4-Tail Lair',
    width: 54,
    height: 42,
    musicTheme: 'dungeon',
    ambientTint: 'rgba(55, 16, 14, 0.18)',
  },
  dead_realm: {
    id: 'dead_realm',
    name: 'The Dead Realm',
    subtitle: 'Ashen Abyss · Sovereign’s Throne',
    width: 78,
    height: 60,
    musicTheme: 'dead_realm',
    ambientTint: 'rgba(42, 12, 68, 0.24)',
  },
};

export interface WorldMap {
  region: RegionId;
  width: number;
  height: number;
  tiles: TileType[][];
}

export function isTownRegion(region: RegionId): boolean {
  return (
    region !== 'sunken_crypt' &&
    region !== 'frost_cavern' &&
    region !== 'obsidian_vault' &&
    region !== 'dead_realm'
  );
}

export function getTownCityHalfExtents(town: Town): { hx: number; hy: number } {
  if (town.kind === 'Capital') return { hx: 22, hy: 18 };
  if (town.kind === 'Town' || town.kind === 'Harbor' || town.kind === 'Fortress') {
    return { hx: 18, hy: 15 };
  }
  return { hx: 15, hy: 13 };
}

export function isInsideTownCity(region: RegionId, x: number, y: number): boolean {
  const town = TOWNS.find((t) => t.region === region);
  if (!town) return false;
  const { hx, hy } = getTownCityHalfExtents(town);
  return Math.abs(x - town.x) <= hx + 1 && Math.abs(y - town.y) <= hy + 1;
}

function hash2D(x: number, y: number, seed = 1337): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function carveLine(
  tiles: TileType[][],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  tile: TileType,
  bridgeOverWater = true,
  brushMax = 1
) {
  let cx = x0;
  let cy = y0;
  const h = tiles.length;
  const w = tiles[0].length;
  let safety = 0;
  while ((cx !== x1 || cy !== y1) && safety < 900) {
    safety++;
    for (let dy = -brushMax + 1; dy <= 1; dy++) {
      for (let dx = -brushMax + 1; dx <= 1; dx++) {
        const px = cx + dx;
        const py = cy + dy;
        if (px >= 1 && px < w - 1 && py >= 1 && py < h - 1) {
          if (tiles[py][px] === 'water' && bridgeOverWater) {
            tiles[py][px] = 'bridge';
          } else if (tiles[py][px] !== 'bridge') {
            tiles[py][px] = tile;
          }
        }
      }
    }
    if (Math.abs(x1 - cx) >= Math.abs(y1 - cy)) {
      cx += cx < x1 ? 1 : -1;
    } else {
      cy += cy < y1 ? 1 : -1;
    }
  }
}

function carveRect(
  tiles: TileType[][],
  x: number,
  y: number,
  rw: number,
  rh: number,
  tile: TileType
) {
  const h = tiles.length;
  const w = tiles[0].length;
  for (let py = y; py < y + rh; py++) {
    for (let px = x; px < x + rw; px++) {
      if (px >= 1 && px < w - 1 && py >= 1 && py < h - 1) {
        tiles[py][px] = tile;
      }
    }
  }
}

function generateTownZone(townId: string): WorldMap {
  const town = TOWNS.find((t) => t.id === townId) || TOWNS[0];
  const cfg = REGION_INFO[town.region];
  const { width, height } = cfg;
  const tiles: TileType[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => 'grass' as TileType)
  );
  const seedBase = town.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 101);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const r = hash2D(x, y, seedBase);
      const borderThick = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      if (borderThick) {
        tiles[y][x] = town.id === 'port_brine' && x === width - 1 && y > 44 ? 'water' : 'mountain';
        continue;
      }

      if (town.id === 'oakhaven') {
        // Lush Elderwood Meadow, western dense woods & winding creek
        const creekX = 56 + Math.round(Math.sin(y * 0.085) * 4);
        if (x === creekX || x === creekX + 1) {
          tiles[y][x] = 'water';
        } else if (x < 52) {
          tiles[y][x] = r > 0.8 ? 'tree' : r > 0.4 ? 'forest' : 'grass';
        } else if (y < 28 || y > 110) {
          tiles[y][x] = r > 0.87 ? 'tree' : r > 0.55 ? 'forest' : 'grass';
        } else {
          tiles[y][x] = r > 0.94 ? 'tree' : r > 0.74 ? 'forest' : 'grass';
        }
      } else if (town.id === 'millbrook') {
        // Winding Millbrook River east of the village + gentle hills
        const riverX = 138 + Math.round(Math.sin(y * 0.085) * 4);
        const westStreamX = 76 + Math.round(Math.cos(y * 0.09) * 2);
        if (x === riverX || x === riverX + 1 || x === westStreamX) {
          tiles[y][x] = 'water';
        } else if (r > 0.94) {
          tiles[y][x] = 'tree';
        } else if (r > 0.72) {
          tiles[y][x] = 'forest';
        } else {
          tiles[y][x] = 'grass';
        }
      } else if (town.id === 'sunspire') {
        // Golden plains + Mirage Dunes & Oasis in Southeast
        if (y > 92 && x > 102) {
          const distOasis = Math.hypot(x - 134, y - 114);
          if (distOasis < 4.2) tiles[y][x] = 'water';
          else if (distOasis < 7.2) tiles[y][x] = 'grass';
          else tiles[y][x] = r > 0.945 ? 'mountain' : 'sand';
        } else {
          tiles[y][x] = r > 0.955 ? 'tree' : r > 0.82 ? 'forest' : 'grass';
        }
      } else if (town.id === 'amberfield') {
        // Golden hillside plains & northern rocky foothills toward Sunken Crypt
        if (y < 42 && x > 132) {
          tiles[y][x] = r > 0.87 ? 'mountain' : r > 0.58 ? 'forest' : 'grass';
        } else if (y > 98 && x > 138) {
          tiles[y][x] = r > 0.92 ? 'mountain' : 'sand';
        } else {
          tiles[y][x] = r > 0.945 ? 'tree' : r > 0.75 ? 'forest' : 'grass';
        }
      } else if (town.id === 'port_brine') {
        // Eastern coastline directly beyond Port Brine's east gate, Reef Isles & Corsair Cove peninsula
        const coastX = 122 + Math.sin(y * 0.085) * 4.5;
        const inCorsairPeninsula = y < 48 && Math.hypot(x - 156, y - 34) < 22;
        const onReefIsle = Math.hypot(x - 178, y - 108) < 10.5;
        const onWreckIsle = Math.hypot(x - 174, y - 84) < 8.5;
        const onDiverIsle = Math.hypot(x - 146, y - 102) < 7.5;
        if (onReefIsle || onWreckIsle || onDiverIsle) {
          tiles[y][x] = r > 0.95 ? 'tree' : 'sand';
        } else if (inCorsairPeninsula) {
          tiles[y][x] = r > 0.92 ? 'mountain' : r > 0.45 ? 'sand' : 'grass';
        } else if (x >= coastX) {
          tiles[y][x] = 'water';
        } else if (x >= coastX - 5.5) {
          tiles[y][x] = 'sand';
        } else {
          tiles[y][x] = r > 0.94 ? 'tree' : r > 0.74 ? 'forest' : 'grass';
        }
      } else if (town.id === 'ironhold') {
        // Northern snowy peaks & craggy foothills
        if (y < 52) {
          tiles[y][x] = y < 10 || r > 0.85 ? 'mountain' : 'snow';
        } else {
          tiles[y][x] = r > 0.92 ? 'mountain' : r > 0.75 ? 'forest' : 'grass';
        }
      } else if (town.id === 'frostgate') {
        // Deep Alpine Snowfields & jagged mountain passes
        if (y < 14 || (r > 0.87 && Math.abs(x - town.x) > 22)) {
          tiles[y][x] = 'mountain';
        } else if (y < 112) {
          tiles[y][x] = 'snow';
        } else {
          tiles[y][x] = r > 0.65 ? 'snow' : 'grass';
        }
      } else if (town.id === 'thornwick') {
        // Dense Whispering Woods & Southwest Enchanted Lake (2-Tail Suigetsuro)
        const distLake = Math.hypot(x - 34, y - 106);
        if (distLake < 13.5 && distLake > 5.0) {
          tiles[y][x] = 'water';
        } else if (distLake <= 5.0) {
          tiles[y][x] = 'grass';
        } else {
          tiles[y][x] = r > 0.82 ? 'tree' : r > 0.42 ? 'forest' : 'grass';
        }
      } else if (town.id === 'vaelkor') {
        // Dark Ashlands, jagged crags & scattered magma fissures
        tiles[y][x] = r > 0.89 ? 'mountain' : r > 0.84 ? 'lava_crack' : 'ash';
      } else {
        // Ashenford volcanic frontier wastes
        if (x > 130 || y < 48) {
          tiles[y][x] = r > 0.88 ? 'mountain' : r > 0.78 ? 'lava_crack' : 'ash';
        } else {
          tiles[y][x] = r > 0.9 ? 'mountain' : r > 0.48 ? 'ash' : 'grass';
        }
      }
    }
  }

  // Carve the full multi-district City/Town Plaza + Main Avenues + Inner Ring Boulevard
  const { hx, hy } = getTownCityHalfExtents(town);
  carveRect(tiles, town.x - hx, town.y - hy, hx * 2 + 1, hy * 2 + 1, 'town_plaza');

  // Inner district ring street inside the city walls
  for (let px = town.x - hx + 4; px <= town.x + hx - 4; px++) {
    tiles[town.y - hy + 4][px] = 'road';
    tiles[town.y + hy - 4][px] = 'road';
  }
  for (let py = town.y - hy + 4; py <= town.y + hy - 4; py++) {
    tiles[py][town.x - hx + 4] = 'road';
    tiles[py][town.x + hx - 4] = 'road';
  }

  // Wide 3-tile main N-S and E-W cobbled boulevards through the city
  for (let d = -hx; d <= hx; d++) {
    const gx = town.x + d;
    if (gx >= 1 && gx < width - 1) {
      tiles[town.y - 1][gx] = 'road';
      tiles[town.y][gx] = 'road';
      tiles[town.y + 1][gx] = 'road';
    }
  }
  for (let d = -hy; d <= hy; d++) {
    const gy = town.y + d;
    if (gy >= 1 && gy < height - 1) {
      tiles[gy][town.x - 1] = 'road';
      tiles[gy][town.x] = 'road';
      tiles[gy][town.x + 1] = 'road';
    }
  }
  tiles[town.y][town.x] = 'town_gate';

  // Carve grand cobbled highways from Town Center to all Pathway Gates & Dungeon Portals
  const regionPortals = PORTALS.filter((p) => p.fromRegion === town.region);
  for (const p of regionPortals) {
    carveLine(tiles, town.x, town.y, p.fromX, p.fromY, 'road', true, 2);
    carveRect(tiles, p.fromX - 2, p.fromY - 2, 5, 5, 'floor_stone');
  }

  // Carve trails & clearings to all Beasts, Chests, Shrines, Trials, Ore Veins, Campfires & Field NPCs
  const regionEntities = STATIC_WORLD_ENTITIES.filter((e) => e.region === town.region);
  for (const ent of regionEntities) {
    carveLine(tiles, town.x, town.y, ent.x, ent.y, 'road', true, 1);
    carveRect(tiles, ent.x - 2, ent.y - 2, 5, 5, 'floor_stone');
  }

  // Re-stamp town plaza borders cleanly so inner trails don't clutter center avenues
  tiles[town.y][town.x] = 'town_gate';

  // Place Portal / Pathway Gate tiles last so they stay crisp
  for (const p of regionPortals) {
    tiles[p.fromY][p.fromX] = 'portal';
  }

  return { region: town.region, width, height, tiles };
}

function generateDungeon(
  region: 'sunken_crypt' | 'frost_cavern' | 'obsidian_vault',
  floorTile: TileType,
  wallTile: TileType
): WorldMap {
  const { width, height } = REGION_INFO[region];
  const tiles: TileType[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => wallTile)
  );

  carveRect(tiles, 22, 31, 11, 8, floorTile);
  carveRect(tiles, 10, 30, 12, 6, floorTile);
  carveRect(tiles, 32, 28, 12, 6, floorTile);
  carveRect(tiles, 24, 15, 7, 17, floorTile);
  carveRect(tiles, 8, 17, 16, 8, floorTile);
  carveRect(tiles, 30, 17, 16, 8, floorTile);
  carveRect(tiles, 18, 5, 19, 13, floorTile);

  tiles[12][22] = wallTile;
  tiles[12][32] = wallTile;

  for (const p of PORTALS.filter((pr) => pr.fromRegion === region)) {
    tiles[p.fromY][p.fromX] = 'portal';
  }

  return { region, width, height, tiles };
}

function generateDeadRealm(): WorldMap {
  const { width, height } = REGION_INFO.dead_realm;
  const tiles: TileType[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => 'dead_void' as TileType)
  );

  carveRect(tiles, 31, 46, 17, 11, 'dead_ground');
  carveRect(tiles, 35, 25, 9, 23, 'dead_ground');
  carveRect(tiles, 12, 28, 23, 9, 'dead_ground');
  carveRect(tiles, 44, 28, 22, 9, 'dead_ground');
  carveRect(tiles, 48, 38, 15, 10, 'dead_ground');
  carveRect(tiles, 24, 7, 31, 19, 'dead_ground');
  carveRect(tiles, 14, 12, 11, 9, 'dead_ground');
  carveRect(tiles, 54, 12, 11, 9, 'dead_ground');

  carveLine(tiles, 39, 55, 39, 13, 'ash', false);

  for (const p of PORTALS.filter((pr) => pr.fromRegion === 'dead_realm')) {
    tiles[p.fromY][p.fromX] = 'portal';
  }

  return { region: 'dead_realm', width, height, tiles };
}

const REGION_CACHE: Partial<Record<RegionId, WorldMap>> = {};

export function getWorldMap(region: RegionId): WorldMap {
  if (REGION_CACHE[region]) {
    return REGION_CACHE[region]!;
  }
  let map: WorldMap;
  switch (region) {
    case 'sunken_crypt':
      map = generateDungeon('sunken_crypt', 'floor_stone', 'wall');
      break;
    case 'frost_cavern':
      map = generateDungeon('frost_cavern', 'snow', 'mountain');
      break;
    case 'obsidian_vault':
      map = generateDungeon('obsidian_vault', 'ash', 'wall');
      break;
    case 'dead_realm':
      map = generateDeadRealm();
      break;
    default:
      map = generateTownZone(region);
      break;
  }
  REGION_CACHE[region] = map;
  return map;
}

export function isTileWalkable(tile: TileType): boolean {
  return (
    tile !== 'water' &&
    tile !== 'mountain' &&
    tile !== 'tree' &&
    tile !== 'wall' &&
    tile !== 'dead_void'
  );
}

export function getTownAt(region: RegionId, x: number, y: number): Town | undefined {
  return TOWNS.find(
    (t) => t.region === region && Math.abs(t.x - x) <= 4 && Math.abs(t.y - y) <= 4
  );
}

export function getPortalAt(region: RegionId, x: number, y: number): Portal | undefined {
  return PORTALS.find(
    (p) => p.fromRegion === region && Math.abs(p.fromX - x) <= 2 && Math.abs(p.fromY - y) <= 2
  );
}

export function getBiomeEnemyPool(region: RegionId, x: number, y: number): string[] {
  if (region === 'sunken_crypt') return ['skeleton_crypt', 'cultist_shadow'];
  if (region === 'frost_cavern') return ['frost_knight', 'golem_stone'];
  if (region === 'obsidian_vault') return ['cultist_shadow', 'golem_stone', 'shinobi_shadow_jonin'];
  if (region === 'dead_realm') return ['dead_wraith', 'cultist_shadow'];

  if (region === 'oakhaven') {
    if (x < 55) return ['wolf_dire', 'shinobi_rogue', 'slime_green'];
    return ['slime_green', 'wolf_dire', 'shinobi_rogue', 'bandit_road'];
  }
  if (region === 'millbrook') {
    return ['bandit_road', 'shinobi_rogue', 'wolf_dire', 'shinobi_mist'];
  }
  if (region === 'sunspire') {
    if (y > 92 && x > 102) return ['golem_stone', 'shinobi_crimson', 'bandit_road'];
    return ['bandit_road', 'shinobi_rogue', 'shinobi_crimson', 'golem_stone'];
  }
  if (region === 'amberfield') {
    return ['golem_stone', 'bandit_road', 'shinobi_rogue', 'shinobi_crimson'];
  }
  if (region === 'port_brine') {
    return ['shinobi_mist', 'bandit_road', 'golem_stone', 'shinobi_crimson'];
  }
  if (region === 'thornwick') {
    return ['wolf_dire', 'shinobi_rogue', 'slime_green', 'shinobi_mist'];
  }
  if (region === 'ironhold') {
    if (y < 52) return ['frost_knight', 'golem_stone', 'shinobi_storm_captain'];
    return ['golem_stone', 'shinobi_crimson', 'frost_knight'];
  }
  if (region === 'frostgate') {
    return ['frost_knight', 'golem_stone', 'shinobi_mist', 'shinobi_storm_captain'];
  }
  if (region === 'vaelkor') {
    return ['cultist_shadow', 'shinobi_shadow_jonin', 'skeleton_crypt', 'golem_stone'];
  }
  if (region === 'ashenford') {
    return ['dead_wraith', 'cultist_shadow', 'shinobi_shadow_jonin', 'shinobi_storm_captain'];
  }
  return ['slime_green', 'wolf_dire', 'shinobi_rogue'];
}
