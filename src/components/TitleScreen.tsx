import React, { useState } from 'react';
import { Volume2, VolumeX, Play, RotateCcw, FolderOpen, Compass } from 'lucide-react';
import { getSaveSlots, loadAuto } from '../game/save';
import { PlayerState, SaveSlotSummary } from '../game/types';
import { getReputationTitle } from '../game/data';

interface TitleScreenProps {
  onStartNew: (name: string, path: 'Light' | 'Dark') => void;
  onLoadPlayer: (player: PlayerState) => void;
  muted: boolean;
  onToggleMute: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStartNew,
  onLoadPlayer,
  muted,
  onToggleMute,
}) => {
  const [name, setName] = useState('Danzo');
  const [originPath, setOriginPath] = useState<'Light' | 'Dark'>('Dark');
  const [showLoad, setShowLoad] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const autoSave = loadAuto();
  const slots: SaveSlotSummary[] = getSaveSlots();

  return (
    <div className="relative w-full h-[100dvh] overflow-y-auto bg-[#0b0d14] text-stone-100 flex flex-col">
      {/* Background Vista */}
      <div className="absolute inset-0 pointer-events-none">
        <img
          src="/src/assets/images/title_realms_vista_1797312045805.jpg"
          alt="Pixel-art fantasy valley overlooking castle spires and Dead Realm rift"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b0d14] via-[#0b0d14]/75 to-[#0b0d14]/55" />
      </div>

      {/* Top Bar */}
      <header className="relative z-10 flex items-center justify-between px-5 sm:px-10 py-4 border-b border-amber-500/15 bg-[#0b0d14]/70 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <img
            src="/src/assets/images/crest_realms_emblem_1797312044802.jpg"
            alt="Realms Crest"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-md border border-amber-400/40 object-cover"
          />
          <span className="font-display text-xl font-bold tracking-wider text-amber-200 whitespace-nowrap">
            REALMS
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setShowGuide((v) => !v);
              setShowLoad(false);
            }}
            className="px-3 py-2 min-h-[44px] text-sm font-medium text-stone-200 hover:text-amber-200 transition-colors whitespace-nowrap"
          >
            World Guide
          </button>
          <button
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-stone-700/80 bg-stone-900/80 text-stone-200 hover:border-amber-500/50 transition-colors"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5 text-amber-300" />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 py-6">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Hero Column */}
          <div className="lg:col-span-7 flex flex-col justify-center bg-[#121521]/88 backdrop-blur-md border border-amber-500/20 rounded-xl p-6 sm:p-8 shadow-2xl">
            <div className="text-xs font-medium text-amber-300/90 tracking-wide mb-2">
              Open-World 3D Fantasy RPG · Desktop & Mobile
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-amber-100 tracking-tight mb-3">
              Forge Your Legend Across Ten Towns
            </h1>
            <p className="text-stone-300 text-sm sm:text-base leading-relaxed mb-6 max-w-2xl">
              Begin as an unknown Level-1 wanderer in Oakhaven. Roam rival kingdoms, road
              villages, dungeons, and the Dead Realm. Master Light and Shadow magic, channel
              Berserker Fury, seal Eight Tailed Beasts, and choose the path of Hero or Villain.
            </p>

            {/* Character Setup */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
              <div>
                <label
                  htmlFor="wanderer-name"
                  className="block text-xs font-semibold text-stone-300 mb-1.5"
                >
                  Wanderer Name
                </label>
                <input
                  id="wanderer-name"
                  type="text"
                  maxLength={18}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-lg bg-[#0b0d14] border border-stone-700 text-stone-100 text-sm focus:outline-none focus:border-amber-400"
                  placeholder="Enter name..."
                />
              </div>
              <div>
                <span className="block text-xs font-semibold text-stone-300 mb-1.5">
                  Choose Your Path (Level 1)
                </span>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#0b0d14] border border-stone-800">
                  {(['Light', 'Dark'] as const).map((path) => (
                    <button
                      key={path}
                      type="button"
                      onClick={() => setOriginPath(path)}
                      className={`min-h-[38px] px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        originPath === path
                          ? path === 'Light'
                            ? 'bg-amber-400 text-stone-950'
                            : 'bg-purple-600 text-white'
                          : 'text-stone-400 hover:text-stone-100'
                      }`}
                    >
                      Path of {path}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="text-xs leading-relaxed mb-6 p-3 rounded-lg bg-[#0b0d14] border border-stone-800/90">
              {originPath === 'Light' ? (
                <span className="text-amber-200">
                  <strong className="text-amber-300">Path of Light:</strong> Awakens a radiant{' '}
                  <strong>Golden Aura & Sacred Halo</strong> that grow brighter with every level.
                  Uses Light & Martial Skill Tomes (Dark skills & Berserker Mode are sealed).
                </span>
              ) : (
                <span className="text-purple-200">
                  <strong className="text-purple-300">Path of Dark:</strong> Surges with a{' '}
                  <strong>Dark Purple Aura & Black Lightning</strong>, and unlocks exclusive{' '}
                  <strong>Berserker Mode</strong> (Fury meter). Uses Dark & Martial Skill Tomes
                  (Light skills are sealed).
                </span>
              )}
            </div>

            {/* Primary Actions */}
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => onStartNew(name, originPath)}
                className="flex-1 min-w-[180px] min-h-[48px] px-5 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Start New Adventure
              </button>

              {autoSave && (
                <button
                  onClick={() => onLoadPlayer(autoSave)}
                  className="min-h-[48px] px-5 py-3 rounded-lg bg-stone-800 hover:bg-stone-700 border border-amber-500/40 text-amber-200 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Continue (Lv.{autoSave.level})
                </button>
              )}

              <button
                onClick={() => {
                  setShowLoad((v) => !v);
                  setShowGuide(false);
                }}
                className="min-h-[48px] px-4 py-3 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <FolderOpen className="w-4 h-4" />
                Load Slot
              </button>
            </div>
          </div>

          {/* Right Panel: World Summary / Load Slots / Guide */}
          <div className="lg:col-span-5 bg-[#121521]/88 backdrop-blur-md border border-stone-800 rounded-xl p-6 flex flex-col justify-between">
            {showLoad ? (
              <div>
                <h2 className="font-display text-lg font-bold text-amber-200 mb-3">
                  Saved Adventures
                </h2>
                <div className="space-y-2.5">
                  {slots.map((slot) => (
                    <div
                      key={slot.slotIndex}
                      className="p-3.5 rounded-lg bg-[#0b0d14] border border-stone-800 flex items-center justify-between gap-3"
                    >
                      {slot.empty ? (
                        <span className="text-xs text-stone-500">
                          Slot {slot.slotIndex + 1} · Empty
                        </span>
                      ) : (
                        <>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-stone-100 truncate">
                              {slot.name} · Lv.{slot.level}
                            </div>
                            <div className="text-xs text-stone-400">
                              {slot.townName} · Beasts {slot.beastsCount}/8 ·{' '}
                              <span className={getReputationTitle(slot.reputation || 0).colorClass}>
                                {getReputationTitle(slot.reputation || 0).label}
                              </span>
                            </div>
                            <div className="text-[11px] text-stone-500">{slot.savedAt}</div>
                          </div>
                          <button
                            onClick={() => slot.player && onLoadPlayer(slot.player)}
                            className="min-h-[40px] px-3.5 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-xs whitespace-nowrap cursor-pointer"
                          >
                            Load
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : showGuide ? (
              <div className="space-y-3 text-xs text-stone-300 leading-relaxed">
                <h2 className="font-display text-lg font-bold text-amber-200">
                  Explorer’s Field Manual
                </h2>
                <p>
                  <strong className="text-stone-100">Movement & Camera:</strong> WASD / Arrow Keys
                  on desktop, or the on-screen thumbstick on mobile. Drag anywhere on the view to
                  orbit the camera. Press <span className="font-mono-nums text-amber-300">E</span> or
                  tap <span className="text-amber-300">Interact</span> at towns, portals, chests,
                  and shrines.
                </p>
                <p>
                  <strong className="text-stone-100">Real-Time Free Fighting:</strong> Engage enemies,
                  bosses, and Tailed Beasts directly in the 3D world! Use{' '}
                  <span className="text-purple-300">Strike</span> (Space/J), hold{' '}
                  <span className="text-sky-300">Void Step</span> (Shift/L) to charge dash distance
                  and lightning damage, and hold{' '}
                  <span className="text-amber-300">Guard/Parry</span> (F/K) on a telegraph flash to
                  parry and stun. Dark Path builds <span className="text-rose-400">Fury</span> to
                  enter Berserker Mode.
                </p>
                <p>
                  <strong className="text-stone-100">Skill Tomes & Underworld:</strong> Loot or buy{' '}
                  <span className="text-amber-200">Bronze to God</span> Skill Tomes matching your
                  chosen Light or Dark Path, or enter the Underworld to fight the undead and claim
                  the <span className="text-rose-300">Forbidden Devil&apos;s Grimoire</span>.
                </p>
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-3.5 mb-4 pb-3.5 border-b border-stone-800/80">
                  <div className="w-16 h-20 rounded-lg overflow-hidden border border-purple-500/40 bg-[#0b0d14] shrink-0">
                    <img
                      src="/assets/aistudio/file_00000000111071f7b1d9fc5edba23129_73c79e57.png"
                      alt="Danzo Henshino — The Black Flash"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-purple-300">
                      Featured Hero · Kurogankai Bearer
                    </div>
                    <div className="font-display text-base font-bold text-stone-100 truncate">
                      Danzo Henshino
                    </div>
                    <div className="text-[11px] text-stone-400">
                      Hidden Jade · Raikō Katana · Black Lightning
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold mb-3">
                  <Compass className="w-4 h-4" />
                  <span>World Highlights</span>
                </div>
                <div className="space-y-3 text-xs text-stone-300">
                  <div className="pb-2.5 border-b border-stone-800/80">
                    <div className="font-semibold text-stone-100">10 Towns & Rival Kingdoms</div>
                    <div className="text-stone-400 mt-0.5">
                      Oakhaven, Millbrook, Sunspire, Amberfield, Port Brine, Ironhold, Frostgate,
                      Thornwick, Vaelkor, and Ashenford.
                    </div>
                  </div>
                  <div className="pb-2.5 border-b border-stone-800/80">
                    <div className="font-semibold text-stone-100">Hero to Villain Reputation</div>
                    <div className="text-stone-400 mt-0.5">
                      Your choices reshape shop prices, inn access, NPC dialogue, and send Royal
                      Marshals or Shadow Hunters after you.
                    </div>
                  </div>
                  <div className="pb-2.5 border-b border-stone-800/80">
                    <div className="font-semibold text-stone-100">Eight Tailed Beasts</div>
                    <div className="text-stone-400 mt-0.5">
                      Track and seal 1-Tail through 8-Tail guardians across dungeons and the Dead
                      Realm to unlock permanent spirit powers.
                    </div>
                  </div>
                  <div>
                    <div className="font-semibold text-stone-100">
                      Bronze–God Skill Tomes & Underworld Grimoire
                    </div>
                    <div className="text-stone-400 mt-0.5">
                      Collect Skill Tomes from battles and shops, temper gear to +10, and battle the
                      Underworld undead to retrieve the Forbidden Devil&apos;s Grimoire.
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-5 pt-3 border-t border-stone-800/80 flex items-center justify-between text-[11px] text-stone-500">
              <span>Controls: WASD · Space Strike · F Parry · Shift Step · E Act</span>
              <span>Auto-Saves Locally</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
