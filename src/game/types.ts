export type GameScreen =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'TOWN'
  | 'VICTORY'
  | 'GAME_OVER';

export interface EngagedTargetHud {
  uid: string;
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  isBoss: boolean;
  isTailedBeast: boolean;
  state: 'patrol' | 'chase' | 'windup' | 'recover' | 'stunned';
  intent: EnemyIntent;
}

export type CombatCommand =
  | { type: 'attack'; seq: number }
  | { type: 'dodge'; charge: number; seq: number }
  | { type: 'skill'; skillId: string; seq: number }
  | { type: 'potion'; uid: string; seq: number }
  | {
      type: 'spawn_trial';
      trialId: string;
      enemies: { templateId: string; count: number }[];
      x: number;
      y: number;
      seq: number;
    };

export type Direction = 'up' | 'down' | 'left' | 'right';

export type RegionId =
  | 'oakhaven'
  | 'millbrook'
  | 'sunspire'
  | 'amberfield'
  | 'port_brine'
  | 'ironhold'
  | 'frostgate'
  | 'thornwick'
  | 'vaelkor'
  | 'ashenford'
  | 'sunken_crypt'
  | 'frost_cavern'
  | 'obsidian_vault'
  | 'dead_realm';

export type LootTier =
  | 'Bronze'
  | 'Iron'
  | 'Steel'
  | 'Mythril'
  | 'Legendary'
  | 'God';

export type ItemCategory =
  | 'weapon'
  | 'armor'
  | 'accessory'
  | 'rune'
  | 'tome'
  | 'potion'
  | 'material';

export type MagicSchool = 'martial' | 'light' | 'shadow' | 'beast';

export type FactionId = 'Solar' | 'Iron' | 'Shadow' | 'Neutral' | 'Dead';

export interface ItemStats {
  atk?: number;
  def?: number;
  mag?: number;
  maxHp?: number;
  maxMp?: number;
  crit?: number; // percentage 0-100
  speed?: number;
  lifesteal?: number;
}

export interface ItemTemplate {
  id: string;
  name: string;
  category: ItemCategory;
  tier: LootTier;
  description: string;
  value: number;
  stats?: ItemStats;
  legendaryEffect?: string;
  teachesSkillId?: string;
  healHp?: number;
  healMp?: number;
  gainFury?: number;
  runeElement?: 'Ember' | 'Frost' | 'Radiant' | 'Shadow' | 'Titan' | 'Soul';
  stackable?: boolean;
}

export interface InventoryItem {
  uid: string;
  templateId: string;
  temperLevel: number; // 0..10
  quantity: number;
}

export interface Skill {
  id: string;
  name: string;
  school: MagicSchool;
  description: string;
  manaCost: number;
  furyCost?: number;
  furyGain?: number;
  powerMultiplier: number; // relative to ATK or MAG
  healAmount?: number;
  shieldTurns?: number;
  stunChance?: number;
  lifestealRatio?: number;
  ignoresDefense?: boolean;
  reputationShift?: number;
  requiresShadowAffinity?: boolean;
  isBerserkUnleash?: boolean;
}

export interface TailedBeast {
  id: string;
  tails: number; // 1..8
  name: string;
  title: string;
  element: string;
  region: RegionId;
  x: number;
  y: number;
  color: string;
  accentColor: string;
  lore: string;
  passiveBonusText: string;
  passiveStats: ItemStats;
  grantedSkillId: string;
  enemyTemplateId: string;
}

export interface TownNPC {
  id: string;
  name: string;
  role: string;
  heroGreeting: string;
  neutralGreeting: string;
  villainGreeting: string;
  questId?: string;
  moralChoice?: {
    prompt: string;
    heroOptionLabel: string;
    heroRepDelta: number;
    heroGoldDelta?: number;
    heroResult: string;
    villainOptionLabel: string;
    villainRepDelta: number;
    villainGoldDelta?: number;
    villainResult: string;
  };
}

export interface Town {
  id: string;
  name: string;
  kind: 'Capital' | 'Town' | 'Road Village' | 'Fortress' | 'Harbor';
  faction: FactionId;
  region: RegionId;
  x: number;
  y: number;
  description: string;
  innName: string;
  innBaseCost: number;
  shopItemIds: string[];
  blackMarketItemIds?: string[];
  bountyIds: string[];
  npcs: TownNPC[];
}

export interface QuestObjective {
  type: 'kill' | 'visit' | 'beast' | 'boss' | 'collect' | 'trial' | 'gather';
  targetId: string;
  targetName: string;
  required: number;
}

