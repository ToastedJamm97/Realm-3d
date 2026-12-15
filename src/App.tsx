import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Backpack,
  Flame,
  FlaskConical,
  Gamepad2,
  Hand,
  Map as MapIcon,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { TitleScreen } from './components/TitleScreen';
import { TownModal } from './components/TownModal';
import { CharacterModal } from './components/CharacterModal';
import { WorldMapModal } from './components/WorldMapModal';
import { EndingModal } from './components/EndingModal';
import { InputVectorRef, World3DView } from './components/World3DView';
import { VirtualThumbstick } from './components/VirtualThumbstick';
import {
  ITEMS,
  PORTALS,
  SKILLS,
  STATIC_WORLD_ENTITIES,
  TAILED_BEASTS,
  TOWNS,
  getReputationTitle,
} from './game/data';
import {
  addItemToInventory,
  canUseSkillForPath,
  createNewPlayer,
  getComputedStats,
  grantXpAndLevelUp,
  updateQuestProgress,
} from './game/engine';
import { saveAuto } from './game/save';
import { soundEngine } from './game/audio';
import {
  CombatCommand,
  Direction,
  EnemyTemplate,
  EngagedTargetHud,
  GameScreen,
  PlayerState,
  Town,
  WorldEntity,
} from './game/types';
import {
  REGION_INFO,
  getPortalAt,
  getTownAt,
  getWorldMap,
} from './game/world';

const ORE_RESPAWN_STEPS = 90;

