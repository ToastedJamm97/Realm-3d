import React from 'react';
import { Crown, Skull, RotateCcw, Home } from 'lucide-react';
import { getReputationTitle } from '../game/data';
import { PlayerState } from '../game/types';

interface EndingModalProps {
  mode: 'VICTORY' | 'GAME_OVER';
  player: PlayerState;
  onContinueExploring?: () => void;
  onRespawnAtInn?: () => void;
  onReturnTitle: () => void;
}

export const EndingModal: React.FC<EndingModalProps> = ({
  mode,
  player,
  onContinueExploring,
  onRespawnAtInn,
  onReturnTitle,
}) => {
  const repMeta = getReputationTitle(player.reputation);

  const endingTitle =
    player.reputation >= 35
      ? 'Chapter Complete: Savior of the Realms'
      : player.reputation <= -35
        ? 'Chapter Complete: Lord of the Dead Realm'
        : 'Chapter Complete: Sovereign Wanderer';

  const endingText =
    player.reputation >= 35
      ? 'With Sovereign Malakor vanquished and light restored across the ten towns, songs of your heroism echo from Oakhaven to Sunspire.'
      : player.reputation <= -35
        ? 'Malakor falls before your shadow wrath, and the Dead Realm bends its knee to a ruthless new master.'
        : 'Neither bound by Sunspire’s crowns nor broken by the Dead Realm, you walk away a living legend.';

  return (
    <div className="fixed inset-0 z-50 bg-[#07090f]/95 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#121624] border border-amber-500/40 rounded-xl p-6 sm:p-8 text-center space-y-5 shadow-2xl">
        <div className="w-14 h-14 mx-auto rounded-full bg-[#0b0d14] border border-stone-700 flex items-center justify-center">
          {mode === 'VICTORY' ? (
            <Crown className="w-7 h-7 text-amber-300" />
          ) : (
            <Skull className="w-7 h-7 text-rose-400" />
          )}
        </div>

        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-amber-200">
            {mode === 'VICTORY' ? endingTitle : 'Fallen in the Realms'}
          </h2>
          <p className="text-sm text-stone-300 mt-2 leading-relaxed">
            {mode === 'VICTORY'
              ? endingText
              : `${player.name} fell in battle. Rest at your last bound town inn to recover, or return to the Title Screen.`}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs bg-[#0b0d14] border border-stone-800 rounded-lg p-4 font-mono-nums text-left">
          <div>Level: <span className="text-amber-300">{player.level}</span></div>
          <div>Alignment: <span className={repMeta.colorClass}>{repMeta.label}</span></div>
          <div>Towns Found: <span className="text-stone-200">{player.discoveredTownIds.length}/10</span></div>
          <div>Beasts Sealed: <span className="text-emerald-300">{player.sealedBeastIds.length}/8</span></div>
          <div>Foes Defeated: <span className="text-stone-200">{player.enemiesDefeated}</span></div>
          <div>Gold: <span className="text-amber-300">{player.gold}</span></div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          {mode === 'VICTORY' && onContinueExploring && (
            <button
              onClick={onContinueExploring}
              className="min-h-[46px] px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-sm cursor-pointer"
            >
              Continue Free Roam
            </button>
          )}
          {mode === 'GAME_OVER' && onRespawnAtInn && (
            <button
              onClick={onRespawnAtInn}
              className="min-h-[46px] px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Respawn at Last Inn
            </button>
          )}
          <button
            onClick={onReturnTitle}
            className="min-h-[46px] px-5 py-2.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            Title Screen
          </button>
        </div>
      </div>
    </div>
  );
};
