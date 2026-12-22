import * as Phaser from 'phaser';
import { mapCheer } from '../ui/attackFx';
import { addSprite } from '../ui/sprites';
import { COLORS, FONT, GAME_HEIGHT, GAME_WIDTH, STEP_MS, TILE_SIZE } from '../config';
import { content } from '../data';
import { ANSONVILLE, mapById, paletteAt, type GameMap } from '../data/maps';
import { debugLevelTeam, readyToEvolve } from '../logic/collection';
import { stepOnEncounterGround } from '../logic/encounterRate';
import { createRng, type Rng } from '../logic/rng';
import { arenaGate } from '../logic/ending';
import { gateProgress, useReviver } from '../logic/world';
import { currentGame, freshSeed, getGame, saveGame, setGame } from '../state/game';
import { getWorld, isBiomeOpen, markTipSeen, openAllBiomes, setPlayerPosition } from '../state/world';
import { reportState } from '../testHook';
import { playMusic, playSfx } from '../ui/audio';
import { drawMapArt, drawPin, teleportSparkle } from '../ui/mapArt';
import { cameraScrollFor } from '../ui/displayMath';
import { addCharacter } from '../ui/sprites';
import { drawMonster } from '../ui/monsterArt';
import { canCrossWater, ridingMonster, stepMs } from '../logic/riding';
import { WildWalkers } from '../ui/wildWalkers';
import { mapSpriteSize, SURPRISE_ENCOUNTER_RATE, walkersFor, type Walker } from '../logic/wildWalkers';
import { species } from '../logic/monster';
import { rareSpawnBanner } from '../logic/rareSpawn';
import { becomeMaster, schoolText } from '../logic/school';
import { hasNaturalSpawns, rollTubeSpawn, type Spawn } from '../logic/spawning';
import {
  add,
  beltStep,
  besideTile,
  charAt,
  findAll,
  gateBiome,
  gateTile,
  height,
  isWalkable,
  kindAt,
  kindOf,
  startTile,
  width,
  type Dir,
  type Tile,
  type TileKind,
} from '../world/grid';
import { footPuff, startWeather } from '../ui/scenery';
import { sceneryFor } from '../ui/sceneryStyle';
import { WILD_ENCOUNTER, type WildEncounterEvent } from './events';
import type { EvolveData } from './EvolveScene';
import type { MenuData } from './MenuScene';
import { TUBES } from '../logic/tubes';
import { drawTubes, slideDown } from '../ui/tubes';
import { OUTBREAK, outbreakBanner, outbreakSpawn, rollOutbreak } from '../logic/outbreak';
import { collectTrap, timeLeftWords, trapAt, trapStatus } from '../logic/traps';
import type { PlacedTrap } from '../logic/game';
import { drawTraps } from '../ui/traps';
import { startVillagers } from '../ui/villagers';
import { MAP_MESSAGE } from './TrapScene';

interface MapSceneData {
  /** Arriving in Ansonville from this biome: stand beside its gate. */
  from?: string;
  /** Restarting in place (debug unlock), teleporting, or back from the ending. */
  at?: Tile;
  /** A message to show on arrival (teleporting, after the credits). */
  arrive?: string;
}

const T = TILE_SIZE;
const MESSAGE_MS = 3000;
/** The conveyor belt moves you a tile this fast (Round 92): a bit quicker than walking. */
const BELT_STEP_MS = Math.round(STEP_MS * 0.75);
/** How often the map looks for monsters ready to evolve (Round 93). */
const EVOLVE_CHECK_MS = 500;
/** Riding (Round 97): how much of the player picture shows, from the top: head and body, legs hidden. */
const SEAT_SHOW = 0.78;
/** How long the rare spawn banner stays up (Round 96). */
const RARE_BANNER_MS = 5000;

const tipText = (id: string): string => content.guide.tips.find((t) => t.id === id)?.text ?? '';

const biomeName = (id: string): string => content.biomes.find((b) => b.id === id)?.name ?? id;

/**
 * One walkable map: Ansonville or a biome. Each map gets its own scene, keyed by its name
 * ("Ansonville", "Forest", "Beach", "Desert", "Snowy", "Volcano"). Grid movement, one tile per step.
 */
export class MapScene extends Phaser.Scene {
  private readonly map: GameMap;
  private tile: Tile = { x: 0, y: 0 };
  private facing: Dir = 'down';
  private queued: Dir | null = null;
  private moving = false;
  private paused = false;
  /** Visible wild monsters on a biome map (Round 62). */
  private walkers?: WildWalkers;
  private leaving = false;
  private stepsSinceEncounter = 0;
  /** When the map last came back from a battle or menu; the key that closed it is ignored here. */
  private resumedAt = 0;
  /** Traps set on this map (Round 102). */
  private trapLayer?: Phaser.GameObjects.Container;
  private nextEvolveCheck = 0;
  private rareBanner?: Phaser.GameObjects.Container;
  /** The last rare spawn banner's words, for the test hook. */
  private rareText = '';
  /** The monster having an outbreak on this map right now (Round 101), or ''. */
  private outbreak = '';
  private rng: Rng = createRng(1);
  private arrive?: string;
  /** Centered on the player's tile (the sprite inside stands on the tile's bottom edge). */
  private player!: Phaser.GameObjects.Container;
  /** The drawing inside `player`; it bobs and leans while walking. */
  private look!: Phaser.GameObjects.Image | Phaser.GameObjects.Arc;
  private lookY = 0;
  /** The player's own height in the container; riding lifts the player onto the monster (Round 88). */
  private baseLookY = 0;
  private rider?: Phaser.GameObjects.Container;
  /** The saddle and the rider's leg (Round 97). */
  private seat?: Phaser.GameObjects.Container;
  private walkStep = 0;
  private messageBox!: Phaser.GameObjects.Container;
  private messageText!: Phaser.GameObjects.Text;
  private wallet!: Phaser.GameObjects.Text;
  private gemIcon?: Phaser.GameObjects.Image;
  private messageTimer?: Phaser.Time.TimerEvent;
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd?: Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>;

