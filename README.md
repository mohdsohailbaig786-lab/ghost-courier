# Ghost Courier

A small browser game. You are a courier with a parcel bag and a list of delivery
addresses. The house you have to deliver in does not stay still: its rooms swap
their numbers now and then, so you have to remember where everything is and
deliver before the clock runs out.

## Start: the guided round

Level 1 starts with a guided round. It waits for you at each step, and the clock
does not run while you learn:

1. **Look.** Turn left or right. The plate on each door shows the number of the
   room behind it.
2. **Walk.** Walk forward through the door in front of you.
3. **Drop.** When you stand in a room on your list, drop the parcel. In the
   guided round a wrong drop costs no time.

A "How to play" button is always on screen. It opens a panel with the rules and
the keys. The game pauses while the panel is open.

## Picture guide

The start screen has a **Picture guide** button, and so does the **How to play**
panel. The guide is twenty panels, one step at a time, and it covers every feature
of the game. Each panel has a small drawing and one or two plain sentences:

1. The goal: deliver to every address on your list before the clock runs out.
2. The house plan: the rooms by number, and the rooms on your list.
3. Look at the door plate: the plate shows the room behind the door.
4. Left, right and behind: the side labels say door or wall.
5. Walk through a door into the next room.
6. Rooms swap only while you are not looking at them.
7. Drop the parcel: a wrong drop costs 10 seconds and 50 points.
8. Controls for the keyboard and for a phone.
9. Hints, pause and the speed bonus.
10. Later levels: locked rooms and keys, fragile parcels, and the 4 by 4 house.
11. Today's house: the same five-level house for everyone who plays today.
12. Today's house streak: win all five levels on a day to count it.
13. Rush mode: an endless run that gets harder, ending at the first lost house.
14. Badges: five badges, each earned once.
15. How badges are earned: the exact rule for each badge.
16. Share: copies one short line, or shows it in a box to copy by hand.
17. Three looks: Day, Night and Cosy.
18. Difficulty: time and how often rooms swap, on Easy, Normal and Hard.
19. Difficulty: addresses on levels 1 and 2, and a high score for each difficulty.
20. Sound and mute.

Use **Next** and **Back** to move, or tap a dot to go to that panel. The
keyboard arrow keys also move between panels. **Close** goes back to the start
screen, or to How to play if you opened the guide from there. The drawings are
made of inline SVG in the page, so the guide needs no image files and no internet
connection. The game is paused while the guide is open.

## Today's house

The start screen has a **Today's house** button next to the level 1 start button.
It plays the same house as everyone else who plays today: the layouts of all five
levels, and the order the rooms swap in, come from the date on your device (for
example 2026-12-11). Tomorrow brings a new house. The normal random game is still
there: start it with the usual button, and each game is different.

## Today's house streak

The start screen shows a streak for Today's house. It counts the days in a row on
which you won Today's house, that is, all five of its levels. Each day you win
it adds one to the streak. A day you miss starts the streak again at 1 the next
time you win. The days are counted by the date on your device, and the streak is
saved in this browser. It counts whatever difficulty you played on. Rush mode
does not change it. Winning a level of Today's house without finishing all five
does not count.

## House look

The start screen has three looks: **Day**, **Night** and **Cosy**. The look only
changes the colours of the page, the canvas, the walls, doors, floors and
frames. The rules, the layouts and the controls are the same in all three.
**Night** is the default and matches the original colours. Your choice is saved
in this browser.

## Difficulty

The start screen has three difficulties: **Easy**, **Normal** and **Hard**.
Your choice is saved in this browser.

- **Easy**: 30 per cent more time on the clock (level 1 has 117 s instead of 90 s),
  and the rooms swap 30 per cent more slowly. On levels 1 and 2 the house has one
  more address.
- **Normal**: the standard game, as described in the table below.
- **Hard**: 20 per cent less time on the clock, and the rooms swap 20 per cent
  faster. On levels 1 and 2 the house has one address fewer.

The time and the swap gap are scaled on all five levels by the same factor. The
number of addresses is changed only on levels 1 and 2, so levels 3 to 5 keep their
addresses. Today's house uses the same layouts for everyone; the difficulty only
changes how many addresses are taken from the layout, and how long you have.

