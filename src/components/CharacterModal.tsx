import React, { useState } from 'react';
import {
  Backpack,
  ScrollText,
  Shield,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ITEMS,
  QUESTS,
  SKILLS,
  TAILED_BEASTS,
  TIER_META,
  getReputationTitle,
} from '../game/data';
import {
  canLearnTomeForPath,
  canUseSkillForPath,
  getComputedStats,
  getItemEffectiveStats,
  removeItemFromInventory,
  turnInQuest,
} from '../game/engine';
import { getSaveSlots, loadFromSlot, saveToSlot } from '../game/save';
import { soundEngine } from '../game/audio';
import { PlayerState } from '../game/types';

interface CharacterModalProps {
  player: PlayerState;
  initialTab?: 'gear' | 'bag' | 'quests' | 'beasts' | 'save';
  onUpdatePlayer: (next: PlayerState) => void;
  onLoadPlayer: (loaded: PlayerState) => void;
  onClose: () => void;
}

export const CharacterModal: React.FC<CharacterModalProps> = ({
  player,
  initialTab = 'gear',
  onUpdatePlayer,
  onLoadPlayer,
  onClose,
}) => {
  const [tab, setTab] = useState<'gear' | 'bag' | 'quests' | 'beasts' | 'save'>(initialTab);
  const [notice, setNotice] = useState('');
  const [slotsVersion, setSlotsVersion] = useState(0);

  const stats = getComputedStats(player);
  const repMeta = getReputationTitle(player.reputation);
  const slots = getSaveSlots();
  void slotsVersion;

  const handleEquip = (uid: string) => {
    const inv = player.inventory.find((i) => i.uid === uid);
    if (!inv) return;
    const tpl = ITEMS[inv.templateId];
    if (!tpl) return;

    soundEngine.sfx('coin');
    if (tpl.category === 'weapon') {
      onUpdatePlayer({ ...player, equippedWeaponUid: uid });
      setNotice(`Equipped ${tpl.name}.`);
    } else if (tpl.category === 'armor') {
      onUpdatePlayer({ ...player, equippedArmorUid: uid });
      setNotice(`Equipped ${tpl.name}.`);
    } else if (tpl.category === 'accessory') {
      onUpdatePlayer({ ...player, equippedAccessoryUid: uid });
      setNotice(`Equipped ${tpl.name}.`);
    } else if (tpl.category === 'rune') {
      const nextRunes = [...player.equippedRuneUids];
      if (nextRunes.includes(uid)) {
        const idx = nextRunes.indexOf(uid);
        nextRunes[idx] = null;
        onUpdatePlayer({ ...player, equippedRuneUids: nextRunes });
        setNotice(`Unsocketed ${tpl.name}.`);
      } else {
        const emptyIdx = nextRunes.findIndex((r) => r === null);
        const targetIdx = emptyIdx >= 0 ? emptyIdx : 0;
        nextRunes[targetIdx] = uid;
        onUpdatePlayer({ ...player, equippedRuneUids: nextRunes });
        setNotice(`Socketed ${tpl.name} into Rune Slot ${targetIdx + 1}.`);
      }
    }
  };

  const handleUseItem = (uid: string) => {
    const inv = player.inventory.find((i) => i.uid === uid);
    if (!inv) return;
    const tpl = ITEMS[inv.templateId];
    if (!tpl) return;

    if (tpl.category === 'tome' && tpl.teachesSkillId) {
      const check = canLearnTomeForPath(player.originPath, tpl);
      if (!check.ok) {
        soundEngine.sfx('hit');
        setNotice(check.reason || 'Your chosen path cannot learn this Tome.');
        return;
      }
      if (player.learnedSkillIds.includes(tpl.teachesSkillId)) {
        setNotice(`You already know ${SKILLS[tpl.teachesSkillId]?.name}!`);
        return;
      }
      soundEngine.sfx('light');
      let next = removeItemFromInventory(player, uid, 1);
      next = {
        ...next,
        learnedSkillIds: [...next.learnedSkillIds, tpl.teachesSkillId],
      };
      onUpdatePlayer(next);
      setNotice(`Learned Skill: ${SKILLS[tpl.teachesSkillId]?.name}!`);
      return;
    }

    if (tpl.category === 'potion') {
      soundEngine.sfx('heal');
      let next = removeItemFromInventory(player, uid, 1);
      if (tpl.healHp) next.hp = Math.min(stats.maxHp, next.hp + tpl.healHp);
      if (tpl.healMp) next.mp = Math.min(stats.maxMp, next.mp + tpl.healMp);
      if (tpl.gainFury && player.originPath === 'Dark') {
        next.fury = Math.min(100, next.fury + tpl.gainFury);
      }
      onUpdatePlayer(next);
      setNotice(
        tpl.gainFury && player.originPath === 'Light'
          ? `Used ${tpl.name} (+${tpl.healHp || 0} HP; Berserker Fury is sealed on Path of Light).`
          : `Used ${tpl.name}.`
      );
    }
  };

  const renderEquippedCard = (label: string, uid: string | null) => {
    const inv = uid ? player.inventory.find((i) => i.uid === uid) : undefined;
    const tpl = inv ? ITEMS[inv.templateId] : undefined;
    const eff = inv ? getItemEffectiveStats(inv) : undefined;
    return (
      <div className="p-3 rounded-lg bg-[#0b0d14] border border-stone-800">
        <div className="text-[11px] text-stone-400 mb-1">{label}</div>
        {tpl && inv ? (
          <div>
            <div className="text-sm font-semibold text-stone-100">
              {tpl.name}
              {inv.temperLevel > 0 ? ` +${inv.temperLevel}` : ''}
            </div>
            <div className="text-xs mt-0.5">
              <span className={TIER_META[tpl.tier].color}>{tpl.tier}</span>
              {eff && (
                <span className="text-stone-400 font-mono-nums">
                  {' '}
                  · {eff.atk ? `ATK+${eff.atk} ` : ''}
                  {eff.def ? `DEF+${eff.def} ` : ''}
                  {eff.mag ? `MAG+${eff.mag}` : ''}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="text-xs text-stone-500">Empty Slot</div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#080a10]/90 flex items-center justify-center p-2.5 sm:p-6">
      <div className="w-full max-w-4xl max-h-[92dvh] bg-[#121624] border border-amber-500/30 rounded-xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 bg-[#0c0f19] border-b border-stone-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-amber-200">
              {player.name} · Level {player.level}
            </h2>
            <div className="text-xs text-stone-400 font-mono-nums">
              <span className={player.originPath === 'Light' ? 'text-amber-300' : 'text-purple-300'}>
                Path of {player.originPath}
              </span>{' '}
              · XP {player.xp}/{player.xpToNext} · Reputation{' '}
              <span className={repMeta.colorClass}>
                {repMeta.label} ({player.reputation})
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close character menu"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 py-2 bg-[#0e121e] border-b border-stone-800 flex gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'gear', label: 'Hero & Gear', icon: Shield },
              { id: 'bag', label: 'Pack & Tomes', icon: Backpack },
              { id: 'quests', label: 'Quests', icon: ScrollText },
              { id: 'beasts', label: `Tailed Beasts (${player.sealedBeastIds.length}/8)`, icon: Sparkles },
              { id: 'save', label: 'Save / Load', icon: Save },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setTab(t.id);
                  setNotice('');
                }}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === t.id
                    ? 'bg-amber-500 text-stone-950'
                    : 'bg-stone-900 text-stone-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {notice && (
          <div className="px-5 py-2 bg-amber-950/50 border-b border-amber-500/30 text-xs text-amber-200">
            {notice}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'gear' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2.5">
                <h3 className="font-display font-bold text-stone-100">Equipped Loadout</h3>
                {renderEquippedCard('Weapon', player.equippedWeaponUid)}
                {renderEquippedCard('Armor', player.equippedArmorUid)}
                {renderEquippedCard('Accessory', player.equippedAccessoryUid)}
                {renderEquippedCard('Rune Slot 1', player.equippedRuneUids[0])}
                {renderEquippedCard('Rune Slot 2', player.equippedRuneUids[1])}
              </div>

              <div className="space-y-4">
                <div className="p-4 rounded-lg bg-[#0b0d14] border border-stone-800 flex items-center gap-4">
                  <div className="w-20 h-24 rounded-lg overflow-hidden border border-purple-500/40 bg-[#121624] shrink-0">
                    <img
                      src="/assets/aistudio/file_00000000111071f7b1d9fc5edba23129_73c79e57.png"
                      alt={`${player.name} Character Portrait`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <h3 className="font-display font-bold text-stone-100">Combat Attributes</h3>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs font-mono-nums">
                      <div>Max HP: <span className="text-emerald-300">{stats.maxHp}</span></div>
                      <div>Max Mana: <span className="text-sky-300">{stats.maxMp}</span></div>
                      <div>Attack: <span className="text-amber-300">{stats.atk}</span></div>
                      <div>Defense: <span className="text-stone-200">{stats.def}</span></div>
                      <div>Magic: <span className="text-purple-300">{stats.mag}</span></div>
                      <div>Crit: <span className="text-orange-300">{stats.crit}%</span></div>
                      <div>Speed: <span className="text-stone-200">{stats.speed}</span></div>
                      <div>Lifesteal: <span className="text-rose-300">{stats.lifesteal}%</span></div>
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-[#0b0d14] border border-stone-800 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-rose-400 font-semibold">Villain (-100)</span>
                    <span className={repMeta.colorClass}>{repMeta.label}</span>
                    <span className="text-emerald-400 font-semibold">Hero (+100)</span>
                  </div>
                  <div className="relative h-2.5 bg-stone-900 rounded-full overflow-hidden">
                    <div
                      className="absolute top-0 bottom-0 w-3 rounded-full bg-amber-400"
                      style={{ left: `calc(${((player.reputation + 100) / 200) * 100}% - 6px)` }}
                    />
                  </div>
                  <p className="text-xs text-stone-400">
                    Reputation affects town prices, inn hospitality, NPC dialogue, and whether
                    Royal Marshals or Shadow Hunters hunt you on the roads.
                  </p>
                </div>

                <div className="p-4 rounded-lg bg-[#0b0d14] border border-stone-800 space-y-2">
                  <div className="text-xs font-bold text-stone-100">
                    Aura & Path Mastery ·{' '}
                    <span
                      className={
                        player.originPath === 'Light' ? 'text-amber-300' : 'text-purple-300'
                      }
                    >
                      Path of {player.originPath}
                    </span>
                  </div>
                  <p className="text-xs text-stone-400">
                    {player.originPath === 'Light'
                      ? player.level >= 2
                        ? `Sacred Golden Aura & Halo Active (Intensity Lv.${player.level}). Light & Martial skills unlocked; Dark skills & Berserker Mode sealed.`
                        : 'Golden Aura & Sacred Halo awaken at Level 2 and grow brighter with every level. Dark skills & Berserker Mode are sealed.'
                      : `Dark Purple Aura & Black Lightning Active (Lv.${player.level}). Berserker Mode (Fury) & Dark/Martial skills unlocked; Light skills sealed.`}
                  </p>
                  <div className="pt-1 border-t border-stone-800/80 space-y-1">
                    <div className="text-[11px] font-semibold text-stone-300">
                      Learned Skills
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {player.learnedSkillIds
                        .map((id) => SKILLS[id])
                        .filter((sk) => sk && canUseSkillForPath(player.originPath, sk))
                        .map((sk) => (
                          <div
                            key={sk.id}
                            className="px-2.5 py-1.5 rounded bg-[#121624] border border-stone-800 text-[11px]"
                          >
                            <div className="font-semibold text-stone-100 truncate">{sk.name}</div>
                            <div className="text-stone-400 text-[10px] capitalize">
                              {sk.school} · {sk.furyCost ? `${sk.furyCost} Fury` : `${sk.manaCost} MP`}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'bag' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {player.inventory.map((inv) => {
                const tpl = ITEMS[inv.templateId];
                if (!tpl) return null;
                const isEquipped =
                  player.equippedWeaponUid === inv.uid ||
                  player.equippedArmorUid === inv.uid ||
                  player.equippedAccessoryUid === inv.uid ||
                  player.equippedRuneUids.includes(inv.uid);
                const canEquip = ['weapon', 'armor', 'accessory', 'rune'].includes(tpl.category);
                const canUse = tpl.category === 'potion' || tpl.category === 'tome';
                const tomeCheck =
                  tpl.category === 'tome' ? canLearnTomeForPath(player.originPath, tpl) : { ok: true };
                const alreadyKnown =
                  tpl.category === 'tome' &&
                  Boolean(tpl.teachesSkillId && player.learnedSkillIds.includes(tpl.teachesSkillId));
                const tomeBlocked = tpl.category === 'tome' && (!tomeCheck.ok || alreadyKnown);

                return (
                  <div
                    key={inv.uid}
                    className={`p-3.5 rounded-lg bg-[#0b0d14] border ${TIER_META[tpl.tier].border} flex items-center justify-between gap-3`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-stone-100 truncate">
                        {tpl.name}
                        {inv.temperLevel > 0 ? ` +${inv.temperLevel}` : ''}{' '}
                        {inv.quantity > 1 ? `(x${inv.quantity})` : ''}
                      </div>
                      <div className="text-xs text-stone-400">
                        <span className={TIER_META[tpl.tier].color}>{tpl.tier}</span> ·{' '}
                        {tpl.description}
                      </div>
                      {tpl.category === 'tome' && !tomeCheck.ok && (
                        <div className="text-[11px] text-rose-400 mt-0.5">
                          Sealed: {player.originPath === 'Light' ? 'Dark Path Only' : 'Light Path Only'}
                        </div>
                      )}
                    </div>
                    {canEquip && (
                      <button
                        onClick={() => handleEquip(inv.uid)}
                        className={`min-h-[40px] px-3 py-1.5 rounded-md text-xs font-bold shrink-0 cursor-pointer ${
                          isEquipped
                            ? 'bg-emerald-700 text-white'
                            : 'bg-amber-500 hover:bg-amber-400 text-stone-950'
                        }`}
                      >
                        {isEquipped
                          ? tpl.category === 'rune'
                            ? 'Unsocket'
                            : 'Equipped'
                          : tpl.category === 'rune'
                            ? 'Socket'
                            : 'Equip'}
                      </button>
                    )}
                    {canUse && (
                      <button
                        disabled={tomeBlocked}
                        onClick={() => handleUseItem(inv.uid)}
                        className="min-h-[40px] px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 disabled:bg-stone-800 disabled:text-stone-500 text-white text-xs font-bold shrink-0 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {tpl.category === 'tome'
                          ? !tomeCheck.ok
                            ? player.originPath === 'Light'
                              ? 'Dark Only'
                              : 'Light Only'
                            : alreadyKnown
                              ? 'Known'
                              : 'Learn'
                          : 'Use'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'quests' && (
            <div className="space-y-3">
              {player.activeQuests.length === 0 ? (
                <p className="text-sm text-stone-400">
                  No quests yet. Speak with NPCs or check Bounty Boards inside any of the 10 Towns.
                </p>
              ) : (
                player.activeQuests.map((aq) => {
                  const q = QUESTS[aq.questId];
                  if (!q) return null;
                  return (
                    <div
                      key={aq.questId}
                      className="p-4 rounded-lg bg-[#0b0d14] border border-stone-800 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-semibold text-amber-200">
                          {q.title}{' '}
                          {q.isMain && <span className="text-xs text-sky-300">(Main Story)</span>}
                        </div>
                        <div className="text-xs text-stone-400 mt-0.5">{q.description}</div>
                      </div>
                      <div className="text-right font-mono-nums text-xs shrink-0">
                        {aq.turnedIn ? (
                          <span className="text-emerald-400 font-semibold">Completed</span>
                        ) : aq.completed ? (
                          <button
                            onClick={() => {
                              const res = turnInQuest(player, aq.questId);
                              if (res.ok) {
                                soundEngine.sfx('levelUp');
                                onUpdatePlayer(res.player);
                                setNotice(res.message);
                              }
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs cursor-pointer"
                          >
                            Claim Reward
                          </button>
                        ) : (
                          <span className="text-stone-300">
                            {aq.progress}/{q.objective.required}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'beasts' && (
            <div className="space-y-4">
              <div className="rounded-xl overflow-hidden border border-amber-500/30 bg-[#06070c]">
                <div className="px-4 py-2.5 bg-[#0b0d14] border-b border-stone-800 flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-amber-200 tracking-wide">
                    The Eight Original Tailed Beasts
                  </span>
                  <span className="text-[11px] text-stone-400">
                    {player.sealedBeastIds.length}/8 Sealed
                  </span>
                </div>
                <img
                  src="/assets/aistudio/file_000000000bd0720c8e2ec5d4b348a9d0_26f6043c.png"
                  alt="The Eight Original Tailed Beasts"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[340px] object-contain bg-[#06070c] mx-auto"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {TAILED_BEASTS.map((beast) => {
                  const sealed = player.sealedBeastIds.includes(beast.id);
                  return (
                    <div
                      key={beast.id}
                      className={`p-4 rounded-lg bg-[#0b0d14] border ${
                        sealed ? 'border-emerald-500/50' : 'border-stone-800'
                      } space-y-1.5`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            aria-hidden="true"
                            className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/25"
                            style={{
                              background: `linear-gradient(135deg, ${beast.color} 0%, ${beast.accentColor} 100%)`,
                            }}
                          />
                          <span className="font-display font-bold text-stone-100 truncate">
                            {beast.tails}. {beast.name}
                          </span>
                        </div>
                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            sealed ? 'text-emerald-400' : 'text-stone-500'
                          }`}
                        >
                          {sealed ? 'SEALED' : 'UNSEALED'}
                        </span>
                      </div>
                      <div className="text-xs text-amber-300">
                        {beast.title} · {beast.element}
                      </div>
                      <p className="text-xs text-stone-400">{beast.lore}</p>
                      <div className="text-xs text-sky-300 pt-1">
                        Power: {beast.passiveBonusText}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'save' && (
            <div className="space-y-3">
              <p className="text-xs text-stone-400">
                Save your progress locally to any of 3 slots or reload a previous adventure.
              </p>
              {slots.map((slot) => (
                <div
                  key={slot.slotIndex}
                  className="p-4 rounded-lg bg-[#0b0d14] border border-stone-800 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-stone-100">
                      Slot {slot.slotIndex + 1}
                      {!slot.empty ? ` · ${slot.name} (Lv.${slot.level})` : ' · Empty'}
                    </div>
                    {!slot.empty && (
                      <div className="text-xs text-stone-400">
                        {slot.townName} · Beasts {slot.beastsCount}/8 · {slot.savedAt}
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        saveToSlot(slot.slotIndex, player);
                        soundEngine.sfx('save');
                        setSlotsVersion((v) => v + 1);
                        setNotice(`Saved to Slot ${slot.slotIndex + 1}.`);
                      }}
                      className="min-h-[40px] px-4 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs cursor-pointer"
                    >
                      Save Here
                    </button>
                    {!slot.empty && (
                      <button
                        onClick={() => {
                          const loaded = loadFromSlot(slot.slotIndex);
                          if (loaded) {
                            onLoadPlayer(loaded);
                            onClose();
                          }
                        }}
                        className="min-h-[40px] px-4 py-1.5 rounded-md bg-stone-800 hover:bg-stone-700 text-stone-200 font-semibold text-xs cursor-pointer"
                      >
                        Load
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