export default function App() {
  const [screen, setScreen] = useState<GameScreen>('TITLE_MENU');
  const [player, setPlayer] = useState<PlayerState>(() => createNewPlayer('Danzo', 'Dark'));
  const [activeTown, setActiveTown] = useState<Town | null>(null);
  const [charModalTab, setCharModalTab] = useState<
    'gear' | 'bag' | 'quests' | 'beasts' | 'save' | null
  >(null);
  const [showMap, setShowMap] = useState(false);
  const [muted, setMuted] = useState(false);
  const [toast, setToast] = useState<string>(
    'Roam freely and fight enemies live in 3D · Drag to orbit · Walk north into Oakhaven.'
  );
  const [engagedTarget, setEngagedTarget] = useState<EngagedTargetHud | null>(null);
  const [pendingMoralEnemy, setPendingMoralEnemy] = useState<EnemyTemplate | null>(null);
  const [activeFieldNpc, setActiveFieldNpc] = useState<WorldEntity | null>(null);
  const [showSkillDrawer, setShowSkillDrawer] = useState(false);
  const [guardingUi, setGuardingUi] = useState(false);
  const [voidChargeUi, setVoidChargeUi] = useState<{ active: boolean; pct: number }>({
    active: false,
    pct: 0,
  });
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 1024 || 'ontouchstart' in window;
  });

  const inputRef = useRef<InputVectorRef>({ x: 0, y: 0 });
  const guardActiveRef = useRef<boolean>(false);
  const voidChargeRef = useRef<{ active: boolean; ratio: number }>({
    active: false,
    ratio: 0,
  });
  const voidChargeStartRef = useRef<number | null>(null);
  const voidChargePointerIdRef = useRef<number | null>(null);
  const commandRef = useRef<CombatCommand | null>(null);
  const cmdSeqRef = useRef<number>(1);
  const keysHeldRef = useRef<Record<string, boolean>>({});
  const touchDirRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const playerRef = useRef(player);
  playerRef.current = player;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  const updatePlayerAndSave = useCallback((next: PlayerState) => {
    playerRef.current = next;
    setPlayer(next);
    saveAuto(next);
  }, []);

  const dispatchCommand = useCallback((build: (seq: number) => CombatCommand) => {
    soundEngine.unlock();
    cmdSeqRef.current += 1;
    commandRef.current = build(cmdSeqRef.current);
  }, []);

  const setGuardHeld = useCallback((active: boolean) => {
    if (active) soundEngine.unlock();
    guardActiveRef.current = active;
    setGuardingUi(active);
  }, []);

  const startVoidCharge = useCallback(() => {
    if (voidChargeStartRef.current !== null) return;
    soundEngine.unlock();
    voidChargeStartRef.current = performance.now();
    voidChargeRef.current = { active: true, ratio: 0 };
    setVoidChargeUi({ active: true, pct: 0 });
  }, []);

  const releaseVoidCharge = useCallback(() => {
    const start = voidChargeStartRef.current;
    if (start === null) return;
    const elapsed = performance.now() - start;
    const ratio = Math.max(0, Math.min(1, elapsed / 900));
    voidChargeStartRef.current = null;
    voidChargePointerIdRef.current = null;
    voidChargeRef.current = { active: false, ratio: 0 };
    setVoidChargeUi({ active: false, pct: 0 });
    dispatchCommand((seq) => ({ type: 'dodge', charge: ratio, seq }));
  }, [dispatchCommand]);

  const cancelVoidCharge = useCallback(() => {
    voidChargeStartRef.current = null;
    voidChargePointerIdRef.current = null;
    voidChargeRef.current = { active: false, ratio: 0 };
    setVoidChargeUi({ active: false, pct: 0 });
  }, []);

  useEffect(() => {
    if (!voidChargeUi.active) return;
    let raf = 0;
    const updateLoop = () => {
      const start = voidChargeStartRef.current;
      if (start === null) return;
      const ratio = Math.max(0, Math.min(1, (performance.now() - start) / 900));
      voidChargeRef.current.ratio = ratio;
      const pct = Math.round(ratio * 100);
      setVoidChargeUi((prev) => (prev.pct === pct ? prev : { active: true, pct }));
      raf = requestAnimationFrame(updateLoop);
    };
    raf = requestAnimationFrame(updateLoop);

    const onGlobalPointerRelease = (e: PointerEvent) => {
      if (
        voidChargePointerIdRef.current !== null &&
        e.pointerId === voidChargePointerIdRef.current
      ) {
        releaseVoidCharge();
      }
    };
    window.addEventListener('pointerup', onGlobalPointerRelease);
    window.addEventListener('pointercancel', onGlobalPointerRelease);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointerup', onGlobalPointerRelease);
      window.removeEventListener('pointercancel', onGlobalPointerRelease);
    };
  }, [voidChargeUi.active, releaseVoidCharge]);

  const recomputeInputVector = useCallback(() => {
    const k = keysHeldRef.current;
    let kx = 0;
    let ky = 0;
    if (k['w'] || k['arrowup']) ky -= 1;
    if (k['s'] || k['arrowdown']) ky += 1;
    if (k['a'] || k['arrowleft']) kx -= 1;
    if (k['d'] || k['arrowright']) kx += 1;

    const tx = touchDirRef.current.x;
    const ty = touchDirRef.current.y;
    const vx = Math.abs(tx) > 0.05 ? tx : kx;
    const vy = Math.abs(ty) > 0.05 ? ty : ky;
    inputRef.current.x = vx;
    inputRef.current.y = vy;
  }, []);

  // Music context management
  useEffect(() => {
    if (screen === 'TITLE_MENU') {
      soundEngine.playMusic('title');
    } else if (screen === 'TOWN') {
      soundEngine.playMusic('town');
    } else if (screen === 'PLAYING') {
      if (engagedTarget && (engagedTarget.isBoss || engagedTarget.isTailedBeast)) {
        soundEngine.playMusic('boss');
      } else {
        const theme = REGION_INFO[player.region].musicTheme;
        soundEngine.playMusic(theme);
      }
    }
  }, [screen, player.region, engagedTarget?.isBoss, engagedTarget?.isTailedBeast]);

  // Nearby interactable detection (towns, portals, chests, shrines, ore veins, campfires, trials, field NPCs)
  const nearbyContext = useMemo(() => {
    const town = getTownAt(player.region, player.x, player.y);
    if (town) {
      return { kind: 'town' as const, label: `Enter ${town.name}`, town };
    }
    const portal = getPortalAt(player.region, player.x, player.y);
    if (portal) {
      return { kind: 'portal' as const, label: portal.label, portal };
    }
    const entity = STATIC_WORLD_ENTITIES.find((e) => {
      if (e.region !== player.region) return false;
      if (e.kind === 'boss' || e.kind === 'beast' || e.kind === 'enemy') return false;
      if (e.kind === 'chest' && player.openedChestIds.includes(e.id)) return false;
      return Math.abs(e.x - player.x) <= 1 && Math.abs(e.y - player.y) <= 1;
    });
    if (entity) {
      let label = entity.label;
      if (entity.kind === 'ore_vein') {
        const lastStep = player.gatheredNodeSteps?.[entity.id];
        const cooldown = lastStep !== undefined ? Math.max(0, ORE_RESPAWN_STEPS - (player.stepsTaken - lastStep)) : 0;
        label = cooldown > 0 ? `${entity.label} (${cooldown} steps)` : `Mine ${entity.label}`;
      } else if (entity.kind === 'campfire') {
        label = `Rest at ${entity.label}`;
      } else if (entity.kind === 'trial_obelisk') {
        label = `Start ${entity.label}`;
      } else if (entity.kind === 'field_npc') {
        label = `Talk to ${entity.label}`;
      }
      return { kind: 'entity' as const, label, entity };
    }
    return null;
  }, [
    player.region,
    player.x,
    player.y,
    player.openedChestIds,
    player.gatheredNodeSteps,
    player.stepsTaken,
  ]);

  const handleInteract = useCallback(() => {
    soundEngine.unlock();
    if (screen !== 'PLAYING' || charModalTab || showMap || activeFieldNpc) return;
    if (!nearbyContext) {
      showToast('Approach a town, portal, chest, shrine, campfire, ore vein, trial, or traveler.');
      return;
    }

    if (nearbyContext.kind === 'town') {
      const town = nearbyContext.town;
      let next = playerRef.current;
      if (!next.discoveredTownIds.includes(town.id)) {
        next = {
          ...next,
          discoveredTownIds: [...next.discoveredTownIds, town.id],
        };
      }
      next = updateQuestProgress(next, 'visit', town.id);
      updatePlayerAndSave(next);
      setGuardHeld(false);
      setShowSkillDrawer(false);
      setActiveTown(town);
      setScreen('TOWN');
      return;
    }

    if (nearbyContext.kind === 'portal') {
      const p = nearbyContext.portal;
      soundEngine.sfx('portal');
      const next: PlayerState = {
        ...playerRef.current,
        region: p.toRegion,
        x: p.toX,
        y: p.toY,
      };
      updatePlayerAndSave(next);
      showToast(`Entered ${REGION_INFO[p.toRegion].name}.`);
      return;
    }

    if (nearbyContext.kind === 'entity') {
      const ent = nearbyContext.entity;
      if (ent.kind === 'chest') {
        if (playerRef.current.openedChestIds.includes(ent.id)) {
          showToast('This treasure chest is already empty.');
          return;
        }
        soundEngine.sfx('coin');
        let next: PlayerState = {
          ...playerRef.current,
          gold: playerRef.current.gold + (ent.chestGold || 0),
          openedChestIds: [...playerRef.current.openedChestIds, ent.id],
        };
        const names: string[] = [];
        for (const itemId of ent.chestLootIds || []) {
          next = addItemToInventory(next, itemId, 1);
          names.push(ITEMS[itemId]?.name || itemId);
        }
        updatePlayerAndSave(next);
        showToast(
          `Opened ${ent.label}: +${ent.chestGold || 0}G${names.length ? `, ${names.join(', ')}` : ''}`
        );
      } else if (ent.kind === 'shrine') {
        soundEngine.sfx('light');
        const cStats = getComputedStats(playerRef.current);
        const next: PlayerState = {
          ...playerRef.current,
          hp: cStats.maxHp,
          mp: cStats.maxMp,
        };
        updatePlayerAndSave(next);
        showToast(`${ent.label} restores your HP & Mana completely!`);
      } else if (ent.kind === 'ore_vein') {
        const curr = playerRef.current;
        const lastStep = curr.gatheredNodeSteps?.[ent.id];
        if (lastStep !== undefined && curr.stepsTaken - lastStep < ORE_RESPAWN_STEPS) {
          const left = ORE_RESPAWN_STEPS - (curr.stepsTaken - lastStep);
          showToast(`${ent.label} is depleted. Regenerates in ${left} steps.`);
          return;
        }
        soundEngine.sfx('coin');
        let next: PlayerState = {
          ...curr,
          gold: curr.gold + (ent.gatherGold || 0),
          gatheredNodeSteps: {
            ...(curr.gatheredNodeSteps || {}),
            [ent.id]: curr.stepsTaken,
          },
        };
        const foundNames: string[] = [];
        for (const gi of ent.gatherItems || []) {
          next = addItemToInventory(next, gi.templateId, gi.quantity);
          foundNames.push(`${gi.quantity}x ${ITEMS[gi.templateId]?.name || gi.templateId}`);
        }
        next = updateQuestProgress(next, 'gather', ent.id);
        const xpRes = grantXpAndLevelUp(next, ent.gatherXp || 20);
        next = xpRes.player;
        updatePlayerAndSave(next);
        showToast(
          `Mined ${ent.label}: ${foundNames.join(', ')} +${ent.gatherGold || 0}G +${ent.gatherXp || 20} XP${xpRes.leveledUp ? ' · LEVEL UP!' : ''}`
        );
      } else if (ent.kind === 'campfire') {
        soundEngine.sfx('heal');
        const curr = playerRef.current;
        const cStats = getComputedStats(curr);
        const next: PlayerState = {
          ...curr,
          hp: Math.max(curr.hp, Math.round(cStats.maxHp * 0.8)),
          mp: Math.max(curr.mp, Math.round(cStats.maxMp * 0.8)),
        };
        updatePlayerAndSave(next);
        showToast(`Rested at ${ent.label}. Restored vitality & saved progress!`);
      } else if (ent.kind === 'trial_obelisk' && ent.trialEnemies) {
        setGuardHeld(false);
        setShowSkillDrawer(false);
        dispatchCommand((seq) => ({
          type: 'spawn_trial',
          trialId: ent.id,
          enemies: ent.trialEnemies!,
          x: ent.x,
          y: ent.y,
          seq,
        }));
      } else if (ent.kind === 'field_npc' && ent.fieldNpcData) {
        setGuardHeld(false);
        setShowSkillDrawer(false);
        setActiveFieldNpc(ent);
      }
    }
  }, [
    screen,
    charModalTab,
    showMap,
    activeFieldNpc,
    nearbyContext,
    showToast,
    updatePlayerAndSave,
    setGuardHeld,
    dispatchCommand,
  ]);

  const handleStepTile = useCallback(
    (nx: number, ny: number, facing: Direction) => {
      const curr = playerRef.current;
      const world = getWorldMap(curr.region);
      if (nx < 0 || ny < 0 || nx >= world.width || ny >= world.height) return;

      soundEngine.sfx('step');

      let next: PlayerState = {
        ...curr,
        x: nx,
        y: ny,
        facing,
        stepsTaken: curr.stepsTaken + 1,
      };

      const nearTown = getTownAt(next.region, nx, ny);
      if (nearTown && !next.discoveredTownIds.includes(nearTown.id)) {
        next = {
          ...next,
          discoveredTownIds: [...next.discoveredTownIds, nearTown.id],
        };
        next = updateQuestProgress(next, 'visit', nearTown.id);
        showToast(`Discovered ${nearTown.name}! Press E or tap Interact to enter.`);
      }

      const nearPortal = PORTALS.find(
        (p) => p.fromRegion === next.region && p.fromX === nx && p.fromY === ny
      );
      if (nearPortal) {
        showToast(`${nearPortal.label} — Press E or tap Interact to enter.`);
      }

      playerRef.current = next;
      setPlayer(next);
    },
    [showToast]
  );

  const handleApplyPlayerPatch = useCallback((updater: (prev: PlayerState) => PlayerState) => {
    const next = updater(playerRef.current);
    playerRef.current = next;
    setPlayer(next);
  }, []);

  const handleEnemyDefeated = useCallback(
    (
      enemy: EnemyTemplate,
      kind: 'roaming' | 'boss' | 'beast' | 'bounty' | 'trial',
      beastId?: string
    ) => {
      soundEngine.sfx('levelUp');
      const curr = playerRef.current;
      let next: PlayerState = {
        ...curr,
        gold: curr.gold + enemy.goldReward,
        enemiesDefeated: curr.enemiesDefeated + 1,
      };

      const drops: string[] = [];
      for (const drop of enemy.lootTable) {
        if (Math.random() <= drop.chance) {
          next = addItemToInventory(next, drop.templateId, 1);
          drops.push(ITEMS[drop.templateId]?.name || drop.templateId);
        }
      }

      if ((kind === 'boss' || enemy.isBoss) && !next.defeatedBossIds.includes(enemy.id)) {
        next = { ...next, defeatedBossIds: [...next.defeatedBossIds, enemy.id] };
      }

      let sealedBeastName: string | undefined;
      const resolvedBeastId = beastId || enemy.tailedBeastId;
      if ((kind === 'beast' || enemy.isTailedBeast) && resolvedBeastId) {
        const beast = TAILED_BEASTS.find((b) => b.id === resolvedBeastId);
        if (beast && !next.sealedBeastIds.includes(beast.id)) {
          next = {
            ...next,
            sealedBeastIds: [...next.sealedBeastIds, beast.id],
            learnedSkillIds: next.learnedSkillIds.includes(beast.grantedSkillId)
              ? next.learnedSkillIds
              : [...next.learnedSkillIds, beast.grantedSkillId],
          };
          sealedBeastName = beast.name;
        }
        next = updateQuestProgress(next, 'beast', resolvedBeastId);
      }

      next = updateQuestProgress(next, 'kill', enemy.id);
      if (enemy.isBoss) {
        next = updateQuestProgress(next, 'boss', enemy.id);
      }

      const xpRes = grantXpAndLevelUp(next, enemy.xpReward);
      next = xpRes.player;

      updatePlayerAndSave(next);

      if (enemy.repOnSpare !== undefined && enemy.repOnKill !== undefined) {
        setPendingMoralEnemy(enemy);
      }

      if (enemy.id === 'boss_sovereign_malakor') {
        setScreen('VICTORY');
        return;
      }

      const parts = [
        `Defeated ${enemy.name}!`,
        `+${enemy.goldReward}G`,
        `+${enemy.xpReward} XP`,
      ];
      if (sealedBeastName) parts.push(`Sealed ${sealedBeastName}!`);
      if (drops.length > 0) parts.push(`Loot: ${drops.join(', ')}`);
      if (xpRes.leveledUp) parts.push('LEVEL UP!');
      showToast(parts.join(' · '));
    },
    [showToast, updatePlayerAndSave]
  );

  const handleTrialCompleted = useCallback(
    (trialId: string) => {
      const trial = STATIC_WORLD_ENTITIES.find((e) => e.id === trialId);
      if (!trial) return;
      soundEngine.sfx('levelUp');
      const curr = playerRef.current;
      const alreadyCleared = (curr.completedTrialIds || []).includes(trialId);
      const goldBonus = alreadyCleared
        ? Math.round((trial.trialRewardGold || 100) * 0.4)
        : trial.trialRewardGold || 150;
      const xpBonus = alreadyCleared
        ? Math.round((trial.trialRewardXp || 100) * 0.4)
        : trial.trialRewardXp || 140;

      let next: PlayerState = {
        ...curr,
        gold: curr.gold + goldBonus,
        completedTrialIds: alreadyCleared
          ? curr.completedTrialIds || []
          : [...(curr.completedTrialIds || []), trialId],
      };

      let bonusItemText = '';
      if (!alreadyCleared && trial.trialRewardItemId) {
        next = addItemToInventory(next, trial.trialRewardItemId, 1);
        bonusItemText = ` · Reward: ${ITEMS[trial.trialRewardItemId]?.name || trial.trialRewardItemId}`;
      }
      next = updateQuestProgress(next, 'trial', trialId);
      const xpRes = grantXpAndLevelUp(next, xpBonus);
      next = xpRes.player;
      updatePlayerAndSave(next);
      showToast(
        `${trial.label} Cleared! +${goldBonus}G · +${xpBonus} XP${bonusItemText}${xpRes.leveledUp ? ' · LEVEL UP!' : ''}`
      );
    },
    [showToast, updatePlayerAndSave]
  );

  const handlePlayerDefeated = useCallback(() => {
    setGuardHeld(false);
    cancelVoidCharge();
    setShowSkillDrawer(false);
    saveAuto(playerRef.current);
    setScreen('GAME_OVER');
  }, [setGuardHeld, cancelVoidCharge]);

  const handleUseQuickPotion = useCallback(() => {
    const curr = playerRef.current;
    const stats = getComputedStats(curr);
    const potions = curr.inventory.filter(
      (i) => ITEMS[i.templateId]?.category === 'potion' && i.quantity > 0
    );
    if (potions.length === 0) {
      showToast('No potions in your pack!');
      return;
    }

    let picked = potions[0];
    if (curr.hp < stats.maxHp * 0.85) {
      picked =
        potions.find((i) => i.templateId === 'pot_health_great') ||
        potions.find((i) => i.templateId === 'pot_health_small') ||
        potions.find((i) => (ITEMS[i.templateId]?.healHp || 0) > 0) ||
        potions[0];
    } else if (curr.mp < stats.maxMp * 0.65) {
      picked =
        potions.find((i) => (ITEMS[i.templateId]?.healMp || 0) > 0) || potions[0];
    }

    dispatchCommand((seq) => ({ type: 'potion', uid: picked.uid, seq }));
  }, [dispatchCommand, showToast]);

  // Continuous Keyboard bindings for 3D Movement + Real-Time Combat Hotkeys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (screen !== 'PLAYING') return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        soundEngine.unlock();
        keysHeldRef.current[k] = true;
        recomputeInputVector();
      } else if (k === 'e' || k === 'enter') {
        e.preventDefault();
        handleInteract();
      } else if (k === ' ' || k === 'j') {
        if (!charModalTab && !showMap) {
          e.preventDefault();
          dispatchCommand((seq) => ({ type: 'attack', seq }));
        }
      } else if (k === 'k' || k === 'f') {
        if (!charModalTab && !showMap) {
          e.preventDefault();
          setGuardHeld(true);
        }
      } else if (k === 'l' || k === 'shift') {
        if (!charModalTab && !showMap) {
          e.preventDefault();
          if (!e.repeat) {
            startVoidCharge();
          }
        }
      } else if (k === 'h') {
        if (!charModalTab && !showMap) {
          handleUseQuickPotion();
        }
      } else if (['1', '2', '3', '4'].includes(k)) {
        if (!charModalTab && !showMap) {
          const idx = Number(k) - 1;
          const usableIds = playerRef.current.learnedSkillIds.filter((id) => {
            const sk = SKILLS[id];
            return sk && canUseSkillForPath(playerRef.current.originPath, sk);
          });
          const skillId = usableIds[idx];
          if (skillId) {
            dispatchCommand((seq) => ({ type: 'skill', skillId, seq }));
          }
        }
      } else if (k === 'm') {
        setShowMap((v) => !v);
        setCharModalTab(null);
      } else if (k === 'i') {
        setCharModalTab((v) => (v === 'bag' ? null : 'bag'));
        setShowMap(false);
      } else if (k === 'q') {
        setCharModalTab((v) => (v === 'quests' ? null : 'quests'));
        setShowMap(false);
      } else if (k === 'escape') {
        setShowMap(false);
        setCharModalTab(null);
        setShowSkillDrawer(false);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (keysHeldRef.current[k]) {
        keysHeldRef.current[k] = false;
        recomputeInputVector();
      }
      if (k === 'k' || k === 'f') {
        setGuardHeld(false);
      }
      if (k === 'l' || k === 'shift') {
        releaseVoidCharge();
      }
    };

    const onBlur = () => {
      keysHeldRef.current = {};
      touchDirRef.current = { x: 0, y: 0 };
      recomputeInputVector();
      setGuardHeld(false);
      cancelVoidCharge();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    screen,
    charModalTab,
    showMap,
    handleInteract,
    recomputeInputVector,
    dispatchCommand,
    setGuardHeld,
    startVoidCharge,
    releaseVoidCharge,
    cancelVoidCharge,
    handleUseQuickPotion,
  ]);

  const setTouchMove = (x: number, y: number) => {
    soundEngine.unlock();
    touchDirRef.current = { x, y };
    recomputeInputVector();
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  if (screen === 'TITLE_MENU') {
    return (
      <TitleScreen
        onStartNew={(name, path) => {
          soundEngine.unlock();
          const p = createNewPlayer(name, path);
          updatePlayerAndSave(p);
          setEngagedTarget(null);
          setPendingMoralEnemy(null);
          setScreen('PLAYING');
          showToast(
            'Fight live in 3D · Strike (J/Space) · Parry (F/K) · Hold Void Step (L/Shift) to charge distance & lightning!'
          );
        }}
        onLoadPlayer={(loaded) => {
          soundEngine.unlock();
          playerRef.current = loaded;
          setPlayer(loaded);
          setEngagedTarget(null);
          setPendingMoralEnemy(null);
          setScreen('PLAYING');
          showToast(`Welcome back, ${loaded.name}!`);
        }}
        muted={muted}
        onToggleMute={toggleMute}
      />
    );
  }

  const stats = getComputedStats(player);
  const repMeta = getReputationTitle(player.reputation);
  const isModalOpen =
    screen !== 'PLAYING' || Boolean(charModalTab) || showMap || Boolean(activeFieldNpc);

  const hpPct = Math.max(0, Math.min(100, (player.hp / stats.maxHp) * 100));
  const mpPct = Math.max(0, Math.min(100, (player.mp / stats.maxMp) * 100));

  const totalPotions = player.inventory
    .filter((i) => ITEMS[i.templateId]?.category === 'potion')
    .reduce((sum, i) => sum + i.quantity, 0);

  const learnedSkills = player.learnedSkillIds
    .map((id) => SKILLS[id])
    .filter((sk): sk is NonNullable<typeof sk> => Boolean(sk) && canUseSkillForPath(player.originPath, sk));

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#090b10] flex flex-col select-none">
      {/* Compact Top HUD (Solid/RGBA surfaces, zero backdrop-blur over WebGL) */}
      <header className="relative z-20 px-2.5 sm:px-5 py-1.5 sm:py-2 bg-[#0c0f19]/95 border-b border-amber-500/20 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 sm:gap-5 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-sm sm:text-base font-bold text-amber-200 truncate">
                {player.name}
              </span>
              <span className="font-mono-nums text-[11px] sm:text-xs text-stone-300 whitespace-nowrap">
                Lv.{player.level}
              </span>
              <span
                className={`text-[10px] font-semibold whitespace-nowrap ${
                  player.originPath === 'Light' ? 'text-amber-300' : 'text-purple-300'
                }`}
              >
                · {player.originPath}
              </span>
            </div>
            <div className="text-[10px] sm:text-[11px] text-stone-400 truncate">
              {REGION_INFO[player.region].name} ·{' '}
              <span className={repMeta.colorClass}>{repMeta.label}</span>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-4 text-xs font-mono-nums">
            <div>
              <span className="text-emerald-300 font-semibold">HP</span> {player.hp}/{stats.maxHp}
            </div>
            <div>
              <span className="text-sky-300 font-semibold">MP</span> {player.mp}/{stats.maxMp}
            </div>
            {stats.hasShadowAffinity ? (
              <div>
                <span className="text-rose-400 font-semibold">Fury</span> {player.fury}%
              </div>
            ) : (
              player.level >= 2 && (
                <div className="text-amber-300 font-semibold">Halo Lv.{player.level}</div>
              )
            )}
            <div className="text-amber-300 font-semibold">{player.gold}G</div>
            <div className="text-stone-300">Beasts {player.sealedBeastIds.length}/8</div>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            onClick={() => {
              setShowMap(true);
              setCharModalTab(null);
            }}
            aria-label="Open Map"
            className="min-h-[40px] min-w-[40px] px-2 sm:px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <MapIcon className="w-4 h-4 text-amber-300" />
            <span className="hidden md:inline">Map</span>
          </button>
          <button
            onClick={() => {
              setCharModalTab('gear');
              setShowMap(false);
            }}
            aria-label="Hero and Inventory"
            className="min-h-[40px] min-w-[40px] px-2 sm:px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Backpack className="w-4 h-4 text-sky-300" />
            <span className="hidden md:inline">Hero & Pack</span>
          </button>
          <button
            onClick={() => {
              setCharModalTab('quests');
              setShowMap(false);
            }}
            aria-label="Quests"
            className="min-h-[40px] min-w-[40px] px-2 sm:px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ScrollText className="w-4 h-4 text-emerald-300" />
            <span className="hidden md:inline">Quests</span>
          </button>
          <button
            onClick={() => {
              setCharModalTab('beasts');
              setShowMap(false);
            }}
            aria-label="Tailed Beasts"
            className="min-h-[40px] min-w-[40px] px-2 sm:px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-rose-300" />
            <span className="hidden md:inline">Beasts</span>
          </button>
          <button
            onClick={() => setShowTouchControls((v) => !v)}
            title="Toggle On-Screen Thumbstick"
            aria-label="Toggle Touch Controls"
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border cursor-pointer ${
              showTouchControls
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                : 'bg-stone-900 hover:bg-stone-800 border-stone-700 text-stone-200'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
          </button>
          <button
            onClick={toggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-amber-300" />}
          </button>
        </div>
      </header>

      {/* Mobile Lean Visual Vitality Strip */}
      <div className="sm:hidden px-3 py-1.5 bg-[#0b0d14] border-b border-stone-800/80 grid grid-cols-12 items-center gap-2 text-[10px] font-mono-nums">
        <div className="col-span-4 space-y-0.5">
          <div className="flex justify-between text-emerald-300">
            <span>HP</span>
            <span>{player.hp}/{stats.maxHp}</span>
          </div>
          <div className="h-1.5 bg-stone-900 rounded-full overflow-hidden">
            <div className="h-full bg-emerald-500" style={{ width: `${hpPct}%` }} />
          </div>
        </div>
        <div className="col-span-4 space-y-0.5">
          <div className="flex justify-between text-sky-300">
            <span>MP</span>
            <span>{player.mp}/{stats.maxMp}</span>
          </div>
          <div className="h-1.5 bg-stone-900 rounded-full overflow-hidden">
            <div className="h-full bg-sky-500" style={{ width: `${mpPct}%` }} />
          </div>
        </div>
        <div className="col-span-4 flex items-center justify-end gap-2">
          {stats.hasShadowAffinity ? (
            <span className="text-rose-400">F:{player.fury}%</span>
          ) : (
            player.level >= 2 && <span className="text-amber-300">Halo</span>
          )}
          <span className="text-amber-300 font-bold">{player.gold}G</span>
          <span className="text-stone-300">B:{player.sealedBeastIds.length}/8</span>
        </div>
      </div>

      {/* Main 3D Open-World Viewport */}
      <div className="relative flex-1 overflow-hidden">
        <World3DView
          player={player}
          paused={isModalOpen}
          inputRef={inputRef}
          guardActiveRef={guardActiveRef}
          voidChargeRef={voidChargeRef}
          commandRef={commandRef}
          onStepTile={handleStepTile}
          onCombatLog={showToast}
          onTargetChange={setEngagedTarget}
          onApplyPlayerPatch={handleApplyPlayerPatch}
          onEnemyDefeated={handleEnemyDefeated}
          onTrialCompleted={handleTrialCompleted}
          onPlayerDefeated={handlePlayerDefeated}
        />

        {/* Top-center Live Target Bar + Toast Banner */}
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-10 w-[92vw] max-w-md flex flex-col items-center gap-1.5 pointer-events-none">
          {engagedTarget && screen === 'PLAYING' && (
            <div className="w-full px-3.5 py-2 rounded-xl bg-[#0b0d14]/92 border border-rose-500/40 shadow-xl">
              <div className="flex items-center justify-between gap-2 text-xs mb-1">
                <div className="font-display font-bold text-stone-100 truncate">
                  {engagedTarget.isTailedBeast
                    ? `Tailed Beast · ${engagedTarget.name}`
                    : engagedTarget.isBoss
                      ? `Boss · ${engagedTarget.name}`
                      : engagedTarget.name}
                </div>
                <div className="font-mono-nums text-[11px] text-stone-300 shrink-0">
                  Lv.{engagedTarget.level} · {engagedTarget.hp}/{engagedTarget.maxHp}
                </div>
              </div>
              <div className="h-2 bg-stone-900 rounded-full overflow-hidden border border-stone-800">
                <div
                  className={`h-full transition-all duration-100 ${
                    engagedTarget.isBoss || engagedTarget.isTailedBeast
                      ? 'bg-gradient-to-r from-rose-600 to-amber-500'
                      : 'bg-rose-500'
                  }`}
                  style={{
                    width: `${Math.max(0, Math.min(100, (engagedTarget.hp / engagedTarget.maxHp) * 100))}%`,
                  }}
                />
              </div>
              {engagedTarget.state === 'windup' && (
                <div className="mt-1 text-[11px] font-bold text-amber-300 text-center">
                  {engagedTarget.intent === 'heavy_strike'
                    ? 'WINDING UP HEAVY STRIKE — PARRY OR VOID STEP!'
                    : engagedTarget.intent === 'dark_spell'
                      ? 'CASTING DARK SPELL — VOID STEP OR GUARD!'
                      : 'INCOMING STRIKE — PARRY OR BLOCK!'}
                </div>
              )}
              {engagedTarget.state === 'stunned' && (
                <div className="mt-1 text-[11px] font-bold text-sky-300 text-center">
                  STUNNED — STRIKE FREELY!
                </div>
              )}
            </div>
          )}

          <div className="px-3.5 py-1.5 rounded-lg bg-[#0b0d14]/88 border border-amber-500/25 text-[11px] sm:text-xs text-stone-200 text-center shadow-lg max-w-full">
            {toast}
          </div>
        </div>

        {/* Non-blocking Bounty Hunter Spare/Execute Choice */}
        {pendingMoralEnemy && screen === 'PLAYING' && (
          <div className="absolute top-28 left-1/2 -translate-x-1/2 z-20 w-[90vw] max-w-sm p-3.5 rounded-xl bg-[#0c0f19]/95 border border-amber-500/45 shadow-2xl">
            <div className="font-display text-sm font-bold text-amber-200 mb-1">
              {pendingMoralEnemy.name} Yielded
            </div>
            <p className="text-xs text-stone-300 mb-3">
              Spare the fallen hunter for Hero renown, or execute them for Villain infamy.
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  const delta = pendingMoralEnemy.repOnSpare || 8;
                  const next: PlayerState = {
                    ...playerRef.current,
                    reputation: Math.max(-100, Math.min(100, playerRef.current.reputation + delta)),
                  };
                  updatePlayerAndSave(next);
                  setPendingMoralEnemy(null);
                  showToast(`Spared ${pendingMoralEnemy.name} (+${delta} Hero Rep).`);
                }}
                className="flex-1 min-h-[42px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs cursor-pointer"
              >
                Spare (+{pendingMoralEnemy.repOnSpare} Rep)
              </button>
              <button
                onClick={() => {
                  const delta = pendingMoralEnemy.repOnKill || -8;
                  const next: PlayerState = {
                    ...playerRef.current,
                    reputation: Math.max(-100, Math.min(100, playerRef.current.reputation + delta)),
                  };
                  updatePlayerAndSave(next);
                  setPendingMoralEnemy(null);
                  showToast(`Executed ${pendingMoralEnemy.name} (${delta} Villain Rep).`);
                }}
                className="flex-1 min-h-[42px] px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-semibold text-xs cursor-pointer"
              >
                Execute ({pendingMoralEnemy.repOnKill} Rep)
              </button>
            </div>
          </div>
        )}

        {/* Left Analog Thumbstick on Touch / Mobile */}
        {showTouchControls && screen === 'PLAYING' && (
          <div className="absolute bottom-5 left-4 z-20">
            <VirtualThumbstick onChange={setTouchMove} />
          </div>
        )}

        {/* Expandable Quick-Skill Bar */}
        {showSkillDrawer && screen === 'PLAYING' && (
          <div className="absolute bottom-44 right-3 sm:right-5 z-20 w-[260px] sm:w-[300px] max-h-[44vh] overflow-y-auto p-2.5 rounded-xl bg-[#0b0d14]/95 border border-purple-500/40 shadow-2xl space-y-1.5">
            <div className="flex items-center justify-between px-1 pb-1 border-b border-stone-800 text-[11px] text-stone-400">
              <span className="font-semibold text-purple-200">Active Skills & Arts</span>
              <button
                onClick={() => setShowSkillDrawer(false)}
                className="text-stone-400 hover:text-stone-100 px-1.5 py-0.5 cursor-pointer"
              >
                Close
              </button>
            </div>
            {learnedSkills.map((sk, idx) => {
              const canMp = player.mp >= sk.manaCost;
              const canFury = !sk.furyCost || player.fury >= sk.furyCost;
              const usable = canMp && canFury;
              const isFuryReady = Boolean(sk.isBerserkUnleash && player.fury >= 100);
              return (
                <button
                  key={sk.id}
                  disabled={!usable}
                  onClick={() => {
                    dispatchCommand((seq) => ({ type: 'skill', skillId: sk.id, seq }));
                    setShowSkillDrawer(false);
                  }}
                  className={`w-full min-h-[44px] px-2.5 py-1.5 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    isFuryReady
                      ? 'bg-gradient-to-r from-rose-900/90 to-amber-900/80 border-amber-400 text-amber-100'
                      : sk.school === 'light'
                        ? 'bg-amber-950/50 hover:bg-amber-900/60 border-amber-500/35 text-amber-100'
                        : sk.school === 'shadow'
                          ? 'bg-purple-950/50 hover:bg-purple-900/60 border-purple-500/35 text-purple-100'
                          : sk.school === 'beast'
                            ? 'bg-emerald-950/50 hover:bg-emerald-900/60 border-emerald-500/35 text-emerald-100'
                            : 'bg-stone-900 hover:bg-stone-800 border-stone-700 text-stone-100'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">
                      {idx < 4 ? `[${idx + 1}] ` : ''}
                      {sk.name}
                    </div>
                    <div className="text-[10px] text-stone-400 truncate">{sk.description}</div>
                  </div>
                  <div className="font-mono-nums text-[10px] font-semibold shrink-0 text-right">
                    {sk.furyCost ? (
                      <span className="text-rose-300">{sk.furyCost} Fury</span>
                    ) : (
                      <span className="text-sky-300">{sk.manaCost} MP</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Right-Hand Ergonomic Real-Time Combat Cluster + Contextual Interact */}
        {screen === 'PLAYING' && (
          <div className="absolute bottom-4 right-3 sm:right-5 z-20 flex flex-col items-end gap-2">
            {/* Contextual Interact Button */}
            {nearbyContext && (
              <button
                onClick={handleInteract}
                className="min-h-[46px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold text-xs shadow-xl ring-2 ring-amber-200/80 flex items-center gap-1.5 cursor-pointer active:scale-95"
              >
                <Hand className="w-4 h-4" />
                <span>{nearbyContext.label}</span>
                <span className="hidden sm:inline opacity-75">(E)</span>
              </button>
            )}

            {/* Secondary Row: Potion + Skills + Void Step */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                onClick={handleUseQuickPotion}
                disabled={totalPotions === 0}
                title="Quick Potion (H)"
                className="min-h-[48px] min-w-[56px] px-2.5 rounded-xl bg-[#0e121e]/92 hover:bg-stone-800 border border-emerald-500/45 text-emerald-200 text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-95 disabled:opacity-40"
              >
                <FlaskConical className="w-4 h-4" />
                <span>
                  Pot ({totalPotions})
                </span>
              </button>

              <button
                onClick={() => setShowSkillDrawer((v) => !v)}
                title="Combat Skills & Fury"
                className={`min-h-[48px] min-w-[60px] px-2.5 rounded-xl border text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-95 ${
                  player.fury >= 100 && stats.hasShadowAffinity
                    ? 'bg-rose-800/95 border-amber-400 text-amber-100'
                    : showSkillDrawer
                      ? 'bg-purple-600 border-purple-300 text-white'
                      : 'bg-[#0e121e]/92 hover:bg-stone-800 border-purple-500/45 text-purple-200'
                }`}
              >
                <Flame className="w-4 h-4" />
                <span>{player.fury >= 100 && stats.hasShadowAffinity ? 'FURY!' : 'Skills'}</span>
              </button>

              <button
                onPointerDown={(e) => {
                  e.preventDefault();
                  voidChargePointerIdRef.current = e.pointerId;
                  startVoidCharge();
                }}
                onPointerUp={() => releaseVoidCharge()}
                onPointerCancel={() => cancelVoidCharge()}
                title="Hold to charge Void Step distance & lightning damage (Shift / L)"
                className={`relative overflow-hidden min-h-[48px] min-w-[68px] px-2.5 rounded-xl border text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-95 ${
                  voidChargeUi.active
                    ? 'bg-purple-950/95 border-purple-300 text-purple-100 shadow-lg'
                    : 'bg-[#0e121e]/92 hover:bg-stone-800 border-sky-500/45 text-sky-200'
                }`}
              >
                {voidChargeUi.active && (
                  <div
                    className="absolute inset-y-0 left-0 bg-purple-500/55 pointer-events-none"
                    style={{ width: `${voidChargeUi.pct}%` }}
                  />
                )}
                <Zap className="relative z-10 w-4 h-4" />
                <span className="relative z-10 font-mono-nums">
                  {voidChargeUi.active
                    ? voidChargeUi.pct >= 98
                      ? 'MAX!'
                      : `${voidChargeUi.pct}%`
                    : (
                      <>
                        Step<span className="hidden sm:inline"> (L)</span>
                      </>
                    )}
                </span>
              </button>
            </div>

            {/* Primary Row: Guard/Parry (Hold) + Strike */}
            <div className="flex items-center gap-2">
              <button
                onPointerDown={(e) => {
                  e.preventDefault();
                  setGuardHeld(true);
                }}
                onPointerUp={() => setGuardHeld(false)}
                onPointerLeave={() => setGuardHeld(false)}
                onPointerCancel={() => setGuardHeld(false)}
                title="Hold to Guard, tap on flash to Parry (F / K)"
                className={`min-h-[58px] min-w-[78px] px-3.5 rounded-2xl border font-bold text-xs shadow-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-transform active:scale-95 ${
                  guardingUi
                    ? 'bg-amber-400 border-amber-200 text-stone-950'
                    : 'bg-[#0e121e]/92 hover:bg-stone-800 border-amber-500/50 text-amber-200'
                }`}
              >
                <Shield className="w-4 h-4" />
                <span>
                  Parry<span className="hidden sm:inline"> (F)</span>
                </span>
              </button>

              <button
                onPointerDown={(e) => {
                  e.preventDefault();
                  dispatchCommand((seq) => ({ type: 'attack', seq }));
                }}
                title="Katana Strike (Space / J)"
                className="min-h-[62px] min-w-[88px] px-4 rounded-2xl bg-purple-600 hover:bg-purple-500 border border-purple-300/60 text-white font-bold text-sm shadow-2xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-transform active:scale-95"
              >
                <Swords className="w-5 h-5" />
                <span>
                  Strike<span className="hidden sm:inline"> (J)</span>
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      {screen === 'TOWN' && activeTown && (
        <TownModal
          town={activeTown}
          player={player}
          onUpdatePlayer={updatePlayerAndSave}
          onClose={() => {
            setActiveTown(null);
            setScreen('PLAYING');
          }}
        />
      )}

      {charModalTab && (
        <CharacterModal
          player={player}
          initialTab={charModalTab}
          onUpdatePlayer={updatePlayerAndSave}
          onLoadPlayer={(loaded) => {
            playerRef.current = loaded;
            setPlayer(loaded);
            setEngagedTarget(null);
            setPendingMoralEnemy(null);
            setScreen('PLAYING');
            showToast(`Loaded ${loaded.name} (Lv.${loaded.level}).`);
          }}
          onClose={() => setCharModalTab(null)}
        />
      )}

      {showMap && (
        <WorldMapModal
          player={player}
          onFastTravel={(townId) => {
            const target = TOWNS.find((t) => t.id === townId);
            if (!target) return;
            soundEngine.sfx('portal');
            updatePlayerAndSave({
              ...player,
              region: target.region,
              x: target.x,
              y: target.y + 2,
            });
            setShowMap(false);
            showToast(`Fast traveled to ${target.name}.`);
          }}
          onClose={() => setShowMap(false)}
        />
      )}

      {activeFieldNpc && activeFieldNpc.fieldNpcData && (
        <div className="fixed inset-0 z-40 bg-[#080a10]/85 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#121624] border border-teal-500/40 rounded-xl shadow-2xl p-5 space-y-3.5">
            <div>
              <div className="text-xs font-semibold text-teal-300">
                {activeFieldNpc.fieldNpcData.role}
              </div>
              <h3 className="font-display text-xl font-bold text-stone-100">
                {activeFieldNpc.fieldNpcData.name}
              </h3>
            </div>
            <p className="text-sm text-stone-300 leading-relaxed">
              “{activeFieldNpc.fieldNpcData.greeting}”
            </p>

            {/* One-time traveler gift or field quest */}
            {!(player.spokenFieldNpcIds || []).includes(activeFieldNpc.id) &&
              (activeFieldNpc.fieldNpcData.giftGold ||
                activeFieldNpc.fieldNpcData.giftItemId ||
                activeFieldNpc.fieldNpcData.questId) && (
                <button
                  onClick={() => {
                    const data = activeFieldNpc.fieldNpcData!;
                    let next: PlayerState = {
                      ...playerRef.current,
                      gold: playerRef.current.gold + (data.giftGold || 0),
                      spokenFieldNpcIds: [
                        ...(playerRef.current.spokenFieldNpcIds || []),
                        activeFieldNpc.id,
                      ],
                    };
                    if (data.giftItemId) {
                      next = addItemToInventory(next, data.giftItemId, 1);
                    }
                    if (
                      data.questId &&
                      !next.activeQuests.some((aq) => aq.questId === data.questId)
                    ) {
                      next = {
                        ...next,
                        activeQuests: [
                          ...next.activeQuests,
                          {
                            questId: data.questId,
                            progress: 0,
                            completed: false,
                            turnedIn: false,
                          },
                        ],
                      };
                    }
                    soundEngine.sfx('coin');
                    updatePlayerAndSave(next);
                    showToast(
                      `Received traveler aid from ${data.name}${data.questId ? ' & accepted new quest!' : '!'}`
                    );
                  }}
                  className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold text-xs cursor-pointer"
                >
                  Accept Traveler Gift & Quest
                </button>
              )}

            {/* Moral Choice if present and not yet resolved */}
            {activeFieldNpc.fieldNpcData.moralChoice &&
              !player.moralChoicesMade.includes(activeFieldNpc.id) && (
                <div className="p-3 rounded-lg bg-[#0b0d14] border border-stone-800 space-y-2">
                  <div className="text-xs text-stone-300">
                    {activeFieldNpc.fieldNpcData.moralChoice.prompt}
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      onClick={() => {
                        const mc = activeFieldNpc.fieldNpcData!.moralChoice!;
                        const next: PlayerState = {
                          ...playerRef.current,
                          reputation: Math.max(
                            -100,
                            Math.min(100, playerRef.current.reputation + mc.heroRepDelta)
                          ),
                          gold: Math.max(0, playerRef.current.gold + (mc.heroGoldDelta || 0)),
                          moralChoicesMade: [
                            ...playerRef.current.moralChoicesMade,
                            activeFieldNpc.id,
                          ],
                        };
                        updatePlayerAndSave(next);
                        setActiveFieldNpc(null);
                        showToast(mc.heroResult);
                      }}
                      className="min-h-[42px] px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold text-left cursor-pointer"
                    >
                      {activeFieldNpc.fieldNpcData.moralChoice.heroOptionLabel}
                    </button>
                    <button
                      onClick={() => {
                        const mc = activeFieldNpc.fieldNpcData!.moralChoice!;
                        const next: PlayerState = {
                          ...playerRef.current,
                          reputation: Math.max(
                            -100,
                            Math.min(100, playerRef.current.reputation + mc.villainRepDelta)
                          ),
                          gold: Math.max(0, playerRef.current.gold + (mc.villainGoldDelta || 0)),
                          moralChoicesMade: [
                            ...playerRef.current.moralChoicesMade,
                            activeFieldNpc.id,
                          ],
                        };
                        updatePlayerAndSave(next);
                        setActiveFieldNpc(null);
                        showToast(mc.villainResult);
                      }}
                      className="min-h-[42px] px-3 py-2 rounded-lg bg-rose-800 hover:bg-rose-700 text-white text-xs font-semibold text-left cursor-pointer"
                    >
                      {activeFieldNpc.fieldNpcData.moralChoice.villainOptionLabel}
                    </button>
                  </div>
                </div>
              )}

            <button
              onClick={() => setActiveFieldNpc(null)}
              className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 font-semibold text-xs cursor-pointer"
            >
              Farewell
            </button>
          </div>
        </div>
      )}

      {(screen === 'VICTORY' || screen === 'GAME_OVER') && (
        <EndingModal
          mode={screen}
          player={player}
          onContinueExploring={() => setScreen('PLAYING')}
          onRespawnAtInn={() => {
            const safeTown = TOWNS.find((t) => t.id === player.lastSafeTownId) || TOWNS[0];
            const cStats = getComputedStats(player);
            updatePlayerAndSave({
              ...player,
              region: safeTown.region,
              x: safeTown.x,
              y: safeTown.y + 1,
              hp: cStats.maxHp,
              mp: cStats.maxMp,
            });
            setEngagedTarget(null);
            setScreen('PLAYING');
            showToast(`Recovered at ${safeTown.name}.`);
          }}
          onReturnTitle={() => setScreen('TITLE_MENU')}
        />
      )}
    </div>
  );
}
