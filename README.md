# Fruit King 3D (HTML prototype)

A knife-hit style fruit game with real-time 3D graphics (Three.js r149), built as a playable sample before the Android version.

**Play:** open `index.html` in any modern browser (works offline, single file). Tap / click / Space to throw.

## Features
- 10 levels with 3D fruits (watermelon, orange, kiwi, lemon, dragon fruit boss, coconut, pomegranate, grapefruit, lime, golden melon boss)
- Rotation patterns: constant, sine, reverse, erratic; pre-stuck knives and bonus apples
- Juice particles, fruit burst into wedges, screen shake, vibration, synthesized sound
- Economy prototype: coins, energy (5 max, +1 / 20 min), rewarded-ad mock (+3 energy, continue, x2 prizes), prize wheel after level 3+, 7-day daily reward, knife skin shop
- Progress saved in `localStorage`

## Project layout
- `index.html` – generated single-file build (what GitHub Pages serves)
- `src/index.html`, `src/game.js` – source
- `src/three.min.js` – Three.js r149 (MIT)
- `build.py` – inlines the scripts into `index.html`: `python3 build.py`

The ad overlay is a placeholder; in the Android build it is replaced by AdMob rewarded ads.
