/*
 * 614 PIXEL — city core (shared by the Reel and the browser game)
 * ----------------------------------------------------------------
 * Original pixel-art Columbus-inspired city, drawn at 270x480 "art pixels".
 * Everything is deterministic: same seed -> same city; frame = f(time, state).
 *
 * Layers (reusable):
 *   base    : terrain, river, roads, lots, buildings, trees (cached once)
 *   lights  : street lamps + lit windows of occupied lots (per frame)
 *   traffic : cars driven by time (per frame)
 *   actors  : avatars (per frame)
 *
 * Exposes window.City614 = { create(opts) , ThreeView(canvas, city) }.
 * No network, no Math.random, no Date — safe for HyperFrames renders.
 */
(function (global) {
  "use strict";

  var W = 270, H = 480;

  // ---------- palette ----------
  var C = {
    ground: "#16231a", ground2: "#1b2b1f", grass: "#1d3322",
    road: "#2b2f35", roadEdge: "#3a3f46", dash: "#6e6440", sidewalk: "#353b42",
    water: "#0d2740", water2: "#123354", water3: "#1d4a73", bank: "#3b5536", bankDark: "#26391f",
    shadow: "#0b120d",
    tree: "#1d4628", tree2: "#2c6338", trunk: "#3a2a1c",
    lampOff: "#4a4636", lamp: "#ffe08a",
    window: "#24282c", lit: "#ffd877", litHot: "#fff3c4",
    bridge: "#d9dde3", bridgeShade: "#8f97a3",
    flat: "#545a62", flatEdge: "#6c737c", flatDark: "#3e434a",
    plaza: "#3b4047", plazaTile: "#434951", fountain: "#5fa8d8", fountainHi: "#bfe6ff",
    hall: "#9a968a", hallEdge: "#bdb8aa", hallDark: "#6f6c63",
  };
  var ROOFS = [
    ["#b5563c", "#c96a4d", "#8a3f2c"],
    ["#9c4a35", "#b25c45", "#723526"],
    ["#6c7380", "#828a98", "#4f5560"],
    ["#5d7a5a", "#719070", "#435a41"],
    ["#8a5a3c", "#a06d4c", "#64412b"],
    ["#a3763f", "#b98a50", "#7a582e"],
  ];
  var SHIRTS = ["#e86f5a", "#58b4e8", "#f2c14e", "#7fd18b", "#c48df0", "#f08fb8", "#ffffff", "#ff9f43"];
  var SKINS = ["#f1c9a5", "#d9a47a", "#b07a52", "#8a5a3a", "#5e3b26"];

  // ---------- deterministic helpers ----------
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(n) { var r = mulberry32(n * 9301 + 49297); return r(); }
  function riverX(y) { return Math.round(226 + 5 * Math.sin(y / 37) + 3 * Math.sin(y / 13 + 1.3)); }

  // ---------- grid ----------
  var VROADS = [6, 66, 126, 186];           // x of vertical roads (8 px wide)
  var HROADS = [20, 90, 160, 230, 300, 370, 440]; // y of horizontal roads (8 px wide)
  var RW = 8;
  var BRIDGE_Y = 230;                        // Main Street crosses the river here

  function blocks() {
    var out = [];
    var cols = [[14, 66], [74, 126], [134, 186], [194, 218]];
    var rows = [[0, 20]];
    for (var i = 0; i < HROADS.length; i++) {
      var y0 = HROADS[i] + RW, y1 = i + 1 < HROADS.length ? HROADS[i + 1] : H;
      rows.push([y0, y1]);
    }
    for (var r = 0; r < rows.length; r++)
      for (var c = 0; c < cols.length; c++)
        out.push({ c: c, r: r, x: cols[c][0], y: rows[r][0], w: cols[c][1] - cols[c][0], h: rows[r][1] - rows[r][0] });
    return out;
  }

  // Special places (not houses). Jobs point at these.
  var SPECIAL = {
    "1,3": { type: "plaza", name: "Fountain Plaza" },
    "2,3": { type: "hall", name: "City Hall" },
    "0,5": { type: "library", name: "Public Library" },
    "2,1": { type: "bakery", name: "Bakery & Market" },
    "1,6": { type: "depot", name: "Bus Depot" },
    "2,5": { type: "school", name: "School" },
    "0,2": { type: "clinic", name: "Clinic" },
  };

  function create(opts) {
    opts = opts || {};
    var seed = opts.seed || 614;
    var rnd = mulberry32(seed);

    var lots = [], places = [], trees = [], lamps = [];
    blocks().forEach(function (b) {
      if (b.h < 14) return;                       // top sliver: just grass
      var key = b.c + "," + b.r;
      var sp = SPECIAL[key];
      if (sp) {
        places.push({ id: sp.type, type: sp.type, name: sp.name, x: b.x + 2, y: b.y + 3, w: b.w - 4, h: b.h - 6 });
        return;
      }
      // two rows of houses facing the roads above and below
      var per = Math.floor(b.w / 13);
      var pad = Math.floor((b.w - per * 13) / 2) + 1;
      var rowsY = b.h >= 50 ? [b.y + 4, b.y + b.h - 13] : [b.y + 4];
      rowsY.forEach(function (ry, ri) {
        for (var i = 0; i < per; i++) {
          var id = "L" + b.c + "-" + b.r + "-" + ri + "-" + i;
          var roof = Math.floor(rnd() * ROOFS.length);
          lots.push({
            id: id, x: b.x + pad + i * 13, y: ry, w: 10, h: 9, roof: roof,
            faces: ri === 0 ? "up" : "down", block: key,
          });
        }
      });
      // yard trees between rows
      if (b.h >= 50) {
        var n = 2 + Math.floor(rnd() * 3);
        for (var k = 0; k < n; k++) trees.push({ x: b.x + 3 + Math.floor(rnd() * (b.w - 6)), y: b.y + 20 + Math.floor(rnd() * (b.h - 38)) });
      }
    });
    // lamps at intersections
    VROADS.forEach(function (vx) { HROADS.forEach(function (hy) { lamps.push({ x: vx - 1, y: hy - 1 }); }); });
    // riverside trees
    for (var y = 6; y < H; y += 9) { if (Math.abs(y - BRIDGE_Y - 4) > 8 && hash(y) > 0.35) trees.push({ x: riverX(y) - 6, y: y }); }

    var lotById = {};
    lots.forEach(function (l) { lotById[l.id] = l; });

    // ---------- traffic routes ----------
    // Each car loops along one road; position is a pure function of t.
    var cars = [];
    var carColors = ["#d94f3d", "#3d7ed9", "#e0c341", "#e8e8e8", "#47b36b"];
    HROADS.forEach(function (hy, i) {
      if (i % 2 === 0) cars.push({ axis: "x", lane: hy + 1, dir: 1, speed: 14 + (i % 3) * 3, off: i * 61, color: carColors[i % 5], len: W + (hy === BRIDGE_Y ? 0 : 0) });
      else cars.push({ axis: "x", lane: hy + 5, dir: -1, speed: 12 + (i % 2) * 4, off: i * 37, color: carColors[(i + 2) % 5], len: 200 });
    });
    VROADS.forEach(function (vx, i) {
      cars.push({ axis: "y", lane: i % 2 ? vx + 1 : vx + 5, dir: i % 2 ? 1 : -1, speed: 13 + i * 2, off: i * 97, color: carColors[(i + 1) % 5], len: H });
    });

    // ---------- base layer (cached) ----------
    var base = document.createElement("canvas");
    base.width = W; base.height = H;
    drawBase(base.getContext("2d"));

    function px(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }

    function drawBase(g) {
      g.imageSmoothingEnabled = false;
      // ground with speckle
      px(g, 0, 0, W, H, C.ground);
      var r2 = mulberry32(seed + 7);
      for (var i = 0; i < 1600; i++) px(g, Math.floor(r2() * W), Math.floor(r2() * H), 1, 1, r2() > 0.5 ? C.ground2 : C.grass);
      // river
      for (var y = 0; y < H; y++) {
        var rx = riverX(y);
        px(g, rx - 3, y, 2, 1, C.bankDark);
        px(g, rx - 1, y, 2, 1, C.bank);
        px(g, rx + 1, y, W - rx - 1, 1, C.water);
      }
      for (var k = 0; k < 260; k++) {
        var yy = Math.floor(r2() * H), xx = riverX(yy) + 4 + Math.floor(r2() * (W - riverX(yy) - 5));
        px(g, xx, yy, 2 + Math.floor(r2() * 3), 1, r2() > 0.6 ? C.water3 : C.water2);
      }
      // roads
      HROADS.forEach(function (hy) {
        var end = hy === BRIDGE_Y ? W : riverX(hy) - 3;
        px(g, 0, hy - 1, end, RW + 2, C.sidewalk);
        px(g, 0, hy, end, RW, C.road);
        for (var x = 2; x < end - 2; x += 6) px(g, x, hy + 3, 3, 1, C.dash);
      });
      VROADS.forEach(function (vx) {
        px(g, vx - 1, 0, RW + 2, H, C.sidewalk);
        px(g, vx, 0, RW, H, C.road);
        for (var y = 2; y < H; y += 6) px(g, vx + 3, y, 1, 3, C.dash);
      });
      // intersections cleanup (no dashes in crossings)
      VROADS.forEach(function (vx) { HROADS.forEach(function (hy) { px(g, vx, hy, RW, RW, C.road); }); });
      // Main Street Bridge: deck + inclined arch silhouette (original drawing)
      drawBridge(g);
      // places
      places.forEach(function (p) { drawPlace(g, p); });
      // houses (unlit)
      lots.forEach(function (l) { drawHouse(g, l, 0); });
      // trees
      trees.forEach(function (t) { drawTree(g, t.x, t.y); });
    }

    function drawBridge(g) {
      var x0 = riverX(BRIDGE_Y) - 3, x1 = W;
      px(g, x0, BRIDGE_Y - 2, x1 - x0, RW + 4, C.bridgeShade);
      px(g, x0, BRIDGE_Y, x1 - x0, RW, C.road);
      for (var x = x0 + 2; x < x1 - 2; x += 6) px(g, x, BRIDGE_Y + 3, 3, 1, C.dash);
      // arch (seen from above it leans, so we draw it as a bright curve with hangers)
      var span = x1 - x0 + 30;
      for (var i = 0; i <= span; i++) {
        var u = i / span, ax = Math.round(x0 + 2 + i * 0.9);
        if (ax >= W) break;
        var ay = Math.round(BRIDGE_Y - 2 - Math.sin(u * Math.PI) * 18);
        px(g, ax, ay, 1, 1, C.bridge);
        px(g, ax, ay + 1, 1, 1, C.bridgeShade);
        if (i % 5 === 0) for (var yy = ay + 2; yy < BRIDGE_Y - 1; yy++) px(g, ax, yy, 1, 1, "rgba(217,221,227,0.55)");
      }
    }

    function drawTree(g, x, y) {
      px(g, x + 1, y + 3, 2, 1, C.shadow);
      px(g, x, y, 3, 3, C.tree);
      px(g, x + 1, y - 1, 1, 1, C.tree);
      px(g, x, y, 1, 1, C.tree2);
      px(g, x + 1, y + 1, 1, 1, C.tree2);
    }

    function drawHouse(g, l, lit) {
      var R = ROOFS[l.roof];
      px(g, l.x + 1, l.y + 1, l.w, l.h, C.shadow);          // drop shadow
      px(g, l.x, l.y, l.w, l.h, R[0]);
      px(g, l.x, l.y, l.w, 4, R[1]);                         // sunlit slope
      px(g, l.x, l.y + 4, l.w, 1, R[2]);                     // ridge
      px(g, l.x, l.y + l.h - 1, l.w, 1, R[2]);
      px(g, l.x + 7, l.y + 1, 2, 2, R[2]);                   // chimney
      var wy = l.faces === "up" ? l.y + 1 : l.y + l.h - 3;
      var wc = lit ? C.lit : C.window;
      px(g, l.x + 2, wy + (l.faces === "up" ? 0 : 1), 2, 1, wc);
      px(g, l.x + 5, wy + (l.faces === "up" ? 0 : 1), 2, 1, wc);
      // door / driveway to the street
      var dy = l.faces === "up" ? l.y - 3 : l.y + l.h;
      px(g, l.x + 4, dy, 2, 3, "#2f343a");
    }

    function drawPlace(g, p) {
      if (p.type === "plaza") {
        px(g, p.x, p.y, p.w, p.h, C.plaza);
        for (var y = p.y; y < p.y + p.h; y += 4) for (var x = p.x + ((y / 4) % 2 ? 2 : 0); x < p.x + p.w; x += 4) px(g, x, y, 2, 2, C.plazaTile);
        var cx = p.x + Math.floor(p.w / 2), cy = p.y + Math.floor(p.h / 2);
        circle(g, cx, cy, 11, "#6b7380"); circle(g, cx, cy, 9, C.fountain); circle(g, cx, cy, 3, C.fountainHi);
        [[p.x + 3, p.y + 3], [p.x + p.w - 6, p.y + 3], [p.x + 3, p.y + p.h - 6], [p.x + p.w - 6, p.y + p.h - 6]].forEach(function (t) { drawTree(g, t[0], t[1]); });
        return;
      }
      if (p.type === "hall") {
        px(g, p.x + 1, p.y + 1, p.w, p.h, C.shadow);
        px(g, p.x, p.y, p.w, p.h, C.hall);
        px(g, p.x, p.y, p.w, 2, C.hallEdge);
        px(g, p.x + 6, p.y + 8, p.w - 12, p.h - 16, C.hallDark);
        circle(g, p.x + p.w / 2, p.y + p.h / 2, 7, C.hallEdge);            // dome
        circle(g, p.x + p.w / 2, p.y + p.h / 2, 4, "#d8d3c4");
        for (var i = 0; i < 6; i++) px(g, p.x + 6 + i * 8, p.y + p.h - 5, 2, 4, C.hallEdge); // columns
        px(g, p.x + p.w / 2, p.y + 2, 1, 6, "#cccccc"); px(g, p.x + p.w / 2 + 1, p.y + 2, 4, 2, "#d94f3d"); // flag
        return;
      }
      // generic flat-roof civic buildings with a colour band to tell them apart
      var band = { library: "#7d5bd6", bakery: "#e39a3b", depot: "#3b8fd9", school: "#d9c13b", clinic: "#e2e2e2" }[p.type] || "#888";
      px(g, p.x + 1, p.y + 1, p.w, p.h, C.shadow);
      px(g, p.x, p.y, p.w, p.h, C.flat);
      px(g, p.x, p.y, p.w, 1, C.flatEdge);
      px(g, p.x, p.y + p.h - 3, p.w, 3, band);
      for (var k = 0; k < 4; k++) px(g, p.x + 5 + k * 11, p.y + 6, 6, 4, C.flatDark); // rooftop units
      if (p.type === "depot") { px(g, p.x + 6, p.y + 20, 24, 7, "#e0c341"); px(g, p.x + 6, p.y + 22, 24, 1, "#24282c"); }
      if (p.type === "clinic") { px(g, p.x + p.w / 2 - 1, p.y + 18, 3, 9, "#d94f3d"); px(g, p.x + p.w / 2 - 4, p.y + 21, 9, 3, "#d94f3d"); }
      if (p.type === "school") { px(g, p.x + 4, p.y + 24, 20, 12, "#2c6338"); }
      for (var w = p.x + 3; w < p.x + p.w - 3; w += 4) px(g, w, p.y + p.h - 5, 2, 1, C.window);
    }

    function circle(g, cx, cy, r, c) {
      g.fillStyle = c;
      for (var y = -r; y <= r; y++) { var hw = Math.round(Math.sqrt(r * r - y * y)); g.fillRect(Math.round(cx - hw), Math.round(cy + y), hw * 2 + 1, 1); }
    }

    // ---------- per-frame layers ----------
    function glow(g, x, y, r, a, color) {
      if (a <= 0) return;
      var grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, color.replace("A", (0.55 * a).toFixed(3)));
      grd.addColorStop(1, color.replace("A", "0"));
      g.fillStyle = grd;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }

    function carAt(car, t) {
      var p = ((car.off + car.speed * t) % (car.len + 20) + (car.len + 20)) % (car.len + 20) - 10;
      if (car.dir < 0) p = car.len - p;
      return car.axis === "x" ? { x: p, y: car.lane, w: 5, h: 2 } : { x: car.lane, y: p, w: 2, h: 5 };
    }

    function drawCar(g, car, pos, t) {
      px(g, Math.round(pos.x) + 1, Math.round(pos.y) + 1, pos.w, pos.h, C.shadow);
      px(g, Math.round(pos.x), Math.round(pos.y), pos.w, pos.h, car.color);
      // headlight beam in travel direction
      var hx, hy;
      if (car.axis === "x") { hx = car.dir > 0 ? pos.x + pos.w + 3 : pos.x - 3; hy = pos.y + 1; }
      else { hy = car.dir > 0 ? pos.y + pos.h + 3 : pos.y - 3; hx = pos.x + 1; }
      g.globalCompositeOperation = "lighter";
      glow(g, hx, hy, 5, 0.9, "rgba(255,236,170,A)");
      g.globalCompositeOperation = "source-over";
    }

    function drawAvatar(g, x, y, i, s) {
      // tiny 3x6 person; s in 0..1 pops it in
      if (s <= 0) return;
      var lift = Math.round((1 - s) * 4);
      var shirt = SHIRTS[i % SHIRTS.length], skin = SKINS[(i * 7) % SKINS.length];
      g.globalAlpha = Math.min(1, s * 1.5);
      px(g, x, y + 5, 3, 1, C.shadow);
      px(g, x + 1, y - lift, 1, 1, skin);
      px(g, x, y + 1 - lift, 3, 2, shirt);
      px(g, x, y + 3 - lift, 1, 2, "#2a2e3a");
      px(g, x + 2, y + 3 - lift, 1, 2, "#2a2e3a");
      g.globalAlpha = 1;
    }

    /**
     * Draw one frame into a 270x480 context.
     * state = {
     *   occupied: { lotId: 0..1 }   // light level per occupied lot (1 = lit)
     *   avatars:  [{ x, y, i, s }]  // art-px position, palette index, pop 0..1
     *   carsOn:   true
     *   highlight: lotId            // pulsing outline (game selection / reel focus)
     *   pulse: 0..1
     * }
     */
    function render(g, t, state) {
      state = state || {};
      g.imageSmoothingEnabled = false;
      g.globalCompositeOperation = "source-over";
      g.drawImage(base, 0, 0);
      // water shimmer (deterministic in t)
      for (var k = 0; k < 40; k++) {
        var yy = (k * 53 + Math.floor(t * 6) * 7) % H, xx = riverX(yy) + 5 + ((k * 31) % 30);
        if (xx < W - 2 && hash(k + Math.floor(t * 3)) > 0.4) px(g, xx, yy, 3, 1, C.water3);
      }
      // lit houses
      var occ = state.occupied || {};
      Object.keys(occ).forEach(function (id) {
        var l = lotById[id]; if (!l || occ[id] <= 0) return;
        if (occ[id] >= 0.5) drawHouse(g, l, 1);
      });
      // cars
      if (state.carsOn !== false) cars.forEach(function (car) { var p = carAt(car, t); drawCar(g, car, p, t); });
      // avatars
      (state.avatars || []).forEach(function (a) { drawAvatar(g, a.x, a.y, a.i, a.s); });
      // highlight
      if (state.highlight && lotById[state.highlight]) {
        var h = lotById[state.highlight], on = (state.pulse == null ? 1 : state.pulse);
        g.strokeStyle = "rgba(255,216,119," + (0.4 + 0.6 * on).toFixed(2) + ")";
        g.lineWidth = 1;
        g.strokeRect(h.x - 1.5, h.y - 1.5, h.w + 3, h.h + 3);
      }
      // light pass
      g.globalCompositeOperation = "lighter";
      lamps.forEach(function (l) { glow(g, l.x + 1, l.y + 1, 7, 0.55, "rgba(255,214,120,A)"); });
      Object.keys(occ).forEach(function (id) {
        var l = lotById[id]; if (!l) return;
        glow(g, l.x + 5, l.y + 4, 14, occ[id], "rgba(255,206,110,A)");
      });
      g.globalCompositeOperation = "source-over";
      lamps.forEach(function (l) { px(g, l.x, l.y, 2, 2, C.lamp); });
    }

    function lotAt(x, y) {
      for (var i = 0; i < lots.length; i++) { var l = lots[i]; if (x >= l.x - 1 && x <= l.x + l.w + 1 && y >= l.y - 1 && y <= l.y + l.h + 1) return l; }
      return null;
    }
    function placeAt(x, y) {
      for (var i = 0; i < places.length; i++) { var p = places[i]; if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) return p; }
      return null;
    }
    function isWater(x, y) { return x > riverX(y) + 1 && !(y >= BRIDGE_Y - 1 && y <= BRIDGE_Y + RW); }

    return {
      W: W, H: H, seed: seed, lots: lots, lotById: lotById, places: places, trees: trees, lamps: lamps,
      roads: { v: VROADS, h: HROADS, width: RW, bridgeY: BRIDGE_Y },
      render: render, lotAt: lotAt, placeAt: placeAt, isWater: isWater, riverX: riverX,
      palette: C,
    };
  }

  /**
   * Three.js view: the city canvas becomes a crisp texture (NearestFilter) on a plane,
   * seen by an orthographic camera straight from above.
   * setCamera(cx, cy, zoom) uses art-pixel coordinates (0..270, 0..480).
   */
  function ThreeView(canvasEl, city, opts) {
    opts = opts || {};
    var THREE = global.THREE;
    var art = document.createElement("canvas");
    art.width = city.W; art.height = city.H;
    var g = art.getContext("2d");

    var renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: false, preserveDrawingBuffer: true, alpha: false });
    renderer.setPixelRatio(1);
    var tex = new THREE.CanvasTexture(art);
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
    if ("colorSpace" in tex) tex.colorSpace = THREE.SRGBColorSpace; else tex.encoding = THREE.sRGBEncoding;
    if ("outputEncoding" in renderer) renderer.outputEncoding = THREE.sRGBEncoding;

    var scene = new THREE.Scene();
    scene.background = new THREE.Color("#0b141c");
    var plane = new THREE.Mesh(new THREE.PlaneGeometry(city.W, city.H), new THREE.MeshBasicMaterial({ map: tex }));
    plane.position.set(city.W / 2, -city.H / 2, 0);   // art y grows down -> world y negative
    scene.add(plane);

    var cam = new THREE.OrthographicCamera(0, 1, 0, -1, 0.1, 100);
    cam.position.z = 10;
    var vw = 0, vh = 0, cx = city.W / 2, cy = city.H / 2, zoom = 1;

    function resize(w, h) { vw = w; vh = h; renderer.setSize(w, h, false); apply(); }
    function apply() {
      // zoom 1 = whole city width fills the view width
      var halfW = city.W / zoom / 2, halfH = halfW * (vh / vw);
      cam.left = cx - halfW; cam.right = cx + halfW; cam.top = -cy + halfH; cam.bottom = -cy - halfH;
      cam.updateProjectionMatrix();
    }
    function setCamera(x, y, z) { cx = x; cy = y; zoom = z; apply(); }
    function draw(t, state) { city.render(g, t, state); tex.needsUpdate = true; renderer.render(scene, cam); }
    function screenToArt(sx, sy) {
      var halfW = city.W / zoom / 2, halfH = halfW * (vh / vw);
      return { x: cx - halfW + (sx / vw) * halfW * 2, y: cy - halfH + (sy / vh) * halfH * 2 };
    }
    function artToScreen(ax, ay) {
      var halfW = city.W / zoom / 2, halfH = halfW * (vh / vw);
      return { x: ((ax - (cx - halfW)) / (halfW * 2)) * vw, y: ((ay - (cy - halfH)) / (halfH * 2)) * vh };
    }
    resize(opts.width || canvasEl.width, opts.height || canvasEl.height);
    return { resize: resize, setCamera: setCamera, draw: draw, screenToArt: screenToArt, artToScreen: artToScreen, get camera() { return { x: cx, y: cy, zoom: zoom }; } };
  }

  global.City614 = { create: create, ThreeView: ThreeView, W: W, H: H };
})(typeof window !== "undefined" ? window : this);
