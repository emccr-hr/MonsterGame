import * as Phaser from 'phaser';
import { COLORS, FONT, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { content } from '../data';
import { evolveMonster } from '../logic/collection';
import { species } from '../logic/monster';
import { getGame, saveGame, setGame } from '../state/game';
import { reportState } from '../testHook';
import { onKey } from '../ui/listMenu';
import { playSfx } from '../ui/audio';
import { drawMonster } from '../ui/monsterArt';

export interface EvolveData {
  /** Monsters to evolve, one after the other. */
  uids: number[];
  /** The paused map to resume after. */
  map: string;
}

const CX = GAME_WIDTH / 2;
const CY = GAME_HEIGHT / 2 - 30;

/**
 * Evolution (M5): each monster at or past its own evolve level grows into its next form, after a battle
 * or on the map (Round 93). The cutscene (Round 93): "X is evolving!", bright spinning lights and
 * sparkles, a white flash, then the new form. Enter or Space skips ahead.
 */
export class EvolveScene extends Phaser.Scene {
  private args!: EvolveData;
  private queue: number[] = [];
  private text!: Phaser.GameObjects.Text;
  private sprite?: Phaser.GameObjects.Container;
  private waiting = false;
  /** Light effects of the monster evolving now, cleared before the next one. */
  private effects: Phaser.GameObjects.GameObject[] = [];
  private next: () => void = () => {};

  constructor() {
    super('Evolve');
  }

  init(data: EvolveData): void {
    this.args = data;
    this.queue = [...data.uids];
    this.sprite = undefined;
    this.waiting = false;
    this.effects = [];
  }

  create(): void {
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x0d0b1e).setOrigin(0);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      this.add.rectangle(CX, CY, 6, 420, 0x2b2360).setRotation(a).setAlpha(0.6);
    }
    this.add.rectangle(20, GAME_HEIGHT - 110, GAME_WIDTH - 40, 90, 0x14112b, 0.95).setOrigin(0).setStrokeStyle(3, 0xffd166);
    this.text = this.add.text(40, GAME_HEIGHT - 92, '', { fontFamily: FONT, fontSize: '26px', color: COLORS.text, wordWrap: { width: GAME_WIDTH - 80 } });
    const skip = () => {
      if (this.waiting) {
        this.waiting = false;
        this.time.removeAllEvents();
        this.next();
      }
    };
    onKey(this, 'ENTER', skip);
    onKey(this, 'SPACE', skip);
    this.input.on('pointerdown', skip);
    this.evolveNext();
  }

  /** Waits `ms` (or a key press), then runs `then`. */
  private wait(ms: number, then: () => void): void {
    this.waiting = true;
    this.next = then;
    this.time.delayedCall(ms, () => {
      if (!this.waiting) return;
      this.waiting = false;
      then();
    });
  }

  private evolveNext(): void {
    this.clearFx();
    const uid = this.queue.shift();
    if (uid === undefined) {
      this.done();
      return;
    }
    const result = evolveMonster(content, getGame(), uid);
    if (!result.ok) {
      this.evolveNext();
      return;
    }
    const from = species(content, result.from.species).name;
    const to = species(content, result.to.species).name;
    setGame(result.state);
    saveGame();

    // 1. The old form, with soft light rays turning slowly behind it.
    this.sprite?.destroy();
    this.sprite = drawMonster(this, result.from, CX, CY).setDepth(5);
    const rays = this.lightRays(0.35);
    this.say(`What? ${from} is evolving!`);
    this.wait(1600, () => {
      // 2. Bright lights: the rays spin faster and shine, sparkles fly out, the monster flashes and glows.
      playSfx('evolving');
      this.tweens.add({ targets: rays, alpha: 1, scale: 1.25, duration: 1600 });
      this.tweens.add({ targets: rays, angle: 360, duration: 2600, repeat: -1 });
      this.tweens.add({ targets: this.sprite, alpha: 0.25, duration: 150, yoyo: true, repeat: -1 });
      this.tweens.add({ targets: this.sprite, scale: 1.12, duration: 300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const glow = this.fx(this.add.circle(CX, CY, 40, 0xffffff, 0).setDepth(6));
      this.tweens.add({ targets: glow, radius: 170, fillAlpha: 1, duration: 3000, ease: 'Quad.easeIn' });
      this.time.addEvent({ delay: 70, repeat: 40, callback: () => this.sparkle() });
      this.say(`${from} is evolving!`);
      this.wait(3200, () => {
        // 3. A big white flash, and the new form is there.
        this.cameras.main.flash(500, 255, 255, 255);
        this.tweens.killTweensOf(glow);
        if (this.sprite) this.tweens.killTweensOf(this.sprite);
        this.sprite?.destroy();
        this.sprite = drawMonster(this, result.to, CX, CY).setDepth(5).setScale(0.4);
        this.tweens.add({ targets: this.sprite, scale: 1, duration: 600, ease: 'Back.easeOut' });
        this.tweens.add({ targets: glow, fillAlpha: 0, radius: 260, duration: 700, ease: 'Quad.easeOut' });
        playSfx('evolve');
        for (let i = 0; i < 36; i++) this.sparkle(true);
        this.say(`Hooray! ${from} evolved into ${to}!`);
        this.wait(2600, () => this.evolveNext());
      });
    });
  }

  /** Light rays behind the monster: bright yellow and white beams around the middle. */
  private lightRays(alpha: number): Phaser.GameObjects.Container {
    const beams: Phaser.GameObjects.GameObject[] = [];
    for (let i = 0; i < 16; i++) {
      const color = i % 2 ? 0xffffff : 0xffd166;
      beams.push(this.add.triangle(0, 0, 0, 0, -26, -360, 26, -360, color).setOrigin(0, 0).setRotation((i / 16) * Math.PI * 2).setAlpha(0.8));
    }
    return this.fx(this.add.container(CX, CY, beams).setAlpha(alpha).setDepth(2));
  }

  /** One sparkle of colored light flying out from the monster (a bigger burst when `burst` is set). */
  private sparkle(burst = false): void {
    const colors = [0xffffff, 0xffd166, 0x7ee0ff, 0xff8ad8, 0xa8ff8a];
    const a = Math.random() * Math.PI * 2;
    const dist = (burst ? 220 : 160) + Math.random() * 120;
    const star = this.fx(this.add.star(CX, CY, 4, 3, burst ? 12 : 9, Phaser.Utils.Array.GetRandom(colors)).setDepth(7));
    this.tweens.add({
      targets: star,
      x: CX + Math.cos(a) * dist,
      y: CY + Math.sin(a) * dist,
      angle: 180,
      alpha: 0,
      scale: burst ? 1.6 : 0.6,
      duration: burst ? 900 : 700 + Math.random() * 400,
      ease: 'Quad.easeOut',
      onComplete: () => star.destroy(),
    });
  }

  /** Keeps track of light effects so the next monster starts clean. */
  private fx<O extends Phaser.GameObjects.GameObject>(o: O): O {
    this.effects.push(o);
    return o;
  }

  private clearFx(): void {
    this.time.removeAllEvents();
    for (const o of this.effects) {
      this.tweens.killTweensOf(o);
      o.destroy();
    }
    this.effects = [];
    if (this.sprite) this.tweens.killTweensOf(this.sprite);
  }

  private done(): void {
    this.scene.stop();
    this.scene.resume(this.args.map);
  }

  private say(text: string): void {
    this.text.setText(text);
    reportState({ scene: 'Evolve', message: text, team: getGame().team.map((m) => ({ species: m.species, level: m.level })) });
  }
}
