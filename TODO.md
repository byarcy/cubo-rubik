# TODO

Living list of what is missing. When something is finished it is deleted from here and stays in the version history.

## Practice lessons

Done: the seven lessons of the layer-by-layer method (white cross, white corners, second layer, yellow cross, yellow edges, yellow corners in place, yellow corners turned), Full solve with hints (v0.39), the drills Repeat and Recognize (v0.39), turn groups and the yellow-cross fix (v0.40), and in v0.41 the Notation drawings and the Algorithms sheet in Help, and a lighter practice panel (one lesson line with a picture of its goal, the lesson list in a drawer, a bigger cube). Next:

- [ ] Full solve: keep a record (time, turns and hints of each solve) to see progress.
- [ ] Recognize: add the remaining cases (white corner in the wrong slot, edge flipped in the middle layer) and the yellow-corner twists of lesson 7.
- [ ] 2×2 practice: the hard part is done (since v0.42 "solved" and "in place" are measured against one corner, so turning the left face is the same as turning the right one plus the whole cube). Missing: allow Practice on the 2×2 (today switching to Practice forces the 3×3), lessons for it that reuse the white-corner and last-layer corner ones, and coach cases that don't rely on centers.

Every new lesson is added to `COACH.LESSONS` and must pass `node tests/lessons.test.js`.
Its texts go in `locales/en.json` and every other language (`node tests/i18n.test.js` complains if one is missing).

## Sturdier Practice: judge the turn by the cube (done, v0.57 to v0.60)

**CFOP was hidden from v0.47 to v0.59** (`draft:true` in `methods.js`; the app offers `METHODS.OPEN`, and adding `?lab` to the address shows the drafts too, a way to try a method on a phone that stays for the next ones). A save left in CFOP went back to layer by layer and kept its exercises done. Since v0.60 it is offered again.

Why: the guided practice did not accept turns that are as good as the coach's own. Measured with scripts that play every lesson:

- **F2L:** in 52% of the steps another first turn starts a route just as short (the pair goes in from the other side), and after it the coach says "broken" in 92% of those cases, because for a moment the cross is not solved.
- **CFOP cross:** in 20% of the positions in the middle of a plan another turn is just as good (two opposite faces in the other order, mostly) and it is marked wrong.
- **Layer by layer** has the same gap, smaller: in 7% of the positions in the middle of a white-corner plan (`cornerOut`: after taking the corner out, it can go in from either side).

The causes are in the base, not in CFOP:

1. The interface decides whether a turn is right by comparing letters with one fixed list (`practiceMove` in `game_controller.js`); other routes count only on the first turn, and only the ones each lesson wrote by hand (`alt`). That was enough for recipes; it is not for steps with many good ways.
2. A step has no goal as data: `step()` gives turns, and what they are for is hidden in its code, so nobody can ask "does this turn still lead there in time?".
3. "Broken" is a fixed condition (the cross solved, the layer solved) that is false in the middle of any good insertion.
4. F2L does not stay with a pair (`f2lStep` ignores the piece in progress) and its routes are a computer's, not a person's (`L2 F2 L2 F2`).

Done (v0.47) · **Another way.** When you leave the plan of a guided step, the coach looks at the cube instead of only asking to undo (`COACH.mark`, `where` and `settled` in `coach.js`; `practiceAfter` in `game_controller.js`): if your turns left the cube where the plan has it (three quarter turns the other way, two opposite faces in the other order), it goes on from that turn; if nothing that was in place is lost and the coach knows how to go on, it looks again and gives the next step; otherwise it still asks to undo (in the middle of a recipe, for example). It had never been there: since v0.30 leaving the plan always meant undoing, and v0.33 only added other routes on the first turn. `tests/lessons.test.js` checks it in every lesson (a piece put in its place by another way is always accepted). Since v0.57 the referee (phase 1, below) does it turn by turn, turns of two layers included, and `where` is gone; since v0.58 `settled` is gone too: in the middle of a step, a turn that leads nowhere asks to undo even if nothing was lost.

Plan (each phase leaves the app working; CFOP stays hidden until the last one):