  constructor(map: GameMap) {
    super(map.name);
    this.map = map;
  }

  init(data: MapSceneData): void {
    this.facing = 'down';
    this.queued = null;
    this.moving = false;
    this.paused = false;
    this.leaving = false;
    this.stepsSinceEncounter = 0;
    this.messageTimer = undefined;
    this.rareText = '';
    this.arrive = data.arrive;
    // Real time is the seed (or ?seed= in tests); the rules that matter take an Rng (ADR 0002).
    this.rng = createRng(freshSeed());

    const gate = data.from ? gateTile(this.map, data.from) : undefined;
    this.tile = data.at ?? (gate ? besideTile(this.map, gate) : startTile(this.map));
  }

  create(): void {
    this.drawMap();

    // The player's vector sprite (M8), or the old red dot if the file is missing.
    this.look = addCharacter(this, 'player-map', 0, T / 2 + 2, T * 1.25) ?? this.add.circle(0, 0, T * 0.38, 0xff5d73).setStrokeStyle(3, 0x1b1b1b);
    this.lookY = this.baseLookY = this.look.y;
    this.walkStep = 0;
    this.player = this.add.container(this.tile.x * T + T / 2, this.tile.y * T + T / 2, [this.look]).setDepth(5);
    this.drawRider();
    this.drawPenMonsters();
    const pool = this.wildPool();
    if (pool) this.walkers = this.makeWalkers(pool);
    if (this.map.tubes?.length) this.startTubes(); // Round 100: cyborgs drop out of tubes
    this.outbreak = '';
    if (this.map.hideout) this.maybeOutbreak(); // Round 101
    // Villagers walk around every village (Round 102): the biome maps with a trading post.
    if (this.map.biome && findAll(this.map, 'X').length) startVillagers(this, this.map.rows[0]!.length, (x, y) => isWalkable(kindAt(this.map, { x, y })) && kindAt(this.map, { x, y }) !== 'encounter', T);
    // Traps (Round 102): drawn now, and again every few seconds so a ready one shows its "!".
    this.drawMyTraps();
    this.time.addEvent({ delay: 5000, loop: true, callback: () => this.drawMyTraps() });
    // Weather over the map: snow, leaves, sand, embers... (owner, 2026-12-11)
    startWeather(this, sceneryFor(this.map.biome).weather, { fixed: true, depth: 10 });

    // The camera follows the player inside the map (done by hand: see cameraScrollFor in src/ui/display.ts).
    this.followPlayer();

    this.drawHud();
    this.setupInput();
    const music = () => playMusic(this.map.biome ?? 'ansonville'); // M8: each area has its own song
    music();

    // Back from a battle, evolving or the menu (they pause this scene and resume it after).
    const onResume = () => {
      this.resumedAt = performance.now();
      this.drawRider(); // the Team screen may have started or stopped a ride
      music();
      this.paused = false;
      this.queued = null;
      this.moving = false;
      setPlayerPosition(this.map.id, this.tile);
      this.report();
      this.menuTip();
      this.drawMyTraps();
      // A line left by an overlay (the trap screen: "Trap set!").
      const note = this.registry.get(MAP_MESSAGE) as string | undefined;
      if (note) {
        this.registry.remove(MAP_MESSAGE);
        this.showMessage(note);
      }
    };
    this.events.on('resume', onResume);
    this.events.once('shutdown', () => this.events.off('resume', onResume));

    setPlayerPosition(this.map.id, this.tile);
    saveGame();
    this.report();

    // First visit: show this screen's guide tip once.
    const tip = this.map.biome ? 'biome' : 'ansonville';
    if (this.arrive) {
      teleportSparkle(this, this.player.x, this.player.y);
      this.showMessage(this.arrive, 5000);
    } else if (markTipSeen(tip)) this.showMessage(tipText(tip), 5000);
    else this.menuTip();
  }

  /** Once you have a monster: tell about the M menu, once. */
  private menuTip(): void {
    if (getGame().team.length > 0 && markTipSeen('menu')) this.showMessage(tipText('menu'), 5000);
  }

  /** Keep the player in the middle of the view, without showing past the map's edges. */
  private followPlayer(): void {
    const cam = this.cameras.main;
    cam.scrollX = cameraScrollFor(this.player.x, GAME_WIDTH, width(this.map) * T);
    cam.scrollY = cameraScrollFor(this.player.y, GAME_HEIGHT, height(this.map) * T);
  }

  override update(): void {
    this.followPlayer();
    if (this.moving || this.paused || this.leaving) return;
    if (this.time.now >= this.nextEvolveCheck) {
      this.nextEvolveCheck = this.time.now + EVOLVE_CHECK_MS;
      if (this.evolveIfReady()) return;
    }
    const dir = this.queued ?? this.heldDir();
    this.queued = null;
    if (dir) {
      this.tryStep(dir);
      return;
    }
    // The conveyor belt carries you along while you don't press a key (Round 92).
    const carried = beltStep(this.map, this.tile, null);
    if (carried) this.tryStep(carried, true);
  }

  // ---- Input -----------------------------------------------------------------------------------

