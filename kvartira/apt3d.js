/* ===== Интерактивный 3D-прототип квартиры №15 (21.12.2026) =====
   Процедурная модель на Three.js: стены — из плана БТИ, мебель — по плану с расстановкой.
   Это тестовый макет для обсуждения, не финальная 3D-модель дизайнера. */
(function () {
  'use strict';

  var root = document.getElementById('apt3d');
  if (!root || !window.APT15_3D) return;
  var viewport = document.getElementById('apt3dViewport');
  var canvas = document.getElementById('apt3dCanvas');
  var loader = document.getElementById('apt3dLoader');
  var viewsEl = document.getElementById('apt3dViews');
  var titleEl = document.getElementById('apt3dTitle');
  var subEl = document.getElementById('apt3dSub');
  var photosEl = document.getElementById('apt3dPhotos');
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function fail() {
    if (loader) loader.textContent = 'Не удалось показать 3D-план. Обновите страницу или посмотрите вкладку «Визуализация».';
    root.classList.remove('is-ready');
  }
  if (!window.THREE || !THREE.OrbitControls || !canvas || !viewport) { fail(); return; }
  try { init(); } catch (err) { console.error('APT15 3D:', err); fail(); }

  function init() {
    var D = window.APT15_3D;
    var S = D.meta.scale_m_per_px, OX = D.meta.origin_px[0], OZ = D.meta.origin_px[1];
    var Y0 = 0.012, WALL_H = D.meta.wall_height_m;
    var X = function (px) { return (px - OX) * S; };
    var Z = function (py) { return (py - OZ) * S; };
    var P = function (px, py) { return { x: X(px), z: Z(py) }; };

    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.LinearToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(33, 16 / 10.6, 0.1, 80);
    var HOME_POS = new THREE.Vector3(9.95, 11.55, 15.75);
    var HOME_TARGET = new THREE.Vector3(-0.08, 0.38, 0.20);
    var homePos = HOME_POS.clone();
    camera.position.copy(HOME_POS);

    var controls = new THREE.OrbitControls(camera, canvas);
    controls.target.copy(HOME_TARGET);
    controls.enableDamping = false;
    controls.enablePan = false;
    controls.rotateSpeed = 0.62;
    controls.zoomSpeed = 0.82;
    controls.minDistance = 5.2;
    controls.maxDistance = 42;
    controls.minPolarAngle = 0.3;
    controls.maxPolarAngle = 1.44;
    controls.update();

    // ---------- свет ----------
    var hemi = new THREE.HemisphereLight(0xfffaf1, 0x82776a, 0.42);
    scene.add(hemi);
    var key = new THREE.DirectionalLight(0xfff1dc, 1.22);
    key.position.set(6.5, 14, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -9; key.shadow.camera.right = 9;
    key.shadow.camera.top = 8.2; key.shadow.camera.bottom = -8.2;
    key.shadow.camera.near = 1; key.shadow.camera.far = 35;
    key.shadow.bias = -0.00035;
    key.shadow.normalBias = 0.025;
    scene.add(key);
    var fill = new THREE.DirectionalLight(0xd6e8ff, 0.15);
    fill.position.set(-9, 7, -4);
    scene.add(fill);
    var rim = new THREE.DirectionalLight(0xffe7c4, 0.12);
    rim.position.set(-4, 6, 12);
    scene.add(rim);

    var maxAniso = Math.max(1, renderer.capabilities.getMaxAnisotropy());
    function finishTex(t) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.encoding = THREE.sRGBEncoding;
      t.anisotropy = maxAniso;
      t.needsUpdate = true;
      return t;
    }
    function texClone(base, rx, ry) {
      var t = base.clone();
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(Math.max(0.05, rx), Math.max(0.05, ry));
      t.encoding = THREE.sRGBEncoding;
      t.anisotropy = maxAniso;
      t.needsUpdate = true;
      return t;
    }

    // ---------- процедурные текстуры пола ----------
    function oakTexture() {
      var c = document.createElement('canvas'); c.width = c.height = 512;
      var g = c.getContext('2d'); var seed = 41713;
      function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
      g.fillStyle = '#c49b70'; g.fillRect(0, 0, 512, 512);
      var rows = 14, rh = 512 / rows;
      for (var r = 0; r < rows; r++) {
        var y = Math.round(r * rh);
        var tone = 0.93 + rnd() * 0.13;
        var R = Math.min(245, Math.round(190 * tone)), G = Math.min(240, Math.round(151 * tone)), B = Math.min(235, Math.round(108 * tone));
        g.fillStyle = 'rgb(' + R + ',' + G + ',' + B + ')';
        g.fillRect(0, y, 512, rh + 1);
        // доски: пара поперечных швов
        var seamCount = r % 2 ? 2 : 1;
        g.strokeStyle = 'rgba(82,55,33,.32)'; g.lineWidth = 1;
        for (var s = 0; s < seamCount; s++) {
          var sx = Math.round(40 + rnd() * 420);
          g.beginPath(); g.moveTo(sx + 0.5, y); g.lineTo(sx + 0.5, y + rh); g.stroke();
        }
        // лёгкая текстура дерева
        for (var k = 0; k < 4; k++) {
          g.beginPath(); g.lineWidth = 1;
          g.strokeStyle = k % 2 ? 'rgba(255,240,210,.11)' : 'rgba(91,59,31,.10)';
          var yy = y + 3 + rnd() * (rh - 6);
          g.moveTo(0, yy);
          for (var xx = 0; xx <= 512; xx += 32) g.lineTo(xx, yy + Math.sin(xx * 0.032 + r * 1.7 + k) * 1.4);
          g.stroke();
        }
        g.strokeStyle = 'rgba(71,46,27,.34)'; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(0, y + rh - 0.4); g.lineTo(512, y + rh - 0.4); g.stroke();
      }
      return finishTex(new THREE.CanvasTexture(c));
    }
    function tileTexture() {
      var c = document.createElement('canvas'); c.width = c.height = 512;
      var g = c.getContext('2d'); var seed = 7331;
      function rnd() { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; }
      g.fillStyle = '#c9c3b8'; g.fillRect(0, 0, 512, 512);
      var n = 4, cs = 512 / n;
      for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) {
        var d = Math.round((rnd() - 0.5) * 10);
        g.fillStyle = 'rgb(' + (205 + d) + ',' + (199 + d) + ',' + (188 + d) + ')';
        g.fillRect(i * cs, j * cs, cs, cs);
        for (var k = 0; k < 5; k++) {
          g.strokeStyle = 'rgba(120,112,100,.055)'; g.lineWidth = 1;
          var yy = j * cs + rnd() * cs; g.beginPath(); g.moveTo(i * cs, yy); g.lineTo(i * cs + cs, yy + (rnd() - 0.5) * 10); g.stroke();
        }
      }
      g.strokeStyle = 'rgba(94,88,80,.34)'; g.lineWidth = 3;
      for (var q = 0; q <= n; q++) {
        g.beginPath(); g.moveTo(q * cs, 0); g.lineTo(q * cs, 512); g.stroke();
        g.beginPath(); g.moveTo(0, q * cs); g.lineTo(512, q * cs); g.stroke();
      }
      return finishTex(new THREE.CanvasTexture(c));
    }
    function terraceTexture() {
      var c = document.createElement('canvas'); c.width = c.height = 512;
      var g = c.getContext('2d'); var seed = 921;
      function rnd() { seed = (seed * 22695477 + 1) >>> 0; return seed / 4294967296; }
      g.fillStyle = '#9b9285'; g.fillRect(0, 0, 512, 512);
      var rows = 8, rh = 512 / rows;
      for (var r = 0; r < rows; r++) {
        var y = Math.round(r * rh);
        var tone = 0.93 + rnd() * 0.1;
        g.fillStyle = 'rgb(' + Math.round(168 * tone) + ',' + Math.round(155 * tone) + ',' + Math.round(137 * tone) + ')';
        g.fillRect(0, y, 512, rh);
        g.strokeStyle = 'rgba(48,43,37,.42)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(0, y + rh - 1); g.lineTo(512, y + rh - 1); g.stroke();
        for (var k = 0; k < 3; k++) {
          g.strokeStyle = 'rgba(255,250,240,.06)'; g.beginPath();
          var yy = y + 4 + rnd() * (rh - 8); g.moveTo(0, yy);
          for (var xx = 0; xx <= 512; xx += 48) g.lineTo(xx, yy + Math.sin(xx * 0.02 + r) * 1.4); g.stroke();
        }
      }
      return finishTex(new THREE.CanvasTexture(c));
    }
    var oakBase = oakTexture(), tileBase = tileTexture(), terraceBase = terraceTexture();

    function material(hex, rough, metal, extra) {
      var p = { color: hex, roughness: rough === undefined ? 0.8 : rough, metalness: metal || 0 };
      if (extra) for (var k in extra) p[k] = extra[k];
      return new THREE.MeshStandardMaterial(p);
    }
    var mats = {
      wallSide: material(0xc8bba7, 0.96),
      wallTop: material(0xe8decf, 0.94),
      stage: material(0xd4cabb, 0.97),
      stageBase: material(0xa89a84, 0.95),
      oak: material(0x9c7249, 0.72),
      oakDark: material(0x6d533a, 0.74),
      woodLight: material(0xb59369, 0.78),
      woodMid: material(0x92704d, 0.8),
      sofa: material(0xaf9a80, 0.96),
      sofaLight: material(0xcdc0aa, 0.98),
      cream: material(0xdfceb6, 0.94),
      rug: material(0xbba789, 0.99),
      rugIn: material(0xd8c7ad, 0.99),
      graphite: material(0x262d2c, 0.45, 0.5),
      black: material(0x151919, 0.55, 0.15),
      metal: material(0x78766f, 0.3, 0.72),
      brass: material(0x9c7645, 0.35, 0.7),
      ceramic: material(0xece8df, 0.24, 0.05),
      stone: material(0xdad2c5, 0.42),
      towel: material(0xb3a187, 0.98),
      green: material(0x506750, 0.92),
      olive: material(0x69745f, 0.96),
      rust: material(0xa26a4d, 0.96),
      darkWood: material(0x5d4938, 0.82)
    };

    // ---------- геометрия ----------
    function roundedShape(w, d, r) {
      var rr = Math.max(0.001, Math.min(r, w / 2 - 0.001, d / 2 - 0.001));
      var s = new THREE.Shape();
      var x = -w / 2, y = -d / 2;
      s.moveTo(x + rr, y);
      s.lineTo(x + w - rr, y);
      s.quadraticCurveTo(x + w, y, x + w, y + rr);
      s.lineTo(x + w, y + d - rr);
      s.quadraticCurveTo(x + w, y + d, x + w - rr, y + d);
      s.lineTo(x + rr, y + d);
      s.quadraticCurveTo(x, y + d, x, y + d - rr);
      s.lineTo(x, y + rr);
      s.quadraticCurveTo(x, y, x + rr, y);
      return s;
    }
    function roundedGeo(w, d, h, r) {
      var geo = new THREE.ExtrudeGeometry(roundedShape(w, d, r || 0.02), { depth: h, bevelEnabled: false, curveSegments: 3, steps: 1 });
      geo.rotateX(-Math.PI / 2);
      return geo;
    }
    function shadow(mesh, cast, receive) {
      mesh.castShadow = cast !== false;
      mesh.receiveShadow = receive !== false;
      return mesh;
    }
    // Центр (cx,cz) и размеры — в метрах; baseY — низ объекта.
    function rboxM(parent, cx, baseY, cz, w, h, d, r, mat, rotY, cast) {
      var mesh = new THREE.Mesh(roundedGeo(w, d, h, r), mat);
      mesh.position.set(cx, baseY, cz);
      if (rotY) mesh.rotation.y = rotY;
      shadow(mesh, cast !== false, true);
      parent.add(mesh);
      return mesh;
    }
    function boxM(parent, cx, baseY, cz, w, h, d, mat, rotY, cast) {
      var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(cx, baseY + h / 2, cz);
      if (rotY) mesh.rotation.y = rotY;
      shadow(mesh, cast !== false, true);
      parent.add(mesh);
      return mesh;
    }
    function cylM(parent, cx, baseY, cz, rad, h, mat, seg, topRad, cast) {
      var geo = new THREE.CylinderGeometry(topRad === undefined ? rad : topRad, rad, h, seg || 24);
      var mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cx, baseY + h / 2, cz);
      shadow(mesh, cast !== false, true);
      parent.add(mesh);
      return mesh;
    }
    // То же по пиксельным координатам плана: ширина/глубина в пикселях, высота и baseY в метрах.
    function R(px, py, wpx, dpx, h, baseY, r, mat, rotY) {
      var p = P(px, py);
      return rboxM(scene, p.x, baseY, p.z, wpx * S, h, dpx * S, r, mat, rotY);
    }
    function B(px, py, wpx, dpx, h, baseY, mat, rotY) {
      var p = P(px, py);
      return boxM(scene, p.x, baseY, p.z, wpx * S, h, dpx * S, mat, rotY);
    }
    function CYL(px, py, radpx, h, baseY, mat, seg, topRadPx) {
      var p = P(px, py);
      return cylM(scene, p.x, baseY, p.z, radpx * S, h, mat, seg || 24, topRadPx === undefined ? undefined : topRadPx * S);
    }

    // ---------- сцена: подложка и полы ----------
    var stageCx = X(805), stageCz = Z(620);
    rboxM(scene, stageCx, -0.215, stageCz, 13.75, 0.06, 10.78, 0.24, mats.stageBase);
    var stage = rboxM(scene, stageCx, -0.17, stageCz, 13.53, 0.17, 10.56, 0.28, mats.stage);
    stage.receiveShadow = true;
    // маленькая бронзовая линия по ребру подложки — как у архитектурного макета
    rboxM(scene, stageCx, -0.175, stageCz, 13.57, 0.022, 10.60, 0.29, mats.brass);

    function addFloor(f) {
      var w = (f.x1 - f.x0) * S, d = (f.y1 - f.y0) * S;
      var base, sx, sz, rough = 0.76;
      if (f.mat === 'oak') { base = oakBase; sx = 2.35; sz = 2.35; }
      else if (f.mat === 'tile') { base = tileBase; sx = 1.18; sz = 1.18; rough = 0.5; }
      else { base = terraceBase; sx = 1.5; sz = 1.5; rough = 0.88; }
      var m = new THREE.MeshStandardMaterial({ map: texClone(base, w / sx, d / sz), roughness: rough, metalness: 0.02 });
      var mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(X((f.x0 + f.x1) / 2), Y0, Z((f.y0 + f.y1) / 2));
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
    D.floors.forEach(addFloor);

    // ---------- стены из плана БТИ ----------
    function addWalls() {
      D.walls.forEach(function (w) {
        var shape = new THREE.Shape();
        w.outer.forEach(function (p, i) {
          if (i === 0) shape.moveTo(X(p[0]), -Z(p[1])); else shape.lineTo(X(p[0]), -Z(p[1]));
        });
        shape.closePath();
        (w.holes || []).forEach(function (hole) {
          var path = new THREE.Path();
          hole.forEach(function (p, i) {
            if (i === 0) path.moveTo(X(p[0]), -Z(p[1])); else path.lineTo(X(p[0]), -Z(p[1]));
          });
          path.closePath();
          shape.holes.push(path);
        });
        var geo = new THREE.ExtrudeGeometry(shape, { depth: WALL_H, bevelEnabled: false, curveSegments: 1, steps: 1 });
        geo.rotateX(-Math.PI / 2);
        var mesh = new THREE.Mesh(geo, [mats.wallTop, mats.wallSide]);
        mesh.position.y = Y0;
        mesh.castShadow = true; mesh.receiveShadow = true;
        scene.add(mesh);
      });
    }
    addWalls();

    // ---------- окна и балконная дверь ----------
    var hitMeshes = [];
    var windows = {};
    var frameBaseColor = 0x29302f;
    function addWindow(w) {
      var grp = new THREE.Group();
      var cx = X((w.x1 + w.x2) / 2), cz = Z(w.z), W = (w.x2 - w.x1) * S, H = w.top - w.bottom;
      grp.position.set(cx, 0, cz);
      scene.add(grp);
      var frameMat = material(frameBaseColor, 0.38, 0.55);
      var glassMat = new THREE.MeshPhongMaterial({ color: 0xbfe1e7, transparent: true, opacity: 0.26, shininess: 95, specular: 0xffffff, side: THREE.DoubleSide, depthWrite: false });
      function bar(ww, hh, dd, x, y, z) {
        var m = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, dd), frameMat);
        m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; grp.add(m); return m;
      }
      var midY = (w.bottom + w.top) / 2;
      // стекло на всю высоту проёма
      var glass = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.06, H - 0.05), glassMat);
      glass.position.set(0, midY, -0.005); grp.add(glass);
      // рама: стойки, верх, низ, поперечная фрамуга
      bar(0.07, H + 0.12, 0.12, -W / 2 + 0.035, midY, 0);
      bar(0.07, H + 0.12, 0.12, W / 2 - 0.035, midY, 0);
      bar(W, 0.07, 0.12, 0, w.top - 0.035, 0);
      bar(W, 0.07, 0.12, 0, w.bottom + 0.035, 0);
      var transom = w.top - 0.27;
      bar(W - 0.06, 0.045, 0.1, 0, transom, 0);
      // вертикальные импосты
      for (var i = 1; i < w.panes; i++) {
        bar(0.045, H - 0.08, 0.09, -W / 2 + (W * i / w.panes), midY, 0);
      }
      // ручка
      var handleX = (w.kind === 'door') ? W / 2 - 0.15 : W / 2 - 0.15;
      var handleY = (w.kind === 'door') ? 0.9 : 0.9;
      bar(0.025, 0.16, 0.06, handleX, handleY, -0.08);
      // подоконник внутри (для обычных окон)
      if (w.kind !== 'door') {
        var sill = boxM(grp, 0, w.bottom - 0.035, -0.075, W + 0.16, 0.045, 0.19, mats.cream, 0, false);
        sill.receiveShadow = true;
      } else {
        boxM(grp, 0, 0.012, -0.03, W + 0.04, 0.032, 0.2, mats.stone, 0, false);
      }
      // невидимая область для клика/наведения мышью по самому окну
      var hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, depthTest: false, colorWrite: false });
      var hit = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, H + 0.24, 0.34), hitMat);
      hit.position.set(0, midY, 0); hit.renderOrder = 1; hit.userData.windowId = w.id; grp.add(hit); hitMeshes.push(hit);
      var short = { living: 'Гостиная', bay: 'Эркер', balcony: 'Балкон', bedroom: 'Спальня' }[w.id] || w.title;
      var anchor = new THREE.Vector3(cx, w.top + 0.075, cz - 0.02);
      windows[w.id] = { data: w, group: grp, frameMat: frameMat, glassMat: glassMat, anchor: anchor, tag: null, short: short, cx: cx, cz: cz };
    }
    D.windows.forEach(addWindow);

    // ---------- мягкая мебель и текстиль ----------
    // Ковёр в зоне гостиной (чуть теплее пола, не из плана — допустимая домашняя деталь).
    R(575, 838, 372, 255, 0.012, Y0 + 0.003, 0.06, mats.rug);
    R(575, 838, 342, 226, 0.013, Y0 + 0.008, 0.05, mats.rugIn);

    // Диван: Г-образный, как на плане (основная часть + возврат справа).
    (function addSofa() {
      var y = Y0 + 0.035;
      R(592, 848, 268, 120, 0.25, y, 0.07, mats.sofa); // основание
      R(678, 752, 98, 72, 0.25, y, 0.07, mats.sofa);   // возврат
      // подушки сиденья
      R(514, 832, 84, 76, 0.15, y + 0.24, 0.085, mats.sofaLight);
      R(596, 832, 80, 76, 0.15, y + 0.24, 0.085, mats.sofaLight);
      R(678, 793, 80, 142, 0.15, y + 0.24, 0.095, mats.sofaLight);
      // спинка основная (южная) и спинка возврата (восточная)
      R(594, 884, 254, 30, 0.38, y + 0.34, 0.1, mats.sofa);
      R(713, 788, 28, 172, 0.38, y + 0.34, 0.095, mats.sofa);
      // левый подлокотник
      R(469, 831, 24, 82, 0.36, y + 0.25, 0.07, mats.sofa);
      // подушки-декор
      var p1 = R(511, 843, 43, 17, 0.32, y + 0.48, 0.07, mats.olive); p1.rotation.x = -0.12;
      var p2 = R(596, 843, 41, 17, 0.30, y + 0.48, 0.07, mats.cream); p2.rotation.x = -0.12;
      var p3 = R(688, 756, 39, 17, 0.31, y + 0.48, 0.07, mats.rust); p3.rotation.y = 0.05; p3.rotation.x = -0.12;
      // плед на возврате
      R(676, 814, 66, 52, 0.035, y + 0.345, 0.035, mats.towel).rotation.z = 0.02;
    })();

    // ТВ-тумба и телевизор на центральной стене гостиной.
    (function addTv() {
      var y = Y0 + 0.03;
      R(573, 592, 330, 65, 0.37, y, 0.035, mats.oak);
      R(573, 592, 338, 70, 0.034, y + 0.37, 0.025, mats.oakDark);
      // фасады ящиков
      var centers = [455, 535, 615, 695];
      centers.forEach(function (px) {
        rboxM(scene, X(px), y + 0.065, Z(625), 0.63, 0.25, 0.026, 0.018, mats.woodLight);
      });
      // тонкие ручки-кнобы
      centers.forEach(function (px) {
        cylM(scene, X(px), y + 0.205, Z(628), 0.014, 0.035, mats.brass, 12).rotation.x = Math.PI / 2;
      });
      // ТВ
      var tv = rboxM(scene, X(583), y + 0.60, Z(627), 1.56, 0.70, 0.038, 0.025, mats.black);
      tv.castShadow = true;
      boxM(scene, X(583), y + 0.44, Z(626), 0.36, 0.16, 0.035, mats.graphite);
      // миниатюрная звуковая панель
      rboxM(scene, X(573), y + 0.414, Z(591), 0.76, 0.045, 0.07, 0.022, mats.graphite);
      // пуф/стопка книг на тумбе
      rboxM(scene, X(686), y + 0.422, Z(592), 0.22, 0.028, 0.16, 0.012, mats.cream);
      rboxM(scene, X(690), y + 0.45, Z(592), 0.19, 0.026, 0.14, 0.012, mats.rust);
    })();

    // Обеденный стол и четыре стула (по кругу, как на плане).
    (function addDining() {
      var tx = 270, tz = 797, r = 66 * S;
      cylM(scene, X(tx), Y0 + 0.715, Z(tz), r, 0.045, mats.oak, 48);
      cylM(scene, X(tx), Y0 + 0.028, Z(tz), 25 * S, 0.04, mats.graphite, 36);
      cylM(scene, X(tx), Y0 + 0.06, Z(tz), 4.5 * S, 0.66, mats.graphite, 20);
      // веточка в вазочке
      cylM(scene, X(tx - 9), Y0 + 0.76, Z(tz - 2), 0.06, 0.15, mats.ceramic, 20, 0.045);
    })();

    function makeChair(uph, legs) {
      var grp = new THREE.Group();
      // ножки
      [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(function (p) {
        boxM(grp, p[0], 0, p[1], 0.035, 0.44, 0.035, legs);
      });
      rboxM(grp, 0, 0.44, 0.01, 0.48, 0.10, 0.47, 0.085, uph);
      var back = rboxM(grp, 0, 0.67, -0.205, 0.46, 0.45, 0.075, 0.095, uph);
      back.rotation.x = -0.075;
      return grp;
    }
    function placeChair(px, py, rotY, uph, legs, scale) {
      var g = makeChair(uph || mats.sofaLight, legs || mats.oakDark);
      var p = P(px, py); g.position.set(p.x, Y0 + 0.035, p.z); g.rotation.y = rotY || 0;
      if (scale) g.scale.setScalar(scale);
      scene.add(g); return g;
    }
    // северо-запад, северо-восток, юго-запад, юго-восток вокруг стола
    placeChair(202, 729, Math.PI * 0.25, mats.sofaLight, mats.oakDark);
    placeChair(338, 729, -Math.PI * 0.25, mats.sofaLight, mats.oakDark);
    placeChair(202, 865, Math.PI * 0.75, mats.sofaLight, mats.oakDark);
    placeChair(338, 865, -Math.PI * 0.75, mats.sofaLight, mats.oakDark);

    // Кухня: Г-образная, вдоль левой и верхней стен.
    (function addKitchen() {
      var y = Y0 + 0.03;
      // высокий холодильник в углу
      R(71, 405, 66, 74, 1.30, y, 0.035, mats.woodLight);
      rboxM(scene, X(70), y + 0.03, Z(443), 0.51, 1.24, 0.03, 0.017, mats.ceramic);
      cylM(scene, X(96), y + 0.70, Z(448), 0.014, 0.45, mats.metal, 12);
      // левая линия: тумбы и столешница
      R(70, 632, 68, 388, 0.84, y, 0.025, mats.woodLight);
      R(70, 632, 73, 394, 0.04, y + 0.84, 0.02, mats.stone);
      // верхняя линия: тумбы и столешница
      R(266, 400, 192, 68, 0.84, y, 0.025, mats.woodLight);
      R(266, 400, 197, 73, 0.04, y + 0.84, 0.02, mats.stone);
      // фасады: вертикальные швы на левой линии
      var zs = [500, 575, 650, 725, 800];
      zs.forEach(function (py) {
        var pxp = P(105, py);
        rboxM(scene, X(105), y + 0.09, Z(py - 37), 0.028, 0.65, 0.60, 0.018, mats.cream);
        cylM(scene, X(107), y + 0.52, Z(py - 37), 0.012, 0.06, mats.brass, 10).rotation.x = Math.PI / 2;
      });
      // мойка: овальная чаша на столешнице
      var sink = cylM(scene, X(70), y + 0.855, Z(493), 0.24, 0.06, mats.ceramic, 32);
      sink.scale.z = 0.72;
      var basin = cylM(scene, X(70), y + 0.9, Z(493), 0.185, 0.016, material(0xb9c1bf, 0.22, 0.45), 32);
      basin.scale.z = 0.70;
      // смеситель
      cylM(scene, X(92), y + 0.89, Z(493), 0.017, 0.24, mats.metal, 14);
      var spout = cylM(scene, X(80), y + 1.12, Z(493), 0.016, 0.23, mats.metal, 14);
      spout.rotation.z = Math.PI / 2;
      // варочная панель на левой линии
      rboxM(scene, X(70), y + 0.883, Z(635), 0.46, 0.02, 0.57, 0.02, mats.black);
      [[57, 613], [84, 613], [57, 652], [84, 652]].forEach(function (q) {
        var ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.009, 8, 24), mats.metal);
        ring.rotation.x = Math.PI / 2; ring.position.set(X(q[0]), y + 0.907, Z(q[1])); scene.add(ring);
      });
      // чайник небольшой
      cylM(scene, X(313), y + 0.88, Z(399), 0.09, 0.19, material(0x858f88, 0.32, 0.5), 22, 0.075);
      // открытая полка на левой стене
      rboxM(scene, X(70), Y0 + 1.06, Z(565), 0.17, 0.035, 1.28, 0.015, mats.oakDark, 0, false);
      // книги и банки на полке
      boxM(scene, X(70), Y0 + 1.095, Z(520), 0.035, 0.20, 0.28, mats.cream, Math.PI / 2);
      boxM(scene, X(70), Y0 + 1.095, Z(570), 0.035, 0.17, 0.23, mats.rust, Math.PI / 2);
      cylM(scene, X(74), Y0 + 1.095, Z(610), 0.055, 0.15, mats.olive, 18, 0.048);
    })();

    // Зона отдыха в эркере: два небольших кресла и столик.
    function makeLoungeChair(uph) {
      var grp = new THREE.Group();
      cylM(grp, 0, 0.0, 0, 0.23, 0.32, mats.oakDark, 28, 0.20);
      rboxM(grp, 0, 0.32, 0, 0.54, 0.16, 0.52, 0.10, uph);
      // полукруглая спинка
      var geo = new THREE.CylinderGeometry(0.29, 0.29, 0.38, 22, 1, true, Math.PI * 0.5, Math.PI);
      var backMat = uph.clone(); backMat.side = THREE.DoubleSide;
      var back = new THREE.Mesh(geo, backMat);
      back.position.y = 0.56; back.castShadow = true; back.receiveShadow = true; grp.add(back);
      rboxM(grp, 0.265, 0.50, 0.0, 0.11, 0.16, 0.43, 0.05, uph);
      rboxM(grp, -0.265, 0.50, 0.0, 0.11, 0.16, 0.43, 0.05, uph);
      return grp;
    }
    function placeLounge(px, py, rotY, uph) {
      var g = makeLoungeChair(uph || mats.cream); var p = P(px, py);
      g.position.set(p.x, Y0 + 0.035, p.z); g.rotation.y = rotY; scene.add(g);
    }
    // Кресла в эркере смотрят друг на друга / к центру; разворот на 90° ставит спинку к окну.
    placeLounge(505, 1088, Math.PI * 0.5, mats.rust);
    placeLounge(655, 1088, -Math.PI * 0.5, mats.cream);
    cylM(scene, X(580), Y0 + 0.43, Z(1084), 0.19, 0.04, mats.oak, 32);
    cylM(scene, X(580), Y0 + 0.035, Z(1084), 0.035, 0.40, mats.graphite, 16);
    cylM(scene, X(580), Y0 + 0.035, Z(1084), 0.14, 0.025, mats.graphite, 24);

    // ---------- спальня ----------
    (function addBedroom() {
      var y = Y0 + 0.03;
      // большой встроенный шкаф вдоль верхней стены (как на плане)
      R(1278, 462, 435, 186, 1.36, y, 0.025, mats.woodLight);
      // дверцы на южном фасаде шкафа
      for (var i = 0; i < 4; i++) {
        var cxpx = 1065 + 53.3 + i * 107.0;
        rboxM(scene, X(cxpx), y + 0.06, Z(558), 0.784, 1.24, 0.032, 0.018, mats.cream);
        cylM(scene, X(cxpx - 27), y + 0.56, Z(562), 0.013, 0.42, mats.brass, 12);
        cylM(scene, X(cxpx + 27), y + 0.56, Z(562), 0.013, 0.42, mats.brass, 12);
      }
      // верхняя кромка шкафа — тонкая тёмная линия
      rboxM(scene, X(1278), y + 1.36, Z(462), 3.50, 0.028, 1.51, 0.015, mats.oakDark, 0, false);

      // шкаф/комод у правой стены
      R(1468, 773, 66, 306, 1.30, y, 0.03, mats.woodMid);
      for (var j = 0; j < 3; j++) {
        var zc = 665 + j * 103;
        rboxM(scene, X(1434.5), y + 0.07, Z(zc), 0.03, 1.16, 0.77, 0.018, mats.cream);
        cylM(scene, X(1431), y + 0.57, Z(zc - 22), 0.012, 0.35, mats.brass, 12);
      }

      // кровать: изголовье у шкафа, изножье к окнам
      // мягкое изголовье
      R(1176, 580, 260, 18, 0.78, y + 0.06, 0.07, mats.woodLight);
      // каркас и матрас
      R(1174, 710, 242, 252, 0.20, y, 0.055, mats.woodLight);
      R(1174, 707, 230, 238, 0.26, y + 0.19, 0.085, mats.cream);
      // одеяло
      R(1174, 764, 230, 124, 0.085, y + 0.445, 0.075, mats.sofaLight);
      R(1174, 815, 230, 26, 0.095, y + 0.45, 0.055, mats.towel);
      // подушки
      var pL = rboxM(scene, X(1122), y + 0.47, Z(636), 0.82, 0.14, 0.42, 0.07, mats.cream); pL.rotation.x = -0.12;
      var pR = rboxM(scene, X(1226), y + 0.47, Z(636), 0.82, 0.14, 0.42, 0.07, mats.cream); pR.rotation.x = -0.12;
      rboxM(scene, X(1174), y + 0.57, Z(662), 0.58, 0.12, 0.29, 0.065, mats.olive);
      rboxM(scene, X(1174), y + 0.585, Z(688), 0.43, 0.10, 0.22, 0.06, mats.rust);

      // прикроватные тумбы и лампы
      [1008, 1340].forEach(function (px) {
        R(px, 607, 58, 58, 0.47, y, 0.035, mats.oak);
        rboxM(scene, X(px), y + 0.47, Z(607), 0.50, 0.035, 0.50, 0.02, mats.stone);
        cylM(scene, X(px), y + 0.50, Z(607), 0.07, 0.03, mats.brass, 20);
        cylM(scene, X(px), y + 0.53, Z(607), 0.012, 0.20, mats.brass, 12);
        var lampMat = new THREE.MeshStandardMaterial({ color: 0xf0e0c1, roughness: 0.64, metalness: 0, emissive: 0xd2ae72, emissiveIntensity: 0.55 });
        cylM(scene, X(px), y + 0.67, Z(607), 0.105, 0.17, lampMat, 28, 0.07, false);
        cylM(scene, X(px), y + 0.505, Z(607), 0.075, 0.025, mats.oakDark, 20, 0.06);
      });

      // письменный стол/консоль у левой стены спальни
      R(825, 812, 63, 188, 0.045, Y0 + 0.70, 0.025, mats.oak);
      boxM(scene, X(825), Y0 + 0.68, Z(760), 0.36, 0.04, 0.035, mats.oakDark);
      boxM(scene, X(825), Y0 + 0.68, Z(862), 0.36, 0.04, 0.035, mats.oak);
      // ноутбук/ежедневник и кружка на столе
      rboxM(scene, X(823), Y0 + 0.745, Z(762), 0.30, 0.022, 0.21, 0.014, mats.graphite);
      rboxM(scene, X(823), Y0 + 0.747, Z(862), 0.31, 0.028, 0.21, 0.012, mats.cream);
      rboxM(scene, X(828), Y0 + 0.775, Z(862), 0.27, 0.02, 0.18, 0.012, mats.rust);
      cylM(scene, X(819), Y0 + 0.745, Z(810), 0.045, 0.075, mats.ceramic, 18);
      // стул к столу, лицом к левой стене
      placeChair(886, 800, -Math.PI * 0.5, mats.cream, mats.oakDark, 1.0);
    })();

    // ---------- санузел ----------
    (function addBath() {
      var y = Y0 + 0.03;
      // тумба с раковиной у северной стены
      R(791, 76, 150, 72, 0.80, y, 0.03, mats.oak);
      R(791, 76, 158, 79, 0.045, y + 0.80, 0.02, mats.stone);
      // овальная раковина
      var basin = cylM(scene, X(790), y + 0.845, Z(74), 0.27, 0.065, mats.ceramic, 32);
      basin.scale.z = 0.72;
      cylM(scene, X(790), y + 0.90, Z(72), 0.19, 0.015, material(0xbfc9c7, 0.24, 0.35), 32).scale.z = 0.70;
      cylM(scene, X(790), y + 0.85, Z(45), 0.016, 0.24, mats.metal, 12);
      var stream = cylM(scene, X(790), y + 1.075, Z(51), 0.014, 0.21, mats.metal, 12);
      stream.rotation.x = Math.PI / 2;
      // зеркало на северной стене
      var mirror = new THREE.Mesh(new THREE.CircleGeometry(0.28, 36), material(0xbfcdd0, 0.16, 0.78));
      mirror.position.set(X(790), 1.16, Z(39)); scene.add(mirror);
      var frame = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.018, 8, 44), mats.brass);
      frame.position.set(X(790), 1.16, Z(38.5)); scene.add(frame);
      // зеркальная подсветка (декоративный тёплый контур сзади)
      var halo = new THREE.Mesh(new THREE.CircleGeometry(0.31, 36), new THREE.MeshBasicMaterial({ color: 0xffe6b6, transparent: true, opacity: 0.14 }));
      halo.position.set(X(790), 1.16, Z(39.8)); scene.add(halo);

      // стиральная машина слева от раковины
      R(663, 82, 57, 62, 0.86, y, 0.045, mats.ceramic);
      var door = new THREE.Mesh(new THREE.CircleGeometry(0.18, 30), material(0x41575b, 0.16, 0.35));
      door.position.set(X(663), y + 0.44, Z(114.4)); scene.add(door);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.018, 8, 34), mats.graphite);
      ring.position.set(X(663), y + 0.44, Z(114.8)); scene.add(ring);
      rboxM(scene, X(663), y + 0.74, Z(114), 0.39, 0.045, 0.018, 0.01, mats.graphite);
      // дозатор
      rboxM(scene, X(663), y + 0.56, Z(114.3), 0.18, 0.055, 0.022, 0.02, mats.metal);

      // душ: поддон, стеклянные перегородки, лейка
      R(972, 97, 130, 106, 0.065, y, 0.025, mats.ceramic);
      var glassShower = new THREE.MeshPhongMaterial({ color: 0xb9dce1, transparent: true, opacity: 0.18, shininess: 80, specular: 0xffffff, side: THREE.DoubleSide, depthWrite: false });
      var fp = P(972, 151);
      var front = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.08, 0.012), glassShower);
      front.position.set(fp.x, y + 0.64, fp.z); scene.add(front);
      var sp = P(907, 97);
      var side = new THREE.Mesh(new THREE.BoxGeometry(0.012, 1.08, 0.86), glassShower);
      side.position.set(sp.x, y + 0.64, sp.z); scene.add(side);
      // хромированные стойки и верхняя направляющая
      [907, 1036].forEach(function (px) { var p = P(px, 151.5); boxM(scene, p.x, y + 0.07, p.z, 0.035, 1.16, 0.045, mats.graphite); });
      boxM(scene, X(971.5), y + 1.22, Z(151.5), 1.08, 0.035, 0.045, mats.graphite);
      boxM(scene, X(907), y + 1.22, Z(97), 0.045, 0.035, 0.88, mats.graphite);
      cylM(scene, X(1025), y + 0.72, Z(54), 0.016, 0.64, mats.metal, 14);
      var arm = cylM(scene, X(995), y + 1.31, Z(54), 0.016, 0.22, mats.metal, 14); arm.rotation.z = Math.PI / 2;
      var head = cylM(scene, X(985), y + 1.285, Z(54), 0.095, 0.028, mats.metal, 28); head.rotation.x = 0.24;
      cylM(scene, X(1004), y + 0.76, Z(61), 0.032, 0.16, mats.brass, 18);

      // унитаз у правой стены
      rboxM(scene, X(1034), y, Z(270), 0.22, 0.76, 0.46, 0.05, mats.ceramic);
      cylM(scene, X(996), y + 0.025, Z(270), 0.185, 0.39, mats.ceramic, 28).scale.z = 0.82;
      cylM(scene, X(996), y + 0.405, Z(270), 0.19, 0.038, mats.cream, 28).scale.z = 0.82;
      rboxM(scene, X(1034), y + 0.76, Z(270), 0.18, 0.025, 0.29, 0.015, mats.stone);
      // маленькая корзина/коврик у мойки — тёплый акцент
      R(770, 250, 75, 38, 0.018, y + 0.006, 0.03, mats.towel);
    })();

    // ---------- террасы, ограждения и зелень ----------
    function addRailing(x1, x2, z, alongX) {
      var p1 = P(x1, z), p2 = P(x2, z);
      var len = Math.abs(p2.x - p1.x);
      var cx = (p1.x + p2.x) / 2, cz = p1.z;
      var topY = Y0 + 1.0;
      var rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.045), mats.graphite);
      rail.position.set(cx, topY, cz); rail.castShadow = true; scene.add(rail);
      var glass = new THREE.Mesh(new THREE.BoxGeometry(len - 0.05, 0.82, 0.015), new THREE.MeshPhongMaterial({ color: 0xb7d9df, transparent: true, opacity: 0.17, shininess: 90, specular: 0xffffff, side: THREE.DoubleSide, depthWrite: false }));
      glass.position.set(cx, Y0 + 0.49, cz); scene.add(glass);
      var posts = Math.max(2, Math.round(len / 1.45) + 1);
      for (var i = 0; i < posts; i++) {
        var pxw = p1.x + (p2.x - p1.x) * i / (posts - 1);
        boxM(scene, pxw, Y0, cz, 0.035, 1.04, 0.055, mats.graphite);
      }
    }
    function addSideRailing(z1, z2, x) {
      var p1 = P(x, z1), p2 = P(x, z2);
      var len = Math.abs(p2.z - p1.z);
      var topY = Y0 + 1.0;
      var rail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, len), mats.graphite);
      rail.position.set(p1.x, topY, (p1.z + p2.z) / 2); rail.castShadow = true; scene.add(rail);
      var glass = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.82, len - 0.05), new THREE.MeshPhongMaterial({ color: 0xb7d9df, transparent: true, opacity: 0.17, shininess: 90, specular: 0xffffff, side: THREE.DoubleSide, depthWrite: false }));
      glass.position.set(p1.x, Y0 + 0.49, (p1.z + p2.z) / 2); scene.add(glass);
      var posts = Math.max(2, Math.round(len / 1.2) + 1);
      for (var i = 0; i < posts; i++) boxM(scene, p1.x, Y0, p1.z + (p2.z - p1.z) * i / (posts - 1), 0.055, 1.04, 0.035, mats.graphite);
    }
    // левая терраса 2,0 м²
    addRailing(58, 350, 1200, true);
    // правая терраса 5,4 м²
    addRailing(818, 1570, 1200, true);
    addSideRailing(1100, 1200, 818);
    addSideRailing(1100, 1200, 1570);

    // простые растения в кадках (не из плана — оживляют террасы и не претендуют на точность)
    function plant(px, py, scale) {
      var p = P(px, py), y = Y0 + 0.02, sc = scale || 1;
      cylM(scene, p.x, y, p.z, 0.17 * sc, 0.30 * sc, mats.ceramic, 24, 0.21 * sc);
      cylM(scene, p.x, y + 0.22 * sc, p.z, 0.035 * sc, 0.46 * sc, mats.darkWood, 10);
      var leafMat = mats.green;
      for (var i = 0; i < 5; i++) {
        var ang = i * 1.26, rr = (0.1 + (i % 3) * 0.04) * sc;
        var leaf = new THREE.Mesh(new THREE.SphereGeometry(0.17 * sc, 12, 8), leafMat);
        leaf.scale.set(1.05, 0.62, 0.78);
        leaf.position.set(p.x + Math.cos(ang) * rr, y + (0.62 + (i % 2) * 0.14) * sc, p.z + Math.sin(ang) * rr);
        leaf.rotation.y = ang; leaf.castShadow = true; scene.add(leaf);
      }
    }
    plant(104, 1152, 0.78);
    plant(1518, 1142, 0.92);
    plant(866, 1150, 0.68);

    // ---------- маркеры окон: HTML-кнопки поверх WebGL ----------
    D.windows.forEach(function (w) {
      var tag = document.createElement('button');
      tag.type = 'button'; tag.className = 'apt3d-window-tag is-off'; tag.dataset.window = w.id;
      tag.setAttribute('aria-pressed', 'false'); tag.setAttribute('aria-controls', 'apt3dViews');
      tag.setAttribute('aria-label', w.title + '. Показать фотографии вида из окна.');
      var sp = document.createElement('span'); sp.textContent = w.title; tag.appendChild(sp);
      tag.addEventListener('click', function () { selectWindow(w.id, true); });
      tag.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') { hoveredWindow = w.id; refreshWindowStyles(); } });
      tag.addEventListener('pointerleave', function () { if (hoveredWindow === w.id) { hoveredWindow = null; refreshWindowStyles(); } });
      viewport.appendChild(tag);
      windows[w.id].tag = tag;
    });

    var activeWindow = 'living', hoveredWindow = null;
    function updateWindowVisual(id, state) {
      var win = windows[id]; if (!win) return;
      if (state === 'selected') {
        win.frameMat.color.setHex(0xb58a4c); win.frameMat.emissive.setHex(0x5b3a17); win.frameMat.emissiveIntensity = 0.42;
        win.glassMat.opacity = 0.34; win.glassMat.color.setHex(0xc6e8e8);
      } else if (state === 'hover') {
        win.frameMat.color.setHex(0x3d7974); win.frameMat.emissive.setHex(0x1b4a46); win.frameMat.emissiveIntensity = 0.28;
        win.glassMat.opacity = 0.32; win.glassMat.color.setHex(0xc3e4e8);
      } else {
        win.frameMat.color.setHex(frameBaseColor); win.frameMat.emissive.setHex(0x000000); win.frameMat.emissiveIntensity = 0;
        win.glassMat.opacity = 0.26; win.glassMat.color.setHex(0xbfe1e7);
      }
    }
    function refreshWindowStyles() {
      Object.keys(windows).forEach(function (id) {
        updateWindowVisual(id, id === activeWindow ? 'selected' : (id === hoveredWindow ? 'hover' : 'normal'));
        windows[id].tag.setAttribute('aria-pressed', String(id === activeWindow));
      });
    }

    function updateGallery() {
      var w = windows[activeWindow] && windows[activeWindow].data; if (!w) return;
      titleEl.textContent = w.title;
      subEl.textContent = w.sub || '';
      photosEl.innerHTML = '';
      (D.views[activeWindow] || []).forEach(function (photo, i) {
        var fig = document.createElement('figure'); fig.className = 'apt3d-photo';
        var imgWrap = document.createElement('div'); imgWrap.className = 'apt3d-photo__img';
        var img = document.createElement('img');
        img.src = photo.src; img.alt = photo.title + '. ' + photo.label + '. ' + photo.note + '.'; img.loading = (i === 0 ? 'eager' : 'lazy'); img.decoding = 'async';
        img.style.objectPosition = photo.pos || 'center center';
        imgWrap.appendChild(img); fig.appendChild(imgWrap);
        var cap = document.createElement('figcaption');
        var lab = document.createElement('span'); lab.className = 'apt3d-photo__label'; lab.textContent = photo.label + ' · ' + photo.note; cap.appendChild(lab);
        var strong = document.createElement('strong'); strong.textContent = photo.title; cap.appendChild(strong);
        fig.appendChild(cap); photosEl.appendChild(fig);
      });
      if (D.viewsNote && loader) { /* заметка хранится в разметке */ }
    }
    function selectWindow(id, fromClick) {
      if (!windows[id]) return;
      activeWindow = id; hoveredWindow = null;
      refreshWindowStyles(); updateGallery();
      if (fromClick && viewsEl && viewsEl.scrollIntoView) {
        var r = viewsEl.getBoundingClientRect();
        if (r.bottom > window.innerHeight + 20 || r.top < 70) {
          try { viewsEl.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' }); } catch (e) { viewsEl.scrollIntoView(); }
        }
      }
    }
    refreshWindowStyles(); updateGallery();

    // ---------- подписи-маркеры и компас ----------
    var dial = document.getElementById('apt3dDial');
    var tmpV = new THREE.Vector3();
    var northDir = new THREE.Vector3(1, 0, -1).normalize(); // север по компасу плана — вправо-вверх
    function updateOverlays() {
      var rect = viewport.getBoundingClientRect(); if (!rect.width || !rect.height) return;
      var small = rect.width < 580;
      var lifts = small ? { living: 8, bay: 12, balcony: 36, bedroom: 12 } : { living: 0, bay: 5, balcony: 0, bedroom: 3 };
      Object.keys(windows).forEach(function (id) {
        var win = windows[id], tag = win.tag; if (!tag) return;
        tmpV.copy(win.anchor).project(camera);
        var sx = (tmpV.x * 0.5 + 0.5) * rect.width, sy = (-tmpV.y * 0.5 + 0.5) * rect.height;
        var hidden = tmpV.z > 1 || sx < -20 || sx > rect.width + 20 || sy < -10 || sy > rect.height + 20;
        tag.classList.toggle('is-off', hidden);
        tag.style.left = sx.toFixed(1) + 'px'; tag.style.top = (sy - (lifts[id] || 0)).toFixed(1) + 'px';
        var sp = tag.firstChild;
        if (sp) sp.textContent = small ? win.short : win.data.title;
      });
      if (dial) {
        var p0 = tmpV.copy(controls.target).project(camera).clone();
        var pn = new THREE.Vector3().copy(controls.target).addScaledVector(northDir, 1.3).project(camera);
        var dx = pn.x - p0.x, dyUp = pn.y - p0.y;
        var ang = Math.atan2(dx, dyUp);
        dial.style.transform = 'rotate(' + ang.toFixed(4) + 'rad)';
      }
    }

    // ---------- рендер по требованию ----------
    var raf = 0, initialized = false;
    function renderNow() {
      raf = 0;
      if (!viewport.offsetParent || viewport.clientWidth < 2 || viewport.clientHeight < 2) return;
      resize(true);
      controls.update();
      renderer.render(scene, camera);
      updateOverlays();
      if (!initialized) { initialized = true; root.classList.add('is-ready'); }
    }
    function requestRender() {
      if (raf) return;
      raf = requestAnimationFrame(renderNow);
    }
    var lastW = 0, lastH = 0;
    function resize(force) {
      var w = viewport.clientWidth, h = viewport.clientHeight;
      if (w < 2 || h < 2) return;
      if (!force && w === lastW && h === lastH) return;
      lastW = w; lastH = h;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      if (!initialized) { fitHome(camera.aspect); camera.position.copy(homePos); controls.target.copy(HOME_TARGET); controls.update(); }
    }
    function fitHome(aspect) {
      // На узких экранах отодвигаем камеру, чтобы модель целиком помещалась по ширине.
      var f = Math.max(1, Math.min(1.55, 1.40 / Math.max(0.55, aspect)));
      homePos.copy(HOME_POS).sub(HOME_TARGET).multiplyScalar(f).add(HOME_TARGET);
    }
    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', function () { viewport.classList.add('is-dragging'); });
    controls.addEventListener('end', function () { viewport.classList.remove('is-dragging'); });
    if (window.ResizeObserver) new ResizeObserver(function () { lastW = 0; requestRender(); }).observe(viewport);
    window.addEventListener('resize', function () { lastW = 0; requestRender(); });
    document.querySelectorAll('.media-tab').forEach(function (tab) {
      tab.addEventListener('click', function () { setTimeout(function () { lastW = 0; requestRender(); }, 20); });
    });
    requestAnimationFrame(function () { requestRender(); });

    // ---------- кнопки управления и клавиатура ----------
    function zoomBy(f) {
      var off = camera.position.clone().sub(controls.target);
      var len = off.length(), next = Math.max(controls.minDistance, Math.min(controls.maxDistance, len * f));
      off.setLength(next); camera.position.copy(controls.target).add(off); controls.update(); requestRender();
    }
    var tween = 0;
    function animateTo(pos, target) {
      if (tween) cancelAnimationFrame(tween);
      if (reduceMotion) { camera.position.copy(pos); controls.target.copy(target); controls.update(); requestRender(); return; }
      var p0 = camera.position.clone(), t0 = controls.target.clone(), start = performance.now(), dur = 620;
      function step(now) {
        var k = Math.min(1, (now - start) / dur); var e = 1 - Math.pow(1 - k, 3);
        camera.position.lerpVectors(p0, pos, e); controls.target.lerpVectors(t0, target, e); controls.update(); renderer.render(scene, camera); updateOverlays();
        if (k < 1) tween = requestAnimationFrame(step); else { tween = 0; requestRender(); }
      }
      tween = requestAnimationFrame(step);
    }
    function resetView() { hoveredWindow = null; refreshWindowStyles(); animateTo(homePos.clone(), HOME_TARGET.clone()); }
    var zoomBtns = viewport.querySelectorAll('[data-apt3d-zoom]');
    zoomBtns.forEach(function (b) { b.addEventListener('click', function () { zoomBy(Number(b.getAttribute('data-apt3d-zoom'))); }); });
    var resetBtn = viewport.querySelector('[data-apt3d-reset]');
    if (resetBtn) resetBtn.addEventListener('click', resetView);
    canvas.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'ArrowRight') {
        var off = camera.position.clone().sub(controls.target);
        off.applyAxisAngle(new THREE.Vector3(0, 1, 0), (k === 'ArrowLeft' ? -1 : 1) * 0.12);
        camera.position.copy(controls.target).add(off); controls.update(); requestRender(); e.preventDefault();
      } else if (k === '+' || k === '=') { zoomBy(0.84); e.preventDefault(); }
      else if (k === '-' || k === '_') { zoomBy(1.18); e.preventDefault(); }
      else if (k === 'Home') { resetView(); e.preventDefault(); }
    });

    // ---------- клик по самому окну в 3D (raycast) ----------
    var raycaster = new THREE.Raycaster();
    var ndc = new THREE.Vector2();
    var downPoint = null;
    function pickWindow(e) {
      var rect = canvas.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      var hits = raycaster.intersectObjects(hitMeshes, false);
      return hits.length ? hits[0].object.userData.windowId : null;
    }
    canvas.addEventListener('pointerdown', function (e) { downPoint = { x: e.clientX, y: e.clientY }; });
    canvas.addEventListener('pointerup', function (e) {
      if (!downPoint) return;
      var dist = Math.hypot(e.clientX - downPoint.x, e.clientY - downPoint.y); downPoint = null;
      if (dist > 7) return;
      var id = pickWindow(e); if (id) selectWindow(id, true);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      if (e.buttons) { if (hoveredWindow !== null) { hoveredWindow = null; refreshWindowStyles(); } return; }
      var id = pickWindow(e);
      if (id !== hoveredWindow) { hoveredWindow = id; refreshWindowStyles(); }
    });
    canvas.addEventListener('pointerleave', function () { if (hoveredWindow !== null) { hoveredWindow = null; refreshWindowStyles(); } });

    // Небольшой публичный дескриптор для отладки/автотестов этого прототипа.
    window.APT15_3D_VIEW = { camera: camera, controls: controls, windows: windows, selectWindow: selectWindow, home: { position: HOME_POS, target: HOME_TARGET } };

    // Первый рендер: если вкладка «3D-план» уже открыта, кадр появится сразу.
    lastW = 0; requestRender();
  }
})();
