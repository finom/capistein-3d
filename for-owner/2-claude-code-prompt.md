# Prompt for Claude Code (run in the Capybara mini app repo)

Before running: copy `tile-square-1024.png` and `tile-wide-1280x720.png` into the repo root.
The one line marked OWNER is yours to change; everything else stays as is.

```
Add one new tile to the home screen of this Telegram mini app. Follow this exactly; do not make design choices of your own.

Tile
- Title, Russian and English, identical: "Capistein 3D". Add it wherever the other tiles' titles are translated.
- Subtitle, only if the other tiles have one: RU "Ретро-шутер: капибара против офиса", EN "Retro shooter: capybara vs the office".
- Place: [OWNER] in the "Исследуй" section, last, after "Барахолка".
- Build it with the same component, props and styles as the existing tiles in that section (Мероприятия, Знакомства, Услуги, Барахолка). Find how they are made and copy that pattern. No new components, no new CSS unless the existing tiles need it too.

Picture
- Two files are in the repo root: tile-square-1024.png and tile-wide-1280x720.png. Use the one whose shape matches the existing tile pictures (square tiles → square file, wide tiles → wide file). Move it next to the other tiles' pictures, name it like they are named, resize or convert it to the same size and format they use. Delete the unused file from the repo root. The picture is pixel art: if you resize it, use nearest-neighbour, and set image-rendering: pixelated on this tile's image only.

Action on tap
- Inside Telegram: Telegram.WebApp.openTelegramLink("https://t.me/CapybaraSocial_bot/capistein")
- Outside Telegram (window.Telegram?.WebApp?.initData is empty): window.open("https://capistein-3d.vercel.app", "_blank")
- If the other tiles send an analytics event on tap, send the same kind of event with the name "capistein".

Limits
- No backend changes, no new dependencies, no env changes. Do not read, print or use the bot token.
- Change only the files this tile needs.

Finish
- Run the project's own lint, typecheck and tests.
- Show me: the list of changed files, the diff, and where the tile picture now lives.
- Do not commit, push or deploy. Wait for my word.
```
