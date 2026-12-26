import { useEffect, useRef, useState } from 'react';
import { drawEnemyPortrait, drawHeroPortrait } from '../game/renderer';
import { initCharacterSprites, subscribeSpritesLoaded } from '../game/sprites';
import type { EnemyId, HeroId } from '../game/types';

function useSpriteVersion(): number {
  const [ver, setVer] = useState(0);
  useEffect(() => {
    initCharacterSprites();
    return subscribeSpritesLoaded(() => setVer((v) => v + 1));
  }, []);
  return ver;
}

interface HeroAvatarProps {
  heroId: HeroId;
  size?: number;
  className?: string;
}

export function HeroAvatar({ heroId, size = 56, className = '' }: HeroAvatarProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const spriteVer = useSpriteVersion();

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawHeroPortrait(ctx, heroId, size);
  }, [heroId, size, spriteVer]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size }}
      className={`block shrink-0 rounded-md ${className}`}
      aria-hidden="true"
    />
  );
}

interface EnemyAvatarProps {
  enemyId: EnemyId;
  size?: number;
  className?: string;
}

export function EnemyAvatar({ enemyId, size = 52, className = '' }: EnemyAvatarProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const spriteVer = useSpriteVersion();

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawEnemyPortrait(ctx, enemyId, size);
  }, [enemyId, size, spriteVer]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size }}
      className={`block shrink-0 rounded-md ${className}`}
      aria-hidden="true"
    />
  );
}
