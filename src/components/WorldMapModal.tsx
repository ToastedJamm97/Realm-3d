import React, { useEffect, useRef } from 'react';
import { X, Compass } from 'lucide-react';
import { PORTALS, STATIC_WORLD_ENTITIES, TAILED_BEASTS, TOWNS } from '../game/data';
import { getWorldMap, REGION_INFO } from '../game/world';
import { PlayerState } from '../game/types';

interface WorldMapModalProps {
  player: PlayerState;
  onFastTravel: (townId: string) => void;
  onClose: () => void;
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  player,
  onFastTravel,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const regionCfg = REGION_INFO[player.region];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const map = getWorldMap(player.region);
    const scaleX = canvas.width / map.width;
    const scaleY = canvas.height / map.height;

    const tileColor: Record<string, string> = {
      grass: '#2f5e35',
      forest: '#224729',
      tree: '#164e26',
      road: '#8a7558',
      bridge: '#a16207',
      water: '#1e40af',
      sand: '#c29b61',
      mountain: '#52525b',
      snow: '#cbd5e1',
      ash: '#2a2230',
      lava_crack: '#dc2626',
      wall: '#1e1b29',
      floor_stone: '#475569',
      town_plaza: '#a89070',
      town_gate: '#f59e0b',
      portal: '#a855f7',
      dead_ground: '#3b1c54',
      dead_void: '#09040f',
    };

    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        ctx.fillStyle = tileColor[map.tiles[y][x]] || '#111';
        ctx.fillRect(x * scaleX, y * scaleY, Math.ceil(scaleX), Math.ceil(scaleY));
      }
    }

    // Draw Region Activities (Chests, Ore Veins, Shrines, Campfires, Trials, Field NPCs)
    for (const ent of STATIC_WORLD_ENTITIES) {
      if (ent.region !== player.region) continue;
      const ex = ent.x * scaleX;
      const ey = ent.y * scaleY;

      if (ent.kind === 'chest' && !player.openedChestIds.includes(ent.id)) {
        ctx.fillStyle = '#fde047';
        ctx.fillRect(ex - 2.5, ey - 2.5, 5, 5);
      } else if (ent.kind === 'ore_vein') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(ex - 2.5, ey - 2.5, 5, 5);
      } else if (ent.kind === 'campfire' || ent.kind === 'shrine') {
        ctx.fillStyle = ent.kind === 'campfire' ? '#fb923c' : '#67e8f9';
        ctx.beginPath();
        ctx.arc(ex, ey, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.kind === 'trial_obelisk') {
        const cleared = (player.completedTrialIds || []).includes(ent.id);
        ctx.fillStyle = cleared ? '#34d399' : '#f59e0b';
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-4, -4, 8, 8);
        ctx.restore();
      } else if (ent.kind === 'field_npc') {
        ctx.fillStyle = '#2dd4bf';
        ctx.beginPath();
        ctx.arc(ex, ey, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw Towns & Cities
    for (const t of TOWNS) {
      if (t.region !== player.region) continue;
      const tx = t.x * scaleX;
      const ty = t.y * scaleY;
      const halfSz = t.kind === 'Capital' ? 7 : t.kind === 'Road Village' ? 4 : 5;
      ctx.fillStyle = player.discoveredTownIds.includes(t.id) ? '#fbbf24' : '#94a3b8';
      ctx.fillRect(tx - halfSz, ty - halfSz, halfSz * 2, halfSz * 2);
      ctx.strokeStyle = '#090b10';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tx - halfSz, ty - halfSz, halfSz * 2, halfSz * 2);
      if (t.kind === 'Capital') {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1;
        ctx.strokeRect(tx - halfSz - 2, ty - halfSz - 2, halfSz * 2 + 4, halfSz * 2 + 4);
      }
      ctx.font = t.kind === 'Capital' ? 'bold 12px sans-serif' : 'bold 11px sans-serif';
      ctx.fillStyle = '#fef3c7';
      ctx.fillText(t.name, tx + halfSz + 4, ty + 4);
    }

    // Draw Portals
    for (const p of PORTALS) {
      if (p.fromRegion !== player.region) continue;
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.arc(p.fromX * scaleX, p.fromY * scaleY, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw Unsealed Tailed Beasts in region
    for (const b of TAILED_BEASTS) {
      if (b.region !== player.region || player.sealedBeastIds.includes(b.id)) continue;
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(b.x * scaleX, b.y * scaleY, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player Marker
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(player.x * scaleX, player.y * scaleY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }, [player]);

  const totalTrials = STATIC_WORLD_ENTITIES.filter((e) => e.kind === 'trial_obelisk').length;
  const clearedTrials = (player.completedTrialIds || []).length;
  const totalChests = STATIC_WORLD_ENTITIES.filter((e) => e.kind === 'chest').length;

  return (
    <div className="fixed inset-0 z-40 bg-[#080a10]/90 flex items-center justify-center p-2.5 sm:p-6">
      <div className="w-full max-w-5xl max-h-[92dvh] bg-[#121624] border border-amber-500/30 rounded-xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-[#0c0f19] border-b border-stone-800 flex items-center justify-between">
          <div>
            <div className="text-xs text-amber-300 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" /> {regionCfg.name} ({regionCfg.width}×{regionCfg.height})
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-stone-100">
              {regionCfg.subtitle}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close map"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          <div className="rounded-lg overflow-hidden border border-stone-800 bg-[#090b10]">
            <canvas
              ref={canvasRef}
              width={900}
              height={600}
              className="w-full h-auto pixelated"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-stone-300 border-b border-stone-800/80 pb-3">
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              <span>Blue Dot: You</span>
              <span className="text-amber-300">Gold Square: Town</span>
              <span className="text-purple-300">Violet Circle: Portal</span>
              <span className="text-rose-400">Crimson Dot: Tailed Beast</span>
              <span className="text-amber-400">Diamond: Combat Trial</span>
              <span className="text-sky-400">Cyan Square: Ore Vein</span>
              <span className="text-yellow-300">Yellow Square: Chest</span>
              <span className="text-teal-300">Teal Dot: Traveler</span>
            </div>
            <div className="font-mono-nums text-[11px] text-stone-400">
              Towns {player.discoveredTownIds.length}/10 · Beasts {player.sealedBeastIds.length}/8 · Trials {clearedTrials}/{totalTrials} · Chests {player.openedChestIds.length}/{totalChests}
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-bold text-amber-200 mb-2">
              Fast Travel (Discovered Towns)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {TOWNS.map((t) => {
                const discovered = player.discoveredTownIds.includes(t.id);
                return (
                  <button
                    key={t.id}
                    disabled={!discovered}
                    onClick={() => onFastTravel(t.id)}
                    className={`min-h-[42px] px-2.5 py-2 rounded-lg text-xs font-semibold text-left border transition-colors ${
                      discovered
                        ? 'bg-[#0b0d14] border-amber-500/40 hover:bg-stone-800 text-stone-100 cursor-pointer'
                        : 'bg-[#0b0d14]/40 border-stone-800 text-stone-600 cursor-not-allowed'
                    }`}
                  >
                    <div className="truncate">{t.name}</div>
                    <div className="text-[10px] text-stone-400 truncate">
                      {discovered ? t.kind : 'Undiscovered'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
