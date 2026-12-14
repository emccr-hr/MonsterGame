// Visible wild monsters on a biome map (designer, Round 62): they wander on encounter ground with
// their M8 sprites, and MapScene asks `at(tile)` before each step to start a battle with the one
// it walks into. The rules (where they appear, how they step, how big they look) are in
// src/logic/wildWalkers.ts; this file only draws and times them.
import type * as Phaser from 'phaser';
import { content } from '../data';
import type { Rng } from '../logic/rng';
import { species } from '../logic/monster';
import { isRareSpawn } from '../logic/rareSpawn';
import type { Spawn } from '../logic/spawning';
import { mapSpriteSize, sameTile, spawnWalker, walkersFor, wanderStep, WALKERS, type Tile, type Walker } from '../logic/wildWalkers';
import { drawMonster } from './monsterArt';

interface Shown extends Walker {
  sprite: Phaser.GameObjects.Container;
  /** The sprite's own size, so it stands on its tile's bottom edge. */
  px: number;
}

export interface WildWalkersOptions {
  biome: string;
  tileSize: number;
  /** Every encounter tile on the map: where they appear and walk. */
  ground: Tile[];
  /** Tiles the player stands on or is walking into (they never step there). */
  playerTiles: () => Tile[];
  teamLevels: () => number[];
  rng: Rng;
  /** A dragon egg just appeared (Round 96): the map announces it. */
  onRare?: (w: Walker) => void;
  /** Do monsters appear on their own here? Not in the Factory (Round 100): there they only drop out of tubes. */
  natural?: boolean;
}

export class WildWalkers {
  private readonly scene: Phaser.Scene;
  private readonly opts: WildWalkersOptions;
  private readonly shown: Shown[] = [];
  private nextId = 1;

  constructor(scene: Phaser.Scene, opts: WildWalkersOptions) {
    this.scene = scene;
    this.opts = opts;
    if (opts.natural === false) return;
    const target = walkersFor(opts.ground.length);
    for (let i = 0; i < target; i++) this.spawn();
    // Scene timers pause with the scene, so nobody moves during a battle or the menu.
    scene.time.addEvent({ delay: WALKERS.respawnMs, loop: true, callback: () => this.shown.length < target && this.spawn() });
  }

  /** The wild monster on this tile, if any. */
  at(tile: Tile): Walker | undefined {
    return this.shown.find((w) => sameTile(w.tile, tile));
  }

  /** Takes a monster off the map (the player walked into it); a new one comes later. */
  remove(id: number): void {
    const i = this.shown.findIndex((w) => w.id === id);
    if (i < 0) return;
    this.shown[i]!.sprite.destroy();
    this.shown.splice(i, 1);
  }

  /** Is this monster still on the map? */
  has(id: number): boolean {
    return this.shown.some((w) => w.id === id);
  }

  /** How many encounter tiles the map has. */
  get groundSize(): number {
    return this.opts.ground.length;
  }

  /**
   * A cyborg drops out of a tube (Round 100): it lands on the free grass tile nearest the nozzle
   * (at most 3 steps away) with a little bounce. Returns it, or null when there's no room.
   */
  drop(spawn: Spawn, near: Tile, how: { radius?: number; emergeFrom?: { x: number; y: number } } = {}): Walker | null {
    const taken = [...this.shown.map((w) => w.tile), ...this.opts.playerTiles()];
    const dist = (t: Tile) => Math.abs(t.x - near.x) + Math.abs(t.y - near.y);
    const free = this.opts.ground.filter((g) => dist(g) <= (how.radius ?? 3) && !taken.some((u) => sameTile(u, g)));
    // Out of a tube: the tile nearest the nozzle. Out of a hideout (Round 101): anywhere close by.
    const tile = how.emergeFrom ? free[this.opts.rng.int(0, free.length - 1)] : free.sort((a, b) => dist(a) - dist(b))[0];
    if (!tile) return null;
    const shown = this.show({ id: this.nextId++, spawn, tile: { ...tile } });
    const T = this.opts.tileSize;
    const land = { x: shown.sprite.x, y: shown.sprite.y };
    this.scene.tweens.killTweensOf(shown.sprite);
    if (how.emergeFrom) {
      // Walks out of the hideout's door, growing from small (it was inside).
      shown.sprite.setAlpha(1).setPosition(how.emergeFrom.x, how.emergeFrom.y).setScale(0.4);
      this.scene.tweens.add({ targets: shown.sprite, x: land.x, y: land.y, scaleX: 1, scaleY: 1, duration: 600, ease: 'Sine.easeOut' });
    } else {
      shown.sprite.setAlpha(1).setY(land.y - T * 1.2);
      this.scene.tweens.add({ targets: shown.sprite, y: land.y, duration: 420, ease: 'Bounce.easeOut' });
    }
    return shown;
  }

