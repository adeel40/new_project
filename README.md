# Fruit King 🍉🔪👑

A 3D knife-throwing fruit game for Android (and the web), built with Three.js inside a native Android WebView shell.

<img src="store/icon_preview_1024.png" width="160" alt="Fruit King icon">

## Gameplay
- **Unlimited campaign levels.** 10 themed worlds × 20 levels (Tropical Beach, Sunset Grove, Kiwi Jungle, Berry Night, Candy Land, Desert Oasis, Ice Kingdom, Volcano, Galaxy, Royal Palace). After world 10 the worlds repeat as "II", "III", … with higher difficulty, so the campaign never ends.
- A boss every 5th level, and a giant **King Boss** on level 20 of each world (Golden, Lava, Candy, Cosmic and Frozen melons).
- 22 procedurally textured 3D fruits plus 5 boss melons.
- 7 rotation patterns: constant, sine, reverse, pendulum, erratic, stop-and-go, burst, plus chaos for King Bosses.
- Pickups on the rim: 🍎 apples (coins), 💎 gems, 🔑 keys. Collect 3 keys to open the **Bonus Chest** room.
- Combos for fast hits, 3-star ratings, and a level map.
- Power-ups: ⏳ Slow Motion, 🛡️ Shield, 🎯 Aim Guide.
- Modes: Campaign, **Endless** (high score), and a **Daily Challenge** (5 hard stages that pay out gems).
- 14 knife skins in 4 shapes (dagger, kunai, sword, cleaver) with common, rare, epic and legendary rarity.
- Juice particles, fruit bursting into 3D wedges, knife trails, confetti, screen shake, haptics, synthesized SFX and background music.
- Responsive layout for small phones and tablets, notch-safe areas, and Low/High graphics settings.

## Monetization
| Channel | Where |
|---|---|
| Rewarded video (AdMob) | Revive, x2 boss rewards, x2 coins, x2 daily gift, extra spins, +1 life, extra chests, free power-ups, free coins and gems |
| Interstitial (AdMob) | Every 3rd fail or boss exit, at most once per 90 s, only from level 6 onward |
| Banner (AdMob) | Home and level map only, never during gameplay |
| In-app purchases (Play Billing) | `starter_pack`, `vip_king`, `remove_ads` (one-time); `coins_small`, `coins_medium`, `coins_large`, `gems_small`, `gems_large` (consumable) |
| Retention | Lives (5, +1 every 15 min), 7-day daily gift, daily lucky spin, 3 daily missions + bonus, daily challenge |

### Before publishing
1. **AdMob:** replace the four Google **test** IDs in `android/app/src/main/res/values/ads.xml` with your own. Test IDs never pay out.
2. **Play Console:** create the in-app products with the exact IDs above (Monetize → In-app products). Prices shown in the game come from Play automatically.
3. **Privacy policy & Data safety form:** required because the app uses AdMob. The app shows Google's UMP consent form where the law requires it (EEA/UK).
4. Purchases are verified on-device only. Add server-side receipt verification before you scale.

## Project layout
```
src/                  game source (index.html, game.js, Three.js r149, fonts)
build.py              builds index.html (single-file web) + android/app/src/main/assets/www
android/              Android Studio / Gradle project (Java, minSdk 24, targetSdk 35)
  app/src/main/java/com/fruitking/game/
    MainActivity.java   full-screen WebView host, back button, safe-area insets
    GameBridge.java     window.AndroidBridge API for JavaScript
    AdsManager.java     AdMob rewarded / interstitial / banner + UMP consent
    BillingManager.java Google Play Billing v7
tools/icon.html       3D icon scene; tools/make_icons.js renders all launcher icons
store/                Play Store icon (512) and preview
```

## Build
```bash
python3 build.py                         # copy game into Android assets + build web index.html
cd android
# release signing: create android/keystore.properties (not committed):
#   storeFile=/path/to/release.jks
#   storePassword=...
#   keyAlias=...
#   keyPassword=...
./gradlew assembleRelease                # APK: app/build/outputs/apk/release/app-release.apk
./gradlew bundleRelease                  # AAB for Play Store upload
```
Requires JDK 17 and the Android SDK (platform 35, build-tools 35).

Play on the web: open `index.html` in a browser. Ads and purchases are mocked there.
