/*
 * Ghost Courier - game.js
 *
 * The rules are plain functions, so they can be checked in Node.
 * In the browser the same file also draws the game on a canvas.
 *
 * The house is a 3 x 3 grid of positions. Every position is a room, and
 * each room has a room number (1 to 9) shown on the plate of its door.
 * Neighbouring rooms are joined by doors; outside walls are solid.
 * The room numbers swap places now and then, but never the room the
 * courier is standing in or the room directly in front of the courier.
 */
(function () {
  'use strict';

  var GRID = 3;
  var ROOMS = 9;
  var CENTRE = 4;
  // Facing directions: 0 north, 1 east, 2 south, 3 west.
  var DIRS = [
    { name: 'north', dr: -1, dc: 0 },
    { name: 'east', dr: 0, dc: 1 },
    { name: 'south', dr: 1, dc: 0 },
    { name: 'west', dr: 0, dc: -1 }
  ];
  var DROP_PENALTY = 10; // seconds lost for a drop in a room that is not on the list
  var LEVELS = [
    { name: 'Level 1', addresses: 3, time: 90, shuffleEvery: 7, study: 8 },
    { name: 'Level 2', addresses: 5, time: 85, shuffleEvery: 4, study: 10 }
  ];

  // ---------- rules (pure, testable) ----------

  // Position reached from pos by walking in dir, or -1 when that is an outside wall.
  function neighbour(pos, dir) {
    var r = Math.floor(pos / GRID) + DIRS[dir].dr;
    var c = (pos % GRID) + DIRS[dir].dc;
    if (r < 0 || c < 0 || r >= GRID || c >= GRID) return -1;
    return r * GRID + c;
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

  function startLevel(index, rng) {
    rng = rng || Math.random;
    var cfg = LEVELS[index];
    var all = [];
    for (var n = 1; n <= ROOMS; n++) all.push(n);
    var layout = shuffleList(all, rng);      // layout[position] = room number
    var start = layout[CENTRE];
    var pool = shuffleList(layout.filter(function (x) { return x !== start; }), rng);
    var addresses = pool.slice(0, cfg.addresses).sort(function (a, b) { return a - b; });
    return {
      levelIndex: index,
      levelName: cfg.name,
      isLast: index === LEVELS.length - 1,
      layout: layout,
      pos: CENTRE,
      dir: 0,
      remaining: addresses,
      delivered: [],
      penalties: 0,
      timeLeft: cfg.time,
      shuffleEvery: cfg.shuffleEvery,
      shuffleTimer: cfg.shuffleEvery,
      shuffles: 0,
      studyLeft: cfg.study,
      status: 'study' // study -> playing -> won | lost
    };
  }

  function startNow(state) {
    if (state.status === 'study') {
      state.studyLeft = 0;
      state.status = 'playing';
    }
    return state;
  }

  function turn(state, action) {
    if (state.status !== 'playing') return false;
    if (action === 'left') state.dir = turnLeft(state.dir);
    else if (action === 'right') state.dir = turnRight(state.dir);
    else if (action === 'around') state.dir = turnAround(state.dir);
    else return false;
    return true;
  }

  function walk(state) {
    if (state.status !== 'playing') return false;
    var next = neighbour(state.pos, state.dir);
    if (next < 0) return false;
    state.pos = next;
    return true;
  }

  // Drop the parcel in the current room.
  // Returns 'delivered', 'wrong' or 'ignored'.
  function drop(state) {
    if (state.status !== 'playing') return 'ignored';
    var room = state.layout[state.pos];
    var idx = state.remaining.indexOf(room);
    if (idx >= 0) {
      state.remaining.splice(idx, 1);
      state.delivered.push(room);
      if (state.remaining.length === 0) state.status = 'won';
      return 'delivered';
    }
    state.penalties++;
    state.timeLeft = Math.max(0, state.timeLeft - DROP_PENALTY);
    if (state.timeLeft === 0) state.status = 'lost';
    return 'wrong';
  }

  // Swap two room numbers in the house. Never touches the room the courier
  // is standing in or the room straight ahead of them (the one they look at).
  // Returns true when a swap happened.
  function shuffleRooms(state, rng) {
    var front = neighbour(state.pos, state.dir);
    var candidates = [];
    for (var p = 0; p < ROOMS; p++) {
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
      state.studyLeft -= dt;
      if (state.studyLeft <= 0) {
        state.studyLeft = 0;
        state.status = 'playing';
      }
      return state;
    }
    if (state.status !== 'playing') return state;
    state.timeLeft -= dt;
    state.shuffleTimer -= dt;
    if (state.shuffleTimer <= 0) {
      state.shuffleTimer = state.shuffleEvery;
      shuffleRooms(state, rng);
    }
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.status = 'lost';
    }
    return state;
  }

  var api = {
    GRID: GRID,
    ROOMS: ROOMS,
    CENTRE: CENTRE,
    DIRS: DIRS,
    LEVELS: LEVELS,
    DROP_PENALTY: DROP_PENALTY,
    neighbour: neighbour,
    turnLeft: turnLeft,
    turnRight: turnRight,
    turnAround: turnAround,
    startLevel: startLevel,
    startNow: startNow,
    turn: turn,
    walk: walk,
    drop: drop,
    shuffleRooms: shuffleRooms,
    tick: tick
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (typeof document !== 'undefined') {
    runBrowser(api);
  }

  // ---------- browser UI ----------

  function runBrowser(api) {
    var canvas = document.getElementById('view');
    var ctx = canvas.getContext('2d');
    var W = canvas.width;
    var H = canvas.height;
    var elLevel = document.getElementById('level');
    var elClock = document.getElementById('clock');
    var elToDo = document.getElementById('to-deliver');
    var elDone = document.getElementById('delivered');
    var panel = document.getElementById('overlay');
    var panelText = document.getElementById('overlay-text');
    var panelBtn = document.getElementById('overlay-btn');
    var rng = Math.random;
    var state = api.startLevel(0, rng);
    var last = null;

    function list(nums) {
      return nums.length ? nums.join(', ') : 'none';
    }

    function primary() {
      if (state.status === 'study') {
        api.startNow(state);
      } else if (state.status === 'won') {
        state = api.startLevel(state.isLast ? 0 : state.levelIndex + 1, rng);
      } else if (state.status === 'lost') {
        state = api.startLevel(state.levelIndex, rng);
      }
    }

    function doAction(a) {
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
      r: 'restart', R: 'restart'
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

    panelBtn.addEventListener('click', function () {
      panelBtn.blur();
      primary();
    });

    function refreshHud() {
      elLevel.textContent = state.levelName + (state.status === 'study' ? ' - study the plan' : '');
      elClock.textContent = 'Time left: ' + Math.ceil(state.timeLeft) + ' s';
      elToDo.textContent = 'To deliver: ' + list(state.remaining);
      elDone.textContent = 'Delivered: ' + list(state.delivered) +
        (state.penalties ? '   Wrong drops: ' + state.penalties : '');
    }

    function refreshPanel() {
      var text = '';
      var btn = '';
      if (state.status === 'study') {
        text = 'Learn the house plan. Deliver to rooms ' + list(state.remaining) +
          '. Rooms can swap places while you are not looking at them. Starting in ' +
          Math.ceil(state.studyLeft) + ' s.';
        btn = 'Start now';
      } else if (state.status === 'won') {
        if (state.isLast) {
          text = 'All parcels delivered on both levels. Ghost Courier complete! Time left: ' +
            Math.ceil(state.timeLeft) + ' s.';
          btn = 'Play again';
        } else {
          text = state.levelName + ' complete. Time left: ' + Math.ceil(state.timeLeft) + ' s.';
          btn = 'Next level';
        }
      } else if (state.status === 'lost') {
        text = 'Out of time. Still to deliver: ' + list(state.remaining) + '.';
        btn = 'Try again';
      }
      if (!btn) {
        panel.hidden = true;
        return;
      }
      panel.hidden = false;
      if (panelText.textContent !== text) panelText.textContent = text;
      if (panelBtn.textContent !== btn) panelBtn.textContent = btn;
    }

    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawPlan() {
      var cell = 104;
      var gap = 12;
      var total = api.GRID * cell + (api.GRID - 1) * gap;
      var x0 = (W - total) / 2;
      var y0 = 40;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e8ecf6';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('House plan', W / 2, 20);
      for (var p = 0; p < api.ROOMS; p++) {
        var r = Math.floor(p / api.GRID);
        var c = p % api.GRID;
        var x = x0 + c * (cell + gap);
        var y = y0 + r * (cell + gap);
        ctx.fillStyle = p === api.CENTRE ? '#3c5687' : '#2a3350';
        roundRect(x, y, cell, cell, 10);
        ctx.fill();
        ctx.fillStyle = '#aab3c8';
        ctx.font = '13px system-ui, sans-serif';
        ctx.fillText('Room', x + cell / 2, y + 18);
        ctx.fillStyle = '#f4e3b5';
        ctx.font = 'bold 36px system-ui, sans-serif';
        ctx.fillText(String(state.layout[p]), x + cell / 2, y + cell / 2 + 6);
        if (p === api.CENTRE) {
          ctx.fillStyle = '#aab3c8';
          ctx.font = '12px system-ui, sans-serif';
          ctx.fillText('you start here', x + cell / 2, y + cell - 14);
        }
      }
    }

    function drawRoom() {
      var dir = state.dir;
      var front = api.neighbour(state.pos, dir);
      var left = api.neighbour(state.pos, api.turnLeft(dir));
      var right = api.neighbour(state.pos, api.turnRight(dir));
      var behind = api.neighbour(state.pos, api.turnAround(dir));

      // floor
      ctx.fillStyle = '#2b3245';
      ctx.fillRect(0, 300, W, H - 300);

      // the wall you face, with its door if there is one
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (front >= 0) {
        ctx.fillStyle = '#4b5470';
        ctx.fillRect(150, 50, 340, 250);
        ctx.fillStyle = '#05060a';
        ctx.fillRect(250, 120, 140, 180);
        ctx.strokeStyle = '#c9a46a';
        ctx.lineWidth = 6;
        ctx.strokeRect(250, 120, 140, 180);
        ctx.fillStyle = '#f4e3b5';
        roundRect(225, 80, 190, 34, 8);
        ctx.fill();
        ctx.fillStyle = '#222';
        ctx.font = 'bold 20px system-ui, sans-serif';
        ctx.fillText('Room ' + state.layout[front], W / 2, 97);
      } else {
        ctx.fillStyle = '#5a6378';
        ctx.fillRect(150, 50, 340, 250);
        ctx.fillStyle = '#cfd6e6';
        ctx.font = '20px system-ui, sans-serif';
        ctx.fillText('Solid wall', W / 2, 170);
      }

      // what is on the other walls
      function sideLabel(x, title, hasDoor) {
        ctx.fillStyle = '#e8ecf6';
        ctx.font = '16px system-ui, sans-serif';
        ctx.fillText(title, x, 170);
        ctx.fillStyle = hasDoor ? '#9fd6a0' : '#8a93a8';
        ctx.font = 'bold 18px system-ui, sans-serif';
        ctx.fillText(hasDoor ? 'door' : 'wall', x, 196);
      }
      sideLabel(75, 'LEFT', left >= 0);
      sideLabel(565, 'RIGHT', right >= 0);
      ctx.fillStyle = '#e8ecf6';
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText('Behind you: ' + (behind >= 0 ? 'door' : 'wall'), W / 2, 380);

      // top labels
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e8ecf6';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText('You are in Room ' + state.layout[state.pos], 12, 20);
      ctx.textAlign = 'right';
      ctx.fillText('Facing ' + api.DIRS[dir].name, W - 12, 20);

      // little position map (no numbers)
      var cell = 26;
      var gap = 4;
      var x0 = W - (api.GRID * cell + (api.GRID - 1) * gap) - 14;
      var y0 = H - (api.GRID * cell + (api.GRID - 1) * gap) - 10;
      for (var p = 0; p < api.ROOMS; p++) {
        var r = Math.floor(p / api.GRID);
        var c = p % api.GRID;
        ctx.fillStyle = p === state.pos ? '#f4e3b5' : '#3a4460';
        ctx.fillRect(x0 + c * (cell + gap), y0 + r * (cell + gap), cell, cell);
      }
    }

    function draw() {
      ctx.fillStyle = '#141826';
      ctx.fillRect(0, 0, W, H);
      if (state.status === 'study') drawPlan();
      else drawRoom();
    }

    function frame(now) {
      var dt = last === null ? 0 : Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      api.tick(state, dt, rng);
      refreshHud();
      refreshPanel();
      draw();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
})();