  private setupInput(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    this.cursors = kb.createCursorKeys();
    this.wasd = kb.addKeys('W,A,S,D') as Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>;

    // A quick tap queues one step, so short key presses never get lost between frames. Auto-repeat
    // events are ignored: holding a key is handled by heldDir(), and a queued repeat would add an
    // extra step after the key is let go.
    const tap = (dir: Dir) => (e: KeyboardEvent) => {
      if (!e.repeat && !this.paused && !this.leaving) this.queued = dir;
    };
    const once = (fn: () => void) => (e: KeyboardEvent) => {
      if (!e.repeat) fn();
    };
    kb.on('keydown-UP', tap('up'));
    kb.on('keydown-W', tap('up'));
    kb.on('keydown-DOWN', tap('down'));
    kb.on('keydown-S', tap('down'));
    kb.on('keydown-LEFT', tap('left'));
    kb.on('keydown-A', tap('left'));
    kb.on('keydown-RIGHT', tap('right'));
    kb.on('keydown-D', tap('right'));
    kb.on('keydown-SPACE', once(() => this.interact()));
    kb.on('keydown-ENTER', once(() => this.interact()));
    kb.on('keydown-ESC', () => this.hideMessage());
    kb.on('keydown-M', once(() => this.openMenu()));
    kb.on('keydown-T', once(() => this.openTrap())); // Round 102: set a trap

    if (import.meta.env.DEV) {
      // Debug only: U opens every gate (map parts and the shop arrive in M6).
      kb.on(
        'keydown-U',
        once(() => {
          openAllBiomes();
          this.scene.restart({ at: this.tile });
        }),
      );
      // Debug only: L levels the team up to its next evolve level, then evolves it.
      kb.on(
        'keydown-L',
        once(() => {
          if (this.paused || this.leaving || this.moving) return;
          setGame(debugLevelTeam(content, getGame()));
          saveGame();
          this.evolveIfReady();
        }),
      );
    }
  }

  /** M: Team, Bag, Monster Book, Save (M5). The map waits underneath. */
  private openMenu(): void {
    this.openOverlay('Menu');
  }

  /** Pauses the map and opens a screen on top (menu, shop); it resumes the map when it closes. */
  private openOverlay(key: 'Menu' | 'Shop' | 'Papai' | 'Pen' | 'Trap', extra: Record<string, unknown> = {}): void {
    if (this.paused || this.leaving || this.moving || this.justResumed()) return;
    this.paused = true;
    this.queued = null;
    this.hideMessage();
    this.scene.pause();
    this.scene.run(key, { ...extra, map: this.scene.key } satisfies MenuData);
  }

  /**
   * Evolving on its own (Round 93): any of your monsters at or past its evolve level grows now, with
   * the Evolve cutscene on top of the paused map. Catches the ones a battle doesn't: monsters that grew
   * in the pen, sit in the backpack, or were caught past their level. True if the cutscene started.
   */
  private evolveIfReady(): boolean {
    const ready = readyToEvolve(content, getGame());
    if (ready.length === 0) return false;
    this.paused = true;
    this.queued = null;
    this.hideMessage();
    this.scene.pause();
    this.scene.run('Evolve', { uids: ready.map((m) => m.uid), map: this.scene.key } satisfies EvolveData);
    return true;
  }

  private justResumed(): boolean {
    return performance.now() - this.resumedAt < 150;
  }

  private heldDir(): Dir | null {
    const c = this.cursors;
    const w = this.wasd;
    if (c?.up.isDown || w?.W.isDown) return 'up';
    if (c?.down.isDown || w?.S.isDown) return 'down';
    if (c?.left.isDown || w?.A.isDown) return 'left';
    if (c?.right.isDown || w?.D.isDown) return 'right';
    return null;
  }

  /** Space or Enter: close the message, or use whatever the player is facing. */
  private interact(): void {
    if (this.paused || this.leaving || this.justResumed()) return;
    const ahead = add(this.tile, this.facing);
    // At a school (Round 98): the first press shows its offer, a second press while it shows pays.
    if (kindAt(this.map, ahead) === 'school') {
      this.atSchool(this.messageBox.visible);
      return;
    }
    if (this.messageBox.visible) {
      this.hideMessage();
      return;
    }
    this.bump(ahead, kindAt(this.map, ahead), true);
  }

  // ---- Moving ----------------------------------------------------------------------------------

  /** One step `dir`; `carried` is the conveyor belt moving you (no walking hop, and you keep facing your way). */
  private tryStep(dir: Dir, carried = false): void {
    if (!carried) this.facing = dir;
    const next = add(this.tile, dir);
    const kind = kindAt(this.map, next);
    // Walking into a visible wild monster battles exactly that one (Round 62).
    const wild = this.walkers?.at(next);
    if (wild) {
      this.walkers!.remove(wild.id);
      this.startEncounter(this.wildPool()!, wild.spawn);
      return;
    }
    // Riding a Big Beach monster swims across water (Round 88).
    const swim = kind === 'water' && canCrossWater(content, getGame());
    if (!isWalkable(kind) && !swim) {
      this.bump(next, kind, false);
      return;
    }
    this.moving = true;
    if (!carried) this.walkAnimation(dir);
    if (!carried && !swim) footPuff(this, this.player.x, this.player.y + T * 0.42, paletteAt(this.map, this.tile.x, this.tile.y).ground);
    this.tweens.add({
      targets: this.player,
      x: next.x * T + T / 2,
      y: next.y * T + T / 2,
      duration: carried ? BELT_STEP_MS : stepMs(content, getGame(), STEP_MS), // riding is faster (Round 88)
      onComplete: () => {
        this.tile = next;
        this.moving = false;
        setPlayerPosition(this.map.id, next);
        if (this.messageBox.visible) this.placeMessageBox();
        (this.children.getByName('area') as Phaser.GameObjects.Text | null)?.setText(this.areaName());
        this.afterStep(kind);
        this.report();
      },
    });
  }

