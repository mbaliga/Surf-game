# Surf game

A surfing game for phones, with real wave physics. Working title.

You sit in the line-up, pick a wave from each set, paddle, stand up and ride it. Five judges score it. Three breaks are playable: Waikiki, Malibu and Bells Beach.

## Try it

    node tools/serve.mjs          # http://localhost:8080
    node tools/bundle.mjs         # dist/index.html, the whole game in one file
    node --test "test/*.test.mjs"

There is no build step and nothing to install. Node 22 runs the tools.

## Play

- **Line-up:** drag sideways to move, tap left and right to paddle, swipe up to stand.
- **Riding:** drag toward where you want to go. A second thumb held crouches; letting go on the face pumps. Held at Bells, it stalls for the barrel.
- **Keys:** space paddles and crouches, arrows steer, up stands.

## Where things are

| Path | What |
| --- | --- |
| `src/sim` | The wave, the rider, the judges and the session. Pure, 120 steps a second, same inputs give the same ride. |
| `src/view` | Drawing: water, surfer, boards, backdrop, camera. |
| `src/game.js` | What is happening now, and what a touch means. |
| `src/ui.js`, `css` | Words and menus. |
| `test` | Tests. `test/reference` is the first prototype's sim, unchanged. |
| `android`, `ios` | A full-screen web view that serves these files from inside the app. Neither can reach the internet. |
| `tools/shots.mjs` | Plays scripted moments in Chrome at phone, tablet and window sizes, takes pictures and measures a frame. |

Progress is saved on the device. There is no account, no ads and nothing is sent anywhere.

## Android

The CI run builds a debug APK (`surf-game-debug-apk`). **Release build**, run by hand from the Actions tab, makes the store bundle and signs it if these secrets are saved: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

The app ID `com.asoc.surf` and the version are placeholders in `android/gradle.properties`. An app ID can't change after the first upload.

## iPhone and iPad

`ios/SurfGame.xcodeproj` opens in Xcode 26 and runs as it is on a simulator. It needs iOS 16.4 or later and uses no packages. The bundle ID `com.asoc.surf`, the version and the team are in `ios/Game.xcconfig`; the ID and version are placeholders like Android's.

**iPhone and iPad** in the Actions tab builds it, plays the start on one simulator of each, checks that the save survives a restart, and makes an unsigned archive. It runs when `ios/` changes. After changing only the game, run it by hand.

To put it on TestFlight you need:

1. An Apple Developer Program membership (paid, yearly).
2. The final name and bundle ID. The ID can't change after the first upload. Set it in `ios/Game.xcconfig`, and the name in `ios/Info.plist`.
3. An app record with that ID in App Store Connect.
4. Your team chosen in Xcode under Signing. Xcode makes the certificate and profile.
5. In Xcode: Product, Archive, then Distribute App. Raise `CURRENT_PROJECT_VERSION` for each upload.

Testers in your own team can install it straight away. Testers outside it wait for a short review by Apple. The privacy answer in App Store Connect is "Data not collected".

## Other people's work in here

three.js r169 (MIT, `vendor/three-LICENSE.txt`) and the Fredoka typeface (SIL Open Font License, `fonts/fredoka-LICENSE.txt`).
