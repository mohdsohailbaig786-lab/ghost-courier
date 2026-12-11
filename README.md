# Ghost Courier

A small browser game prototype. You are a courier with a parcel bag and a list
of delivery addresses. The house you have to deliver in does not stay still:
its rooms swap places now and then, so you have to remember where everything is
and deliver before the clock runs out.

## How to play

- At the start of each level you get a few seconds to study the house plan.
  The plan shows the room numbers, and the rooms on your list.
- The house is a 3 x 3 grid of rooms. Neighbouring rooms are joined by doors.
  Outside walls are solid.
- Turn to look at the wall you face. If there is a door, its plate shows the
  number of the room behind it. The labels on the sides show whether there is
  a door on your left, your right or behind you.
- Walk through a door to go to the next room.
- Rooms swap places while you are not looking at them. The room you stand in
  and the room in front of you never move. Look away, then look back, and check.
- When you stand in a room on your list, drop the parcel. Each wrong drop costs
  10 seconds.
- Deliver to every address on the list before the time runs out to win the level.
- There are two levels. Level 2 has five addresses, less time and faster swaps.

## Controls

| Action | Keyboard | Phone or touch |
| --- | --- | --- |
| Turn left | Left arrow or A | Tap and hold "Turn left" |
| Turn right | Right arrow or D | Tap and hold "Turn right" |
| Turn around | Down arrow or S | (turn left or right twice) |
| Walk forward through the door in front | Up arrow or W | Tap "Walk forward" |
| Drop the parcel | Space or E | Tap "Drop parcel" |
| Start, next level, or try again | Space or Enter | Tap the button under the game |
| Restart the level | R | (use "Try again" after a loss) |

## How to run

No install and no internet connection are needed.

1. Download or clone this folder.
2. Open `index.html` in a web browser (double-click it, or use File > Open).
3. Play. On a phone, open the same file in the browser the same way.

The game is made of four files: `index.html` (the page), `style.css` (the look),
`game.js` (the game itself) and this README.

## License

All rights reserved.