  /**
   * One step of walking: a little hop with a lean to one side, then the other side on the next
   * step, so the player looks like he's stepping left foot, right foot. He faces the way he walks.
   */
  /**
   * Riding (Round 88): the ridden monster under the player, or nothing when walking. Since Round 97 the
   * player sits on its back: his legs are hidden (the picture is cut at the waist, SEAT_SHOW) and a
   * saddle and one leg hanging down the side are drawn, so he looks seated, not standing on top.
   */
  private drawRider(): void {
    this.rider?.destroy();
    this.rider = undefined;
    this.seat?.destroy();
    this.seat = undefined;
    const m = ridingMonster(getGame());
    this.tweens.killTweensOf(this.look);
    const image = this.look instanceof Phaser.GameObjects.Image ? this.look : undefined;
    image?.setCrop();
    if (!m) {
      this.lookY = this.baseLookY;
      this.look.setY(this.lookY).setAngle(0);
      return;
    }
    // Bigger monsters look bigger to ride (a 4x dragon is about two and a half tiles long).
    const px = Math.max(T * 1.3, mapSpriteSize(species(content, m.species).scale, false) * 1.5);
    const cy = T / 2 + 2 - px * 0.42; // its feet on the bottom of the player's tile
    const seatY = cy - px * 0.2;
    this.rider = drawMonster(this, m, 0, cy, px);
    // The saddle, and the near leg hanging down the monster's side, drawn over its back.
    const g = this.add.graphics();
    g.fillStyle(0x8a4b22).lineStyle(2, 0x2a2030);
    g.fillEllipse(0, seatY + 2, T * 0.62, T * 0.2).strokeEllipse(0, seatY + 2, T * 0.62, T * 0.2);
    g.fillStyle(0x4a5568).fillRoundedRect(1, seatY, T * 0.17, T * 0.36, 3).strokeRoundedRect(1, seatY, T * 0.17, T * 0.36, 3);
    g.fillStyle(0x2a2030).fillRoundedRect(-1, seatY + T * 0.32, T * 0.24, T * 0.1, 2);
    this.seat = this.add.container(0, 0, [g]);
    this.player.addAt(this.rider, 0);
    this.player.addAt(this.seat, 1);
    if (image) {
      image.setCrop(0, 0, image.frame.width, image.frame.height * SEAT_SHOW);
      this.lookY = seatY + 4 + image.displayHeight * (1 - SEAT_SHOW);
    } else this.lookY = seatY;
    this.look.setY(this.lookY).setAngle(0);
    this.faceRider(image?.flipX ? 'left' : 'right');
  }

  /** The ridden monster and the saddle face the way the player rides (monster pictures face left). */
  private faceRider(dir: Dir): void {
    if (dir !== 'left' && dir !== 'right') return;
    const sx = dir === 'left' ? 1 : -1;
    this.rider?.setScale(sx, 1);
    this.seat?.setScale(-sx, 1);
  }

  /** Ansonville's pen (Round 89): the monsters in it wander around inside the fence. */
  private drawPenMonsters(): void {
    const area = this.map.pen;
    const pen = getGame().pen;
    if (!area || pen.length === 0) return;
    const spot = () => ({ x: (area.x + 0.7 + Math.random() * (area.w - 1.4)) * T, y: (area.y + 1 + Math.random() * (area.h - 1.8)) * T });
    for (const m of pen) {
      const at = spot();
      const look = drawMonster(this, m, at.x, at.y, T * 0.9).setDepth(4.5);
      const wander = () => {
        if (!look.active) return;
        const to = spot();
        look.setScale(to.x < look.x ? -1 : 1, 1);
        this.tweens.add({ targets: look, x: to.x, y: to.y, duration: 1400 + Math.random() * 1600, delay: 600 + Math.random() * 2400, ease: 'Sine.easeInOut', onComplete: wander });
      };
      wander();
    }
  }

  private walkAnimation(dir: Dir): void {
    if (this.look instanceof Phaser.GameObjects.Image) {
      if (dir === 'left') this.look.setFlipX(true);
      else if (dir === 'right') this.look.setFlipX(false);
    }
    this.walkStep++;
    this.tweens.killTweensOf(this.look);
    this.look.setY(this.lookY).setAngle(0);
    if (this.rider) {
      // Riding (Round 97): the monster walks with a little bounce and the rider rocks gently with it.
      this.faceRider(dir);
      const ry = this.rider.y;
      this.tweens.killTweensOf(this.rider);
      this.tweens.add({ targets: this.rider, y: ry - 3, duration: STEP_MS / 4, yoyo: true, ease: 'Sine.easeOut', onComplete: () => this.rider?.setY(ry) });
      this.tweens.add({ targets: this.look, y: this.lookY - 3, angle: this.walkStep % 2 ? 2 : -2, duration: STEP_MS / 4, yoyo: true, ease: 'Sine.easeOut' });
      return;
    }
    this.tweens.add({
      targets: this.look,
      y: this.lookY - 3,
      angle: this.walkStep % 2 ? 7 : -7,
      duration: STEP_MS / 2,
      yoyo: true,
      ease: 'Sine.easeOut',
    });
  }

