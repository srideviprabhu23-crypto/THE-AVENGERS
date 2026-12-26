import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Shield, Swords, Volume2, VolumeX } from 'lucide-react';
import { EnemyAvatar, HeroAvatar } from './components/CharacterAvatar';
import { GameHud } from './components/GameHud';
import { soundEngine } from './game/audio';
import {
  ENEMIES,
  HERO_LIST,
  HEROES,
  INFINITY_STONE_LIST,
  INFINITY_STONES,
  STAGES,
  TITLE_BACKDROP_PATH,
  VILLAIN_SHOWCASE,
} from './game/data';
import { EndgameEngine } from './game/engine';
import { AVENGERS_LOGO_PATH, USER_AVENGERS_ART } from './game/sprites';
import { loadProgress, saveProgress } from './game/storage';
import type {
  GameMode,
  GamePhase,
  HeroId,
  HudSnapshot,
  SavedProgress,
  StageId,
} from './game/types';

function formatTime(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<EndgameEngine | null>(null);

  const [progress, setProgress] = useState<SavedProgress>(() => {
    const p = loadProgress();
    soundEngine.setMuted(p.muted);
    return p;
  });
  const [selectedTeam, setSelectedTeam] = useState<HeroId[]>(() => progress.selectedTeam);
  const [selectedStageId, setSelectedStageId] = useState<StageId>('nyc');
  const [activeTab, setActiveTab] = useState<'team' | 'locations' | 'villains'>('team');
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [summaryInfo, setSummaryInfo] = useState<{
    mode: GameMode;
    stageId?: StageId;
    score: number;
    maxCombo: number;
    defeatedCount: number;
    elapsedSeconds: number;
    stoneEarned?: string | null;
  } | null>(null);

  const persistUpdate = useCallback((updater: (prev: SavedProgress) => SavedProgress) => {
    setProgress((prev) => {
      const next = updater(prev);
      saveProgress(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new EndgameEngine(canvas, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
        setPhase(snapshot.phase);
      },
      onStageCleared: (info) => {
        setSummaryInfo({
          mode: info.mode,
          stageId: info.stageId,
          score: info.score,
          maxCombo: info.maxCombo,
          defeatedCount: info.defeatedCount,
          elapsedSeconds: info.elapsedSeconds,
          stoneEarned: info.stoneEarned,
        });
        setPhase('STAGE_CLEAR');
        persistUpdate((prev) => ({
          ...prev,
          highScore: Math.max(prev.highScore, info.score),
          bestCombo: Math.max(prev.bestCombo, info.maxCombo),
          clearedStages: prev.clearedStages.includes(info.stageId)
            ? prev.clearedStages
            : [...prev.clearedStages, info.stageId],
          collectedStones:
            info.stoneEarned && !prev.collectedStones.includes(info.stoneEarned)
              ? [...prev.collectedStones, info.stoneEarned]
              : prev.collectedStones,
          defeatedBosses: Array.from(new Set([...prev.defeatedBosses, ...info.defeatedBosses])),
        }));
      },
      onGameOver: (info) => {
        setSummaryInfo({
          mode: 'campaign',
          score: info.score,
          maxCombo: info.maxCombo,
          defeatedCount: info.defeatedCount,
          elapsedSeconds: info.elapsedSeconds,
        });
        setPhase('GAME_OVER');
        persistUpdate((prev) => ({
          ...prev,
          highScore: Math.max(prev.highScore, info.score),
          bestCombo: Math.max(prev.bestCombo, info.maxCombo),
        }));
      },
      onVictory: (info) => {
        setSummaryInfo({
          mode: info.mode,
          score: info.score,
          maxCombo: info.maxCombo,
          defeatedCount: info.defeatedCount,
          elapsedSeconds: info.elapsedSeconds,
          stoneEarned: info.stoneEarned,
        });
        setPhase('VICTORY');
        persistUpdate((prev) => ({
          ...prev,
          highScore: Math.max(prev.highScore, info.score),
          bestCombo: Math.max(prev.bestCombo, info.maxCombo),
          bossRushCleared: prev.bossRushCleared || info.mode === 'boss_rush',
          clearedStages:
            info.mode === 'campaign' && !prev.clearedStages.includes('sanctuary_bridge')
              ? [...prev.clearedStages, 'sanctuary_bridge']
              : prev.clearedStages,
          collectedStones:
            info.stoneEarned && !prev.collectedStones.includes(info.stoneEarned)
              ? [...prev.collectedStones, info.stoneEarned]
              : prev.collectedStones,
          defeatedBosses: Array.from(new Set([...prev.defeatedBosses, ...info.defeatedBosses])),
        }));
      },
    });

    engineRef.current = engine;
    engine.startLoop();

    const onResize = () => engine.resize();
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      engine.handleKeyDown(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => engine.handleKeyUp(e.code);

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      engine.destroy();
      engineRef.current = null;
    };
  }, [persistUpdate]);

  const toggleMute = () => {
    const nextMuted = !soundEngine.isMuted();
    soundEngine.setMuted(nextMuted);
    persistUpdate((prev) => ({ ...prev, muted: nextMuted }));
    setHud((prev) => (prev ? { ...prev, muted: nextMuted } : prev));
  };

  const handleToggleHero = (heroId: HeroId) => {
    soundEngine.click();
    setSelectedTeam((prev) => {
      let next: HeroId[];
      if (prev.includes(heroId)) {
        if (prev.length === 1) return prev;
        next = prev.filter((id) => id !== heroId);
      } else if (prev.length < 3) {
        next = [...prev, heroId];
      } else {
        // Replace the oldest third slot cleanly
        next = [prev[0], prev[1], heroId];
      }
      if (next.length === 3) {
        persistUpdate((p) => ({ ...p, selectedTeam: next }));
      }
      return next;
    });
  };

  const launchGame = (stageId: StageId, mode: GameMode) => {
    const finalTeam: HeroId[] = [...selectedTeam];
    for (const fallback of HERO_LIST) {
      if (finalTeam.length >= 3) break;
      if (!finalTeam.includes(fallback)) finalTeam.push(fallback);
    }
    setSelectedTeam(finalTeam);
    persistUpdate((p) => ({ ...p, selectedTeam: finalTeam }));
    setSummaryInfo(null);
    setSelectedStageId(stageId);
    engineRef.current?.startGame(finalTeam, stageId, mode);
    setPhase('PLAYING');
  };

  const handleNextStage = () => {
    const idx = STAGES.findIndex((s) => s.id === (summaryInfo?.stageId ?? selectedStageId));
    const nextStage = STAGES[Math.min(STAGES.length - 1, idx + 1)];
    launchGame(nextStage.id, 'campaign');
  };

  const returnToTitle = () => {
    soundEngine.click();
    engineRef.current?.setPhase('TITLE_MENU');
    setPhase('TITLE_MENU');
  };

  const activeStageDef = STAGES.find((s) => s.id === selectedStageId) ?? STAGES[0];
  const primaryHeroDef = HEROES[selectedTeam[0] ?? 'iron_man'];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#090D16] text-slate-100">
      {/* Live Full-Viewport Battle Canvas */}
      <canvas
        ref={canvasRef}
        onClick={() => {
          if (phase === 'PLAYING') engineRef.current?.triggerPrimaryAttack();
        }}
        onContextMenu={(e) => {
          if (phase === 'PLAYING') {
            e.preventDefault();
            engineRef.current?.triggerSpecial();
          }
        }}
        className="block h-full w-full"
      />

      {/* TITLE MENU SCREEN */}
      {phase === 'TITLE_MENU' && (
        <div className="absolute inset-0 flex flex-col overflow-hidden">
          {/* Iconic Backdrop Image */}
          <img
            src={TITLE_BACKDROP_PATH}
            alt="Ruined battlefield beneath Sanctuary II"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#090D16]/75 via-[#090D16]/65 to-[#090D16]/95" />

          {/* Clean Top Header */}
          <header className="relative z-10 flex items-center justify-between gap-8 px-5 py-3.5 sm:px-8 border-b border-white/10">
            <span className="font-display text-xl font-bold tracking-wide text-white whitespace-nowrap shrink-0">
              Avengers: Endgame
            </span>
            <nav className="hidden sm:flex items-center gap-6 text-sm font-medium text-slate-300">
              <button
                onClick={() => setActiveTab('team')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                  activeTab === 'team' ? 'text-amber-400 border-b border-amber-400' : 'hover:text-white'
                }`}
              >
                Avengers Roster
              </button>
              <button
                onClick={() => setActiveTab('locations')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                  activeTab === 'locations' ? 'text-amber-400 border-b border-amber-400' : 'hover:text-white'
                }`}
              >
                Locations
              </button>
              <button
                onClick={() => setActiveTab('villains')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                  activeTab === 'villains' ? 'text-amber-400 border-b border-amber-400' : 'hover:text-white'
                }`}
              >
                Villains
              </button>
            </nav>
            <button
              onClick={toggleMute}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-[#090D16]/60 text-slate-200 hover:border-white/40 cursor-pointer shrink-0"
              aria-label={progress.muted ? 'Unmute audio' : 'Mute audio'}
            >
              {progress.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </header>

          {/* Main Content Split */}
          <main className="relative z-10 flex flex-1 min-h-0 flex-col justify-between gap-4 px-5 py-4 sm:px-8 sm:py-5 overflow-y-auto roster-scroll">
            {/* Hero Title & Primary Actions */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="flex items-center gap-4">
                <img
                  src={USER_AVENGERS_ART}
                  alt="Avengers lineup"
                  referrerPolicy="no-referrer"
                  className="hidden sm:block h-20 w-20 md:h-24 md:w-24 shrink-0 rounded-lg object-cover border border-white/15 bg-black"
                />
                <div>
                  <img
                    src={AVENGERS_LOGO_PATH}
                    alt="The Avengers"
                    referrerPolicy="no-referrer"
                    className="h-12 sm:h-16 w-auto object-contain mb-1 drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]"
                  />
                  <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[0.95] [text-wrap:balance]">
                    Endgame: Battle for the Universe
                  </h1>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-300">
                    <span>14 Playable Avengers</span>
                    <span aria-hidden="true">·</span>
                    <span>Thanos & The Black Order</span>
                    <span aria-hidden="true">·</span>
                    <span>New York City & Sanctuary II</span>
                    {progress.highScore > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num text-amber-300">
                          Best {progress.highScore.toLocaleString()}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  onClick={() => launchGame(selectedStageId, 'campaign')}
                  className="flex items-center gap-2 rounded-lg bg-amber-500 px-6 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Start {activeStageDef.name}</span>
                </button>
                <button
                  onClick={() => launchGame('sanctuary_bridge', 'boss_rush')}
                  className="flex items-center gap-2 rounded-lg border border-white/25 bg-[#090D16]/75 px-5 py-3 text-sm font-semibold text-white transition-colors hover:border-amber-400/70 hover:bg-white/10 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Swords className="h-4 w-4 text-amber-400" />
                  <span>Boss Rush</span>
                </button>
              </div>
            </div>

            {/* Mobile Tab Switcher */}
            <div className="flex sm:hidden items-center gap-1 rounded-lg bg-[#090D16]/80 p-1 border border-white/10">
              {(['team', 'locations', 'villains'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`flex-1 rounded-md py-1.5 text-xs font-semibold capitalize whitespace-nowrap ${
                    activeTab === tab ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Active Tab Panel */}
            <div className="flex-1 min-h-0 flex flex-col gap-3">
              {activeTab === 'team' && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                    <span>
                      Select your 3-hero strike team (press 1, 2, 3 during combat to switch). Leading with{' '}
                      <strong className="text-white">{primaryHeroDef.name}</strong>.
                    </span>
                    <div className="flex items-center gap-3">
                      {selectedTeam.map((id, i) => (
                        <span key={id} className="font-medium text-amber-300 whitespace-nowrap">
                          {i + 1}. {HEROES[id].name}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-7 gap-2.5 overflow-y-auto roster-scroll pr-1">
                    {HERO_LIST.map((heroId) => {
                      const def = HEROES[heroId];
                      const slotIdx = selectedTeam.indexOf(heroId);
                      const isSelected = slotIdx >= 0;
                      return (
                        <button
                          key={heroId}
                          onClick={() => handleToggleHero(heroId)}
                          className={`group flex flex-col items-start gap-2 rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-amber-400 bg-amber-500/15'
                              : 'border-white/10 bg-[#090D16]/75 hover:border-white/35 hover:bg-slate-900/80'
                          }`}
                        >
                          <div className="flex w-full items-start justify-between gap-1">
                            <HeroAvatar heroId={heroId} size={48} className="border border-white/10" />
                            <span
                              className={`font-mono-num text-xs font-bold ${
                                isSelected ? 'text-amber-400' : 'text-slate-500'
                              }`}
                            >
                              {isSelected ? `#${slotIdx + 1}` : def.role.slice(0, 3)}
                            </span>
                          </div>
                          <div className="w-full min-w-0">
                            <div className="font-display text-base font-bold leading-tight text-white truncate">
                              {def.name}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">{def.specialName}</div>
                            <div className="mt-1 flex items-center gap-1.5 font-mono-num text-[10px] text-slate-300">
                              <span>HP {def.maxHp}</span>
                              <span aria-hidden="true">·</span>
                              <span>ATK {def.attack}</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {activeTab === 'locations' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {STAGES.map((stage) => {
                    const isSelected = stage.id === selectedStageId;
                    const cleared = progress.clearedStages.includes(stage.id);
                    const stone = INFINITY_STONES[stage.stoneReward];
                    return (
                      <button
                        key={stage.id}
                        onClick={() => {
                          soundEngine.click();
                          setSelectedStageId(stage.id);
                        }}
                        className={`group flex flex-col overflow-hidden rounded-lg border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-amber-400 bg-[#0F172A]/90'
                            : 'border-white/10 bg-[#090D16]/80 hover:border-white/35'
                        }`}
                      >
                        <div className="relative h-36 w-full overflow-hidden bg-slate-900">
                          <img
                            src={stage.imagePath}
                            alt={stage.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#090D16] via-transparent to-transparent" />
                          <div className="absolute bottom-2 left-3 right-3 flex items-baseline justify-between gap-2">
                            <span className="font-display text-xl font-bold text-white">
                              0{stage.index}. {stage.name}
                            </span>
                            {cleared && <span className="text-[11px] font-semibold text-emerald-400">Cleared</span>}
                          </div>
                        </div>
                        <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                          <div>
                            <div className="text-xs text-slate-400">
                              {stage.location} · Boss: {stage.bossName}
                            </div>
                            <p className="mt-1.5 text-xs leading-relaxed text-slate-200">{stage.description}</p>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs">
                            <span style={{ color: stone.color }}>Reward: {stone.name}</span>
                            <span className="text-amber-300 font-semibold">
                              {isSelected ? 'Selected' : 'Choose'}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {activeTab === 'villains' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {VILLAIN_SHOWCASE.map((enemyId) => {
                    const def = ENEMIES[enemyId];
                    const defeated = progress.defeatedBosses.includes(enemyId);
                    return (
                      <div
                        key={enemyId}
                        className="flex items-center gap-3.5 rounded-lg border border-white/10 bg-[#090D16]/80 p-3.5"
                      >
                        <EnemyAvatar enemyId={enemyId} size={64} className="border border-white/15" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-display text-xl font-bold text-white truncate">
                              {def.name}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">
                              {defeated ? 'Defeated' : 'Active Threat'}
                            </span>
                          </div>
                          <div className="text-xs text-amber-300/90">{def.title}</div>
                          <div className="mt-1.5 flex items-center gap-2 font-mono-num text-[11px] text-slate-300">
                            <span>HP {def.maxHp}</span>
                            <span aria-hidden="true">·</span>
                            <span>DMG {def.damage}</span>
                            <span aria-hidden="true">·</span>
                            <span>{def.scoreValue} pts</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Bottom Strip: Infinity Stones & Controls */}
            <footer className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10 text-xs text-slate-300">
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex items-center gap-1.5 text-slate-200 font-semibold">
                  <Shield className="h-3.5 w-3.5 text-amber-400" />
                  <span>Infinity Stones ({progress.collectedStones.length}/6)</span>
                </span>
                <div className="flex items-center gap-2.5">
                  {INFINITY_STONE_LIST.map((sid) => {
                    const stone = INFINITY_STONES[sid];
                    const owned = progress.collectedStones.includes(sid);
                    return (
                      <span
                        key={sid}
                        className="flex items-center gap-1.5 text-xs"
                        style={{ color: owned ? stone.color : '#64748B' }}
                        title={stone.name}
                      >
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor: owned ? stone.color : 'rgba(100,116,139,0.35)',
                            boxShadow: owned ? `0 0 8px ${stone.glow}` : 'none',
                          }}
                        />
                        <span className="hidden md:inline">{stone.name.replace(' Stone', '')}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
              <div className="hidden lg:flex items-center gap-2 text-slate-400">
                <span>WASD Move</span>
                <span aria-hidden="true">·</span>
                <span>J Attack</span>
                <span aria-hidden="true">·</span>
                <span>K Special</span>
                <span aria-hidden="true">·</span>
                <span>Space Jump/Fly</span>
                <span aria-hidden="true">·</span>
                <span>Shift Dash</span>
                <span aria-hidden="true">·</span>
                <span>Q Ultimate</span>
              </div>
            </footer>
          </main>
        </div>
      )}

      {/* LIVE PLAYING HUD */}
      {phase === 'PLAYING' && hud && (
        <GameHud
          hud={hud}
          onPause={() => engineRef.current?.togglePause()}
          onToggleMute={toggleMute}
          onSwitchHero={(slot) => engineRef.current?.switchHero(slot)}
          onTriggerAttack={() => engineRef.current?.triggerPrimaryAttack()}
          onTriggerSpecial={() => engineRef.current?.triggerSpecial()}
          onTriggerUltimate={() => engineRef.current?.triggerUltimate()}
          onTriggerJump={() => engineRef.current?.triggerJump()}
          onTriggerDash={() => engineRef.current?.triggerDash()}
          onTriggerAssist={() => engineRef.current?.triggerAssist()}
          onVirtualMove={(x, y) => engineRef.current?.setVirtualMove(x, y)}
        />
      )}

      {/* PAUSE OVERLAY */}
      {phase === 'PAUSED' && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#090D16]/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#0F172A]/95 p-6 text-center">
            <h2 className="font-display text-4xl font-bold text-white">Paused</h2>
            <p className="mt-1 text-sm text-slate-300">
              {hud?.stageName} · Wave {(hud?.waveIndex ?? 0) + 1}/{hud?.totalWaves ?? 1}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-[#090D16]/70 p-4 text-left text-xs text-slate-300">
              <span>Move: WASD / Arrows</span>
              <span>Attack: J / Click</span>
              <span>Special: K / Right-Click</span>
              <span>Jump / Fly: Space</span>
              <span>Dash: Shift / L</span>
              <span>Ultimate: Q / U</span>
              <span>Assist: E / F</span>
              <span>Switch Hero: 1 / 2 / 3</span>
            </div>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                onClick={() => engineRef.current?.togglePause()}
                className="w-full rounded-lg bg-amber-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                Resume Battle
              </button>
              <button
                onClick={() => launchGame(selectedStageId, hud?.mode ?? 'campaign')}
                className="w-full rounded-lg border border-white/20 py-2.5 text-sm font-semibold text-white hover:bg-white/10 cursor-pointer"
              >
                Restart Stage
              </button>
              <button
                onClick={returnToTitle}
                className="w-full rounded-lg border border-white/10 py-2.5 text-sm font-medium text-slate-300 hover:text-white cursor-pointer"
              >
                Return to Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STAGE CLEAR / VICTORY / GAME OVER MODAL */}
      {(phase === 'STAGE_CLEAR' || phase === 'VICTORY' || phase === 'GAME_OVER') && summaryInfo && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#090D16]/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-xl border border-white/15 bg-[#0F172A]/95 p-7 text-center">
            <h2
              className={`font-display text-5xl font-bold ${
                phase === 'GAME_OVER' ? 'text-red-400' : 'text-amber-400'
              }`}
            >
              {phase === 'GAME_OVER'
                ? 'Team Defeated'
                : phase === 'VICTORY'
                ? summaryInfo.mode === 'boss_rush'
                  ? 'Boss Rush Cleared'
                  : 'Universe Saved'
                : 'Location Secured'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-300">
              {phase === 'GAME_OVER'
                ? 'Regroup your Avengers and challenge the invasion again.'
                : summaryInfo.stoneEarned
                ? `You secured the ${
                    INFINITY_STONES[summaryInfo.stoneEarned as keyof typeof INFINITY_STONES]?.name ?? 'Infinity Stone'
                  }.`
                : 'All hostiles neutralized across the arena.'}
            </p>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 border-y border-white/10 py-4">
              <div>
                <div className="font-mono-num text-xl font-bold text-white">
                  {summaryInfo.score.toLocaleString()}
                </div>
                <div className="text-xs text-slate-400">Score</div>
              </div>
              <div>
                <div className="font-mono-num text-xl font-bold text-amber-300">
                  {summaryInfo.maxCombo}
                </div>
                <div className="text-xs text-slate-400">Max Combo</div>
              </div>
              <div>
                <div className="font-mono-num text-xl font-bold text-white">
                  {summaryInfo.defeatedCount}
                </div>
                <div className="text-xs text-slate-400">Defeated</div>
              </div>
              <div>
                <div className="font-mono-num text-xl font-bold text-white">
                  {formatTime(summaryInfo.elapsedSeconds)}
                </div>
                <div className="text-xs text-slate-400">Time</div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {phase === 'STAGE_CLEAR' && (
                <button
                  onClick={handleNextStage}
                  className="flex items-center gap-2 rounded-lg bg-amber-500 px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Next Location</span>
                </button>
              )}
              {(phase === 'GAME_OVER' || phase === 'VICTORY') && (
                <button
                  onClick={() => launchGame(selectedStageId, summaryInfo.mode)}
                  className="flex items-center gap-2 rounded-lg bg-amber-500 px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Play Again</span>
                </button>
              )}
              <button
                onClick={returnToTitle}
                className="rounded-lg border border-white/20 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10 cursor-pointer"
              >
                Team & Locations
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
