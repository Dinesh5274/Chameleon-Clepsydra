
# Chameleon Clepsydra

**Chameleon Clepsydra** is a browser-based chromatic jungle puzzle game. Tune the pigment and liquid level of each vessel, then open the gate when the selected vessel matches its target.

## How to play

1. Open `index.html` in a modern web browser.
2. Select a vine node (Vine A, B, or C).
3. Adjust the vessel's flow until its liquid level reaches the target.
4. Choose the required pigment.
5. Open the gate when the vessel matches both the target pigment and target level.

In Level 2, work carefully: sentries patrol the area and camouflage eyes sweep between stations. Adjustments create a noise signature, and lingering on a station locked by a predator eye spikes noise sharply—switch nodes before its ring completes. Keep noise low when opening a gate to earn a stealth score bonus.

## Controls

| Action | Keyboard | Mouse |
|---|---|---|
| Start, continue, or retry | Enter | Use the on-screen button |
| Select a vine node | 1, 2, 3, or Left/Right Arrow | Click a node panel in the scene |
| Increase flow | W or Up Arrow (hold Shift for fine tuning) | Use **+ FLOW** |
| Decrease flow | S or Down Arrow (hold Shift for fine tuning) | Use **− FLOW** |
| Previous pigment | Q | Use **◀ PIGMENT** |
| Next pigment | E | Use **PIGMENT ▶** |
| Open the gate | Space | Use **OPEN GATE** |
| Pause / resume | P or Escape | — |
| Restart the current level | R | Use **↻ RESTART LEVEL** |
| Toggle sound effects | — | Use **SOUND: OFF / ON** |

## Levels

- **Level 01 – Guided Flow:** A beginner stage with one vessel. Learn to match its required pigment and liquid level.
- **Level 02 – Sentinel Network:** A three-vessel puzzle. Match each target while managing the sentry and predator-eye hazards.

## Project files

Keep these files together in the same folder:

- `index.html` – page structure, game canvas, HUD, overlays, and controls.
- `style.css` – visual styling and responsive layout.
- `script.js` – game logic, level data, vessel flow, pigments, animations, hazards, and input handling.

## Run locally

No build step or package installation is required.

1. Download or clone the repository.
2. Keep `index.html`, `style.css`, and `script.js` in the same directory.
3. Open `index.html` in a modern browser.

If you use a local development server, serve the project directory and open the local address it provides.

## Development notes

- The game is implemented with HTML, CSS, and vanilla JavaScript.
- The main game scene is rendered on an HTML canvas.
- The canvas uses a 960 × 600 logical drawing area and scales with the page layout.
- The game currently defines two levels. A third level is not included in the current implementation.

## Repository

This folder is the standalone **Chameleon Clepsydra** game project. Keep its source files and Git history separate from the other game projects.
