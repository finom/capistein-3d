# Capistein 3D

A 90s-style first-person maze shooter that runs in the browser, on a phone or a laptop. You are a capybara stuck in an office with five floors, a boss on each, and a party on the roof.

**Play: https://capistein-3d.vercel.app**

![Level 1: The Alarm and an alarm clock in a corridor](docs/level-1.png)

## Who it is for

A fan game for the capybara community: the people around [Capybara Social](https://capysocial.club) and its parties. It is a hobby project made by a member, not a product of the club.

It is a prototype.

> [!WARNING]
> The music in `music/` is protected by copyright: the tracks are versions of other people's songs and are not covered by this repository's license. Until the music is replaced, the project is non-commercial only.

## Screenshots

| | |
|---|---|
| ![Title screen](docs/title.png) | ![Boss of level 2: The Meeting](docs/boss-meeting.png) |
| ![Boss of level 3: The Spreadsheet](docs/boss-spreadsheet.png) | ![The party on the roof](docs/party.png) |

On a phone the game is a portrait screen with a walk stick and a fire button:

<img src="docs/phone.png" width="270" alt="Phone layout">

## The game

- Five levels: Monday Morning, Meeting Room, Accounting, IT Department, Last Floor. Each one is a maze with enemies, pickups, a key card, a locked door and a boss. Behind the boss waits a friend; touch the friend to finish the level.
- Bosses: The Alarm, The Meeting, The Spreadsheet, Claude Code, Deadline.
- Enemies: laptops, alarm clocks, flying emails, printers, telephones and a video call that slows you down.
- Mood is health. At zero a life is lost and the level starts again. Wine gives mood back.
- Weapons: a confetti cannon (endless), a balloon blaster, a disco launcher.
- Friends are perks: more top mood, slow mood regrowth, a double hit, faster walking.
- Modes: easy, normal, hard. They change damage, enemy health, lives and the final score.
- After the last boss: the party, your score, a share link and a place in the top list.

## Controls

| | Laptop | Phone |
|---|---|---|
| Walk | arrows or W S | left stick |
| Turn | arrows, or click the game and move the mouse | drag on the view |
| Step sideways | A D, or Alt with the arrows | left stick |
| Fire | Space, Ctrl or the left mouse button | fire button; auto fire can be switched on the pause screen |
| Weapon | 1 2 3 | weapon buttons |
| Map, pause, sound, full screen | M, P, N, F | buttons on the screen |

On an iPhone, add the page to the home screen (Share → Add to Home Screen) to play in full screen.

## Run it

Node.js 24. The game itself has no dependencies and no build step.

```bash
git clone https://github.com/finom/capistein-3d.git
cd capistein-3d
node server.mjs
```

Open http://127.0.0.1:4820. Run this way, the server keeps scores in a JSON file in `data/`, so nothing else has to be installed.

With Docker, the game runs with Redis, as the hosted version does:

```bash
docker compose up --build
```

Same address. Scores stay in a Docker volume between runs.

Tests (a bot plays every level, runs are replayed, forged scores and logins are refused):

```bash
npm install
npm test
```

Settings of the local server, all optional:

| Variable | What it does |
|---|---|
| `PORT` | port, 4820 by default |
| `HOST` | address to listen on, 127.0.0.1 by default |
| `DATA_DIR` | folder for the server secret that signs tickets, and for the scores file when there is no Redis; `data/` by default |
| `MUSIC_DIR` | folder with the songs, `music/` by default |
| `DEV=1` | also serves the test bot: open `/?bot&fast=4` and it plays by itself |
| `REDIS_URL` | keep scores in Redis, not in a file (set by `docker-compose.yml`) |
| `TG_BOT_ID` | the bot's number; turns the Telegram login on (see below) |

## How it is built

No framework and no game engine: plain JavaScript modules, a `<canvas>` and the Web Audio API.

| File | What is in it |
|---|---|
| `sim.js` | the rules: a fixed-step simulation, 30 steps a second, with its own random numbers and sine table |
| `render.js` | the raycaster: walls, floor, sprites and the HUD on a 270 × 480 pixel grid (wider on a desktop) |
| `main.js` | the browser side: loop, keys, touch, mouse, screens, sounds, music |
| `levels.js` | the five maps as text |
| `lib/core.mjs` | tickets, the score check, the top list, the share page and its picture |
| `lib/tg.mjs` | the Telegram login |
| `server.mjs` | the local server, Node's `http` only |
| `api/*.js` | the same server as Vercel functions |
| `bot.mjs` | the test bot; it plays through the same inputs a person has |

### A score that cannot be typed in

The same inputs give the same run on any machine. The browser keeps only the list of inputs; to save a score it sends that list, and the server plays the whole run again and stores the score it gets.

- The server gives every run its seed and a signed ticket, good for one result.
- A run cannot be sent sooner than it takes to play it.
- The mode goes with the run, and the server replays by that mode's rules.

The limit: a program that really plays the game well gets a real score. The check rules out only invented scores.

### Hosting

The live version runs on Vercel: the build copies the static files to `public/`, `api/*.js` are the functions, scores are kept in Redis (Upstash). It needs `REDIS_URL` and a `TICKET_SECRET` of 32 characters or more.

### Telegram login

Optional, set by `TG_BOT_ID`. A player who comes from the Capybara Social app in Telegram is logged in with no tap and goes to a top list of Telegram first names, one best score per person. Everybody else plays as a guest under two random words and has a list of their own. The app opens the game in a frame and adds its Mini App data to the address (`#tgWebAppData=...`); the server checks that data with Telegram's public key and the bot's numeric id, so it never holds the bot's token. The server can also check a "Log In With Telegram" token, but the game does not offer that login.

The app can also add the player's name alone (`#name=...`). The game then shows that name in place of the two random words and the run goes to the list of names, one best score per name. Nothing proves such a name, so anybody can put any name there.

## Art, sound and music

- Sprites were made with an image model and cut into frames with the scripts in `art/`; walls, the HUD and the party are drawn by code.
- Sound effects are synthesized in the browser.
- The font is [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) (SIL Open Font License).
- The songs in `music/` are chiptune-style versions of other people's songs, protected by copyright. They are not covered by the license of this repository, and the project stays non-commercial until they are replaced.

`DESIGN.md` has the working notes: rules, decisions and what is still open.

## License

[MIT](LICENSE) for the code and the game's own art. The music is not included in that: it is protected by copyright, and while it is in the repository the project is for non-commercial use only.
