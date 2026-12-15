import React, { useState } from 'react';
import {
  Store,
  BedDouble,
  ScrollText,
  Hammer,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  CRAFTING_RECIPES,
  ITEMS,
  QUESTS,
  TIER_META,
  getReputationTitle,
} from '../game/data';
import {
  addItemToInventory,
  canLearnTomeForPath,
  canUseLawfulInn,
  craftItemByRecipe,
  fuseTwoItems,
  getComputedStats,
  getShopPriceMultiplier,
  removeItemFromInventory,
  temperEquipment,
  turnInQuest,
} from '../game/engine';
import { soundEngine } from '../game/audio';
import { PlayerState, Town } from '../game/types';

interface TownModalProps {
  town: Town;
  player: PlayerState;
  onUpdatePlayer: (next: PlayerState) => void;
  onClose: () => void;
}

type TownTab = 'square' | 'shop' | 'inn' | 'bounty' | 'smith' | 'fusion';

export const TownModal: React.FC<TownModalProps> = ({
  town,
  player,
  onUpdatePlayer,
  onClose,
}) => {
  const [tab, setTab] = useState<TownTab>('square');
  const [notice, setNotice] = useState<string>('');
  const [fusePickA, setFusePickA] = useState<string>('');
  const [fusePickB, setFusePickB] = useState<string>('');

  const repMeta = getReputationTitle(player.reputation);
  const priceMult = getShopPriceMultiplier(player, town);
  const innAllowed = canUseLawfulInn(player, town);
  const innCost = Math.max(5, Math.round(town.innBaseCost * (player.reputation >= 45 ? 0.65 : 1)));
  const stats = getComputedStats(player);

  const handleBuy = (templateId: string) => {
    const tpl = ITEMS[templateId];
    if (!tpl) return;
    if (tpl.category === 'tome') {
      const check = canLearnTomeForPath(player.originPath, tpl);
      if (!check.ok) {
        soundEngine.sfx('hit');
        setNotice(check.reason || 'Your path cannot use this Skill Tome.');
        return;
      }
    }
    const price = Math.max(5, Math.round(tpl.value * priceMult));
    if (player.gold < price) {
      setNotice(`Need ${price} Gold to buy ${tpl.name}.`);
      return;
    }
    soundEngine.sfx('coin');
    let next = { ...player, gold: player.gold - price };
    next = addItemToInventory(next, templateId, 1);
    onUpdatePlayer(next);
    setNotice(`Purchased ${tpl.name} for ${price} Gold.`);
  };

  const handleSell = (uid: string) => {
    const inv = player.inventory.find((i) => i.uid === uid);
    if (!inv) return;
    const tpl = ITEMS[inv.templateId];
    if (!tpl) return;
    const isEquipped =
      player.equippedWeaponUid === uid ||
      player.equippedArmorUid === uid ||
      player.equippedAccessoryUid === uid ||
      player.equippedRuneUids.includes(uid);
    if (isEquipped) {
      setNotice('Unequip an item before selling it.');
      return;
    }
    const sellPrice = Math.max(3, Math.round(tpl.value * 0.55 + inv.temperLevel * 12));
    soundEngine.sfx('coin');
    let next = removeItemFromInventory(player, uid, 1);
    next = { ...next, gold: next.gold + sellPrice };
    onUpdatePlayer(next);
    setNotice(`Sold ${tpl.name} for ${sellPrice} Gold.`);
  };

  const handleRest = () => {
    if (!innAllowed) {
      setNotice(`${town.innName} refuses entry to Dread Villains!`);
      return;
    }
    if (player.gold < innCost) {
      setNotice(`Inn stay costs ${innCost} Gold.`);
      return;
    }
    soundEngine.sfx('heal');
    onUpdatePlayer({
      ...player,
      gold: player.gold - innCost,
      hp: stats.maxHp,
      mp: stats.maxMp,
      lastSafeTownId: town.id,
    });
    setNotice(`Rested at ${town.innName}. HP & Mana fully restored, and respawn point set.`);
  };

  const handleAcceptQuest = (questId: string) => {
    if (player.activeQuests.some((q) => q.questId === questId)) return;
    soundEngine.sfx('save');
    onUpdatePlayer({
      ...player,
      activeQuests: [
        ...player.activeQuests,
        { questId, progress: 0, completed: false, turnedIn: false },
      ],
    });
    setNotice(`Accepted: ${QUESTS[questId]?.title}`);
  };

  const handleTurnIn = (questId: string) => {
    const res = turnInQuest(player, questId);
    if (res.ok) {
      soundEngine.sfx('levelUp');
      onUpdatePlayer(res.player);
    }
    setNotice(res.message);
  };

  const fuseableItems = player.inventory.filter((i) => {
    const t = ITEMS[i.templateId];
    return t && ['weapon', 'armor', 'accessory', 'rune'].includes(t.category);
  });

  const shopList = [...town.shopItemIds];
  if (town.blackMarketItemIds && player.reputation <= -10) {
    shopList.push(...town.blackMarketItemIds);
  }

  return (
    <div className="fixed inset-0 z-40 bg-[#080a10]/90 flex items-center justify-center p-2.5 sm:p-6">
      <div className="w-full max-w-4xl max-h-[92dvh] bg-[#121624] border border-amber-500/30 rounded-xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0c0f19] border-b border-stone-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs text-stone-400">
              {town.kind} · {town.faction} Faction ·{' '}
              <span className={repMeta.colorClass}>{repMeta.label}</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-200 truncate">
              {town.name}
            </h2>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <span className="font-mono-nums text-sm font-bold text-amber-300">
              {player.gold} Gold
            </span>
            <button
              onClick={onClose}
              aria-label="Leave town"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 py-2 bg-[#0e121e] border-b border-stone-800 flex gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'square', label: 'Town Square', icon: Users },
              { id: 'shop', label: 'Market', icon: Store },
              { id: 'inn', label: 'Inn', icon: BedDouble },
              { id: 'bounty', label: 'Bounty Board', icon: ScrollText },
              { id: 'smith', label: 'Temper & Craft', icon: Hammer },
              { id: 'fusion', label: 'Fusion Altar', icon: Sparkles },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setTab(t.id);
                  setNotice('');
                }}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'square' && (
            <div className="space-y-4">
              <p className="text-sm text-stone-300 leading-relaxed">{town.description}</p>
              <div className="space-y-3">
                {town.npcs.map((npc) => {
                  const greeting =
                    player.reputation >= 20
                      ? npc.heroGreeting
                      : player.reputation <= -20
                        ? npc.villainGreeting
                        : npc.neutralGreeting;
                  const quest = npc.questId ? QUESTS[npc.questId] : undefined;
                  const qState = quest
                    ? player.activeQuests.find((a) => a.questId === quest.id)
                    : undefined;
                  const choiceDone =
                    npc.moralChoice && player.moralChoicesMade.includes(npc.id);

                  return (
                    <div
                      key={npc.id}
                      className="p-4 rounded-lg bg-[#0b0d14] border border-stone-800 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display font-bold text-amber-200">{npc.name}</span>
                        <span className="text-xs text-stone-400">{npc.role}</span>
                      </div>
                      <p className="text-sm text-stone-200">"{greeting}"</p>

                      {quest && (
                        <div className="pt-2 border-t border-stone-800/80 flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs text-stone-300">
                            <span className="font-semibold text-amber-300">{quest.title}:</span>{' '}
                            {quest.description}
                          </div>
                          {!qState ? (
                            <button
                              onClick={() => handleAcceptQuest(quest.id)}
                              className="min-h-[40px] px-3.5 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer"
                            >
                              Accept Quest
                            </button>
                          ) : qState.turnedIn ? (
                            <span className="text-xs text-emerald-400 font-semibold">
                              Completed
                            </span>
                          ) : qState.completed ? (
                            <button
                              onClick={() => handleTurnIn(quest.id)}
                              className="min-h-[40px] px-3.5 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-stone-950 text-xs font-bold cursor-pointer"
                            >
                              Claim Reward
                            </button>
                          ) : (
                            <span className="text-xs text-sky-300 font-mono-nums">
                              Progress: {qState.progress}/{quest.objective.required}
                            </span>
                          )}
                        </div>
                      )}

                      {npc.moralChoice && !choiceDone && (
                        <div className="pt-2 border-t border-stone-800/80 space-y-2">
                          <div className="text-xs text-amber-200">{npc.moralChoice.prompt}</div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              onClick={() => {
                                const mc = npc.moralChoice!;
                                if (mc.heroGoldDelta && mc.heroGoldDelta < 0 && player.gold < Math.abs(mc.heroGoldDelta)) {
                                  setNotice('Not enough Gold for this charity.');
                                  return;
                                }
                                soundEngine.sfx('light');
                                onUpdatePlayer({
                                  ...player,
                                  gold: player.gold + (mc.heroGoldDelta || 0),
                                  reputation: Math.min(100, player.reputation + mc.heroRepDelta),
                                  moralChoicesMade: [...player.moralChoicesMade, npc.id],
                                });
                                setNotice(mc.heroResult);
                              }}
                              className="min-h-[40px] px-3 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              {npc.moralChoice.heroOptionLabel}
                            </button>
                            <button
                              onClick={() => {
                                const mc = npc.moralChoice!;
                                soundEngine.sfx('shadow');
                                onUpdatePlayer({
                                  ...player,
                                  gold: player.gold + (mc.villainGoldDelta || 0),
                                  reputation: Math.max(-100, player.reputation + mc.villainRepDelta),
                                  moralChoicesMade: [...player.moralChoicesMade, npc.id],
                                });
                                setNotice(mc.villainResult);
                              }}
                              className="min-h-[40px] px-3 py-1.5 rounded-md bg-rose-800 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              {npc.moralChoice.villainOptionLabel}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'shop' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-stone-100">Merchant Stock</h3>
                  <span className="text-xs text-stone-400">
                    Price Modifier: {Math.round(priceMult * 100)}%
                  </span>
                </div>
                {shopList.map((id) => {
                  const tpl = ITEMS[id];
                  if (!tpl) return null;
                  const price = Math.max(5, Math.round(tpl.value * priceMult));
                  const tomeCheck =
                    tpl.category === 'tome'
                      ? canLearnTomeForPath(player.originPath, tpl)
                      : { ok: true };
                  const alreadyKnown =
                    tpl.category === 'tome' &&
                    Boolean(
                      tpl.teachesSkillId && player.learnedSkillIds.includes(tpl.teachesSkillId)
                    );
                  return (
                    <div
                      key={id}
                      className={`p-3 rounded-lg bg-[#0b0d14] border ${TIER_META[tpl.tier].border} flex items-center justify-between gap-3`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-stone-100 truncate">
                          {tpl.name}
                        </div>
                        <div className="text-xs text-stone-400">
                          <span className={TIER_META[tpl.tier].color}>{tpl.tier}</span> ·{' '}
                          {tpl.description}
                        </div>
                        {tpl.category === 'tome' && !tomeCheck.ok && (
                          <div className="text-[11px] text-rose-400 mt-0.5">
                            Sealed ({player.originPath === 'Light' ? 'Dark Path Only' : 'Light Path Only'})
                          </div>
                        )}
                        {alreadyKnown && (
                          <div className="text-[11px] text-emerald-400 mt-0.5">Already Learned</div>
                        )}
                      </div>
                      <button
                        disabled={!tomeCheck.ok}
                        onClick={() => handleBuy(id)}
                        className="min-h-[40px] px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 disabled:bg-stone-800 disabled:text-stone-500 text-stone-950 font-mono-nums text-xs font-bold shrink-0 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {!tomeCheck.ok
                          ? player.originPath === 'Light'
                            ? 'Dark Only'
                            : 'Light Only'
                          : `Buy ${price}G`}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2.5">
                <h3 className="font-display font-bold text-stone-100">Sell from Pack</h3>
                {player.inventory.map((inv) => {
                  const tpl = ITEMS[inv.templateId];
                  if (!tpl) return null;
                  const sellPrice = Math.max(3, Math.round(tpl.value * 0.55 + inv.temperLevel * 12));
                  return (
                    <div
                      key={inv.uid}
                      className="p-3 rounded-lg bg-[#0b0d14] border border-stone-800 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-stone-100 truncate">
                          {tpl.name}
                          {inv.temperLevel > 0 ? ` +${inv.temperLevel}` : ''}{' '}
                          {inv.quantity > 1 ? `(x${inv.quantity})` : ''}
                        </div>
                        <div className="text-xs text-stone-400">
                          {tpl.tier} · {tpl.category}
                        </div>
                      </div>
                      <button
                        onClick={() => handleSell(inv.uid)}
                        className="min-h-[40px] px-3 py-1.5 rounded-md bg-stone-800 hover:bg-stone-700 text-amber-200 font-mono-nums text-xs font-semibold shrink-0 cursor-pointer"
                      >
                        Sell +{sellPrice}G
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'inn' && (
            <div className="p-5 rounded-lg bg-[#0b0d14] border border-stone-800 space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-amber-200">{town.innName}</h3>
                <p className="text-xs text-stone-400 mt-1">
                  Rest restores full HP ({stats.maxHp}) and Mana ({stats.maxMp}), and binds this
                  town as your safe respawn point.
                </p>
              </div>
              {!innAllowed ? (
                <p className="text-sm text-rose-400 font-semibold">
                  The innkeeper bolts the door: "No shelter for Dread Villains here! Try Vaelkor or
                  Port Brine."
                </p>
              ) : (
                <button
                  onClick={handleRest}
                  className="min-h-[44px] px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm cursor-pointer"
                >
                  Rest & Heal ({innCost} Gold)
                </button>
              )}
            </div>
          )}

          {tab === 'bounty' && (
            <div className="space-y-3">
              <p className="text-xs text-stone-400">
                Town Bounty Board contracts reward Gold, XP, and Reputation.
              </p>
              {town.bountyIds.map((bId) => {
                const q = QUESTS[bId];
                if (!q) return null;
                const aq = player.activeQuests.find((a) => a.questId === bId);
                return (
                  <div
                    key={bId}
                    className="p-4 rounded-lg bg-[#0b0d14] border border-stone-800 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-stone-100 text-sm">{q.title}</div>
                      <div className="text-xs text-stone-400 mt-0.5">{q.description}</div>
                      <div className="text-xs text-amber-300 mt-1 font-mono-nums">
                        Reward: {q.rewardGold}G · {q.rewardXp} XP · Rep {q.rewardRep >= 0 ? `+${q.rewardRep}` : q.rewardRep}
                      </div>
                    </div>
                    {!aq ? (
                      <button
                        onClick={() => handleAcceptQuest(bId)}
                        className="min-h-[40px] px-4 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs cursor-pointer"
                      >
                        Take Bounty
                      </button>
                    ) : aq.turnedIn ? (
                      <span className="text-xs text-emerald-400 font-semibold">Claimed</span>
                    ) : aq.completed ? (
                      <button
                        onClick={() => handleTurnIn(bId)}
                        className="min-h-[40px] px-4 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-bold text-xs cursor-pointer"
                      >
                        Turn In Bounty
                      </button>
                    ) : (
                      <span className="text-xs text-sky-300 font-mono-nums">
                        {aq.progress}/{q.objective.required}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'smith' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2.5">
                <h3 className="font-display font-bold text-stone-100">Temper Gear (+1 to +10)</h3>
                {player.inventory
                  .filter((i) => {
                    const c = ITEMS[i.templateId]?.category;
                    return c === 'weapon' || c === 'armor' || c === 'accessory';
                  })
                  .map((inv) => {
                    const tpl = ITEMS[inv.templateId];
                    if (!tpl) return null;
                    const cost = Math.round(
                      TIER_META[tpl.tier].temperBaseCost * (1 + inv.temperLevel * 0.45)
                    );
                    return (
                      <div
                        key={inv.uid}
                        className="p-3 rounded-lg bg-[#0b0d14] border border-stone-800 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-sm font-semibold text-stone-100">
                            {tpl.name} +{inv.temperLevel}
                          </div>
                          <div className="text-xs text-stone-400">{tpl.tier}</div>
                        </div>
                        <button
                          disabled={inv.temperLevel >= 10}
                          onClick={() => {
                            const res = temperEquipment(player, inv.uid);
                            if (res.ok) {
                              soundEngine.sfx('parry');
                              onUpdatePlayer(res.player);
                            }
                            setNotice(res.message);
                          }}
                          className="min-h-[40px] px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-stone-950 font-bold text-xs cursor-pointer"
                        >
                          {inv.temperLevel >= 10 ? 'MAX' : `Temper ${cost}G`}
                        </button>
                      </div>
                    );
                  })}
              </div>

              <div className="space-y-2.5">
                <h3 className="font-display font-bold text-stone-100">Forge & Craft</h3>
                {CRAFTING_RECIPES.map((rec) => {
                  const resTpl = ITEMS[rec.resultTemplateId];
                  if (!resTpl) return null;
                  return (
                    <div
                      key={rec.id}
                      className="p-3 rounded-lg bg-[#0b0d14] border border-stone-800 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-semibold text-stone-100">
                          {resTpl.name}{' '}
                          <span className={`text-xs ${TIER_META[resTpl.tier].color}`}>
                            ({resTpl.tier})
                          </span>
                        </div>
                        <div className="text-xs text-stone-400">
                          {rec.ingredients
                            .map((ing) => `${ITEMS[ing.templateId]?.name} x${ing.quantity}`)
                            .join(' + ')}{' '}
                          · {rec.goldCost}G
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          const res = craftItemByRecipe(player, rec.id);
                          if (res.ok) {
                            soundEngine.sfx('levelUp');
                            onUpdatePlayer(res.player);
                          }
                          setNotice(res.message);
                        }}
                        className="min-h-[40px] px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs shrink-0 cursor-pointer"
                      >
                        Forge
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'fusion' && (
            <div className="p-4 rounded-lg bg-[#0b0d14] border border-stone-800 space-y-4">
              <div>
                <h3 className="font-display font-bold text-amber-200">Relic & Rune Fusion Altar</h3>
                <p className="text-xs text-stone-400 mt-1">
                  Combine two items of the same category (Weapons, Armor, Accessories, or Runes) to
                  forge a higher-tier item!
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-stone-300 mb-1">First Vessel</label>
                  <select
                    value={fusePickA}
                    onChange={(e) => setFusePickA(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-lg bg-[#121624] border border-stone-700 text-sm text-stone-100"
                  >
                    <option value="">Select item...</option>
                    {fuseableItems.map((i) => (
                      <option key={i.uid} value={i.uid}>
                        [{ITEMS[i.templateId]?.tier}] {ITEMS[i.templateId]?.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-stone-300 mb-1">Second Vessel</label>
                  <select
                    value={fusePickB}
                    onChange={(e) => setFusePickB(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-lg bg-[#121624] border border-stone-700 text-sm text-stone-100"
                  >
                    <option value="">Select item...</option>
                    {fuseableItems.map((i) => (
                      <option key={i.uid} value={i.uid}>
                        [{ITEMS[i.templateId]?.tier}] {ITEMS[i.templateId]?.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                onClick={() => {
                  const res = fuseTwoItems(player, fusePickA, fusePickB);
                  if (res.ok) {
                    soundEngine.sfx('light');
                    onUpdatePlayer(res.player);
                    setFusePickA('');
                    setFusePickB('');
                  }
                  setNotice(res.message);
                }}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-sm cursor-pointer"
              >
                Fuse Items
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
