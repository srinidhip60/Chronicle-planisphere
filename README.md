# Parchment Planisphere

An interactive **2D celestial puzzle game** built with vanilla HTML5 Canvas, CSS3, and JavaScript. Styled after Renaissance antique brass astrolabes and illuminated astronomical manuscripts, *Parchment Planisphere* challenges you to align multi-ring star wheels, orient rotating mirror panels via cross-linked mechanical switches, awaken hidden constellations, and unlock the Sky Portal before your marginalia ink fades away.

## Features

- **Five Handcrafted Progression Levels**
  1. **Level 1: Celestial Awakening** — Interactive 3-step onboarding teaching the main star wheel, `SW I` (`Mirror I`), *Lyra*, and Sky Portal entry (`120s` ink).
  2. **Level 2: Astral Alignment** — Introduces two active wheel rings (`Constellation Ring` & `Outer Ring`), twin switches (`SW I` & `SW II`), *Draco* (`9 stars`), clear visual sightlines, and an astral twilight background (`95s` ink).
  3. **Level 3: The Hidden Zodiac** — Introduces all three concentric wheel rings, three cross-coupled switches (`SW I → II`, `SW II → I`, `SW III → III+II`), veiled occulted zodiac signs (*Scorpius*, *Aquarius*, *Sagittarius*), and an engraved 12-house Zodiac Vault (`80s` ink).
  4. **Level 4: The Shattered Heavens** — Engages all four mirrors and four cross-coupled switches requiring exact 45° diagonal orientations (`225°`, `135°`, `45°`, `315°`), faster-draining marginalia ink (`1.5×` rate), dramatic celestial rift fissures & meteors, and 2 limited hints (`[H]`) (`90s` ink).
  5. **Level 5: The Grand Planisphere** — Combines all mechanics with the shortest base ink timer (`60s`), four hidden finale constellations (*Corona Borealis*, *Auriga*, *Centaurus*, *Phoenix*), Central Compass Hub Keystone alignment (`000°`), a 1-charge emergency hint, an epic multi-wave Grand Celestial Portal sequence, and the Final Victory showcase.
- **Tactile Star-Wheel & 45° Mirror Mechanics**: Drag concentric wheel rings directly with momentum/detent snapping, click to step clockwise/counter-clockwise, and toggle brass switches to turn connected mirror panels in precise 45° increments.
- **Persistent Atlas Progression**: Saves completed levels, selected chart, best completion times, and preserved ink percentages locally via `localStorage`—no backend required.
- **Polished Responsive HUD**: Live Ink Countdown Timer, Ink Gauge, Constellation Star Pips, 5-Chart Atlas Pips, Portal Unlock Status indicator, transient notification banners, Pause/Restart/Sound/Hint controls, and interactive Chart Selector pills on the Main Menu.
- **Procedural Web Audio & Optimized Canvas FX**: Original synthesized polyphonic ambient observatory music + mechanical clicks, chimes, and portal swells with instant mute (`M`), pre-baked glow sprite caching, and pooled particle bursts.

## Controls

| Action | Mouse / Touch | Keyboard |
| --- | --- | --- |
| Rotate Star Wheel Ring | Drag ring / click selected ring L or R | `Q` / `ArrowLeft` (CCW), `E` / `ArrowRight` (CW) |
| Select Wheel Layer / Hub | Click ring or central Hub | `1` (Outer), `2` (Middle), `3` (Inner), `4` (Hub) |
| Toggle Mirror Switches | Click `SW I` – `SW IV` | `5`, `6`, `7`, `8` |
| Enter Unlocked Sky Portal | Click center Sky Portal | `Enter` |
| Use Limited Hint (Levels 4–5) | Click **Hint** button | `H` |
| Pause / Resume | Click **Pause** button | `Space` |
| Mute / Unmute Audio | Click **Sound** button | `M` |
| Restart Current Chart | Click **Restart** button | `R` |
| Back to Main Menu / Close Modal | Click **Menu** / **Close** | `Esc` |

## Screenshots & Visual Preview

- **Main Observatory Menu**: Animated deep-navy astrolabe preview centerpiece flanked by antique parchment title crest, unlocked chart selector pills (`I`–`V`), and modal folios (*How to Play*, *Settings*, *Credits*).
- **Gameplay Board**: Centered parchment folio over a dynamic celestial sky with rotating concentric brass star wheels, silvered mirror gimbals, brass switches (`SW I`–`SW IV`), connected star receptor medallions, and fading ink marginalia.
- **Final Victory Folio**: Displays total mastered charts (`5 / 5`), total elapsed time, average ink preserved percentage, an itemized 5-level completion atlas, and **Play Again** / **Main Menu** actions.

## Setup & Running Locally

The project is 100% static HTML, CSS, and vanilla JavaScript—zero build step, bundler, or backend server is required.

### Option 1: Open Directly in a Browser
1. Clone or download this repository.
2. Open [`index.html`](index.html) directly in any modern browser (Chrome, Edge, Firefox, Safari).

### Option 2: Run With a Local Development Server
Serve the project folder with any static HTTP server:

```bash
# Python 3
python -m http.server 8080

# Or Node.js
npx serve .
```

Then visit `http://localhost:8080`.

## GitHub Pages Deployment

The repository includes relative asset paths (`assets/planisphere-emblem.svg`, `assets/celestial-divider.svg`) and a `.nojekyll` file so it deploys cleanly out of the box:

1. Push the repository to GitHub (`main` branch).
2. Go to **Settings → Pages**.
3. Under **Source**, choose **Deploy from a branch**, select `main` and `/ (root)`, and click **Save**.
4. Your live site will be published at `https://<username>.github.io/<repository>/`.

## Project Structure

```text
.
├── .nojekyll                  # Bypasses Jekyll processing on GitHub Pages
├── index.html                 # App shell, HUD, modals, and Victory folio
├── style.css                  # Antique parchment, navy, and gold responsive styling
├── game.js                    # Canvas renderer, physics, Web Audio, levels I–V, and progression
├── README.md                  # Project overview, controls, and deployment guide
└── assets/
    ├── celestial-divider.svg  # Title ornament divider SVG
    ├── planisphere-emblem.svg # Menu/favicon astrolabe emblem SVG
    └── README.md              # Asset inventory notes
```
