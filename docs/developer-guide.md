# Developer guide

How to set up, run and change Magic and Monsters. Read `HANDOFF.md` and `CLAUDE.md` first for the
rules; this file is the "how."

## Setup
1. Install **Node 26** (see `.nvmrc`) and git.
2. `npm install`. This also points git at `.githooks/` so the pre-commit hook runs.
3. For smoke tests, once per machine: `npx playwright install chromium`.

## Scripts
| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload at http://localhost:5173 |
| `npm run build` | Production build into `dist/` (static files, ADR 0006) |
| `npm run preview` | Serves `dist/` at http://localhost:4173 |
| `npm run lint` | ESLint, then `tsc --noEmit` |
| `npm run lint:spelling` | American English check (skips `00-Raw-Input/`, the designer's own words) |
| `npm run validate:data` | Checks `src/data/*.json` (schemas and cross-checks from M1) |
| `npm test` | Vitest unit tests (`tests/unit/`) |
| `npm run e2e` | Builds, then runs the Playwright smoke tests (`tests/smoke/`) |
| `npm run ci:local` | Everything CI runs: lint, spelling, data, unit tests, build |
| `npm run ci:local -- --full` | ...plus the smoke tests (builds first) |

Run `ci:local` before marking a PR ready (`docs/ci-standards.md`). Add `--full` when a PR touches
scenes, UI or saves.

## Folder map
| Folder | What goes there |
|---|---|
| `src/logic/` | Game rules. Plain TypeScript: no Phaser, no `window`, no `Math.random` (use `Rng` from `rng.ts`). ESLint enforces this (ADR 0002). |
| `src/data/` | Content as JSON (monsters, moves, biomes, items, guide tips) plus Zod schemas (M1, ADR 0003) |
| `src/scenes/` | Phaser scenes. They call logic; logic never calls them. |
| `src/ui/`, `src/state/` | Shared widgets; game-state store and save glue (from M2) |
| `src/data/maps/` | World maps as character grids (M3; legend at the top of `index.ts`) |
| `src/world/` | Reading map grids (tiles, gates, reachability); no Phaser, unit tested |
| `src/config.ts` | Screen size, colors, save key |
| `src/testHook.ts` | `window.__TEST__` for smoke tests |
| `tests/unit/` | Vitest, mirroring `src/logic/` |
| `tests/smoke/` | Playwright, about 5 flows |
| `scripts/` | `ci-local`, spelling, data validation, hooks setup, `merge-if-green` |
| `src/assets/sprites/` | Vector sprites (M8): `monsters/<monster id>.svg`, `characters/*.svg`, found by file name |
| `tools/sprite-gallery.html` | Dev-only page showing every sprite (`npm run dev`, then `/tools/sprite-gallery.html`) |
| `public/assets/` | Tiles, audio (later milestones) |

## Randomness
Every rule that rolls dice takes an `Rng` (`createRng(seed)`). Same seed, same results, so tests are
exact. `rng.getState()` / `setState()` let a save file pick up the same sequence. A unit test pins the
first numbers for seed 12345: if it fails, the generator changed, and old saves would replay
differently. Don't update that snapshot without a reason in the PR.

## The test hook
Smoke tests read `window.__TEST__` instead of scraping the canvas:
- `ready`: true once the title screen is up.
- `state()`: a frozen copy of what the player sees, e.g. `{ scene: 'Title', selected: 'New Game', ... }`.

Scenes call `reportState({...})` from `src/testHook.ts` whenever that changes. The hook exists in dev
builds, and in production builds only with `?test` in the address. Tests drive the game with the
keyboard and mouse, never through the hook. Smoke tests run one at a time, because several headless
WebGL pages at once stalled on the dev laptop.

## The world (M3)
- Scenes: `Title` → `PickBiome` (New Game; `Games` first if all three slots are used) → `Ansonville`; biome scenes are named after the biome
  (`Forest`, `Beach`, `Desert`, `Snowy`, `Volcano`). One `MapScene` class draws every map.
- Maps are grids of characters in `src/data/maps/index.ts`, 32 px per tile. Edit a row, and
  `tests/unit/world/maps.test.ts` checks it's still a rectangle with reachable gates, shop and Reviver.
- Encounter ground fires `WILD_ENCOUNTER` on `game.events` (`src/scenes/events.ts`) with
  `{ biomeId, sceneKey, tile }`. `src/scenes/encounterFlow.ts` pauses that map and runs `Battle` (M4).
- World state (open biomes, position, tips seen) is part of the game state; `src/state/world.ts` is
  the map scenes' view of it.
- Dev builds only: press **U** on a map to open every gate.

## Catching and battles (M4)
- The game in play is the M2 `GameState`, held in `src/state/game.ts` (`getGame`, `setGame`,
  `saveGame`, `loadGame`). It saves to localStorage when you enter a map, use a Reviver, or finish a
  battle. Title's **Continue** loads it.
- `BattleScene` (key `Battle`) runs on top of the paused map: `startWildEncounter` → `resolveTurn`
  each turn → `finishBattle`, then it resumes the map. If you lose, it starts the map of your last
  Reviver instead, next to the Reviver. Catching is the Cage action inside the battle (the cage
  grows as it flies, then wobbles).
- What the screen says (menus, battle text, sprite sizes) is in `src/logic/battleUi.ts`, with tests.
- Keys: arrows/WASD pick, Enter/Space choose or skip text, Esc goes back, **F** toggles 2x speed.
- Test-only seed: `?seed=123` makes the dice repeat (map steps and battles). `tests/smoke/battle.spec.ts` uses it.
- Placeholder art: a rounded vector body in the biome's element color, sized by
  `battleSpriteSize(scale)` = `clamp(72·√scale, 56, 240)` px; Big Monsters are 1.25x with a star.

## How to add a monster
No code change needed (ADR 0003). Schemas: `src/data/schema.ts`; cross-checks: `src/data/validate.ts`.
1. Write it in the design docs first (`04-Characters/`), with the designer's OK.
2. Add one entry to `src/data/monsters.json`. Moves must exist in `moves.json` and the ability in
   `abilities.json`. A wild first form gets a `spawnWeight` (weights, not percentages; the biome
   rescales). An evolution gets `spawnWeight: null`, and both forms must point at each other
   (`evolvesTo` / `evolvesFrom`). Base stats follow the rule in `02-Gameplay/Balance.md`.
3. `npm run validate:data -- --list` (prints the monster table), then `npm test`. The unit test that
   expects 30 monsters and 3 per biome will need its numbers updated; that's on purpose.
4. Art: add `src/assets/sprites/monsters/<id>.svg` (see "Vector sprites (M8)"). Until then the game
   draws a placeholder from the monster's `art` look data.

## Commits, PRs and merging
- Branch per task; parallel sessions use worktrees beside the clone (`..\MonsterGame-<name>`).
- The pre-commit hook checks spelling, blocks `.env` files and anything that looks like a key, and
  validates data files when they change.
- Draft PR → `ci:local` → mark ready once → push once. CI is one job and skips drafts and docs-only changes.
- Merge only with `node scripts/merge-if-green.mjs <pr>` (ADR 0007).

## Team, Bag, Monster Book and evolving (M5)
- **M** on any map (or the "M: Menu" button) pauses the map and opens `Menu` (`src/scenes/MenuScene.ts`):
  Team and Backpack (`Team`), `Bag`, Monster Book (`Book`), Save. Each screen gets `{ map }` (the paused
  map's scene key); Esc goes back to the menu, and closing the menu resumes the map.
- The rules behind the screens are in `src/logic/collection.ts` (swapping, backpack sorting, the Book's
  entries and counters, evolving, which item can go to which monster), with tests.
- Menu screens use `ListMenu` and `bindMenuKeys` from `src/ui/listMenu.ts`. Keys bound with `onKey`
  ignore the first 150 ms after a screen opens, because the key that opened the screen is otherwise
  handled again by the new screen in the same frame. The map does the same after it resumes.
- Monsters are drawn by `drawMonster` in `src/ui/monsterArt.ts`, shared by every screen.
- **Evolving:** every monster (team or backpack) at or past its evolve level runs the `Evolve` scene
  (`src/scenes/EvolveScene.ts`): after a battle (BattleScene), and on the map (`MapScene.evolveIfReady`,
  checked every half second while you walk) for monsters that grew in the pen or were caught past their
  level (Round 93). The cutscene: "X is evolving!", light rays, sparkles, a white flash, the new form.
- In battle, **Bag** opens a target picker: pick the item, then who gets it.
- Dev builds only: **L** on a map levels the team up to the next evolve level and evolves it (to
  reach evolving fast in a play-test).

## Shop and map parts (M6)
- Walking into a shop tile opens `Shop` (`src/scenes/ShopScene.ts`) on top of the paused map. Rows
  come from `shopRows` in `src/logic/shop.ts`: every item in `items.json` except the map part, then a
  "Map Part: <biome>" row per locked biome. ←→ changes how many, Enter asks "Buy …?", Enter again buys.
- Buying a map part opens the biome at once (`buyMapPart`); leaving the shop restarts the map where
  the player stands so the gate shows open.
- The map HUD shows gems and cages; the Avatar arena gate says "Monsters caught: X / 15".

## Teleporting, Avatar and the ending (M6b)
- **Teleport** (`src/scenes/TeleportScene.ts`, from the M menu): rows come from `teleportChoices` and
  `pinsInBag` in `src/logic/world.ts`; placing and picking up use `placePin`/`removePin`. Going
  somewhere stops the paused map and starts the target map with `{ at, arrive }` (`arrive` is the
  message shown with a sparkle). Shops land beside the `$` tile. Pins are drawn by `drawPin` in `mapArt.ts`.
- **Avatar:** MapScene asks `arenaGate` (`src/logic/ending.ts`) and fires `WILD_ENCOUNTER` with
  `boss: true`; BattleScene then uses `startAvatarBattle`, the `avatar` song and its own arena
  background. A first win (`playsEnding`) stops the map and starts `Ending`; a rematch returns to the map.
- **Ending** (`src/scenes/EndingScene.ts`): story lines, credits and the last words come from
  `src/data/ending.json` (Zod schema `ending` in `schema.ts`); "Your adventure" is `adventureLines`.
  Enter skips a line or speeds up the credits; the last Enter starts Ansonville beside the arena gate.
- Smoke test `tests/smoke/endgame.spec.ts` loads a late-game save (it reads the JSON with `fs`,
  because Playwright's Node can't import JSON without an import attribute).

## Papai, the game expert (ADR 0008)
- Papai answers from `src/data/guide.json`: `tips` (first-time), `topics` (questions and answers, with
  what each `covers`) and `goals` ("What should I do next?", first match wins). Conditions are in
  `src/logic/guide.ts`. Players open him at his spot in Ansonville or with M → Ask Papai (`PapaiScene`).
- `tests/unit/data/guideCoverage.test.ts` fails when a screen, key or item has no topic. Fix it in
  `guide.json`. The `gameplay-expert` skill keeps the answers true when features change.

## Save files
- **Three slots (Round 108):** `src/state/slots.ts`. Slot 1 is the old key `magic-and-monsters.save`, slots 2 and 3 add `.2` and `.3`; `<key>.info` holds each game's name, lasting id and last-played time. `GamesScene` picks, renames, replaces and brings back games. `begin()` puts any new or loaded game in an empty slot, or asks which to replace.
- **Saves folder (Round 108):** put `SAVE_FOLDER=../MonsterGame-saves` in `.env.local` and restart `npm run dev`. The dev server (`tools/saveFolder.ts`) then writes the newest copy of each game as `<name> (<id>).json`, which Load save file can open, and up to 10 older copies per game, at most one an hour, in `older/`. Games in the folder but not in the browser show up under **Bring back a game** on the title screen. It is off in builds, with `?test`, and in worktrees without `.env.local`. Keep it off for test servers, so they never write to the designer's folder.
- The game autosaves to localStorage (`src/state/game.ts`). That save is **per browser and per address**:
  `npm run dev` (localhost:5173) and `npm run preview` (localhost:4173) keep separate saves.
- Backup: M menu → **Save to file** downloads the save as JSON; Title → **Load save file** loads one
  (`src/state/saveFile.ts` and `Title.ts`, using `serialize`/`deserialize` from `src/logic/save.ts`).

## Vector sprites (M8)
- **One SVG per monster**, named by its id: `src/assets/sprites/monsters/<id>.svg`. Dropping a file in
  adds the sprite; no code change (ADR 0003). A monster without a file is drawn from its `art` look
  data (`drawPlaceholder` in `src/ui/monsterArt.ts`), so nothing is ever missing.
- **Characters:** `src/assets/sprites/characters/`: `player` and `papai` (full size, Ask Papai),
  `player-map` and `papai-map` (32x40, one map tile wide). The player also has `player-map-up` and `player-map-side` (facing right; mirrored for left), each with `-walk1` and `-walk2` (`faceLook` in MapScene).
- **Drawing rules:** a `viewBox` (monsters `0 0 100 100`; the monster fills the square box that
  "N x Dumble" scales), `xmlns`, no scripts, images or links to other files (filters like
  `url(#glow)` must be defined in the same file). Monsters **face left** (or the front); the
  player's side in battle mirrors them. Dark outlines, round line caps, flat colors, as in
  `06-Art-and-Audio/Art-Mockups.html`.
- **How they load:** `src/ui/sprites.ts` finds the files with Vite's `import.meta.glob` (as text),
  and Boot rasterizes each monster at 64, 128 and 256 px (`SPRITE_TIERS`) with smooth filtering;
  `drawMonster` picks the nearest size at least as big as the drawing. File-name and SVG rules are
  in `src/ui/spriteManifest.ts` (no Phaser), tested by `tests/unit/ui/sprites.test.ts`, which also
  fails if one of the 15 base monsters, the player or Papai loses its sprite.
- **See them all:** `npm run dev`, then open `/tools/sprite-gallery.html`; pink cards have no sprite yet.
- **The designer's drawings** can replace a file later (traced to SVG, same name).

## Items, map art and audio (M8)
- **Items:** `src/assets/sprites/items/<item id>.svg` (plus `gem.svg`). `ItemPicture` (`src/ui/itemArt.ts`) shows the highlighted item in the Shop and Bag; the battle cage throw uses `cage.svg`.
- **Map art:** `src/assets/sprites/tiles/`: `shop`, `reviver`, `gate-<biome>-open`, `gate-<biome>-locked`, `tree-<area>`, `tree-<area>-2` and `tree-<area>-3` (`ansonville` or a biome id; 40x48, standing on the bottom edge). `drawMapArt` (`src/ui/mapArt.ts`) places them; MapScene keeps its old shapes for anything without a file. All sprite groups load in Boot (`queueSprites`) and are drawn with `addSprite(scene, group, id, x, y, size)`.
- **Audio:** songs and sound effects are notes in `src/data/audio.json` (schema `audioFile` in `schema.ts`; note rules in `src/logic/music.ts`). `src/ui/audio.ts` plays them: `playMusic(areaId)` (MapScene and BattleScene; the same song keeps playing), `playSfx(id)`, and the Sound setting (`cycleVolume`, saved under `magic-and-monsters.sound`). Sound starts after the first key press or click (browser rule). `playMusic('avatar')` is ready for the Avatar battle.
- **Licenses:** `06-Art-and-Audio/Audio-Credits.md`. Everything today is original.
- **The designer's drawings:** `06-Art-and-Audio/Designer-Drawings-How-To.md`.

## Visible wild monsters (designer, Round 62)

- **Outbreaks (Round 101):** `src/logic/outbreak.ts`; `HIDEOUT_SPOT` and `GameMap.hideout` in `src/data/maps/index.ts` (solid decor `hideout-<biome>`, sprites in `tiles/`). MapScene `maybeOutbreak` rolls on entering, brings them out with `WildWalkers.drop(spawn, door, { radius, emergeFrom })`, and shows the banner with `showBanner` (shared with the Round 96 egg alert); the test hook reports `outbreak`.
- **Trading post and traps (Round 102):** items with effect kinds `trap` and `bait` (items.json); `shopRows(content, state, stock)` splits the shop from the trading post (tile `X`, `TRADING_SPOT`); rules in `src/logic/traps.ts` (`setTrap`, `trapStatus`, `collectTrap`); `GameState.traps` (save v4). `TrapScene` (key T) sets one; `MapScene.checkTrap` collects it on stepping; `src/ui/traps.ts` draws them. Overlays leave the map a line in the registry (`MAP_MESSAGE`). Villagers: `src/logic/villagers.ts` (stops and routes) and `src/ui/villagers.ts`.
- **Dodge (Round 103):** action `{ kind: 'dodge' }` sets `Combatant.dodging` for the turn; `useMove` checks it before `missReason` (`miss` reason `dodged`, or `dodgeFailed` for `alwaysHits` moves and unlucky Big monsters). `resolveTurn` may make the enemy dodge instead of moving (`rules.dodge.enemyChance`). Battle tests set `enemyChance` to 0 so scripted dice test one rule at a time.
- **Cyborg tubes (Round 100):** `spawnTable` leaves cyborgs out; `tubeTable` (the Factory's monsters) feeds `rollTubeSpawn`; `hasNaturalSpawns` is false for the Factory (no natural walkers, no surprises). `GameMap.tubes` (paths in tile units, `drop` tile) and `tubeHub`: Ansonville's six are written by hand in `src/data/maps/index.ts`; the Factory's come from `tubesOverPatches`. MapScene `startTubes` draws them (`src/ui/tubes.ts`: `drawTubes`, `slideDown`) and times drops; `WildWalkers.drop` lands one on the nearest free grass tile. Sound `tube`.
- **Schools (Round 98):** `src/logic/school.ts` (`hasSchool`: every biome without `cyborgs`; `becomeMaster`, `masterBoost`, `schoolText`). Maps get an `S` tile at `SCHOOL_SPOT` in every town but the Factory's (`withSchool` in `src/data/maps/index.ts`; sprite `tiles/school.svg`). `GameState.masters` (save v3) goes into `startBattle(..., masters)`; `useMove` multiplies damage by `masterBoost`. MapScene `atSchool(pay)`.
- **Rare spawn alerts (Round 96):** `src/logic/rareSpawn.ts` (`isRareSpawn`: the first form of an `extra` family, i.e. the dragon eggs and their cyborgs; Big Monsters aren't announced; `directionWords`, `rareSpawnBanner`). `WildWalkers` adds a bouncing gold star and calls `onRare`; `MapScene.announceRare` shows the banner (`rareBanner` in the test hook) and plays the `rare` sound.
- On biome maps, 5 wild monsters wander on encounter ground (`WildWalkers` in `src/ui/wildWalkers.ts`; rules and numbers in `src/logic/wildWalkers.ts`). Walking into one sends `WILD_ENCOUNTER` with its `spawn`, and `startWildEncounter(..., seen)` battles exactly that monster. A new one appears a few seconds later.
- Big Monsters are 1.5x bigger on the map, with no star (his choice). Map size: `mapSpriteSize` (`clamp(26·√N, 22, 64)` px).
- Some hidden surprises stay: `SURPRISE_ENCOUNTER_RATE` (4% a step after 5 safe steps) replaces the old rate on maps with walkers.
- The test hook's map state has `wild: [{ species, big, tile }]`.

## Map decor (Round 65)
- A map can list `decor` in `src/data/maps/index.ts`: `{ sprite, x, y, w, h }` in tiles, drawn from `src/assets/sprites/tiles/<sprite>.svg` by `drawMapArt`. Big pictures stand on their tiles and grow 1.5x upward; `coconut` is drawn small on the ground. Put blocker tiles (`T`) under anything the player shouldn't walk through; they get no small tree of their own.
- Biome maps are 38x17 (Round 65); the Beach has its own rows (`BEACH_ROWS`) for its two big palms.

## Battle effects, water and the arena (2026-11-23)
- `src/ui/battleFx.ts`: `hitEffect` (by element), `statusEffect`, `healEffect`, `cageTrail`, `caughtBurst`, `breakFreePuff`. BattleScene calls them from `showFor` and `throwCage`; the hit burst uses the element of the attacker's last move.
- Water: `drawWater` in `src/ui/mapArt.ts` draws over `~` tiles (waves; lava in the Volcano, quicksand in the Desert).
- Arena: `drawMapArt` puts `arena-sealed` or `arena-open` over all `a`/`A` tiles; MapScene passes whether the Avatar gate is open.

## Sharp rendering (2026-11-23)
- The world is still laid out in 960x640 (`GAME_WIDTH`, `GAME_HEIGHT`). The canvas is `RENDER_SCALE` (1 or 2) times bigger and every scene's camera zooms by it from the top-left (`src/ui/display.ts`, hooked on each scene's CREATE). Text gets `setResolution(RENDER_SCALE)` automatically.
- Don't use `camera.startFollow`/`setBounds`: Phaser's follow assumes a middle-origin camera. MapScene scrolls with `cameraScrollFor` (`src/ui/displayMath.ts`).
- `?test` keeps `RENDER_SCALE` 1 (headless WebGL is slow at 2x).
- More in `battleFx.ts` (2026-11-23): `floatingNumber`, `knockBack`, `dodge` (with a blocked mode), `faintPuff`, `victory`, `defeat`, `runAway`. BattleScene plays the ending one at the start of `finish()`.
- **Scenery (2026-12-11):** `src/ui/sceneryStyle.ts` (plain data: `sceneryFor(biomeId)` gives sky colors, skyline, weather; `weatherLook`, `mixColor`) and `src/ui/scenery.ts` (`drawBattleBackdrop`, `startWeather` (an update loop that wraps particles; `fixed` for the map camera), `idleBob`, `footPuff`, `TITLE_PARADE`). BattleScene draws the backdrop in `drawBackground` and bobs both monsters; MapScene starts the weather (depth 10, under the HUD at 20) and puffs on each step. New sounds in `audio.json`: `hit`, `whoosh`, `miss`, `faint`, `heal`, `buy`, `reviver`.
- Big decor that blocks (Rounds 72–75): list it in a map's `decor` and pass the rows through `withBigDecor(rows, decor)`, which puts blocker tiles under it and checks the spot is plain ground.
- Decor options (Round 79): `scale` (size per block), `flip`, `flat` (drawn under monsters, like a pond) and `alt` (another picture it switches to now and then: the watering-hole animals lifting their heads). Coconut-style decor that shouldn't block goes in the decor list but not through `withBigDecor`.

## The Factory, cyborgs and the conveyor belt (Round 92)
- **Cyborgs are made, not written.** `validateContent` (`src/data/validate.ts`) calls `withCyborgs` (`src/data/cyborgs.ts`) after the schema check: for the one biome with `cyborgs: { move }` in `biomes.json` (the Factory), every monster gets a `cyborg-<id>` twin with `cyborgOf`, its weakest move swapped for `move`, and its evolutions remapped. A new monster gets its cyborg with no extra work. Never put `cyborgOf` in `monsters.json` (validation fails).
- **Rules:** cyborgs spawn in the Factory and in Ansonville's mixed pool like any first form; `gateMonsters` and `gateProgress` skip them (designer: not needed for Avatar); `startingBiomes` (`src/logic/game.ts`) hides the Factory at New Game; `canSwim` uses the original's biome. Catching one adds the biome's `cyborgs.catchGems` (10) on top of the catch gems (`cyborgPrize` in `src/logic/encounter.ts`, Round 95).
- **Look:** `drawMonster` draws the original's sprite, then a steel-filled copy cropped to the back half and a dark seam (`cyborgParts` in `src/ui/monsterArt.ts`).
- **Map:** `biome('factory', ...)` with `FACTORY_DECOR` (big factories, a spinning gear: `spin` decor). Its "water" is oil (`drawWater`). Ansonville's gate `6` is in the bottom wall; `zoneReach: { factory: 6 }` keeps its area a small chunk (`zoneAt`).
- **Conveyor belt:** tiles `> < v ^` are TileKind `belt` (walkable). `beltStep` (`src/world/grid.ts`) says where the belt carries you when no key is held; `MapScene.update` steps you that way (`BELT_STEP_MS`, no walking hop). `drawBelts` in `src/ui/mapArt.ts` draws the rails and sliding arrows.

## Dragons (Round 94)
- Plain data in `monsters.json` (trait `dragon`, `extra: true`) and `moves.json` (`dragon-heal`, six breaths, `tail-slash`); sprites in `src/assets/sprites/monsters/<kind>-dragon-egg|hatchling|dragon.svg`.
- `extra: true` keeps a monster out of the Avatar gate: `countsForGate` (`src/data/schema.ts`) is the one rule both `gateMonsters` and `gateProgress` use (it also skips cyborgs).
- Very rare first forms (spawn weight under `BALANCE.MIXED_RARE_WEIGHT`, 2.5) get weight ÷ 2.5 in Ansonville's mixed pool instead of 1, so eggs stay rare there too.
- Eggs can't attack: a battle against a wild egg ends by catching it or running. The "every battle ends" test leaves out monsters with no attack.

## Map ground (Round 106)

`drawGround` (`src/ui/groundArt.ts`) paints a map's whole ground once into one picture when the map opens.

- Colors come from the map's palette; the small details, tufts and wall style of each place are in `LOOKS`.
- `outlines` (`src/ui/blobs.ts`, unit-tested) finds the edge around each group of tiles; the painter then wobbles and rounds it. The Factory keeps straight edges.
- `spotRandom` picks everything that looks random from the tile's position, so a map always looks the same.
- It is only a picture. Which tiles you can walk on still comes from the map file.

## Attack animations and icons (Round 105)
- `src/data/attackFx.json`: one recipe per move (`motion`, `travel`, `prop`, `impact`) and one wind-up per monster (`windup`, `prop`). Allowed words are in `src/data/attackFx.ts`; `prop` is a file in `src/assets/sprites/fx/`. Cyborgs use their original's wind-up.
- **A new move or monster needs a recipe that no other one has**; `tests/unit/data/attackFx.test.ts` fails and names what is missing or the same. Until then the game plays a plain lunge.
- `src/ui/attackFx.ts` plays them. `playAttack` returns how many ms until the hit lands, and BattleScene shows the HP drop then (`whenItLands`; skipping ahead lands it at once). Every body motion goes through `perform`, and `settle` puts the monster back on its spot, so a cut-off motion never leaves it crooked. The same file has `floatUp`, `shellDome`, `levelUpBurst`, `itemDrop`, `openCurtains` and `mapCheer`.
- `src/ui/icons.ts`: icons for battle choices, HP bar badges and list rows (`ListMenu`'s `icon` option). Files are in `src/assets/sprites/ui/`. `src/ui/habitat.ts` draws the Monster Book's card.
