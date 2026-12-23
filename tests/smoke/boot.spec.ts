import { expect, test, type Page } from '@playwright/test';
import { SAVE_KEY } from '../../src/config';
import { serialize } from '../../src/logic/save';

// The built game hides the test hook unless the address has `?test`.
async function openGame(page: Page) {
  await page.goto('./?test');
  await page.waitForFunction(() => window.__TEST__?.ready === true, undefined, { timeout: 15_000 });
}

const state = (page: Page) => page.evaluate(() => window.__TEST__!.state());

test('the game boots to the title screen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await openGame(page);
  await expect(page).toHaveTitle('Magic and Monsters');
  await expect(page.locator('canvas')).toBeVisible();

  const s = await state(page);
  expect(s.scene).toBe('Title');
  expect(s.selected).toBe('New Game');
  expect(s.menu).toEqual([
    { label: 'New Game', enabled: true },
    { label: 'Continue', enabled: false },
    { label: 'Load save file', enabled: true },
  ]);
  expect(errors).toEqual([]);
});

test('New Game can be chosen with the keyboard', async ({ page }) => {
  await openGame(page);
  await page.locator('canvas').click(); // Focus the game.
  // Continue is off with no save, so Down skips it, and Up comes back to New Game.
  await expect
    .poll(async () => {
      if ((await state(page)).selected === 'New Game') await page.keyboard.press('ArrowDown');
      return (await state(page)).selected;
    })
    .toBe('Load save file');
  // On a busy CI machine a single key press is sometimes missed: press again until the game reacts.
  await expect
    .poll(async () => {
      const s = await state(page);
      if (s.selected !== 'New Game') await page.keyboard.press('ArrowUp');
      return s.selected;
    }, { intervals: [300] })
    .toBe('New Game');
  await expect
    .poll(async () => {
      const s = await state(page);
      if (s.scene === 'Title') await page.keyboard.press('Enter');
      return s.scene;
    }, { intervals: [300] })
    .not.toBe('Title');
  expect((await state(page)).scene).toBe('PickBiome');
});

test('the test hook is hidden from players', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('canvas')).toBeVisible();
  expect(await page.evaluate(() => typeof window.__TEST__)).toBe('undefined');
});

// Round 107: a New Game once replaced the designer's saved game without asking.
test('New Game asks before replacing a saved game', async ({ page }) => {
  const save = serialize({
    gems: 77, bag: { cage: 5 }, team: [], backpack: [], pen: [], seen: [], caught: [], caughtBig: [], openBiomes: ['forest'],
    lastReviver: 'ansonville', pins: [], avatarBeaten: false, nextUid: 1, rngState: 1, area: 'ansonville', tile: null, seenTips: [],
    riding: null, masters: [], traps: [],
  });
  await openGame(page);
  await page.evaluate(([k, v]) => window.localStorage.setItem(k!, v!), [SAVE_KEY, save]);
  await page.reload();
  await page.waitForFunction(() => window.__TEST__?.ready === true, undefined, { timeout: 15_000 });
  expect((await state(page)).selected).toBe('Continue');
  await page.locator('canvas').click({ position: { x: 5, y: 5 } }); // Focus the game, away from the menu.

  // Presses `key` until `label` is highlighted (or the scene changes): CI sometimes misses a key.
  const press = (key: string, label: string) =>
    expect
      .poll(async () => {
        const now = async () => (await state(page)).selected;
        if ((await now()) !== label) await page.keyboard.press(key);
        return now();
      }, { intervals: [300] })
      .toBe(label);
  await press('ArrowUp', 'New Game');
  await press('Enter', 'Keep my game');
  expect((await state(page)).message).toBe('A new game replaces your saved game with 0 monsters and 77 gems.');
  await press('Enter', 'Continue'); // Keeping it goes back to the title menu.

  await press('ArrowUp', 'New Game');
  await press('Enter', 'Keep my game');
  await press('ArrowDown', 'Start over');
  await press('Enter', 'forest'); // Pick your first place.
  expect(await page.evaluate((k) => window.localStorage.getItem(k), SAVE_KEY)).toBe(save);
});
