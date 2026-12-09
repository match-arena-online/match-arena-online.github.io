/* Match Arena Bonbon-Duell – eigenes Match-3 gegen den Computer */
(function () {
  "use strict";
  if (!document.getElementById("grid")) return;
  /* ---------- Bonbon-Duell (eigenes Match-3 gegen den Computer) ---------- */
  var N = 8, TYPES = 6, MOVES = 12, BOMB = 9;
  var NAMES = ["Blauer Tropfen", "Gelbes Bonbon", "Grünes Gummibonbon", "Oranger Würfel", "Lila Raute", "Pfefferminz-Bonbon"];
  var grid = document.getElementById("grid"), msg = document.getElementById("msg");
  var elYou = document.getElementById("you"), elCpu = document.getElementById("cpu"), elMv = document.getElementById("moves");
  var b = [], sp = [], sel = null, busy = false, started = false, score = [0, 0], left = [MOVES, MOVES], turn = 0, lastSwap = [];

  function rnd() { return Math.floor(Math.random() * TYPES); }
  function at(r, c) { return b[r * N + c]; }
  function build() {
    b = []; sp = [];
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
      var t; do { t = rnd(); } while ((c >= 2 && at(r, c - 1) === t && at(r, c - 2) === t) || (r >= 2 && at(r - 1, c) === t && at(r - 2, c) === t));
      b.push(t); sp.push(0);
    }
    if (!bestMove()) build();
  }
  function icon(i) {
    if (sp[i] === 3) return '<svg class="gem" viewBox="0 0 100 100"><use href="#candyBomb"/></svg>';
    var base = '<svg class="gem" viewBox="0 0 100 100"><use href="#candy' + b[i] + '"/></svg>';
    if (sp[i] === 1 || sp[i] === 2) return base + '<svg class="cane' + (sp[i] === 1 ? " h" : "") + '" viewBox="0 0 100 100"><use href="#candyCane"/></svg>';
    return base;
  }
  function label(i) {
    if (sp[i] === 3) return "Christbaumkugel";
    return NAMES[b[i]] + (sp[i] === 1 ? " mit Zuckerstange (Reihe)" : sp[i] === 2 ? " mit Zuckerstange (Spalte)" : "");
  }
  var FALL_MS = 70, FALL_BASE = 170;
  function render(fall, clearing) {
    var h = "";
    for (var i = 0; i < N * N; i++) {
      var r = Math.floor(i / N), c = i % N, d = fall && fall[i] ? fall[i] : 0;
      h += '<button class="cell' + (sel === i ? " sel" : "") + (clearing && clearing[i] ? " clr" : "") + '" data-i="' + i +
        '" aria-label="' + label(i) + ', Zeile ' + (r + 1) + ', Spalte ' + (c + 1) + '"><span class="pc' + (d ? " fall" : "") + '"' +
        (d ? ' style="--d:' + d + ';animation-duration:' + (FALL_BASE + d * FALL_MS) + 'ms"' : "") + ">" + icon(i) + "</span></button>";
    }
    grid.innerHTML = h;
    elYou.textContent = score[0]; elCpu.textContent = score[1];
    elMv.textContent = "Züge: " + left[0] + " : " + left[1];
    document.querySelector(".pl.you").classList.toggle("turn", turn === 0);
    document.querySelector(".pl.cpu").classList.toggle("turn", turn === 1);
  }
  function maxFall(fall) { var m = 0; for (var k in fall) if (fall[k] > m) m = fall[k]; return m ? FALL_BASE + m * FALL_MS : 0; }
  /* slide two candies toward each other (and back if `back`) */
  function animateSwap(a, c, back, cb) {
    var ea = grid.querySelector('[data-i="' + a + '"] .pc'), ec = grid.querySelector('[data-i="' + c + '"] .pc');
    if (!ea || !ec) { cb(); return; }
    var ra = ea.parentNode.getBoundingClientRect(), rc = ec.parentNode.getBoundingClientRect();
    var dx = rc.left - ra.left, dy = rc.top - ra.top;
    [ea, ec].forEach(function (el) { el.style.transition = "transform 160ms ease-in-out"; el.style.zIndex = 3; });
    ea.style.transform = "translate(" + dx + "px," + dy + "px)";
    ec.style.transform = "translate(" + (-dx) + "px," + (-dy) + "px)";
    setTimeout(function () {
      if (!back) { cb(); return; }
      ea.style.transform = ec.style.transform = "translate(0,0)";
      setTimeout(cb, 170);
    }, 165);
  }
  /* returns runs: {cells:[], horiz:bool} */
  function runs(board) {
    var out = [];
    for (var r = 0; r < N; r++) {
      var len = 1;
      for (var c = 1; c <= N; c++) {
        var same = c < N && board[r * N + c] !== BOMB && board[r * N + c] === board[r * N + c - 1];
        if (same) len++; else { if (len >= 3) { var cs = []; for (var k = c - len; k < c; k++) cs.push(r * N + k); out.push({ cells: cs, horiz: true }); } len = 1; }
      }
    }
    for (var c2 = 0; c2 < N; c2++) {
      var len2 = 1;
      for (var r2 = 1; r2 <= N; r2++) {
        var same2 = r2 < N && board[r2 * N + c2] !== BOMB && board[r2 * N + c2] === board[(r2 - 1) * N + c2];
        if (same2) len2++; else { if (len2 >= 3) { var cs2 = []; for (var k2 = r2 - len2; k2 < r2; k2++) cs2.push(k2 * N + c2); out.push({ cells: cs2, horiz: false }); } len2 = 1; }
      }
    }
    return out;
  }
  function countRuns(board) { var n = 0; runs(board).forEach(function (x) { n += x.cells.length; }); return n; }
  function swap(a, c) { var t = b[a]; b[a] = b[c]; b[c] = t; t = sp[a]; sp[a] = sp[c]; sp[c] = t; }
  function adj(a, c) { var ra = Math.floor(a / N), rc = Math.floor(c / N); return (ra === rc && Math.abs(a - c) === 1) || Math.abs(a - c) === N; }
  function bestMove() {
    var best = null;
    for (var i = 0; i < N * N; i++) [1, N].forEach(function (d) {
      var j = i + d; if (j >= N * N || (d === 1 && i % N === N - 1)) return;
      var v;
      if (sp[i] === 3 || sp[j] === 3) {
        var other = sp[i] === 3 ? b[j] : b[i]; v = 1;
        for (var k = 0; k < N * N; k++) if (b[k] === other) v++;
        v += 4;
      } else { swap(i, j); v = countRuns(b); swap(i, j); }
      if (v && (!best || v + Math.random() * 2 > best.n)) best = { a: i, c: j, n: v };
    });
    return best;
  }
  /* expand clears through candy canes */
  function expand(hit) {
    var queue = Object.keys(hit).map(Number), seen = {};
    while (queue.length) {
      var i = queue.pop(); if (seen[i]) continue; seen[i] = 1;
      if (sp[i] === 1 || sp[i] === 2) {
        var r = Math.floor(i / N), c = i % N;
        for (var k = 0; k < N; k++) {
          var j = sp[i] === 1 ? r * N + k : k * N + c;
          if (!hit[j]) { hit[j] = 1; queue.push(j); }
        }
      }
    }
    return hit;
  }
  function gravity() {
    var fall = {};
    for (var c = 0; c < N; c++) {
      var col = [], cs = [], from = [];
      for (var r = N - 1; r >= 0; r--) if (b[r * N + c] !== -1) { col.push(b[r * N + c]); cs.push(sp[r * N + c]); from.push(r); }
      var fresh = N - col.length;
      while (col.length < N) { col.push(rnd()); cs.push(0); from.push(-1); }
      for (var r2 = N - 1, k = 0; r2 >= 0; r2--, k++) {
        var idx = r2 * N + c;
        b[idx] = col[k]; sp[idx] = cs[k];
        var d = from[k] >= 0 ? r2 - from[k] : fresh;
        if (d > 0) fall[idx] = d;
      }
    }
    return fall;
  }
  function clearCells(hit, player, combo, note, keep, after) {
    expand(hit);
    Object.keys(keep || {}).forEach(function (k) { delete hit[k]; });
    var n = Object.keys(hit).length, pts = n * 10 * combo;
    score[player] += pts;
    msg.textContent = (player === 0 ? "Du" : "Gegner") + ": +" + pts + (combo > 1 ? " (Kombo x" + combo + ")" : "") + (note || "");
    render(null, hit);                       /* 1) Bonbons schrumpfen und verblassen */
    setTimeout(function () {
      Object.keys(hit).forEach(function (k) { b[k] = -1; sp[k] = 0; });
      Object.keys(keep || {}).forEach(function (k) { b[k] = keep[k].t; sp[k] = keep[k].s; });
      var fall = gravity();
      render(fall);                          /* 2) alles rutscht weich nach */
      setTimeout(after, maxFall(fall) + 40);
    }, 210);
  }
  function resolve(player, combo, done) {
    var rs = runs(b);
    if (!rs.length) { done(); return; }
    var hit = {}, keep = {}, note = "";
    rs.forEach(function (run) {
      run.cells.forEach(function (i) { hit[i] = 1; });
      if (run.cells.length >= 4) {
        var spot = run.cells[Math.floor(run.cells.length / 2)];
        lastSwap.forEach(function (s) { if (run.cells.indexOf(s) >= 0) spot = s; });
        if (run.cells.length >= 5) { keep[spot] = { t: BOMB, s: 3 }; note = " – Christbaumkugel!"; }
        else if (!keep[spot]) { keep[spot] = { t: b[spot], s: run.horiz ? 2 : 1 }; if (!note) note = " – Zuckerstange!"; }
      }
    });
    lastSwap = [];
    clearCells(hit, player, combo, note, keep, function () { resolve(player, combo + 1, done); });
  }
  function bombSwap(a, c, player) {
    var bombAt = sp[a] === 3 ? a : c, other = bombAt === a ? c : a, t = b[other], hit = {};
    if (sp[other] === 3) { for (var k = 0; k < N * N; k++) hit[k] = 1; }
    else { for (var k2 = 0; k2 < N * N; k2++) if (b[k2] === t) hit[k2] = 1; }
    hit[bombAt] = 1;
    clearCells(hit, player, 1, " – Christbaumkugel räumt ab!", null, function () { resolve(player, 2, endTurn); });
  }
  function endTurn() {
    if (!bestMove()) { build(); msg.textContent = "Keine Züge mehr – die Bonbons werden neu gemischt."; }
    if (left[0] === 0 && left[1] === 0) { finish(); return; }
    turn = 1 - turn; render();
    if (turn === 1) { busy = true; setTimeout(cpuMove, 750); } else busy = false;
  }
  function cpuMove() {
    var mv = bestMove(); left[1]--;
    sel = mv.a; render();
    setTimeout(function () {
      sel = null;
      animateSwap(mv.a, mv.c, false, function () {
        if (sp[mv.a] === 3 || sp[mv.c] === 3) { render(); bombSwap(mv.a, mv.c, 1); return; }
        swap(mv.a, mv.c); lastSwap = [mv.a, mv.c]; render(); resolve(1, 1, endTurn);
      });
    }, 380);
  }
  function finish() {
    busy = true; render();
    var t = score[0] > score[1] ? "🎄 Sieg! Du gewinnst das Bonbon-Duell mit " + score[0] + " zu " + score[1] + " Punkten."
      : score[0] < score[1] ? "Knapp verloren (" + score[0] + " : " + score[1] + "). Revanche?" : "Unentschieden – " + score[0] + " : " + score[1] + "!";
    msg.innerHTML = t + ' <button class="btn" style="padding:6px 14px;font-size:14px" id="again">Neues Duell</button>';
    document.getElementById("again").addEventListener("click", newGame);
  }
  function newGame() {
    started = true; score = [0, 0]; left = [MOVES, MOVES]; turn = 0; sel = null; busy = false;
    build(); render(); msg.textContent = "Du beginnst: Bonbon gedrückt halten und zum Nachbarn wischen (oder zwei Bonbons nacheinander antippen).";
  }
  function trySwap(a, i) {
    if (busy || turn !== 0) return;
    sel = null; busy = true;
    if (sp[a] === 3 || sp[i] === 3) { left[0]--; animateSwap(a, i, false, function () { render(); bombSwap(a, i, 0); }); return; }
    swap(a, i);
    var ok = countRuns(b) > 0;
    swap(a, i);
    if (!ok) {
      render();
      animateSwap(a, i, true, function () { busy = false; render(); msg.textContent = "Dieser Tausch ergibt keine 3er-Reihe – versuch es anders."; });
      return;
    }
    left[0]--;
    animateSwap(a, i, false, function () { swap(a, i); lastSwap = [a, i]; render(); resolve(0, 1, endTurn); });
  }
  /* Steuerung 1: Maus/Finger drücken und in eine Richtung wischen */
  var drag = null, justDragged = false;
  grid.addEventListener("pointerdown", function (e) {
    var cell = e.target.closest(".cell"); if (!cell || busy || turn !== 0) return;
    drag = { i: +cell.dataset.i, x: e.clientX, y: e.clientY, size: cell.getBoundingClientRect().width };
    cell.classList.add("grab");
    try { grid.setPointerCapture(e.pointerId); } catch (err) {}
  });
  grid.addEventListener("pointermove", function (e) {
    if (!drag) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y, th = drag.size * 0.35;
    if (Math.abs(dx) < th && Math.abs(dy) < th) return;
    var r = Math.floor(drag.i / N), c = drag.i % N, j = -1;
    if (Math.abs(dx) > Math.abs(dy)) { if (dx > 0 && c < N - 1) j = drag.i + 1; else if (dx < 0 && c > 0) j = drag.i - 1; }
    else { if (dy > 0 && r < N - 1) j = drag.i + N; else if (dy < 0 && r > 0) j = drag.i - N; }
    var from = drag.i; drag = null; justDragged = true;
    if (j >= 0) trySwap(from, j); else render();
  });
  function endDrag() { if (drag) { var el = grid.querySelector(".grab"); if (el) el.classList.remove("grab"); } drag = null; }
  grid.addEventListener("pointerup", endDrag);
  grid.addEventListener("pointercancel", endDrag);
  /* Steuerung 2: zwei benachbarte Bonbons nacheinander anklicken */
  grid.addEventListener("click", function (e) {
    if (justDragged) { justDragged = false; return; }
    var cell = e.target.closest(".cell"); if (!cell || busy || turn !== 0) return;
    var i = +cell.dataset.i;
    if (sel === null) { sel = i; render(); return; }
    if (sel === i) { sel = null; render(); return; }
    if (!adj(sel, i)) { sel = i; render(); return; }
    trySwap(sel, i);
  });
  var reset = document.getElementById("reset");
  if (reset) reset.addEventListener("click", newGame);
  newGame();
})();
