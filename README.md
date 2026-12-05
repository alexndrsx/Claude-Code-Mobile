# Tandem Hop

A two-player co-op side-scrolling platformer that runs in a web browser, built to be played on a TV with PS5 (DualSense) controllers.

No install, no build step: it's three files (`index.html`, `game.js`, `levels.js`).

## Playing on an LG TV (webOS)

1. Pair the controller with the TV: on recent LG models it is under **Settings → General → Devices → External Devices → Bluetooth Controller** (the exact path varies a little by webOS version). On the DualSense, hold **Create + PS** until the light bar flashes.
2. Open the **Web Browser** app on the TV and go to the game's URL.
3. On the title screen, press **✕** on the controller.
   - The line at the bottom left says whether the browser can see the controller. If it lists your controller, you're set.
   - If it says "none yet", the TV browser isn't passing the controller through to web pages. Fall back to a laptop over HDMI.
4. The second player pairs a second controller the same way and presses **✕**.
5. Press **OPTIONS** to start.

No sound? Press **OK** on the TV remote once. Browsers only allow audio after a key press or click.

## Controls

| Action | Controller | Keyboard P1 / TV remote | Keyboard P2 |
|---|---|---|---|
| Move | Left stick / d-pad | Arrow keys | A / D |
| Jump (hold for higher) | ✕ (any face button) | Space / Up / Enter (OK) | W |
| Drop through a ledge | Down + ✕ | Down + Space | S + W |
| Pause | OPTIONS | Esc / P / Back | — |

## How it plays

- **Shared screen:** the camera follows both players, and neither can run off-screen and leave the other behind.
- **Partner boost:** stand on your partner's head and jump to go much higher. For an even bigger launch, the bottom player jumps and the top player jumps at the peak. Some bonus coins can only be reached this way.
- **Pressure plates:** standing on a plate opens the matching gate, which stays open for a few seconds after you step off.
- **Getting hit:** you float back to your partner as a ghost. If you both go down, you restart from the last checkpoint flag.
- **3 levels:** Sunny Meadow, Crystal Caves, Sunset Skyway. Each ends with a scorecard, and the player with the best score (coins, stomps, falls) gets the crown.

## Running locally

Open `index.html` in Chrome, or serve the folder (`python3 -m http.server`) and open `http://localhost:8000`.

## Editing levels

Levels are defined in `levels.js` with a small builder API (`ground`, `block`, `ledge`, `coins`, `walker`, `spring`, `plate`, `gate`, …), so adding or tweaking a level is mostly a few lines.
