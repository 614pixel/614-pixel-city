/*
 * 614 PIXEL — 3D city (shared by the browser game and the Reel)
 * Builds a low-poly night Columbus from city-core's plan (same lots, roads, river, bridge).
 * Deterministic: no Math.random, no Date. update(t) animates water, fountain, cars, residents.
 * Exposes window.City3D = { build(THREE, scene, city, residents), makeAvatar, animateAvatar, label }.
 */
(function (global) {
  "use strict";

  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function strHash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }

  var P = {
    sky: 0x0b1626, fog: 0x0d1a2b, grass: 0x1d3322, grass2: 0x18291c, road: 0x2b2f35, curb: 0x4a5059,
    dash: 0xd9c15a, water: 0x123354, waterHi: 0x5fa8d8, bank: 0x3b5536,
    lamp: 0xffe08a, lit: 0xffd877, dark: 0x22324a, door: 0x4a3324,
    bridge: 0xe6e9ee, hall: 0xb9b4a6, hallDark: 0x8a8678, dome: 0xd8d2c0,
    trunk: 0x4a3524, leaf: 0x2c6338, leaf2: 0x24532f, tower: 0x18202c,
  };
  var WALLS = [0xf0e4cc, 0xe6d2b0, 0xd6e0e8, 0xf2dfb6, 0xc9d6bd, 0xe8d8e0, 0xf6efe2, 0xd9b99a];
  var ROOFS = [0xc0503a, 0xa8432e, 0x3f6e8c, 0x4f7a4a, 0x9a6236, 0xc9a24a, 0x2f4f6f];

  function lam(THREE, c, extra) { var o = { color: c }; for (var k in extra || {}) o[k] = extra[k]; return new THREE.MeshLambertMaterial(o); }
  function basic(THREE, c, extra) { var o = { color: c }; for (var k in extra || {}) o[k] = extra[k]; return new THREE.MeshBasicMaterial(o); }

  // ---------- text label (sprite) ----------
  function label(THREE, text, sub, opts) {
    opts = opts || {};
    var c = document.createElement("canvas"), g = c.getContext("2d");
    var fs = 44, pad = 22;
    g.font = "bold " + fs + "px monospace";
    var w1 = g.measureText(text).width;
    g.font = "bold " + Math.round(fs * 0.6) + "px monospace";
    var w2 = sub ? g.measureText(sub).width : 0;
    c.width = Math.ceil(Math.max(w1, w2) + pad * 2);
    c.height = sub ? 118 : 74;
    g = c.getContext("2d");
    g.fillStyle = opts.bg || "rgba(10,20,32,0.82)";
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = opts.accent || "#ffd877";
    g.fillRect(0, c.height - 6, c.width, 6);
    g.textBaseline = "top";
    g.font = "bold " + fs + "px monospace";
    g.fillStyle = opts.color || "#f4f1e8";
    g.fillText(text, pad, 12);
    if (sub) { g.font = "bold " + Math.round(fs * 0.6) + "px monospace"; g.fillStyle = opts.accent || "#ffd877"; g.fillText(sub, pad, 66); }
    var tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.LinearFilter;
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    var h = opts.height || 1.6;
    sp.scale.set(h * c.width / c.height, h, 1);
    sp.renderOrder = 10;
    return sp;
  }

  // ---------- voxel avatar ----------
  function makeAvatar(THREE, o) {
    o = o || {};
    var g = new THREE.Group();
    function box(w, h, d, c) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(THREE, c)); }
    function limb(x, y, w, h, c) { var piv = new THREE.Group(); piv.position.set(x, y, 0); var m = box(w, h, w, c); m.position.y = -h / 2; piv.add(m); g.add(piv); return piv; }
    var legL = limb(-0.26, 1.0, 0.44, 1.0, o.pants || 0x2b3a55), legR = limb(0.26, 1.0, 0.44, 1.0, o.pants || 0x2b3a55);
    var body = box(1.1, 1.1, 0.62, o.shirt || 0x3a7bd5); body.position.y = 1.55; g.add(body);
    var armL = limb(-0.74, 2.05, 0.34, 1.0, o.shirt || 0x3a7bd5), armR = limb(0.74, 2.05, 0.34, 1.0, o.shirt || 0x3a7bd5);
    var head = box(0.9, 0.9, 0.9, o.skin || 0xe0b08a); head.position.y = 2.56; g.add(head);
    var hair = box(0.96, 0.32, 0.96, o.hair || 0x2a1d14); hair.position.y = 3.06; g.add(hair);
    var eyeM = basic(THREE, 0x111111);
    [-0.2, 0.2].forEach(function (x) { var e = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.04), eyeM); e.position.set(x, 2.62, 0.46); g.add(e); });
    g.userData = { legL: legL, legR: legR, armL: armL, armR: armR };
    return g;
  }
  function animateAvatar(g, phase, amt) {
    var u = g.userData, s = Math.sin(phase) * 0.75 * amt;
    u.legL.rotation.x = s; u.legR.rotation.x = -s; u.armL.rotation.x = -s * 0.8; u.armR.rotation.x = s * 0.8;
  }
  var SHIRTS = [0x3a7bd5, 0xd5573a, 0x3aa17e, 0xd5b23a, 0x8a5ad5, 0xe07aa0, 0x3ac2d5, 0xf08a3a];
  var SKINS = [0xf1c9a5, 0xe0b08a, 0xc68e64, 0x9c6a45, 0x6e4a30];
  var HAIRS = [0x2a1d14, 0x5a3a1c, 0xc9a24a, 0x111111, 0x8a8a8a, 0x7a2e1c];
  function avatarColors(seed) {
    return { shirt: SHIRTS[seed % 8], skin: SKINS[(seed >> 3) % 5], hair: HAIRS[(seed >> 6) % 6], pants: [0x2b3a55, 0x3b3b3b, 0x4a3a2a][(seed >> 9) % 3] };
  }

  // ---------- build ----------
  function build(THREE, scene, city, residents, opts) {
    opts = opts || {};
    var W = city.W, H = city.H, R = city.roads, RW = R.width, BY = R.bridgeY;
    var EAST = 300;                         // east bank starts here (beyond the 2D map edge)
    var colliders = [], interact = [], anim = [];
    var root = new THREE.Group(); scene.add(root);

    scene.background = new THREE.Color(P.sky);
    scene.fog = new THREE.Fog(P.fog, 60, 230);
    root.add(new THREE.HemisphereLight(0xc4cde6, 0x26301f, 0.95));
    root.add(new THREE.AmbientLight(0x4a5266, 0.5));
    var moon = new THREE.DirectionalLight(0xe6ecff, 0.8); moon.position.set(-80, 140, -60); root.add(moon);

    // --- ground strips (west bank, water, east bank) ---
    function strip(x0f, x1f, y, color, z0, z1) {
      var pos = [], idx = [], n = 0;
      for (var z = z0; z <= z1; z += 4) { pos.push(x0f(z), y, z, x1f(z), y, z); if (n) { var a = (n - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } n++; }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      var m = new THREE.Mesh(geo, lam(THREE, color, { side: THREE.DoubleSide })); root.add(m); return m;
    }
    var rx = city.riverX;
    strip(function () { return -400; }, function (z) { return rx(z) + 1; }, 0, P.grass, -400, H + 400);
    strip(function (z) { return rx(z) + 1; }, function () { return EAST + 1; }, -0.25, P.water, -400, H + 400);
    strip(function () { return EAST; }, function () { return EAST + 400; }, 0, P.grass2, -400, H + 400);
    strip(function (z) { return rx(z) - 1; }, function (z) { return rx(z) + 2.2; }, 0.03, P.bank, -400, H + 400);
    strip(function () { return EAST - 1.5; }, function () { return EAST + 1; }, 0.03, P.bank, -400, H + 400);

    // water sparkles drifting downstream
    var sparkN = 90, spark = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.6, 0.25), basic(THREE, P.waterHi, { transparent: true, opacity: 0.55 }), sparkN);
    root.add(spark);
    var dummy = new THREE.Object3D();
    anim.push(function (t) {
      for (var i = 0; i < sparkN; i++) {
        var z = ((hash(i) * 700 + t * (3 + hash(i + 9) * 4)) % 700) - 110;
        var x = rx(z) + 3 + hash(i + 3) * (EAST - rx(z) - 6);
        dummy.position.set(x, -0.2, z); dummy.rotation.set(-Math.PI / 2, 0, 0);
        var s = 0.6 + 0.6 * Math.abs(Math.sin(t * 2 + i)); dummy.scale.set(s, 1, 1); dummy.updateMatrix(); spark.setMatrixAt(i, dummy.matrix);
      }
      spark.instanceMatrix.needsUpdate = true;
    });

    // --- roads ---
    var roadMat = lam(THREE, P.road), curbMat = lam(THREE, P.curb);
    function flat(x0, z0, x1, z1, y, mat) { var m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); root.add(m); return m; }
    var dashes = [];
    R.v.forEach(function (vx) {
      flat(vx, -60, vx + RW, H + 60, 0.04, roadMat);
      flat(vx - 0.7, -60, vx, H + 60, 0.06, curbMat); flat(vx + RW, -60, vx + RW + 0.7, H + 60, 0.06, curbMat);
      for (var z = -58; z < H + 58; z += 6) if (!R.h.some(function (hy) { return z > hy - 3 && z < hy + RW + 2; })) dashes.push([vx + RW / 2, z, 0]);
    });
    R.h.forEach(function (hy) {
      var end = hy === BY ? EAST + 4 : rx(hy + 4) - 2;
      flat(-60, hy, end, hy + RW, 0.045, roadMat);
      flat(-60, hy - 0.7, end, hy, 0.065, curbMat); flat(-60, hy + RW, end, hy + RW + 0.7, 0.065, curbMat);
      for (var x = -58; x < end - 2; x += 6) if (!R.v.some(function (vx) { return x > vx - 3 && x < vx + RW + 2; })) dashes.push([x, hy + RW / 2, 1]);
    });
    if (true) { // east-bank boulevard continuing Main Street
      flat(EAST, BY, EAST + 120, BY + RW, 0.045, roadMat);
    }
    var dashM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 0.05, 2.6), basic(THREE, P.dash), dashes.length);
    dashes.forEach(function (d, i) { dummy.position.set(d[0], 0.09, d[1]); dummy.rotation.set(0, d[2] ? Math.PI / 2 : 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); dashM.setMatrixAt(i, dummy.matrix); });
    root.add(dashM);

    // --- Main Street Bridge (inclined arch, our own design) ---
    var bx0 = rx(BY + 4) - 2, bx1 = EAST + 2;
    var deck = new THREE.Mesh(new THREE.BoxGeometry(bx1 - bx0, 0.6, RW + 2), lam(THREE, 0x9aa1ab)); deck.position.set((bx0 + bx1) / 2, 0.0, BY + RW / 2); root.add(deck);
    var roadDeck = flat(bx0, BY, bx1, BY + RW, 0.32, roadMat);
    var archN = 46, arch = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), lam(THREE, P.bridge, { emissive: 0x30343a }), archN * 2 + 40);
    var ai = 0, span = bx1 - bx0, archH = 16;
    for (var i = 0; i < archN; i++) {
      var u0 = i / archN, u1 = (i + 1) / archN;
      var xa = bx0 + span * u0, xb = bx0 + span * u1, ya = archH * Math.sin(Math.PI * u0), yb = archH * Math.sin(Math.PI * u1);
      var len = Math.hypot(xb - xa, yb - ya);
      [BY - 1.2, BY + RW + 1.2].forEach(function (zz, side) {
        dummy.position.set((xa + xb) / 2, (ya + yb) / 2 + 0.3, zz + (side ? -1 : 1) * 1.1 * Math.sin(Math.PI * (u0 + u1) / 2));
        dummy.rotation.set(0, 0, Math.atan2(yb - ya, xb - xa)); dummy.scale.set(len + 0.1, 0.8, 0.8); dummy.updateMatrix(); arch.setMatrixAt(ai++, dummy.matrix);
      });
    }
    for (var k = 1; k < 20; k++) {
      var u = k / 20, hx = bx0 + span * u, hh = archH * Math.sin(Math.PI * u);
      [BY - 1.2, BY + RW + 1.2].forEach(function (zz) { dummy.position.set(hx, hh / 2 + 0.3, zz); dummy.rotation.set(0, 0, 0); dummy.scale.set(0.15, hh, 0.15); dummy.updateMatrix(); arch.setMatrixAt(ai++, dummy.matrix); });
    }
    arch.count = ai; root.add(arch);
    // bridge rails (walls for collision)
    colliders.push([bx0 + 2, BY - 2, bx1 - 1, BY - 0.6], [bx0 + 2, BY + RW + 0.6, bx1 - 1, BY + RW + 2]);

    // --- houses ---
    var lots = city.lots, occ = {};
    (residents || []).forEach(function (r) { if (r && r.lot) occ[r.lot] = r; });
    var wallM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), lam(THREE, 0xffffff), lots.length);
    var shape = new THREE.Shape(); shape.moveTo(-5.3, 0); shape.lineTo(5.3, 0); shape.lineTo(0, 3.6); shape.lineTo(-5.3, 0);
    var roofGeo = new THREE.ExtrudeGeometry(shape, { depth: 11.2, bevelEnabled: false }); roofGeo.translate(0, 0, -5.6); roofGeo.rotateY(Math.PI / 2);
    var roofM = new THREE.InstancedMesh(roofGeo, lam(THREE, 0xffffff), lots.length);
    var winM = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 1.9, 0.16), basic(THREE, 0xffffff), lots.length * 4);
    var doorM = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 2.5, 0.16), lam(THREE, P.door), lots.length);
    var col = new THREE.Color(), wi = 0;
    lots.forEach(function (l, i) {
      var hsh = strHash(l.id), wh = 6 + (hsh % 4) * 0.6, cx = l.x + l.w / 2, cz = l.y + l.h / 2;
      var front = l.faces === "up" ? l.y : l.y + l.h, fdir = l.faces === "up" ? -1 : 1;
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(cx, wh / 2, cz); dummy.scale.set(l.w, wh, l.h); dummy.updateMatrix(); wallM.setMatrixAt(i, dummy.matrix); wallM.setColorAt(i, col.setHex(WALLS[hsh % WALLS.length]));
      dummy.position.set(cx, wh, cz); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); roofM.setMatrixAt(i, dummy.matrix); roofM.setColorAt(i, col.setHex(ROOFS[(l.roof + hsh) % ROOFS.length]));
      dummy.position.set(cx, 1.25, front + fdir * 0.06); dummy.updateMatrix(); doorM.setMatrixAt(i, dummy.matrix);
      var lit = !!occ[l.id];
      [[-2.9, front + fdir * 0.06], [2.9, front + fdir * 0.06], [-2.6, front - fdir * (l.h + 0.12)], [2.6, front - fdir * (l.h + 0.12)]].forEach(function (w) {
        dummy.position.set(cx + w[0], wh * 0.56, w[1]); dummy.updateMatrix(); winM.setMatrixAt(wi, dummy.matrix); winM.setColorAt(wi, col.setHex(lit ? P.lit : P.dark)); wi++;
      });
      colliders.push([l.x - 0.3, l.y - 0.3, l.x + l.w + 0.3, l.y + l.h + 0.3]);
      interact.push({ kind: "house", lot: l, x: cx, z: front + fdir * 2.5, resident: occ[l.id] || null });
    });
    [wallM, roofM, winM, doorM].forEach(function (m) { if (m.instanceColor) m.instanceColor.needsUpdate = true; root.add(m); });
    // warm glow in front of lit houses
    Object.keys(occ).forEach(function (id) {
      var l = city.lotById[id]; if (!l) return;
      var front = l.faces === "up" ? l.y - 2 : l.y + l.h + 2;
      var glow = flat(l.x - 1, front - 2, l.x + l.w + 1, front + 2, 0.1, basic(THREE, P.lit, { transparent: true, opacity: 0.18, depthWrite: false }));
    });

    // --- resident avatars + name tags ---
    var people = [];
    (residents || []).forEach(function (r) {
      var l = city.lotById[r.lot]; if (!l) return;
      var seed = strHash(r.id || r.nickname || r.lot);
      var a = makeAvatar(THREE, avatarColors(seed));
      var up = l.faces === "up";
      a.position.set(l.x + l.w / 2 + 2.2, 0, up ? l.y - 2.4 : l.y + l.h + 2.4);
      a.rotation.y = up ? Math.PI : 0;
      root.add(a);
      var tag = label(THREE, r.nickname, r.job || null, { height: 1.5 }); tag.position.set(a.position.x, 4.6, a.position.z); root.add(tag);
      people.push({ g: a, ph: seed % 100 });
    });
    anim.push(function (t) { people.forEach(function (p) { p.g.position.y = Math.abs(Math.sin(t * 2 + p.ph)) * 0.12; p.g.userData.armR.rotation.z = 0.25 + 0.2 * Math.sin(t * 3 + p.ph); }); });

    // --- civic places ---
    var labels = [];
    function block(x0, z0, x1, z1, h, c, extra) { var m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, h, z1 - z0), lam(THREE, c, extra)); m.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2); root.add(m); return m; }
    function solid(x0, z0, x1, z1, h, c, extra) { var m = block(x0, z0, x1, z1, h, c, extra); colliders.push([x0 - 0.3, z0 - 0.3, x1 + 0.3, z1 + 0.3]); return m; }
    function windowsRow(x0, x1, z, y, n, lit) {
      for (var i = 0; i < n; i++) { var m = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 0.2), basic(THREE, lit ? P.lit : 0x2a3a52)); m.position.set(x0 + (x1 - x0) * (i + 0.5) / n, y, z); root.add(m); }
    }
    function tag(text, sub, x, y, z) { var s = label(THREE, text, sub, { height: 2.6, accent: "#ffd877" }); s.position.set(x, y, z); root.add(s); labels.push(s); return s; }
    var hallFront = null, spawn = null;
    city.places.forEach(function (p) {
      var cx = p.x + p.w / 2, cz = p.y + p.h / 2, x0 = p.x, z0 = p.y, x1 = p.x + p.w, z1 = p.y + p.h;
      flat(x0 - 1, z0 - 1, x1 + 1, z1 + 1, 0.05, lam(THREE, 0x434951));
      var info = { kind: "place", place: p, x: cx, z: cz };
      if (p.type === "hall") {
        var bz1 = z0 + p.h * 0.55;
        solid(x0 + 5, z0 + 2, x1 - 5, bz1, 11, P.hall);
        block(x0 + 3, z0 + 2, x1 - 3, bz1 + 1, 1.2, P.hallDark);
        block(x0 + 12, bz1, x1 - 12, bz1 + 3, 0.6, P.hallDark); // steps
        for (var c = 0; c < 6; c++) { var colm = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 9, 10), lam(THREE, 0xe6e1d3)); colm.position.set(x0 + 13 + c * (p.w - 26) / 5, 5.5, bz1 + 1.6); root.add(colm); }
        block(x0 + 11, bz1 - 1, x1 - 11, bz1 + 3, 1.2, 0xe6e1d3).position.y = 10.6;
        var dome = new THREE.Mesh(new THREE.SphereGeometry(6, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), lam(THREE, P.dome, { emissive: 0x1a1a10 })); dome.position.set(cx, 11, (z0 + 2 + bz1) / 2); root.add(dome);
        var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 6), lam(THREE, 0xdddddd)); pole.position.set(cx, 19, dome.position.z); root.add(pole);
        var flag = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.8), lam(THREE, 0xffd877, { side: THREE.DoubleSide, emissive: 0x403010 })); flag.position.set(cx + 1.6, 21, dome.position.z); root.add(flag);
        anim.push(function (t) { flag.rotation.y = 0.25 * Math.sin(t * 2.2); });
        windowsRow(x0 + 7, x1 - 7, bz1 + 0.05, 7.2, 8, true);
        windowsRow(x0 + 7, x1 - 7, z0 + 1.9, 7.2, 8, true);
        // ballot box out front (fictional council, 15 seats)
        solid(cx - 1.2, bz1 + 9, cx + 1.2, bz1 + 11, 2.4, 0x3a7bd5, { emissive: 0x0a1a35 });
        tag("CITY HALL", "VOTING CENTER · 15 SEATS", cx, 26, dome.position.z);
        hallFront = { x: cx, z: bz1 + 7, ry: Math.PI };
        info.x = cx; info.z = bz1 + 4;
      } else if (p.type === "plaza") {
        flat(x0, z0, x1, z1, 0.08, lam(THREE, 0x56606b));
        for (var gx = 0; gx < 6; gx++) for (var gz = 0; gz < 6; gz++) if ((gx + gz) % 2) flat(x0 + gx * p.w / 6, z0 + gz * p.h / 6, x0 + (gx + 1) * p.w / 6, z0 + (gz + 1) * p.h / 6, 0.09, lam(THREE, 0x4a535d));
        var basin = new THREE.Mesh(new THREE.CylinderGeometry(7, 7.4, 1.2, 28), lam(THREE, 0x8f97a3)); basin.position.set(cx, 0.6, cz); root.add(basin);
        var wat = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.4, 0.2, 28), basic(THREE, 0x2f7fb8)); wat.position.set(cx, 1.1, cz); root.add(wat);
        var mid = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.6, 2.4, 12), lam(THREE, 0xaab2bd)); mid.position.set(cx, 2, cz); root.add(mid);
        var jet = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.7, 1, 10), basic(THREE, 0xbfe6ff, { transparent: true, opacity: 0.75 })); jet.position.set(cx, 3.2, cz); root.add(jet);
        var spray = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 8), basic(THREE, 0xbfe6ff, { transparent: true, opacity: 0.35 })); root.add(spray);
        anim.push(function (t) { var hh = 4.5 + 0.8 * Math.sin(t * 3); jet.scale.y = hh; jet.position.y = 3.2 + hh / 2; spray.position.set(cx, 3.2 + hh, cz); spray.scale.setScalar(1 + 0.15 * Math.sin(t * 5)); });
        colliders.push([cx - 7.4, cz - 7.4, cx + 7.4, cz + 7.4]);
        [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) { // benches
          var b = block(cx + d[0] * 14 - (d[1] ? 2.5 : 0.6), cz + d[1] * 14 - (d[0] ? 2.5 : 0.6), cx + d[0] * 14 + (d[1] ? 2.5 : 0.6), cz + d[1] * 14 + (d[0] ? 2.5 : 0.6), 0.9, 0x6b4a32);
        });
        tag("FOUNTAIN PLAZA", null, cx, 12, cz);
        spawn = { x: cx, z: z1 + 8, ry: Math.PI };
      } else {
        var spec = {
          library: { h: 9, c: 0xa89f8c, sub: "BOOKS · WI-FI · QUIET" },
          bakery: { h: 6.5, c: 0xd8b48a, sub: "FRESH BREAD SINCE DAY 1" },
          depot: { h: 6, c: 0x6c7380, sub: "ROUTES 1-6" },
          school: { h: 8.5, c: 0x9c5b45, sub: "K-12" },
          clinic: { h: 7.5, c: 0xe6ecef, sub: "OPEN 24/7" },
        }[p.type] || { h: 7, c: 0x9aa1ab };
        var bx0b = x0 + 6, bx1b = x1 - 6, bz0 = z0 + 6, bz1b = z1 - 10;
        solid(bx0b, bz0, bx1b, bz1b, spec.h, spec.c);
        block(bx0b - 0.6, bz0 - 0.6, bx1b + 0.6, bz1b + 0.6, 0.8, 0x3e434a).position.y = spec.h + 0.4;
        windowsRow(bx0b + 2, bx1b - 2, bz1b + 0.05, spec.h * 0.6, 6, true);
        windowsRow(bx0b + 2, bx1b - 2, bz0 - 0.05, spec.h * 0.6, 6, true);
        if (p.type === "bakery") for (var s = 0; s < 8; s++) { var aw = block(bx0b + s * (bx1b - bx0b) / 8, bz1b, bx0b + (s + 1) * (bx1b - bx0b) / 8, bz1b + 2.2, 0.3, s % 2 ? 0xf4f1e8 : 0xc0503a); aw.position.y = 3.6; }
        if (p.type === "clinic") { var st = block(bx0b, bz1b - 0.1, bx1b, bz1b + 0.2, 1.1, 0x2fa8a0, { emissive: 0x0a3330 }); st.position.y = spec.h - 1.6; }
        if (p.type === "school") { var fp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 12), lam(THREE, 0xdddddd)); fp.position.set(bx1b + 3, 6, bz1b + 4); root.add(fp); }
        if (p.type === "depot") {
          for (var bI = 0; bI < 2; bI++) { var bus = block(bx0b + 4 + bI * 16, bz1b + 3, bx0b + 16 + bI * 16, bz1b + 7, 3.4, 0xffd23a); windowsRow(bx0b + 5 + bI * 16, bx0b + 15 + bI * 16, bz1b + 7.05, 2.3, 4, true); colliders.push([bx0b + 4 + bI * 16, bz1b + 3, bx0b + 16 + bI * 16, bz1b + 7]); }
        }
        tag(p.name.toUpperCase(), spec.sub, cx, spec.h + 5, (bz0 + bz1b) / 2);
        info.z = bz1b + 4;
      }
      interact.push(info);
    });

    // --- trees ---
    var trees = city.trees || [];
    var trunkM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.45, 2.4, 6), lam(THREE, P.trunk), trees.length);
    var leafM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.3, 0), lam(THREE, 0xffffff, { flatShading: true }), trees.length);
    trees.forEach(function (t, i) {
      var s = 0.8 + hash(i * 7) * 0.6;
      dummy.rotation.set(0, hash(i) * 6, 0); dummy.position.set(t.x, 1.2 * s, t.y); dummy.scale.set(s, s, s); dummy.updateMatrix(); trunkM.setMatrixAt(i, dummy.matrix);
      dummy.position.set(t.x, 3.6 * s, t.y); dummy.updateMatrix(); leafM.setMatrixAt(i, dummy.matrix); leafM.setColorAt(i, col.setHex(i % 3 ? P.leaf : P.leaf2));
      colliders.push([t.x - 0.7, t.y - 0.7, t.x + 0.7, t.y + 0.7]);
    });
    if (leafM.instanceColor) leafM.instanceColor.needsUpdate = true;
    root.add(trunkM, leafM);

    // --- street lamps (posts + glowing bulbs + light pools) ---
    var lampsArr = city.lamps || [];
    var postM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.2, 6, 6), lam(THREE, 0x3a3f46), lampsArr.length);
    var bulbM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.55, 10, 8), basic(THREE, P.lamp), lampsArr.length);
    var poolM = new THREE.InstancedMesh(new THREE.CircleGeometry(6, 20), basic(THREE, P.lamp, { transparent: true, opacity: 0.13, depthWrite: false }), lampsArr.length);
    var haloTex = (function () { var c = document.createElement("canvas"); c.width = c.height = 64; var g = c.getContext("2d"); var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,224,138,0.9)"); gr.addColorStop(1, "rgba(255,224,138,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    var haloMat = new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    lampsArr.forEach(function (lp, i) {
      dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      dummy.position.set(lp.x, 3, lp.y); dummy.updateMatrix(); postM.setMatrixAt(i, dummy.matrix);
      dummy.position.set(lp.x, 6.2, lp.y); dummy.updateMatrix(); bulbM.setMatrixAt(i, dummy.matrix);
      dummy.position.set(lp.x, 0.12, lp.y); dummy.rotation.set(-Math.PI / 2, 0, 0); dummy.updateMatrix(); poolM.setMatrixAt(i, dummy.matrix);
      var h = new THREE.Sprite(haloMat); h.position.set(lp.x, 6.2, lp.y); h.scale.set(5, 5, 1); root.add(h);
    });
    root.add(postM, bulbM, poolM);

    // --- east-bank skyline (fictional towers) ---
    var winTex = (function () {
      var c = document.createElement("canvas"); c.width = 64; c.height = 256; var g = c.getContext("2d");
      g.fillStyle = "#18202c"; g.fillRect(0, 0, 64, 256);
      for (var y = 0; y < 32; y++) for (var x = 0; x < 8; x++) { var h = hash(x * 31 + y * 7); g.fillStyle = h > 0.62 ? "#ffd877" : h > 0.45 ? "#33465e" : "#202a38"; g.fillRect(x * 8 + 2, y * 8 + 2, 4, 5); }
      var t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; return t;
    })();
    var towerMat = new THREE.MeshBasicMaterial({ map: winTex, fog: true });
    var roofMat = lam(THREE, 0x10161f);
    for (var tI = 0; tI < 16; tI++) {
      var tw = 9 + hash(tI * 3) * 8, th = 18 + hash(tI * 5) * 48, tx = EAST + 14 + (tI % 4) * 16 + hash(tI) * 4, tz = 150 + Math.floor(tI / 4) * 36 + hash(tI * 2) * 8;
      if (Math.abs(tz - BY) < 10) tz += 14;
      var tower = new THREE.Mesh(new THREE.BoxGeometry(tw, th, tw), [towerMat, towerMat, roofMat, roofMat, towerMat, towerMat]); tower.position.set(tx, th / 2, tz); root.add(tower);
      colliders.push([tx - tw / 2 - 0.3, tz - tw / 2 - 0.3, tx + tw / 2 + 0.3, tz + tw / 2 + 0.3]);
      if (tI === 6) { var sp = new THREE.Mesh(new THREE.ConeGeometry(2, 12, 8), lam(THREE, 0xc9c3b0, { emissive: 0x2a2610 })); sp.position.set(tx, th + 6, tz); root.add(sp); var beacon = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), basic(THREE, 0xff5a4a)); beacon.position.set(tx, th + 12.5, tz); root.add(beacon); anim.push(function (t) { beacon.visible = Math.sin(t * 3) > -0.2; }); }
    }

    // --- stars + moon ---
    var starPos = [];
    for (var sI = 0; sI < 500; sI++) { var th2 = hash(sI) * Math.PI * 2, ph = hash(sI + 1000) * 1.2 + 0.15, r = 700; starPos.push(135 + r * Math.cos(th2) * Math.cos(ph), r * Math.sin(ph), 240 + r * Math.sin(th2) * Math.cos(ph)); }
    var sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
    root.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 2, sizeAttenuation: false, fog: false })));
    var moonS = new THREE.Mesh(new THREE.CircleGeometry(22, 32), new THREE.MeshBasicMaterial({ color: 0xf4ecd0, fog: false })); moonS.position.set(-250, 330, -420); moonS.lookAt(135, 0, 240); root.add(moonS);

    // --- traffic ---
    var cars = [];
    var CARC = [0xd5573a, 0x3a7bd5, 0xe6e9ee, 0x3aa17e, 0xd5b23a, 0x2b2f35, 0x8a5ad5];
    for (var cI = 0; cI < 14; cI++) {
      var horiz = cI % 2 === 0, dir = (cI >> 1) % 2 ? 1 : -1;
      var road = horiz ? R.h[(cI * 3) % R.h.length] : R.v[(cI * 5) % R.v.length];
      var car = new THREE.Group();
      var bodyC = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1, 4.4), lam(THREE, CARC[cI % CARC.length])); bodyC.position.y = 0.8; car.add(bodyC);
      var cab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.8, 2.3), lam(THREE, 0x1a2533)); cab.position.set(0, 1.65, -0.2); car.add(cab);
      [-0.7, 0.7].forEach(function (x) { var hl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.3, 0.1), basic(THREE, 0xfff3c4)); hl.position.set(x, 0.85, 2.22); car.add(hl); var tl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.3, 0.1), basic(THREE, 0xff3a2a)); tl.position.set(x, 0.85, -2.22); car.add(tl); });
      var beam = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 7), basic(THREE, 0xfff3c4, { transparent: true, opacity: 0.12, depthWrite: false })); beam.rotation.x = -Math.PI / 2; beam.position.set(0, 0.15, 5.8); car.add(beam);
      root.add(car);
      var end = horiz ? (road === BY ? EAST + 110 : rx(road + 4) - 4) : H + 50;
      cars.push({ g: car, horiz: horiz, dir: dir, road: road, a: horiz ? -50 : -50, b: end, off: hash(cI * 13) * 400, sp: 9 + hash(cI) * 6 });
    }
    anim.push(function (t) {
      cars.forEach(function (c) {
        var L = c.b - c.a, s = (c.off + t * c.sp) % L, p = c.dir > 0 ? c.a + s : c.b - s, lane = RW / 2 + (c.dir > 0 ? 1.8 : -1.8);
        if (c.horiz) { c.g.position.set(p, c.road === BY && p > bx0 ? 0.32 : 0, c.road + lane); c.g.rotation.y = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
        else { c.g.position.set(c.road + RW - lane, 0, p); c.g.rotation.y = c.dir > 0 ? 0 : Math.PI; }
      });
    });

    function isBlocked(x, z, r) {
      r = r || 0.6;
      if (x < -50 || x > EAST + 110 || z < -50 || z > H + 50) return true;
      var onBridge = z >= BY - 0.5 && z <= BY + RW + 0.5 && x >= bx0 - 1;
      if (!onBridge && x > rx(z) + 1.5 && x < EAST - 1) return true;
      for (var i = 0; i < colliders.length; i++) { var c = colliders[i]; if (x + r > c[0] && x - r < c[2] && z + r > c[1] && z - r < c[3]) return true; }
      return false;
    }
    function groundY(x, z) { return (z >= BY - 1 && z <= BY + RW + 1 && x >= bx0 && x <= bx1) ? 0.32 : 0; }
    function nearest(x, z, maxD) {
      var best = null, bd = maxD || 7;
      interact.forEach(function (it) { var d = Math.hypot(it.x - x, it.z - z); if (it.kind === "place") d -= 6; if (d < bd) { bd = d; best = it; } });
      return best;
    }

    return {
      root: root, colliders: colliders, interact: interact, isBlocked: isBlocked, groundY: groundY, nearest: nearest,
      spawn: spawn || { x: 100, z: 240, ry: Math.PI }, hallFront: hallFront, occupied: Object.keys(occ).length,
      update: function (t) { for (var i = 0; i < anim.length; i++) anim[i](t); },
    };
  }

  global.City3D = { build: build, makeAvatar: makeAvatar, animateAvatar: animateAvatar, label: label, avatarColors: avatarColors, hash: strHash };
})(typeof window !== "undefined" ? window : this);