- [x] **Phase 1 · A referee in the coach (done, v0.57 and v0.58, checked on a phone).** When you leave the plan of a guided step, `COACH.judge` (in `coach.js`) looks at the cube after your turns, against the centers and without the spin of the centers (so a turn of two layers is the face turn it equals, and a half turn is two quarters). On the way of one of the step's routes (the plan, its other routes, the recipe's mirror images, whole or only some of its groups, each one checked by trying it, and any of them with two opposite faces in the other order), the step goes on along it. With three turns or fewer left, a turn of yours that brings the step's goal closer (from the cube before it, the goal is one turn further than from the cube after it; found by trying every turn, a few ms) is followed too, along the shortest way from there, if that fits in the plan's turns. In v0.57 it was enough that the goal could still be reached within the plan's turns, but the recipes put back what their first turn moved even when nothing there is in place yet, so near their end a turn that did nothing still fitted and got the note "Another way" (found on a phone; fixed in v0.58). In the middle of one of a route's turns (D' where it says D), it goes on with what is left. The goal comes from the step's case: a piece goes in (that piece in its place), a piece goes down (in the yellow layer), or else the cube as the plan leaves it; always without losing what was in place. The step is done when your last turn reaches its goal (a turn that only keeps a goal already reached is not one). `practiceAfter` in `game_controller.js` asks the referee first; if it finds nothing, in the middle of a step it asks to undo, and before the step starts the coach looks at the cube again. "That turn wasn't it" waits until the cube stops. The measuring scripts became a test in `tests/lessons.test.js`: a few turns before the end of a step that places a piece or takes one down, every face turn that brings the goal closer must get a way on no longer than the plan's, and following it must end the step; a face turn that doesn't must never be taken as another way. Measured with the same script on 15 exercises per lesson: before, such turns were turned down or made the coach look again with a longer plan in the white cross, the white corners and (all of them) the second layer; now none. Left for phase 2 (done in v0.59): the goal of the CFOP cross and F2L steps was still the cube as the plan leaves it, so only their routes and partial turns counted.
- [x] **Phase 2 · Cross and F2L on the referee (done, v0.59).** The steps with no recipe are measured by `search.js` (`measureOf` in `coach.js`): the referee knows their goal (the cross; or the cross, the pairs that were in and the pair in progress) and how many turns away it is, so at any point of the step, not only near its end, a turn of yours that brings it one turn nearer is followed, along the coach's way from there. F2L stays with its pair until it is in and the cross is back, and its way is the one a person would make (`f2lRoute` in `search.js`): the yellow layer and the faces of the slot, plus those of a slot where a piece of the pair is stuck and the side of a cross edge that is out, quarter turns first, if it is at most two turns longer than the shortest (that search gives up after 40 000 positions, and then the shortest is used; on 1 600 positions it never changed the way). "It came apart" in F2L only means the cross is more than two turns away without turning the white face (a turn of the white face counts as far): in the middle of an insertion (R U R') the cross is moved for a moment, and the way puts it back. In the full CFOP solve the coach also stays in F2L, with the same pair, meanwhile (measured on 686 positions in the middle of a way with the cross moved: all but 6, ways that take the cross more than two turns away, 8 of 599 ways; there the hint puts the cross back first). The search got faster: the pair tables are per set of turns (a few hundred positions each, so the person-like search has a close guess), and the cross has its own table without turning its face; both distance tables are built in about 0.1 s on a computer. Measured turn by turn on 40 cross exercises and 3 F2L ones: every turn that brings the goal closer is followed (before, in F2L they ended in "it came apart" or "undo") and none that doesn't; the slowest judgment in F2L is about 0.1 s on a computer. `tests/lessons.test.js` now checks the cross and F2L like the steps with a piece (in F2L without turning the white face, and the way on may be a turn or two longer than the plan); a copy with the referee broken on purpose (taking every turn, or measuring nothing) fails it.
- [x] **Phase 3 · Open CFOP again (done, v0.60).** `draft` is gone from `cfop` in `methods.js`, so the method selector is back at the top of the lesson list for everybody, and the README describes CFOP again. It was not tried with `?lab` on a phone first: it was published right after phase 2, and what to check is in "Pending checks".

## Other methods (CFOP, Roux, ZZ)

The condition to start is met: the seven lessons of the layer-by-layer method are done, so it is clear what methods share. Where things stand:

- **Exercise types:** Repeat (an algorithm until the cube comes back) and Recognize (choose the case) already exist and work for any algorithm.
- **Focus on groups:** several pieces can already be lit at once (the yellow shape, the edges in place). Missing: lighting only some stickers (the yellow ones in OLL).
- **Turns (phase 2, done):** the cube logic knows `M E S`, `r`/`Rw` and `x y z` and measures "solved" against the centers (v0.42). On the screen, the turns menu has three groups (faces, two layers, middle layers and the whole cube); dragging a middle row or column turns that middle layer; `x y z` turn the view, not the pieces, so lessons and stages are not affected; and every turn has its drawing in `DIAGRAMS.turn` and in Help · Notation. In a layer-by-layer lesson a middle-layer turn is just a turn that is not in the plan (the coach asks to undo it).
- **Methods as data (phase 1, done):** `methods.js` has each method's stages, lessons, Algorithms sheet and goal pictures; the stage bar, the lesson picker, Help · Algorithms and the pictures are built from it, and the stages left the cube logic. Every message follows the rule `msg.<lesson>.<case>` (`tests/lessons.test.js` checks that every case has one), and saved progress is kept per method (older saves are upgraded). Still only for layers, inside the coach: `REPEAT` and `QUIZ` (which algorithms to repeat and which cases to recognize), and which lessons are shown with yellow on top (`yellowUp` in `COACH.LESSONS`).

Plan, in this order (each phase leaves the app working). Next:

- **Phase 3a · CFOP last layer in two looks (done, v0.43).** A method selector in the lesson list (Layer by layer · CFOP); `ALGORITHMS.cfop` has 15 face-only algorithms written as the guides write them (verified by simulation; the Z perm needs a final U2); the `cfop` method in `methods.js` (6 stages, its sheet and pictures); four lessons in `coach.js` (OLL cross with 2 algorithms, OLL face with 7, PLL corners with the T and Y perms, PLL edges with the U, H and Z perms), each passing 300 exercises with every case; Help · Algorithms shows each method's sheet. Still layer-only: Full solve, Repeat and Recognize.
- **Phase 3b · CFOP cross and F2L (done, v0.44).** `search.js` finds the shortest ways for the intuitive steps: it only follows the pieces that matter, with tables of distances (the cross table is built the first time, in about 0.2 s; an F2L pair takes about 5 ms). Lesson **1 · Cross** gives the whole cross at the bottom in the fewest turns (4 to 7 in practice, never more than 8); lesson **2 · F2L** puts in, each time, the pair that goes in with the fewest turns (3 to 8) without breaking the cross or the pairs already in. CFOP now has its six lessons.
- **Phase 3c · Full solve, Repeat and Recognize for CFOP (done, v0.46).** They are made by factories that work for any method (`makeRepeat`, `makeQuiz` in `coach.js`), and the interface knows them by their kind (solve, loop, quiz), not by their name. CFOP Full solve: a scrambled cube with the six lessons and hints (300 solves in the tests, about 9 steps each). Repeat: the 15 OLL and PLL algorithms (they come back after 2 to 6 repetitions). Recognize: the OLL cross, the seven OLL corner cases, the two PLL corner cases and the four PLL edge cases (with more than three cases, the options are the answer and two others).
- [ ] **CFOP, next (after "Sturdier Practice", above).** The app is for beginners, so CFOP follows the path most people take, and each part opens only when the one before it works:
  1. The beginner CFOP that is already there (last layer in four looks), with its own algorithm for the dot of the yellow cross: two-look OLL is usually taught with 10 algorithms, and today the dot is the line and the L one after the other (9).
  2. F2L taught by its cases (today the coach gives the shortest turns for each pair, but doesn't name the case or teach how to see it), and lighting only the yellow stickers in OLL.
  3. Only then, as optional practice for whoever wants to go faster: full PLL first (21 cases in one look: fewer, and easier to recognize), then full OLL (57). Repeat and Recognize already work for any algorithm, so each set is mostly its algorithms, texts and pictures, with filters in the sheet; they must not get in the way of a beginner (not in the main lessons).
- [ ] **Phase 4 · ZZ and Roux.** ZZ needs a new idea, edge orientation (good and bad edges); Roux needs `M` and blocks (two 1×2×3 blocks, then the corners, then only `M` and `U`). The full sets of CFOP (21 PLL, 57 OLL, the 41 F2L cases) are in "CFOP, next", above.

`ALGORITHMS.roux` and `zz` are empty, waiting for phase 4.

## Sturdier cube logic

Done (v0.42). Phase A: `tests/cube.test.js` checks the logic on its own (identities of real cubes, notation, valid and impossible snapshots); a saved cube that can't exist is refused and the app says so; the coach tries turns with `CUBE.withSnapshot`, which always leaves the cube as it was; half turns are split into quarter turns in a single place (`CUBE.move`); and the cube is never an empty list. Phase B: the state is one rotation per piece (its position follows from it, and the centers keep their spin: the logo on the white center turns with U); the stickers are worked out from it, so the rest of the app reads them as before; saves made up to v0.41 (one entry per sticker) still load. Phase C: every turn is an axis, its layers and its sign (`CUBE.TURNS`): faces, middle layers `M E S`, two layers `r`/`Rw`… and the whole cube `x y z`; the notation reads them as guides and websites write them (brackets, no spaces, ’, `R2'`); "solved" and "in place" are measured against the centers (`CUBE.frame`; on the 2×2, against one corner), so a turned cube is still solved; the validity check allows moved centers; and the 3D cube can animate several layers at once.

The last step, taking the stages out of the logic, was done with phase 1 of "Other methods".

Done (not published yet): the coach works against the centers. Every lesson step is wrapped (`againstCenters` in `coach.js`): if the centers have moved, the step is worked out on a copy turned as a whole until they are back (one of the 24 ways of holding the cube, `COACH.HOLDS`), and its turns and spot are turned back to the real cube. The turn groups are recognized however the cube is held (a lookup table built once, which also made the tests faster), and `tests/lessons.test.js` turns the whole cube at random during the exercises. Also faster (measured, same results step by step on 7 383 steps of every lesson): every position and direction is one of 27 shared vectors and a quarter turn of each is looked up; `CUBE.withSnapshot` keeps and puts back references instead of copying; the pieces of each layer and each algorithm's turns are worked out once. A full solve takes about 8 ms per exercise instead of 21, and the three test files run in about 22 s.

- [ ] **2×2 practice on top of this.** On the 2×2 the frame is one corner, so with `againstCenters` the corner lessons can work on it; what is left is in "Practice lessons".

## Skins

Done (v0.48): the look of the cube is chosen by its picture at the bottom of Help (no text, the name is only for screen
readers) and saved with the game. Two skins: the classic cube and the **sphere**, the same puzzle cut out of a ball
(`sphereBody`, `sphereOutline` and `sphereSticker` in `graphics_engine.js`; sizes in `LOOK.sphere`). Each piece is its
cell of the grid cut by the ball with soft edges, so the layers still turn on flat cuts; its stickers are the parts of the
ball nearest each face. The marks of Practice (slot frame, arrows) are laid on the ball. Next:

Done (v0.49): **stickerless**, each piece all in colored plastic (no black body, so the lines between pieces
show the color too; `plainParts` in `graphics_engine.js`). In v0.50 it was made to look like photos of a real one
(`LOOK.plain`): its own colors, a white studio light instead of the neon one, matte plastic with no glow, shade in the
gaps (vertex colors), pieces that almost touch, and the real shape (`plainBox`: edges barely rounded, except the ones
between two inner sides, so each face has big round corners toward the inside and a dark hole where four pieces meet).
Each kind of piece is made once and turned (`plainShape`), about 90 ms on a desktop.

Done (v0.61): **stickerless sphere**, the ball in colored plastic (`ballParts` in `graphics_engine.js`). The body of
each ball piece (`sphereBody`, shared with the sphere) is split exactly among its faces, as the ball's stickers are: the
line between two colors is a plane through the middle of the ball, and the triangles on it are cut along it. It has the
stickerless colors, light and shade. About 150 ms on a desktop the first time for each size. The four pictures in Help
shrink on narrow screens.

Done (v0.63, fixed for real in v0.64): **no more black bites on the ball's stickers.** In the middle of their sides
the black piece under them showed through (worst on the 2×2, whose stickers are bigger). The cause: the outline of a
sticker had points only at its round corners, so each side was one long straight line, under the curve of the ball.
`sphereOutline` now adds a point every 0.04 along the sides, and the stickers are back at 0.015 above the ball (v0.63
had only lifted them to 0.03, which hid it on the 3×3 alone). Checked by casting rays from the camera over the whole
cube, 3×3 and 2×2: no sticker is behind the black body anywhere.

Done (v0.62): **smoother ball pieces** (both sphere skins). Their soft edges looked wavy on a phone (and the stickerless
sphere's shade made it worse): the box whose points are pulled onto a piece reaches past the ball, and its few points
there were stretched around the edge. Now the box points outside the ball are first brought onto it (toward the
middle), so the edges get points spread evenly around them, and the box is a little finer (`LOOK.sphere.seg`, 16
instead of 14: about a third more triangles, only with the sphere skins).

- [ ] More skins: white body, high contrast (easier to tell apart).

## A realistic core (done, v0.61 and v0.62)

Until v0.60 there was no core: the 3×3 was 26 rounded boxes (`makePiece` in `graphics_engine.js`), solid to the middle.
The core is hidden at rest, so it is only drawn when it can be seen (nothing more to draw while playing).

What a real one is like: a hub in the middle with six arms; each center is a cap on a tube that slides over its arm, held
by a screw and a spring, so it can spin but never leaves its place; the edges hold on under the rims of the centers, and
the corners under the edges. The 2×2 has no visible centers: its core is a ball with six hidden ones.

- [x] **Phase 1 · The core as a part of the scene (done, v0.61).** `M3.LatheGeometry` (a profile turned around an axis)
  gives the hub and the six arms, each with a soft root, a collar where the center sits and a rounded end (the screws came in
  v0.62, below). The `core` group in `GraphicsEngine` is built
  with the pieces (`LOOK.core`: sizes and plastic; grey for the classic cube and the sphere, light grey for the
  stickerless skins). It follows the centers, not the pieces: `setCoreFrame(CUBE.frame())` (on the 2×2, the reference
  corner) after every change, and `animateLayer` takes it along in a turn of a middle layer or of the whole cube (then it
  is snapped to the nearest quarter turn), so it stays still in a face turn. On the 2×2, only the ball.
- [x] **Phase 2 · "Inside the cube", for beginners (done, v0.61).** In Help (How to use, after the list): a short
  paragraph and the LOOK INSIDE button. The edges and corners fly out along their directions and shrink to nothing, the
  centers move a little apart, and only the core with its six centers is left. (A first try only slid the pieces half a
  piece away, but then the front corner hid the core from every view.) A card under the cube says what a beginner needs:
  the centers never move relative to each other, so each one tells the color of its face (on the 2×2: choose a corner and
  solve around it); DONE puts everything back. It changes nothing in the cube's logic, so it works scrambled, with any
  skin and in any mode, and any other button closes it at once and does its job. It is not offered at the start of
  lesson 1 (yet).
- [x] **More detail (done, v0.62).** A seam around the hub (where the two halves of a real one meet); each arm ends in a
  socket with a hole, and a steel screw with its thread goes from there up into the center, so the screws show when the
  centers rise. The 2×2 ball has six low round studs, one on each side. Built once (`coreGeometries`), drawn only when
  the core shows.
- [x] **Opening it with two fingers (done, v0.62; made real in v0.63 and v0.64).** As you pull a real cube apart: the
  pieces around the point between the fingers come out toward it, and so in every direction, the further the harder
  (as springs give), and the gaps show the core's arms; off the cube, the side facing you comes out. Letting go, they
  snap back with a small bounce and a click (`pinchOpen`, `cubeAt` and `openFrame` in `game_controller.js`). In v0.62
  every piece moved out and the whole cube shrank, which looked like the pieces shrinking rather than opening; v0.63
  pulled the two outer layers along the fingers and still made the cube a little smaller, so the middle layer seemed
  to shrink and the cube to go away. v0.64 keeps the cube's size, and two other ways (each finger holding its layer,
  and v0.63's) were tried on a phone against this one before it was kept. No turns while it is open, and any button
  closes it at once.
  A two-finger gesture either turns the cube or opens it, never both (since v0.64): fingers always move a little apart
  while they turn it, and v0.63 opened the cube from 0.8% further apart, so almost every turn with two fingers also
  opened it a little and turned it while open. Now it opens only when the fingers spread 10% before having twisted
  15° or slid 30 px (`OPEN_START`, `TURN_TWIST`, `TURN_SLIDE`); once turning or open, the gesture stays so until the
  fingers are lifted, and letting go of an opening never sets the cube spinning.
- [ ] **Phase 3 (optional) · Real inner shapes.** Hollow pieces with their feet (edges under the
  centers, corners under the edges) would show, in the middle of a turn, the round track of the layer and a glimpse of
  the core instead of flat faces. The costliest one: new shapes for the four skins and more triangles to draw on a
  phone, so measure first.

Checks: the tests don't draw, so each phase was checked in the browser pane (the core follows M, E, S, r and x; the inside
view on the 3×3 and the 2×2, with the classic cube and the stickerless sphere; opening it with two fingers).
On a phone: see "Pending checks".

## Help for low vision and unsteady hands (done, v0.62)

Help can be made bigger or smaller by pinching it with two fingers (or Ctrl and the mouse wheel on a computer), from
0.85 to 1.8 times: the text and the drawings grow and rearrange themselves (CSS `zoom` on the tabs, the language row
and the panels, so the lines wrap again and the notation drawings go to one column), and what is under the fingers
stays there. It is saved. Only Help changes; the cube is not drawn meanwhile.

- [ ] Maybe: the same for the panel under the cube (the lesson text and the turns).

## Languages

Done: English is the main language and Spanish is the first translation (v0.34). Since v0.35 the translations are plain JSON files in `locales/` (data only, only `<b>` and `<small>` allowed), the language is detected from the browser (English if there is no match) and can be changed in Help; `node tests/i18n.test.js` checks that every language is complete and safe.

- [ ] Portuguese (`locales/pt.json`) and French (`locales/fr.json`): translate, then have a native speaker review them before publishing. French needs care with gender agreement in the piece names (arête, coin).
- [ ] More languages whenever someone wants to add one (README, "Adding a language": copy `en.json`, translate, list it in `languages.json` and `sw.js`).
- [ ] Languages with other scripts: the title font (Orbitron) only has Latin letters, so titles fall back to another font; right-to-left languages (Arabic, Hebrew) would need `dir="rtl"` and layout checks.
- [ ] README: the English one is the main one; add `README.pt.md` and `README.fr.md` together with those languages.
- [ ] The installed-app name and description (`manifest.webmanifest`) are static, so they stay in English.

## Visit counter

Done (v0.52): visits are counted even with an ad blocker. GoatCounter's script is kept with the app (`v.js`, the
official `count.js` unchanged) and sends each visit to our Cloudflare Worker (`worker/`), which records it with
GoatCounter's API, with the visitor's browser, language and IP address (for unique visitors and countries). Checked
in GoatCounter after a few days: visits show countries, languages and unique visitors.

## Offline and weak connections

Done (v0.54): on a connection that exists and doesn't answer (Wi-Fi without internet) the app opens from the cache after
3 seconds, instead of waiting for the network. The page still comes from the network first; when it is late, fails or
answers with an error, the saved page is given and the rest of that load comes from the cache too, so one load never
mixes files of two versions. A page that arrives late is not kept. `tests/sw.test.js` checks it, and it was checked on
a phone.
- [ ] Confirm on a real phone with the app installed: open it once online, close it, turn on airplane mode and open it again (it was checked in a desktop browser with the server off, v0.35).

## Code review fixes

Done (v0.53), from a review of the code (checked on a phone: the Challenge pauses when leaving the app, and the cube is
drawn on coming back after a while in the background):
- Leaving the app pauses the Challenge (before, only the save said paused, and the clock kept counting the time away).
  A last turn that ends after the pause still finishes the solve.
- The saved cube includes the turns still waiting in the queue, so it always matches the saved history and move count;
  a scramble cut short is saved finished, as ready.
- The 2×2 turns menu has no M, E, S (they turned nothing but started the clock) and no "two layers" (r only turned R);
  its last tab is "Whole cube" (x, y, z).
- The lesson list, the Algorithms sheet and the turns menu are built after loading, with the saved method and size.
- The cube is drawn again as soon as the phone gives back the drawing context; a size of 0 no longer breaks the camera.
- Recognize doesn't fail if no case could be prepared.

Left as it is, on purpose: the app always opens in Challenge (Practice keeps its cube, not its undo history). Not done:
checking that a scramble doesn't end solved (about one in millions on the 2×2).

## Practice review fixes

Done (v0.55), from a review of Practice mode (checked on a phone):
- The texts no longer say "these N turns" where the turns aren't shown (levels 2 and 3, hints): they name the
  algorithm and its length. In Full solve, a last-layer step has no piece or spot to frame, so its second hint is
  "what case it is" instead of "where it goes".
- A turn from the turns menu, or an undo, tapped while the cube is still turning waits until it stops. Before, the
  coach judged it against the step that was ending, and a right turn could end in "it came apart".
- With less help, the coach waits for an algorithm to put the solved part back for as many turns as the method's
  longest algorithm (10 in layer by layer, 22 in CFOP), counted net: an undo takes a turn back instead of adding one.
- Repeat saves which algorithm it is, so opening the app again goes on with it (before, any algorithm but the first
  one started a new exercise). A save from before is recognized by the cube.
- Repeat ends only when the cube comes back at the end of the last repetition. Before, a wrong turn (or the first
  turns) undone back to the start also left the cube solved, and it was counted as done.
- The stage bar has as many columns as the method has stages.
- "It came apart" also mentions New exercise, and at the guided level it shows the turn that undoes the last one
  (letter and arrow). Turns of two layers or of a middle layer get their own letter there (before, "undefined"), and
  an arrow only on a face.

Done (v0.56), the rest of that review (checked on a phone):
- A layer whose face can't be seen (at the bottom of the view, at the back or on the hidden side) gets the straight
  arrows on the visible faces around it, whichever face it is. Before, only U or D of the model got them, so after
  turning the cube over with x or z the round arrow was drawn under the cube. While you turn the cube, the arrows
  switch between round and straight as a face comes into view.
- Recognize: in the lessons whose answers name a side (white cross, white corners, second layer) you can still turn
  the cube to look, and when you let go it comes back to the question's view, so "right" and "left" are the ones on
  the screen. Its score (right answers of all answers) is saved.

Ideas left from that review:
- [ ] A "watch the step" button that plays the turns slowly and puts them back.
- [ ] Lighting only some stickers (the yellow ones in the last layer).

## Pending checks

- [ ] Check on a real phone: a few lessons, the 2×2, and dragging a middle row with a finger (in the browser pane, with a mouse, the turns menu groups, x, dragging the middle column, Undo and the drawings of Help · Notation were checked, v0.43).
- [ ] Check on a real phone (v0.48 to v0.50): the sphere, the stickerless cube (turning, the marks of Practice, the 2×2) and the back swipe from the side of the screen (it closes what is open, warns over the cube, and a second swipe leaves).
- [ ] Check on a real phone (v0.59 and v0.60, CFOP): the method selector (Layer by layer · CFOP (beginner)) at the top of the lesson list, and going back and forth keeps each method's lessons done; in 1 · Cross and 2 · F2L, at the guided level, a turn other than the plan's that brings the cross or the pair closer goes on with the note "Another way: that works too"; in F2L, turning a side face before the step starts gives a new plan that begins by undoing it (not "it came apart"), and in the middle of a step a turn that leads nowhere asks to undo; the F2L turns look like a person's (the yellow layer and the faces of the slot); the first F2L exercise starts with no noticeable wait; lessons 3 to 6 and the CFOP sheet in Help · Algorithms; the full CFOP solve with hints (a hint asked in the middle of an insertion stays on the same pair), Repeat and Recognize.
- [ ] Check on a real phone (v0.61): Help · LOOK INSIDE on the 3×3 and the 2×2 (the pieces fly out, the core with its centers, the card, DONE, and another button closing it); the stickerless sphere on the 3×3 and the 2×2 (how long the first build takes, turning, the marks of Practice); the frame rate.
- [ ] Check on a real phone (v0.64): the 2×2 ball's stickers with no black bites; pulling the cube apart keeps its size and opens around the point between the fingers; turning it with two fingers never opens it, and an opening never turns it.
- [ ] Check on a real phone (v0.63): the ball's stickers have no black bites at their edges; opening the cube with two fingers pulls the layers apart (along the fingers, horizontal and vertical), and letting go snaps them back with a click.
- [ ] Check on a real phone (v0.62): the sphere skins' edges up close; turning the cube with two fingers; the screws in the inside view and the 2×2 studs; pinching Help bigger and smaller (and that the page itself doesn't zoom, on iPhone too).
- [ ] Retake the README screenshots: the current ones show lessons 1 and 2 in English and the interface before the light practice panel (v0.41).
