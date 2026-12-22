# Handoff: Magic and Monsters

**Read this first in any new session**, then `CLAUDE.md` §0 (house rules), the top of `STATUS.md`,
and `09-Production/Development-Plan.md`. Whoever orchestrates keeps this file current: update
**State**, **Next**, and **Waiting on** whenever something lands.

## Context
- **Magic and Monsters** is a monster-catching browser game **designed by a 10-year-old**, with his parent (the owner, GitHub `emccr-hr`) helping. Separate from the owner's Pulse work.
- Goal: a **simple, fun** game that matches his vision. He drives themes and choices. We suggest numbers and engineering, and ask when it matters.
- His exact words: `00-Raw-Input/Kid-Description.md` (61 rounds; voice-typing slips are noted under each round).
- Repo: https://github.com/emccr-hr/MonsterGame (public, `main`). It may later move to another account the owner controls.

## State (2026-12-22)
- **Round 105 visuals (PR #78):** `src/data/attackFx.json` has one recipe per move and one wind-up per monster, played by `src/ui/attackFx.ts`. **A new move or monster needs its own recipe** or a unit test fails. Icons are in `src/ui/icons.ts`. `maxTextures: 1` in `src/main.ts` stops tilted pictures losing chunks: keep it. How-to: developer guide "Attack animations and icons".
- **Rounds 100-104 (PRs #73-#77):** cyborg tubes, outbreaks, Dodge, trading post with traps and bait, villagers. Details in `09-Production/Decisions-Log.md`. Saves are version 4. **Scenery, weather and sounds (PR #72):** `src/ui/scenery.ts`.
- **The Browser pane's save was wiped again** when the app quit (found 2026-12-22) and restored from a December 14 backup in `Documents/MonsterGame-saves`. Back up before updating the game, and remind the family to use M → Save to file.
- **Rounds 96–99 (PRs #66–#69):** dragon egg banner (`src/logic/rareSpawn.ts`); ride grown dragons sitting down (`rideable`, `MapScene.drawRider`), Dragon Heal 20%; **Schools** (`src/logic/school.ts`, `GameState.masters`, save v3, `S` tile); **Tombstone → Grim Reaper** with Grave Power (`fallenAllyBoost`). 177 monsters, the gate needs 35.
- **Play here, build elsewhere:** Anson plays at localhost:5173, which serves `C:/Users/em135710/Documents/MonsterGame` (keep it on `main`). Do feature work in a separate git worktree, or edits reload or break his game. The Browser pane's storage was wiped once when the app quit (2026-12-05), so his save was restored from `Downloads/magic-and-monsters-save-2026-11-22.json`; remind the family to use M → Save to file. `merge-if-green` (`--delete-branch`) can remove the worktree of the merged branch.
- **Rounds 92–95 (PRs #60–#64):** **evolving on its own** (`MapScene.evolveIfReady` checks every 0.5 s; team and backpack; new Evolve cutscene). **The Factory** (6th biome, `cyborgs` on the biome: a `cyborg-<id>` of every monster is derived in `validateContent`, weakest move → Metal Claw; town **Gear Town**; conveyor belt tiles in Ansonville lead to its gate; cyborgs and the `extra` dragons don't count for the gate, `countsForGate`). **Dragons** in every place (egg → hatchling 5 → dragon 30, very rare, Dragon Heal). Catching a cyborg pays +10 gems (`cyborgPrize`). 173 monsters, the gate needs 34. Playwright Chromium 1255 is installed on the laptop.
- **Riding and the pen (PR #58, Rounds 88–89):** `src/logic/riding.ts` (`startRide`, `stopRide`, `stepMs`, `canCrossWater`; `state.riding` is a uid) and `src/logic/pen.ts` (`putInPen`, `takeFromPen`, `penTick`; `state.pen`), numbers in `rules.ride` and `rules.pen`. MapScene draws the rider and the pen monsters (`GameMap.pen`, tile `P` = `pen`); `PenScene` is the pen screen; `src/state/penClock.ts` ticks once a real minute. **Saves are version 2** (MIGRATIONS[1] adds `riding: null, pen: []`).
- **Biome towns merged (PR #56, Round 90; Round 91 renamed Water City to Aquatown).**
- **Rounds 85–89 (PR #55):** Earth Snail → World Snail; **Shell** is a new move rule (`shell` effect, `shelled` on the combatant in `src/logic/battle.ts`: the next attack on it does nothing, then it opens); Damp Moss = never Burned. 69 monsters, 34 wild for the Avatar gate. Beach lounge decor. **Recorded, not built:** riding (Round 88: starred Big monsters only, from the Team screen, faster; Big Beach monsters can swim) and a monster pen in Ansonville (Round 89: 5 monsters, XP over real time while the game is open, about battle speed). Their choices are in Kid-Description.md and Decisions-Log.md.
- **Rounds 78–84 (PR #54):** biome maps 56x27 (`BIOME_ROWS`); decor animations `alt`, `swing`, `shuttle`, `jump`; Ansonville is `zoned` (`zoneAt`, `paletteAt`); the Beach's right side is ocean (`withOcean`).
- **Round 90 (PR #56, merged):** a town at the top of every biome (8 rows, maps 56x35, `biome()` builds town + ocean + blocking decor, `GameMap.town`); the Shop and Reviver move there.
- **M6b merged (PR #48):** M → **Teleport** (`TeleportScene`, from level 50: place a pin where you stand, every open shop, placed pins; X/Delete picks a pin up; pins drawn on the map). Walking into the **open arena gate** starts Avatar's battle (`arenaGate` in `src/logic/ending.ts`, `boss: true` on `WILD_ENCOUNTER`, `avatar` song). The first win plays `Ending` (story, credits from `src/data/ending.json`, "Your adventure" numbers), then back in Ansonville beside the arena; `avatarBeaten` saved; Papai suggests Big Monsters and the Monster Book. Rematches allowed (no credits again), no XP/gems for Avatar (Open-Questions 39). Smoke test `tests/smoke/endgame.spec.ts` loads a late-game save. How-to: developer guide "Teleporting, Avatar and the ending (M6b)".
- **M5 merged (PR #19):** **M** (or the "M: Menu" button) opens Team and Backpack (pick up and swap, Tab sorts), Bag (target picker, also in battle), Monster Book (seen/caught/Big, "Wild monsters caught: X / 15"), Ask Papai, Save. Monsters evolve right after the battle where they reach their level (`Evolve` scene). Rules in `src/logic/collection.ts`; list widget `src/ui/listMenu.ts`. Dev builds: **L** levels the team to its evolve level. How-to: developer guide "Team, Bag, Monster Book and evolving (M5)".
- **M6a merged (PR #20):** shop (`ShopScene`, `src/logic/shop.ts`): cages, potions, snacks, pins, and one map part per locked biome (buying opens the gate at once). Gems and cages on the map HUD; arena gate shows "Monsters caught: X / 15". M6b is built (PR #48).
- **Papai is the game expert (PR #21, ADR 0008):** Ask Papai at his spot or from the menu; "What should I do next?" from the game state plus 20 scripted answers in `src/data/guide.json` (`topics`, `goals`); `tests/unit/data/guideCoverage.test.ts` fails when a screen, key or item has no answer; dev-side `gameplay-expert` skill keeps it current.
- **Rounds 72–77 (PRs #50–#52):** big scenery per biome (`withBigDecor` in `src/data/maps`), Flame Cat → Lava Tiger (67 monsters, 33 wild for the gate), catching pays gems and XP, and the map HUD shows "Arena: caught/needed". M6b (teleport, Avatar battle, ending) merged in PR #48.
- **Battle animations (PR #46):** numbers, wind-up, knock-back, dodge/block, faint, Victory, Defeated, run-away in `battleFx.ts`; battle lists with long rows use two wide columns. The Defeated banner and run-away were not seen in a test yet.
- **Sharp rendering (PR #44):** canvas at `RENDER_SCALE` (1 or 2) with every camera zoomed from the top-left (`src/ui/display.ts`); don't use `startFollow`/`setBounds` (MapScene uses `cameraScrollFor`); `?test` stays 1x. The Monster Book scrolls (6 rows).
- **Effects, water, arena art (PR #42):** `src/ui/battleFx.ts` (move shots and element bursts, status and heal effects, cage trail, caught burst, break-free puff); `drawWater` in `mapArt.ts` (waves, lava, quicksand); arena art `arena-sealed`/`arena-open` over the arena tiles. Ansonville has grassy spots where any first form can appear (PR #40, Round 71).
- **Rounds 68–69 (PRs #35, #37):** Blizzard Boy → Rock Crystal (Deep Freeze, a new ability rule `freezeChanceBonus`; "Iceman" renamed, Flags N3) and ten Claude-made families with new abilities that reuse existing rules. **65 monsters, 32 wild for the Avatar gate**: the designer says that is not too many (Round 70). Battle text names the real ability (`abilityName` in `battleUi.ts`). Stacked PRs: merging the base deletes its branch and GitHub closes the stacked PR (#36 → reopened as #37), so retarget to `main` before merging the base.
- **Designer rounds 64–67 (PR #33):** 43 monsters (21 wild for the Avatar gate; the Beach, Desert and Volcano have 5 wild each, weights 140). New: Mr. Toothache → Megalodon (Round 64, his design; Megalodon's look proposed), Crystalump → Crystower, Lanternpuff → Blazelantern, Sandcastlet → Sandfortress, Tumbleball → Dustwhirl, Lavamug → Lavakettle (Claude-made at his request; his OK on the looks is still welcome). Biome maps are 38x17 with 8 grass patches; the Beach has big palms and coconuts (`decor` on maps).
- **Visible wild monsters (PR #31, designer Round 62):** 5 wander on encounter ground in each biome (`src/ui/wildWalkers.ts`, rules in `src/logic/wildWalkers.ts`); walking into one battles exactly it (`startWildEncounter(..., seen)`); Big ones are 1.5x bigger, no star; hidden surprises stay at 4% a step (`SURPRISE_ENCOUNTER_RATE`). Test hook: `wild` on map state.
- **M8 round 2 (PR #28):** item pictures in `src/assets/sprites/items/` (Shop, Bag, battle cage throw); map art in `tiles/` (Shop, Reviver, open and locked gates, a tree per area) placed by `src/ui/mapArt.ts`. **Audio:** original songs and sound effects as notes in `src/data/audio.json`, played by `src/ui/audio.ts` (`playMusic(areaId)`, `playSfx(id)`; `playMusic('avatar')` is ready for the Avatar battle); M menu → Sound: Off/Low/Medium/High; licenses in `06-Art-and-Audio/Audio-Credits.md` (all original). Designer drawings → sprites: `06-Art-and-Audio/Designer-Drawings-How-To.md`.
- **Vector art, first version (M8, PR #26, owner approved all 31 sprites):** one SVG per monster in `src/assets/sprites/monsters/<id>.svg` (player and Papai in `characters/`), found by file name, rasterized in Boot; `drawMonster` uses the sprite or falls back to the look data. Battle, Team, Book, Evolve, Ask Papai, and the map (player, Papai). Dev page `/tools/sprite-gallery.html`. How-to: developer guide "Vector sprites (M8)".
- **A look per monster (PR #22):** `art: { body, accent, markings }` in `monsters.json`, drawn by `src/ui/monsterArt.ts` everywhere; brighter Desert/Snowy/Volcano map colors. Owner decisions of 2026-11-22 recorded (PR #18).
- **M4 Catching and battles merged (PR #15):** `WILD_ENCOUNTER` → `src/scenes/encounterFlow.ts` pauses the map and runs `Battle` (`src/scenes/BattleScene.ts`), which resumes the map after. The first catch is cage-only. The cage throw is animated inside the battle (no separate catch scene). F = 2x speed. Losing wakes you beside your last Reviver; Revivers heal for free. The game in play is the M2 `GameState` in `src/state/game.ts` (world state folded in), saved to localStorage; Title **Continue** works. Menu and text rules are in `src/logic/battleUi.ts`. Test-only `?seed=`. How-to: developer guide "Catching and battles (M4)".
- **M2 Core rules merged (PR #13):** every rule in `src/logic/` with unit tests; `encounter.ts` is the glue the M4 scenes call (`startWildEncounter`, `finishBattle`).
- **Design complete. M0 Foundation merged (PR #3):** Phaser 4.2.1 + Vite 8 + TypeScript 6.0 skeleton that boots to a Title screen (New Game / Continue), seeded RNG (`src/logic/rng.ts`), `window.__TEST__` hook, ESLint/`tsc`/spelling/data checks, `npm run ci:local` (`--full` adds 3 Playwright smoke tests), pre-commit hook, one-job `ci.yml`. How-to: `docs/developer-guide.md`.
- **M1 Content as data merged (PR #7):** all content in `src/data/*.json` (31 monsters incl. Avatar, 45 moves, 10 abilities, 5 biomes, 5 items, `rules.json`, `guide.json`), Zod schemas in `schema.ts`, cross-checks in `validate.ts`, loaded for the game by `src/data/index.ts`. Proposed numbers (base stats, power tiers, effect amounts) in `02-Gameplay/Balance.md`.
- **M3 World merged (PR #9):** New Game → pick a biome → Ansonville hub (36x22 grid) with shop, Reviver and guide spots ("coming soon"), 5 biome gates (locked ones say "Map part needed") and the locked Avatar arena; 5 one-screen biome maps; arrow keys/WASD grid movement, camera, gate transitions. Maps are **character grids in `src/data/maps/index.ts`, not Tiled** (Decisions-Log). Step encounters on grass/sand/snow/ash fire `WILD_ENCOUNTER` on `game.events` (`src/scenes/events.ts`, payload `{ biomeId, sceneKey, tile }`) and show "A wild monster appears!"; the roll is `stepOnEncounterGround` in `src/logic/encounterRate.ts`. Scene keys: `Title`, `PickBiome`, `Ansonville`, `Forest`, `Beach`, `Desert`, `Snowy`, `Volcano` (one `MapScene` class). Minimal world state in `src/state/world.ts` (`openBiomes`, position, tips seen; `openBiome()` for M6) (folded into the game state in M4). Dev builds: **U** opens every gate. How-to: `docs/developer-guide.md` "The world (M3)".
- **Playable now (`npm run dev`):** New Game → pick a biome → catch your first monster → battle for XP and gems → M menu (team, bag, Monster Book, Ask Papai) → evolve (or press L in dev) → buy cages, potions or a map part at the shop → walk through the newly opened gate → heal at the Reviver → reload and Continue. Also: teleport from level 50, beat Avatar, see the credits, keep playing.
- **Art direction (PRs #10, #11):** **vector** placeholder art (not pixel); chosen palette (playful primaries, a theme per area) and approved looks for Ansonville, gates, arena, shop, Reviver and items; "N x Dumble" scales every dimension, battle sprites compressed (`clamp(72*sqrt(N), 56, 240)` px, OK'd 2026-11-22). Player (working look): a boy with shoulder-length blonde hair, light skin, blue eyes. Guide: **Papai**, a bald man with a dark mustache who explains the game when needed and points to quests and goals. All in `06-Art-and-Audio/Art-Mockups.html` and Art-Direction.md. PR #11 (round 2) is merged.
- **Owner's direction (2026-11-21):** get through M1–M4 as fast and efficiently as possible; fun and polish can wait. Build the simplest option where a design question is open, and ask the designer in parallel.
- **Laptop memory is tight** (it ran out once with Firefox open). Keep parallel sessions to what fits.
- **Merging:** owner's standing rule (ADR 0007, PR #2): merge only with `node scripts/merge-if-green.mjs <pr>` (`--docs-only` for docs PRs).
- TypeScript stays on 6.0 until typescript-eslint supports 7. Smoke tests run one at a time (parallel headless WebGL stalled on the laptop).
- Planning docs: `09-Production/Development-Plan.md` (milestones M0–M9), `docs/ci-standards.md`, ADRs 0001–0008, `01-Vision/Genre-Research.md`, filled-in Controls, UI, Tech, Audio and Characters docs.
- Skills: `design-buddy` (talking with the designer), `gameplay-expert` (rules and Papai's answers).

## Next
0. **Play-test the Factory, cyborgs, the conveyor belt, dragons and the evolve cutscene** with the designer. Ask him about dragon abilities (Open-Questions 43).
0. **Play-test with the designer:** the snails and Shell, the biome towns, riding and the pen (Rounds 85–91).
1. **Play-test M5/M6 with the designer** (catch, battle, evolve, shop, map part, Ask Papai) and capture his reactions as a new raw-input round (`00-Raw-Input/`, append only). Ask him (design-buddy) whether evolving should ask "Grow now?" and about Papai's personality (Open-Questions 38).
2. **Endgame follow-ups (M6b is built):** owner picks the names for the credits (`src/data/ending.json`, Open-Questions 40); ask the designer whether Avatar rematches are OK and whether beating it should give a prize (Open-Questions 39); play-test the endgame with him.
3. **M6c world polish (owner feedback):** bigger maps or more sections per biome, and a bigger Ansonville (Development-Plan M6c).
4. **M8 next:** ground tiles and the arena, the HUD icons, more sound effects (hit, buy, heal). Play the music for the designer: each biome's feel is his choice (Audio-Direction.md), and songs are easy to rewrite in `audio.json`.
5. **Saves:** autosave plus Continue, and a backup file (M menu → Save to file; Title → Load save file). Saves are per browser and per address (5173 dev vs 4173 preview). Tell the family to save a file now and then.
6. **Backlog:** dedicated catching scene (Development-Plan "Backlog", owner may want it).
7. Every feature PR: update Papai with the `gameplay-expert` skill (the coverage test will fail otherwise).

## Orchestrator's job (lighter version of Pulse's)
1. Start **one or two** focused work sessions at a time, each with a brief: files, exit criteria, "read HANDOFF.md first", worktree at `..\MonsterGame-<name>`.
2. **Verify, don't trust:** check the PR, run `npm run ci:local`, and look at the change before telling the owner it's done.
3. **Merging (standing rule, ADR 0007):** merge any PR whose CI is green with `node scripts/merge-if-green.mjs <pr>`. Docs-only PRs (no CI): review, then `--docs-only`. Never `gh pr merge` directly. Ask the owner about anything unusual (a red check you think is a flake, a security-sensitive change).
4. **PRs don't edit `STATUS.md`**: each PR body has a STATUS line, and the orchestrator adds the row after merging.
5. **CI minutes:** draft PRs, `ci:local` first, mark ready once, push once (`docs/ci-standards.md`).
6. When the build needs a design answer, collect questions and ask through **`design-buddy`** (kid-friendly, 1–3 questions at a time). Record answers in the design docs and Decisions-Log.
7. After each milestone, have a **play-test build** ready for the designer, and capture his reactions as a new raw-input round.

## Hard rules (summary; full list in CLAUDE.md §0)
- **Original content only** (Flags N1, N2). Avatar's look must be original: a body made of the 5 elements.
- **Data-driven monsters** (ADR 0003). **Rules in `src/logic/`**, no Phaser imports (ADR 0002).
- **No live AI or API keys in the game** (ADR 0004). The guide character uses scripted hints.
- Archive, don't delete. American English. Never commit secrets.

## The game in one screen
| Area | What's decided | Where |
|---|---|---|
| Start | Ansonville (center of map), **no starter monster**, **100 cages** + 100 Magic Gems; pick 1 biome to open | Mechanics.md |
| World | 5 biomes (Forest, Beach, Desert, Snowy, Volcano) around Ansonville; others open by buying their map part | Setting.md |
| Catching | Throw a cage now or battle first; lower HP means a better chance; the tiny cage grows big | Mechanics.md |
| Battles | Turn-based 1v1, 4 moves, 1 ability, no types; element tags; only statuses are Burned and Frozen | Mechanics.md, Move-List.md |
| Team | 6 at the ready, unlimited backpack | Mechanics.md |
| Growth | Max level 100; each monster evolves at its own level (15–45) | Monster-List.md |
| Monsters | 30 (15 families, 3 wild per biome), spawn weights, Big Monster 1 in 100 | 04-Characters/ |
| Economy | Magic Gems; Cage 10, Potion 15, Wake-Up Snack 30, Map part 50, Teleport pin 100 | Progression-and-Economy.md |
| Healing | Free Reviver next to every shop | Mechanics.md |
| Level 50 | Teleport to shops plus 5 placeable pins | Mechanics.md |
| Ending | Catch all 15 wild monsters → Avatar arena in Ansonville → beat Avatar | Final-Boss.md |
| Art | Base character art first, placeholders elsewhere, his drawings later | Art-Direction.md |

## Waiting on
- **Designer (via design-buddy):** Open-Questions section **F** (research ideas: visible wild monsters, catch streaks, partner, throw timing, tough trainers) and what's left of **G** (player outfit, picking a look and a name; Papai's personality). Confirm Peggy's new big body spot (her doc says "white spots on her neck and head").
- **Owner:** confirm the section E defaults (C7, C8, X18, X19) when convenient; the final repo home and deploy host (ADR 0006).

## Folder map
See `README.md` and `CLAUDE.md` §1.
