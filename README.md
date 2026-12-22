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
| `android` | A full-screen web view that serves these files from inside the app. No internet permission. |
| `tools/shots.mjs` | Plays scripted moments in Chrome, takes pictures and measures a frame. |

Progress is saved on the device. There is no account, no ads and nothing is sent anywhere.

## Android

The CI run builds a debug APK (`surf-game-debug-apk`). **Release build**, run by hand from the Actions tab, makes the store bundle and signs it if these secrets are saved: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

The app ID `com.asoc.surf` and the version are placeholders in `android/gradle.properties`. An app ID can't change after the first upload.

## Other people's work in here

three.js r169 (MIT, `vendor/three-LICENSE.txt`) and the Fredoka typeface (SIL Open Font License, `fonts/fredoka-LICENSE.txt`).
