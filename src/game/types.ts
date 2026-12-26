export type GamePhase =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'STAGE_CLEAR'
  | 'GAME_OVER'
  | 'VICTORY';

export type GameMode = 'campaign' | 'boss_rush';

export type HeroId =
  | 'iron_man'
  | 'captain_america'
  | 'thor'
  | 'hulk'
  | 'black_widow'
  | 'hawkeye'
  | 'scarlet_witch'
  | 'doctor_strange'
  | 'black_panther'
  | 'spider_man'
  | 'captain_marvel'
  | 'ant_man'
  | 'war_machine'
  | 'vision';

export type EnemyId =
  | 'chitauri'
  | 'outrider'
  | 'sakaaran'
  | 'loki'
  | 'ebony_maw'
  | 'cull_obsidian'
  | 'proxima_midnight'
  | 'corvus_glaive'
  | 'thanos';

export type StageId = 'nyc' | 'compound' | 'sanctuary_hangar' | 'sanctuary_bridge';

export type InfinityStoneId = 'space' | 'power' | 'reality' | 'time' | 'soul' | 'mind';

export type AttackKind =
  | 'melee'
  | 'beam'
  | 'shield'
  | 'axe'
  | 'boulder'
  | 'dart'
  | 'arrow'
  | 'hex'
  | 'mystic'
  | 'web'
  | 'photon'
  | 'disc'
  | 'missile'
  | 'lightning'
  | 'slash'
  | 'scepter'
  | 'rubble'
  | 'meteor';

export interface HeroDef {
  id: HeroId;
  name: string;
  alias: string;
  role: 'Striker' | 'Bruiser' | 'Blaster' | 'Mystic' | 'Tactician';
  maxHp: number;
  speed: number;
  attack: number;
  range: number;
  scale: number;
  canFly: boolean;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  energyColor: string;
  specialKind: AttackKind;
  specialName: string;
  specialCooldown: number;
  ultimateName: string;
  summary: string;
}

export interface EnemyDef {
  id: EnemyId;
  name: string;
  title: string;
  isBoss: boolean;
  maxHp: number;
  speed: number;
  damage: number;
  scale: number;
  attackRange: number;
  attackCooldown: number;
  scoreValue: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  energyColor: string;
}

export interface WaveDef {
  label: string;
  spawns: Array<{ enemyId: EnemyId; count: number; side?: 'left' | 'right' | 'both' }>;
}

export interface StageDef {
  id: StageId;
  index: number;
  name: string;
  location: string;
  description: string;
  imagePath: string;
  groundMinY: number; // normalized 0..1
  groundMaxY: number; // normalized 0..1
  ambientType: 'embers' | 'ash' | 'sparks' | 'stars';
  tintColor: string;
  bossName: string;
  stoneReward: InfinityStoneId;
  waves: WaveDef[];
}

export interface InfinityStoneDef {
  id: InfinityStoneId;
  name: string;
  color: string;
  glow: string;
}

export interface SquadMemberState {
  heroId: HeroId;
  hp: number;
  maxHp: number;
  alive: boolean;
  specialCd: number;
  specialMaxCd: number;
}

export interface BossHudInfo {
  id: EnemyId;
  name: string;
  title: string;
  hp: number;
  maxHp: number;
  phase: number;
  alertText: string | null;
  accentColor: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  stageId: StageId;
  stageName: string;
  stageLocation: string;
  waveIndex: number;
  totalWaves: number;
  waveLabel: string;
  enemiesRemaining: number;
  score: number;
  combo: number;
  maxCombo: number;
  defeatedCount: number;
  elapsedSeconds: number;
  energy: number; // 0..100 for Ultimate
  assistCd: number;
  assistMaxCd: number;
  activeSlot: number;
  squad: SquadMemberState[];
  bosses: BossHudInfo[];
  bannerText: string | null;
  bannerSub: string | null;
  bannerColor: string;
  lastStoneEarned: InfinityStoneId | null;
  muted: boolean;
}

export interface SavedProgress {
  highScore: number;
  bestCombo: number;
  clearedStages: StageId[];
  collectedStones: InfinityStoneId[];
  defeatedBosses: EnemyId[];
  bossRushCleared: boolean;
  selectedTeam: HeroId[];
  muted: boolean;
}

// --- Internal simulation entities ---

export interface PlayerEntity {
  heroId: HeroId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: 1 | -1;
  state: 'idle' | 'run' | 'jump' | 'attack' | 'special' | 'ultimate' | 'dash' | 'hurt';
  stateTimer: number;
  comboStep: number;
  comboResetTimer: number;
  attackCooldown: number;
  hasDealtHit: boolean;
  invulnTimer: number;
  dashCooldown: number;
  giantTimer: number; // Ant-Man Giant-Man ultimate!
  animTime: number;
  hitFlash: number;
  ghosts: Array<{ x: number; y: number; z: number; facing: 1 | -1; alpha: number; color: string }>;
}

export interface AssistEntity {
  heroId: HeroId;
  x: number;
  y: number;
  z: number;
  facing: 1 | -1;
  timer: number;
  fired: boolean;
  animTime: number;
}

export interface EnemyEntity {
  uid: number;
  enemyId: EnemyId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  state: 'enter' | 'chase' | 'windup' | 'attack' | 'hurt' | 'recover' | 'dead';
  stateTimer: number;
  attackCooldown: number;
  attackPattern: number;
  hasDealtHit: boolean;
  hitFlash: number;
  animTime: number;
  phase: number;
  flankAngle: number;
  flankRadius: number;
  alertText: string | null;
  gauntletStone: InfinityStoneId | null;
  slowTimer: number;
  targetX: number;
  targetY: number;
}

export interface ProjectileEntity {
  uid: number;
  owner: 'player' | 'enemy';
  kind: AttackKind;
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
  maxLife: number;
  pierce: number;
  hitIds: Set<number>;
  returning?: boolean;
  spin: number;
}

export interface TelegraphZone {
  uid: number;
  x: number;
  y: number;
  radiusX: number;
  radiusY: number;
  timer: number;
  maxTimer: number;
  color: string;
  kind: 'slam' | 'meteor' | 'lightning' | 'wave' | 'beam';
  damage: number;
  resolved: boolean;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'spark' | 'ring' | 'smoke' | 'bolt' | 'ember' | 'shard' | 'web';
  angle?: number;
}

export interface PickupOrb {
  uid: number;
  kind: 'health' | 'energy';
  x: number;
  y: number;
  z: number;
  vz: number;
  value: number;
  life: number;
  bobPhase: number;
}

export interface FloatingText {
  uid: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface GroundMark {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'crack' | 'scorch' | 'portal';
}

export interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  color: string;
}
