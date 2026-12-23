import * as Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { deserialize } from '../logic/save';
import { loadGame } from '../state/game';
import { pickSaveFile } from '../state/saveFile';
import { copyToFolder, folderGames, type FolderGame } from '../state/saveFolder';
import { savedGames } from '../state/slots';
import { markReady, reportState } from '../testHook';
import { drawMonster } from '../ui/monsterArt';
import { TITLE_PARADE } from '../ui/scenery';
import { begin, enterGame, type GamesData } from './GamesScene';

interface MenuItem {
  label: string;
  enabled: boolean;
  pick: () => void;
  text?: Phaser.GameObjects.Text;
}

/** Title screen: the game's name, then New Game / Continue / Load save file. With a saved game,
 * Continue is highlighted (Round 107). A new or loaded game goes in an empty slot (Round 108). Arrow keys or W/S, Enter or Space, or the mouse. */
export class TitleScene extends Phaser.Scene {
  private items: MenuItem[] = [];
  private selected = 0;
  private message?: Phaser.GameObjects.Text;
  /** Games in the saves folder that this browser doesn't have. */
  private missing: FolderGame[] = [];

  constructor() {
    super('Title');
  }

  create(): void {
    const cx = GAME_WIDTH / 2;
    this.items = []; // the last visit's texts are gone
    this.decorate();

    const title = this.add
      .text(cx, GAME_HEIGHT * 0.3, 'Magic and Monsters', {
        fontFamily: 'Trebuchet MS, Arial, sans-serif',
        fontSize: '64px',
        color: COLORS.title,
        stroke: '#000000',
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    this.tweens.add({ targets: title, y: title.y - 8, scale: 1.03, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.message = this.add
      .text(cx, GAME_HEIGHT * 0.88, '', {
        fontFamily: 'Trebuchet MS, Arial, sans-serif',
        fontSize: '24px',
        color: COLORS.text,
      })
      .setOrigin(0.5);

    const keys = this.input.keyboard;
    keys?.on('keydown-UP', () => this.move(-1));
    keys?.on('keydown-W', () => this.move(-1));
    keys?.on('keydown-DOWN', () => this.move(1));
    keys?.on('keydown-S', () => this.move(1));
    // Ignore auto-repeat, so holding Enter can't answer the next screen too.
    keys?.on('keydown-ENTER', (e: KeyboardEvent) => !e.repeat && this.choose());
    keys?.on('keydown-SPACE', (e: KeyboardEvent) => !e.repeat && this.choose());

    this.missing = [];
    this.mainMenu();
    markReady();
    void this.checkFolder();
  }

  private mainMenu(selected?: number): void {
    const saved = savedGames().length;
    const items: MenuItem[] = [
      { label: 'New Game', enabled: true, pick: () => begin(this, { kind: 'new' }) },
      { label: 'Continue', enabled: saved > 0, pick: () => this.continueGame() },
      { label: 'Load save file', enabled: true, pick: () => void this.loadFile() },
    ];
    if (this.missing.length) {
      items.push({ label: 'Bring back a game', enabled: true, pick: () => void this.scene.start('Games', { mode: 'bring-back', games: this.missing } satisfies GamesData) });
    }
    this.showMenu(items, selected ?? (saved ? 1 : 0));
  }

  /** Looks in the saves folder: offers games this browser lost, and copies any that aren't there yet. */
  private async checkFolder(): Promise<void> {
    const copies = await folderGames();
    if (!copies || !this.scene.isActive()) return;
    const mine = savedGames();
    for (const g of mine) if (g.summary && !copies.some((c) => c.id === g.id)) copyToFolder(g);
    this.missing = copies.filter((c) => !mine.some((g) => g.id === c.id));
    if (this.missing.length) this.mainMenu(this.selected);
  }

  private showMenu(items: MenuItem[], selected: number): void {
    this.items.forEach((item) => item.text?.destroy());
    this.items = items;
    this.selected = selected;
    items.forEach((item, i) => {
      const text = this.add
        .text(GAME_WIDTH / 2, GAME_HEIGHT * 0.55 + i * 50, item.label, {
          fontFamily: 'Trebuchet MS, Arial, sans-serif',
          fontSize: '36px',
          color: COLORS.text,
        })
        .setOrigin(0.5);
      if (item.enabled) {
        text.setInteractive({ useHandCursor: true });
        // Only a mouse that moves changes the highlight, not one resting where the menu appears.
        text.on('pointermove', () => this.selected !== i && this.select(i));
        text.on('pointerdown', () => {
          this.select(i);
          this.choose();
        });
      }
      item.text = text;
    });
    this.refresh();
  }

  /** Moves the highlight up or down, skipping items that are turned off. */
  private move(step: number): void {
    const n = this.items.length;
    for (let tries = 1; tries <= n; tries++) {
      const next = (this.selected + step * tries + n * tries) % n;
      if (this.items[next]?.enabled) {
        this.select(next);
        return;
      }
    }
  }

  private select(index: number): void {
    this.selected = index;
    this.refresh();
  }

  private choose(): void {
    const item = this.items[this.selected];
    if (item?.enabled) item.pick();
  }

  /** Straight into the only game, or a list to pick from. */
  private continueGame(): void {
    const games = savedGames();
    if (games.length > 1) {
      this.scene.start('Games', { mode: 'continue' } satisfies GamesData);
      return;
    }
    const problem = loadGame(games[0]?.slot);
    if (problem) {
      this.message?.setText(problem);
      this.refresh();
      return;
    }
    enterGame(this);
  }

  /** A save file from "Save to file" (M menu): a backup, or a game from another browser. */
  private async loadFile(): Promise<void> {
    const text = await pickSaveFile();
    if (text === null) return;
    const result = deserialize(text);
    if (result.ok) begin(this, { kind: 'load', state: result.state });
    else {
      this.message?.setText(result.reason);
      this.refresh();
    }
  }

  private refresh(): void {
    this.items.forEach((item, i) => {
      const color = !item.enabled ? COLORS.disabled : i === this.selected ? COLORS.selected : COLORS.text;
      item.text?.setColor(color);
      item.text?.setText(i === this.selected ? `> ${item.label} <` : item.label);
    });
    reportState({
      scene: 'Title',
      selected: this.items[this.selected]?.label,
      menu: this.items.map(({ label, enabled }) => ({ label, enabled })),
      message: this.message?.text ?? '',
    });
  }

  /** Twinkling stars, sparkles around the title and a parade of monsters (owner, 2026-12-11). */
  private decorate(): void {
    for (let i = 0; i < 60; i++) {
      const star = this.add.circle(Math.random() * GAME_WIDTH, Math.random() * GAME_HEIGHT * 0.9, 1 + Math.random() * 1.6, 0xffffff, 0.8);
      this.tweens.add({ targets: star, alpha: 0.15, duration: 700 + Math.random() * 1600, yoyo: true, repeat: -1, delay: Math.random() * 1500 });
    }
    for (let i = 0; i < 8; i++) {
      const s = this.add.star(GAME_WIDTH / 2 - 300 + Math.random() * 600, GAME_HEIGHT * 0.3 + (Math.random() - 0.5) * 110, 4, 3, 9, 0xffd166).setScale(0);
      this.tweens.add({ targets: s, scale: 1, angle: 90, duration: 500, yoyo: true, repeat: -1, delay: i * 420, repeatDelay: 900 + Math.random() * 1200 });
    }
    // The parade: walking across the bottom, one after another, then around again.
    const y = GAME_HEIGHT - 34;
    const gap = 120;
    const width = GAME_WIDTH + TITLE_PARADE.length * gap;
    TITLE_PARADE.forEach((id, i) => {
      const m = drawMonster(this, { species: id, big: false }, -60 - i * gap, y, 52, { flip: true });
      const run = (from: number) => {
        m.x = from;
        this.tweens.add({ targets: m, x: GAME_WIDTH + 60, duration: ((GAME_WIDTH + 60 - from) / 70) * 1000, onComplete: () => run(GAME_WIDTH + 60 - width) });
      };
      run(m.x);
      this.tweens.add({ targets: m, y: y - 6, duration: 260, yoyo: true, repeat: -1, delay: i * 90, ease: 'Sine.easeOut' });
    });
  }
}
