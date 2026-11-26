# Capistein 3D in @CapybaraSocial_bot: BotFather steps (by hand, about 3 minutes)

The game is hosted separately. The bot token and the Client Secret are NOT needed and must not be sent to anyone.

1. Open Telegram, chat **@BotFather**, send `/newapp`.
2. Pick the bot: **@CapybaraSocial_bot**.
3. Answer BotFather's questions with exactly this:

| BotFather asks | Answer |
|---|---|
| Title | `Capistein 3D` |
| Description | `Retro shooter: capybara vs the office.` |
| Photo (640x360) | send the file `botfather-photo-640x360.png` |
| GIF / demo | send `/empty` |
| Web App URL | `https://capistein-3d.vercel.app` |
| Short name | `capistein` |

4. BotFather answers with the link. It must be exactly:
   `https://t.me/CapybaraSocial_bot/capistein`
5. Browser login (so people can also log in on the website, outside Telegram):
   in **@BotFather** open its mini app (button **Open** in the chat) → pick **@CapybaraSocial_bot** → **Login Widget** → **Allowed URLs** → add exactly:
   `https://capistein-3d.vercel.app`
   Nothing else on that screen changes. The Client Secret shown there stays with you: do not send it.
6. Send Andrey three things:
   - the link from step 4,
   - the Client ID shown on the Login Widget screen (a number, not the secret),
   - the bot's numeric ID: the digits before `:` in the bot token (example: token `1234567890:AA...` → send `1234567890`). Only the digits, never the token.

If BotFather asks something not in the table, or refuses a value, stop and send Andrey a screenshot.
