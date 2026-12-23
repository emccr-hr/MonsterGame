import * as Phaser from 'phaser';
import { COLORS, FONT, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { mapById } from '../data/maps';
import type { GameState } from '../logic/game';
import { deserialize } from '../logic/save';
import { getGame, loadGame, openGame } from '../state/game';
import type { FolderGame } from '../state/saveFolder';
import { cleanName, emptySlot, NAME_LENGTH, renameSlot, savedGames, summarize, type SavedGame } from '../state/slots';
import { reportState } from '../testHook';
import { bindMenuKeys, drawPanel, ListMenu, onKey } from '../ui/listMenu';

/** A game that needs a slot: a new one, or one from a file or the saves folder. */
export type Incoming = { kind: 'new' } | { kind: 'load'; state: GameState; id?: string; name?: string };

export type GamesData =
  | { mode: 'continue' }
  /** Every slot is used: which game should make room? */
  | { mode: 'replace'; incoming: Incoming }
  | { mode: 'bring-back'; games: FolderGame[] };

/** Puts a game in the first empty slot, or asks which game to replace. */
export function begin(scene: Phaser.Scene, incoming: Incoming): void {
  const slot = emptySlot();
  if (slot === null) scene.scene.start('Games', { mode: 'replace', incoming } satisfies GamesData);
  else beginIn(scene, slot, incoming);
}

function beginIn(scene: Phaser.Scene, slot: number, incoming: Incoming): void {
  if (incoming.kind === 'new') {
    scene.scene.start('PickBiome', { slot });
    return;
  }
  openGame(incoming.state, slot, incoming);
  enterGame(scene);
}

/** Goes to the map where the game in play left off. */
export function enterGame(scene: Phaser.Scene): void {
  const g = getGame();
  scene.scene.start(mapById(g.area).name, g.tile ? { at: g.tile } : {});
}

function when(played: number): string {
  if (!played) return '';
  const t = new Date(played);
  const today = t.toDateString() === new Date().toDateString();
  return today ? `, today ${t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` : `, ${t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
}

function describe(name: string, summary: SavedGame['summary'], played: number): string {
  if (!summary) return `${name} (can't be read)`;
  return `${name}: ${summary.monsters} monster${summary.monsters === 1 ? '' : 's'}, ${summary.gems} gems${when(played)}`;
}

interface Row {
  label: string;
  pick: () => void;
  /** The saved game on this row, if it can be renamed. */
  game?: SavedGame;
}

/** The saved games (Round 108): pick one to play, rename one, choose which to replace, or bring one back from the saves folder. */
export class GamesScene extends Phaser.Scene {
  private args!: GamesData;
  private rows: Row[] = [];
  private list!: ListMenu;
  private message!: Phaser.GameObjects.Text;
  /** Typing a new name for this game. */
  private naming: { game: SavedGame; text: string } | null = null;

  constructor() {
    super('Games');
  }

  init(data: GamesData): void {
    this.args = data;
    this.naming = null;
  }

  create(): void {
    const { mode } = this.args;
    const title = mode === 'continue' ? 'Which game?' : mode === 'replace' ? 'All 3 games are in use' : 'Bring back a game';
    drawPanel(this, title, `Enter to pick. ${mode === 'continue' ? 'N to rename. ' : ''}Esc to go back.`, GAME_WIDTH, GAME_HEIGHT);
    this.message = this.add.text(60, 92, '', { fontFamily: FONT, fontSize: '22px', color: COLORS.text }).setDepth(30);
    this.list = new ListMenu(this, 60, 150, { width: GAME_WIDTH - 120, fontSize: 28, rowHeight: 52, visibleRows: 6 });
    this.list.onPick = (i) => !this.naming && this.rows[i]?.pick();
    this.list.onChange = () => this.report();
    bindMenuKeys(this, {
      up: () => !this.naming && this.list.move(-1),
      down: () => !this.naming && this.list.move(1),
      confirm: () => !this.naming && this.rows[this.list.index]?.pick(),
      back: () => !this.naming && this.scene.start('Title'),
    });
    if (mode === 'continue') {
      onKey(this, 'N', (e) => this.startNaming(e));
      this.input.keyboard?.on('keydown', (e: KeyboardEvent) => this.type(e));
      this.add
        .text(60, GAME_HEIGHT - 60, 'Rename (N)', { fontFamily: FONT, fontSize: '22px', color: COLORS.title })
        .setDepth(30)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.startNaming());
    }
    this.showGames();
  }

  private show(message: string, rows: Row[], index = 0): void {
    this.message.setText(message);
    this.rows = rows;
    this.list.index = index;
    this.list.setItems(rows.map((r) => r.label));
    this.report();
  }

  private showGames(index = 0): void {
    const args = this.args;
    const back = { label: 'Go back', pick: () => void this.scene.start('Title') };
    if (args.mode === 'bring-back') {
      const rows = args.games.map((g) => ({ label: describe(g.name, summarize(g.text), g.played), pick: () => this.bringBack(g) }));
      this.show('These are in the saves folder, but not in this browser.', [...rows, back], index);
      return;
    }
    const games = savedGames();
    if (args.mode === 'continue') {
      const rows = games.map((game) => ({ label: describe(game.name, game.summary, game.played), pick: () => this.play(game), game }));
      // Start on the one played last.
      const last = games.reduce((best, g, i) => (g.played > games[best]!.played ? i : best), 0);
      this.show('', [...rows, back], index || last);
      return;
    }
    const rows = games.map((game) => ({ label: describe(game.name, game.summary, game.played), pick: () => this.askReplace(game, args.incoming) }));
    this.show('Keep them all, or pick one to replace.', [{ ...back, label: 'Keep them all' }, ...rows], index);
  }

  /** Erasing a game takes a second yes. The safe answer comes first. */
  private askReplace(game: SavedGame, incoming: Incoming): void {
    this.show(`This erases ${describe(game.name, game.summary, 0)}.`, [
      { label: `Keep ${game.name}`, pick: () => this.showGames() },
      { label: `Erase ${game.name}`, pick: () => beginIn(this, game.slot, incoming) },
    ]);
  }

  private play(game: SavedGame): void {
    const problem = loadGame(game.slot);
    if (problem) this.message.setText(problem);
    else enterGame(this);
    if (problem) this.report();
  }

  private bringBack(game: FolderGame): void {
    const result = deserialize(game.text);
    if (result.ok) begin(this, { kind: 'load', state: result.state, id: game.id, name: game.name });
    else {
      this.message.setText(result.reason);
      this.report();
    }
  }

  /** `e` is the N key press itself, which must not land in the name. */
  private skip?: KeyboardEvent;
  private startNaming(e?: KeyboardEvent): void {
    const game = this.rows[this.list.index]?.game;
    if (!game || this.naming) return;
    this.skip = e;
    this.naming = { game, text: '' };
    this.showNaming();
  }

  private type(e: KeyboardEvent): void {
    if (!this.naming || e === this.skip) return;
    if (e.key === 'Enter' || e.key === 'Escape') {
      if (e.key === 'Enter') renameSlot(this.naming.game.slot, this.naming.text);
      this.naming = null;
      this.showGames(this.list.index);
      return;
    }
    if (e.key === 'Backspace') this.naming.text = this.naming.text.slice(0, -1);
    // Keep a space at the end while typing; cleanName trims it later.
    else if (e.key.length === 1 && this.naming.text.length < NAME_LENGTH && (cleanName(e.key) || e.key === ' ')) this.naming.text += e.key;
    this.showNaming();
  }

  private showNaming(): void {
    this.message.setText(`New name for ${this.naming!.game.name}: ${this.naming!.text}_   (Enter to keep it, Esc to cancel)`);
    this.report();
  }

  private report(): void {
    reportState({
      scene: 'Games',
      mode: this.args.mode,
      menu: this.rows.map((r) => r.label),
      selected: this.rows[this.list.index]?.label ?? null,
      message: this.message.text,
    });
  }
}