  /** Walking into (or pressing Space at) something solid. */
  private bump(at: Tile, kind: TileKind, pressed: boolean): void {
    switch (kind) {
      case 'gate': {
        const biome = gateBiome(this.map, charAt(this.map, at));
        if (!biome) return;
        if (isBiomeOpen(biome)) this.goTo(mapById(biome).name, {});
        else this.showMessage(`${biomeName(biome)} is locked. Map part needed! Buy one at the shop.`);
        return;
      }
      case 'exit':
        if (this.map.biome) this.goTo(ANSONVILLE.name, { from: this.map.biome });
        return;
      case 'shop':
        this.openOverlay('Shop');
        return;
      case 'reviver': {
        // Free healing; losing a battle wakes you at the last Reviver you used.
        setGame(useReviver(content, getGame(), this.map.id));
        saveGame();
        playSfx('reviver');
        mapCheer(this, 'plus', this.player.x, this.player.y);
        const anyone = getGame().team.length > 0;
        this.showMessage(anyone ? 'Reviver: your monsters are all better!' : 'Reviver: it heals your monsters for free. Catch one first!');
        return;
      }
      case 'guide':
        this.openOverlay('Papai');
        return;
      case 'pen':
        this.openOverlay('Pen');
        return;
      case 'school':
        this.atSchool(false);
        return;
      case 'trading':
        this.openOverlay('Shop', { stock: 'trading' }); // Round 102: traps and bait
        return;
      case 'arenaGate': {
        // M6b: the open gate starts Avatar's battle (rules in src/logic/ending.ts).
        const gate = arenaGate(content, getGame());
        if (gate.battle) this.startEncounter(this.map.id, undefined, true);
        else this.showMessage(gate.text);
        return;
      }
      default:
        if (pressed) this.hideMessage();
    }
  }

  private afterStep(kind: TileKind): void {
    const pool = this.wildPool();
    const trap = trapAt(getGame(), this.map.id, this.tile.x, this.tile.y);
    if (trap && pool) {
      this.checkTrap(trap, pool);
      return;
    }
    if (kind !== 'encounter' || !pool) return;
    if (!hasNaturalSpawns(content, pool)) return; // the Factory: everything comes out of the tubes (Round 100)
    // The rule is in src/logic (ADR 0002); the scene only supplies the Rng.
    // With visible monsters around, hidden surprises are rarer (Round 62: "some surprises").
    const step = stepOnEncounterGround(this.stepsSinceEncounter, this.rng, this.walkers ? SURPRISE_ENCOUNTER_RATE : undefined);
    this.stepsSinceEncounter = step.stepsSince;
    if (step.encounter) this.startEncounter(pool);
  }

  /** T: set a trap where you stand (Round 102). The trap screen says what's missing. */
  private openTrap(): void {
    const pool = this.wildPool();
    const onGrass = kindAt(this.map, this.tile) === 'encounter' && !!pool && hasNaturalSpawns(content, pool);
    this.openOverlay('Trap', { area: this.map.id, x: this.tile.x, y: this.tile.y, onGrass });
  }

  /** Walking onto your trap (Round 102): take the monster inside, or hear how long it still needs. */
  private checkTrap(trap: PlacedTrap, pool: string): void {
    const now = Date.now();
    const { ready, msLeft } = trapStatus(trap, now);
    if (!ready) {
      this.showMessage(`Your trap is waiting for a monster. Come back in ${timeLeftWords(msLeft)}.`);
      return;
    }
    const before = getGame().team.length;
    const result = collectTrap(content, getGame(), trap.id, pool, now, this.rng);
    if (!result.ok) {
      this.showMessage(result.reason);
      return;
    }
    setGame(result.state);
    saveGame();
    playSfx('catch');
    mapCheer(this, 'sparkle', this.player.x, this.player.y);
    this.drawMyTraps();
    const name = content.monsters.find((m) => m.id === result.monster)?.name ?? 'monster';
    const where = result.state.team.length > before ? 'It joined your team!' : 'It went to your backpack.';
    this.showMessage(`Your trap caught ${result.big ? 'a BIG' : /^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}! ${where}`);
    this.report();
  }

  private drawMyTraps(): void {
    const g = currentGame();
    if (!g) return;
    this.trapLayer = drawTraps(this, this.trapLayer, g.traps.filter((t) => t.area === this.map.id), T, Date.now());
  }

  /** Where wild monsters here come from: the biome, or the map's mixed pool (Round 71), or none. */
  private wildPool(): string | null {
    return this.map.biome ?? this.map.wildPool ?? null;
  }

  /** Fire the encounter: M4's encounter flow pauses this scene and runs the battle on top. */
  private startEncounter(biomeId: string, spawn?: Spawn, boss = false): void {
    this.paused = true;
    this.queued = null;
    this.hideMessage();
    const event: WildEncounterEvent = { biomeId, sceneKey: this.scene.key, tile: { ...this.tile }, spawn, boss };
    this.game.events.emit(WILD_ENCOUNTER, event);
  }

  /** Wild monsters wander on this map's encounter ground, never onto the tiles the player is on or walking into. */
  private makeWalkers(biome: string): WildWalkers {
    const ground: Tile[] = [];
    this.map.rows.forEach((row, y) => [...row].forEach((ch, x) => kindOf(ch) === 'encounter' && ground.push({ x, y })));
    const playerTiles = (): Tile[] => {
      const fx = (this.player.x - T / 2) / T;
      const fy = (this.player.y - T / 2) / T;
      const tiles = [{ x: Math.floor(fx), y: Math.floor(fy) }, { x: Math.ceil(fx), y: Math.ceil(fy) }, { ...this.tile }];
      return tiles;
    };
    // Walkers appear before the HUD is drawn, so the banner waits a moment (Round 96).
    const onRare = (w: Walker) => this.time.delayedCall(300, () => this.announceRare(w));
    const natural = hasNaturalSpawns(content, biome);
    return new WildWalkers(this, { biome, tileSize: T, ground, playerTiles, teamLevels: () => getGame().team.map((m) => m.level), rng: this.rng, onRare, natural });
  }

