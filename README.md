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

## The four levels

| Level | House | Addresses | Time | Rooms swap | What is new |
| --- | --- | --- | --- | --- | --- |
| 1 | 3 x 3 | 3 | 90 s | every 8 s | Guided round (tutorial) |
| 2 | 3 x 3 | 5 | 85 s | every 5 s | More addresses, faster swaps |
| 3 | 3 x 3 | 5 | 85 s | every 4 s | Locked room. Find the key in another room first. |
| 4 | 4 x 4 | 6 | 110 s | every 3.5 s | Fragile parcel: a wrong drop ends the level |

On level 3 one of the addresses is a locked room, marked with a red border on the
plan. Its key is in another room that is not on your list. Walk into the key room
to take the key, then walk into the locked room.

On level 4 the parcel is fragile. A drop in a room that is not on your list breaks
it, and the level is over at once.

Winning a level takes you to the next one. Finish level 4 to complete the game.

## Controls

| Action | Keyboard | Phone or touch |
| --- | --- | --- |
| Turn left | Left arrow or A | Tap and hold "Turn left" |
| Turn right | Right arrow or D | Tap and hold "Turn right" |
| Turn around | Down arrow or S | (turn left or right twice) |
| Walk forward through the door in front | Up arrow or W | Tap "Walk forward" |
| Drop the parcel | Space or E | Tap "Drop parcel" |
| Start, next level, or try again | Space or Enter | Tap the button under the game |
| Restart the level | R | "Restart level" button |
| Open or close "How to play" | H or Escape | "How to play" button |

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

## License

All rights reserved.
