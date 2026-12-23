import * as Phaser from 'phaser';
import { COLORS, FONT, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { getGame, saveGame, setGame } from '../state/game';
import { downloadSave } from '../state/saveFile';
import { reportState } from '../testHook';
import { cycleVolume, soundLabel } from '../ui/audio';
import { uiRowIcon } from '../ui/icons';
import { addSprite } from '../ui/sprites';
import { bindMenuKeys, ListMenu, onKey } from '../ui/listMenu';

/** Every menu screen gets the paused map's scene key, so it can go back to it. */
export interface MenuData {
  map: string;
  /** Menu row to start on (coming back from a screen). */
  select?: string;
}

interface Entry {
  label: string;
  /** Picture: sprites/ui/<icon>.svg. */
  icon: string;
  /** Scene to open, or an action. */
  open?: string;
  run?: () => string;
}

/**
 * The game menu (M5, UI-and-HUD.md "Menu button (M)"): Team, Bag, Monster Book, Teleport (M6b), Ask Papai, Save. Opened with
 * M on any map, which pauses the map; Esc or M closes it and the map carries on.
 */
export class MenuScene extends Phaser.Scene {
  private args!: MenuData;
  private list!: ListMenu;
  private entries: Entry[] = [];
  private note!: Phaser.GameObjects.Text;

  constructor() {
    super('Menu');
  }

  init(data: MenuData): void {
    this.args = data;
  }

  create(): void {
    const w = 300;
    const h = 480;
    const x = GAME_WIDTH - w - 20;
    this.add.rectangle(x, 20, w, h, 0x14112b, 0.95).setOrigin(0).setStrokeStyle(3, 0xffd166).setDepth(20);
    const g = getGame();
    this.add
      .text(x + 20, 32, `Menu`, { fontFamily: FONT, fontSize: '26px', color: COLORS.title })
      .setDepth(30);
    const gems = this.add
      .text(x + w - 16, 38, `${g.gems} Magic Gems`, { fontFamily: FONT, fontSize: '16px', color: COLORS.text })
      .setOrigin(1, 0)
      .setDepth(30);
    addSprite(this, 'item', 'gem', gems.x - gems.width - 16, 47, 22)?.setDepth(30);

    this.entries = [
      { label: `Team (${g.team.length}) and Backpack (${g.backpack.length})`, icon: 'team', open: 'Team' },
      { label: 'Bag', icon: 'bag', open: 'Bag' },
      { label: 'Monster Book', icon: 'book', open: 'Book' },
      { label: 'Teleport', icon: 'teleport', open: 'Teleport' },
      { label: 'Ask Papai', icon: 'papai', open: 'Papai' },
      {
        label: 'Save',
        icon: 'save',
        run: () => {
          saveGame();
          return 'Game saved!';
        },
      },
      {
        label: 'Save to file',
        icon: 'file',
        run: () => {
          saveGame();
          downloadSave();
          return 'Saved a backup file!';
        },
      },
      {
        // M8: Off, Low, Medium, High. Enter changes it; the label shows the new setting.
        label: soundLabel(),
        icon: 'sound',
        run: () => {
          const label = cycleVolume();
          this.entries[this.list.index]!.label = label;
          this.list.setItems(this.entries.map((e) => e.label));
          return label === 'Sound: Off' ? 'Music and sounds are off.' : `${label.slice(7)} sound.`;
        },
      },
      { label: 'Switch game', icon: 'switch', run: () => this.switchGame() },
      { label: 'Close (Esc)', icon: 'close' },
    ];
    this.list = new ListMenu(this, x + 16, 80, { width: w - 20, fontSize: 18, rowHeight: 37, visibleRows: 10, icon: uiRowIcon(this, (i) => this.entries[i]?.icon) });
    this.list.onPick = (i) => this.choose(i);
    this.list.onChange = () => this.report();
    const start = this.args.select ? this.entries.findIndex((e) => e.open === this.args.select) : 0;
    this.list.index = Math.max(0, start);
    this.list.setItems(this.entries.map((e) => e.label));
    this.note = this.add
      .text(x + 20, 20 + h - 40, '', { fontFamily: FONT, fontSize: '16px', color: COLORS.selected })
      .setDepth(30);

    bindMenuKeys(this, {
      up: () => this.list.move(-1),
      down: () => this.list.move(1),
      confirm: () => this.choose(this.list.index),
      back: () => this.close(),
    });
    onKey(this, 'M', () => this.close());
    this.report();
  }

  private choose(i: number): void {
    const e = this.entries[i];
    if (!e) return;
    if (e.open) {
      this.scene.start(e.open, { map: this.args.map, fromMenu: true });
      return;
    }
    if (e.run) {
      this.note.setText(e.run());
      this.report();
      return;
    }
    this.close();
  }

  /** Saves, then back to the title screen to pick another game (Round 108). */
  private switchGame(): string {
    saveGame();
    setGame(null);
    this.scene.stop(this.args.map);
    this.scene.start('Title');
    return '';
  }

  private close(): void {
    this.scene.stop();
    this.scene.resume(this.args.map);
  }

  private report(): void {
    reportState({
      scene: 'Menu',
      menu: this.entries.map((e) => e.label),
      selected: this.entries[this.list.index]?.label ?? null,
      message: this.note?.text ?? '',
    });
  }
}

/** Back from a menu screen to the menu, on the row for that screen. */
export function backToMenu(scene: Phaser.Scene, data: MenuData): void {
  scene.scene.start('Menu', { map: data.map, select: scene.scene.key } satisfies MenuData);
}

export const SCREEN = { w: GAME_WIDTH, h: GAME_HEIGHT };