  /** For the test hook. */
  list(): { species: string; big: boolean; tile: Tile }[] {
    return this.shown.map((w) => ({ species: w.spawn.species, big: w.spawn.big, tile: { ...w.tile } }));
  }

  private place(w: Shown, tile: Tile): { x: number; y: number } {
    const T = this.opts.tileSize;
    return { x: tile.x * T + T / 2, y: tile.y * T + T - w.px / 2 + 2 };
  }

  private spawn(): void {
    const player = this.opts.playerTiles()[0] ?? { x: -99, y: -99 };
    const taken = [...this.shown.map((w) => w.tile), ...this.opts.playerTiles()];
    const w = spawnWalker(content, this.opts.biome, this.opts.teamLevels(), this.opts.ground, taken, player, this.nextId++, this.opts.rng);
    if (w) this.show(w);
  }

  /** Draws a new walker, fades it in and starts it wandering. */
  private show(w: Walker): Shown {
    const px = mapSpriteSize(species(content, w.spawn.species).scale, w.spawn.big);
    // No star on the map: Big Monsters just look bigger (Round 62).
    const sprite = drawMonster(this.scene, { species: w.spawn.species }, 0, 0, px).setDepth(4.5);
    // A soft shadow under its feet, so it stands out on dark grass or bright snow.
    sprite.addAt(this.scene.add.ellipse(0, px * 0.42, px * 0.8, px * 0.22, 0x000000, 0.28), 0);
    const shown: Shown = { ...w, sprite, px };
    const at = this.place(shown, w.tile);
    sprite.setPosition(at.x, at.y).setAlpha(0);
    this.scene.tweens.add({ targets: sprite, alpha: 1, duration: 400 });
    this.shown.push(shown);
    if (isRareSpawn(content, w.spawn)) {
      // A gold star bounces over a dragon egg (Round 96), so you can find it after the banner.
      const star = this.scene.add.star(0, -px / 2 - 14, 5, 6, 13, 0xffd166).setStrokeStyle(2, 0x7a5c00);
      sprite.add(star);
      this.scene.tweens.add({ targets: star, y: star.y - 8, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.opts.onRare?.(w);
    }
    this.scheduleStep(shown);
    return shown;
  }

  private scheduleStep(w: Shown): void {
    const { min, max } = WALKERS.stepMs;
    this.scene.time.delayedCall(this.opts.rng.int(min, max), () => {
      if (!this.shown.includes(w)) return;
      this.step(w);
      this.scheduleStep(w);
    });
  }

  private step(w: Shown): void {
    const ground = this.opts.ground;
    const canEnter = (t: Tile) =>
      ground.some((g) => sameTile(g, t)) && !this.shown.some((o) => sameTile(o.tile, t)) && !this.opts.playerTiles().some((p) => sameTile(p, t));
    const next = wanderStep(w.tile, canEnter, this.opts.rng);
    if (sameTile(next, w.tile)) return;
    // Sprites face left; turn around when walking right.
    if (next.x !== w.tile.x) w.sprite.setScale(next.x > w.tile.x ? -1 : 1, 1);
    w.tile = next;
    const to = this.place(w, next);
    this.scene.tweens.add({ targets: w.sprite, x: to.x, y: to.y, duration: 450, ease: 'Sine.easeInOut' });
    // A little hop while walking.
    const child = w.sprite.list[1] as Phaser.GameObjects.Components.Transform | undefined;
    if (child) this.scene.tweens.add({ targets: child, y: -3, duration: 110, yoyo: true, repeat: 1 });
  }
}
