import type { EnemyId, HeroId, InfinityStoneId, SavedProgress, StageId } from './types';

const STORAGE_KEY = 'avengers_endgame_brawler_save_v1';

export const DEFAULT_TEAM: HeroId[] = ['iron_man', 'captain_america', 'thor'];

const DEFAULT_PROGRESS: SavedProgress = {
  highScore: 0,
  bestCombo: 0,
  clearedStages: [],
  collectedStones: [],
  defeatedBosses: [],
  bossRushCleared: false,
  selectedTeam: [...DEFAULT_TEAM],
  muted: false,
};

export function loadProgress(): SavedProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS, selectedTeam: [...DEFAULT_TEAM] };
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    const team =
      Array.isArray(parsed.selectedTeam) && parsed.selectedTeam.length === 3
        ? (parsed.selectedTeam as HeroId[])
        : [...DEFAULT_TEAM];
    return {
      highScore: typeof parsed.highScore === 'number' ? parsed.highScore : 0,
      bestCombo: typeof parsed.bestCombo === 'number' ? parsed.bestCombo : 0,
      clearedStages: Array.isArray(parsed.clearedStages) ? (parsed.clearedStages as StageId[]) : [],
      collectedStones: Array.isArray(parsed.collectedStones)
        ? (parsed.collectedStones as InfinityStoneId[])
        : [],
      defeatedBosses: Array.isArray(parsed.defeatedBosses) ? (parsed.defeatedBosses as EnemyId[]) : [],
      bossRushCleared: Boolean(parsed.bossRushCleared),
      selectedTeam: team,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { ...DEFAULT_PROGRESS, selectedTeam: [...DEFAULT_TEAM] };
  }
}

export function saveProgress(progress: SavedProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or sandbox restriction failures
  }
}