  /**
   * Cyborg tubes (designer, Round 100): draws the tubes, and now and then a cyborg slides down a random
   * one and drops into its grass patch. Ansonville keeps only a couple out at once; the Factory fills up.
   */
  private startTubes(): void {
    const tubes = this.map.tubes!;
    drawTubes(this, tubes, T, this.map.tubeHub);
    const walkers = this.walkers;
    if (!walkers) return;
    const factory = this.map.biome !== null;
    const timing = factory ? TUBES.factory.dropMs : TUBES.town.dropMs;
    const cap = factory ? walkersFor(walkers.groundSize) : TUBES.town.maxOut;
    const out = new Set<number>();
    let sliding = 0;
    const next = (): void => {
      this.time.delayedCall(this.rng.int(timing.min, timing.max), () => {
        for (const id of out) if (!walkers.has(id)) out.delete(id);
        if (out.size + sliding < cap && !this.leaving) {
          const tube = tubes[this.rng.int(0, tubes.length - 1)]!;
          const spawn = rollTubeSpawn(content, getGame().team.map((m) => m.level), this.rng);
          sliding++;
          slideDown(this, tube, T, TUBES.slideMs, () => {
            sliding--;
            const w = walkers.drop(spawn, tube.drop);
            if (w) {
              out.add(w.id);
              playSfx('tube');
            }
          });
        }
        next();
      });
    };
    // The Factory starts with a few already out, so it isn't empty when you walk in.
    if (factory) for (let i = 0; i < Math.min(3, cap); i++) {
      const tube = tubes[this.rng.int(0, tubes.length - 1)]!;
      const w = walkers.drop(rollTubeSpawn(content, getGame().team.map((m) => m.level), this.rng), tube.drop);
      if (w) out.add(w.id);
    }
    next();
  }

  /**
   * Rare spawn alert (designer, Round 96): a dragon egg (about 1 in 100) appeared on this map. A big bold banner at the top says what it is and which way to go.
   */
  private announceRare(w: Walker): void {
    if (this.leaving) return;
    const place = this.map.biome ? `the ${this.map.name}` : this.map.name;
    const { title, where } = rareSpawnBanner(content, w.spawn, place, this.tile, w.tile);
    this.showBanner(`★ ${title} ★`, where);
    this.rareText = `${title} ${where}`;
    this.report();
  }

  /**
   * Outbreaks (designer, Round 101): sometimes, walking into a biome, a bunch of the same monster is
   * out. They come out of the biome's hideout, a few at a time, until OUTBREAK.total have come out.
   */
  private maybeOutbreak(): void {
    const biome = this.map.biome;
    const hide = this.map.hideout;
    const walkers = this.walkers;
    if (!biome || !hide || !walkers) return;
    const kind = rollOutbreak(content, biome, this.rng);
    if (!kind) return;
    this.outbreak = kind;
    const door = { x: (hide.door.x + 0.5) * T, y: (hide.y + hide.h - 0.4) * T };
    const out = new Set<number>();
    let made = 0;
    const bring = (): void => {
      if (made >= OUTBREAK.total || this.leaving) return;
      for (const id of out) if (!walkers.has(id)) out.delete(id);
      if (out.size >= OUTBREAK.out) return;
      const spawn = outbreakSpawn(content, kind, getGame().team.map((m) => m.level), this.rng);
      const w = walkers.drop(spawn, hide.door, { radius: OUTBREAK.radius, emergeFrom: door });
      if (w) {
        out.add(w.id);
        made++;
      }
    };
    for (let i = 0; i < OUTBREAK.out; i++) this.time.delayedCall(400 + i * 450, bring);
    this.time.addEvent({ delay: OUTBREAK.nextMs, loop: true, callback: bring });
    const { title, where } = outbreakBanner(content, kind, biome);
    this.time.delayedCall(500, () => {
      if (this.leaving) return;
      this.showBanner(`⚠ ${title} ⚠`, where);
      this.rareText = `${title} ${where}`;
      this.report();
    });
  }

  /** A big bold banner at the top of the screen for a few seconds (Rounds 96 and 101). */
  private showBanner(title: string, where: string): void {
    this.rareBanner?.destroy();
    const style = { fontFamily: FONT, color: '#ffd166', stroke: '#2a1a00', align: 'center' } as const;
    const big = this.add.text(0, 0, title, { ...style, fontSize: '34px', fontStyle: 'bold', strokeThickness: 7 }).setOrigin(0.5, 0);
    // Long names ("A BIG RARE CYBORG FOREST DRAGON EGG") shrink to fit the screen.
    const fit = (GAME_WIDTH - 80) / big.width;
    if (fit < 1) big.setFontSize(Math.floor(34 * fit));
    const small = this.add.text(0, big.height + 2, where, { ...style, fontSize: '22px', fontStyle: 'bold', color: '#ffffff', strokeThickness: 5 }).setOrigin(0.5, 0);
    const width = Math.max(big.width, small.width) + 40;
    const bg = this.add.rectangle(0, -8, width, big.height + small.height + 22, 0x1a1030, 0.85).setOrigin(0.5, 0).setStrokeStyle(4, 0xffd166);
    const banner = this.add.container(GAME_WIDTH / 2, 52, [bg, big, small]).setScrollFactor(0).setDepth(30).setScale(0.3).setAlpha(0);
    this.rareBanner = banner;
    playSfx('rare');
    this.tweens.add({ targets: banner, scale: 1, alpha: 1, duration: 350, ease: 'Back.easeOut' });
    this.tweens.add({ targets: big, scale: 1.06, duration: 300, yoyo: true, repeat: 5 });
    this.time.delayedCall(RARE_BANNER_MS, () => {
      this.tweens.add({ targets: banner, alpha: 0, duration: 500, onComplete: () => banner.destroy() });
    });
  }

