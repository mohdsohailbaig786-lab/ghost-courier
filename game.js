/*
 * Ghost Courier - game.js
 *
 * The rules are plain functions, so they can be checked in Node.
 * In the browser the same file also draws the game on a canvas.
 *
 * The house is a square grid of positions: 3 x 3 on levels 1 to 3, 4 x 4 on
 * levels 4 and 5. Every position is a room, and each room has a room number shown
 * on the plate of its door. Neighbouring rooms are joined by doors; outside
 * walls are solid.
 *
 * The room numbers swap places now and then, but never the room the courier
 * is standing in or the room directly in front of the courier.
 */
(function () {
  'use strict';

  // Facing directions: 0 north, 1 east, 2 south, 3 west.
  var DIRS = [
    { name: 'north', dr: -1, dc: 0 },
    { name: 'east', dr: 0, dc: 1 },
    { name: 'south', dr: 1, dc: 0 },
    { name: 'west', dr: 0, dc: -1 }
  ];
  var DROP_PENALTY = 10; // seconds lost for a drop in a room that is not on the list
  // Scoring: each delivery earns DELIVERY points, each wrong drop takes WRONG away
  // (a level never scores below zero), and finishing a level adds PER_SECOND for
  // every second left plus CLEAN when there were no wrong drops.
  var SCORE = { DELIVERY: 100, WRONG: 50, PER_SECOND: 10, CLEAN: 200 };
  var HIGH_SCORE_KEY = 'ghostCourier.highScore';
  var MUTE_KEY = 'ghostCourier.muted';
  var BADGE_KEY = 'ghostCourier.badges';
  var RUSH_BEST_KEY = 'ghostCourier.rushBest';
  // Badges are earned once each and kept in this browser. The text is what the start screen shows.
  var BADGES = [
    { id: 'first-win', name: 'First delivery', how: 'finish any level' },
    { id: 'clean-win', name: 'Clean hands', how: 'finish a level with no wrong drops' },
    { id: 'three-stars', name: 'Three stars', how: 'get three stars on any level' },
    { id: 'daily-win', name: "Today's courier", how: "finish Today's house" },
    { id: 'house-five', name: 'House master', how: 'finish the fifth level' }
  ];
  var HINT_COST = 5; // seconds taken from the clock by a hint (one hint per level)
  var DOOR_NAMES = ['in front of you', 'on your right', 'behind you', 'on your left'];

  // locks: how many locked rooms there are. Each one has its own key in another room.
  var LEVELS = [
    {
      name: 'Level 1', size: 3, addresses: 3, time: 90, shuffleEvery: 8, study: 0,
      tutorial: true, locks: 0, fragile: false,
      news: 'A short guided first round. The clock waits until you start.'
    },
    {
      name: 'Level 2', size: 3, addresses: 5, time: 85, shuffleEvery: 5, study: 10,
      tutorial: false, locks: 0, fragile: false,
      news: 'More addresses, and the rooms swap faster.'
    },
    {
      name: 'Level 3', size: 3, addresses: 5, time: 85, shuffleEvery: 4, study: 12,
      tutorial: false, locks: 1, fragile: false,
      news: 'New: a locked room. Walk into the key room first, then into the locked room.'
    },
    {
      name: 'Level 4', size: 4, addresses: 6, time: 110, shuffleEvery: 3.5, study: 14,
      tutorial: false, locks: 1, fragile: true,
      news: 'New: a 4 by 4 house, and a fragile parcel. A wrong drop breaks it and ends the level.'
    },
    {
      name: 'Level 5', size: 4, addresses: 7, time: 95, shuffleEvery: 3, study: 15,
      tutorial: false, locks: 2, fragile: true,
      news: 'New: two locked rooms, each with its own key. Still a fragile parcel, a shorter clock and faster swaps.'
    }
  ];

  // Difficulty. Normal is the game as it was. Easy and Hard scale the clock and the
  // room swap gap by factor (time = round(time * factor), gap = gap * factor). On levels
  // 1 and 2 they also change the number of addresses by `addresses`. Each difficulty keeps
  // its own high score under its own key. Rush and Today's house follow the same rules.
  var DIFFICULTIES = {
    easy: { name: 'Easy', factor: 1.3, addresses: 1, key: 'ghostCourier.highScore.easy',
      blurb: 'more time, slower swaps, and one more address on levels 1 and 2' },
    normal: { name: 'Normal', factor: 1, addresses: 0, key: HIGH_SCORE_KEY,
      blurb: 'the standard game' },
    hard: { name: 'Hard', factor: 0.8, addresses: -1, key: 'ghostCourier.highScore.hard',
      blurb: 'less time, faster swaps, and one address fewer on levels 1 and 2' }
  };
  var DIFFICULTY_KEY = 'ghostCourier.difficulty';
  var LOOK_NAMES = ['day', 'night', 'cosy'];
  var LOOK_KEY = 'ghostCourier.look';
  var STREAK_KEY = 'ghostCourier.streak';

  // ---------- rules (pure, testable) ----------

  // Position reached from pos by walking in dir, or -1 when that is an outside wall.
  function neighbour(size, pos, dir) {
    var r = Math.floor(pos / size) + DIRS[dir].dr;
    var c = (pos % size) + DIRS[dir].dc;
    if (r < 0 || c < 0 || r >= size || c >= size) return -1;
    return r * size + c;
  }

  function frontOf(state) {
    return neighbour(state.size, state.pos, state.dir);
  }

  // The middle room of the house (every house size here has one with four doors).
  function centreOf(size) {
    var h = Math.floor(size / 2);
    return h * size + h;
  }

  function turnLeft(dir) { return (dir + 3) % 4; }
  function turnRight(dir) { return (dir + 1) % 4; }
  function turnAround(dir) { return (dir + 2) % 4; }

  function shuffleList(list, rng) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function emit(state, type, room) {
    state.events.push({ type: type, room: room || 0 });
  }

  // The lock on a room number, or null when that room is not locked.
  function lockAt(state, room) {
    for (var i = 0; i < state.locks.length; i++) {
      if (state.locks[i].room === room) return state.locks[i];
    }
    return null;
  }

  // A locked room can be entered only once the courier carries its key.
  function canEnter(state, pos) {
    var lock = lockAt(state, state.layout[pos]);
    return !lock || lock.keyHeld;
  }

  // custom: a Rush house from rushHouse(index). Without it the level is LEVELS[index].
  function startLevel(index, rng, custom, difficulty) {
    rng = rng || Math.random;
    var cfg = custom || levelConfig(index, difficulty);
    var size = cfg.size;
    var count = size * size;
    var centre = centreOf(size);
    var all = [];
    for (var n = 1; n <= count; n++) all.push(n);
    var layout = shuffleList(all, rng);      // layout[position] = room number
    var start = layout[centre];
    var others = shuffleList(layout.filter(function (x) { return x !== start; }), rng);
    var locks = [];
    var addresses;
    if (cfg.locks > 0) {
      // Each locked room is one of the addresses. Its key sits in another room
      // (never the start room, never a locked room or another key room) and is
      // not an address, so the trip to it is extra.
      for (var k = 0; k < cfg.locks; k++) {
        locks.push({ room: others[k], keyRoom: others[cfg.locks + k], keyHeld: false, open: false });
      }
      var lockRooms = locks.map(function (l) { return l.room; });
      var rest = others.slice(2 * cfg.locks);
      addresses = lockRooms.concat(rest.slice(0, cfg.addresses - cfg.locks));
    } else {
      addresses = others.slice(0, cfg.addresses);
    }
    addresses.sort(function (a, b) { return a - b; });
    return {
      levelIndex: index,
      levelName: cfg.name,
      rush: !!custom,                              // true for a Rush house
      isLast: !custom && index === LEVELS.length - 1,
      levelTime: cfg.time,                         // the full clock of this house
      difficulty: difficultyOf(difficulty),        // which high score this level counts for
      size: size,
      centre: centre,
      layout: layout,
      pos: centre,
      dir: 0,
      remaining: addresses,
      delivered: [],
      penalties: 0,
      timeLeft: cfg.time,
      shuffleEvery: cfg.shuffleEvery,
      shuffleTimer: cfg.shuffleEvery,
      shuffles: 0,
      studyLeft: cfg.study > 0 ? cfg.study : null, // null: wait for the player to press start
      tutorial: cfg.tutorial,
      tutorialStep: 0,                             // 1 look, 2 walk, 3 drop, 0 done or off
      locks: locks,                                // [{ room, keyRoom, keyHeld, open }]; empty when no lock
      fragile: cfg.fragile,
      endReason: '',                               // 'time' or 'broken' when lost
      status: 'study', // study -> playing -> won | lost
      paused: false,       // true while the player has paused the level
      hintUsed: false,     // the one hint of this level has been given
      events: []
    };
  }

  function beginPlay(state) {
    state.studyLeft = null;
    state.status = 'playing';
    if (state.tutorial) state.tutorialStep = 1;
  }

  function startNow(state) {
    if (state.status === 'study') beginPlay(state);
    return state;
  }

  function skipTutorial(state) {
    if (state.tutorialStep > 0) state.tutorialStep = 0;
    return state;
  }

  // Pause or resume a level being played. While paused the clock stops, the rooms
  // do not swap, and the courier cannot turn, walk or drop. Returns the paused state.
  function togglePause(state) {
    if (state.status !== 'playing') return false;
    state.paused = !state.paused;
    return state.paused;
  }

  function turn(state, action) {
    if (state.status !== 'playing' || state.paused) return false;
    if (action === 'left') state.dir = turnLeft(state.dir);
    else if (action === 'right') state.dir = turnRight(state.dir);
    else if (action === 'around') state.dir = turnAround(state.dir);
    else return false;
    emit(state, 'turn');
    if (state.tutorialStep === 1) state.tutorialStep = 2;
    return true;
  }

  function walk(state) {
    if (state.status !== 'playing' || state.paused) return false;
    var next = frontOf(state);
    if (next < 0) {
      emit(state, 'wall');
      return false;
    }
    if (!canEnter(state, next)) {
      emit(state, 'locked', state.layout[next]);
      return false;
    }
    state.pos = next;
    var room = state.layout[next];
    emit(state, 'walk', room);
    state.locks.forEach(function (lock) {
      if (room === lock.keyRoom && !lock.keyHeld) {
        lock.keyHeld = true;
        emit(state, 'key', room);
      }
    });
    var here = lockAt(state, room);
    if (here && !here.open) {
      here.open = true;
      emit(state, 'unlock', room);
    }
    if (state.tutorialStep === 2) state.tutorialStep = 3;
    return true;
  }

  // Drop the parcel in the current room.
  // Returns 'delivered', 'wrong', 'broken' or 'ignored'.
  function drop(state) {
    if (state.status !== 'playing' || state.paused) return 'ignored';
    var room = state.layout[state.pos];
    var idx = state.remaining.indexOf(room);
    if (idx >= 0) {
      var wasTutorial = state.tutorialStep > 0;
      state.remaining.splice(idx, 1);
      state.delivered.push(room);
      state.tutorialStep = 0;
      emit(state, 'delivered', room);
      if (wasTutorial) emit(state, 'tutorial-done', room);
      if (state.remaining.length === 0) state.status = 'won';
      return 'delivered';
    }
    if (state.tutorialStep > 0) {
      // The guided round never costs time.
      emit(state, 'tutorial-wrong', room);
      return 'wrong';
    }
    state.penalties++;
    if (state.fragile) {
      state.status = 'lost';
      state.endReason = 'broken';
      emit(state, 'broken', room);
      return 'broken';
    }
    state.timeLeft = Math.max(0, state.timeLeft - DROP_PENALTY);
    emit(state, 'wrong', room);
    if (state.timeLeft === 0) {
      state.status = 'lost';
      state.endReason = 'time';
    }
    return 'wrong';
  }

  // Swap two room numbers in the house. Never touches the room the courier
  // is standing in or the room straight ahead of them (the one they look at).
  // Returns true when a swap happened.
  function shuffleRooms(state, rng) {
    rng = rng || Math.random;
    var front = frontOf(state);
    var candidates = [];
    for (var p = 0; p < state.size * state.size; p++) {
      if (p !== state.pos && p !== front) candidates.push(p);
    }
    if (candidates.length < 2) return false;
    var i = Math.floor(rng() * candidates.length);
    var j = Math.floor(rng() * (candidates.length - 1));
    if (j >= i) j++;
    var a = candidates[i];
    var b = candidates[j];
    var t = state.layout[a];
    state.layout[a] = state.layout[b];
    state.layout[b] = t;
    state.shuffles++;
    return true;
  }

  // Advance the clock by dt seconds.
  function tick(state, dt, rng) {
    rng = rng || Math.random;
    if (state.paused) return state; // paused: no clock and no swaps
    if (state.status === 'study') {
      if (state.studyLeft !== null) {
        state.studyLeft -= dt;
        if (state.studyLeft <= 0) beginPlay(state);
      }
      return state;
    }
    if (state.status !== 'playing') return state;
    // The guided round is paused: no clock and no swaps until it is over.
    if (state.tutorialStep > 0) return state;
    state.timeLeft -= dt;
    state.shuffleTimer -= dt;
    while (state.shuffleTimer <= 0) {
      state.shuffleTimer += state.shuffleEvery;
      shuffleRooms(state, rng);
    }
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.status = 'lost';
      state.endReason = 'time';
    }
    return state;
  }

  // Stars: 1 for finishing, 1 more for no wrong drops, 1 more for at least a third of the time left.
  function starsFor(state) {
    if (state.status !== 'won') return 0;
    var stars = 1;
    if (state.penalties === 0) stars++;
    if (state.timeLeft >= state.levelTime / 3) stars++;
    return stars;
  }

  // ---------- today's house (pure, testable) ----------

  // A 32-bit hash of a text, so the same text always gives the same seed.
  function hashText(text) {
    var h = 0x811c9dc5;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  // A small seeded random generator (mulberry32): the same seed text always gives the same numbers.
  function seededRandom(seedText) {
    var a = hashText(seedText);
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // The calendar day as YYYY-MM-DD, in the player's own time zone.
  function dayKey(date) {
    var d = date || new Date();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  // The two random streams for one level of a day's house: one builds the layout
  // and the addresses, the other drives the room swaps. Same day and level, same house.
  function dailyStreams(day, levelIndex) {
    var base = 'ghost-courier|' + day + '|level ' + levelIndex;
    return { layout: seededRandom(base + '|layout'), swap: seededRandom(base + '|swap') };
  }

  // ---------- hints (pure, testable) ----------

  // The position of a room number in the house.
  function positionOf(state, room) {
    return state.layout.indexOf(room);
  }

  // The shortest walk from the courier's room to any goal position, through doors the
  // courier can open right now. Returns the positions to walk to, in order (the last
  // one is the goal), or null when no walk reaches a goal.
  function routeTo(state, goals) {
    var prev = {};
    prev[state.pos] = -1;
    var queue = [state.pos];
    for (var head = 0; head < queue.length; head++) {
      var p = queue[head];
      if (p !== state.pos && goals.indexOf(p) >= 0) {
        var path = [];
        for (var q = p; q !== state.pos; q = prev[q]) path.unshift(q);
        return path;
      }
      for (var dir = 0; dir < 4; dir++) {
        var n = neighbour(state.size, p, dir);
        if (n < 0 || prev[n] !== undefined || !canEnter(state, n)) continue;
        prev[n] = p;
        queue.push(n);
      }
    }
    return null;
  }

  // The next step towards what the courier needs: walk through a door into a room,
  // on the way to the goal. The goal is the key of the first locked room still
  // without its key, or else the nearest room on the list.
  // Returns { ok: true, room, door, dir, goal, kind, text } or { ok: false, reason }.
  // reason 'here' means the courier already stands in a room on the list.
  function hintFor(state) {
    if (state.remaining.indexOf(state.layout[state.pos]) >= 0) {
      return { ok: false, reason: 'here' };
    }
    var needKey = state.locks.filter(function (l) { return !l.keyHeld; });
    var kind = needKey.length ? 'key' : 'address';
    var goals = needKey.length
      ? [positionOf(state, needKey[0].keyRoom)]
      : state.remaining.map(function (room) { return positionOf(state, room); });
    var path = routeTo(state, goals);
    if (!path) return { ok: false, reason: 'noroute' };
    var next = path[0];
    var goalPos = path[path.length - 1];
    var dir = -1;
    for (var d = 0; d < 4; d++) {
      if (neighbour(state.size, state.pos, d) === next) dir = d;
    }
    var door = DOOR_NAMES[(dir - state.dir + 4) % 4];
    var room = state.layout[next];
    var goalRoom = state.layout[goalPos];
    var text = 'Walk through the door ' + door + ' into Room ' + room + '.';
    var onTheWay = next !== goalPos;
    if (kind === 'key') {
      var lockRoom = needKey[0].room;
      text += onTheWay
        ? ' That is on the way to Room ' + goalRoom + ', which has the key for locked Room ' + lockRoom + '.'
        : ' Room ' + room + ' has the key for locked Room ' + lockRoom + '.';
    } else {
      text += onTheWay
        ? ' That is on the way to Room ' + goalRoom + ', which is on your list.'
        : ' Room ' + room + ' is on your list.';
    }
    return { ok: true, room: room, door: door, dir: dir, goal: goalRoom, kind: kind, text: text };
  }

  // Gives the hint for the level: once per level, and it costs HINT_COST seconds of
  // the clock. Nothing is used up or charged when no hint can be given from here.
  function useHint(state) {
    if (state.status !== 'playing') return { ok: false, reason: 'not-playing' };
    if (state.paused) return { ok: false, reason: 'paused' };
    if (state.tutorialStep > 0) return { ok: false, reason: 'guided' };
    if (state.hintUsed) return { ok: false, reason: 'used' };
    var h = hintFor(state);
    if (!h.ok) return h;
    state.hintUsed = true;
    state.timeLeft = Math.max(0, state.timeLeft - HINT_COST);
    if (state.timeLeft === 0) {
      state.status = 'lost';
      state.endReason = 'time';
    }
    h.cost = HINT_COST;
    return h;
  }

  // ---------- score and high score (pure, testable) ----------

  // The speed bonus: finishing with time to spare, PER_SECOND points for each whole
  // second left. Zero until the level is won, and zero when no time is left.
  function speedBonus(state) {
    if (state.status !== 'won') return 0;
    return Math.max(0, Math.floor(state.timeLeft)) * SCORE.PER_SECOND;
  }

  // Points on the current level so far. After a win, the speed bonus and the
  // clean bonus are added. A level never scores below zero.
  function levelScore(state) {
    if (state.status === 'study') return 0;
    var pts = state.delivered.length * SCORE.DELIVERY - state.penalties * SCORE.WRONG;
    if (state.status === 'won') {
      pts += speedBonus(state);
      if (state.penalties === 0) pts += SCORE.CLEAN;
    }
    return Math.max(0, pts);
  }

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  // A known difficulty name, or 'normal' for anything else (including a missing value).
  function difficultyOf(name) {
    return hasOwn(DIFFICULTIES, name) ? name : 'normal';
  }

  // The storage key of a difficulty's high score. Normal keeps the original key.
  function highScoreKey(difficulty) {
    return DIFFICULTIES[difficultyOf(difficulty)].key;
  }

  // The high score kept in storage for a difficulty (localStorage in the browser), or 0.
  function readHighScore(store, difficulty) {
    try {
      var v = parseInt(store.getItem(highScoreKey(difficulty)), 10);
      return isFinite(v) && v > 0 ? v : 0;
    } catch (e) {
      return 0;
    }
  }

  // Keeps the larger of the stored high score and score, and returns the best now.
  function saveHighScore(store, score, difficulty) {
    var best = readHighScore(store, difficulty);
    if (score > best) {
      try {
        store.setItem(highScoreKey(difficulty), String(score));
      } catch (e) {
        // storage blocked or full: the best is still kept for this visit
      }
      best = score;
    }
    return best;
  }

  // A run is one game from level 1: the points of the levels won so far.
  function newRun(store, difficulty) {
    return { total: 0, best: readHighScore(store, difficulty), newBest: false };
  }

  // Call once when a level is won. Adds the level's points to the run and saves
  // a new high score (for the level's difficulty) when the run beats it.
  // Returns the points the level added.
  function recordWin(run, state, store) {
    if (state.status !== 'won') return 0;
    var gained = levelScore(state);
    run.total += gained;
    run.newBest = run.total > run.best;
    run.best = saveHighScore(store, run.total, state.difficulty);
    return gained;
  }

  // ---------- difficulty, looks and the daily streak (pure, testable) ----------

  // The config of a level at a difficulty. Easy and Hard scale the clock and the swap
  // gap; levels 1 and 2 (index 0 and 1) also get more or fewer addresses.
  function levelConfig(index, difficulty) {
    var base = LEVELS[index];
    var d = DIFFICULTIES[difficultyOf(difficulty)];
    var cfg = {};
    Object.keys(base).forEach(function (k) { cfg[k] = base[k]; });
    cfg.time = Math.round(base.time * d.factor);
    cfg.shuffleEvery = Math.round(base.shuffleEvery * d.factor * 100) / 100;
    if (index < 2) cfg.addresses = base.addresses + d.addresses;
    return cfg;
  }

  // The difficulty saved in storage, or 'normal'.
  function readDifficulty(store) {
    try {
      return difficultyOf(store.getItem(DIFFICULTY_KEY));
    } catch (e) {
      return 'normal';
    }
  }

  function writeDifficulty(store, name) {
    try {
      store.setItem(DIFFICULTY_KEY, difficultyOf(name));
    } catch (e) {
      // storage blocked: the choice lasts for this visit
    }
  }

  // The look saved in storage: 'day', 'night' or 'cosy'. The default is 'night'.
  function lookOf(name) {
    return LOOK_NAMES.indexOf(name) >= 0 ? name : 'night';
  }

  function readLook(store) {
    try {
      return lookOf(store.getItem(LOOK_KEY));
    } catch (e) {
      return 'night';
    }
  }

  function writeLook(store, name) {
    try {
      store.setItem(LOOK_KEY, lookOf(name));
    } catch (e) {
      // storage blocked: the look lasts for this visit
    }
  }

  // The day before a day key ('YYYY-MM-DD'), by calendar arithmetic.
  function previousDayKey(key) {
    var p = String(key).split('-').map(Number);
    return dayKey(new Date(p[0], p[1] - 1, p[2] - 1));
  }

  // The saved streak: { last, count }, where last is the latest day counted.
  function readStreak(store) {
    try {
      var s = JSON.parse(store.getItem(STREAK_KEY) || 'null');
      if (s && typeof s.last === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.last) &&
          isFinite(s.count) && s.count > 0) {
        return { last: s.last, count: Math.floor(s.count) };
      }
    } catch (e) {
      // missing or unreadable: no streak
    }
    return { last: '', count: 0 };
  }

  // Call when Today's house is won (its last level), with the day it was played for.
  // The day after the last counted day extends the streak, a later day starts it again
  // at 1, and a second win on the same day changes nothing. Returns the saved streak.
  function streakAfterWin(store, day) {
    var s = readStreak(store);
    if (s.last === day) return s;
    var next = { last: day, count: s.last === previousDayKey(day) ? s.count + 1 : 1 };
    try {
      store.setItem(STREAK_KEY, JSON.stringify(next));
    } catch (e) {
      // storage blocked: the streak is shown for this visit only
    }
    return next;
  }

  // The streak to show on a day: it counts while the last counted day is today or
  // yesterday. After a missed day it is 0, and ended is true when there was one.
  function currentStreak(store, today) {
    var s = readStreak(store);
    if (s.count > 0 && (s.last === today || s.last === previousDayKey(today))) {
      return { count: s.count, ended: false };
    }
    return { count: 0, ended: s.count > 0 };
  }

  // ---------- badges, Rush and sharing (pure, testable) ----------

  // A stored score under any key: the larger of the stored value and score wins.
  function readKeptScore(store, key) {
    try {
      var v = parseInt(store.getItem(key), 10);
      return isFinite(v) && v > 0 ? v : 0;
    } catch (e) {
      return 0;
    }
  }

  function keepBestScore(store, key, score) {
    var best = readKeptScore(store, key);
    if (score > best) {
      try {
        store.setItem(key, String(score));
      } catch (e) {
        // storage blocked or full: the best is still kept for this visit
      }
      best = score;
    }
    return best;
  }

  // The badge ids saved in storage, in the order of BADGES. Unknown ids are dropped.
  function readBadges(store) {
    try {
      var list = JSON.parse(store.getItem(BADGE_KEY) || '[]');
      if (!Array.isArray(list)) return [];
      return BADGES.map(function (b) { return b.id; }).filter(function (id) { return list.indexOf(id) >= 0; });
    } catch (e) {
      return [];
    }
  }

  // The badges a finished level earns. Rush houses earn none: Rush has its own best.
  function badgesEarned(state, daily) {
    if (state.status !== 'won' || state.rush) return [];
    var ids = ['first-win'];
    if (state.penalties === 0) ids.push('clean-win');
    if (starsFor(state) === 3) ids.push('three-stars');
    if (daily) ids.push('daily-win');
    if (state.levelIndex === LEVELS.length - 1) ids.push('house-five');
    return ids;
  }

  // Call once per finished level. Saves the badges it earns for the first time and
  // returns those new ids, so each badge is announced only once.
  function awardBadges(store, state, daily) {
    var have = readBadges(store);
    var fresh = badgesEarned(state, daily).filter(function (id) { return have.indexOf(id) < 0; });
    if (fresh.length) {
      try {
        store.setItem(BADGE_KEY, JSON.stringify(have.concat(fresh)));
      } catch (e) {
        // storage blocked: the badge is still announced for this win
      }
    }
    return fresh;
  }

  // Rush house n (0 is the first house). Each house is harder than the one before:
  // more addresses, a shorter clock, faster swaps, then a bigger house and locks and
  // a fragile parcel. The clock and the swap rate stop at their floors.
  function rushHouse(n) {
    var size = n < 3 ? 3 : (n < 7 ? 4 : 5);
    var cap = Math.floor(size * size / 2);
    var time = Math.max(30, 90 - 6 * n);
    var every = Math.max(2, 8 - 0.5 * n);
    return {
      name: 'Rush house ' + (n + 1),
      size: size,
      addresses: Math.min(3 + n, cap),
      time: time,
      shuffleEvery: every,
      study: n === 0 ? 0 : Math.max(3, 10 - n),
      tutorial: false,
      locks: n < 2 ? 0 : (n < 5 ? 1 : 2),
      fragile: n >= 3,
      news: 'Endless Rush. ' + Math.min(3 + n, cap) + ' addresses, ' + time + ' seconds, rooms swap every ' +
        every + ' s. One house lost ends the run.'
    };
  }

  // A Rush run: houses cleared so far, the points of the run, and the best Rush so far.
  function newRush(store) {
    return { cleared: 0, total: 0, best: readRushBest(store), newBest: false, over: false };
  }

  function readRushBest(store) {
    return readKeptScore(store, RUSH_BEST_KEY);
  }

  function saveRushBest(store, score) {
    return keepBestScore(store, RUSH_BEST_KEY, score);
  }

  // Call once when a Rush house ends. A win adds its points and moves on. The first
  // lost house ends the run and saves the best Rush score. Returns 'next', 'over' or 'none'.
  function recordRush(run, state, store) {
    if (state.rushRecorded) return 'none';
    if (state.status === 'won') {
      state.rushRecorded = true;
      run.total += levelScore(state);
      run.cleared += 1;
      return 'next';
    }
    if (state.status === 'lost' && !run.over) {
      state.rushRecorded = true;
      run.over = true;
      run.newBest = run.total > run.best;
      run.best = Math.max(run.best, saveRushBest(store, run.total));
      return 'over';
    }
    return 'none';
  }

  // The text for the Share button. info.mode is 'level' or 'rush'. Short, one line.
  function shareText(info) {
    var tail = info.day ? ' (' + info.day + ')' : '';
    if (info.mode === 'rush') {
      return 'Ghost Courier Rush: ' + info.houses + (info.houses === 1 ? ' house' : ' houses') +
        ' cleared, score ' + info.score + tail + '.';
    }
    var name = info.daily ? "Ghost Courier, Today's house" : 'Ghost Courier';
    if (info.last) {
      return name + ': all ' + info.levels + ' levels done, ' + info.stars + ' of ' + info.maxStars +
        ' stars, score ' + info.score + tail + '.';
    }
    return name + ': level ' + info.level + ' done, ' + info.stars + ' of 3 stars, score ' + info.score + tail + '.';
  }

  function readMuted(store) {
    try {
      return store.getItem(MUTE_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function writeMuted(store, muted) {
    try {
      store.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch (e) {
      // not saved: the choice still holds for this visit
    }
  }

  // ---------- sound (pure plans; the browser draws them with the Web Audio API) ----------

  // Each note: t start (s), f frequency (Hz), f2 optional slide-to frequency,
  // d length (s), wave shape, v loudness, cut optional low-pass cut-off (Hz).
  var SOUND_PLANS = {
    turn: [
      { t: 0, f: 720, f2: 960, d: 0.06, wave: 'triangle', v: 0.10 }
    ],
    chime: [
      { t: 0, f: 1046.5, d: 0.9, wave: 'sine', v: 0.14 },
      { t: 0.07, f: 1568, d: 0.8, wave: 'sine', v: 0.07 }
    ],
    buzz: [
      { t: 0, f: 150, f2: 95, d: 0.38, wave: 'sawtooth', v: 0.11, cut: 380 }
    ],
    fanfare: [
      { t: 0, f: 523.25, d: 0.12, wave: 'triangle', v: 0.14 },
      { t: 0.13, f: 659.25, d: 0.12, wave: 'triangle', v: 0.14 },
      { t: 0.26, f: 783.99, d: 0.12, wave: 'triangle', v: 0.14 },
      { t: 0.39, f: 1046.5, d: 0.55, wave: 'triangle', v: 0.16 },
      { t: 0.39, f: 783.99, d: 0.55, wave: 'triangle', v: 0.08 }
    ]
  };

  // makeContext builds the audio context. Nothing is built or played until
  // unlock() runs, which the browser calls on the player's first tap or key press.
  function createSound(makeContext, muted) {
    var ctx = null;
    var quiet = !!muted;

    function unlock() {
      if (!ctx && makeContext) {
        try {
          ctx = makeContext() || null;
        } catch (e) {
          ctx = null;
        }
      }
      if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        try {
          var p = ctx.resume();
          if (p && p.catch) p.catch(function () {});
        } catch (e) {
          // the browser keeps it suspended; nothing to do
        }
      }
      return !!ctx;
    }

    function play(name) {
      var plan = SOUND_PLANS[name];
      if (!ctx || quiet || !plan) return false;
      var now = ctx.currentTime;
      try {
        plan.forEach(function (n) {
          var start = now + n.t;
          var osc = ctx.createOscillator();
          var amp = ctx.createGain();
          osc.type = n.wave;
          osc.frequency.setValueAtTime(n.f, start);
          if (n.f2) osc.frequency.exponentialRampToValueAtTime(n.f2, start + n.d);
          amp.gain.setValueAtTime(0.0001, start);
          amp.gain.exponentialRampToValueAtTime(n.v, start + 0.01);
          amp.gain.exponentialRampToValueAtTime(0.0001, start + n.d);
          osc.connect(amp);
          if (n.cut) {
            var lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.value = n.cut;
            amp.connect(lp);
            lp.connect(ctx.destination);
          } else {
            amp.connect(ctx.destination);
          }
          osc.start(start);
          osc.stop(start + n.d + 0.05);
        });
      } catch (e) {
        return false;
      }
      return true;
    }

    return {
      unlock: unlock,
      play: play,
      setMuted: function (m) { quiet = !!m; return quiet; },
      isMuted: function () { return quiet; },
      isReady: function () { return !!ctx; }
    };
  }

  var api = {
    DIRS: DIRS,
    LEVELS: LEVELS,
    DROP_PENALTY: DROP_PENALTY,
    SCORE: SCORE,
    SOUND_PLANS: SOUND_PLANS,
    HIGH_SCORE_KEY: HIGH_SCORE_KEY,
    MUTE_KEY: MUTE_KEY,
    BADGE_KEY: BADGE_KEY,
    RUSH_BEST_KEY: RUSH_BEST_KEY,
    BADGES: BADGES,
    HINT_COST: HINT_COST,
    readBadges: readBadges,
    badgesEarned: badgesEarned,
    awardBadges: awardBadges,
    rushHouse: rushHouse,
    newRush: newRush,
    recordRush: recordRush,
    readRushBest: readRushBest,
    saveRushBest: saveRushBest,
    shareText: shareText,
    lockAt: lockAt,
    levelScore: levelScore,
    speedBonus: speedBonus,
    togglePause: togglePause,
    hintFor: hintFor,
    useHint: useHint,
    seededRandom: seededRandom,
    dayKey: dayKey,
    dailyStreams: dailyStreams,
    DIFFICULTIES: DIFFICULTIES,
    DIFFICULTY_KEY: DIFFICULTY_KEY,
    LOOK_NAMES: LOOK_NAMES,
    LOOK_KEY: LOOK_KEY,
    STREAK_KEY: STREAK_KEY,
    difficultyOf: difficultyOf,
    highScoreKey: highScoreKey,
    levelConfig: levelConfig,
    readDifficulty: readDifficulty,
    writeDifficulty: writeDifficulty,
    readLook: readLook,
    writeLook: writeLook,
    readStreak: readStreak,
    streakAfterWin: streakAfterWin,
    currentStreak: currentStreak,
    previousDayKey: previousDayKey,
    readHighScore: readHighScore,
    saveHighScore: saveHighScore,
    newRun: newRun,
    recordWin: recordWin,
    readMuted: readMuted,
    writeMuted: writeMuted,
    createSound: createSound,
    neighbour: neighbour,
    frontOf: frontOf,
    centreOf: centreOf,
    turnLeft: turnLeft,
    turnRight: turnRight,
    turnAround: turnAround,
    canEnter: canEnter,
    startLevel: startLevel,
    startNow: startNow,
    skipTutorial: skipTutorial,
    turn: turn,
    walk: walk,
    drop: drop,
    shuffleRooms: shuffleRooms,
    tick: tick,
    starsFor: starsFor
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (typeof document !== 'undefined') {
    runBrowser(api);
  }

  // ---------- browser UI ----------

  function runBrowser(api) {
    var LEVELS = api.LEVELS;
    var PALETTE = [
      '#ef8a7a', '#5cc0b0', '#f2d27a', '#9fd08a', '#b8a9d9', '#f6b36b', '#7fd3ea', '#e7a0d6',
      '#c3e27a', '#f5a3a3', '#8fb8ef', '#ffd166', '#d4a5a5', '#a6d6cc', '#f0b6c8', '#c8e7ea'
    ];
    var GOOD = '#3fbf6a';
    var BAD = '#e5484d';
    var WARN = '#ffd166';
    // The three looks. Only colours change: walls, doors, floors and the page. Night is the original look.
    var LOOK_THEMES = {
      day: {
        page: '#17263a', canvas: '#2d4c6e', ceiling: '#3d6b9c', side: '#5583b5', floor: '#2e4f73',
        wall: '#6f98c4', blank: '#7d9cc0', door: '#16283d', frame: '#e6c98f'
      },
      night: {
        page: '#0d1020', canvas: '#141826', ceiling: '#222841', side: '#343c5c', floor: '#2b3245',
        wall: '#4b5470', blank: '#5a6378', door: '#05060a', frame: '#c9a46a'
      },
      cosy: {
        page: '#1d1410', canvas: '#2e2016', ceiling: '#4a3324', side: '#6b4a33', floor: '#3d2b20',
        wall: '#7a5a3f', blank: '#8a6a4b', door: '#1a0f08', frame: '#d9a45f'
      }
    };

    var TUT = [
      null,
      {
        step: 'Step 1 of 3: Look',
        text: 'Tap Turn left or Turn right (or press A or D). The plate on a door shows the number of the room behind it.',
        hot: ['left', 'right']
      },
      {
        step: 'Step 2 of 3: Walk',
        text: 'Tap Walk forward (or press W) to go through the door in front of you.',
        hot: ['forward']
      },
      {
        step: 'Step 3 of 3: Drop',
        text: 'If this room has a number on your list, tap Drop parcel (or press E). If not, turn and walk to another room.',
        hot: ['drop']
      }
    ];

    var canvas = document.getElementById('view');
    var ctx = canvas.getContext('2d');
    var W = canvas.width;
    var H = canvas.height;
    function byId(id) { return document.getElementById(id); }
    var el = {
      level: byId('level'),
      clock: byId('clock'),
      toDo: byId('to-deliver'),
      done: byId('delivered'),
      score: byId('score'),
      extras: byId('extras'),
      soundBtn: byId('sound-btn'),
      hint: byId('hint'),
      tutorial: byId('tutorial'),
      tutStep: byId('tut-step'),
      tutText: byId('tut-text'),
      tutSkip: byId('tut-skip'),
      overlay: byId('overlay'),
      overlayTitle: byId('overlay-title'),
      overlayText: byId('overlay-text'),
      overlayStars: byId('overlay-stars'),
      overlayBtn: byId('overlay-btn'),
      help: byId('help'),
      helpBtn: byId('help-btn'),
      helpClose: byId('help-close'),
      restartBtn: byId('restart-btn'),
      pauseBtn: byId('pause-btn'),
      hintBtn: byId('hint-btn'),
      dailyBtn: byId('daily-btn'),
      badgeLine: byId('badge-line'),
      streakLine: byId('streak-line'),
      options: byId('options'),
      difficultyLine: byId('difficulty-line'),
      rushBtn: byId('rush-btn'),
      rushExit: byId('rush-exit'),
      shareBtn: byId('share-btn'),
      shareBox: byId('share-box'),
      shareText: byId('share-text'),
      announce: byId('announce')
    };
    var hotButtons = {
      left: document.querySelector('[data-hold="left"]'),
      right: document.querySelector('[data-hold="right"]'),
      forward: document.querySelector('[data-action="forward"]'),
      drop: document.querySelector('[data-action="drop"]')
    };

    // A run is either the random game or today's house. Today's house uses seeded
    // streams for each level, so everyone gets the same layouts on the same day.
    var runMode = { daily: false, day: '' };
    var swapRng = Math.random;
    var state = null;
    var last = null;
    var helpOpen = false;
    var recordedState = null;
    var pendingBadges = null;   // badges earned by the win just recorded, announced after this frame's events
    var shareOpen = false;      // the fallback box with the share text is showing
    var shareLine = '';
    var rushRun = null;         // the current Rush run, or null when playing the normal levels
    var stars = [];
    var fx = { flash: null, toast: null, walkT: -1e9, turnT: -1e9, tutDoneUntil: 0, hint: null };
    var lastAria = '';

    // Builds a level for the current run mode and remembers its swap stream.
    function newLevel(index) {
      var layoutRng = Math.random;
      swapRng = Math.random;
      if (runMode.daily) {
        var streams = api.dailyStreams(runMode.day, index);
        layoutRng = streams.layout;
        swapRng = streams.swap;
      }
      if (fx) fx.hint = null;
      shareOpen = false;
      return api.startLevel(index, layoutRng, null, difficulty);
    }

    // A Rush house n (0 is the first). Rush houses are random, not seeded. Their
    // config comes from the rules, so LEVELS is never indexed past its five entries.
    function newRushHouse(n) {
      swapRng = Math.random;
      if (fx) fx.hint = null;
      shareOpen = false;
      return api.startLevel(n, Math.random, api.rushHouse(n));
    }

    // The config of the house being played: a level from LEVELS, or a Rush house.
    function cfgOf(s) {
      return s.rush ? api.rushHouse(s.levelIndex) : api.levelConfig(s.levelIndex, s.difficulty);
    }

    // Today's house, from the start screen of level 1.
    function startDaily() {
      if (state.status !== 'study' || state.levelIndex !== 0 || state.rush) return;
      runMode.daily = true;
      runMode.day = api.dayKey(new Date());
      state = newLevel(0);
    }

    // Rush, from the start screen of level 1. One Rush run at a time.
    function startRushAgain() {
      runMode.daily = false;
      rushRun = api.newRush(store);
      rushBest = rushRun.best;
      state = newRushHouse(0);
    }
    function startRush() {
      if (state.status !== 'study' || state.levelIndex !== 0 || state.rush) return;
      startRushAgain();
    }

    // Leaves Rush after a lost house and goes back to a fresh game from level 1.
    function leaveRush() {
      rushRun = null;
      runMode.daily = false;
      run = api.newRun(store, difficulty);
      stars = [];
      state = newLevel(0);
    }

    // Storage can be missing or blocked (some private modes): the game still works without it.
    var store = null;
    try { store = window.localStorage; } catch (e) { store = null; }
    // The difficulty and the look are read before the first level is built.
    var difficulty = api.readDifficulty(store);
    var run = api.newRun(store, difficulty);
    var badgeIds = api.readBadges(store);    // cached, so the start screen does not read storage every frame
    var rushBest = api.readRushBest(store);
    state = newLevel(0);

    // The look: colours for the page, the canvas and the house. Saved when the player picks it.
    var look = api.readLook(store);
    var theme = LOOK_THEMES[look];
    function applyLook(name, save) {
      look = name;
      theme = LOOK_THEMES[look];
      document.documentElement.setAttribute('data-look', look);
      if (save) api.writeLook(store, look);
      markChoices();
    }
    applyLook(look, false);

    // The start screen (level 1 before it starts, not Rush): the only place to change the look and difficulty.
    function onStartScreen() {
      return state.status === 'study' && state.levelIndex === 0 && !state.rush;
    }

    function setDifficulty(name) {
      if (!onStartScreen() || helpOpen) return;
      difficulty = api.difficultyOf(name);
      api.writeDifficulty(store, difficulty);
      run = api.newRun(store, difficulty);   // the start screen has no points yet, so this is a fresh run
      state = newLevel(0);                  // the first level is rebuilt for the new difficulty
      markChoices();
    }

    function makeAudioContext() {
      var AC = window.AudioContext || window.webkitAudioContext;
      return AC ? new AC() : null;
    }
    var sound = api.createSound(makeAudioContext, api.readMuted(store));
    // The browser only allows sound after a tap or key press: the first one unlocks it.
    function unlockSound() {
      if (sound.unlock()) {
        window.removeEventListener('pointerdown', unlockSound, true);
        window.removeEventListener('keydown', unlockSound, true);
      }
    }
    window.addEventListener('pointerdown', unlockSound, true);
    window.addEventListener('keydown', unlockSound, true);

    function refreshSoundButton() {
      var muted = sound.isMuted();
      setText(el.soundBtn, muted ? 'Sound: off' : 'Sound: on');
      el.soundBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    }
    el.soundBtn.addEventListener('click', function () {
      sound.unlock();
      var muted = !sound.isMuted();
      sound.setMuted(muted);
      api.writeMuted(store, muted);
      refreshSoundButton();
      el.soundBtn.blur();
    });
    refreshSoundButton();

    function list(nums) {
      return nums.length ? nums.join(', ') : 'none';
    }

    // Points of the whole game so far. A won level is already in run.total.
    function scoreNow() {
      var base = state.rush ? rushRun.total : run.total;
      return state.status === 'won' ? base : base + api.levelScore(state);
    }

    // The line under the start-screen buttons: badges earned so far.
    function badgeSummary() {
      if (!badgeIds.length) return 'Badges: none yet. Finish a level to earn your first.';
      var names = api.BADGES.filter(function (b) { return badgeIds.indexOf(b.id) >= 0; })
        .map(function (b) { return b.name; });
      return 'Badges (' + badgeIds.length + ' of ' + api.BADGES.length + '): ' + names.join(', ') + '.';
    }

    // Today's house streak, as a sentence. count is the number of days in a row.
    function streakText(count) {
      if (count <= 0) return "Today's house streak: none yet. Win all five levels of Today's house to start one.";
      return "Today's house streak: " + count + (count === 1 ? ' day' : ' days in a row') + '.';
    }

    function streakSummary() {
      var s = api.currentStreak(store, api.dayKey(new Date()));
      if (s.count > 0) return streakText(s.count);
      if (s.ended) return "Today's house streak was reset after a missed day. Win all five levels of Today's house to start a new one.";
      return streakText(0);
    }

    // The line under the difficulty buttons: the chosen difficulty and its own best score.
    function difficultySummary() {
      return 'Difficulty: ' + api.DIFFICULTIES[difficulty].name + '. Best score on ' +
        api.DIFFICULTIES[difficulty].name + ': ' + api.readHighScore(store, difficulty) + '.';
    }

    // Shows which look and difficulty are picked (aria-pressed for the buttons).
    function markChoices() {
      var looks = document.querySelectorAll('button[data-look]');
      for (var i = 0; i < looks.length; i++) {
        looks[i].setAttribute('aria-pressed', looks[i].getAttribute('data-look') === look ? 'true' : 'false');
      }
      var levels = document.querySelectorAll('button[data-difficulty]');
      for (var j = 0; j < levels.length; j++) {
        levels[j].setAttribute('aria-pressed', levels[j].getAttribute('data-difficulty') === difficulty ? 'true' : 'false');
      }
    }

    // The text for the Share button: a level, all five levels, or a Rush run.
    function shareLineNow() {
      var day = api.dayKey(new Date());
      if (state.rush) {
        return api.shareText({ mode: 'rush', houses: rushRun.cleared, score: rushRun.total, day: day });
      }
      if (state.isLast) {
        return api.shareText({ mode: 'level', daily: runMode.daily, last: true, levels: LEVELS.length,
          stars: totalStars(), maxStars: LEVELS.length * 3, score: run.total, day: day });
      }
      return api.shareText({ mode: 'level', daily: runMode.daily, level: state.levelIndex + 1,
        stars: api.starsFor(state), score: run.total, day: day });
    }

    function setText(node, text) {
      if (node.textContent !== text) node.textContent = text;
    }

    function roomColour(n) {
      return PALETTE[(n - 1) % PALETTE.length];
    }

    function openHelp(open) {
      helpOpen = open;
      el.help.hidden = !open;
      el.helpBtn.textContent = open ? 'Close help' : 'How to play';
      if (open) {
        el.help.scrollIntoView({ block: 'nearest' });
        el.helpClose.focus();
      } else if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
        document.activeElement.blur();
      }
    }

    function primary() {
      if (state.status === 'study') {
        api.startNow(state);
      } else if (state.rush && state.status === 'won') {
        state = newRushHouse(state.levelIndex + 1);
      } else if (state.rush && state.status === 'lost') {
        startRushAgain();
      } else if (state.status === 'won') {
        if (state.isLast) {
          stars = [];
          run = api.newRun(store, difficulty); // a new game starts from level 1 with no points
          runMode.daily = false;   // the next game is the random one; today's house is on the start screen
        }
        state = newLevel(state.isLast ? 0 : state.levelIndex + 1);
      } else if (state.status === 'lost') {
        state = newLevel(state.levelIndex);
      }
    }

    // Shows the hint in the hint line for a while, or says why there is none.
    function useHintNow() {
      var now = performance.now();
      var h = api.useHint(state);
      if (h.ok) {
        fx.hint = { text: 'Hint: ' + h.text, until: now + 9000 };
        sound.play('turn');
        return;
      }
      if (h.reason === 'used') toast('This level has had its hint already.', WARN, now);
      else if (h.reason === 'here') toast('You are in a room on your list. Drop the parcel here.', WARN, now);
      else if (h.reason === 'noroute') toast('No clear way on from here yet. Turn and look around.', WARN, now);
    }

    function doAction(a) {
      if (a === 'help') {
        openHelp(!helpOpen);
        return;
      }
      if (a === 'escape') {
        if (helpOpen) openHelp(false);
        return;
      }
      if (helpOpen) return; // the game is paused while the help panel is open
      if (a === 'restart') {
        // After a Rush house has ended, restart means the next step, never a replay (no double count).
        if (state.rush && state.status !== 'playing' && state.status !== 'study') primary();
        else state = state.rush ? newRushHouse(state.levelIndex) : newLevel(state.levelIndex);
        return;
      }
      if (a === 'pause') {
        api.togglePause(state);
        return;
      }
      if (a === 'hint') {
        useHintNow();
        return;
      }
      if (a === 'primary') {
        if (state.paused) api.togglePause(state);
        else if (state.status === 'playing') api.drop(state);
        else primary();
        return;
      }
      if (a === 'left' || a === 'right' || a === 'around') api.turn(state, a);
      else if (a === 'forward') api.walk(state);
      else if (a === 'drop') api.drop(state);
    }

    var KEY_ACTIONS = {
      ArrowLeft: 'left', a: 'left', A: 'left',
      ArrowRight: 'right', d: 'right', D: 'right',
      ArrowUp: 'forward', w: 'forward', W: 'forward',
      ArrowDown: 'around', s: 'around', S: 'around',
      e: 'drop', E: 'drop',
      ' ': 'primary', Spacebar: 'primary', Enter: 'primary',
      r: 'restart', R: 'restart',
      p: 'pause', P: 'pause',
      h: 'help', H: 'help', Escape: 'escape'
    };

    window.addEventListener('keydown', function (ev) {
      var a = KEY_ACTIONS[ev.key];
      if (!a) return;
      ev.preventDefault();
      if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
        document.activeElement.blur();
      }
      if (ev.repeat) return;
      doAction(a);
    });

    // Tap-and-hold turn buttons: one turn on press, then keep turning while held.
    document.querySelectorAll('[data-hold]').forEach(function (btn) {
      var action = btn.getAttribute('data-hold');
      var delay = null;
      var repeat = null;
      function stop() {
        clearTimeout(delay);
        clearInterval(repeat);
        delay = null;
        repeat = null;
      }
      btn.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        doAction(action);
        stop();
        delay = setTimeout(function () {
          repeat = setInterval(function () { doAction(action); }, 260);
        }, 420);
      });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (t) {
        btn.addEventListener(t, stop);
      });
      btn.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    });

    document.querySelectorAll('[data-action]').forEach(function (btn) {
      btn.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        doAction(btn.getAttribute('data-action'));
      });
    });

    el.overlayBtn.addEventListener('click', function () {
      el.overlayBtn.blur();
      if (helpOpen) return;
      primary();
    });
    el.helpBtn.addEventListener('click', function () { doAction('help'); });
    el.helpClose.addEventListener('click', function () { doAction('escape'); });
    el.restartBtn.addEventListener('click', function () { doAction('restart'); });
    el.pauseBtn.addEventListener('click', function () {
      el.pauseBtn.blur();
      doAction('pause');
    });
    el.hintBtn.addEventListener('click', function () {
      el.hintBtn.blur();
      doAction('hint');
    });
    el.dailyBtn.addEventListener('click', function () {
      el.dailyBtn.blur();
      if (!helpOpen) startDaily();
    });
    el.rushBtn.addEventListener('click', function () {
      el.rushBtn.blur();
      if (!helpOpen) startRush();
    });
    el.rushExit.addEventListener('click', function () {
      el.rushExit.blur();
      if (!helpOpen) leaveRush();
    });
    // The look and difficulty buttons on the start screen. Each one is saved when picked.
    document.querySelectorAll('button[data-look]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        btn.blur();
        if (!helpOpen && onStartScreen()) applyLook(btn.getAttribute('data-look'), true);
      });
    });
    document.querySelectorAll('button[data-difficulty]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        btn.blur();
        setDifficulty(btn.getAttribute('data-difficulty'));
      });
    });

    // Copies the share line. Without clipboard access (or if it is refused) a box shows the text.
    el.shareBtn.addEventListener('click', function () {
      el.shareBtn.blur();
      shareLine = shareLineNow();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(shareLine).then(function () {
          toast('Copied to the clipboard.', GOOD, performance.now());
        }, function () { showShareBox(); });
      } else {
        showShareBox();
      }
    });
    function showShareBox() {
      shareOpen = true;
      el.shareText.value = shareLine;
      el.shareBox.hidden = false;
      toast('Copy is not available here. Select the text in the box and copy it.', WARN, performance.now());
      el.shareText.focus();
      el.shareText.select();
    }
    el.tutSkip.addEventListener('click', function () {
      el.tutSkip.blur();
      api.skipTutorial(state);
    });

    function starLine(n) {
      return '★'.repeat(n) + '☆'.repeat(3 - n) + '   ' + n + ' of 3 stars';
    }

    function totalStars() {
      return stars.reduce(function (sum, n) { return sum + n; }, 0);
    }

    function refreshHud() {
      var cfg = cfgOf(state);
      var label = state.rush ? cfg.name + ' (Rush, endless)'
        : cfg.name + ' of ' + LEVELS.length + ' (' + api.DIFFICULTIES[state.difficulty].name + ')';
      setText(el.level, label + (state.status === 'study' ? ' - look at the plan' : ''));
      setText(el.clock, state.tutorialStep > 0 ? 'Clock paused while you learn' : 'Time left: ' + Math.ceil(state.timeLeft) + ' s');
      setText(el.toDo, 'To deliver: ' + list(state.remaining));
      setText(el.done, 'Delivered: ' + list(state.delivered) +
        (state.penalties ? '   Wrong drops: ' + state.penalties : ''));
      setText(el.score, state.rush
        ? 'Score: ' + scoreNow() + '   Best Rush: ' + rushBest
        : 'Score: ' + scoreNow() + '   High score: ' + run.best);
      var extra = [];
      state.locks.forEach(function (lock) {
        var what = lock.open ? 'open'
          : lock.keyHeld ? 'key in your bag'
          : 'key in Room ' + lock.keyRoom;
        extra.push('Locked Room ' + lock.room + ': ' + what);
      });
      if (state.fragile) extra.push('Fragile parcel: a wrong drop breaks it');
      setText(el.extras, extra.join('   '));
      el.extras.hidden = extra.length === 0;

      var playing = state.status === 'playing';
      setText(el.pauseBtn, state.paused ? 'Resume (P)' : 'Pause (P)');
      el.pauseBtn.setAttribute('aria-pressed', state.paused ? 'true' : 'false');
      el.pauseBtn.disabled = !playing;
      setText(el.hintBtn, state.hintUsed ? 'Hint used' : 'Hint (costs ' + api.HINT_COST + ' s)');
      el.hintBtn.disabled = !(playing && !state.paused && state.tutorialStep === 0 && !state.hintUsed);
    }

    function hintText() {
      if (state.status !== 'playing' || state.tutorialStep > 0) return '';
      var noKey = state.locks.filter(function (l) { return !l.keyHeld; });
      if (noKey.length) return 'Find the key for locked Room ' + noKey[0].room + ': walk into Room ' + noKey[0].keyRoom + '.';
      var notOpen = state.locks.filter(function (l) { return !l.open; });
      if (notOpen.length) return 'Walk into locked Room ' + notOpen[0].room + ' to open it.';
      if (state.fragile) return 'Check the room number before you drop. A wrong drop breaks the parcel.';
      return 'Turn to read the door plates. Walk through a door to move.';
    }

    function refreshHint(now) {
      var shown = fx.hint && now < fx.hint.until ? fx.hint.text : hintText();
      setText(el.hint, shown);
    }

    function refreshTutorial(now) {
      var showGuide = state.status === 'playing' && state.tutorialStep > 0 && !helpOpen;
      var showDone = state.status === 'playing' && !showGuide && !helpOpen && now < fx.tutDoneUntil;
      el.tutorial.hidden = !(showGuide || showDone);
      var hot = showGuide ? TUT[state.tutorialStep].hot : [];
      Object.keys(hotButtons).forEach(function (k) {
        hotButtons[k].classList.toggle('hot', hot.indexOf(k) >= 0);
      });
      if (showGuide) {
        setText(el.tutStep, TUT[state.tutorialStep].step);
        setText(el.tutText, TUT[state.tutorialStep].text);
      } else if (showDone) {
        setText(el.tutStep, 'Well done');
        setText(el.tutText, 'Now the rooms start to swap while you are not looking. Deliver the rest of your list.');
      }
      el.tutSkip.hidden = !showGuide;
    }

    function refreshPanel() {
      var cfg = cfgOf(state);
      var title = '';
      var text = '';
      var btn = '';
      var starText = '';
      var startScreen = state.status === 'study' && state.levelIndex === 0 && !state.rush;
      var canShare = (state.status === 'won' && !state.rush) || (state.status === 'lost' && state.rush);
      el.dailyBtn.hidden = !startScreen;
      el.rushBtn.hidden = !startScreen;
      el.badgeLine.hidden = !startScreen;
      el.streakLine.hidden = !startScreen;
      el.options.hidden = !startScreen;
      if (startScreen) {
        setText(el.badgeLine, badgeSummary());
        setText(el.streakLine, streakSummary());
        setText(el.difficultyLine, difficultySummary());
        setText(el.rushBtn, 'Rush mode: endless, one lost house ends it. Best: ' + rushBest);
      }
      el.rushExit.hidden = !(state.rush && state.status === 'lost');
      el.shareBtn.hidden = !canShare;
      el.shareBox.hidden = !(canShare && shareOpen);
      if (el.shareText.value !== shareLine) el.shareText.value = shareLine;
      if (state.paused && state.status === 'playing') {
        title = 'Paused';
        text = 'The clock and the rooms are stopped. Press P, or tap Resume, to carry on.';
        btn = 'Resume';
      } else if (state.status === 'study') {
        title = cfg.name + ': look at the plan';
        text = (runMode.daily ? "Today's house, the same for everyone today (" + runMode.day + '). ' : '') +
          cfg.news + ' Your list: ' + list(state.remaining) + '.';
        text += state.studyLeft !== null
          ? ' Starting in ' + Math.ceil(state.studyLeft) + ' s.'
          : ' Press the button when you are ready.';
        btn = cfg.tutorial ? 'Start the guided round' : 'Start now';
      } else if (state.status === 'won' && state.rush) {
        var rushBonus = api.speedBonus(state);
        title = 'House ' + (state.levelIndex + 1) + ' cleared!';
        text = 'All parcels delivered. Time left: ' + Math.max(0, Math.floor(state.timeLeft)) + ' s.' +
          (rushBonus ? ' Speed bonus: +' + rushBonus + ' points.' : ' Speed bonus: none.') +
          ' Rush so far: ' + rushRun.cleared + (rushRun.cleared === 1 ? ' house' : ' houses') +
          ', score ' + rushRun.total + '. The next house is bigger and has less time.';
        btn = 'Next house';
      } else if (state.status === 'lost' && state.rush) {
        title = 'Rush over';
        text = (state.endReason === 'broken' ? 'A wrong drop breaks a fragile parcel. ' : 'Out of time. ') +
          'Still to deliver: ' + list(state.remaining) + '. Houses cleared: ' + rushRun.cleared +
          '. Rush score: ' + rushRun.total + '. Best Rush: ' + rushRun.best + '.' +
          (rushRun.newBest ? ' New best Rush!' : '');
        btn = 'Try Rush again';
      } else if (state.status === 'won') {
        var bonus = api.speedBonus(state);
        var bonusLine = bonus
          ? ' Speed bonus: +' + bonus + ' points for ' + Math.floor(state.timeLeft) + ' s to spare.'
          : ' Speed bonus: none (no time to spare).';
        var scoreLine = ' Score: ' + run.total + '.' + (run.newBest ? ' New high score!' : ' High score: ' + run.best + '.');
        if (state.isLast) {
          title = 'All ' + LEVELS.length + ' levels done!';
          var dailyLine = runMode.daily
            ? ' ' + streakText(api.currentStreak(store, api.dayKey(new Date())).count) : '';
          text = 'Ghost Courier complete. Total stars: ' + totalStars() + ' of ' + (LEVELS.length * 3) + '.' +
            bonusLine + scoreLine + dailyLine;
          btn = 'Play again';
        } else {
          title = cfg.name + ' complete!';
          text = 'All parcels delivered. Time left: ' + Math.max(0, Math.floor(state.timeLeft)) + ' s.' + bonusLine + scoreLine;
          starText = starLine(api.starsFor(state));
          btn = 'Next level';
        }
      } else if (state.status === 'lost') {
        title = state.endReason === 'broken' ? 'The fragile parcel broke' : 'Out of time';
        text = (state.endReason === 'broken' ? 'A wrong drop breaks a fragile parcel. ' : '') +
          'Still to deliver: ' + list(state.remaining) + '.' +
          ' Score kept: ' + run.total + '. High score: ' + run.best + '.';
        btn = 'Try again';
      }
      if (!btn) {
        el.overlay.hidden = true;
        return;
      }
      el.overlay.hidden = false;
      setText(el.overlayTitle, title);
      setText(el.overlayText, text);
      setText(el.overlayBtn, btn);
      el.overlayStars.hidden = !starText;
      setText(el.overlayStars, starText);
    }

    // ----- drawing helpers -----

    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function poly(pts, fill) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }

    function hexToRgb(hex) {
      var n = parseInt(hex.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }

    // t of colour a and (1 - t) of colour b, as a CSS colour.
    function mix(a, b, t) {
      var x = hexToRgb(a);
      var y = hexToRgb(b);
      var out = [0, 1, 2].map(function (i) { return Math.round(x[i] * t + y[i] * (1 - t)); });
      return 'rgb(' + out.join(',') + ')';
    }

    function padlock(cx, cy, color) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy - 4, 7, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = color;
      roundRect(cx - 10, cy - 4, 20, 16, 3);
      ctx.fill();
      ctx.restore();
    }

    function parcel(cx, cy, fragile) {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 15, 20, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b98b55';
      roundRect(cx - 18, cy - 12, 36, 24, 3);
      ctx.fill();
      ctx.fillStyle = '#e7c48f';
      ctx.fillRect(cx - 2, cy - 12, 4, 24);
      ctx.fillRect(cx - 18, cy - 2, 36, 4);
      if (fragile) {
        ctx.fillStyle = BAD;
        ctx.beginPath();
        ctx.arc(cx + 9, cy - 6, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', cx + 9, cy - 5);
      }
      ctx.restore();
    }

    // ----- drawing the scene -----

    function drawPlan() {
      var size = state.size;
      var cell = size === 3 ? 104 : 74;
      var gap = size === 3 ? 12 : 8;
      var total = size * cell + (size - 1) * gap;
      var x0 = (W - total) / 2;
      var y0 = 40;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e8ecf6';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('House plan', W / 2, 20);
      for (var p = 0; p < size * size; p++) {
        var r = Math.floor(p / size);
        var c = p % size;
        var x = x0 + c * (cell + gap);
        var y = y0 + r * (cell + gap);
        var room = state.layout[p];
        ctx.fillStyle = roomColour(room);
        roundRect(x, y, cell, cell, 10);
        ctx.fill();
        if (state.remaining.indexOf(room) >= 0) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 4;
          roundRect(x + 2, y + 2, cell - 4, cell - 4, 9);
          ctx.stroke();
        }
        if (api.lockAt(state, room)) {
          ctx.strokeStyle = BAD;
          ctx.lineWidth = 3;
          roundRect(x + 6, y + 6, cell - 12, cell - 12, 7);
          ctx.stroke();
        }
        ctx.fillStyle = '#1a1408';
        ctx.font = (size === 3 ? '13px' : '11px') + ' system-ui, sans-serif';
        ctx.fillText('Room', x + cell / 2, y + (size === 3 ? 18 : 14));
        ctx.font = 'bold ' + (size === 3 ? '36px' : '28px') + ' system-ui, sans-serif';
        ctx.fillText(String(room), x + cell / 2, y + cell / 2 + 4);
        var tag = '';
        if (p === state.centre) tag = 'START';
        else if (state.locks.some(function (l) { return l.keyRoom === room; })) tag = 'KEY';
        else if (api.lockAt(state, room)) tag = 'LOCKED';
        if (tag) {
          ctx.font = 'bold 11px system-ui, sans-serif';
          ctx.fillText(tag, x + cell / 2, y + cell - (size === 3 ? 14 : 11));
        }
      }
      var legend = 'White border: on your list.';
      if (state.locks.length) legend += '  Red border: locked room.';
      ctx.fillStyle = '#c9d1e3';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText(legend, W / 2, 392);
    }

    function drawRoom(now) {
      var size = state.size;
      var dir = state.dir;
      var front = api.frontOf(state);
      var left = api.neighbour(size, state.pos, api.turnLeft(dir));
      var right = api.neighbour(size, state.pos, api.turnRight(dir));
      var behind = api.neighbour(size, state.pos, api.turnAround(dir));
      var frontRoom = front >= 0 ? state.layout[front] : 0;
      var frontLock = frontRoom !== 0 ? api.lockAt(state, frontRoom) : null;
      var frontLocked = !!frontLock && !frontLock.keyHeld;

      // ceiling, side walls and floor, drawn in perspective
      poly([[0, 0], [640, 0], [490, 50], [150, 50], [0, 30]], theme.ceiling);
      poly([[0, 30], [150, 50], [150, 300], [0, 372]], theme.side);
      poly([[640, 30], [490, 50], [490, 300], [640, 372]], theme.side);
      poly([[0, 372], [150, 300], [490, 300], [640, 372], [640, 400], [0, 400]], theme.floor);

      // the wall you face, tinted with the colour of the room behind it
      ctx.fillStyle = front >= 0 ? mix(roomColour(frontRoom), theme.wall, 0.35) : theme.blank;
      ctx.fillRect(150, 50, 340, 250);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (front >= 0) {
        // a door that lights up when you face it; it also flares when you turn to it
        var since = now - fx.turnT;
        var glow = 0.55 + 0.45 * Math.sin(now / 420);
        if (since < 700) glow = Math.max(glow, 1 - since / 700);
        ctx.fillStyle = theme.door;
        roundRect(250, 120, 140, 180, 6);
        ctx.fill();
        ctx.save();
        ctx.shadowColor = frontLocked ? 'rgba(229,72,77,0.9)' : 'rgba(255,214,120,' + (0.35 + 0.6 * glow).toFixed(2) + ')';
        ctx.shadowBlur = 10 + 26 * glow;
        ctx.strokeStyle = frontLocked ? BAD : theme.frame;
        ctx.lineWidth = 6;
        ctx.strokeRect(250, 120, 140, 180);
        ctx.restore();
        ctx.fillStyle = theme.frame;
        ctx.beginPath();
        ctx.arc(372, 214, 4, 0, Math.PI * 2);
        ctx.fill();
        if (frontLocked) padlock(320, 210, BAD);

        // the door plate shows the room number, on the room's colour
        ctx.fillStyle = roomColour(frontRoom);
        roundRect(215, 72, 210, 36, 8);
        ctx.fill();
        ctx.fillStyle = '#1a1408';
        ctx.font = 'bold 20px system-ui, sans-serif';
        ctx.fillText('Room ' + frontRoom + (frontLocked ? '  (locked)' : ''), 320, 91);
      } else {
        ctx.fillStyle = '#cfd6e6';
        ctx.font = '20px system-ui, sans-serif';
        ctx.fillText('Solid wall', 320, 170);
      }

      // the side walls: a green pill when there is a door
      function sideLabel(x, title, hasDoor) {
        ctx.fillStyle = hasDoor ? '#2f6b4a' : '#2a3148';
        if (hasDoor) {
          ctx.save();
          ctx.shadowColor = 'rgba(120,230,160,0.7)';
          ctx.shadowBlur = 14;
          roundRect(x, 168, 104, 46, 10);
          ctx.fill();
          ctx.restore();
        } else {
          roundRect(x, 168, 104, 46, 10);
          ctx.fill();
        }
        ctx.fillStyle = '#e8ecf6';
        ctx.font = '12px system-ui, sans-serif';
        ctx.fillText(title, x + 52, 180);
        ctx.fillStyle = hasDoor ? '#d8ffe0' : '#8a93a8';
        ctx.font = 'bold 16px system-ui, sans-serif';
        ctx.fillText(hasDoor ? 'door' : 'wall', x + 52, 200);
      }
      sideLabel(14, 'LEFT', left >= 0);
      sideLabel(522, 'RIGHT', right >= 0);

      // what is behind you
      ctx.fillStyle = behind >= 0 ? '#2f6b4a' : '#2a3148';
      roundRect(12, 36, 170, 24, 8);
      ctx.fill();
      ctx.fillStyle = '#e8ecf6';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText('Behind you: ' + (behind >= 0 ? 'door' : 'wall'), 97, 48);

      // top labels
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e8ecf6';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText('You are in Room ' + state.layout[state.pos], 12, 20);
      ctx.textAlign = 'right';
      ctx.fillText('Facing ' + api.DIRS[dir].name, W - 12, 20);

      // the parcel, hopping a little when you walk
      var p = Math.min(1, Math.max(0, (now - fx.walkT) / 450));
      var hop = p < 1 ? -Math.sin(p * Math.PI) * 14 : 0;
      var bob = Math.sin(now / 450) * 1.5;
      if (p < 1) {
        ctx.fillStyle = 'rgba(5,6,10,' + (0.45 * (1 - p)).toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
      }
      parcel(320, 318 + hop + bob, state.fragile);

      // little position map (no numbers)
      var cell = size === 3 ? 26 : 20;
      var gap = size === 3 ? 4 : 3;
      var mapW = size * cell + (size - 1) * gap;
      var x0 = W - mapW - 14;
      var y0 = H - mapW - 10;
      for (var q = 0; q < size * size; q++) {
        var r = Math.floor(q / size);
        var c = q % size;
        ctx.fillStyle = q === state.pos ? '#f4e3b5' : '#3a4460';
        ctx.fillRect(x0 + c * (cell + gap), y0 + r * (cell + gap), cell, cell);
      }
    }

    function drawFlash(now) {
      var f = fx.flash;
      if (!f) return;
      var p = (now - f.t0) / f.dur;
      if (p >= 1) {
        fx.flash = null;
        return;
      }
      ctx.save();
      ctx.globalAlpha = 0.35 * (1 - p);
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    function drawToast(now) {
      var t = fx.toast;
      if (!t) return;
      var age = now - t.t0;
      if (age > t.dur) {
        fx.toast = null;
        return;
      }
      var alpha = age > t.dur - 400 ? (t.dur - age) / 400 : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      var w = ctx.measureText(t.text).width + 40;
      ctx.fillStyle = 'rgba(8,10,18,0.9)';
      roundRect(W / 2 - w / 2, 358, w, 30, 15);
      ctx.fill();
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.arc(W / 2 - w / 2 + 16, 373, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2f4fa';
      ctx.fillText(t.text, W / 2 - w / 2 + 28, 374);
      ctx.restore();
    }

    function draw(now) {
      ctx.fillStyle = theme.canvas;
      ctx.fillRect(0, 0, W, H);
      ctx.textBaseline = 'middle';
      var aria;
      if (state.status === 'study') {
        drawPlan();
        aria = 'House plan. Your list: ' + list(state.remaining) + '.';
      } else {
        drawRoom(now);
        var front = api.frontOf(state);
        aria = 'You are in Room ' + state.layout[state.pos] + ', facing ' + api.DIRS[state.dir].name +
          (front >= 0 ? ', a door in front' : ', a solid wall in front') + '.';
      }
      if (aria !== lastAria) {
        lastAria = aria;
        canvas.setAttribute('aria-label', aria);
      }
      drawFlash(now);
      drawToast(now);
    }

    // ----- turning game events into feedback -----

    function flash(color, now) {
      fx.flash = { color: color, t0: now, dur: 520 };
    }

    function toast(text, color, now) {
      fx.toast = { text: text, color: color, t0: now, dur: 2400 };
      // screen readers hear the same line (the canvas itself is not read out)
      if (el.announce) setText(el.announce, text);
    }

    function handleEvents(now) {
      var evs = state.events;
      state.events = [];
      evs.forEach(function (ev) {
        switch (ev.type) {
          case 'walk': fx.walkT = now; break;
          case 'turn':
            fx.turnT = now;
            sound.play('turn');
            break;
          case 'delivered':
            flash(GOOD, now);
            toast('Delivered to Room ' + ev.room + '! +' + api.SCORE.DELIVERY, GOOD, now);
            // the last drop of a level plays the fanfare instead of the chime
            if (state.status !== 'won') sound.play('chime');
            break;
          case 'tutorial-done':
            fx.tutDoneUntil = now + 4000;
            break;
          case 'tutorial-wrong':
            flash(WARN, now);
            sound.play('buzz');
            toast(state.tutorialStep === 3
              ? 'Not on your list. No time lost while you learn.'
              : 'Not yet. Follow the steps above.', WARN, now);
            break;
          case 'wrong':
            flash(BAD, now);
            sound.play('buzz');
            toast('Wrong room. ' + api.DROP_PENALTY + ' seconds and ' + api.SCORE.WRONG + ' points lost.', BAD, now);
            break;
          case 'broken':
            flash(BAD, now);
            sound.play('buzz');
            toast('The fragile parcel broke. Level over.', BAD, now);
            break;
          case 'locked':
            toast('Locked. Find the key first.', WARN, now);
            break;
          case 'wall':
            toast('Solid wall. Turn to find a door.', WARN, now);
            break;
          case 'key':
            flash(GOOD, now);
            toast('You found the key!', GOOD, now);
            break;
          case 'unlock':
            flash(GOOD, now);
            toast('The locked room is open.', GOOD, now);
            break;
          default:
            break;
        }
      });
    }

    function frame(now) {
      var dt = last === null ? 0 : Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      if (helpOpen) dt = 0;
      api.tick(state, dt, swapRng);
      if ((state.status === 'won' || state.status === 'lost') && recordedState !== state) {
        recordedState = state;
        if (state.rush) {
          // a Rush house counts once: a win adds its points, the first loss ends the run
          api.recordRush(rushRun, state, store);
          rushBest = rushRun.best;
          if (state.status === 'won') sound.play('fanfare');
        } else if (state.status === 'won') {
          stars[state.levelIndex] = api.starsFor(state);
          api.recordWin(run, state, store);
          // Today's house counts as a streak day only when all five levels are won.
          if (runMode.daily && state.isLast) api.streakAfterWin(store, runMode.day);
          var fresh = api.awardBadges(store, state, runMode.daily);
          if (fresh.length) {
            badgeIds = api.readBadges(store);
            pendingBadges = fresh;
          }
          sound.play('fanfare');
        }
      }
      handleEvents(now);
      if (pendingBadges) {
        // after the events, so the "Delivered" line of the last drop does not hide it
        var names = api.BADGES.filter(function (b) { return pendingBadges.indexOf(b.id) >= 0; })
          .map(function (b) { return b.name; });
        toast('Badge earned: ' + names.join(', '), GOOD, now);
        pendingBadges = null;
      }
      refreshHud();
      refreshHint(now);
      refreshTutorial(now);
      refreshPanel();
      draw(now);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
})();