Each difficulty keeps its own high score. Normal keeps the original high score
key, so a score you already have is still the Normal one. Rush mode ignores the
difficulty: it has its own endless rules and its own best score, as described
below.

## Rush mode

The start screen has a **Rush mode** button. Rush is an endless run through
houses that get harder one after another:

- Each house has more addresses (3, then 4, 5 and so on, up to half the rooms).
- The clock gets shorter, down to 30 seconds.
- The rooms swap faster, down to every 2 seconds.
- The house gets bigger: 3 x 3 for houses 1 to 3, 4 x 4 for houses 4 to 7, and
  5 x 5 from house 8.
- Locked rooms start at house 3 (one lock) and become two from house 6. The
  parcel is fragile from house 4 on.

Win a house and the next one starts; its points are added to the run. The first
house you lose ends the run. The best Rush score is saved in this browser under
its own key, separate from the normal high score, and the start screen shows it.
Rush houses do not give badges.

## Badges

Five badges are saved in this browser. Each one is earned once, a message shows
when you earn it, and the start screen lists the ones you have.

- **First delivery**: finish any level.
- **Clean hands**: finish a level with no wrong drops.
- **Three stars**: get three stars on any level.
- **Today's courier**: finish today's house.
- **House master**: finish the fifth level.

Clearing the browser's site data removes the badges.

## Share

The end screen of a level, and the end screen of a Rush run, have a **Share**
button. It copies one short line to the clipboard, with the level or the number
of Rush houses cleared, the score, the stars (for a level) and the date, for
example:

> Ghost Courier: level 1 done, 3 of 3 stars, score 1370 (2026-12-11).

If the browser does not allow copying, a box shows the same line, already
selected, so you can copy it by hand.

## Pause

Press the **Pause (P)** button or the P key to pause a level. While paused the
clock stops, the rooms stop swapping, and you cannot turn, walk or drop. Press P,
the Resume button, or the main button on the panel to carry on. The game also
pauses while the How to play panel is open.

## Hint

The **Hint** button shows the room and the door to head to next, for example
"Walk through the door on your left into Room 7." If you still need a key for a
locked room, the hint points to the key room first. Each level has one hint, and
it costs 5 seconds of the clock. A hint is not used up or charged when none can be
given from where you stand (for example, when you already stand in a room on your
list). The hint is not offered during the guided round of level 1.

## How to play

- At the start of each level you get a look at the house plan and your list.
  Level 1 starts when you press the button. Later levels count down a few seconds.
- A house is a square grid of rooms: 3 x 3 on levels 1 to 3, and 4 x 4 on level 4.
  Neighbouring rooms are joined by doors. Outside walls are solid.
- Turn to look at the wall you face. A door in front glows when you face it, and
  its plate shows the number of the room behind it. The side labels show whether
  there is a door on your left, your right or behind you.
- Walk through a door to go to the next room. The parcel hops when you walk.
- Rooms swap their numbers while you are not looking at them. The room you stand
  in and the room in front of you never move. Look away, then look back, and check.
- When you stand in a room on your list, drop the parcel. Each wrong drop costs
  10 seconds. Deliver to every address on the list before the time runs out.
- The end screen shows the time left and a star rating: one star for finishing,
  one more with no wrong drops, and one more with at least a third of the time left.

## Score

- Each delivery scores 100 points.
- Each wrong drop takes 50 points away. A level never scores below zero.
- Finishing a level adds a speed bonus: 10 points for each whole second left, shown
  on the end screen. A level with no wrong drops also adds 200 more.
- Hints and pausing do not change the score. A hint takes 5 seconds off the clock,
  so it also lowers the speed bonus.
- The score for the whole game adds up the levels you win. If a level is lost,
  its points are not kept. Play again after the last level starts a new game
  from level 1.
- The highest score is saved in this browser (in its local storage), so it is
  still there the next time you open the game. There is one high score for each
  difficulty. Clearing the browser's site data removes them.

## Sound

Sounds are made by the browser itself, so there are no sound files to download.

- A short blip for each turn.
- A soft chime for a correct drop.
- A low buzz for a wrong drop, or when a fragile parcel breaks.
- A short fanfare when you finish a level.

Sound starts only after your first tap or key press, because browsers do not
allow sound before that. Use the **Sound** button under the game to mute or
unmute. Your choice is saved in this browser.