  /**
   * A biome's school (Round 98): shows what it offers, or with `pay` (Space while the offer shows)
   * makes you the biome's master for rules.school.price gems.
   */
  private atSchool(pay: boolean): void {
    const biome = this.map.biome;
    if (!biome) return;
    const g = getGame();
    if (!pay || g.masters.includes(biome)) {
      this.showMessage(schoolText(content, g, biome), 6000);
      return;
    }
    const r = becomeMaster(content, g, biome);
    if (!r.ok) {
      this.showMessage(r.reason);
      return;
    }
    setGame(r.state);
    saveGame();
    playSfx('evolve');
    for (const [i, id] of ['star', 'crown', 'sparkle'].entries()) this.time.delayedCall(i * 260, () => mapCheer(this, id, this.player.x, this.player.y));
    this.messageTimer?.remove();
    this.hideMessage();
    this.showMessage(`You are now the ${this.map.name} Master! Your ${this.map.name} monsters hit ${Math.round(content.rules.school.masterBoost * 100)}% harder.`, 6000);
  }

  private goTo(sceneKey: string, data: MapSceneData): void {
    this.leaving = true;
    this.scene.start(sceneKey, data);
  }

  // ---- Drawing ---------------------------------------------------------------------------------

  private drawMap(): void {
    const p = this.map.palette;
    const g = this.add.graphics();
    // M8 sprites (and the arena, open or sealed); old shapes below where a file is missing.
    const art = drawMapArt(this, this.map, T, isBiomeOpen, this.map.id === ANSONVILLE.id && gateProgress(content, getGame()).open);
    const label = (t: Tile, text: string, size = 12) =>
      this.add
        .text(t.x * T + T / 2, t.y * T + T / 2, text, {
          fontFamily: FONT,
          fontSize: `${size}px`,
          color: '#ffffff',
          stroke: '#000000',
          strokeThickness: 3,
          align: 'center',
        })
        .setOrigin(0.5)
        .setDepth(4);
    const darker = (c: number) => Phaser.Display.Color.IntegerToColor(c).darken(18).color;

    const colors: Partial<Record<TileKind, number>> = {
      wall: p.wall,
      ground: p.ground,
      path: p.path,
      encounter: p.encounter,
      blocker: p.blocker,
      water: p.water,
      shop: 0x3d7ad6,
      reviver: 0xe05a7a,
      school: 0xc0392b,
      trading: 0x8a5a32,
      guide: p.ground,
      arena: 0x6b5b95,
      arenaGate: 0x3c2f66,
      exit: p.path,
      belt: 0x3c4148,
    };

    this.map.rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const kind = kindOf(row[x] ?? '#') ?? 'wall';
        // Under M8 tree and building sprites the ground shows, not the old placeholder color.
        const onSprite = (kind === 'blocker' && art.trees) || ((kind === 'shop' || kind === 'reviver' || kind === 'school' || kind === 'trading') && art.buildings);
        // Ansonville's five biome areas (Round 80): ground, grass, walls and trees take the nearest gate's colors.
        const zp = this.map.zoned ? paletteAt(this.map, x, y) : p;
        const tileColors = zp === p ? colors : { ...colors, wall: zp.wall, ground: zp.ground, encounter: zp.encounter, blocker: zp.blocker, guide: zp.ground };
        let color = onSprite ? zp.ground : (tileColors[kind] ?? zp.ground);
        if (kind === 'gate') {
          const biome = gateBiome(this.map, row[x] ?? '');
          color = biome && isBiomeOpen(biome) ? 0xffd166 : 0x6c6a80;
        }
        g.fillStyle(color).fillRect(x * T, y * T, T, T);
        if (kind === 'encounter') {
          // Little tufts, so encounter ground doesn't rely on color alone.
          g.fillStyle(darker(color));
          g.fillRect(x * T + 6, y * T + 10, 3, 9).fillRect(x * T + 14, y * T + 6, 3, 9).fillRect(x * T + 22, y * T + 12, 3, 9);
        } else if (kind === 'blocker' && !art.trees) {
          g.fillStyle(darker(color)).fillCircle(x * T + T / 2, y * T + T / 2, T * 0.36);
        }
      }
    });

    const under = (t: Tile, text: string) => (art.buildings ? label(t, text, 11).setY(t.y * T + T + 6) : label(t, text));
    for (const t of findAll(this.map, '$')) under(t, 'Shop');
    for (const t of findAll(this.map, 'R')) under(t, 'Heal');
    for (const t of findAll(this.map, 'S')) under(t, 'School');
    for (const t of findAll(this.map, 'X')) under(t, 'Trading');
    for (const t of findAll(this.map, 'P')) label(t, 'Pen', 11).setY(t.y * T + T + 6);
    // The town's name over its square (Round 90), centered above the Shop and Reviver.
    const shop = findAll(this.map, '$')[0];
    if (this.map.town && shop) label({ x: shop.x, y: shop.y - 2 }, this.map.town.name, 20).setX((shop.x + 1) * T);
    for (const t of findAll(this.map, 'G')) {
      // Papai stands on his spot (M8 sprite) with a "?" above him; the old yellow dot if the file is missing.
      const papai = addCharacter(this, 'papai-map', t.x * T + T / 2, t.y * T + T + 2, T * 1.25);
      if (papai) {
        papai.setDepth(4);
        label(add(t, 'up'), '?', 18).setY(t.y * T - 8);
      } else {
        g.fillStyle(0xf2b134).fillCircle(t.x * T + T / 2, t.y * T + T / 2, T * 0.4);
        label(t, '?', 18);
      }
    }
    for (const t of findAll(this.map, 'E')) label(add(t, 'up'), 'To Ansonville');

    for (const [ch, biome] of Object.entries(this.map.gates ?? {})) {
      const gate = findAll(this.map, ch)[0];
      if (!gate) continue;
      const open = isBiomeOpen(biome);
      if (!art.gates) label(gate, open ? 'Go' : '🔒', open ? 12 : 16);
      const sign = label(besideTile(this.map, gate), open ? biomeName(biome) : `${biomeName(biome)}\nMap part needed`, 11);
      // Gates on the side walls: grow the sign inward so it isn't cut off at the map edge.
      if (gate.x === 0) sign.setOrigin(0, 0.5).setX(sign.x - T / 2);
      else if (gate.x === width(this.map) - 1) sign.setOrigin(1, 0.5).setX(sign.x + T / 2);
    }

    const arena = findAll(this.map, 'a');
    if (arena.length) {
      const xs = arena.map((t) => t.x);
      const ys = arena.map((t) => t.y);
      const center = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
      label(center, "Avatar's\nArena", 16);
    }
    if (!art.arena) for (const t of findAll(this.map, 'A')) label(t, '🔒', 16);
    // Teleport Pins placed on this map (M6b).
    for (const pin of getGame().pins.filter((p) => p.scene === this.map.id)) drawPin(this, pin.x * T + T / 2, pin.y * T + T / 2);
  }

  /** The name top left: the town's name inside a biome's town (Round 90), else the map's. */
  private areaName(): string {
    const town = this.map.town;
    return town && this.tile.y < town.rows ? town.name : this.map.name;
  }

  private drawHud(): void {
    const area = this.add
      .text(12, 10, this.areaName(), {
        fontFamily: FONT,
        fontSize: '24px',
        color: COLORS.text,
        backgroundColor: '#000000aa',
        padding: { x: 10, y: 4 },
      })
      .setScrollFactor(0)
      .setDepth(20);
    area.setName('area');
    this.add
      .text(GAME_WIDTH - 12, 10, 'M: Menu', { fontFamily: FONT, fontSize: '18px', color: COLORS.text, backgroundColor: '#000000aa', padding: { x: 8, y: 4 } })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(20)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.openMenu());
    // Top right, left of the menu button: Magic Gems and cages (UI-and-HUD.md).
    this.wallet = this.add
      .text(GAME_WIDTH - 120, 10, '', { fontFamily: FONT, fontSize: '18px', color: COLORS.title, backgroundColor: '#000000aa', padding: { left: 36, right: 8, top: 4, bottom: 4 } })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(20);

    this.gemIcon = addSprite(this, 'item', 'gem', 0, 25, 24)?.setScrollFactor(0).setDepth(21);

    const boxW = GAME_WIDTH - 40;
    const bg = this.add.rectangle(0, 0, boxW, 70, 0x14112b, 0.92).setStrokeStyle(3, 0xffd166).setOrigin(0);
    this.messageText = this.add.text(16, 12, '', {
      fontFamily: FONT,
      fontSize: '20px',
      color: COLORS.text,
      wordWrap: { width: boxW - 32 },
    });
    this.messageBox = this.add
      .container(20, GAME_HEIGHT - 90, [bg, this.messageText])
      .setScrollFactor(0)
      .setDepth(20)
      .setVisible(false);
  }

  private showMessage(text: string, ms = MESSAGE_MS): void {
    if (!text) return;
    // Already showing (e.g. holding a key against the shop): leave the box and its timer alone.
    if (this.messageBox.visible && this.messageText.text === text) return;
    this.messageTimer?.remove();
    this.messageText.setText(text);
    this.placeMessageBox();
    this.messageBox.setVisible(true);
    this.messageTimer = this.time.delayedCall(ms, () => this.hideMessage());
    this.report();
  }

  /** Keep the player in sight: near the bottom of the screen, the box goes to the top instead. */
  private placeMessageBox(): void {
    const playerScreenY = this.player.y - this.cameras.main.scrollY;
    this.messageBox.setY(playerScreenY > GAME_HEIGHT - 130 ? 56 : GAME_HEIGHT - 90);
  }

  private hideMessage(): void {
    this.messageTimer?.remove();
    this.messageTimer = undefined;
    if (!this.messageBox.visible) return;
    this.messageBox.setVisible(false);
    this.report();
  }

  private report(): void {
    const g = currentGame();
    // How many wild monsters are caught, out of what Avatar's arena needs (designer, Round 77).
    const arena = g ? gateProgress(content, g) : undefined;
    const arenaText = !arena ? '' : arena.open ? '   Arena open!' : `   Arena: ${arena.caught}/${arena.needed}`;
    this.wallet?.setText(g ? `${g.gems} gems   ${g.bag.cage ?? 0} cages${arenaText}` : '');
    // A Magic Gem sits at the start of the wallet (Round 105).
    if (this.wallet) this.gemIcon?.setVisible(!!g).setX(this.wallet.x - this.wallet.width + 19);
    reportState({
      scene: this.scene.key,
      area: this.map.id,
      biome: this.map.biome,
      tile: { ...this.tile },
      facing: this.facing,
      openBiomes: getWorld().openBiomes,
      message: this.messageBox?.visible ? this.messageText.text : '',
      team: currentGame()?.team.map((m) => ({ species: m.species, level: m.level, hp: m.hp })) ?? [],
      gems: currentGame()?.gems ?? 0,
      cages: currentGame()?.bag.cage ?? 0,
      wild: this.walkers?.list() ?? [],
      rareBanner: this.rareText,
      outbreak: this.outbreak,
      traps: currentGame()?.traps.filter((t) => t.area === this.map.id).map((t) => ({ ...t })) ?? [],
    });
  }
}
