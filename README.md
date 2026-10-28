# Track Coach: a race engineer in your Ray-Ban Meta glasses

A real-time AI race coach for **track days**. The glasses send the driver's view
to a laptop. The laptop works out the racing line and speaks short cues
("brake… now", "turn in", "full throttle") back through the glasses' speakers.
After the session it renders the POV video with the racing line and HUD drawn on top.

## Safety rules (hard)

- **Track days only.** Never on public roads.
- **Unsure = silent.** If the system loses the road or has low confidence, it says nothing.
- **Cues are max 3 words** and never spoken mid-corner.
- The driver never touches the phone or laptop while driving. Everything starts in the pits.

## Build plan

| Step | What | Status |
|------|------|--------|
| 1 | Hardware, accounts, glasses → laptop connection | [docs/step-1-setup.md](docs/step-1-setup.md) |
| 2 | Local vision pre-check (road visible, edges, next corner) | not started |
| 3 | Corner reading + track map with Claude, learned lap by lap | not started |
| 4 | Voice cues timed before each corner | not started |
| 5 | Live laptop dashboard (corner, cue, lap time, delta, mini-map) | not started |
| 6 | Post-session video render + lap report | not started |
