import { Pause, Volume2, VolumeX, Zap } from 'lucide-react';
import { HEROES } from '../game/data';
import type { HudSnapshot } from '../game/types';
import { EnemyAvatar, HeroAvatar } from './CharacterAvatar';

interface GameHudProps {
  hud: HudSnapshot;
  onPause: () => void;
  onToggleMute: () => void;
  onSwitchHero: (slot: number) => void;
  onTriggerAttack: () => void;
  onTriggerSpecial: () => void;
  onTriggerUltimate: () => void;
  onTriggerJump: () => void;
  onTriggerDash: () => void;
  onTriggerAssist: () => void;
  onVirtualMove: (x: number, y: number) => void;
}

export function GameHud({
  hud,
  onPause,
  onToggleMute,
  onSwitchHero,
  onTriggerAttack,
  onTriggerSpecial,
  onTriggerUltimate,
  onTriggerJump,
  onTriggerDash,
  onTriggerAssist,
  onVirtualMove,
}: GameHudProps) {
  const activeMember = hud.squad[hud.activeSlot];
  const activeDef = activeMember ? HEROES[activeMember.heroId] : null;
  const hpPct = activeMember ? Math.max(0, Math.min(100, (activeMember.hp / activeMember.maxHp) * 100)) : 0;
  const ultReady = hud.energy >= 100;
  const assistReady = hud.assistCd <= 0 && hud.squad.some((m, i) => i !== hud.activeSlot && m.alive);
  const specialReady = activeMember ? activeMember.specialCd <= 0 : false;

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Active Hero & Squad Tag Slots */}
        <div className="pointer-events-auto flex flex-col gap-2">
          {activeMember && activeDef && (
            <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#090D16]/85 px-3 py-2 backdrop-blur-sm">
              <HeroAvatar heroId={activeMember.heroId} size={48} className="border border-white/15" />
              <div className="min-w-[152px] sm:min-w-[190px]">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-lg font-bold tracking-wide text-white whitespace-nowrap">
                    {activeDef.name}
                  </span>
                  <span className="font-mono-num text-xs text-slate-300 whitespace-nowrap">
                    {Math.ceil(activeMember.hp)}/{activeMember.maxHp} HP
                  </span>
                </div>
                <div className="mt-1 h-2.5 w-full overflow-hidden rounded-sm bg-slate-800">
                  <div
                    className={`h-full transition-transform duration-150 origin-left ${
                      hpPct < 28 ? 'bg-red-500' : 'bg-emerald-500'
                    }`}
                    style={{ transform: `scaleX(${hpPct / 100})` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-300">
                  <div className="flex items-center gap-1.5 flex-1">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800">
                      <div
                        className={`h-full origin-left transition-transform duration-150 ${
                          ultReady ? 'bg-amber-400' : 'bg-sky-400'
                        }`}
                        style={{ transform: `scaleX(${Math.min(1, hud.energy / 100)})` }}
                      />
                    </div>
                    <span className="font-mono-num whitespace-nowrap">
                      {ultReady ? 'ULT READY [Q]' : `${Math.floor(hud.energy)}%`}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Squad Tag Switcher */}
          <div className="flex items-center gap-1.5">
            {hud.squad.map((m, idx) => {
              const def = HEROES[m.heroId];
              const isActive = idx === hud.activeSlot;
              const pct = Math.max(0, (m.hp / m.maxHp) * 100);
              return (
                <button
                  key={m.heroId}
                  onClick={() => onSwitchHero(idx)}
                  disabled={!m.alive}
                  className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-left transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-amber-400/80 bg-amber-500/20 text-white'
                      : m.alive
                      ? 'border-white/10 bg-[#090D16]/80 text-slate-300 hover:border-white/30'
                      : 'border-white/5 bg-[#090D16]/60 text-slate-500 opacity-55 cursor-not-allowed'
                  }`}
                  title={`Switch to ${def.name} (${idx + 1})`}
                >
                  <span className="font-mono-num text-[11px] font-bold text-amber-400">{idx + 1}</span>
                  <div className="flex flex-col">
                    <span className="text-[11px] font-semibold leading-tight">{def.name.split(' ')[0]}</span>
                    <div className="mt-0.5 h-1 w-10 overflow-hidden rounded-sm bg-slate-800">
                      <div
                        className={`h-full origin-left ${m.alive ? 'bg-emerald-400' : 'bg-red-700'}`}
                        style={{ transform: `scaleX(${pct / 100})` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
            <button
              onClick={onTriggerAssist}
              disabled={!assistReady}
              className={`rounded-md border px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                assistReady
                  ? 'border-sky-400/70 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                  : 'border-white/10 bg-[#090D16]/75 text-slate-500 cursor-not-allowed'
              }`}
              title="Call Teammate Assist (E)"
            >
              {assistReady ? 'Assist [E]' : `${Math.ceil(hud.assistCd)}s`}
            </button>
          </div>
        </div>

        {/* Top-Center: Stage & Wave metadata (unboxed, clean separators) */}
        <div className="hidden lg:flex flex-col items-center text-center pt-1">
          <div className="font-display text-xl font-bold tracking-wide text-white drop-shadow">
            {hud.stageName}
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-200/90 drop-shadow">
            <span>{hud.stageLocation}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              Wave {hud.waveIndex + 1}/{hud.totalWaves}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{hud.enemiesRemaining} Remaining</span>
          </div>
        </div>

        {/* Top-Right: Score, Combo & Controls */}
        <div className="pointer-events-auto flex items-start gap-2">
          <div className="rounded-lg border border-white/10 bg-[#090D16]/85 px-3 py-2 text-right backdrop-blur-sm">
            <div className="font-mono-num text-lg font-bold leading-none text-white">
              {hud.score.toLocaleString()}
            </div>
            <div className="mt-1 flex items-center justify-end gap-2 text-[11px] text-slate-300">
              <span>Score</span>
              {hud.combo > 1 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num font-bold text-amber-400">{hud.combo} Hit</span>
                </>
              )}
            </div>
          </div>

          <button
            onClick={onToggleMute}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#090D16]/85 text-slate-200 hover:border-white/30 hover:text-white cursor-pointer"
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
          >
            {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            onClick={onPause}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#090D16]/85 text-slate-200 hover:border-white/30 hover:text-white cursor-pointer"
            aria-label="Pause game"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Wave / Ultimate / Phase Banner */}
      {hud.bannerText && (
        <div className="flex flex-col items-center justify-center text-center pointer-events-none">
          <div
            className="font-display text-3xl sm:text-5xl font-bold tracking-wide drop-shadow-[0_3px_12px_rgba(0,0,0,0.9)]"
            style={{ color: hud.bannerColor }}
          >
            {hud.bannerText}
          </div>
          {hud.bannerSub && (
            <div className="mt-1 text-xs sm:text-sm font-medium text-slate-100 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
              {hud.bannerSub}
            </div>
          )}
        </div>
      )}

      {/* Bottom Area: Boss Bars & Controls */}
      <div className="flex flex-col gap-2">
        {/* Boss Health Bar(s) */}
        {hud.bosses.length > 0 && (
          <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
            {hud.bosses.map((b) => {
              const bPct = Math.max(0, Math.min(100, (b.hp / b.maxHp) * 100));
              return (
                <div
                  key={b.id}
                  className="flex items-center gap-3 rounded-lg border border-red-500/35 bg-[#090D16]/88 px-3 py-2 backdrop-blur-sm"
                >
                  <EnemyAvatar enemyId={b.id} size={42} className="border border-white/15" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span className="font-display text-lg font-bold tracking-wide text-white truncate">
                          {b.name}
                        </span>
                        <span className="hidden sm:inline text-xs text-slate-400 truncate">
                          {b.phase >= 2 ? 'Phase 2 · Infinity Gauntlet' : b.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {b.alertText && (
                          <span className="text-xs font-semibold text-amber-400 whitespace-nowrap">
                            {b.alertText}
                          </span>
                        )}
                        <span className="font-mono-num text-xs text-slate-200 whitespace-nowrap">
                          {b.hp}/{b.maxHp}
                        </span>
                      </div>
                    </div>
                    <div className="mt-1 h-2.5 w-full overflow-hidden rounded-sm bg-slate-800">
                      <div
                        className="h-full origin-left transition-transform duration-150"
                        style={{
                          transform: `scaleX(${bPct / 100})`,
                          backgroundColor: b.phase >= 2 ? '#C084FC' : '#DC2626',
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Desktop Compact Key Guide & Action Buttons */}
        <div className="hidden md:flex items-center justify-between text-xs text-slate-300/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
          <div className="flex items-center gap-2.5">
            <span>Move: WASD / Arrows</span>
            <span aria-hidden="true">·</span>
            <span>Attack: J</span>
            <span aria-hidden="true">·</span>
            <span>Special: K</span>
            <span aria-hidden="true">·</span>
            <span>Jump: Space</span>
            <span aria-hidden="true">·</span>
            <span>Dash: Shift</span>
            <span aria-hidden="true">·</span>
            <span>Assist: E</span>
            <span aria-hidden="true">·</span>
            <span>Switch: 1–3</span>
          </div>
          {activeDef && (
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                onClick={onTriggerSpecial}
                disabled={!specialReady}
                className={`rounded-md border px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  specialReady
                    ? 'border-sky-400/60 bg-sky-500/20 text-white hover:bg-sky-500/30'
                    : 'border-white/10 bg-[#090D16]/75 text-slate-400 cursor-not-allowed'
                }`}
              >
                {activeDef.specialName} [K]
              </button>
              <button
                onClick={onTriggerUltimate}
                disabled={!ultReady}
                className={`flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  ultReady
                    ? 'border-amber-400 bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'border-white/10 bg-[#090D16]/75 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                <span>{ultReady ? `${activeDef.ultimateName} [Q]` : `Ultimate ${Math.floor(hud.energy)}%`}</span>
              </button>
            </div>
          )}
        </div>

        {/* Touch Controls (Mobile / Tablet) */}
        <div className="pointer-events-auto flex md:hidden items-end justify-between gap-2 pb-1">
          <div className="grid grid-cols-3 gap-1">
            <div />
            <button
              onTouchStart={() => onVirtualMove(0, -1)}
              onTouchEnd={() => onVirtualMove(0, 0)}
              onMouseDown={() => onVirtualMove(0, -1)}
              onMouseUp={() => onVirtualMove(0, 0)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/20 bg-[#090D16]/75 text-white font-bold"
            >
              ▲
            </button>
            <div />
            <button
              onTouchStart={() => onVirtualMove(-1, 0)}
              onTouchEnd={() => onVirtualMove(0, 0)}
              onMouseDown={() => onVirtualMove(-1, 0)}
              onMouseUp={() => onVirtualMove(0, 0)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/20 bg-[#090D16]/75 text-white font-bold"
            >
              ◀
            </button>
            <button
              onTouchStart={() => onVirtualMove(0, 1)}
              onTouchEnd={() => onVirtualMove(0, 0)}
              onMouseDown={() => onVirtualMove(0, 1)}
              onMouseUp={() => onVirtualMove(0, 0)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/20 bg-[#090D16]/75 text-white font-bold"
            >
              ▼
            </button>
            <button
              onTouchStart={() => onVirtualMove(1, 0)}
              onTouchEnd={() => onVirtualMove(0, 0)}
              onMouseDown={() => onVirtualMove(1, 0)}
              onMouseUp={() => onVirtualMove(0, 0)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/20 bg-[#090D16]/75 text-white font-bold"
            >
              ▶
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={onTriggerJump}
              className="h-11 rounded-lg border border-white/20 bg-[#090D16]/80 px-3 text-xs font-bold text-slate-100"
            >
              Jump
            </button>
            <button
              onClick={onTriggerDash}
              className="h-11 rounded-lg border border-white/20 bg-[#090D16]/80 px-3 text-xs font-bold text-slate-100"
            >
              Dash
            </button>
            <button
              onClick={onTriggerSpecial}
              className="h-11 rounded-lg border border-sky-400/60 bg-sky-600/75 px-3 text-xs font-bold text-white"
            >
              Special
            </button>
            <button
              onClick={onTriggerAttack}
              className="h-11 rounded-lg border border-amber-400 bg-amber-500 px-3 text-xs font-bold text-slate-950"
            >
              Attack
            </button>
            <button
              onClick={onTriggerUltimate}
              disabled={!ultReady}
              className={`col-span-2 h-10 rounded-lg border px-3 text-xs font-bold ${
                ultReady
                  ? 'border-amber-300 bg-amber-400 text-slate-950'
                  : 'border-white/10 bg-[#090D16]/65 text-slate-500'
              }`}
            >
              {ultReady ? 'Activate Ultimate' : `Ultimate ${Math.floor(hud.energy)}%`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
