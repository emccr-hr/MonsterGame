import * as Phaser from 'phaser';
import { COLORS, FONT, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { content } from '../data';
import { mapById } from '../data/maps';
import { activeOf, invalidReason, resolveTurn, type Action, type BattleEvent, type BattleState, type SideId } from '../logic/battle';
import { bagMenu, eventText, mainMenu, moveMenu, sideName, targetMenu, teamMenu, type MenuChoice } from '../logic/battleUi';
import { readyToEvolve } from '../logic/collection';
import { playsEnding } from '../logic/ending';
import { finishBattle, startAvatarBattle, startWildEncounter } from '../logic/encounter';
import type { GameState } from '../logic/game';
import { maxHp, species } from '../logic/monster';
import type { Rng } from '../logic/rng';
import { gameRng, getGame, saveGame, setGame } from '../state/game';
import { markTipSeen } from '../state/world';
import { reportState } from '../testHook';
import { drawMonster } from '../ui/monsterArt';
import { playMusic, playSfx } from '../ui/audio';
import {
  breakFreePuff,
  cageTrail,
  caughtBurst,
  defeat,
  dodge,
  faintPuff,
  floatingNumber,
  healEffect,
  hitEffect,
  knockBack,
  runAway,
  statusEffect,
  victory,
  type FxElement,
} from '../ui/battleFx';
import { monsterFxOf, moveFxOf } from '../data/attackFx';
import { floatUp, itemDrop, levelUpBurst, nudge, openCurtains, playAttack, setHome, settle, shellDome } from '../ui/attackFx';
import { badgesFor, choiceIcon } from '../ui/icons';
import { drawBattleBackdrop, idleBob, startWeather } from '../ui/scenery';
import { addSprite } from '../ui/sprites';
import { besideTile, findAll, startTile } from '../world/grid';
import type { EvolveData } from './EvolveScene';
import type { WildEncounterEvent } from './events';

type Phase = 'text' | 'menu' | 'fight' | 'bag' | 'target' | 'team' | 'done';

const TEXT_MS = 1100;
const ENEMY_AT = { x: GAME_WIDTH * 0.72, y: 170 };
const PLAYER_AT = { x: GAME_WIDTH * 0.25, y: 300 };

interface HpBar {
  box: Phaser.GameObjects.Container;
  name: Phaser.GameObjects.Text;
  fill: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
}

/** One line of text to show, with what to update on screen when it shows. */
interface Beat {
  text: string;
  /** Runs when the line appears (HP bars, sprites, the cage). */
  show?: () => void;
  /** How long the line stays before moving on by itself (Space or Enter skips). */
  ms?: number;
}

/**
 * A wild encounter (M4): catch or battle on M2's rules. Runs on top of the paused map scene and
 * resumes it after; losing wakes you at the last Reviver. Vector-style placeholder art.
 */
export class BattleScene extends Phaser.Scene {
  private from!: WildEncounterEvent;
  /** Element of the last move each side used, for the hit burst. */
  private lastElement: Record<SideId, FxElement> = { player: null, enemy: null };
  /** What the hit of the attack on screen does when it lands (HP bar, burst, number), so skipping ahead never loses it. */
  private pendingHit?: { timer: Phaser.Time.TimerEvent; run: () => void };
  /** When the attack on screen lands (scene clock), for the damage that goes with it. */
  private hitTime = 0;
  /** Dirt where a monster dug underground. */
  private mounds: Partial<Record<SideId, Phaser.GameObjects.Image>> = {};
  private battle!: BattleState;
  private menuIcons: Phaser.GameObjects.GameObject[] = [];
  private badges: Phaser.GameObjects.GameObject[] = [];
  private rng!: Rng;
  private phase: Phase = 'text';
  private beats: Beat[] = [];
  private beatTimer?: Phaser.Time.TimerEvent;
  private afterBeats: () => void = () => {};
  private choices: MenuChoice[] = [];
  private selected = 0;
  private fast = false;
  private message = '';
  /** The game before an Avatar battle, to tell a first win (the ending) from a rematch. */
  private before?: GameState;
  private endingNext = false;

  private enemySprite?: Phaser.GameObjects.Container;
  private playerSprite?: Phaser.GameObjects.Container;
  private enemyBar!: HpBar;
  private playerBar!: HpBar;
  private textBox!: Phaser.GameObjects.Text;
  private menuTexts: Phaser.GameObjects.Text[] = [];
  private speedText!: Phaser.GameObjects.Text;

  constructor() {
    super('Battle');
  }

  init(data: WildEncounterEvent): void {
    this.from = data;
    this.phase = 'text';
    this.beats = [];
    this.beatTimer = undefined;
    this.choices = [];
    this.selected = 0;
    this.menuTexts = [];
    this.enemySprite = undefined;
    this.playerSprite = undefined;
    this.before = undefined;
    this.endingNext = false;
    this.pendingHit = undefined;
    this.hitTime = 0;
    this.mounds = {};
    this.menuIcons = [];
    this.badges = [];
  }

  create(): void {
    this.rng = gameRng();
    this.lastElement = { player: null, enemy: null };
    if (this.from.boss) {
      // M6b: Avatar's battle, from the open arena gate. No catching and no running.
      this.before = getGame();
      this.battle = startAvatarBattle(content, getGame());
    } else {
      const started = startWildEncounter(content, getGame(), this.from.biomeId, this.rng, this.from.spawn);
      setGame(started.state);
      this.battle = started.battle;
    }

    if (this.from.boss) this.drawArena();
    else this.drawBackground();
    playMusic(this.from.boss ? 'avatar' : 'battle');
    this.enemyBar = this.makeBar(40, 40);
    this.playerBar = this.makeBar(GAME_WIDTH - 360, 300);
    this.enemySprite = drawMonster(this, activeOf(this.battle.enemy)!.m, ENEMY_AT.x, ENEMY_AT.y);
    setHome(this.enemySprite, ENEMY_AT);
    idleBob(this, this.enemySprite);
    // It strides in from the side as the curtains open (Round 105).
    nudge(this, this.enemySprite, [{ x: GAME_WIDTH + 140, duration: 1 }, { x: ENEMY_AT.x, duration: 520, delay: 160, ease: 'Back.easeOut' }]);
    this.refreshSide('enemy');
    this.refreshSide('player');

    const box = this.add.rectangle(20, GAME_HEIGHT - 130, GAME_WIDTH - 40, 110, 0x14112b, 0.95).setOrigin(0);
    box.setStrokeStyle(3, 0xffd166);
    this.textBox = this.add.text(40, GAME_HEIGHT - 116, '', {
      fontFamily: FONT,
      fontSize: '24px',
      color: COLORS.text,
      wordWrap: { width: GAME_WIDTH * 0.55 },
    });
    this.speedText = this.add
      .text(GAME_WIDTH - 12, 8, '', { fontFamily: FONT, fontSize: '16px', color: COLORS.disabled })
      .setOrigin(1, 0);
    this.updateSpeedText();
    openCurtains(this, GAME_WIDTH, GAME_HEIGHT);
    this.setupInput();

    const wild = activeOf(this.battle.enemy)!.m;
    const first = this.battle.player.team.length === 0;
    const lines: Beat[] = [{ text: this.from.boss ? 'Avatar appears! Fire, water, rock, ice and leaves swirl around it!' : `A wild ${wild.big ? 'BIG ' : ''}${species(content, wild.species).name} appears!`, ms: this.from.boss ? 2200 : undefined }];
    if (this.from.boss && markTipSeen('avatar-battle')) lines.push({ text: tipText('avatar-battle'), ms: 2600 });
    if (first) lines.push({ text: tipText('first-catch'), ms: 2600 });
    else {
      const lead = activeOf(this.battle.player);
      this.playerSprite?.setAlpha(0); // it pops in on "Go!"
      if (lead) lines.push({ text: `Go, ${species(content, lead.m.species).name}!`, show: () => this.enterPlayer() });
      if (markTipSeen('battle')) lines.push({ text: tipText('battle'), ms: 2600 });
    }
    this.play(lines, () => this.openMenu());
  }

  // ---- Input ---------------------------------------------------------------------------------

  private setupInput(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    kb.on('keydown-UP', () => this.moveSelection(-1));
    kb.on('keydown-W', () => this.moveSelection(-1));
    kb.on('keydown-DOWN', () => this.moveSelection(1));
    kb.on('keydown-S', () => this.moveSelection(1));
    kb.on('keydown-ENTER', () => this.confirm());
    kb.on('keydown-SPACE', () => this.confirm());
    kb.on('keydown-ESC', () => this.back());
    kb.on('keydown-BACKSPACE', () => this.back());
    kb.on('keydown-F', () => {
      this.fast = !this.fast;
      this.updateSpeedText();
    });
  }

  private moveSelection(step: number): void {
    if (!this.isMenu() || this.choices.length === 0) return;
    this.selected = (this.selected + step + this.choices.length) % this.choices.length;
    this.drawMenu();
  }

  private confirm(): void {
    if (this.phase === 'text') {
      this.nextBeat();
      return;
    }
    if (!this.isMenu()) return;
    const choice = this.choices[this.selected];
    if (choice) this.pick(choice);
  }

  /** Esc: back from a sub-menu (not when you must pick your next monster). */
  private back(): void {
    if (this.phase === 'text') {
      this.nextBeat();
      return;
    }
    if (this.phase === 'target') {
      this.pick({ label: 'Bag', pick: { kind: 'bag' } });
      return;
    }
    if ((this.phase === 'fight' || this.phase === 'bag' || this.phase === 'team') && !this.battle.mustSwitch) this.openMenu();
  }

  private isMenu(): boolean {
    return this.phase === 'menu' || this.phase === 'fight' || this.phase === 'bag' || this.phase === 'target' || this.phase === 'team';
  }

  // ---- Menus ---------------------------------------------------------------------------------

  private openMenu(): void {
    this.showBadges();
    if (this.battle.mustSwitch) {
      this.showChoices('team', teamMenu(content, this.battle), 'Pick your next monster!');
      return;
    }
    this.showChoices('menu', mainMenu(this.battle), 'What will you do?');
  }

  private showChoices(phase: Phase, choices: MenuChoice[], prompt: string): void {
    this.phase = phase;
    this.choices = choices;
    this.selected = 0;
    this.setMessage(prompt);
    this.drawMenu();
  }

  private pick(choice: MenuChoice): void {
    const p = choice.pick;
    if (p.kind === 'fight') return this.showChoices('fight', moveMenu(content, this.battle), 'Pick a move. (Esc: back)');
    if (p.kind === 'bag') {
      const items = bagMenu(content, this.battle);
      if (items.length === 0) return this.setMessage('Nothing in your bag can help right now.');
      return this.showChoices('bag', items, 'Pick an item. (Esc: back)');
    }
    if (p.kind === 'target') return this.showChoices('target', targetMenu(content, this.battle, p.item), 'Who gets it? (Esc: back)');
    if (p.kind === 'team') {
      const team = teamMenu(content, this.battle);
      if (team.length === 0) return this.setMessage('No other monster can fight right now.');
      return this.showChoices('team', team, 'Who goes in? (Esc: back)');
    }
    this.act(p);
  }

  private drawMenu(): void {
    for (const t of [...this.menuTexts, ...this.menuIcons]) t.destroy();
    this.menuIcons = [];
    const x = GAME_WIDTH * 0.62;
    const top = GAME_HEIGHT - 124;
    const many = this.choices.length > 4;
    // Long rows ("Blizzard Boy  Lv 10  100/100 HP"): two wide columns under the question, so they
    // don't run into each other (owner, 2026-11-23). Short ones (Fight, Cage...) stay on the right.
    const long = this.choices.some((c) => c.label.length > 14);
    this.menuTexts = this.choices.map((c, i) => {
      const col = long ? Math.floor(i / 3) : many ? Math.floor(i / 3) : Math.floor(i / 4);
      const row = long ? i % 3 : many ? i % 3 : i % 4;
      const size = long ? 19 : many ? 22 : this.choices.length > 3 ? 20 : 24;
      const at = long ? { x: 36 + col * 450, y: GAME_HEIGHT - 90 + row * 23 } : { x: x + col * 170, y: top + row * (many ? 32 : 25) };
      const pic = choiceIcon(this, c, this.battle.player.team, at.x + 2, at.y + size * 0.62, long ? 22 : 26);
      if (pic) this.menuIcons.push(pic);
      const t = this.add
        .text(at.x + 14, at.y, `${i === this.selected ? '> ' : '  '}${c.label}`, {
          fontFamily: FONT,
          fontSize: `${size}px`,
          color: i === this.selected ? COLORS.selected : COLORS.text,
        })
        .setInteractive({ useHandCursor: true });
      t.on('pointerover', () => {
        this.selected = i;
        this.drawMenu();
      });
      t.on('pointerdown', () => {
        this.selected = i;
        this.confirm();
      });
      return t;
    });
    this.report();
  }

  private clearMenu(): void {
    for (const t of [...this.menuTexts, ...this.menuIcons]) t.destroy();
    this.menuTexts = [];
    this.menuIcons = [];
    this.choices = [];
  }

  // ---- Turns ---------------------------------------------------------------------------------

  private act(action: Action): void {
    const why = invalidReason(content, this.battle, action);
    if (why) {
      this.setMessage(why);
      return;
    }
    const before = this.battle;
    const { state, events } = resolveTurn(content, before, action, this.rng);
    this.battle = state;
    this.clearMenu();
    this.play(this.beatsFor(events), () => (this.battle.outcome ? this.finish() : this.openMenu()));
  }

  /** Turns battle events into lines of text plus the screen changes that go with them. */
  private beatsFor(events: BattleEvent[]): Beat[] {
    const beats: Beat[] = [];
    for (const [i, e] of events.entries()) {
      const text = eventText(content, this.battle, e);
      const show = this.showFor(e, events.slice(i + 1));
      if (e.type === 'throw') {
        beats.push({ text: 'You throw a cage!', show: () => this.throwCage(e.throw.wobbles, e.throw.result === 'caught'), ms: 900 + 450 * e.throw.wobbles });
      }
      if (text) beats.push({ text, show });
      else if (show) {
        // No line of its own (damage): attach it to the line before, or show it right away.
        const last = beats[beats.length - 1];
        if (last) {
          const prev = last.show;
          last.show = () => {
            prev?.();
            show();
          };
        } else beats.push({ text: '', show, ms: 300 });
      }
    }
    return beats;
  }

  private showFor(e: BattleEvent, next: BattleEvent[] = []): (() => void) | undefined {
    switch (e.type) {
      case 'damage':
      case 'burnHurt':
        return () => {
          // The HP drops when the attack lands (Round 105), with sparks in the attacker's move element, or fire for a burn.
          const el: FxElement = e.type === 'burnHurt' ? 'fire' : this.lastElement[e.side === 'player' ? 'enemy' : 'player'];
          const at = this.spotOf(e.side);
          this.whenItLands(e.type === 'burnHurt' ? 0 : this.hitTime - this.time.now, () => {
            this.refreshSide(e.side, e.hp);
            this.flash(e.side);
            hitEffect(this, at.x, at.y, el, 70);
            floatingNumber(this, at.x, at.y - 40, `-${e.amount}`, '#ff6b6b');
            playSfx('hit');
            // A big hit (a quarter of its HP or more) shakes the screen (owner, 2026-12-11).
            const target = activeOf(this.battle[e.side]);
            if (e.type === 'damage' && target && e.amount >= maxHp(content, target.m) / 4) this.cameras.main.shake(200, 0.006);
            const hit = e.side === 'enemy' ? this.enemySprite : this.playerSprite;
            if (hit && e.type === 'damage') knockBack(this, hit, e.side === 'enemy' ? 1 : -1);
          });
        };
      case 'status':
        return () => {
          const at = this.spotOf(e.side);
          statusEffect(this, at.x, at.y, e.status, e.side === 'enemy' ? this.enemySprite : this.playerSprite);
        };
      case 'heal':
        return () => {
          const onScreen = !(e.side === 'player' && e.index !== this.battle.player.active);
          this.refreshSide(e.side, onScreen ? e.hp : undefined);
          if (onScreen) {
            const at = this.spotOf(e.side);
            healEffect(this, at.x, at.y);
            playSfx('heal');
            if (e.amount > 0) floatingNumber(this, at.x, at.y - 40, `+${e.amount}`, '#7dff9a');
          }
        };
      case 'faint':
        return () => {
          const sprite = e.side === 'enemy' ? this.enemySprite : this.playerSprite;
          const at = this.spotOf(e.side);
          if (sprite) settle(sprite);
          faintPuff(this, at.x, at.y);
          playSfx('faint');
          if (sprite) this.tweens.add({ targets: sprite, alpha: 0, y: sprite.y + 30, angle: e.side === 'enemy' ? 20 : -20, duration: 450 });
        };
      case 'miss':
        return () => {
          const at = this.spotOf(e.side);
          playSfx('miss');
          // Dodges (Slippery, dug underground) hop aside; blocks (Lava Skin, immune, red ants) just shimmer.
          dodge(this, e.side === 'enemy' ? this.enemySprite : this.playerSprite, at.x, at.y, e.reason !== 'slippery' && e.reason !== 'underground' && e.reason !== 'dodged');
        };
      case 'dodge':
        return () => {
          // Dodge (Round 103): crouches, ready to jump aside.
          const sprite = e.side === 'enemy' ? this.enemySprite : this.playerSprite;
          if (sprite) this.tweens.add({ targets: sprite, scaleY: sprite.scaleY * 0.85, duration: 140, yoyo: true, repeat: 1 });
          playSfx('miss');
        };
      case 'switch':
        return () => this.enterPlayer();
      case 'dig':
        return () => {
          this.mounds[e.side]?.destroy();
          const at = this.spotOf(e.side);
          this.mounds[e.side] = addSprite(this, 'fx', 'dirt', at.x, at.y + 62, 100);
          const sprite = e.side === 'enemy' ? this.enemySprite : this.playerSprite;
          sprite?.setAlpha(0.25);
        };
      case 'shell':
        return () => {
          // Shell (Round 86): a quick squash, like pulling into its shell.
          const sprite = e.side === 'enemy' ? this.enemySprite : this.playerSprite;
          if (sprite) this.tweens.add({ targets: sprite, scaleY: sprite.scaleY * 0.8, duration: 160, yoyo: true });
          const at = this.spotOf(e.side);
          shellDome(this, at.x, at.y);
        };
      // Round 105: these used to be words only.
      case 'boost':
        return () => floatUp(this, 'ui', 'strong', this.spotOf(e.side).x, this.spotOf(e.side).y);
      case 'weakened':
        return () => floatUp(this, 'ui', 'weak', this.spotOf(e.side).x, this.spotOf(e.side).y, -1);
      case 'skip':
        return () => {
          const at = this.spotOf(e.side);
          floatUp(this, 'fx', e.reason === 'sleeping' ? 'zzz' : e.reason === 'frozen' ? 'snowflake' : 'heart', at.x, at.y);
        };
      case 'item':
        return () => e.index === this.battle.player.active && itemDrop(this, e.item, PLAYER_AT.x, PLAYER_AT.y);
      case 'move':
        return () => {
          const sprite = e.side === 'enemy' ? this.enemySprite : this.playerSprite;
          const mv = content.moves.find((m) => m.id === e.move);
          this.lastElement[e.side] = mv?.element ?? null;
          if (mv?.power !== 'none') playSfx('whoosh');
          this.mounds[e.side]?.destroy();
          const attacker = activeOf(this.battle[e.side]);
          // Digging down only makes the dirt fly; the attack comes next turn.
          if (!sprite || !attacker || next[0]?.type === 'dig') return;
          sprite.setAlpha(1);
          // What follows this move, up to the next one, tells whether it hits.
          const other = e.side === 'player' ? 'enemy' : 'player';
          const end = next.findIndex((n) => n.type === 'move');
          const lands = !next.slice(0, end < 0 ? undefined : end).some((n) => n.type === 'miss' && n.side === other);
          const sp = species(content, attacker.m.species);
          const hitIn = playAttack(this, {
            sprite,
            target: other === 'enemy' ? this.enemySprite : this.playerSprite,
            from: this.spotOf(e.side),
            to: this.spotOf(other),
            move: moveFxOf(e.move),
            monster: monsterFxOf(sp),
            colors: [Phaser.Display.Color.HexStringToColor(sp.art.body).color, Phaser.Display.Color.HexStringToColor(sp.art.accent).color],
            cyborg: !!sp.cyborgOf,
            lands,
            pace: this.fast ? 0.5 : 1,
          });
          this.hitTime = this.time.now + hitIn;
        };
      default:
        return undefined;
    }
  }

  /** Condition badges by each HP bar: burned, frozen, asleep, stronger, weaker, shell, underground. */
  private showBadges(): void {
    for (const b of this.badges) b.destroy();
    this.badges = [];
    for (const side of ['enemy', 'player'] as const) {
      const c = activeOf(this.battle[side]);
      const { box } = side === 'enemy' ? this.enemyBar : this.playerBar;
      if (!c) continue;
      badgesFor(c).forEach((id, i) => {
        const icon = addSprite(this, 'ui', id, box.x + 24 + i * 32, box.y + 90, 28);
        if (!icon) return;
        this.badges.push(icon);
        const s = icon.scale;
        this.tweens.add({ targets: icon, scale: { from: 0, to: s }, duration: 220, ease: 'Back.easeOut' });
      });
    }
  }

  /** Runs a hit when it lands; skipping to the next line lands it right away. */
  private whenItLands(ms: number, run: () => void): void {
    this.landNow();
    if (ms <= 0) return run();
    this.pendingHit = {
      run,
      timer: this.time.delayedCall(ms, () => {
        this.pendingHit = undefined;
        run();
      }),
    };
  }

  private landNow(): void {
    const hit = this.pendingHit;
    this.pendingHit = undefined;
    if (!hit) return;
    hit.timer.remove();
    hit.run();
  }

  /** Your monster pops in with a sparkle. */
  private enterPlayer(): void {
    this.refreshSide('player');
    const s = this.playerSprite;
    if (!s) return;
    settle(s);
    s.setAlpha(1).setScale(0.2);
    nudge(this, s, [{ scaleX: 0.2, scaleY: 0.2, duration: 1 }, { scaleX: 1, scaleY: 1, duration: 320, ease: 'Back.easeOut' }]);
    floatUp(this, 'fx', 'sparkle', PLAYER_AT.x, PLAYER_AT.y);
  }

  // ---- Ending --------------------------------------------------------------------------------

  private finish(): void {
    const ended = this.battle;
    const { state, rewards } = finishBattle(content, getGame(), ended, this.rng);
    setGame(state);
    saveGame();

    // How it ended, as a picture (owner, 2026-11-23). A catch already had its gold burst.
    if (ended.outcome === 'won') victory(this, this.playerSprite);
    else if (ended.outcome === 'lost') defeat(this);
    else if (ended.outcome === 'ran') runAway(this, this.playerSprite, PLAYER_AT.x, PLAYER_AT.y);
    else if (ended.outcome === 'fled' && this.enemySprite) this.tweens.add({ targets: this.enemySprite, x: GAME_WIDTH + 200, duration: 500, ease: 'Quad.easeIn' });

    const lines: Beat[] = [];
    if (ended.kind === 'boss' && ended.outcome === 'won') {
      // The first win plays the ending and credits; a rematch just goes back to the map.
      this.endingNext = !!this.before && playsEnding(this.before, state);
      lines.push({ text: this.endingNext ? 'You beat Avatar!' : 'You beat Avatar again! What a team!', ms: 2200 });
    }
    if (rewards.caught) {
      const name = species(content, rewards.caught.species).name;
      lines.push({ text: rewards.caughtToTeam ? `${name} joined your team!` : `${name} went to your backpack.` });
      if (rewards.cyborgPrize > 0) lines.push({ text: `Cyborg prize! +${rewards.cyborgPrize} Magic Gems!` });
    }
    if ((ended.outcome === 'won' || ended.outcome === 'caught') && ended.kind === 'wild') {
      // A catch pays like a win (Round 77). The very first catch has no team yet, so it's gems only.
      lines.push({ text: rewards.xp > 0 ? `Your team got ${rewards.xp} XP and ${rewards.gems} Magic Gems!` : `You got ${rewards.gems} Magic Gems!` });
      for (const [uid, levels] of Object.entries(rewards.levelUps)) {
        const m = state.team.find((x) => x.uid === Number(uid));
        if (m) lines.push({ text: `${species(content, m.species).name} grew to level ${m.level}!${levels > 1 ? ` (+${levels})` : ''}`, show: () => {
          playSfx('level-up');
          if (m.uid === this.playerSprite?.getData('uid')) levelUpBurst(this, PLAYER_AT.x, PLAYER_AT.y, m.level);
        } });
      }
    }
    if (ended.outcome === 'lost') {
      const where = mapById(state.lastReviver).name;
      lines.push({ text: `You wake up at the Reviver in ${where}. Your monsters are all better!` });
    }
    this.play(lines, () => this.leave());
  }

  private leave(): void {
    this.phase = 'done';
    this.report();
    const g = getGame();
    if (this.endingNext) {
      // M6b: the ending and credits; they bring the player back to Ansonville by the arena.
      this.scene.stop(this.from.sceneKey);
      this.scene.start('Ending');
      return;
    }
    if (this.battle.outcome === 'lost') {
      const map = mapById(g.lastReviver);
      const reviver = findAll(map, 'R')[0];
      const at = reviver ? besideTile(map, reviver) : startTile(map);
      setGame({ ...g, area: map.id, tile: at });
      saveGame();
      this.scene.stop(this.from.sceneKey);
      this.scene.start(map.name, { at });
      return;
    }
    // Anyone at or past their evolve level grows now (M5; Round 93: team and backpack), then the map carries on.
    const ready = readyToEvolve(content, g);
    this.scene.stop();
    if (ready.length > 0) this.scene.run('Evolve', { uids: ready.map((m) => m.uid), map: this.from.sceneKey } satisfies EvolveData);
    else this.scene.resume(this.from.sceneKey);
  }

  // ---- Text beats ----------------------------------------------------------------------------

  private play(beats: Beat[], then: () => void): void {
    this.phase = 'text';
    this.beats = [...beats];
    this.afterBeats = then;
    this.nextBeat();
  }

  private nextBeat(): void {
    this.landNow();
    this.beatTimer?.remove();
    this.beatTimer = undefined;
    const beat = this.beats.shift();
    if (!beat) {
      const then = this.afterBeats;
      this.afterBeats = () => {};
      then();
      return;
    }
    beat.show?.();
    if (beat.text) this.setMessage(beat.text);
    const ms = (beat.ms ?? TEXT_MS) / (this.fast ? 2 : 1);
    this.beatTimer = this.time.delayedCall(ms, () => this.nextBeat());
  }

  private setMessage(text: string): void {
    this.message = text;
    this.textBox.setText(text);
    this.report();
  }

  private updateSpeedText(): void {
    this.speedText.setText(this.fast ? 'Speed 2x (F)' : 'Speed 1x (F)');
    this.report();
  }

  // ---- Drawing -------------------------------------------------------------------------------

  private drawBackground(): void {
    // A painted backdrop for the place, with its weather (owner, 2026-12-11).
    const p = mapById(this.from.biomeId).palette;
    const style = drawBattleBackdrop(this, this.from.biomeId, { ground: p.ground, encounter: p.encounter });
    const shadow = Phaser.Display.Color.IntegerToColor(p.encounter).darken(15).color;
    const rim = Phaser.Display.Color.IntegerToColor(p.encounter).lighten(12).color;
    for (const at of [ENEMY_AT, PLAYER_AT]) {
      this.add.ellipse(at.x, at.y + 74, 300, 60, shadow);
      this.add.ellipse(at.x, at.y + 68, 290, 50, rim, 0.55);
    }
    startWeather(this, style.weather, { amount: 0.6, depth: 0 });
  }

  /** Avatar's arena: a dark stone ring with the five elements' colors glowing around the edge. */
  private drawArena(): void {
    const g = this.add.graphics();
    g.fillGradientStyle(0x140f2b, 0x140f2b, 0x4b3478, 0x4b3478, 1).fillRect(0, 0, GAME_WIDTH, 250);
    g.fillGradientStyle(0x3a2d5c, 0x3a2d5c, 0x1f1838, 0x1f1838, 1).fillRect(0, 250, GAME_WIDTH, GAME_HEIGHT - 250);
    for (let i = 0; i < 40; i++) {
      const star = this.add.circle((i * 197) % GAME_WIDTH, (i * 83) % 210, 1 + (i % 3) * 0.6, 0xffffff, 0.8);
      this.tweens.add({ targets: star, alpha: 0.15, duration: 700 + (i % 7) * 180, yoyo: true, repeat: -1 });
    }
    // Five stone pillars, one for each of Avatar's elements (Round 105).
    const pillars: [string, number][] = [['flame', 0xff6a1a], ['drop', 0x3b9be0], ['rock', 0xc89a62], ['snowflake', 0xbfe9ff], ['leaf', 0x4fca5a]];
    pillars.forEach(([prop, color], i) => {
      const x = 412 + i * 124; // right of Avatar's HP bar
      const glow = this.add.circle(x, 96, 44, color, 0.28);
      this.add.rectangle(x, 128, 46, 150, 0x6a5a8c).setOrigin(0.5, 0).setStrokeStyle(3, 0x1a1430);
      this.add.rectangle(x, 122, 64, 16, 0x8878ac).setStrokeStyle(3, 0x1a1430);
      this.add.rectangle(x, 158, 10, 96, color, 0.7).setOrigin(0.5, 0);
      const icon = addSprite(this, 'fx', prop, x, 92, 46);
      this.tweens.add({ targets: glow, scale: 1.35, alpha: 0.12, duration: 900 + i * 120, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      if (icon) this.tweens.add({ targets: icon, y: 82, duration: 1000 + i * 110, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });
    this.add.ellipse(ENEMY_AT.x, ENEMY_AT.y + 100, 380, 70, 0x1a1430).setStrokeStyle(4, 0xffd166, 0.7);
    this.add.ellipse(PLAYER_AT.x, PLAYER_AT.y + 70, 300, 60, 0x1a1430).setStrokeStyle(4, 0x9b6bff, 0.7);
    // Its elements circle Avatar, in front of it and behind it.
    const pieces = pillars.map(([prop]) => addSprite(this, 'fx', prop, ENEMY_AT.x, ENEMY_AT.y, 34));
    const turn = { a: 0 };
    this.tweens.add({
      targets: turn,
      a: Math.PI * 2,
      duration: 5200,
      repeat: -1,
      onUpdate: () => {
        pieces.forEach((p, i) => {
          const a = turn.a + (i / pieces.length) * Math.PI * 2;
          p?.setPosition(ENEMY_AT.x + Math.cos(a) * 170, ENEMY_AT.y + 20 + Math.sin(a) * 42).setDepth(Math.sin(a) > 0 ? 5 : 0);
        });
      },
    });
  }

  private makeBar(x: number, y: number): HpBar {
    const bg = this.add.rectangle(0, 0, 320, 78, 0x14112b, 0.85).setOrigin(0).setStrokeStyle(2, 0xffffff);
    const name = this.add.text(12, 8, '', { fontFamily: FONT, fontSize: '20px', color: COLORS.text });
    const track = this.add.rectangle(12, 42, 296, 14, 0x3a3550).setOrigin(0);
    const fill = this.add.rectangle(12, 42, 296, 14, 0x5cd65c).setOrigin(0);
    const label = this.add.text(308, 58, '', { fontFamily: FONT, fontSize: '14px', color: COLORS.text }).setOrigin(1, 0);
    const box = this.add.container(x, y, [bg, name, track, fill, label]);
    return { box, name, fill, label };
  }

  /** Redraws one side's HP bar (and the player's sprite when the monster changed). */
  private refreshSide(side: SideId, hpOverride?: number): void {
    const team = side === 'enemy' ? this.battle.enemy : this.battle.player;
    const bar = side === 'enemy' ? this.enemyBar : this.playerBar;
    const c = activeOf(team);
    if (!c) {
      bar.box.setVisible(false);
      return;
    }
    if (side === 'player') {
      const shown = this.playerSprite?.getData('uid') as number | undefined;
      if (shown !== c.m.uid) {
        this.playerSprite?.destroy();
        this.playerSprite = drawMonster(this, c.m, PLAYER_AT.x, PLAYER_AT.y, undefined, { flip: true }).setData('uid', c.m.uid);
        setHome(this.playerSprite, PLAYER_AT);
        idleBob(this, this.playerSprite, 450);
      }
    }
    const max = maxHp(content, c.m);
    const hp = Math.max(0, Math.min(max, hpOverride ?? c.m.hp));
    bar.box.setVisible(true);
    bar.name.setText(`${capitalize(sideName(content, this.battle, side))}  Lv ${c.m.level}${c.m.burned > 0 ? '  (burned)' : ''}`);
    const ratio = hp / max;
    this.tweens.add({ targets: bar.fill, width: 296 * ratio, duration: 250 });
    bar.fill.setFillStyle(ratio > 0.5 ? 0x5cd65c : ratio > 0.2 ? 0xf2c14e : 0xe5484d);
    bar.label.setText(`${hp} / ${max} HP`);
  }

  private flash(side: SideId): void {
    const sprite = side === 'enemy' ? this.enemySprite : this.playerSprite;
    if (sprite) this.tweens.add({ targets: sprite, alpha: 0.3, duration: 70, yoyo: true, repeat: 1 });
  }

  /** Where a side's monster stands on screen (for effects). */
  private spotOf(side: SideId): { x: number; y: number } {
    return side === 'enemy' ? ENEMY_AT : PLAYER_AT;
  }

  /** The tiny cage flies at the wild monster, grows big, wobbles, then holds or breaks. */
  private throwCage(wobbles: number, caught: boolean): void {
    // The golden cage sprite (M8), or the old bars if its file is missing.
    const look = addSprite(this, 'item', 'cage', 0, 0, 64);
    const cage = this.add.container(
      PLAYER_AT.x,
      PLAYER_AT.y - 40,
      look
        ? [look]
        : [
            this.add.rectangle(0, 0, 60, 60, 0xffffff, 0.15).setStrokeStyle(4, 0xc9a227),
            this.add.rectangle(-15, 0, 4, 60, 0xc9a227),
            this.add.rectangle(0, 0, 4, 60, 0xc9a227),
            this.add.rectangle(15, 0, 4, 60, 0xc9a227),
          ],
    );
    cage.setScale(0.2);
    playSfx('cage-throw');
    const stopTrail = cageTrail(this, cage);
    const wild = this.enemySprite;
    this.tweens.chain({
      targets: cage,
      tweens: [
        { x: ENEMY_AT.x, y: ENEMY_AT.y, scale: 1.6, duration: 450, ease: 'Quad.easeOut' },
        ...Array.from({ length: wobbles }, () => ({ angle: 15, duration: 110, yoyo: true, repeat: 1, delay: 100 })),
      ],
      onComplete: () => {
        stopTrail();
        playSfx(caught ? 'catch' : 'break-free');
        if (caught) caughtBurst(this, ENEMY_AT.x, ENEMY_AT.y);
        else breakFreePuff(this, ENEMY_AT.x, ENEMY_AT.y);
        if (caught) {
          wild?.setVisible(false);
          this.tweens.add({ targets: cage, scale: 1, duration: 200 });
        } else {
          this.tweens.add({ targets: cage, alpha: 0, scale: 2.2, duration: 250, onComplete: () => cage.destroy() });
        }
      },
    });
    wild?.setAlpha(0.4);
    this.time.delayedCall(450, () => wild?.setAlpha(caught ? 0.4 : 1));
  }

  private report(): void {
    const view = (side: SideId) => {
      const c = activeOf(side === 'enemy' ? this.battle.enemy : this.battle.player);
      return c ? { species: c.m.species, level: c.m.level, hp: c.m.hp, maxHp: maxHp(content, c.m) } : null;
    };
    reportState({
      scene: 'Battle',
      phase: this.phase,
      message: this.message,
      menu: this.isMenu() ? this.choices.map((c) => c.label) : [],
      selected: this.isMenu() ? (this.choices[this.selected]?.label ?? null) : null,
      outcome: this.battle?.outcome ?? null,
      enemy: this.battle ? view('enemy') : null,
      player: this.battle ? view('player') : null,
      team: currentTeamSize(),
      fast: this.fast,
      boss: !!this.from?.boss,
    });
  }
}

const tipText = (id: string): string => content.guide.tips.find((t) => t.id === id)?.text ?? '';

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function currentTeamSize(): number {
  try {
    return getGame().team.length;
  } catch {
    return 0;
  }
}
