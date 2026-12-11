/*
 * Ghost Courier - game.js
 *
 * The rules are plain functions, so they can be checked in Node.
 * In the browser the same file also draws the game on a canvas.
 *
 * The house is a square grid of positions: 3 x 3 on levels 1 to 3, 4 x 4 on
 * level 4. Every position is a room, and each room has a room number shown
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
  var LEVELS = [
    {
      name: 'Level 1', size: 3, addresses: 3, time: 90, shuffleEvery: 8, study: 0,
      tutorial: true, locked: false, fragile: false,
      news: 'A short guided first round. The clock waits until you start.'
    },
    {
      name: 'Level 2', size: 3, addresses: 5, time: 85, shuffleEvery: 5, study: 10,
      tutorial: false, locked: false, fragile: false,
      news: 'More addresses, and the rooms swap faster.'
    },
    {
      name: 'Level 3', size: 3, addresses: 5, time: 85, shuffleEvery: 4, study: 12,
      tutorial: false, locked: true, fragile: false,
      news: 'New: a locked room. Walk into the key room first, then into the locked room.'
    },
    {
      name: 'Level 4', size: 4, addresses: 6, time: 110, shuffleEvery: 3.5, study: 14,
      tutorial: false, locked: true, fragile: true,
      news: 'New: a 4 by 4 house, and a fragile parcel. A wrong drop breaks it and ends the level.'
    }
  ];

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

  // A locked room can be entered only once the courier carries the key.
  function canEnter(state, pos) {
    return !(state.layout[pos] === state.lockedRoom && !state.hasKey);
  }

  function startLevel(index, rng) {
    rng = rng || Math.random;
    var cfg = LEVELS[index];
    var size = cfg.size;
    var count = size * size;
    var centre = centreOf(size);
    var all = [];
    for (var n = 1; n <= count; n++) all.push(n);
    var layout = shuffleList(all, rng);      // layout[position] = room number
    var start = layout[centre];
    var others = shuffleList(layout.filter(function (x) { return x !== start; }), rng);
    var lockedRoom = 0;
    var keyRoom = 0;
    var addresses;
    if (cfg.locked) {
      // The locked room is one of the addresses. The key sits in another room
      // (never the start room) and is not an address, so the trip to it is extra.
      lockedRoom = others[0];
      keyRoom = others[1];
      addresses = [lockedRoom].concat(others.slice(2, 2 + cfg.addresses - 1));
    } else {
      addresses = others.slice(0, cfg.addresses);
    }
    addresses.sort(function (a, b) { return a - b; });
    return {
      levelIndex: index,
      levelName: cfg.name,
      isLast: index === LEVELS.length - 1,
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
      lockedRoom: lockedRoom,                      // 0 when the level has no lock
      keyRoom: keyRoom,
      hasKey: false,
      lockOpen: false,
      fragile: cfg.fragile,
      endReason: '',                               // 'time' or 'broken' when lost
      status: 'study', // study -> playing -> won | lost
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

  function turn(state, action) {
    if (state.status !== 'playing') return false;
    if (action === 'left') state.dir = turnLeft(state.dir);
    else if (action === 'right') state.dir = turnRight(state.dir);
    else if (action === 'around') state.dir = turnAround(state.dir);
    else return false;
    emit(state, 'turn');
    if (state.tutorialStep === 1) state.tutorialStep = 2;
    return true;
  }

  function walk(state) {
    if (state.status !== 'playing') return false;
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
    if (room === state.keyRoom && !state.hasKey) {
      state.hasKey = true;
      emit(state, 'key', room);
    }
    if (room === state.lockedRoom && !state.lockOpen) {
      state.lockOpen = true;
      emit(state, 'unlock', room);
    }
    if (state.tutorialStep === 2) state.tutorialStep = 3;
    return true;
  }

  // Drop the parcel in the current room.
  // Returns 'delivered', 'wrong', 'broken' or 'ignored'.
  function drop(state) {
    if (state.status !== 'playing') return 'ignored';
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
    var cfg = LEVELS[state.levelIndex];
    var stars = 1;
    if (state.penalties === 0) stars++;
    if (state.timeLeft >= cfg.time / 3) stars++;
    return stars;
  }

  var api = {
    DIRS: DIRS,
    LEVELS: LEVELS,
    DROP_PENALTY: DROP_PENALTY,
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
    var WALL = '#4b5470';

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
      extras: byId('extras'),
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
      restartBtn: byId('restart-btn')
    };
    var hotButtons = {
      left: document.querySelector('[data-hold="left"]'),
      right: document.querySelector('[data-hold="right"]'),
      forward: document.querySelector('[data-action="forward"]'),
      drop: document.querySelector('[data-action="drop"]')
    };

    var rng = Math.random;
    var state = api.startLevel(0, rng);
    var last = null;
    var helpOpen = false;
    var recordedState = null;
    var stars = [];
    var fx = { flash: null, toast: null, walkT: -1e9, turnT: -1e9, tutDoneUntil: 0 };
    var lastAria = '';

    function list(nums) {
      return nums.length ? nums.join(', ') : 'none';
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
      } else if (state.status === 'won') {
        if (state.isLast) stars = [];
        state = api.startLevel(state.isLast ? 0 : state.levelIndex + 1, rng);
      } else if (state.status === 'lost') {
        state = api.startLevel(state.levelIndex, rng);
      }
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
        state = api.startLevel(state.levelIndex, rng);
        return;
      }
      if (a === 'primary') {
        if (state.status === 'playing') api.drop(state);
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
      var cfg = LEVELS[state.levelIndex];
      setText(el.level, cfg.name + ' of ' + LEVELS.length + (state.status === 'study' ? ' - look at the plan' : ''));
      setText(el.clock, state.tutorialStep > 0 ? 'Clock paused while you learn' : 'Time left: ' + Math.ceil(state.timeLeft) + ' s');
      setText(el.toDo, 'To deliver: ' + list(state.remaining));
      setText(el.done, 'Delivered: ' + list(state.delivered) +
        (state.penalties ? '   Wrong drops: ' + state.penalties : ''));
      var extra = [];
      if (cfg.locked) {
        extra.push(state.hasKey ? 'Key: in your bag' : 'Key: in Room ' + state.keyRoom);
        extra.push('Locked room: ' + state.lockedRoom + (state.lockOpen ? ' (open)' : ''));
      }
      if (state.fragile) extra.push('Fragile parcel: a wrong drop breaks it');
      setText(el.extras, extra.join('   '));
      el.extras.hidden = extra.length === 0;
    }

    function hintText() {
      if (state.status !== 'playing' || state.tutorialStep > 0) return '';
      if (state.lockedRoom && !state.hasKey) return 'Find the key: walk into Room ' + state.keyRoom + '.';
      if (state.lockedRoom && !state.lockOpen) return 'Walk into locked Room ' + state.lockedRoom + ' to open it.';
      if (state.fragile) return 'Check the room number before you drop. A wrong drop breaks the parcel.';
      return 'Turn to read the door plates. Walk through a door to move.';
    }

    function refreshHint() {
      setText(el.hint, hintText());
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
      var cfg = LEVELS[state.levelIndex];
      var title = '';
      var text = '';
      var btn = '';
      var starText = '';
      if (state.status === 'study') {
        title = cfg.name + ': look at the plan';
        text = cfg.news + ' Your list: ' + list(state.remaining) + '.';
        text += state.studyLeft !== null
          ? ' Starting in ' + Math.ceil(state.studyLeft) + ' s.'
          : ' Press the button when you are ready.';
        btn = cfg.tutorial ? 'Start the guided round' : 'Start now';
      } else if (state.status === 'won') {
        if (state.isLast) {
          title = 'All four levels done!';
          text = 'Ghost Courier complete. Total stars: ' + totalStars() + ' of ' + (LEVELS.length * 3) + '.';
          btn = 'Play again';
        } else {
          title = cfg.name + ' complete!';
          text = 'All parcels delivered. Time left: ' + Math.ceil(state.timeLeft) + ' s.';
          starText = starLine(api.starsFor(state));
          btn = 'Next level';
        }
      } else if (state.status === 'lost') {
        title = state.endReason === 'broken' ? 'The fragile parcel broke' : 'Out of time';
        text = (state.endReason === 'broken' ? 'A wrong drop breaks a fragile parcel. ' : '') +
          'Still to deliver: ' + list(state.remaining) + '.';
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
        if (room === state.lockedRoom) {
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
        else if (room === state.keyRoom) tag = 'KEY';
        else if (room === state.lockedRoom) tag = 'LOCKED';
        if (tag) {
          ctx.font = 'bold 11px system-ui, sans-serif';
          ctx.fillText(tag, x + cell / 2, y + cell - (size === 3 ? 14 : 11));
        }
      }
      var legend = 'White border: on your list.';
      if (LEVELS[state.levelIndex].locked) legend += '  Red border: locked room.';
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
      var frontLocked = frontRoom !== 0 && frontRoom === state.lockedRoom && !state.hasKey;

      // ceiling, side walls and floor, drawn in perspective
      poly([[0, 0], [640, 0], [490, 50], [150, 50], [0, 30]], '#222841');
      poly([[0, 30], [150, 50], [150, 300], [0, 372]], '#343c5c');
      poly([[640, 30], [490, 50], [490, 300], [640, 372]], '#343c5c');
      poly([[0, 372], [150, 300], [490, 300], [640, 372], [640, 400], [0, 400]], '#2b3245');

      // the wall you face, tinted with the colour of the room behind it
      ctx.fillStyle = front >= 0 ? mix(roomColour(frontRoom), WALL, 0.35) : '#5a6378';
      ctx.fillRect(150, 50, 340, 250);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (front >= 0) {
        // a door that lights up when you face it; it also flares when you turn to it
        var since = now - fx.turnT;
        var glow = 0.55 + 0.45 * Math.sin(now / 420);
        if (since < 700) glow = Math.max(glow, 1 - since / 700);
        ctx.fillStyle = '#05060a';
        roundRect(250, 120, 140, 180, 6);
        ctx.fill();
        ctx.save();
        ctx.shadowColor = frontLocked ? 'rgba(229,72,77,0.9)' : 'rgba(255,214,120,' + (0.35 + 0.6 * glow).toFixed(2) + ')';
        ctx.shadowBlur = 10 + 26 * glow;
        ctx.strokeStyle = frontLocked ? BAD : '#c9a46a';
        ctx.lineWidth = 6;
        ctx.strokeRect(250, 120, 140, 180);
        ctx.restore();
        ctx.fillStyle = '#c9a46a';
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
      ctx.fillStyle = '#141826';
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
    }

    function handleEvents(now) {
      var evs = state.events;
      state.events = [];
      evs.forEach(function (ev) {
        switch (ev.type) {
          case 'walk': fx.walkT = now; break;
          case 'turn': fx.turnT = now; break;
          case 'delivered':
            flash(GOOD, now);
            toast('Delivered to Room ' + ev.room + '!', GOOD, now);
            break;
          case 'tutorial-done':
            fx.tutDoneUntil = now + 4000;
            break;
          case 'tutorial-wrong':
            flash(WARN, now);
            toast(state.tutorialStep === 3
              ? 'Not on your list. No time lost while you learn.'
              : 'Not yet. Follow the steps above.', WARN, now);
            break;
          case 'wrong':
            flash(BAD, now);
            toast('Wrong room. ' + api.DROP_PENALTY + ' seconds lost.', BAD, now);
            break;
          case 'broken':
            flash(BAD, now);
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
      api.tick(state, dt, rng);
      if (state.status === 'won' && recordedState !== state) {
        recordedState = state;
        stars[state.levelIndex] = api.starsFor(state);
      }
      handleEvents(now);
      refreshHud();
      refreshHint();
      refreshTutorial(now);
      refreshPanel();
      draw(now);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
})();