export interface Quest {
  id: string;
  title: string;
  giverTownId: string;
  isMain?: boolean;
  isBounty?: boolean;
  description: string;
  objective: QuestObjective;
  rewardGold: number;
  rewardXp: number;
  rewardRep: number;
  rewardItemId?: string;
}

export interface ActiveQuestState {
  questId: string;
  progress: number;
  completed: boolean;
  turnedIn: boolean;
}

export type EnemyIntent =
  | 'normal_attack'
  | 'heavy_strike'
  | 'dark_spell'
  | 'guard_stance';

export interface EnemyTemplate {
  id: string;
  name: string;
  level: number;
  maxHp: number;
  atk: number;
  def: number;
  speed: number;
  xpReward: number;
  goldReward: number;
  repOnSpare?: number;
  repOnKill?: number;
  isBoss?: boolean;
  isTailedBeast?: boolean;
  tailedBeastId?: string;
  isBountyHunter?: boolean;
  biomeTag: string;
  spriteKind:
    | 'slime'
    | 'wolf'
    | 'bandit'
    | 'shinobi'
    | 'knight'
    | 'skeleton'
    | 'golem'
    | 'cultist'
    | 'assassin'
    | 'marshal'
    | 'beast'
    | 'sovereign';
  primaryColor: string;
  accentColor: string;
  lootTable: { templateId: string; chance: number }[];
}

export interface Portal {
  id: string;
  label: string;
  fromRegion: RegionId;
  fromX: number;
  fromY: number;
  toRegion: RegionId;
  toX: number;
  toY: number;
  minLevelWarning?: number;
  isPathway?: boolean;
}

export interface WorldEntity {
  id: string;
  region: RegionId;
  x: number;
  y: number;
  kind:
    | 'enemy'
    | 'boss'
    | 'beast'
    | 'chest'
    | 'shrine'
    | 'ore_vein'
    | 'campfire'
    | 'trial_obelisk'
    | 'field_npc';
  enemyTemplateId?: string;
  beastId?: string;
  chestLootIds?: string[];
  chestGold?: number;
  gatherItems?: { templateId: string; quantity: number }[];
  gatherGold?: number;
  gatherXp?: number;
  oreKind?: 'iron' | 'mythril' | 'beast' | 'soul';
  trialEnemies?: { templateId: string; count: number }[];
  trialRewardGold?: number;
  trialRewardXp?: number;
  trialRewardItemId?: string;
  trialMinLevel?: number;
  fieldNpcData?: {
    name: string;
    role: string;
    greeting: string;
    giftGold?: number;
    giftItemId?: string;
    questId?: string;
    moralChoice?: TownNPC['moralChoice'];
  };
  respawnSteps?: number;
  label: string;
}

export interface CraftingRecipe {
  id: string;
  resultTemplateId: string;
  ingredients: { templateId: string; quantity: number }[];
  goldCost: number;
}

export interface PlayerState {
  name: string;
  originPath: 'Light' | 'Dark';
  level: number;
  xp: number;
  xpToNext: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  fury: number; // 0..100 Berserker Fury meter
  baseAtk: number;
  baseDef: number;
  baseMag: number;
  baseSpeed: number;
  gold: number;
  reputation: number; // -100 Villain .. +100 Hero
  region: RegionId;
  x: number;
  y: number;
  facing: Direction;
  lastSafeTownId: string;
  equippedWeaponUid: string | null;
  equippedArmorUid: string | null;
  equippedAccessoryUid: string | null;
  equippedRuneUids: (string | null)[];
  inventory: InventoryItem[];
  learnedSkillIds: string[];
  sealedBeastIds: string[];
  activeQuests: ActiveQuestState[];
  discoveredTownIds: string[];
  openedChestIds: string[];
  defeatedBossIds: string[];
  moralChoicesMade: string[];
  stepsTaken: number;
  enemiesDefeated: number;
  mapVersion?: number;
  completedTrialIds?: string[];
  gatheredNodeSteps?: Record<string, number>;
  spokenFieldNpcIds?: string[];
  endingAchieved?: 'Hero' | 'Villain' | 'Wanderer';
}

export interface SaveSlotSummary {
  slotIndex: number;
  empty: boolean;
  savedAt?: string;
  name?: string;
  level?: number;
  townName?: string;
  reputation?: number;
  beastsCount?: number;
  player?: PlayerState;
}
