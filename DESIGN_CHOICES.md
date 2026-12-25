# Choices you can change

Each one was picked to get a playable level. The place to change it is in brackets.

1. **First break is Waikiki, then Malibu, then Bells Beach.** These are levels 1, 4 and 6 in the plan and were presets in the prototype. (`src/sim/spots.js`)
2. **Waves are bigger than the plan's table.** Waikiki is 1.15 m, not 0.5, Malibu 1.65, not 1.0, and Bells 2.35, not 2.0. Knee-high waves barely read from above. (`src/sim/spots.js`)
3. **The curl is a real curved sheet** that leaves the crest, falls and lands on the face. (`lipAt` in `src/sim/wave.js`)
4. **The camera drops when you are close to the break** and comes back up on the open face. "Less motion" halves it. (`rideCam` in `src/view/stage.js`)
5. **The lip thins to clear water when you are behind it**, so you can see yourself in the barrel. The plan's small inset view is not built.
6. **Portrait looks along the wave, landscape looks at it from the beach side.** Both work; neither is locked.
7. **A session is four sets of three waves, one ride from each set.** The last wave of a set is the biggest and breaks fastest.
8. **All four boards are open from the start** so you can feel the difference. The plan unlocks them by level.
9. **One goal opens the next break, all three earn its board skin**, as in the plan.
10. **Help is on by default (Cruise).** It slows time while you stand up and pumps for you. Standard and Sim are in Settings.
11. **Longboards are judged like the others.** The plan's nose-ride scoring is not built.
12. **Look:** dark outlines, two-tone shading, Fredoka type from the prototype, no boxes.
13. **On iPhone and iPad an edge swipe goes to the game first while you are on the water**, so standing up can't leave the app. A second swipe leaves. In menus one swipe leaves. (`ios/App/GameController.swift`)
14. **The silent switch mutes the whole game on iPhone**, and your own music keeps playing under it. (`src/audio.js`)
15. **Tablets get bigger type and buttons**, and squarer or thinner windows pull the camera back. (end of `css/style.css`, `fit` in `src/view/stage.js`)