## The five levels

| Level | House | Addresses | Time | Rooms swap | What is new |
| --- | --- | --- | --- | --- | --- |
| 1 | 3 x 3 | 3 | 90 s | every 8 s | Guided round (tutorial) |
| 2 | 3 x 3 | 5 | 85 s | every 5 s | More addresses, faster swaps |
| 3 | 3 x 3 | 5 | 85 s | every 4 s | Locked room. Find the key in another room first. |
| 4 | 4 x 4 | 6 | 110 s | every 3.5 s | Fragile parcel: a wrong drop ends the level |
| 5 | 4 x 4 | 7 | 95 s | every 3 s | Two locked rooms, each with its own key. Fragile parcel. |

On level 3 one of the addresses is a locked room, marked with a red border on the
plan. Its key is in another room that is not on your list. Walk into the key room
to take the key, then walk into the locked room.

On level 4 the parcel is fragile. A drop in a room that is not on your list breaks
it, and the level is over at once.

Level 5 is the hardest. It has two locked rooms, each with its own key, so you
may have to fetch a key and come back. The parcel is fragile, the clock is
shorter, and the rooms swap every 3 seconds.

The table shows Normal. On Easy and Hard the time and the swap gap change as
described in the Difficulty section, and the addresses change on levels 1 and 2.

Winning a level takes you to the next one. Finish level 5 to complete the game.

## Controls

| Action | Keyboard | Phone or touch |
| --- | --- | --- |
| Turn left | Left arrow or A | Tap and hold "Turn left" |
| Turn right | Right arrow or D | Tap and hold "Turn right" |
| Turn around | Down arrow or S | (turn left or right twice) |
| Walk forward through the door in front | Up arrow or W | Tap "Walk forward" |
| Drop the parcel | Space or E | Tap "Drop parcel" |
| Start, next level, or try again | Space or Enter | Tap the button under the game |
| Start today's house (start screen) | (none) | "Today's house" button |
| Start Rush mode (start screen) | (none) | "Rush mode" button |
| Pick the look or difficulty (start screen) | (none) | "Day", "Night", "Cosy", "Easy", "Normal" or "Hard" buttons |
| Copy the result line | (none) | "Share" button on the end screen |
| Pause or resume | P | "Pause" button |
| Hint (once per level, costs 5 s) | (none) | "Hint" button |
| Restart the level | R | "Restart level" button |
| Open or close "How to play" | H or Escape | "How to play" button |
| Open the picture guide | (none) | "Picture guide" button on the start screen or in How to play |
| Move between guide panels | Left or Right arrow | "Back" and "Next" buttons, or the dots |
| Close the picture guide | Escape | "Close" button |
| Mute or unmute sound | (none) | "Sound" button |

## How to run

No install and no internet connection are needed.

1. Download or clone this folder.
2. Open `index.html` in a web browser (double-click it, or use File > Open).
3. Play. On a phone, open the same file in the browser the same way.

The game is made of four files: `index.html` (the page), `style.css` (the look),
`game.js` (the game itself, including the rules and the drawing) and this README.

### Checks

The rules can be checked in Node without a browser, since `game.js` exports them
when it is loaded outside the page:

```
node -e "const g=require('./game.js'); console.log(g.LEVELS.length)"
```

The score, high score, mute setting and sound rules are exported the same way
(`levelScore`, `readHighScore`, `saveHighScore`, `readMuted`, `writeMuted`,
`createSound`). The sound engine takes a context factory, so a test can check that
nothing plays before the first tap without a real audio device.

The look, difficulty and streak rules are exported too: `LOOK_NAMES`, `readLook`,
`writeLook`, `DIFFICULTIES`, `difficultyOf`, `highScoreKey`, `levelConfig`
(the time, swap gap and addresses of a level for a difficulty),
`readDifficulty`, `writeDifficulty`, `readStreak`, `streakAfterWin`,
`currentStreak` and `previousDayKey`. `startLevel` takes the difficulty as its
fourth argument.

The badge, Rush and Share rules are exported too: `BADGES`, `readBadges`,
`badgesEarned`, `awardBadges` (these take a storage object, so a test can pass a
fake one), `rushHouse`, `newRush`, `recordRush`, `readRushBest`, `saveRushBest`,
and `shareText`.

## License

All rights reserved.
