/* Upgrades the #mech3d bay from the static voxel SVG to a slowly rotating, low-res
   (pixelated) 3D render of the same original walker. If three.js or WebGL is
   unavailable, the SVG fallback is left in place. No third-party assets. */
(function () {
  var el = document.getElementById('mech3d');
  if (!el) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  function load(cb) {
    if (window.THREE) return cb();
    var s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
    s.onload = cb; s.onerror = function () {};
    document.head.appendChild(s);
  }

  function init() {
    try {
      var THREE = window.THREE, W = el.clientWidth || 260, H = 250;
      var renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false });
      // low internal resolution, stretched with crisp pixels => "pixelated render"
      renderer.setPixelRatio(1);
      renderer.setSize(Math.max(130, Math.round(W * 0.5)), Math.round(H * 0.5), false);
      var cv = renderer.domElement;
      cv.style.width = '100%'; cv.style.height = H + 'px'; cv.style.display = 'block';
      cv.style.imageRendering = 'pixelated';

      var scene = new THREE.Scene();
      var cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 100);
      cam.position.set(6.5, 5, 9); cam.lookAt(0, 2.4, 0);
      scene.add(new THREE.AmbientLight(0x3c4c63, 1.15));
      var dir = new THREE.DirectionalLight(0xcfe8ff, 1.15); dir.position.set(-5, 9, 7); scene.add(dir);

      var g = new THREE.Group();
      function box(w, h, d, color, x, y, z) {
        var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: color }));
        m.position.set(x, y, z); g.add(m); return m;
      }
      var hull = 0x2f6aa0, dark = 0x1d3c5e, foot = 0x13293f, pod = 0x3a79a8, glow = 0x64d6ff, warn = 0xff5a3c;
      box(1.15, 0.5, 1.5, foot, -0.9, 0.25, 0); box(1.15, 0.5, 1.5, foot, 0.9, 0.25, 0);
      box(0.9, 1.7, 0.9, dark, -0.9, 1.35, 0); box(0.9, 1.7, 0.9, dark, 0.9, 1.35, 0);
      box(2.9, 1.9, 1.7, hull, 0, 3.15, 0);
      box(1.5, 0.95, 0.35, glow, 0, 3.35, 0.95);
      box(1.05, 0.85, 1.05, dark, 0, 4.5, 0);
      box(0.22, 0.6, 0.22, warn, 0, 5.25, 0);
      box(0.95, 1.1, 1.7, pod, -2.0, 3.5, 0); box(0.95, 1.1, 1.7, pod, 2.0, 3.5, 0);
      box(0.32, 0.32, 1.3, dark, -2.0, 3.5, 1.3); box(0.32, 0.32, 1.3, dark, 2.0, 3.5, 1.3);
      scene.add(g);

      el.innerHTML = ''; el.appendChild(cv);
      var start = Date.now();
      (function loop() {
        var t = (Date.now() - start) / 1000;
        g.rotation.y = t * 0.5;
        g.position.y = Math.sin(t * 1.5) * 0.08;
        renderer.render(scene, cam);
        requestAnimationFrame(loop);
      })();
    } catch (e) { /* keep the SVG fallback */ }
  }

  load(function () { if (window.THREE) init(); });
})();
