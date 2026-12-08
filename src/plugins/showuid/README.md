# ShowUserIds

An [Equicord](https://github.com/Equicord/Equicord) plugin that shows each user's Discord ID in parentheses right after their name, in their role color.

It also works alongside [ShowMeYourName](https://github.com/Equicord/Equicord/tree/main/src/plugins/showMeYourName):

## Features

- Shows user IDs in **messages**, **replies** and **mentions**
- Uses the user's **role color**, including role gradients, with an adjustable brightness offset
- **Click an ID to copy it** to your clipboard
- **Hides IDs in Streamer Mode**
- Works **on its own** or **with ShowMeYourName**. When SMYN is enabled, the ID is added after SMYN's name format instead of patching Discord separately, so the two don't conflict.
- Skips webhook messages, since webhooks don't have real user IDs

## Installation


1. Clone this repo into Equicord's `userplugins` folder:
   ```bash
   cd Equicord/src/userplugins
   git clone https://github.com/YOUR-USERNAME/showUserIds.git
   ```
2. Build Equicord and inject it into Discord:
   ```bash
   cd ../..
   pnpm build
   pnpm inject
   ```
   If you use **Equibop**, skip `pnpm inject` and set Equibop's custom Equicord location to the `dist` folder instead.
3. Restart Discord, open **Settings → Plugins**, search for **ShowUserIds** and enable it.

### Updating

```bash
cd Equicord/src/userplugins/showUserIds
git pull
cd ../../..
pnpm build
```

Then restart Discord.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| Messages | On | Show IDs after names in messages. |
| Replies | On | Show IDs after names in replies. |
| Mentions | On | Show IDs after names in mentions. |
| Use Role Color | On | Color the ID with the user's role color or gradient. Without a role color (e.g. in DMs), the ID is gray. |
| Role Color Brightness | -25 | Brighten or darken the role color by this percentage. `-25` matches ShowMeYourName's default `Role-25`. |
| Click To Copy | On | Copy the ID when you click it. |
| Hide In Streamer Mode | On | Hide IDs while Streamer Mode is on. |

## Notes

- The plugin decides whether to use ShowMeYourName when Discord starts. **Restart Discord** after enabling or disabling ShowMeYourName.
- With ShowMeYourName enabled, an ID only appears where SMYN draws the name. If you turn off one of SMYN's own toggles (e.g. Mentions), that spot falls back to Discord's default and won't show an ID.
- Without ShowMeYourName, mention IDs are skipped while the **MentionAvatars** plugin is enabled, because both would patch the same part of Discord.
- If IDs stop appearing after a Discord update, open the console (`Ctrl+Shift+I`) and look for a patch error mentioning ShowUserIds, then open an issue with it.

## Author

**elidinis** (`223510183299514369`)

## License

[GPL-3.0-or-later](https://www.gnu.org/licenses/gpl-3.0.html), the same license as Equicord.
