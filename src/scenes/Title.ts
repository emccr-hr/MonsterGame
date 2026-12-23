import * as Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { mapById } from '../data/maps';
import { getGame, hasSave, loadGame, savedGameSummary } from '../state/game';
import { importSave, pickSaveFile } from '../state/saveFile';
import { markReady, reportState } from '../testHook';
import { drawMonster } from '../ui/monsterArt';
import { TITLE_PARADE } from '../ui/scenery';

interface MenuItem {
  label: string;
  enabled: boolean;
  pick: () => void;
  text?: Phaser.GameObjects.Text;
}

/** Title screen: the game's name, then New Game / Continue / Load save file. With a saved game,
 * Continue is highlighted and New Game asks before replacing it (Round 107). Arrow keys or W/S, Enter or Space, or the mouse. */
export class TitleScene extends Phaser.Scene {
  private items: MenuItem[] = [];
  private selected = 0;
  private message?: Phaser.GameObjects.Text;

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
    // Ignore auto-repeat, so holding Enter can't answer the "start over?" question.
    keys?.on('keydown-ENTER', (e: KeyboardEvent) => !e.repeat && this.choose());
    keys?.on('keydown-SPACE', (e: KeyboardEvent) => !e.repeat && this.choose());
    keys?.on('keydown-ESC', () => this.mainMenu());
    keys?.on('keydown-BACKSPACE', () => this.mainMenu());

    this.mainMenu();
    markReady();
  }

  private mainMenu(): void {
    const saved = hasSave();
    this.message?.setText('');
    this.showMenu(
      [
        { label: 'New Game', enabled: true, pick: () => (hasSave() ? this.askStartOver() : this.scene.start('PickBiome')) },
        { label: 'Continue', enabled: saved, pick: () => this.continueGame() },
        { label: 'Load save file', enabled: true, pick: () => void this.loadFile() },
      ],
      saved ? 1 : 0,
    );
  }

  /** New Game replaces the saved game, so check first. The safe answer is highlighted. */
  private askStartOver(): void {
    const s = savedGameSummary();
    const what = s ? ` with ${s.monsters} monster${s.monsters === 1 ? '' : 's'} and ${s.gems} gems` : '';
    this.message?.setText(`A new game replaces your saved game${what}.`);
    this.showMenu(
      [
        { label: 'Keep my game', enabled: true, pick: () => this.mainMenu() },
        { label: 'Start over', enabled: true, pick: () => this.scene.start('PickBiome') },
      ],
      0,
    );
  }

  private showMenu(items: MenuItem[], selected: number): void {
    this.items.forEach((item) => item.text?.destroy());
    this.items = items;
    this.selected = selected;
    items.forEach((item, i) => {
      const text = this.add
        .text(GAME_WIDTH / 2, GAME_HEIGHT * 0.58 + i * 56, item.label, {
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

  private continueGame(): void {
    const problem = loadGame();
    if (problem) {
      this.message?.setText(problem);
      this.refresh();
      return;
    }
    this.startSavedGame();
  }

  /** A save file from "Save to file" (M menu): a backup, or a game from another browser. */
  private async loadFile(): Promise<void> {
    const text = await pickSaveFile();
    if (text === null) return;
    const problem = importSave(text);
    if (problem) {
      this.message?.setText(problem);
      this.refresh();
      return;
    }
    this.startSavedGame();
  }

  private startSavedGame(): void {
    const g = getGame();
    this.scene.start(mapById(g.area).name, g.tile ? { at: g.tile } : {});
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
