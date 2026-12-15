import {
  CRAFTING_RECIPES,
  ITEMS,
  QUESTS,
  SKILLS,
  TAILED_BEASTS,
  TIER_META,
  TIER_ORDER,
} from './data';
import {
  InventoryItem,
  ItemStats,
  ItemTemplate,
  LootTier,
  PlayerState,
  Skill,
  Town,
} from './types';

let uidCounter = 1;
export function makeUid(prefix = 'item'): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter}`;
}

export function canUseSkillForPath(
  originPath: 'Light' | 'Dark',
  skill: Skill
): boolean {
  if (originPath === 'Light') {
    if (skill.school === 'shadow' || skill.isBerserkUnleash || skill.requiresShadowAffinity) {
      return false;
    }
  } else if (originPath === 'Dark') {
    if (skill.school === 'light') {
      return false;
    }
  }
  return true;
}

export function canLearnTomeForPath(
  originPath: 'Light' | 'Dark',
  item: ItemTemplate
): { ok: boolean; reason?: string } {
  if (item.category !== 'tome' || !item.teachesSkillId) {
    return { ok: false, reason: 'Not a skill tome.' };
  }
  const skill = SKILLS[item.teachesSkillId];
  if (!skill) {
    return { ok: false, reason: 'Skill not found.' };
  }
  if (!canUseSkillForPath(originPath, skill)) {
    return {
      ok: false,
      reason:
        originPath === 'Dark'
          ? `Forbidden Tome: Path of Dark cannot learn Light skill (${skill.name}).`
          : `Forbidden Tome: Path of Light cannot learn Dark skill (${skill.name}).`,
    };
  }
  return { ok: true };
}

export function createNewPlayer(
  name: string,
  originPath: 'Light' | 'Dark'
): PlayerState {
  const starterWeapon: InventoryItem = {
    uid: makeUid('wpn'),
    templateId: 'wpn_bronze_blade',
    temperLevel: 0,
    quantity: 1,
  };
  const starterArmor: InventoryItem = {
    uid: makeUid('arm'),
    templateId: 'arm_bronze_tunic',
    temperLevel: 0,
    quantity: 1,
  };
  const starterPot: InventoryItem = {
    uid: makeUid('pot'),
    templateId: 'pot_health_small',
    temperLevel: 0,
    quantity: 3,
  };
  const starterMana: InventoryItem = {
    uid: makeUid('pot'),
    templateId: 'pot_mana_vial',
    temperLevel: 0,
    quantity: 2,
  };
  const starterTome: InventoryItem = {
    uid: makeUid('tome'),
    templateId: originPath === 'Light' ? 'tome_solar_mend' : 'tome_soul_drain',
    temperLevel: 0,
    quantity: 1,
  };

  const learnedSkillIds =
    originPath === 'Light'
      ? ['martial_slash', 'light_bolt']
      : ['martial_slash', 'shadow_slash', 'shadow_berserk_unleash'];

  return {
    name: name.trim() || 'Wanderer',
    originPath,
    level: 1,
    xp: 0,
    xpToNext: 60,
    hp: 100,
    maxHp: 100,
    mp: 50,
    maxMp: 50,
    fury: 0,
    baseAtk: originPath === 'Dark' ? 14 : 11,
    baseDef: originPath === 'Light' ? 10 : 7,
    baseMag: originPath === 'Light' ? 14 : 12,
    baseSpeed: 10,
    gold: 75,
    reputation: originPath === 'Light' ? 5 : -5,
    region: 'oakhaven',
    x: 92,
    y: 74,
    facing: 'up',
    lastSafeTownId: 'oakhaven',
    equippedWeaponUid: starterWeapon.uid,
    equippedArmorUid: starterArmor.uid,
    equippedAccessoryUid: null,
    equippedRuneUids: [null, null],
    inventory: [starterWeapon, starterArmor, starterPot, starterMana, starterTome],
    learnedSkillIds,
    sealedBeastIds: [],
    activeQuests: [
      {
        questId: 'main_1_road_to_sunspire',
        progress: 0,
        completed: false,
        turnedIn: false,
      },
    ],
    discoveredTownIds: ['oakhaven'],
    openedChestIds: [],
    defeatedBossIds: [],
    moralChoicesMade: [],
    stepsTaken: 0,
    enemiesDefeated: 0,
    mapVersion: 3,
    completedTrialIds: [],
    gatheredNodeSteps: {},
    spokenFieldNpcIds: [],
  };
}

export interface ComputedStats {
  atk: number;
  def: number;
  mag: number;
  maxHp: number;
  maxMp: number;
  crit: number;
  speed: number;
  lifesteal: number;
  lightBonus: number;
  parryBonus: number;
  hasShadowAffinity: boolean;
}

export function getItemEffectiveStats(invItem: InventoryItem): ItemStats {
  const tpl = ITEMS[invItem.templateId];
  if (!tpl || !tpl.stats) return {};
  const t = invItem.temperLevel;
  const mult = 1 + t * 0.14;
  return {
    atk: tpl.stats.atk ? Math.round(tpl.stats.atk * mult) : 0,
    def: tpl.stats.def ? Math.round(tpl.stats.def * mult) : 0,
    mag: tpl.stats.mag ? Math.round(tpl.stats.mag * mult) : 0,
    maxHp: tpl.stats.maxHp ? Math.round(tpl.stats.maxHp * (1 + t * 0.1)) : 0,
    maxMp: tpl.stats.maxMp ? Math.round(tpl.stats.maxMp * (1 + t * 0.1)) : 0,
    crit: tpl.stats.crit || 0,
    speed: tpl.stats.speed || 0,
    lifesteal: tpl.stats.lifesteal || 0,
  };
}

export function getComputedStats(player: PlayerState): ComputedStats {
  let atk = player.baseAtk;
  let def = player.baseDef;
  let mag = player.baseMag;
  let maxHp = player.maxHp;
  let maxMp = player.maxMp;
  let crit = 6;
  let speed = player.baseSpeed;
  let lifesteal = 0;
  let lightBonus = 0;
  let parryBonus = 0;

  const equippedUids = [
    player.equippedWeaponUid,
    player.equippedArmorUid,
    player.equippedAccessoryUid,
    ...player.equippedRuneUids,
  ].filter(Boolean) as string[];

  for (const uid of equippedUids) {
    const inv = player.inventory.find((i) => i.uid === uid);
    if (!inv) continue;
    const s = getItemEffectiveStats(inv);
    atk += s.atk || 0;
    def += s.def || 0;
    mag += s.mag || 0;
    maxHp += s.maxHp || 0;
    maxMp += s.maxMp || 0;
    crit += s.crit || 0;
    speed += s.speed || 0;
    lifesteal += s.lifesteal || 0;

    if (inv.templateId === 'wpn_dawnbreaker') lightBonus += 0.25;
    if (inv.templateId === 'arm_solar_aegis') parryBonus += 0.25;
  }

  // Permanent passive powers from Sealed Tailed Beasts
  for (const beastId of player.sealedBeastIds) {
    const beast = TAILED_BEASTS.find((b) => b.id === beastId);
    if (!beast) continue;
    atk += beast.passiveStats.atk || 0;
    def += beast.passiveStats.def || 0;
    mag += beast.passiveStats.mag || 0;
    maxHp += beast.passiveStats.maxHp || 0;
    maxMp += beast.passiveStats.maxMp || 0;
    crit += beast.passiveStats.crit || 0;
    speed += beast.passiveStats.speed || 0;
    lifesteal += beast.passiveStats.lifesteal || 0;
  }

  const hasShadowAffinity = player.originPath === 'Dark';

  return {
    atk,
    def,
    mag,
    maxHp,
    maxMp,
    crit: Math.min(75, crit),
    speed,
    lifesteal,
    lightBonus,
    parryBonus,
    hasShadowAffinity,
  };
}

export function addItemToInventory(
  player: PlayerState,
  templateId: string,
  qty = 1
): PlayerState {
  const tpl = ITEMS[templateId];
  if (!tpl) return player;

  const nextInv = [...player.inventory];
  if (tpl.stackable) {
    const existingIdx = nextInv.findIndex((i) => i.templateId === templateId);
    if (existingIdx >= 0) {
      nextInv[existingIdx] = {
        ...nextInv[existingIdx],
        quantity: nextInv[existingIdx].quantity + qty,
      };
      return { ...player, inventory: nextInv };
    }
  }

  for (let i = 0; i < (tpl.stackable ? 1 : qty); i++) {
    nextInv.push({
      uid: makeUid(tpl.category),
      templateId,
      temperLevel: 0,
      quantity: tpl.stackable ? qty : 1,
    });
  }
  return { ...player, inventory: nextInv };
}

export function removeItemFromInventory(
  player: PlayerState,
  uid: string,
  qty = 1
): PlayerState {
  let next = { ...player };
  const target = next.inventory.find((i) => i.uid === uid);
  if (!target) return next;

  if (target.quantity > qty) {
    next.inventory = next.inventory.map((i) =>
      i.uid === uid ? { ...i, quantity: i.quantity - qty } : i
    );
  } else {
    next.inventory = next.inventory.filter((i) => i.uid !== uid);
    if (next.equippedWeaponUid === uid) next.equippedWeaponUid = null;
    if (next.equippedArmorUid === uid) next.equippedArmorUid = null;
    if (next.equippedAccessoryUid === uid) next.equippedAccessoryUid = null;
    next.equippedRuneUids = next.equippedRuneUids.map((r) => (r === uid ? null : r));
  }
  return next;
}

export function grantXpAndLevelUp(
  player: PlayerState,
  xpGained: number
): { player: PlayerState; leveledUp: boolean } {
  let next = { ...player, xp: player.xp + xpGained };
  let leveledUp = false;

  while (next.xp >= next.xpToNext) {
    next.xp -= next.xpToNext;
    next.level += 1;
    next.xpToNext = Math.round(next.xpToNext * 1.38 + 25);
    next.baseAtk += 3;
    next.baseDef += 2;
    next.baseMag += 3;
    next.baseSpeed += 1;
    next.maxHp += 18;
    next.maxMp += 8;
    const stats = getComputedStats(next);
    next.hp = stats.maxHp;
    next.mp = stats.maxMp;
    leveledUp = true;
  }

  return { player: next, leveledUp };
}

export function getShopPriceMultiplier(player: PlayerState, town: Town): number {
  const rep = player.reputation;
  if (town.faction === 'Solar') {
    if (rep >= 40) return 0.8;
    if (rep <= -30) return 1.35;
  } else if (town.faction === 'Shadow') {
    if (rep <= -35) return 0.8;
    if (rep >= 40) return 1.35;
  } else {
    if (rep >= 50) return 0.88;
    if (rep <= -50) return 1.25;
  }
  return 1.0;
}

export function canUseLawfulInn(player: PlayerState, town: Town): boolean {
  if (town.faction === 'Solar' && player.reputation <= -55) return false;
  if (town.faction === 'Neutral' && town.kind !== 'Harbor' && player.reputation <= -75) return false;
  return true;
}

export function temperEquipment(
  player: PlayerState,
  uid: string
): { ok: boolean; message: string; player: PlayerState } {
  const inv = player.inventory.find((i) => i.uid === uid);
  if (!inv) return { ok: false, message: 'Item not found.', player };
  const tpl = ITEMS[inv.templateId];
  if (!tpl || !['weapon', 'armor', 'accessory'].includes(tpl.category)) {
    return { ok: false, message: 'Only weapons, armor, and accessories can be tempered.', player };
  }
  if (inv.temperLevel >= 10) {
    return { ok: false, message: 'Already tempered to maximum (+10).', player };
  }
  const cost = Math.round(TIER_META[tpl.tier].temperBaseCost * (1 + inv.temperLevel * 0.45));
  if (player.gold < cost) {
    return { ok: false, message: `Requires ${cost} Gold to temper.`, player };
  }

  const nextInv = player.inventory.map((i) =>
    i.uid === uid ? { ...i, temperLevel: i.temperLevel + 1 } : i
  );
  return {
    ok: true,
    message: `Tempered ${tpl.name} to +${inv.temperLevel + 1}!`,
    player: { ...player, gold: player.gold - cost, inventory: nextInv },
  };
}

export function craftItemByRecipe(
  player: PlayerState,
  recipeId: string
): { ok: boolean; message: string; player: PlayerState } {
  const recipe = CRAFTING_RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { ok: false, message: 'Recipe not found.', player };
  if (player.gold < recipe.goldCost) {
    return { ok: false, message: `Need ${recipe.goldCost} Gold.`, player };
  }
  for (const ing of recipe.ingredients) {
    const owned = player.inventory
      .filter((i) => i.templateId === ing.templateId)
      .reduce((sum, i) => sum + i.quantity, 0);
    if (owned < ing.quantity) {
      return {
        ok: false,
        message: `Missing ${ITEMS[ing.templateId]?.name || ing.templateId}.`,
        player,
      };
    }
  }

  let next: PlayerState = { ...player, gold: player.gold - recipe.goldCost };
  for (const ing of recipe.ingredients) {
    let remaining = ing.quantity;
    for (const item of next.inventory) {
      if (item.templateId === ing.templateId && remaining > 0) {
        const take = Math.min(remaining, item.quantity);
        next = removeItemFromInventory(next, item.uid, take);
        remaining -= take;
      }
    }
  }
  next = addItemToInventory(next, recipe.resultTemplateId, 1);
  return {
    ok: true,
    message: `Forged ${ITEMS[recipe.resultTemplateId]?.name}!`,
    player: next,
  };
}

export function fuseTwoItems(
  player: PlayerState,
  uidA: string,
  uidB: string
): { ok: boolean; message: string; player: PlayerState } {
  if (uidA === uidB) return { ok: false, message: 'Select two distinct items.', player };
  const itemA = player.inventory.find((i) => i.uid === uidA);
  const itemB = player.inventory.find((i) => i.uid === uidB);
  if (!itemA || !itemB) return { ok: false, message: 'Items unavailable.', player };

  const tplA = ITEMS[itemA.templateId];
  const tplB = ITEMS[itemB.templateId];
  if (!tplA || !tplB || tplA.category !== tplB.category) {
    return { ok: false, message: 'Items must belong to the same category (e.g., two weapons or two runes).', player };
  }
  if (!['weapon', 'armor', 'accessory', 'rune'].includes(tplA.category)) {
    return { ok: false, message: 'Only weapons, armor, accessories, and runes can be fused.', player };
  }
  if (tplA.tier === 'God' && tplB.tier === 'God') {
    return { ok: false, message: 'God-tier relics cannot be fused further.', player };
  }

  const tierIdx = Math.max(TIER_ORDER.indexOf(tplA.tier), TIER_ORDER.indexOf(tplB.tier));
  const targetTier: LootTier = TIER_ORDER[Math.min(TIER_ORDER.length - 1, tierIdx + 1)];
  const fusionCost = Math.round(TIER_META[targetTier].temperBaseCost * 1.6);

  if (player.gold < fusionCost) {
    return { ok: false, message: `Fusion requires ${fusionCost} Gold.`, player };
  }

  const candidates = Object.values(ITEMS).filter(
    (it) => it.category === tplA.category && it.tier === targetTier
  );
  const fallbackCandidates = Object.values(ITEMS).filter(
    (it) => it.category === tplA.category && TIER_ORDER.indexOf(it.tier) >= tierIdx
  );
  const pool = candidates.length > 0 ? candidates : fallbackCandidates;
  if (pool.length === 0) {
    return { ok: false, message: 'No higher fusion vessel exists for this category.', player };
  }

  const chosen = pool[Math.floor(Math.random() * pool.length)];
  let next = removeItemFromInventory(player, uidA, 1);
  next = removeItemFromInventory(next, uidB, 1);
  next = { ...next, gold: next.gold - fusionCost };
  next = addItemToInventory(next, chosen.id, 1);

  return {
    ok: true,
    message: `Fusion succeeded! Created [${chosen.tier}] ${chosen.name}!`,
    player: next,
  };
}

export function updateQuestProgress(
  player: PlayerState,
  eventType: 'kill' | 'visit' | 'beast' | 'boss' | 'trial' | 'gather',
  targetId: string
): PlayerState {
  const nextQuests = player.activeQuests.map((aq) => {
    if (aq.completed || aq.turnedIn) return aq;
    const q = QUESTS[aq.questId];
    if (!q) return aq;

    const matches =
      q.objective.type === eventType &&
      (q.objective.targetId === targetId ||
        q.objective.targetId === 'any_beast' ||
        q.objective.targetId === 'any_trial' ||
        q.objective.targetId === 'any_ore');

    if (!matches) return aq;

    const newProg =
      eventType === 'beast' && q.objective.targetId === 'any_beast'
        ? player.sealedBeastIds.length
        : Math.min(q.objective.required, aq.progress + 1);

    return {
      ...aq,
      progress: newProg,
      completed: newProg >= q.objective.required,
    };
  });

  return { ...player, activeQuests: nextQuests };
}

export function turnInQuest(
  player: PlayerState,
  questId: string
): { ok: boolean; player: PlayerState; message: string } {
  const q = QUESTS[questId];
  const aq = player.activeQuests.find((a) => a.questId === questId);
  if (!q || !aq || !aq.completed || aq.turnedIn) {
    return { ok: false, player, message: 'Quest not ready to turn in.' };
  }

  let next: PlayerState = {
    ...player,
    gold: player.gold + q.rewardGold,
    reputation: Math.max(-100, Math.min(100, player.reputation + q.rewardRep)),
    activeQuests: player.activeQuests.map((a) =>
      a.questId === questId ? { ...a, turnedIn: true } : a
    ),
  };

  if (q.rewardItemId) {
    next = addItemToInventory(next, q.rewardItemId, 1);
  }
  const xpRes = grantXpAndLevelUp(next, q.rewardXp);
  next = xpRes.player;

  return {
    ok: true,
    player: next,
    message: `Completed "${q.title}" (+${q.rewardGold}G, +${q.rewardXp} XP${xpRes.leveledUp ? ', LEVEL UP!' : ''})`,
  };
}
