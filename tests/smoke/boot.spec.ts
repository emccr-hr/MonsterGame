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

// Rounds 107-108: a New Game once replaced the designer's saved game without asking. Now there are
// three slots, and replacing one takes two clear choices.
test('three saved games: pick one, rename it, and replace one only after a yes', async ({ page }) => {
  test.setTimeout(60_000); // Many screens, one key at a time.
  const save = (gems: number) =>
    serialize({
      gems, bag: { cage: 5 }, team: [], backpack: [], pen: [], seen: [], caught: [], caughtBig: [], openBiomes: ['forest'],
      lastReviver: 'ansonville', pins: [], avatarBeaten: false, nextUid: 1, rngState: 1, area: 'ansonville', tile: null, seenTips: ['ansonville'],
      riding: null, masters: [], traps: [],
    });
  await openGame(page);
  await page.evaluate(([k, a, b, c]) => {
    localStorage.setItem(k!, a!);
    localStorage.setItem(`${k}.2`, b!);
    localStorage.setItem(`${k}.3`, c!);
  }, [SAVE_KEY, save(11), save(22), save(33)]);
  await page.reload();
  await page.waitForFunction(() => window.__TEST__?.ready === true, undefined, { timeout: 15_000 });
  expect((await state(page)).selected).toBe('Continue');
  await page.locator('canvas').click({ position: { x: 5, y: 5 } }); // Focus the game, away from the menu.

  // Presses `key` until the highlighted row starts with `label`: CI sometimes misses a key.
  const press = (key: string, label: string) =>
    expect
      .poll(async () => {
        const now = async () => String((await state(page)).selected);
        if (!(await now()).startsWith(label)) await page.keyboard.press(key);
        return now();
      }, { intervals: [300] })
      .toMatch(new RegExp(`^${label}`));

  await press('ArrowUp', 'New Game');
  await press('Enter', 'Keep them all');
  await press('ArrowDown', 'Game 2: 0 monsters, 22 gems');
  await press('Enter', 'Keep Game 2');
  expect((await state(page)).message).toBe('This erases Game 2: 0 monsters, 22 gems.');
  await press('ArrowDown', 'Erase Game 2');
  await press('Enter', 'forest'); // Pick your first place. Nothing is erased until one is picked.
  expect(await page.evaluate((k) => localStorage.getItem(`${k}.2`), SAVE_KEY)).toBe(save(22));

  await press('Escape', 'Continue');
  await press('Enter', 'Game 1: 0 monsters, 11 gems');
  await press('ArrowDown', 'Game 2');
  await page.keyboard.press('n');
  await expect.poll(async () => (await state(page)).message).toContain('New name for Game 2: _');
  await page.keyboard.type('Wasd N', { delay: 60 });
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await state(page)).selected).toBe('Wasd N: 0 monsters, 22 gems');
  await page.waitForTimeout(200);
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await state(page)).scene).toBe('Ansonville');

  // M menu, Switch game: back to the title, and the other games are as they were.
  await page.waitForTimeout(300);
  await page.keyboard.press('m');
  await expect.poll(async () => (await state(page)).scene).toBe('Menu');
  await page.waitForTimeout(200);
  await press('ArrowUp', 'Switch game');
  await press('Enter', 'Continue');
  const all = await page.evaluate((k) => ['', '.2', '.3'].map((s) => JSON.parse(localStorage.getItem(k + s)!).state.gems), SAVE_KEY);
  expect(all).toEqual([11, 22, 33]);
});
