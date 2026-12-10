<div align="center">

# 🟥🟩🟦 RUBIK'S CUBE · byarcy

**Interactive 3D Rubik's Cube, made for the phone, with a synthwave look.**

Race the clock in Challenge mode and learn the layer-by-layer method, stage by stage, in Practice mode.

[English](README.md) · [Español](README.es.md)

### [▶ Open the app](https://byarcy.github.io/cubo-rubik/)

`https://byarcy.github.io/cubo-rubik/`

![version](https://img.shields.io/badge/version-0.64-ff2e97)
![works offline](https://img.shields.io/badge/offline-PWA-00e5ff)
![no dependencies](https://img.shields.io/badge/dependencies-0-8b5cf6)
![languages](https://img.shields.io/badge/languages-English%20%C2%B7%20Espa%C3%B1ol-ffd500)

</div>

<p align="center">
  <img src="screenshots/challenge.jpg" width="250" alt="Challenge mode: a scrambled cube and the timer">
  &nbsp;
  <img src="screenshots/practice.jpg" width="250" alt="Practice mode: the piece to move lit up, its slot framed and an arrow on the layer to turn">
</p>
<p align="center"><sub>Challenge with a timer · Guided practice, stage by stage</sub></p>

> **Since version 0.30 the app is rewritten from scratch**, and since 0.34 the whole project (code, comments, file
> names and documentation) is in English, with the texts of the interface in plain translation files (`locales/`). Practice mode
> has all seven lessons of the layer-by-layer method, a full solve with hints and two drills, and the same for CFOP for beginners: its six lessons, a full solve and its drills (see [TODO.md](TODO.md) for what comes next). The previous version
> is kept in the `v0.21` tag.

---

## ✨ What you can do

### ⏱️ Challenge
Scramble the cube and solve it against the clock. The time starts with your first turn, counts your moves and keeps your best time. You can pause it, and it pauses by itself when you leave the app.

### 🧭 Practice
To learn the **layer-by-layer method**, the beginner one, split into 7 stages.

- **Stage bar:** the app looks at your cube and shows how many stages you have completed and which one is next. While you do a lesson it doesn't drop when an algorithm takes the solved part apart for a moment.
- **Lesson 1 · White cross:** starts from a scrambled cube and teaches a recipe that always works: take the edge to the yellow layer, turn it until it is on the face of its color and put it in with a half turn.
- **Lesson 2 · White corners:** each exercise starts with the cross already done and several corners out of place.
- **Lesson 3 · Second layer:** starts with the white layer done. Each middle edge comes up from the yellow layer: turn that layer until the edge sits under the center of its side color, and it goes up to the right or to the left with 8 turns. If an edge is in the middle layer but in the wrong place or flipped, the same 8 turns take it down first.
- **Lessons 4 to 6 · Last layer:** as in the guide, the cube is turned over (yellow on top) and each lesson uses one algorithm, that the app shows from whichever side is needed: **4 · Yellow cross** (6 turns: the yellow shape goes from dot to L to line to cross), **5 · Yellow edges** (7 turns: swaps two edges so that each one sits over its center) and **6 · Yellow corners** (8 turns: moves three corners around the one already in place).
- **Lesson 7 · Turn corners:** the guide's last step. Always the same side facing you and the same spot (front, top, right): `R' D' R D` twice turns the corner there, and only the top layer is turned to bring the next one. The rest of the cube looks messed up in between, as the guide warns; the app says so, keeps the view still and the stage bar doesn't drop, and at the end the cube comes back by itself.
- **White on top, then yellow on top:** as in the guides, the cube is shown with white on top for the first two layers and turned over for the last one. It turns by itself to bring the faces to move in front of you, but it respects the view you choose with your fingers or with the cube button. For a layer whose face can't be seen (the bottom one, or one at the back), the arrows are stuck on its row of the visible faces around it.
- **Piece in focus:** the piece to move lights up and the rest of the cube is dimmed. A pink frame marks its slot.
- **Arrow on the cube:** the face you have to turn shows an arrow with the direction of the turn, and the turns appear below as letters so you learn the notation along the way.
- **It corrects you, without punishing valid routes:** if a turn of yours in the middle of a step leads nowhere, it asks you to undo it. But if the step can be solved another way that is just as good (turning the layer the other way, or handling a piece on the diagonal through the face next to it), it accepts that and follows you along that route. It measures everything against the centers: if a middle layer or two layers moved them, it works the step out with the cube held that way. If a step comes apart, at the guided level it shows the turn that undoes your last one.
- **A light panel:** under the cube there is only one line with the lesson (a picture of its goal, its name, the help level and how many you have done), the message and the turns, split into the groups the guides use (`F · R U R' U' · F'`). That leaves room for a bigger cube. Tapping the line opens the list: the help level, the seven stages with a picture of each goal and, under *More practice*, the other three. When an exercise is done, the new-exercise button under the cube lights up.
- **Three help levels:** *Guided* (piece, slot, arrow and turns), *Piece only* (piece and slot, no turns) and *No help* (it only tells you when the layer is complete), chosen in the lesson list. With less help, while an algorithm takes the solved part apart for a few turns, the app waits instead of complaining.
- **Full solve:** a normal scramble, solved with the seven stages. Help only comes when you ask for it: each tap of **HINT** shows a bit more of the current step (which piece → where it goes, or what case it is in the last layer → the turns, guided). At the end it says how many hints you used. It is the bridge to Challenge.
- **Repeat:** starting from a solved cube, one algorithm of the method again and again. The cube comes apart and, after a few repetitions (6 for most of them), it comes back by itself. It is for learning the algorithm by heart; with *Piece only* you do it from memory. If you close the app halfway, it goes on with the same algorithm.
- **Recognize:** the cube shows a case from one of the lessons and you choose which one it is among 2 or 3 options (where the white sticker points, which way the edge goes up, the yellow shape on top…). Then the app shows that case's turns. You can turn the cube to look; where an answer names a side, it comes back to the question's view when you let go. The score is kept.

#### The 7 stages

| # | Stage | Lesson |
| --- | --- | --- |
| 1 | White cross | ✅ Ready |
| 2 | White corners | ✅ Ready |
| 3 | Second layer | ✅ Ready |
| 4 | Yellow cross | ✅ Ready |
| 5 | Yellow edges | ✅ Ready |
| 6 | Yellow corners in place | ✅ Ready |
| 7 | Yellow corners oriented | ✅ Ready |

### 🏁 CFOP for beginners
The method most speedcubers use, chosen at the top of the lesson list (**Layer by layer · CFOP (beginner)**) and shown with yellow on top, as the guides hold it. Six lessons: **1 · Cross**, the white cross at the bottom all at once, in as few turns as you can; **2 · F2L**, the first two layers, one corner-and-edge pair at a time; and the last layer in four looks, with 15 algorithms: **3 · OLL cross**, **4 · OLL face**, **5 · PLL corners** and **6 · PLL edges**. The cross and F2L have no recipe: the app searches for the way (in F2L, the turns a person would make: the yellow layer and the faces of the slot) and follows any turn of yours that brings the cross or the pair closer. CFOP has its own full solve with hints, Repeat and Recognize, and its sheet in Help · Algorithms.

### 🌍 Languages
English and Spanish for now. The app picks the language of your browser (English if it doesn't have yours) and you can change it in **Help**. Adding a language is just adding a translation file: see [Adding a language](#adding-a-language).

### 🧊 2×2 cube
A button next to the title switches between 3×3 and 2×2 in Challenge. Each size keeps its own cube, time and record. On the 2×2 the turns menu has the faces and the whole cube (it has no middle layers). Practice uses the 3×3.

### And also
- **Looks:** at the bottom of **Help**, four pictures choose the look of the cube: the classic cube with stickers; stickerless, made to look like a real one (matte colored plastic, a white light, shade in the gaps between pieces and the real shape of its pieces); a sphere, the same puzzle cut out of a ball (corners show three colors and edges two, as on a real puzzle ball); or the sphere in colored plastic, with no stickers. Everything works the same with all four, on the 3×3 and the 2×2, and the choice is saved.
- **Inside the cube:** in **Help**, the **LOOK INSIDE** button makes the edges and corners fly away and leaves the core: a hub with six arms, with a center screwed onto each one. The centers never move relative to each other, so each one tells the color of its face. On the 2×2 the core is a ball. And with two fingers you can open the cube a little, as a real one gives when you pull it: spread them on the cube and the pieces around the point between your fingers come out toward it, the further the harder, showing the core's arms in the gaps; let go and they snap back with a click. Turning the cube with two fingers never opens it: it opens only when you spread them before turning.
- **Back swipe:** on phones, a swipe from the side of the screen no longer closes the app by accident: it closes whatever is open (Help, the turns menu, the lesson list) or, over the cube, says to swipe again to leave.
- **Another way:** in a guided step, if you leave the plan, the app looks at the cube after each of your turns. If you are on the way of one of the step's routes (the recipe from the other side too, whole or only some of its groups), it follows you along it; with three turns or fewer left, any turn that brings the step closer to done is fine too (if it still fits in the plan's turns), and the app gives you the rest; in the CFOP cross and F2L, which have no recipe, that holds at any point of the step. A turn of two layers counts as the face turn it equals, and D' where it says D goes on with D2. Any other turn in the middle of a step has to be undone, even if it takes nothing apart.
- Turn the faces by dragging with your finger (a middle row or column turns that middle layer), or use the **TURNS** menu with the notation, in three groups: faces (R, U', F2…), two layers (r, u…) and the middle layers and whole cube (M, E, S, x, y, z; the whole-cube turns turn the view).
- Drag outside the cube to rotate it as a whole. With two fingers, moving them rotates the cube and twisting them turns it on the screen, like a knob, from any position (and spreading them opens it); the box in the corner shows the side you can't see.
- **Help:** how to use the app, the notation with a drawing of each turn as the guides draw it (U moves the top row to the left, R the right column up…, and also M, r, x…), and an **Algorithms** sheet: every algorithm of the chosen method, stage by stage, written the way the guide holds the cube, with its groups, when to use it and from which side and, for the last layer, a *before → after* seen from above. Pinch **Help** with two fingers (or Ctrl and the mouse wheel) to make its text and drawings bigger or smaller; they rearrange themselves, and the size is saved.
- Your progress is saved on its own, in your browser (progress saved by older versions is kept). A saved cube that can't exist (a damaged save) is not loaded: that mode starts solved and the app says so.
- **Visit counter:** the app counts visits with [GoatCounter](https://www.goatcounter.com), with no cookies and no personal data: the IP address only tells unique visitors and countries apart, and it is not kept. The visits go through a small Cloudflare Worker of the app (`worker/`), so they are counted even with an ad blocker.
- There is a secret hidden for whoever solves the cube. 😉

---

## 📲 Install it on your phone

It works in the browser and it can also be **installed as an app**. Once installed, it opens offline, and on a connection that doesn't answer (a Wi-Fi without internet) it opens from what it saved after 3 seconds.

| Android (Chrome) | iPhone (Safari) |
| --- | --- |
| Open the app → menu **⋮** → **Install app** or **Add to Home screen** | Open the app → **Share** → **Add to Home Screen** |

---

## 🛠️ How it is built

- **No libraries:** plain HTML, CSS and JavaScript. Nothing to compile.
- **Own 3D engine** on WebGL, which only draws when something moves, to save battery.
- **Logic separated from drawing:** the cube state and the coach don't know the interface, so they can be tested on their own.
- **Generated exercises:** the coach starts from a solved cube, scrambles what the lesson doesn't use and takes the pieces you will practice out of place. That way every exercise has a solution.
- **Texts apart from code:** the interface never contains literal text; everything comes from `locales/` by key. The translations are plain JSON (data, never code) and may only use `<b>` and `<small>`: anything else is escaped, so a translation can't inject anything into the page.
- **PWA:** `manifest.webmanifest` and a *service worker* (`sw.js`) that keeps the app for use without internet.

### Repository contents

| File | What it is |
| --- | --- |
| `index.html` | The page: structure (its texts come from `locales/`) |
| `styles.css` | Visual design |
| `graphics_engine.js` | 3D engine (WebGL), scene, lights and animation of the layers |
| `cube_logic.js` | Cube state (one rotation per piece), every turn (faces, middle layers, two layers, whole cube), notation, the validity check of a cube and the stage detector |
| `algorithms.js` | Sequences of each method, in standard notation |
| `methods.js` | The solving methods as data: their stages, lessons, Algorithms sheet and goal pictures (layer by layer, CFOP) |
| `search.js` | Finds the ways for the steps with no recipe (the CFOP cross and F2L pairs: the shortest, or the one a person would make) and how far their goal is, with tables of distances |
| `coach.js` | The "teacher" of Practice: recognizes the case, offers equivalent routes and prepares exercises |
| `diagrams.js` | Small flat drawings, as SVG: each turn (Help) and the top layer seen from above (the algorithms' before → after and the goal of each lesson) |
| `game_controller.js` | Input (finger, buttons), Challenge, Practice, saving and main loop |
| `i18n.js` | Language module: loads the translations, looks up texts by key, plurals, escaping, language detection |
| `locales/languages.json` | The list of available languages |
| `locales/en.json`, `locales/es.json` | The texts of each language (one plain JSON file per language) |
| `sw.js` | Service worker: keeps the app for offline use, and opens it from there when the network doesn't answer in time |
| `v.js` | The visit counter's script: GoatCounter's official `count.js`, unchanged |
| `worker/` | The Cloudflare Worker that passes the visits on to GoatCounter (`worker/README.md` says how to deploy it) |
| `manifest.webmanifest` | Data to install it as an app |
| `orbitron.woff` | Font of the titles |
| `icon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` | Icons |
| `tests/cube.test.js` | Browser-free test of the cube logic on its own: identities of a real cube, notation, valid and impossible cubes, old saves |
| `tests/lessons.test.js` | Browser-free test: solves hundreds of exercises of every registered lesson |
| `tests/i18n.test.js` | Browser-free test: every language is complete and consistent |
| `tests/worker.test.js` | Browser-free test of the visit counter's Worker: which sites it takes visits from and what it sends to GoatCounter |
| `tests/sw.test.js` | Browser-free test of the service worker: when it opens the app from the network and when from what it saved |
| `TODO.md` | What is missing: lessons, other methods and languages |
| `screenshots/` | Images for this README |

### Running it on your computer

The app loads its texts with `fetch`, so it needs to be served by a web server (opening `index.html` as a file doesn't work). With Python installed:

```bash
python -m http.server 8123
```

Then open `http://localhost:8123`. With `?debug=true` at the end, scrambling messes up a single turn and progress is saved separately.

### Tests

```bash
node tests/cube.test.js
node tests/lessons.test.js
node tests/i18n.test.js
node tests/worker.test.js
node tests/sw.test.js
```

The first one checks the cube logic with facts any real cube obeys (each face turned four times gives the same cube, `R U R' U'` comes back after 6 repetitions, `M` is `R L' x'`…) and that a cube that can't exist is refused. The second one goes through every lesson that exists, so it also works for the ones that get added. The third one goes through every language in `locales/` and also checks that translations can't inject markup. The fourth one runs the visit counter's Worker against a fake GoatCounter. The fifth one runs the service worker with a fake network, cache and clock.

### Adding a language

1. Copy `locales/en.json` to `locales/xx.json` (`xx` = language code, for example `pt` or `fr`) and translate the texts. Keep the keys and the `{parameters}` as they are; plurals have the forms of the language (`one`, `few`, `other`…); only `<b>` and `<small>` are allowed.
2. Add `"xx": "Name of the language"` to `locales/languages.json` and `'./locales/xx.json'` to the `FILES` list of `sw.js`.
3. Run `node tests/i18n.test.js`: it tells you if any key, parameter or file is missing.

A translation is a plain data file: no programming is needed, and it can never run code in the app.

### Publishing a new version

Change the number in `index.html` (`data-version`, the `<title>` and the footer), in `CACHE` in `sw.js`, and in the version badge of both READMEs.

The page is published with **GitHub Pages** from the `main` branch.

---

## 🙌 Credits

- Design and development: **byarcy** · © 2026
- [Orbitron](https://fonts.google.com/specimen/Orbitron) font, under the SIL Open Font License.
