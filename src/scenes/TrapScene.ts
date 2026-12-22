import * as Phaser from 'phaser';
import { COLORS, FONT, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { content } from '../data';
import { baitsInBag, setTrap, timeLeftWords, trapBigChance, trapItem, trapWaitMs } from '../logic/traps';
import { getGame, saveGame, setGame } from '../state/game';
import { reportState } from '../testHook';
import { playSfx } from '../ui/audio';
import { itemRowIcon } from '../ui/icons';
import { bindMenuKeys, drawPanel, ListMenu } from '../ui/listMenu';

export interface TrapData {
  /** The paused map's scene key. */
  map: string;
  /** Where the trap goes: the tile the player stands on. */
  area: string;
  x: number;
  y: number;
  /** The tile is grass where wild monsters live (the map knows). */
  onGrass: boolean;
}

/** The map shows this line when it resumes (set by overlays like this one). */
export const MAP_MESSAGE = 'mapMessage';

/**
 * Set a trap (designer, Round 102): press T on grass, pick a bait, and the trap goes down where you
 * stand. Come back later and walk onto it to get the monster inside.
 */
export class TrapScene extends Phaser.Scene {
  private args!: TrapData;
  private list!: ListMenu;
  private bait: string[] = [];
  private message!: Phaser.GameObjects.Text;

  constructor() {
    super('Trap');
  }

  init(data: TrapData): void {
    this.args = data;
  }

  create(): void {
    drawPanel(this, 'Set a Trap', '↑↓: pick bait   Enter: set trap   Esc: back', GAME_WIDTH, GAME_HEIGHT);
    this.list = new ListMenu(this, 24, 80, { width: 520, fontSize: 22, rowHeight: 38, visibleRows: 8, icon: itemRowIcon(this, (i) => this.bait[i]) });
    this.list.onPick = (i) => this.pick(i);
    this.list.onChange = () => this.describe();
    this.message = this.add
      .text(580, 84, '', { fontFamily: FONT, fontSize: '20px', color: COLORS.selected, wordWrap: { width: 350 }, lineSpacing: 4 })
      .setDepth(30);
    bindMenuKeys(this, {
      up: () => this.list.move(-1),
      down: () => this.list.move(1),
      confirm: () => this.pick(this.list.index),
      back: () => this.leave(),
    });
    const g = getGame();
    const baits = baitsInBag(content, g);
    this.bait = baits.map((b) => b.item.id);
    this.list.setItems(baits.length ? baits.map((b) => `${b.item.name} (${b.count})`) : ['Back (Esc)'], false);
    const traps = g.bag[trapItem(content).id] ?? 0;
    if (!this.args.onGrass) this.say('Traps go on grass where wild monsters live.');
    else if (traps < 1) this.say('You need a Trap first. Buy one at the trading post in a village (10 gems).');
    else if (!baits.length) this.say('You need bait for the trap: a Berry, Cockroach, Steak or Buffet. Buy some at a trading post.');
    else this.describe();
  }

  /** What the picked bait does. */
  private describe(): void {
    const id = this.bait[this.list.index];
    if (!id) return;
    const big = Math.round(trapBigChance(content, id) * 100);
    const traps = getGame().bag[trapItem(content).id] ?? 0;
    this.say(`Traps: ${traps}\n\nWith this bait a monster comes in ${timeLeftWords(trapWaitMs(content, id))}.\nChance it is Big: ${big}%`);
  }

  private pick(i: number): void {
    const id = this.bait[i];
    if (!id) return this.leave();
    const result = setTrap(content, getGame(), this.args.area, this.args.x, this.args.y, id, this.args.onGrass, Date.now());
    if (!result.ok) {
      this.say(result.reason);
      return;
    }
    setGame(result.state);
    saveGame();
    playSfx('cage-throw');
    const name = content.items.find((it) => it.id === id)?.name ?? id;
    this.leave(`Trap set with a ${name}! Come back in ${timeLeftWords(trapWaitMs(content, id))} and walk onto it.`);
  }

  private leave(text?: string): void {
    if (text) this.registry.set(MAP_MESSAGE, text);
    this.scene.stop();
    this.scene.resume(this.args.map);
  }

  private say(text: string): void {
    this.message.setText(text);
    reportState({ scene: 'Trap', menu: this.bait, selected: this.bait[this.list.index] ?? null, message: text, traps: getGame().traps.map((t) => ({ ...t })) });
  }
}
