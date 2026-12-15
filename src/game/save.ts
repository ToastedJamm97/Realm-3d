import { SKILLS, TOWNS } from './data';
import { canUseSkillForPath } from './engine';
import { PlayerState, SaveSlotSummary } from './types';

const SLOT_PREFIX = 'realms_rpg_save_v1_slot_';
const AUTO_KEY = 'realms_rpg_save_v1_auto';

export function saveToSlot(slotIndex: number, player: PlayerState): void {
  const payload = {
    savedAt: new Date().toLocaleString(),
    player,
  };
  localStorage.setItem(`${SLOT_PREFIX}${slotIndex}`, JSON.stringify(payload));
}

export function saveAuto(player: PlayerState): void {
  try {
    const payload = {
      savedAt: new Date().toLocaleString(),
      player,
    };
    localStorage.setItem(AUTO_KEY, JSON.stringify(payload));
  } catch {
    // ignore quota errors
  }
}

function migratePlayerSave(p: PlayerState | null): PlayerState | null {
  if (!p) return null;
  const rawPath = p.originPath as string;
  const originPath: 'Light' | 'Dark' =
    rawPath === 'Light'
      ? 'Light'
      : rawPath === 'Balanced' && (p.reputation || 0) >= 15
        ? 'Light'
        : 'Dark';

  const filteredSkills = (p.learnedSkillIds || ['martial_slash']).filter((id) => {
    const sk = SKILLS[id];
    return sk ? canUseSkillForPath(originPath, sk) : false;
  });
  if (originPath === 'Light' && !filteredSkills.includes('light_bolt')) {
    filteredSkills.push('light_bolt');
  }
  if (originPath === 'Dark' && !filteredSkills.includes('shadow_slash')) {
    filteredSkills.push('shadow_slash');
  }
  if (originPath === 'Dark' && !filteredSkills.includes('shadow_berserk_unleash')) {
    filteredSkills.push('shadow_berserk_unleash');
  }

  const base: PlayerState = {
    ...p,
    originPath,
    fury: originPath === 'Light' ? 0 : p.fury || 0,
    learnedSkillIds: filteredSkills,
    completedTrialIds: p.completedTrialIds || [],
    gatheredNodeSteps: p.gatheredNodeSteps || {},
    spokenFieldNpcIds: p.spokenFieldNpcIds || [],
  };

  if ((p.region as string) !== 'overworld' && (p.mapVersion || 1) >= 3) {
    return base;
  }
  const safeTown = TOWNS.find((t) => t.id === p.lastSafeTownId) || TOWNS[0];
  return {
    ...base,
    region: safeTown.region,
    x: safeTown.x,
    y: safeTown.y + 4,
    mapVersion: 3,
  };
}

export function loadAuto(): PlayerState | null {
  try {
    const raw = localStorage.getItem(AUTO_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return migratePlayerSave(parsed?.player || null);
  } catch {
    return null;
  }
}

export function loadFromSlot(slotIndex: number): PlayerState | null {
  try {
    const raw = localStorage.getItem(`${SLOT_PREFIX}${slotIndex}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return migratePlayerSave(parsed?.player || null);
  } catch {
    return null;
  }
}

export function getSaveSlots(): SaveSlotSummary[] {
  return [0, 1, 2].map((slotIndex) => {
    try {
      const raw = localStorage.getItem(`${SLOT_PREFIX}${slotIndex}`);
      if (!raw) return { slotIndex, empty: true };
      const parsed = JSON.parse(raw);
      const p = migratePlayerSave(parsed.player);
      if (!p) return { slotIndex, empty: true };
      const townName =
        TOWNS.find((t) => t.id === p.lastSafeTownId)?.name || 'Wilderness';
      return {
        slotIndex,
        empty: false,
        savedAt: parsed.savedAt,
        name: p.name,
        level: p.level,
        townName,
        reputation: p.reputation,
        beastsCount: p.sealedBeastIds.length,
        player: p,
      };
    } catch {
      return { slotIndex, empty: true };
    }
  });
}

export function hasAnySave(): boolean {
  if (loadAuto()) return true;
  return getSaveSlots().some((s) => !s.empty);
}
