import { soundEngine } from './audio';
import { BOSS_RUSH_WAVES, ENEMIES, getStageById, HEROES, INFINITY_STONES } from './data';
import { renderGameScene } from './renderer';
import { initCharacterSprites } from './sprites';
import type {
  AmbientMote,
  AssistEntity,
  EnemyEntity,
  EnemyId,
  FloatingText,
  GameMode,
  GamePhase,
  GroundMark,
  HeroId,
  HudSnapshot,
  InfinityStoneId,
  Particle,
  PickupOrb,
  PlayerEntity,
  ProjectileEntity,
  SquadMemberState,
  StageDef,
  StageId,
  TelegraphZone,
  WaveDef,
} from './types';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onStageCleared: (info: {
    stageId: StageId;
    mode: GameMode;
    stoneEarned: InfinityStoneId | null;
    score: number;
    maxCombo: number;
    defeatedCount: number;
    elapsedSeconds: number;
    defeatedBosses: EnemyId[];
  }) => void;
  onGameOver: (info: {
    score: number;
    maxCombo: number;
    defeatedCount: number;
    elapsedSeconds: number;
  }) => void;
  onVictory: (info: {
    mode: GameMode;
    score: number;
    maxCombo: number;
    defeatedCount: number;
    elapsedSeconds: number;
    stoneEarned: InfinityStoneId | null;
    defeatedBosses: EnemyId[];
  }) => void;
}

const GRAVITY = 1350;
const ASSIST_MAX_CD = 7.0;

