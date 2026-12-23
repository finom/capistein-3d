# Capistein 3D (code name), the game

A real, playable version of the shooter video (`../maze/`): a 90s-style first-person maze shooter in the browser, phone and desktop, portrait 270x480 pixel grid. Own engine, art and rules; the genre only.

The title is "CAPISTEIN 3D" (the user's word, for showing the team; a safer public name comes later). Other on-screen words (level and boss names, perk names, wall posters, end screens) are Claude's defaults until the user picks his own.

## The run

Five levels in a row, one run, one score:

| # | Level | Friend saved | Boss | New things |
|---|---|---|---|---|
| 1 | Vinchik | Vinchik capybara | The Meeting: walks, throws slides, three at once when hurt | laptops, alarm clocks, balloon blaster |
| 2 | Zavtrachek | Zavtrachek capybara | The Alarm: dashes at you, rests, calls clocks | flying emails |
| 3 | Board Games | Board Games capybara | The Spreadsheet: slides side to side, shoots rows of cells with one gap | printers (turrets), disco launcher |
| 4 | Padel | Padel capybara | Claude Code (the user's ask): a terminal window that jumps between spots (context switch), shoots in all directions, calls helpers ("SUBAGENTS!"), says "YOU ARE ABSOLUTELY RIGHT!" at half health | telephones (shoot three at once) |
| 5 | THE PARTY | the party door | Deadline: aimed emails, calls help; under half health it speeds up and charges | everything |

Every level: start, a maze with enemies and pickups, a key card, a locked door, the boss room. The boss guards the friend; touch the friend after the boss is down to finish the level.

## Rules

- **Mood** is health: 100 at the start. At 0 a life is lost and the level starts again with the score it had at its start.
- **Lives:** 3. A plush capybara gives one more. No lives left: game over.
- **Weapons:** 1 confetti cannon (endless, slow, 20), 2 balloon blaster (fast, 9 a hit, uses balloons), 3 disco launcher (a flying ball, hurts everything near where it lands, rare ammo). Shots never hurt the player. The balloon blaster lies on levels 1, 3, 5 and the disco launcher on 2, 4 (the user, 2026-11-24), so a missed one comes again; a second one is ammo.
- **Pickups:** a glass of wine ("vinchik") +15 mood, a bottle +40, balloon box +25 balloons, disco ball +2, key card, plush capybara +1 life, the two guns.
- **Friends are perks:** Vinchik +25 top mood; Zavtrachek slow mood regrowth; Board Games every fifth hit counts double; Padel faster walking.
- **Boss bar** at the top of the view, as in the video.
- **Score:** points per enemy and pickup, a time bonus per level, a bonus per life left at the end.

## Controls

- Laptop: arrows walk and turn, space fires, 1 2 3 pick a weapon, M map, P pause. (A and D step sideways.)
- Phone: the left half of the screen is the walk stick (it starts where the thumb lands), the right half turns the view, the fire button fires and turns at once; auto fire is on by default, for all three weapons (it fires when an enemy is in the crosshair and in sight; a switch on the pause screen, saved); a hit buzzes the phone; the pause and map buttons have big hit areas.

## A result that cannot be made up

The game is a fixed-step simulation (30 steps a second) with its own random numbers and its own sine table, so the same inputs give the same run on any machine. The browser keeps only the list of inputs. To share, it sends that list; the server plays the run again by itself and stores the score it gets. A score typed by hand has no inputs behind it and is refused.

- The server gives each run its seed and a signed start ticket; one ticket, one result.
- A run cannot be sent sooner than it takes to play it.
- Names are picked from a list (no free text, nothing to moderate).
- Limit, stated plainly: a program that really plays the game well gets a real score. Only inventing a score is ruled out.

Share: a result page `/r/<id>` with a preview card, the system share sheet on phones, a copied link on desktop. A top list on the start screen.

## Other pieces

Pause, mute, a map of where you have been, hints on level 1, the run restored after the tab is closed (the saved inputs are played again), an end screen with the party facts.

## Not decided (the user's)

Where it is hosted and its address; the final words; the music (other people's songs for now, drafts only).

## Added on 2026-11-24, on the user's word

- Walls are the office from the video, not plain panels: posters with words per level, sticky-note boards, a whiteboard with a falling line, a wall clock, filing cabinets, windows, a "BOSS / KEY ONLY" door. Which picture a wall block carries comes from its place on the map (`wallTex` in `render.js`).
- The last scene is the party, as in the video: an open roof at night with a far Dubai skyline (own shapes, no names), a floor of lit tiles, a DJ capybara behind a DJ desk, friends who join one by one up to 13, then the score screen (`drawParty` in `main.js`).
- No facts of one party anywhere in the game (no date, time or venue): the parties happen every few months. The end screens say "CAPYBARA PARTY" and capysocial.club.
- Music is a playlist of 30 short tracks plus five boss songs (levels 1–5: Kukla kolduna, Nochnoy dozor, Okhotnik, Eli myaso muzhiki, Skazochnaya tayga; `BOSS_SONG` in `main.js`; the song starts when the boss wakes, loops, the playlist comes back with the next level) (`../media/dos/game/`, list and sources in its `TRACKS.md`): the next one starts with a level or when one ends, none comes back before all the others played; the party plays 18 mne uzhe, then Ya ne ponyala (both only there), then the playlist goes on with the songs not played yet (the user, 2026-11-24; `PARTY_SONGS`). Other people's songs: a private draft until the user replaces them.
- Files: `main.js` (browser: loop, keys and touch, screens, sounds), `server.mjs` (files, tickets, the replay check, top list, share page and card), `names.js`, `test.mjs` (maps, bot, replays), `test-server.mjs` (honest run accepted, fakes refused). Run: `node server.mjs` (port 4820); `DEV=1` also serves the test bot (`?bot&fast=4`).
- Open: level names after the app's events (Vinchik, Padel) mean nothing to a new player (the user); easter eggs (a hidden photo of "Kapibara Ivanovich"); where the game is hosted; human balance (only the bot played it).

## 2026-11-24, later

- Level names: MONDAY MORNING (boss The Alarm; first since 2026-11-24, the user), MEETING ROOM (The Meeting), ACCOUNTING, IT DEPARTMENT, LAST FLOOR. Friends are "A FRIEND". The names of the app's events are gone from the game.
- Maps are simpler: every fourth thin inner wall is opened, the boss side stays closed behind its door.
- Easter egg on every level: a framed photo on one wall (`EGGS` in `render.js`), message "CAPYBAR IVANOVICH WAS HERE". The name is always spelled CAPYBAR IVANOVICH.
- Hosting: Vercel project `capistein-3d`, https://capistein-3d.vercel.app. The build copies the game files into `public/`; `api/*.js` use `lib/core.mjs` and `lib/store.mjs` (Upstash Redis `capistein-3d-redis`, free plan, `iad1`, no auto-upgrade, no eviction; Blob and its old scores deleted 2026-11-26, the user); `TICKET_SECRET` is a project env value. `server.mjs` is the local server with a file store.
- The public site plays no songs (`music/list.json` is empty).
- Modes: EASY / NORMAL / HARD, picked on the title and kept in the browser. `DIFF` in `sim.js`: damage taken 0.5 / 1 / 1.5, enemy and boss health 0.75 / 1 / 1.25, lives 5 / 3 / 2, final score 0.5 / 1 / 1.5. The mode goes with the run to the server, which replays by that mode's rules. The top list marks E and H.
- Keys: Ctrl fires like Space; Alt with left and right steps sideways.
- Wide layout: in a wide window with a mouse the canvas is as wide as the window allows (540 to 960 by 480); the view is the full width and 440 tall, the status bar a 40 px strip, the keys left of it and the guns right. Menus stay in a 270 column in the middle. `layout()` in `main.js` picks it, `setView()` in `render.js` sizes the view.
- Songs: 36 MP3s in `music/` (8, then 10 more added on 2026-11-24), listed in `music/list.json`; the local server serves the same folder.
- Enemy `v`, the video call: an angry smartphone that walks at the player and bites; while it sees the player from under 3.5 tiles, the player walks at 0.55 speed. On every level.
- Mouse: a click during play locks the pointer; moving turns, the left button fires, Esc unlocks and pauses.
- The front page has Open Graph tags and `art/og.png` (from `cover()` in `lib/core.mjs`). The site address is written into `index.html`: change it with the domain.
- Full screen: a button on the title (bottom left) and on the pause screen, and the F key; hidden where the browser has no full screen (iPhone). The switch happens when the finger or mouse button goes up: browsers refuse it on touch-down.
- Deploys: the GitHub repo finom/capistein-3d is connected to the Vercel project; a push to `main` deploys to production, other branches are skipped (`ignoreCommand` in `vercel.json`).
- App on a phone: `manifest.webmanifest` (full screen from a home screen icon), icons `art/icon-*.png` made from the hero's face, Apple tags in `index.html`. On an iPhone the title says how: Share, Add to Home Screen.

- 2026-11-24, late: the video call enemy is the Zoom call (the user's word): a call window with four angry people and a ZOOM header (`art/call-*.png`, drawn by code, a stand-in to revisit), message "ZOOM CALL: YOU WALK SLOWER". The photo hangs on one face of its wall block (`EGGS` has the side), so a level shows it once; the message fires only in front of it. Sound comes back after the phone was locked (an iPhone leaves the audio "interrupted"). The game sits inside the phone's safe area.
- Harder by level (the user's go, 2026-11-24): enemies 5 / 8 / 11 / 14 / 17, mixed kinds on every level (at least four), and enemy health and every hit on the player grow 8% a level (`LEVEL_UP` in `sim.js`). The bot wins on EASY and NORMAL (7 min), not on HARD; no person has tuned it. iPhone hint: "FULL SCREEN: SAFARI SHARE, ADD TO HOME SCREEN".

## Boss lines (2026-11-24)

A boss says a line every 5 seconds of its fight, in order, when no other message is on screen (`BOSS_SAYS` in `main.js`, by boss kind). The wording is Claude's draft, the user said "yes" to the list. Claude Code starts with "YOU ARE ABSOLUTELY RIGHT!" and still says "SUBAGENTS!" when it calls help.

## Telegram login and Redis (2026-11-26, the user's go; not deployed until his word)

Real names in the top list in place of the two random words. The game is a second Mini App of the friend's bot (a tile in his app opens `t.me/CapybaraSocial_bot/capistein`) and stays on its own domain; this server never holds the bot's token or the login's client secret.

- Two proofs, both checked with Telegram's public keys and the bot's number (`lib/tg.mjs`): inside Telegram the Mini App's `initData` (its `signature`, Ed25519, "Validating data for Third-Party Use"); in a browser the `id_token` of "Log In With Telegram" (RS256 or ES256, keys from `oauth.telegram.org/.well-known/jwks.json`, `iss`, `aud` = the bot's number, `exp`). After either, `POST /api/login` gives our own session (who, until when, HMAC with the ticket secret, 30 days), kept in `localStorage` (`cap3d.tg`); a run is sent with it.
- Settings: `TG_BOT_ID` (digits; turns the login on), `TG_APP_LINK`, `REDIS_URL`. Hosted, `REDIS_URL` is required; the login is on when `TG_BOT_ID` is set, else the game uses two-word names. `TG_PUBLIC_KEY` and `TG_JWKS` are for tests only.
- Names: the Telegram first name (letters, digits, space, `.`, `_`, `-`; capitals; 14 at most; else the username; else PLAYER). The share card's font has A-Z only, so Cyrillic is written in Latin letters there.
- With the login on nobody plays without it (the user, 2026-11-26: "user should always login to tg, if standalone they use normal oauth, if bot logged in automatically"): the title has no PLAY until the login is done, and the server refuses a run with no valid session ("log in first"). The top list has one result per Telegram player, the best. Old two-word results stay.
- Title: in Telegram the login needs no tap, then "YOU ARE: name"; in a browser "LOG IN WITH TELEGRAM" stands in PLAY's place (acts when the finger lifts: a phone lets a page open a window only then), then the name and LOG OUT. Inside Telegram the page also calls `expand()` and `disableVerticalSwipes()`.
- Store: `lib/redis-store.mjs` (`cap3d:res:<id>` JSON, `cap3d:ids`, `cap3d:used:<id>` for 7 days); `lib/store.mjs` uses it for the hosted functions.
- Tests: `test-tg.mjs` (keys made in the test play Telegram: 2 honest proofs, 20 forged ones, sessions, names, the list, the whole way through the local server; the Redis part runs only against a Redis on this machine, it deletes every `cap3d:` key).
- On-screen words that are Claude's: "LOG IN WITH TELEGRAM", "LOG IN TO PLAY", "LOG OUT", "LOGGING IN...", "LOGIN FAILED: TRY AGAIN".
- Not checked with the real Telegram: nothing was. Open: BotFather's `/newapp` questions, that a direct-link app gets `initData`, the login window on the real domain.

## Two lists, guests in a browser (2026-12-02, the user's go)

This replaces "nobody plays without the login" and the browser login above.

- The owner did not make a second Mini App: his app (`capysocial.club/capistein`) shows the game in a frame. Telegram gives the player's data to his page only, so his page adds it to the frame's address: `#tgWebAppData=` + its `initData`. The game already read that.
- From the app with a good proof: logged in with no tap, "YOU ARE: name", the run is sent with the session, the title shows the Telegram list (`topTg`). A refused proof: "LOGIN FAILED: TRY AGAIN" above PLAY, an older session kept in the browser is dropped, the player is a guest.
- Anybody else (a browser, or the app before the owner changes his line): a guest with two random words, no login, the guests' list (`top`).
- Server: a run with a valid session goes to the Telegram list (one best per player), a run with no session to the guests' list (every result), a run with a broken session is refused ("log in again"). A result's place on its share page is its place in its own list.
- Telegram's own script is loaded only when Telegram itself opened the page (`tgWebAppVersion` in the address), not in the owner's frame.
- "Log In With Telegram" is gone from the game; the server's check of its token stays, tested and unused.
- `TG_BOT_ID` on Vercel is the bot's public number. `TG_APP_LINK` is not used by the game.
- The owner's page trusts this server with its users' `initData`, which is also their pass to his app while fresh. The game keeps the id and the first name only.
- Not checked with the real Telegram: the owner's line and a real `initData`.

## A name from the address (2026-12-23, the user's go)

- The owner's page did not send `initData`. It has a switch "My name on the leaderboard" and, when on, opens the frame with `#name=` + the player's Telegram first name. The user's decision: the game adapts to that.
- The game reads `name` from the address, cleans it like a Telegram name (letters, digits, a few signs, capitals, 14 at most; `cleanName` in `names.js`) and shows it under "YOU ARE:" with no button to change it.
- The run is sent with `nick`; the server cleans it again and keeps it on the result.
- 2026-12-24, the user's go: a run with a name goes to the names' list (`topTg`, the same list as proved Telegram players), one best score per name: the name itself is the player, so two people with one name share a line. A run without a name stays in the guests' list. A player who came with a name sees the names' list on the title.
- Nothing proves the name: anybody can open the game with any `#name=`. A proved name still needs `#tgWebAppData=`, which wins when both are there.