export class EndgameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;

  private width = 1280;
  private height = 720;
  private dpr = 1;
  private rafId: number | null = null;
  private lastTs = 0;
  private time = 0;
  private hudEmitTimer = 0;

  private bgCache: Map<string, HTMLImageElement> = new Map();

  // Game state
  private phase: GamePhase = 'TITLE_MENU';
  private mode: GameMode = 'campaign';
  private stage: StageDef = getStageById('nyc');
  private waves: WaveDef[] = this.stage.waves;
  private waveIndex = 0;
  private waveBannerTimer = 0;
  private bannerText: string | null = null;
  private bannerSub: string | null = null;
  private bannerColor = '#F59E0B';
  private lastStoneEarned: InfinityStoneId | null = null;
  private defeatedBossesRun: Set<EnemyId> = new Set();

  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private comboTimer = 0;
  private defeatedCount = 0;
  private elapsedSeconds = 0;
  private energy = 35; // 0..100 for Ultimate
  private assistCd = 0;

  private hitStop = 0;
  private shakeMag = 0;
  private flashAlpha = 0;
  private flashColor = '#FFFFFF';

  private activeSlot = 0;
  private squad: SquadMemberState[] = [];
  private uidCounter = 1;

  private player: PlayerEntity;
  private assists: AssistEntity[] = [];
  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private telegraphs: TelegraphZone[] = [];
  private particles: Particle[] = [];
  private pickups: PickupOrb[] = [];
  private floatingTexts: FloatingText[] = [];
  private groundMarks: GroundMark[] = [];
  private ambientMotes: AmbientMote[] = [];

  // Input state
  private keys: Set<string> = new Set();
  private virtualMoveX = 0;
  private virtualMoveY = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not initialize 2D context');
    this.ctx = context;
    this.callbacks = callbacks;

    this.player = this.createPlayer('iron_man');
    this.preloadBackgrounds();
    initCharacterSprites();
    this.resize();
    this.seedAmbientMotes();
  }

  private preloadBackgrounds(): void {
    const paths = [
      getStageById('nyc').imagePath,
      getStageById('compound').imagePath,
      getStageById('sanctuary_hangar').imagePath,
      getStageById('sanctuary_bridge').imagePath,
    ];
    for (const p of paths) {
      const img = new Image();
      img.src = p;
      this.bgCache.set(p, img);
    }
  }

  private createPlayer(heroId: HeroId): PlayerEntity {
    const groundMid = this.height * ((this.stage.groundMinY + this.stage.groundMaxY) * 0.5);
    return {
      heroId,
      x: Math.max(140, this.width * 0.22),
      y: groundMid,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: 1,
      state: 'idle',
      stateTimer: 0,
      comboStep: 0,
      comboResetTimer: 0,
      attackCooldown: 0,
      hasDealtHit: false,
      invulnTimer: 0.6,
      dashCooldown: 0,
      giantTimer: 0,
      animTime: 0,
      hitFlash: 0,
      ghosts: [],
    };
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTs = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTs) / 1000;
      this.lastTs = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width || window.innerWidth));
    const h = Math.max(240, Math.floor(rect.height || window.innerHeight));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = w;
    this.height = h;
    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Clamp player into new lane bounds
    const minY = this.height * this.stage.groundMinY;
    const maxY = this.height * this.stage.groundMaxY;
    this.player.y = Math.max(minY, Math.min(maxY, this.player.y));
    this.player.x = Math.max(40, Math.min(this.width - 40, this.player.x));
  }

  public startGame(team: HeroId[], stageId: StageId, mode: GameMode): void {
    soundEngine.unlock();
    this.mode = mode;
    this.stage = mode === 'boss_rush' ? getStageById('sanctuary_bridge') : getStageById(stageId);
    this.waves = mode === 'boss_rush' ? BOSS_RUSH_WAVES : this.stage.waves;
    this.waveIndex = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.defeatedCount = 0;
    this.elapsedSeconds = 0;
    this.energy = 40;
    this.assistCd = 0;
    this.lastStoneEarned = null;
    this.defeatedBossesRun.clear();

    this.squad = team.slice(0, 3).map((heroId) => {
      const def = HEROES[heroId];
      return {
        heroId,
        hp: def.maxHp,
        maxHp: def.maxHp,
        alive: true,
        specialCd: 0,
        specialMaxCd: def.specialCooldown,
      };
    });
    this.activeSlot = 0;
    this.player = this.createPlayer(this.squad[0].heroId);
    this.enemies = [];
    this.assists = [];
    this.projectiles = [];
    this.telegraphs = [];
    this.particles = [];
    this.pickups = [];
    this.floatingTexts = [];
    this.groundMarks = [];
    this.hitStop = 0;
    this.shakeMag = 0;
    this.flashAlpha = 0.25;
    this.flashColor = '#F59E0B';
    this.phase = 'PLAYING';
    this.seedAmbientMotes();
    this.spawnWave(0);
    this.emitHud();
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (phase === 'PAUSED' || phase === 'TITLE_MENU') {
      this.keys.clear();
      this.virtualMoveX = 0;
      this.virtualMoveY = 0;
    }
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'PLAYING') this.setPhase('PAUSED');
    else if (this.phase === 'PAUSED') this.setPhase('PLAYING');
  }

  public handleKeyDown(code: string): void {
    if (this.phase !== 'PLAYING') {
      if ((code === 'Escape' || code === 'KeyP') && this.phase === 'PAUSED') {
        this.togglePause();
      }
      return;
    }
    soundEngine.unlock();
    this.keys.add(code);

    if (code === 'Escape' || code === 'KeyP') {
      this.togglePause();
      return;
    }
    if (code === 'KeyJ' || code === 'KeyZ') this.triggerPrimaryAttack();
    else if (code === 'KeyK' || code === 'KeyX') this.triggerSpecial();
    else if (code === 'Space') this.triggerJump();
    else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyL') this.triggerDash();
    else if (code === 'KeyQ' || code === 'KeyU') this.triggerUltimate();
    else if (code === 'KeyE' || code === 'KeyF') this.triggerAssist();
    else if (code === 'Digit1') this.switchHero(0);
    else if (code === 'Digit2') this.switchHero(1);
    else if (code === 'Digit3') this.switchHero(2);
  }

  public handleKeyUp(code: string): void {
    this.keys.delete(code);
  }

  public setVirtualMove(x: number, y: number): void {
    this.virtualMoveX = x;
    this.virtualMoveY = y;
  }

  public triggerPrimaryAttack(): void {
    if (this.phase !== 'PLAYING') return;
    soundEngine.unlock();
    const p = this.player;
    if (p.attackCooldown > 0 || p.state === 'hurt' || p.state === 'ultimate') return;

    const def = HEROES[p.heroId];
    p.state = 'attack';
    p.stateTimer = p.comboStep === 2 ? 0.28 : 0.2;
    p.attackCooldown = p.comboStep === 2 ? 0.25 : 0.16;
    p.hasDealtHit = false;
    p.comboResetTimer = 0.72;
    p.vx = p.facing * (p.comboStep === 2 ? 230 : 110);

    // Some ranged-forward heroes shoot quick mini bolts on combo finisher
    if (
      p.comboStep === 2 &&
      (def.id === 'iron_man' || def.id === 'war_machine' || def.id === 'hawkeye' || def.id === 'scarlet_witch')
    ) {
      this.spawnProjectile({
        owner: 'player',
        kind: def.specialKind,
        x: p.x + p.facing * 26,
        y: p.y,
        z: p.z + 44,
        vx: p.facing * 680,
        vy: 0,
        vz: 0,
        damage: Math.round(def.attack * 0.9),
        radius: 16,
        color: def.energyColor,
        secondaryColor: def.accentColor,
        life: 0.75,
        pierce: 1,
      });
      if (def.id === 'hawkeye') soundEngine.arrow();
      else soundEngine.beam();
    } else {
      soundEngine.hitLight();
    }

    p.comboStep = (p.comboStep + 1) % 3;
  }

  public triggerSpecial(): void {
    if (this.phase !== 'PLAYING') return;
    soundEngine.unlock();
    const member = this.squad[this.activeSlot];
    if (!member || member.specialCd > 0) return;
    const p = this.player;
    if (p.state === 'hurt' || p.state === 'ultimate') return;

    const def = HEROES[p.heroId];
    member.specialCd = def.specialCooldown;
    p.state = 'special';
    p.stateTimer = 0.28;
    p.attackCooldown = 0.22;
    p.vx = -p.facing * 45;

    this.fireHeroSpecial(p.heroId, p.x, p.y, p.z, p.facing);
    this.emitHud();
  }

  private fireHeroSpecial(heroId: HeroId, x: number, y: number, z: number, facing: 1 | -1): void {
    const def = HEROES[heroId];
    const dmg = Math.round(def.attack * 1.9);

    if (heroId === 'captain_america') {
      soundEngine.shieldClang();
      this.spawnProjectile({
        owner: 'player',
        kind: 'shield',
        x: x + facing * 28,
        y,
        z: z + 42,
        vx: facing * 700,
        vy: 0,
        vz: 0,
        damage: dmg,
        radius: 24,
        color: '#DC2626',
        secondaryColor: '#F8FAFC',
        life: 1.4,
        pierce: 6,
        returning: true,
      });
    } else if (heroId === 'thor') {
      soundEngine.lightning();
      this.spawnProjectile({
        owner: 'player',
        kind: 'axe',
        x: x + facing * 28,
        y,
        z: z + 46,
        vx: facing * 660,
        vy: 0,
        vz: 0,
        damage: dmg + 8,
        radius: 26,
        color: '#38BDF8',
        secondaryColor: '#FFFFFF',
        life: 1.35,
        pierce: 7,
        returning: true,
      });
    } else if (heroId === 'hulk') {
      soundEngine.smash();
      this.spawnProjectile({
        owner: 'player',
        kind: 'boulder',
        x: x + facing * 34,
        y,
        z: z + 48,
        vx: facing * 520,
        vy: 0,
        vz: 120,
        damage: dmg + 12,
        radius: 30,
        color: '#64748B',
        secondaryColor: '#334155',
        life: 1.3,
        pierce: 4,
      });
      this.shakeMag = Math.max(this.shakeMag, 8);
    } else if (heroId === 'hawkeye') {
      soundEngine.arrow();
      for (const vy of [-65, 0, 65]) {
        this.spawnProjectile({
          owner: 'player',
          kind: 'arrow',
          x: x + facing * 24,
          y,
          z: z + 44,
          vx: facing * 780,
          vy,
          vz: 0,
          damage: Math.round(dmg * 0.72),
          radius: 16,
          color: '#F59E0B',
          secondaryColor: '#FEF3C7',
          life: 1.1,
          pierce: 2,
        });
      }
    } else if (heroId === 'spider_man') {
      soundEngine.web();
      for (const vy of [-45, 45]) {
        this.spawnProjectile({
          owner: 'player',
          kind: 'web',
          x: x + facing * 26,
          y,
          z: z + 44,
          vx: facing * 760,
          vy,
          vz: 0,
          damage: Math.round(dmg * 0.8),
          radius: 20,
          color: '#F8FAFC',
          secondaryColor: '#94A3B8',
          life: 1.0,
          pierce: 3,
        });
      }
    } else if (heroId === 'war_machine') {
      soundEngine.beam();
      for (const dz of [34, 58]) {
        this.spawnProjectile({
          owner: 'player',
          kind: 'missile',
          x: x + facing * 28,
          y,
          z: z + dz,
          vx: facing * 640,
          vy: 0,
          vz: 0,
          damage: Math.round(dmg * 0.85),
          radius: 22,
          color: '#F97316',
          secondaryColor: '#FEF08A',
          life: 1.2,
          pierce: 2,
        });
      }
    } else if (heroId === 'black_widow' || heroId === 'black_panther') {
      soundEngine.hitHeavy();
      this.spawnProjectile({
        owner: 'player',
        kind: def.specialKind,
        x: x + facing * 24,
        y,
        z: z + 42,
        vx: facing * 780,
        vy: 0,
        vz: 0,
        damage: dmg,
        radius: 22,
        color: def.energyColor,
        secondaryColor: '#FFFFFF',
        life: 0.9,
        pierce: 4,
      });
    } else {
      soundEngine.beam();
      this.spawnProjectile({
        owner: 'player',
        kind: def.specialKind,
        x: x + facing * 30,
        y,
        z: z + 44,
        vx: facing * 720,
        vy: 0,
        vz: 0,
        damage: dmg + 4,
        radius: 22,
        color: def.energyColor,
        secondaryColor: def.accentColor,
        life: 1.2,
        pierce: 4,
      });
    }
    this.addParticleBurst(x + facing * 28, y, z + 44, def.energyColor, 8, 'spark');
  }

  public triggerJump(): void {
    if (this.phase !== 'PLAYING') return;
    soundEngine.unlock();
    const p = this.player;
    const def = HEROES[p.heroId];
    if (p.z <= 2) {
      p.vz = def.canFly ? 560 : 590;
      p.state = 'jump';
      this.addParticleBurst(p.x, p.y, 4, '#CBD5E1', 5, 'smoke');
    } else if (def.canFly && p.z < 170) {
      // Mid-air thruster boost!
      p.vz = 420;
      this.addParticleBurst(p.x, p.y, p.z, def.energyColor, 7, 'spark');
    }
  }

  public triggerDash(): void {
    if (this.phase !== 'PLAYING') return;
    soundEngine.unlock();
    const p = this.player;
    if (p.dashCooldown > 0 || p.state === 'ultimate') return;

    const dirX = this.getMoveInputX() || p.facing;
    const dirY = this.getMoveInputY();
    p.state = 'dash';
    p.stateTimer = 0.2;
    p.invulnTimer = 0.34;
    p.dashCooldown = 0.72;
    p.vx = dirX * 680;
    p.vy = dirY * 320;
    if (dirX !== 0) p.facing = dirX > 0 ? 1 : -1;
    soundEngine.dash();
  }

  public triggerAssist(): void {
    if (this.phase !== 'PLAYING') return;
    soundEngine.unlock();
    if (this.assistCd > 0) return;

    // Pick first living off-field teammate
    const alt = this.squad.find((m, idx) => idx !== this.activeSlot && m.alive);
    if (!alt) return;

    this.assistCd = ASSIST_MAX_CD;
    const p = this.player;
    const spawnX = Math.max(60, Math.min(this.width - 60, p.x - p.facing * 90));
    this.assists.push({
      heroId: alt.heroId,
      x: spawnX,
      y: Math.max(this.height * this.stage.groundMinY, Math.min(this.height * this.stage.groundMaxY, p.y + 18)),
      z: 65,
      facing: p.facing,
      timer: 1.05,
      fired: false,
      animTime: 0,
    });
    this.showBanner(`${HEROES[alt.heroId].name} Assist`, null, HEROES[alt.heroId].energyColor, 1.0);
    soundEngine.tagSwitch();
    this.emitHud();
  }

  public switchHero(slot: number): void {
    if (this.phase !== 'PLAYING') return;
    if (slot === this.activeSlot) return;
    const target = this.squad[slot];
    if (!target || !target.alive) return;

    soundEngine.unlock();
    this.activeSlot = slot;
    this.player.heroId = target.heroId;
    this.player.invulnTimer = 0.65;
    this.player.giantTimer = 0;
    this.player.state = 'idle';
    this.player.hitFlash = 0.35;

    const def = HEROES[target.heroId];
    this.addRing(this.player.x, this.player.y, def.energyColor, 65);
    this.addFloatingText(this.player.x, this.player.y, 98, def.name.toUpperCase(), def.energyColor, 26);
    soundEngine.tagSwitch();
    this.emitHud();
  }

  public triggerUltimate(): void {
    if (this.phase !== 'PLAYING') return;
    if (this.energy < 100) return;
    soundEngine.unlock();

    this.energy = 0;
    const p = this.player;
    const def = HEROES[p.heroId];
    p.state = 'ultimate';
    p.stateTimer = 0.62;
    p.invulnTimer = 1.25;
    this.hitStop = 0.08;
    this.shakeMag = 16;
    this.flashAlpha = 0.48;
    this.flashColor = def.energyColor;
    soundEngine.ultimate();

    this.showBanner(def.ultimateName, def.name, def.energyColor, 1.8);
    this.addRing(p.x, p.y, def.energyColor, 150);
    this.groundMarks.push({
      x: p.x,
      y: p.y,
      radius: 130,
      color: def.energyColor,
      life: 4.5,
      maxLife: 4.5,
      kind: 'scorch',
    });

    if (p.heroId === 'ant_man') {
      p.giantTimer = 6.5;
      this.addFloatingText(p.x, p.y, 130, 'GIANT-MAN!', '#F59E0B', 34);
    }

    // Screen-wide signature devastation across all living enemies
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const dist = Math.hypot(e.x - p.x, (e.y - p.y) * 1.4);
      const hitRadius =
        p.heroId === 'thor' || p.heroId === 'scarlet_witch' || p.heroId === 'doctor_strange' || p.heroId === 'hawkeye'
          ? 1200
          : 480;
      if (dist <= hitRadius) {
        const dmg = Math.round(def.attack * (dist < 260 ? 5.6 : 4.2));
        this.damageEnemy(e, dmg, e.x >= p.x ? 1 : -1, true);
        if (p.heroId === 'thor' || p.heroId === 'captain_america') {
          this.particles.push({
            x: e.x,
            y: e.y,
            z: 0,
            vx: 0,
            vy: 0,
            vz: 0,
            size: 290,
            color: '#7DD3FC',
            alpha: 1,
            life: 0.35,
            maxLife: 0.35,
            kind: 'bolt',
          });
        }
        if (p.heroId === 'doctor_strange' || p.heroId === 'spider_man') {
          e.slowTimer = 3.2;
        }
      }
    }

    // Extra visual projectile volley
    if (p.heroId === 'iron_man' || p.heroId === 'war_machine' || p.heroId === 'vision' || p.heroId === 'captain_marvel') {
      for (let i = -2; i <= 2; i++) {
        this.spawnProjectile({
          owner: 'player',
          kind: 'beam',
          x: p.x + p.facing * 24,
          y: p.y + i * 26,
          z: p.z + 44,
          vx: p.facing * 880,
          vy: 0,
          vz: 0,
          damage: Math.round(def.attack * 2.2),
          radius: 30,
          color: def.energyColor,
          secondaryColor: '#FFFFFF',
          life: 1.0,
          pierce: 8,
        });
      }
    }

    this.addParticleBurst(p.x, p.y, p.z + 44, def.energyColor, 26, 'spark');
    this.emitHud();
  }

  private getMoveInputX(): number {
    let mx = this.virtualMoveX;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    return Math.max(-1, Math.min(1, mx));
  }

  private getMoveInputY(): number {
    let my = this.virtualMoveY;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;
    return Math.max(-1, Math.min(1, my));
  }

  private spawnWave(idx: number): void {
    const wave = this.waves[idx];
    if (!wave) return;

    this.waveIndex = idx;
    this.showBanner(wave.label, `${this.stage.name} · Wave ${idx + 1}/${this.waves.length}`, '#F59E0B', 2.2);
    let hasBoss = false;

    const minY = this.height * this.stage.groundMinY;
    const maxY = this.height * this.stage.groundMaxY;

    for (const group of wave.spawns) {
      const def = ENEMIES[group.enemyId];
      if (def.isBoss) hasBoss = true;
      for (let i = 0; i < group.count; i++) {
        const side =
          group.side === 'both' ? (i % 2 === 0 ? 'right' : 'left') : group.side ?? 'right';
        const spawnX = side === 'right' ? this.width + 65 + i * 52 : -65 - i * 52;
        const spawnY = minY + Math.random() * (maxY - minY);

        // Portal ring at spawn edge
        this.groundMarks.push({
          x: side === 'right' ? this.width - 36 : 36,
          y: spawnY,
          radius: def.isBoss ? 56 : 36,
          color: def.isBoss ? def.energyColor : '#38BDF8',
          life: 1.5,
          maxLife: 1.5,
          kind: 'portal',
        });

        this.enemies.push({
          uid: this.uidCounter++,
          enemyId: group.enemyId,
          x: spawnX,
          y: spawnY,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          facing: side === 'right' ? -1 : 1,
          hp: def.maxHp,
          maxHp: def.maxHp,
          state: 'enter',
          stateTimer: 0.55 + i * 0.12,
          attackCooldown: 0.9 + Math.random() * 0.9,
          attackPattern: 0,
          hasDealtHit: false,
          hitFlash: 0,
          animTime: Math.random() * 5,
          phase: 1,
          flankAngle: Math.random() * Math.PI * 2,
          flankRadius: def.attackRange * (0.75 + Math.random() * 0.25),
          alertText: null,
          gauntletStone: null,
          slowTimer: 0,
          targetX: this.player.x,
          targetY: this.player.y,
        });
      }
    }

    if (hasBoss) {
      soundEngine.bossAlert();
      this.flashAlpha = 0.22;
      this.flashColor = '#DC2626';
    }
  }

  private showBanner(text: string, sub: string | null, color: string, duration: number): void {
    this.bannerText = text;
    this.bannerSub = sub;
    this.bannerColor = color;
    this.waveBannerTimer = duration;
  }

  private seedAmbientMotes(): void {
    this.ambientMotes = [];
    const colorMap = {
      embers: '#FB923C',
      ash: '#CBD5E1',
      sparks: '#38BDF8',
      stars: '#FDE047',
    };
    const c = colorMap[this.stage.ambientType];
    for (let i = 0; i < 34; i++) {
      this.ambientMotes.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: this.stage.ambientType === 'stars' ? -10 : 12 + Math.random() * 24,
        vy: this.stage.ambientType === 'embers' ? -22 - Math.random() * 25 : 8 + Math.random() * 14,
        size: 1.5 + Math.random() * 2.5,
        alpha: 0.25 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        color: c,
      });
    }
  }

  private update(dt: number): void {
    this.time += dt;

    // Always drift ambient motes for a living canvas even on title/pause menus
    for (const m of this.ambientMotes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x > this.width + 10) m.x = -10;
      if (m.x < -10) m.x = this.width + 10;
      if (m.y > this.height + 10) m.y = -10;
      if (m.y < -10) m.y = this.height + 10;
    }

    if (this.phase !== 'PLAYING') {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
      this.shakeMag = Math.max(0, this.shakeMag - dt * 28);
      return;
    }

    this.elapsedSeconds += dt;

    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer -= dt;
      if (this.waveBannerTimer <= 0) {
        this.bannerText = null;
        this.bannerSub = null;
      }
    }

    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.8);
    this.shakeMag = Math.max(0, this.shakeMag - dt * 36);

    if (this.hitStop > 0) {
      this.hitStop -= dt;
      return;
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    this.assistCd = Math.max(0, this.assistCd - dt);

    // Update squad cooldowns & slow off-field healing
    this.squad.forEach((m, idx) => {
      m.specialCd = Math.max(0, m.specialCd - dt);
      if (idx !== this.activeSlot && m.alive && m.hp < m.maxHp) {
        m.hp = Math.min(m.maxHp, m.hp + 3.8 * dt);
      }
    });

    this.updatePlayer(dt);
    this.updateAssists(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateTelegraphs(dt);
    this.updatePickups(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateGroundMarks(dt);

    // Check wave completion
    const aliveEnemies = this.enemies.filter((e) => e.state !== 'dead');
    if (aliveEnemies.length === 0) {
      if (this.waveIndex + 1 < this.waves.length) {
        this.waveIndex++;
        // Small breathing room bonus heal between waves
        const active = this.squad[this.activeSlot];
        if (active && active.alive) {
          active.hp = Math.min(active.maxHp, active.hp + 25);
        }
        this.spawnWave(this.waveIndex);
      } else {
        this.handleStageOrGameCleared();
      }
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.05) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    const def = HEROES[p.heroId];
    p.animTime += dt;
    p.attackCooldown = Math.max(0, p.attackCooldown - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt * 5);
    p.giantTimer = Math.max(0, p.giantTimer - dt);

    if (p.comboResetTimer > 0) {
      p.comboResetTimer -= dt;
      if (p.comboResetTimer <= 0) p.comboStep = 0;
    }

    // Fade dash ghosts
    for (let i = p.ghosts.length - 1; i >= 0; i--) {
      p.ghosts[i].alpha -= dt * 4.5;
      if (p.ghosts[i].alpha <= 0) p.ghosts.splice(i, 1);
    }

    if (p.state === 'dash') {
      p.ghosts.push({
        x: p.x,
        y: p.y,
        z: p.z,
        facing: p.facing,
        alpha: 0.9,
        color: def.energyColor,
      });
    }

    if (p.stateTimer > 0) {
      p.stateTimer -= dt;
      // Trigger melee hitbox mid-swing
      if (p.state === 'attack' && !p.hasDealtHit && p.stateTimer < 0.14) {
        p.hasDealtHit = true;
        this.performPlayerMeleeHit();
      }
      if (p.stateTimer <= 0) {
        p.state = p.z > 2 ? 'jump' : 'idle';
      }
    }

    // Horizontal & lane movement
    if (p.state === 'idle' || p.state === 'run' || p.state === 'jump') {
      const mx = this.getMoveInputX();
      const my = this.getMoveInputY();
      const speed = def.speed * (p.giantTimer > 0 ? 1.15 : 1);
      p.vx = mx * speed;
      p.vy = my * speed * 0.58;
      if (mx !== 0) p.facing = mx > 0 ? 1 : -1;
      if (p.z <= 2) {
        p.state = Math.abs(mx) > 0.05 || Math.abs(my) > 0.05 ? 'run' : 'idle';
      }
    } else if (p.state !== 'dash') {
      p.vx *= 0.86;
      p.vy *= 0.86;
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Gravity / Z jumping
    if (p.z > 0 || p.vz !== 0) {
      p.z += p.vz * dt;
      p.vz -= GRAVITY * dt;
      if (p.z <= 0) {
        p.z = 0;
        p.vz = 0;
        if (p.state === 'jump') p.state = 'idle';
        if (p.giantTimer > 0) {
          soundEngine.smash();
          this.shakeMag = Math.max(this.shakeMag, 9);
          this.addRing(p.x, p.y, '#F59E0B', 95);
        }
      }
    }

    const minY = this.height * this.stage.groundMinY;
    const maxY = this.height * this.stage.groundMaxY;
    p.x = Math.max(42, Math.min(this.width - 42, p.x));
    p.y = Math.max(minY, Math.min(maxY, p.y));
  }

  private performPlayerMeleeHit(): void {
    const p = this.player;
    const def = HEROES[p.heroId];
    const giantBoost = p.giantTimer > 0 ? 2.1 : 1;
    const reach = def.range * giantBoost;
    const isFinisher = p.comboStep === 0; // already incremented
    let hits = 0;

    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const dx = e.x - p.x;
      const dy = Math.abs(e.y - p.y);
      const inFront = p.facing === 1 ? dx >= -28 && dx <= reach + 32 : dx <= 28 && dx >= -(reach + 32);
      if (inFront && dy <= 52 * giantBoost && Math.abs(e.z - p.z) <= 110 * giantBoost) {
        const dmg = Math.round(def.attack * (isFinisher ? 1.45 : 1.0) * (p.giantTimer > 0 ? 1.6 : 1));
        this.damageEnemy(e, dmg, p.facing, isFinisher || p.giantTimer > 0);
        hits++;
      }
    }

    if (hits > 0) {
      this.energy = Math.min(100, this.energy + hits * 4.5);
      if (isFinisher || p.giantTimer > 0) {
        soundEngine.hitHeavy();
        this.hitStop = 0.04;
        this.shakeMag = Math.max(this.shakeMag, 6.5);
      } else {
        soundEngine.hitLight();
      }
    }
  }

  private updateAssists(dt: number): void {
    for (let i = this.assists.length - 1; i >= 0; i--) {
      const a = this.assists[i];
      a.animTime += dt;
      a.timer -= dt;
      if (a.z > 0) a.z = Math.max(0, a.z - 220 * dt);
      if (!a.fired && a.timer < 0.72) {
        a.fired = true;
        this.fireHeroSpecial(a.heroId, a.x, a.y, a.z, a.facing);
        this.addRing(a.x, a.y, HEROES[a.heroId].energyColor, 54);
      }
      if (a.timer <= 0) {
        this.addParticleBurst(a.x, a.y, 40, HEROES[a.heroId].energyColor, 8, 'spark');
        this.assists.splice(i, 1);
      }
    }
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const minY = this.height * this.stage.groundMinY;
    const maxY = this.height * this.stage.groundMaxY;

    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const def = ENEMIES[e.enemyId];
      const slowMult = e.slowTimer > 0 ? 0.45 : 1;
      e.slowTimer = Math.max(0, e.slowTimer - dt);
      e.animTime += dt * slowMult;
      e.hitFlash = Math.max(0, e.hitFlash - dt * 5.5);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt * slowMult);

      // Thanos Phase 2 trigger at 50% HP -> Infinity Gauntlet!
      if (e.enemyId === 'thanos' && e.phase === 1 && e.hp <= e.maxHp * 0.5) {
        e.phase = 2;
        e.alertText = 'Infinity Gauntlet Unleashed';
        this.flashAlpha = 0.42;
        this.flashColor = '#C084FC';
        this.shakeMag = 14;
        this.addRing(e.x, e.y, '#C084FC', 190);
        this.showBanner('Thanos Activates the Infinity Gauntlet', 'Phase 2 · Watch for Power & Space Stone attacks', '#C084FC', 2.8);
        soundEngine.bossAlert();
      }

      if (e.state === 'enter') {
        e.stateTimer -= dt;
        const targetEnterX = e.x > this.width * 0.5 ? this.width - 110 : 110;
        e.x += (targetEnterX - e.x) * Math.min(1, dt * 3.5);
        e.facing = p.x >= e.x ? 1 : -1;
        if (e.stateTimer <= 0) e.state = 'chase';
        continue;
      }

      if (e.state === 'hurt') {
        e.stateTimer -= dt;
        e.x += e.vx * dt;
        e.vx *= 0.85;
        e.x = Math.max(36, Math.min(this.width - 36, e.x));
        if (e.stateTimer <= 0) e.state = 'chase';
        continue;
      }

      if (e.state === 'windup') {
        e.stateTimer -= dt * slowMult;
        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = 0.28;
          e.hasDealtHit = false;
          this.executeEnemyAttack(e);
        }
        continue;
      }

      if (e.state === 'attack') {
        e.stateTimer -= dt;
        e.x += e.vx * dt;
        e.vx *= 0.88;
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = def.isBoss ? 0.45 : 0.35;
          e.alertText = null;
        }
        continue;
      }

      if (e.state === 'recover') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) e.state = 'chase';
        continue;
      }

      // Chase & flank AI
      e.facing = p.x >= e.x ? 1 : -1;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy);

      const desiredSide = e.x < p.x ? -1 : 1;
      const desiredX = p.x + desiredSide * Math.min(def.attackRange * 0.82, e.flankRadius);
      const desiredY = p.y + Math.sin(e.flankAngle + this.time * 0.8) * 32;

      const mvX = desiredX - e.x;
      const mvY = desiredY - e.y;
      const mvLen = Math.hypot(mvX, mvY) || 1;
      e.x += (mvX / mvLen) * def.speed * slowMult * dt;
      e.y += (mvY / mvLen) * def.speed * 0.65 * slowMult * dt;
      e.x = Math.max(40, Math.min(this.width - 40, e.x));
      e.y = Math.max(minY, Math.min(maxY, e.y));

      const canAttack = dist <= def.attackRange + 38 && Math.abs(dy) <= (def.isBoss ? 88 : 54);
      if (canAttack && e.attackCooldown <= 0) {
        e.state = 'windup';
        e.stateTimer = def.isBoss ? 0.52 : 0.42;
        e.attackCooldown = def.attackCooldown * (e.phase >= 2 ? 0.8 : 1);
        e.attackPattern = (e.attackPattern + 1) % 3;

        if (def.isBoss) {
          this.spawnBossTelegraph(e);
        }
      }
    }
  }

  private spawnBossTelegraph(e: EnemyEntity): void {
    const p = this.player;
    if (e.enemyId === 'thanos' && e.phase >= 2) {
      if (e.attackPattern === 0) {
        e.alertText = 'Power Stone Shockwave';
        this.telegraphs.push({
          uid: this.uidCounter++,
          x: e.x,
          y: e.y,
          radiusX: 195,
          radiusY: 72,
          timer: 0.72,
          maxTimer: 0.72,
          color: '#C084FC',
          kind: 'slam',
          damage: 34,
          resolved: false,
        });
      } else if (e.attackPattern === 1) {
        e.alertText = 'Space Stone Meteor';
        for (let i = 0; i < 3; i++) {
          const tx = Math.max(80, Math.min(this.width - 80, p.x + (i - 1) * 145));
          const ty = Math.max(this.height * this.stage.groundMinY, Math.min(this.height * this.stage.groundMaxY, p.y + (i % 2 === 0 ? -12 : 22)));
          this.telegraphs.push({
            uid: this.uidCounter++,
            x: tx,
            y: ty,
            radiusX: 78,
            radiusY: 32,
            timer: 0.95 + i * 0.14,
            maxTimer: 0.95 + i * 0.14,
            color: '#38BDF8',
            kind: 'meteor',
            damage: 28,
            resolved: false,
          });
        }
      } else {
        e.alertText = 'Reality Stone Surge';
      }
    } else if (e.enemyId === 'cull_obsidian') {
      e.alertText = 'Hammer Slam';
      this.telegraphs.push({
        uid: this.uidCounter++,
        x: e.x + e.facing * 68,
        y: e.y,
        radiusX: 118,
        radiusY: 46,
        timer: 0.62,
        maxTimer: 0.62,
        color: '#F97316',
        kind: 'slam',
        damage: 28,
        resolved: false,
      });
    } else if (e.enemyId === 'ebony_maw') {
      e.alertText = 'Telekinetic Shards';
    } else if (e.enemyId === 'loki') {
      e.alertText = 'Scepter Blast';
    }
  }

  private executeEnemyAttack(e: EnemyEntity): void {
    const def = ENEMIES[e.enemyId];
    const p = this.player;

    if (e.enemyId === 'chitauri') {
      soundEngine.beam();
      this.spawnProjectile({
        owner: 'enemy',
        kind: 'beam',
        x: e.x + e.facing * 22,
        y: e.y,
        z: 42,
        vx: e.facing * 430,
        vy: 0,
        vz: 0,
        damage: def.damage,
        radius: 14,
        color: '#38BDF8',
        secondaryColor: '#E0F2FE',
        life: 1.8,
        pierce: 1,
      });
      return;
    }

    if (e.enemyId === 'loki') {
      soundEngine.beam();
      for (const vy of [-55, 0, 55]) {
        this.spawnProjectile({
          owner: 'enemy',
          kind: 'scepter',
          x: e.x + e.facing * 24,
          y: e.y,
          z: 46,
          vx: e.facing * 480,
          vy,
          vz: 0,
          damage: def.damage,
          radius: 16,
          color: '#38BDF8',
          secondaryColor: '#FACC15',
          life: 1.9,
          pierce: 1,
        });
      }
      return;
    }

    if (e.enemyId === 'ebony_maw') {
      soundEngine.smash();
      for (let i = -1; i <= 1; i++) {
        this.spawnProjectile({
          owner: 'enemy',
          kind: 'rubble',
          x: e.x + e.facing * 28,
          y: e.y + i * 36,
          z: 52,
          vx: e.facing * 440,
          vy: i * 40,
          vz: 0,
          damage: def.damage,
          radius: 20,
          color: '#64748B',
          secondaryColor: '#94A3B8',
          life: 1.8,
          pierce: 1,
        });
      }
      return;
    }

    if (e.enemyId === 'thanos') {
      if (e.phase >= 2 && e.attackPattern === 2) {
        soundEngine.beam();
        for (const vy of [-80, 0, 80]) {
          this.spawnProjectile({
            owner: 'enemy',
            kind: 'hex',
            x: e.x + e.facing * 32,
            y: e.y,
            z: 52,
            vx: e.facing * 520,
            vy,
            vz: 0,
            damage: 26,
            radius: 22,
            color: '#F43F5E',
            secondaryColor: '#FACC15',
            life: 2.0,
            pierce: 1,
          });
        }
        return;
      }
      // Double-blade rush lunge
      e.vx = e.facing * 340;
      const dist = Math.hypot(p.x - e.x, p.y - e.y);
      if (dist <= def.attackRange + 35 && Math.abs(p.y - e.y) <= 68 && p.z < 60) {
        this.damagePlayer(def.damage);
      }
      return;
    }

    // Melee rush / slash for Outrider, Sakaaran, Cull, Proxima, Corvus
    e.vx = e.facing * (def.isBoss ? 290 : 180);
    const dist = Math.hypot(p.x - e.x, p.y - e.y);
    if (dist <= def.attackRange + 24 && Math.abs(p.y - e.y) <= 52 && p.z < 52) {
      this.damagePlayer(def.damage);
    }
  }

  private damageEnemy(e: EnemyEntity, amount: number, dir: 1 | -1, heavy: boolean): void {
    if (e.state === 'dead') return;
    const def = ENEMIES[e.enemyId];
    e.hp -= amount;
    e.hitFlash = 1.0;
    this.combo++;
    this.comboTimer = 2.8;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.score += Math.round(amount * (1 + Math.min(2, this.combo * 0.05)));

    this.addFloatingText(
      e.x + (Math.random() - 0.5) * 18,
      e.y,
      68 * def.scale,
      `${amount}`,
      heavy ? '#FACC15' : '#FFFFFF',
      heavy ? 28 : 22
    );
    this.addParticleBurst(e.x, e.y, 44 * def.scale, heavy ? '#F59E0B' : '#F8FAFC', heavy ? 11 : 6, 'spark');

    if (!def.isBoss || heavy) {
      e.vx = dir * (heavy ? 260 : 120);
      if (!def.isBoss) {
        e.state = 'hurt';
        e.stateTimer = heavy ? 0.34 : 0.22;
      }
    }

    if (e.hp <= 0) {
      e.hp = 0;
      e.state = 'dead';
      this.defeatedCount++;
      this.score += def.scoreValue;
      this.energy = Math.min(100, this.energy + (def.isBoss ? 32 : 8));
      this.shakeMag = Math.max(this.shakeMag, def.isBoss ? 18 : 6);
      this.addRing(e.x, e.y, def.energyColor, def.isBoss ? 140 : 62);
      this.addParticleBurst(e.x, e.y, 40, def.energyColor, def.isBoss ? 28 : 12, 'spark');
      soundEngine.smash();

      if (def.isBoss) {
        this.defeatedBossesRun.add(e.enemyId);
        this.hitStop = 0.09;
        this.flashAlpha = 0.4;
        this.flashColor = '#FFFFFF';
        this.addFloatingText(e.x, e.y, 110, `${def.name} Defeated`, '#F59E0B', 32);
      }

      // Drop pickups
      if (def.isBoss || Math.random() < 0.28) {
        this.pickups.push({
          uid: this.uidCounter++,
          kind: def.isBoss || Math.random() < 0.55 ? 'health' : 'energy',
          x: e.x,
          y: e.y,
          z: 24,
          vz: 240,
          value: def.isBoss ? 65 : 32,
          life: 11,
          bobPhase: Math.random() * Math.PI * 2,
        });
      }
    }
  }

  private damagePlayer(amount: number): void {
    const p = this.player;
    if (p.invulnTimer > 0) return;
    const member = this.squad[this.activeSlot];
    if (!member || !member.alive) return;

    const finalDmg = Math.max(4, Math.round(amount * (p.giantTimer > 0 ? 0.5 : 1)));
    member.hp = Math.max(0, member.hp - finalDmg);
    p.hitFlash = 1.0;
    p.invulnTimer = 0.68;
    p.state = 'hurt';
    p.stateTimer = 0.2;
    this.shakeMag = Math.max(this.shakeMag, 8);
    this.flashAlpha = 0.2;
    this.flashColor = '#DC2626';
    this.combo = 0;
    soundEngine.hurt();

    this.addFloatingText(p.x, p.y, 82, `-${finalDmg}`, '#EF4444', 25);

    if (member.hp <= 0) {
      member.alive = false;
      const nextAlive = this.squad.findIndex((m) => m.alive);
      if (nextAlive >= 0) {
        this.addFloatingText(p.x, p.y, 108, `${HEROES[member.heroId].name} Down!`, '#EF4444', 28);
        this.switchHero(nextAlive);
      } else {
        this.phase = 'GAME_OVER';
        soundEngine.defeat();
        this.callbacks.onGameOver({
          score: this.score,
          maxCombo: this.maxCombo,
          defeatedCount: this.defeatedCount,
          elapsedSeconds: this.elapsedSeconds,
        });
      }
    }
    this.emitHud();
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.spin += dt * 15;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      if (pr.kind === 'boulder') {
        pr.z += pr.vz * dt;
        pr.vz -= 680 * dt;
        if (pr.z < 10) {
          pr.z = 10;
          pr.vz = 0;
          pr.life = Math.min(pr.life, 0.1);
        }
      }

      if (pr.returning && pr.life < pr.maxLife * 0.55) {
        const dx = p.x - pr.x;
        const dy = p.y - pr.y;
        const dist = Math.hypot(dx, dy) || 1;
        pr.vx = (dx / dist) * 760;
        pr.vy = (dy / dist) * 380;
        if (dist < 36) {
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      if (pr.owner === 'player') {
        for (const e of this.enemies) {
          if (e.state === 'dead' || pr.hitIds.has(e.uid)) continue;
          const dist = Math.hypot(e.x - pr.x, (e.y - pr.y) * 1.4);
          if (dist <= pr.radius + 26 * ENEMIES[e.enemyId].scale) {
            pr.hitIds.add(e.uid);
            this.damageEnemy(e, pr.damage, pr.vx >= 0 ? 1 : -1, pr.radius >= 22);
            if (pr.kind === 'web') e.slowTimer = 2.6;
            pr.pierce--;
            if (pr.pierce <= 0 && !pr.returning) {
              pr.life = 0;
              break;
            }
          }
        }
      } else {
        const dist = Math.hypot(p.x - pr.x, (p.y - pr.y) * 1.4);
        if (dist <= pr.radius + 22 && Math.abs(p.z + 36 - pr.z) < 58) {
          this.damagePlayer(pr.damage);
          pr.life = 0;
        }
      }

      if (pr.life <= 0 || pr.x < -120 || pr.x > this.width + 120) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateTelegraphs(dt: number): void {
    const p = this.player;
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tz = this.telegraphs[i];
      tz.timer -= dt;
      if (tz.timer <= 0 && !tz.resolved) {
        tz.resolved = true;
        soundEngine.smash();
        this.shakeMag = Math.max(this.shakeMag, 10);
        this.addRing(tz.x, tz.y, tz.color, tz.radiusX);
        this.groundMarks.push({
          x: tz.x,
          y: tz.y,
          radius: tz.radiusX * 0.65,
          color: tz.color,
          life: 3.0,
          maxLife: 3.0,
          kind: 'crack',
        });
        this.addParticleBurst(tz.x, tz.y, 16, tz.color, 16, 'spark');

        const nx = (p.x - tz.x) / tz.radiusX;
        const ny = (p.y - tz.y) / tz.radiusY;
        if (nx * nx + ny * ny <= 1.0 && p.z < 64) {
          this.damagePlayer(tz.damage);
        }
        this.telegraphs.splice(i, 1);
      }
    }
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    const active = this.squad[this.activeSlot];
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const orb = this.pickups[i];
      orb.life -= dt;
      if (orb.z > 0 || orb.vz !== 0) {
        orb.z += orb.vz * dt;
        orb.vz -= 820 * dt;
        if (orb.z < 0) {
          orb.z = 0;
          orb.vz = 0;
        }
      }
      const dist = Math.hypot(p.x - orb.x, p.y - orb.y);
      if (dist < 46) {
        soundEngine.pickup();
        if (orb.kind === 'health' && active) {
          active.hp = Math.min(active.maxHp, active.hp + orb.value);
          this.addFloatingText(p.x, p.y, 88, `+${orb.value} HP`, '#34D399', 22);
        } else {
          this.energy = Math.min(100, this.energy + 28);
          this.addFloatingText(p.x, p.y, 88, '+Charge', '#38BDF8', 22);
        }
        this.pickups.splice(i, 1);
        continue;
      }
      if (orb.life <= 0) this.pickups.splice(i, 1);
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z = Math.max(0, pt.z + pt.vz * dt);
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.z += ft.vy * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private updateGroundMarks(dt: number): void {
    for (let i = this.groundMarks.length - 1; i >= 0; i--) {
      this.groundMarks[i].life -= dt;
      if (this.groundMarks[i].life <= 0) this.groundMarks.splice(i, 1);
    }
  }

  private handleStageOrGameCleared(): void {
    soundEngine.victory();
    const defeatedList = Array.from(this.defeatedBossesRun);
    if (this.mode === 'boss_rush') {
      this.lastStoneEarned = 'soul';
      this.phase = 'VICTORY';
      this.callbacks.onVictory({
        mode: 'boss_rush',
        score: this.score,
        maxCombo: this.maxCombo,
        defeatedCount: this.defeatedCount,
        elapsedSeconds: this.elapsedSeconds,
        stoneEarned: 'soul',
        defeatedBosses: defeatedList,
      });
    } else if (this.stage.id === 'sanctuary_bridge') {
      this.lastStoneEarned = this.stage.stoneReward;
      this.phase = 'VICTORY';
      this.callbacks.onVictory({
        mode: 'campaign',
        score: this.score,
        maxCombo: this.maxCombo,
        defeatedCount: this.defeatedCount,
        elapsedSeconds: this.elapsedSeconds,
        stoneEarned: this.stage.stoneReward,
        defeatedBosses: defeatedList,
      });
    } else {
      this.lastStoneEarned = this.stage.stoneReward;
      this.phase = 'STAGE_CLEAR';
      this.callbacks.onStageCleared({
        stageId: this.stage.id,
        mode: 'campaign',
        stoneEarned: this.stage.stoneReward,
        score: this.score,
        maxCombo: this.maxCombo,
        defeatedCount: this.defeatedCount,
        elapsedSeconds: this.elapsedSeconds,
        defeatedBosses: defeatedList,
      });
    }
    this.emitHud();
  }

  private spawnProjectile(config: {
    owner: 'player' | 'enemy';
    kind: ProjectileEntity['kind'];
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    damage: number;
    radius: number;
    color: string;
    secondaryColor: string;
    life: number;
    pierce: number;
    returning?: boolean;
  }): void {
    this.projectiles.push({
      uid: this.uidCounter++,
      ...config,
      maxLife: config.life,
      hitIds: new Set(),
      spin: 0,
    });
  }

  private addParticleBurst(
    x: number,
    y: number,
    z: number,
    color: string,
    count: number,
    kind: Particle['kind']
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 210;
      this.particles.push({
        x,
        y,
        z,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.4,
        vz: (Math.random() - 0.2) * 190,
        size: 2.5 + Math.random() * 4.5,
        color,
        alpha: 1,
        life: 0.25 + Math.random() * 0.28,
        maxLife: 0.5,
        kind,
      });
    }
  }

  private addRing(x: number, y: number, color: string, size: number): void {
    this.particles.push({
      x,
      y,
      z: 6,
      vx: 0,
      vy: 0,
      vz: 0,
      size,
      color,
      alpha: 0.95,
      life: 0.36,
      maxLife: 0.36,
      kind: 'ring',
    });
  }

  private addFloatingText(
    x: number,
    y: number,
    z: number,
    text: string,
    color: string,
    size: number
  ): void {
    this.floatingTexts.push({
      uid: this.uidCounter++,
      x,
      y,
      z,
      vy: 56,
      text,
      color,
      size,
      life: 0.85,
      maxLife: 0.85,
    });
  }

  private emitHud(): void {
    const bosses = this.enemies
      .filter((e) => e.state !== 'dead' && ENEMIES[e.enemyId].isBoss)
      .map((e) => {
        const def = ENEMIES[e.enemyId];
        return {
          id: e.enemyId,
          name: def.name,
          title: def.title,
          hp: Math.ceil(e.hp),
          maxHp: e.maxHp,
          phase: e.phase,
          alertText: e.alertText,
          accentColor: def.energyColor,
        };
      });

    const curWave = this.waves[this.waveIndex];
    const stone = this.lastStoneEarned ? INFINITY_STONES[this.lastStoneEarned] : null;
    this.callbacks.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      stageId: this.stage.id,
      stageName: this.mode === 'boss_rush' ? 'Boss Rush Arena' : this.stage.name,
      stageLocation: this.mode === 'boss_rush' ? 'Sanctuary II Deck' : this.stage.location,
      waveIndex: this.waveIndex,
      totalWaves: this.waves.length,
      waveLabel: curWave ? curWave.label : '',
      enemiesRemaining: this.enemies.filter((e) => e.state !== 'dead').length,
      score: this.score,
      combo: this.combo,
      maxCombo: this.maxCombo,
      defeatedCount: this.defeatedCount,
      elapsedSeconds: this.elapsedSeconds,
      energy: this.energy,
      assistCd: this.assistCd,
      assistMaxCd: ASSIST_MAX_CD,
      activeSlot: this.activeSlot,
      squad: this.squad.map((m) => ({ ...m })),
      bosses,
      bannerText: this.bannerText,
      bannerSub: this.bannerSub,
      bannerColor: stone && this.phase === 'STAGE_CLEAR' ? stone.color : this.bannerColor,
      lastStoneEarned: this.lastStoneEarned,
      muted: soundEngine.isMuted(),
    });
  }

  private render(): void {
    const shakeX = this.shakeMag > 0.2 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    const shakeY = this.shakeMag > 0.2 ? (Math.random() - 0.5) * this.shakeMag * 1.4 : 0;
    const bgImg = this.bgCache.get(this.stage.imagePath) ?? null;

    renderGameScene({
      ctx: this.ctx,
      width: this.width,
      height: this.height,
      stage: this.stage,
      bgImage: bgImg,
      time: this.time,
      shakeX,
      shakeY,
      flashAlpha: this.flashAlpha,
      flashColor: this.flashColor,
      player: this.player,
      assists: this.assists,
      enemies: this.enemies,
      projectiles: this.projectiles,
      telegraphs: this.telegraphs,
      particles: this.particles,
      pickups: this.pickups,
      floatingTexts: this.floatingTexts,
      groundMarks: this.groundMarks,
      ambientMotes: this.ambientMotes,
    });
  }
}
