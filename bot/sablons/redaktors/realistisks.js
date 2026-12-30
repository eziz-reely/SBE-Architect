  // ---- Reālistiskais 3D skats: PBR materiāli, debess gaisma, mīkstas ēnas un zāle. Tehnisko 3D skatu (viz3d.js) nemaina. ----
  // Princips: katrs kadrs ir viens paraugs (saule un viens debess virziens ar ēnu, kameras un objektīva nobīde); paraugus vidējo,
  // tāpēc ēnas stūros un zem pārkarēm, mīkstās malas un dziļuma asums rodas paši. Visas tekstūras ir ģenerētas (bez svešiem attēliem).
  const MMREAL = (function () {
    const GROUND = -301;
    const LIGHT = {
      diena: { n: "Diena", sun: [1, .93, .82], si: 2.7, el: 36, off: -40, zen: [.17, .36, .74], hor: [.66, .79, .93], sky: 1, cloud: .7, exp: .7, soft: 1.2, warm: 0 },
      vakars: { n: "Vakars", sun: [1, .72, .45], si: 2.5, el: 13, off: -48, zen: [.2, .33, .62], hor: [1, .74, .52], sky: 1, cloud: .6, exp: .8, soft: 1.6, warm: .3 },
      makoni: { n: "Apmācies", sun: [1, .97, .93], si: .5, el: 48, off: -35, zen: [.6, .66, .73], hor: [.84, .87, .9], sky: 1.25, cloud: 1, exp: .72, soft: 9, warm: 0 },
    };
    const S = { ready: false, n: 0, timer: 0, light: "diena", busy: false, on: null, nView: 96, nSave: 160 };
    const uIbl = { value: 1 };
    const rnd = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const lin = c => new THREE.Color(c).convertSRGBToLinear();
    const cv = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
    const texOf = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; if (srgb) t.encoding = THREE.sRGBEncoding; return t; };

    // ---------- tekstūras ----------
    // dēļi: across = ass šķērsām dēļiem; atgriež krāsas un normāļu karti. strong = redzama koka šķiedra (dabīgs koks), citādi krāsots dēlis
    const cache = {};
    function boards(o) {
      const key = JSON.stringify(o); if (cache[key]) return cache[key];
      const A = 1024, B = 1024, n = o.n, H = new Float32Array(A * B), C = new Float32Array(A * B), R = rnd(o.seed || 7), bw = A / n, gap = o.gap / o.mod * bw;
      for (let k = 0; k < n; k++) {
        const x0 = Math.round(k * bw), x1 = Math.round((k + 1) * bw), tone = 1 + (R() - .5) * o.vary, w = x1 - x0, ph = R() * 6.28, amp = 2 + R() * 5, fr = 1 + Math.floor(R() * 2);
        const g1 = new Float32Array(w + 40), g2 = new Float32Array(w + 40); let q = 0; for (let i = 0; i < w + 40; i++) { q = q * .72 + (R() - .5); g1[i] = q; g2[i] = R() - .5; }
        const knots = []; if (R() < o.knots) knots.push([R() * w * .6 + w * .2, R() * B, 3 + R() * 4]);
        for (let y = 0; y < B; y++) {
          const wob = Math.sin(y / B * 6.283 * fr + ph) * amp, lo = 1 + .016 * Math.sin(y / B * 6.283 * 3 + ph * 2) + .012 * Math.sin(y / B * 6.283 * 7 + k);
          for (let x = x0; x < x1; x++) {
            const u = x - x0, gi = Math.max(0, Math.min(w + 38, u + 18 + wob)), i0 = Math.floor(gi), f = gi - i0, gr = g1[i0] * (1 - f) + g1[i0 + 1] * f + .5 * g2[i0];
            let c = tone * lo * (1 + gr * o.grain), h = .5 + gr * .05 * o.relief;
            knots.forEach(t => { const dx = u - t[0], dy = Math.min(Math.abs(y - t[1]), B - Math.abs(y - t[1])) * .6, d = Math.hypot(dx, dy) / t[2]; if (d < 2.2) c *= 1 - .45 * Math.exp(-d * d) * o.knotK; });
            const e = Math.min(u, w - 1 - u + gap);
            if (u < gap) { c *= .16; h = -1.4; } else { const d = Math.min(u - gap, w - 1 - u); if (d < 4) { h -= (4 - d) * .13; c *= .86 + d * .035; } }
            C[y * A + x] = c; H[y * A + x] = h;
          }
        }
      }
      const cc = cv(A, B), nc = cv(A, B), ci = cc.getContext("2d").createImageData(A, B), ni = nc.getContext("2d").createImageData(A, B);
      const at = (a, x, y) => a[((y + B) % B) * A + (x + A) % A];
      for (let y = 0; y < B; y++) for (let x = 0; x < A; x++) {
        const sx = o.h ? y : x, sy = o.h ? x : y, i = (y * A + x) * 4, c = at(C, sx, sy), v = Math.pow(Math.max(0, Math.min(1, c * .72)), 1 / 2.2) * 255;
        ci.data[i] = ci.data[i + 1] = ci.data[i + 2] = v; ci.data[i + 3] = 255;
        const da = (at(H, sx - 1, sy) - at(H, sx + 1, sy)) * .9, db = (at(H, sx, sy - 1) - at(H, sx, sy + 1)) * .9, nx = o.h ? db : da, ny = -(o.h ? da : db), l = Math.hypot(nx, ny, 1);
        ni.data[i] = (nx / l * .5 + .5) * 255; ni.data[i + 1] = (ny / l * .5 + .5) * 255; ni.data[i + 2] = (1 / l * .5 + .5) * 255; ni.data[i + 3] = 255;
      }
      cc.getContext("2d").putImageData(ci, 0, 0); nc.getContext("2d").putImageData(ni, 0, 0);
      const r = { map: texOf(cc, true), nor: texOf(nc) }, along = 3200, ac = o.mod * n;
      [r.map, r.nor].forEach(t => t.repeat.set(o.h ? 1 / along : 1 / ac, o.h ? 1 / ac : 1 / along));
      return cache[key] = r;
    }
    // valcprofila jumts: stāvfalces ik 500 mm un knapi manāms loksnes vilnis
    function seams() {
      if (cache.seam) return cache.seam;
      const W = 1024, H = 64, h = new Float32Array(W), c = cv(W, H), x = c.getContext("2d"), m = cv(W, H), y = m.getContext("2d"), im = x.createImageData(W, H), cm = y.createImageData(W, H);
      for (let i = 0; i < W; i++) { const mm = i / W * 500, d = Math.min(Math.abs(mm - 14), Math.abs(mm - 514)); h[i] = (d < 7 ? 8 : d < 13 ? 8 * (13 - d) / 6 : 0) + .25 * Math.sin(mm / 500 * 6.283 * 2); }
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const k = (j * W + i) * 4, dx = (h[(i + W - 1) % W] - h[(i + 1) % W]) * .55, l = Math.hypot(dx, 1), mm = i / W * 500, s = Math.abs(mm - 28) < 3 || Math.abs(mm - 1) < 2 ? .72 : 1;
        im.data[k] = (dx / l * .5 + .5) * 255; im.data[k + 1] = 128; im.data[k + 2] = (1 / l * .5 + .5) * 255; im.data[k + 3] = 255;
        cm.data[k] = cm.data[k + 1] = cm.data[k + 2] = 255 * s; cm.data[k + 3] = 255;
      }
      x.putImageData(im, 0, 0); y.putImageData(cm, 0, 0);
      const r = { nor: texOf(c), map: texOf(m, true) }; [r.nor, r.map].forEach(t => t.repeat.set(1 / 500, 1 / 1000));
      return cache.seam = r;
    }
    function groundTex() {
      const W = 512, c = cv(W, W), x = c.getContext("2d"), R = rnd(5); x.fillStyle = "#6f7f45"; x.fillRect(0, 0, W, W);
      const wrap = (px, py, r, f) => { for (const a of [0, W, -W]) for (const b of [0, W, -W]) if (px + a > -r && px + a < W + r && py + b > -r && py + b < W + r) f(px + a, py + b); };
      for (let i = 0; i < 90; i++) { const r = 30 + R() * 80, col = R() < .5 ? "88,102,48" : "134,140,78"; wrap(R() * W, R() * W, r, (a, b) => { const g = x.createRadialGradient(a, b, 0, a, b, r); g.addColorStop(0, `rgba(${col},.28)`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(a - r, b - r, 2 * r, 2 * r); }); }
      for (let i = 0; i < 26000; i++) { const g = 60 + R() * 95; x.fillStyle = `rgba(${g * .92 | 0},${g * 1.1 | 0},${g * .52 | 0},.45)`; x.fillRect(R() * W, R() * W, 1, 1 + R() * 3); }
      return texOf(c, true);
    }
    function treeTex(kind, seed) {   // egle vai lapu koks: caurspīdīgs fons
      const W = 512, H = 1024, c = cv(W, H), x = c.getContext("2d"), R = rnd(seed);
      if (kind === "egle") {
        x.fillStyle = "#33291f"; x.fillRect(W / 2 - 8, H * .5, 16, H * .5); const nar = .4 + R() * .1; x.fillStyle = "#18221a"; x.beginPath(); x.moveTo(W / 2, 34); x.lineTo(W / 2 + W * nar * .72, H - 60); x.lineTo(W / 2 - W * nar * .72, H - 60); x.fill();
        for (let y = 16; y < H - 40; y += 4) {
          const t = y / H, w = (Math.pow(t, .85) * .98 + .012) * W * nar * (.86 + .1 * Math.sin(y * .071 + seed) + .07 * Math.sin(y * .19 + seed * 2) + (R() - .5) * .34), n = 14 + t * 60;
          for (let k = 0; k < n; k++) { const s = R() * 2 - 1, d = Math.abs(s), px = W / 2 + s * w, g = 20 + R() * 26 + d * 10 + (s < 0 ? 8 : 0), L = (10 + R() * 18) * Math.min(1, .15 + t * 3), q = y + d * w * .3; x.strokeStyle = `rgb(${g * .72 | 0},${g * .98 | 0},${g * .55 | 0})`; x.lineWidth = 1.6 + R() * 2.6; x.beginPath(); x.moveTo(px, q); x.lineTo(px + (d < .25 ? R() * 2 - 1 : Math.sign(s)) * L * .75, q + L * .5); x.stroke(); }
        }
      } else {   // vainags no lapu kušķiem: tumšie apakšā un dziļumā, gaišie augšā
        const birch = kind === "berzs"; x.lineCap = "round"; x.strokeStyle = birch ? "#c9c4b6" : "#41382d"; x.lineWidth = birch ? 13 : 20; x.beginPath(); x.moveTo(W / 2, H); x.quadraticCurveTo(W / 2 + (R() - .5) * 30, H * .7, W / 2 + (R() - .5) * 20, H * .3); x.stroke();
        const cy = H * .42, rx = W * (birch ? .3 : .37), ry = H * (birch ? .37 : .34), cl = [];
        for (let i = 0; i < 62; i++) { const a = R() * 6.283, q = Math.sqrt(R()) * .86, ty = Math.sin(a) * q; cl.push([W / 2 + Math.cos(a) * q * rx * (1 - .28 * Math.max(0, -ty)), cy + ty * ry, 34 + R() * 38, R()]); }
        cl.forEach(t => { x.lineWidth = 2 + R() * 3; x.beginPath(); x.moveTo(W / 2, Math.min(H * .85, t[1] + 130)); x.lineTo(t[0], t[1]); x.stroke(); });
        cl.sort((p, q) => p[3] - q[3]).forEach((t, k) => { for (let i = 0; i < 210; i++) { const a = R() * 6.283, q = Math.sqrt(R()), px = t[0] + Math.cos(a) * q * t[2], py = t[1] + Math.sin(a) * q * t[2] * .78, g = 34 + k * .38 - Math.sin(a) * q * 26 - (py - cy) / ry * 12 + R() * 24; x.fillStyle = `rgb(${g * .84 | 0},${g * 1.02 | 0},${g * (birch ? .5 : .4) | 0})`; x.beginPath(); x.ellipse(px, py, 2 + R() * 3.6, 1.6 + R() * 2, R() * 3, 0, 6.3); x.fill(); } });
      }
      x.globalCompositeOperation = "destination-over"; x.fillStyle = "rgba(40,52,28,.02)"; x.fillRect(0, 0, W, H);   // caurspīdīgajām malām tumši zaļš, nevis balts
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
    }

    // ---------- materiāli ----------
    const PROG = "real1";
    function patch(m, glass) {   // apkārtnes difūzo gaismu uzkrāšanas laikā aizstāj debess paraugi ar ēnu; stiklam atspulgs nav atkarīgs no caurspīdības
      m.onBeforeCompile = sh => {
        sh.uniforms.uIbl = uIbl;
        let f = "uniform float uIbl;\n" + sh.fragmentShader.replace("#include <lights_fragment_maps>", THREE.ShaderChunk.lights_fragment_maps.replace("iblIrradiance += getLightProbeIndirectIrradiance( geometry, maxMipLevel );", "iblIrradiance += uIbl * getLightProbeIndirectIrradiance( geometry, maxMipLevel );"));
        if (glass) f = f.replace("gl_FragColor = vec4( outgoingLight, diffuseColor.a );", "vec3 spc = min( reflectedLight.indirectSpecular, vec3( 4. ) ); float ga = clamp( diffuseColor.a + dot( spc, vec3( .3333 ) ) * .25, 0., 1. ); gl_FragColor = vec4( ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) * diffuseColor.a + spc, ga );").replace("#include <premultiplied_alpha_fragment>", "");
        sh.fragmentShader = f;
      };
      m.customProgramCacheKey = () => PROG + (glass ? "g" : "");
      return m;
    }
    function convert(src, inner) {
      const role = (src.userData && src.userData.pbr) || "", c = lin(src.color), hsl = src.color.getHSL({}), o = { color: c, side: src.side, roughness: .72, metalness: 0, envMapIntensity: inner ? .35 : 1 };
      if (src.transparent) {
        const g = patch(new THREE.MeshStandardMaterial({ color: "#0d1412", side: THREE.DoubleSide, roughness: .02, metalness: 0, transparent: true, opacity: inner ? .1 : .16, depthWrite: false, premultipliedAlpha: true, envMapIntensity: inner ? .4 : 2.1 }), true);
        return g;
      }
      const wood = hsl.h > .04 && hsl.h < .14 && hsl.s > .28 && hsl.l > .25;
      if (role === "clad" || role === "cladH") {
        const b = boards({ n: 8, mod: 150, gap: 5, seed: 11, h: role === "cladH", vary: wood ? .34 : .13, grain: wood ? .085 : .03, relief: wood ? .8 : 1, knots: wood ? .7 : .25, knotK: wood ? 1 : .25 });
        c.multiplyScalar(1.36); Object.assign(o, { map: b.map, normalMap: b.nor, normalScale: new THREE.Vector2(.9, .9), roughness: wood ? .7 : .62 });
      } else if (role === "deck" || role === "deckH") {
        const b = boards({ n: 8, mod: 150, gap: 7, seed: 23, h: role === "deckH", vary: .22, grain: .06, relief: 1, knots: .3, knotK: .6 });
        c.multiplyScalar(1.36); Object.assign(o, { map: b.map, normalMap: b.nor, roughness: .68 });
      } else if (role === "roof") {
        const s = seams(); Object.assign(o, { map: s.map, normalMap: s.nor, normalScale: new THREE.Vector2(1, 1), roughness: .45, metalness: .2 });
      } else if (role === "steel") Object.assign(o, { roughness: .28, metalness: .9 });
      else if (role === "sheet") Object.assign(o, { roughness: .4, metalness: .3 });
      else if (role === "paint") Object.assign(o, { roughness: .42 });
      else if (src.map) { src.map.encoding = THREE.sRGBEncoding; o.map = src.map; }
      const m = patch(new THREE.MeshStandardMaterial(o));
      if (src.polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1; }
      return m;
    }

    // ---------- apkārtne ----------
    const SKY = `uniform vec3 zen, hor, sunC, sunD; uniform float cloud, warm, amt;
      float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hs(i), hs(i+vec2(1,0)), f.x), mix(hs(i+vec2(0,1)), hs(i+vec2(1,1)), f.x), f.y); }
      float fb(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 6; i++) { s += a*ns(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return s; }
      vec3 sky(vec3 d){ float y = max(d.y, 0.); vec3 c = mix(hor, zen, 1. - exp(-y*5.5)); float s = max(dot(normalize(d), sunD), 0.);
        c += sunC * (pow(s, 6.) * .12 + pow(s, 60.) * .2) * (1. + warm);
        vec2 p = d.xz / (y + .16) * 1.15; float n = fb(p + fb(p*.7)*.9), k = smoothstep(1. - cloud*.62, 1.12 - cloud*.3, n + .12) * smoothstep(0., .06, y + .02);
        vec3 cc = mix(vec3(.93,.95,.98), sunC*1.05, .35 + .4*warm) * mix(1.12, .82, smoothstep(.55, .95, n));
        c = mix(c, cc, k * .85); return c * amt * 1.35; }`;
    function buildWorld() {
      S.scene = new THREE.Scene();
      S.skyU = { zen: { value: new THREE.Vector3() }, hor: { value: new THREE.Vector3() }, sunC: { value: new THREE.Vector3() }, sunD: { value: new THREE.Vector3(0, 1, 0) }, cloud: { value: 0 }, warm: { value: 0 }, amt: { value: 1 } };
      const skyM = new THREE.ShaderMaterial({ uniforms: S.skyU, side: THREE.BackSide, depthWrite: false, vertexShader: "varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: SKY + "varying vec3 d; void main(){ gl_FragColor = vec4(sky(normalize(d)), 1.);\n#include <encodings_fragment>\n}" });
      S.dome = new THREE.Mesh(new THREE.SphereGeometry(300000, 48, 32), skyM); S.dome.renderOrder = -10; S.dome.frustumCulled = false; S.scene.add(S.dome);
      S.sun = new THREE.DirectionalLight(0xffffff, 1); S.amb = new THREE.DirectionalLight(0xffffff, 0);
      [[S.sun, 4096], [S.amb, 2048]].forEach(([l, z]) => { l.castShadow = true; l.shadow.mapSize.set(z, z); l.shadow.bias = -.0006; l.shadow.normalBias = 14; S.scene.add(l, l.target); });
      S.hemi = new THREE.HemisphereLight(0x000000, 0xffffff, .2); S.fill = new THREE.AmbientLight(0xffffff, .05); S.scene.add(S.hemi, S.fill);
      const gt = groundTex(); gt.repeat.set(1 / 5200, 1 / 5200);
      const pg = new THREE.PlaneGeometry(560000, 560000), uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 560000, uv.getY(i) * 560000);
      S.ground = new THREE.Mesh(pg, patch(new THREE.MeshStandardMaterial({ map: gt, color: new THREE.Color(.62, .72, .55), roughness: 1, envMapIntensity: .6 }))); S.ground.rotation.x = -Math.PI / 2; S.ground.position.y = GROUND; S.ground.receiveShadow = true; S.scene.add(S.ground);
      // koki: mežmala tālumā un daži tuvāki; vienmēr pagriezti pret kameru, rāda tikai tos, kas ir aiz mājas
      const R = rnd(42), tx = [["egle", 3], ["egle", 8], ["lapu", 4], ["berzs", 9], ["berzs", 21], ["lapu", 33]].map(q => treeTex(q[0], q[1])), pl = new THREE.PlaneGeometry(1, 1); pl.translate(0, .5, 0);
      S.trees = new THREE.Group(); S.treeM = [];
      const layer = (cnt, r0, r1, h0, h1, haze) => { const ms = tx.map(t => { const m = new THREE.MeshBasicMaterial({ map: t, alphaTest: .42, side: THREE.DoubleSide }); m.userData.haze = haze; S.treeM.push(m); return m; });
        for (let i = 0; i < cnt; i++) { const a = (i + R() * .9) / cnt * 6.2832, r = r0 + R() * (r1 - r0), k = Math.floor(R() * tx.length), h = (h0 + R() * (h1 - h0)) * (k < 2 ? 1.12 : .92), t = new THREE.Mesh(pl, ms[k]); t.scale.set(h * (k < 2 ? .5 : .62) * (R() < .5 ? -1 : 1), h, 1); t.position.set(Math.sin(a) * r, GROUND - 200, Math.cos(a) * r); S.trees.add(t); } };
      layer(420, 150000, 190000, 12000, 18000, .3); layer(300, 118000, 145000, 9000, 15500, .18); layer(18, 62000, 95000, 7500, 12000, .05);
      { const m = new THREE.MeshBasicMaterial({ color: "#fff", side: THREE.DoubleSide }); m.userData.haze = .3; m.userData.k = [.05, .075, .035]; S.treeM.push(m); const b = new THREE.Mesh(new THREE.CylinderGeometry(192000, 192000, 5200, 64, 1, true), m); b.position.y = GROUND + 1500; b.userData.band = true; S.trees.add(b); }   // pamežs: starp stumbriem nespīd debess
      S.scene.add(S.trees);
      // uzkrāšana un gala attēls
      S.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); S.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); S.quadScene = new THREE.Scene(); S.quadScene.add(S.quad); S.quad.frustumCulled = false;
      const vs = "varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }", raw = { depthTest: false, depthWrite: false };
      S.mix = new THREE.ShaderMaterial(Object.assign({ uniforms: { a: { value: null }, b: { value: null }, k: { value: 1 } }, vertexShader: vs, fragmentShader: "uniform sampler2D a, b; uniform float k; varying vec2 u; void main(){ vec3 c = min(max(texture2D(b, u).rgb, vec3(0.)), vec3(12.)); gl_FragColor = vec4(k >= 1. ? c : mix(texture2D(a, u).rgb, c, k), 1.); }" }, raw));
      S.out = new THREE.ShaderMaterial(Object.assign({ uniforms: { a: { value: null }, e: { value: 1 } }, vertexShader: vs, fragmentShader: `uniform sampler2D a; uniform float e; varying vec2 u;
        vec3 fit(vec3 v){ vec3 p = v*(v + .0245786) - .000090537, q = v*(.983729*v + .4329510) + .238081; return p/q; }
        void main(){ vec3 c = texture2D(a, u).rgb; vec2 q = u - .5; c *= e * (1. - dot(q, q) * .32) / .62;
          c = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777) * c; c = fit(c); c = clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * c, 0., 1.);
          c = mix(c*12.92, 1.055*pow(c, vec3(1./2.4)) - .055, step(.0031308, c)); c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.; gl_FragColor = vec4(c, 1.); }` }, raw));
      S.ready = true;
    }
    function applyLight(r, az) {   // saules virziens seko kameras skatam: galvenā fasāde vienmēr izgaismota no sāniem
      const L = LIGHT[S.light], a = (az + L.off) * Math.PI / 180, e = L.el * Math.PI / 180; S.sunDir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
      const key = S.light + "|" + Math.round(az / 15); if (key === S.envKey) return; S.envKey = key;
      S.skyU.zen.value.fromArray(L.zen); S.skyU.hor.value.fromArray(L.hor); S.skyU.sunC.value.fromArray(L.sun); S.skyU.sunD.value.copy(S.sunDir); S.skyU.cloud.value = L.cloud; S.skyU.warm.value = L.warm; S.skyU.amt.value = L.sky;
      S.sun.color.setRGB(...L.sun); S.sun.intensity = L.si; S.out.uniforms.e.value = L.exp;
      const lum = (L.si * Math.sin(e) + L.sky * .8), hz = new THREE.Color(L.hor[0], L.hor[1], L.hor[2]).multiplyScalar(L.sky);
      S.hemi.groundColor.setRGB(.13 * lum, .13 * lum, .1 * lum); S.hemi.intensity = 1; S.fill.color.setRGB(...L.hor); S.fill.intensity = .07 * L.sky;
      S.treeM.forEach(m => { const q = m.userData.k || [1, 1, 1], f = lum * .62 * (1 - m.userData.haze); m.color.setRGB(...[0, 1, 2].map(j => f * q[j] * (.6 + .4 * L.sun[j]))); m.userData.hz.value.copy(hz).multiplyScalar(m.userData.haze); });
      // atspulgu vide: tās pašas debesis, pļava un mežmala
      const es = new THREE.Scene(), tr = []; S.trees.children.forEach(t => { tr.push(t.visible, t.rotation.y); t.visible = true; if (!t.userData.band) t.rotation.y = Math.atan2(-t.position.x, -t.position.z); });
      const g = new THREE.Mesh(new THREE.CircleGeometry(280000, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(.13 * lum, .16 * lum, .06 * lum) })); g.rotation.x = -Math.PI / 2; g.position.y = -1900;
      const dp = S.dome.position.clone(), ty = S.trees.position.clone(); S.dome.position.set(0, 0, 0); S.dome.visible = true; S.trees.visible = true; S.trees.position.set(0, -1600, 0); es.add(S.dome, g, S.trees);
      const pm = new THREE.PMREMGenerator(r), old = S.env; S.env = pm.fromScene(es, 0, 100, 400000); pm.dispose(); if (old) old.dispose(); g.geometry.dispose(); g.material.dispose();
      S.dome.position.copy(dp); S.trees.position.copy(ty); S.trees.children.forEach((t, i) => { t.visible = tr[i * 2]; t.rotation.y = tr[i * 2 + 1]; }); S.scene.add(S.dome, S.trees); S.scene.environment = S.env.texture;
    }
    const terraceBox = m => { const t = m.terase; if (!t || !t.side) return []; const p = +t.depth || 1100, a = +t.a || 0, b = +t.b || 0, q = { south: [-a, m.D, m.W + b, m.D + p], north: [-a, -p, m.W + b, 0], west: [-p, -a, 0, m.D + b], east: [m.W, -a, m.W + p, m.D + b] }[t.side]; return q ? [[[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]]] : []; };
    function grass(m) {   // zāles cekuli ap māju; zem mājas, terasēm un lieveņa nav
      if (S.grass) { S.scene.remove(S.grass); S.grass.geometry.dispose(); S.grass.material.dispose(); S.grass.dispose(); }
      const R = rnd(9), pos = [], col = [], nor = [], P = (m.poly && m.poly.length > 2 ? [m.poly] : [[[0, 0], [m.W, 0], [m.W, m.D], [0, m.D]]]).concat((m.terraces || []).map(t => t.poly || []), m.porch && m.porch.poly ? [m.porch.poly] : [], terraceBox(m));
      for (let b = 0; b < 9; b++) {
        const a = R() * 6.283, r = Math.sqrt(R()) * 110, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 45 + R() * 50, w = 2.6 + R() * 2.4, f = R() * 6.283, dx = Math.cos(f), dz = Math.sin(f), ln = 14 + R() * 34, g = .8 + R() * .4;
        const p = [[x - dz * w, 0, z + dx * w], [x + dz * w, 0, z - dx * w], [x + dz * w * .7 + dx * ln * .35, h * .6, z - dx * w * .7 + dz * ln * .35], [x - dz * w * .7 + dx * ln * .35, h * .6, z + dx * w * .7 + dz * ln * .35], [x + dx * ln, h, z + dz * ln]], cc = [.5, .5, .9, .9, 1.25];
        [0, 1, 2, 0, 2, 3, 3, 2, 4].forEach(i => { pos.push(...p[i]); col.push(.105 * cc[i] * g, .165 * cc[i] * g, .040 * cc[i] * g); nor.push(dx * .25, 1, dz * .25); });
      }
      const ge = new THREE.BufferGeometry(); ge.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); ge.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
      const im = new THREE.InstancedMesh(ge, patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .85, envMapIntensity: .5 })), 70000);
      im.count = 0; im.receiveShadow = true; im.frustumCulled = false; im.userData.P = P; S.grass = im; S.grassKey = ""; S.scene.add(im);
    }
    // cekulus izsēj tikai tur, kur skatās kamera (kadra ķīlis līdz mājai un nedaudz aiz tās); no augšas un paralēlajā skatā: aplis ap māju
    function sow(V) {
      const bb = V.bb, cx = (bb.x0 + bb.x1) / 2, cz = (bb.y0 + bb.y1) / 2, rad = Math.hypot(bb.x1 - bb.x0, bb.y1 - bb.y0) / 2 + 17000, cam = V.cam, disc = !cam.isPerspectiveCamera || (V.free && V.el > 22), key = [disc, disc ? 0 : Math.round(cam.position.x / 500), disc ? 0 : Math.round(cam.position.z / 500), cam.fov].join();
      if (key === S.grassKey) return; S.grassKey = key;
      const R = rnd(9), im = S.grass, P = im.userData.P, M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3();
      const inP = (x, y, pl) => { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const a = pl[i], b = pl[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
      const near = (x, y) => P.some(pl => pl.length > 2 && [[0, 0], [130, 0], [-130, 0], [0, 130], [0, -130]].some(o => inP(x + o[0], y + o[1], pl)));
      const f = cam.getWorldDirection(new THREE.Vector3()); f.y = 0; f.normalize(); const D = Math.hypot(cam.position.x - cx, cam.position.z - cz), t0 = Math.max(5000, D * .3), t1 = D + rad, hw = cam.isPerspectiveCamera ? Math.tan(cam.fov * Math.PI / 360) * cam.aspect * 1.12 : 1;
      const cnt = Math.min(70000, disc ? rad * rad * Math.PI / 1e6 * 30 : (t1 * t1 - t0 * t0) * hw / 1e6 * 75); let k = 0;
      for (let i = 0; i < cnt; i++) {
        let x, y, r;
        if (disc) { const a = R() * 6.283; r = Math.sqrt(R()); x = cx + Math.cos(a) * r * rad; y = cz + Math.sin(a) * r * rad; }
        else { const t = Math.sqrt(t0 * t0 + R() * (t1 * t1 - t0 * t0)), l = (R() * 2 - 1) * t * hw; r = t > D ? (t - D) / rad : 0; x = cam.position.x + f.x * t - f.z * l; y = cam.position.z + f.z * t + f.x * l; }
        if (r > .6 && R() < (r - .6) / .4) continue; if (near(x, y)) continue;
        const s = .75 + R() * .6; q.setFromAxisAngle(up, R() * 6.283); M.compose(p.set(x, GROUND, y), q, sc.set(s, s, s)); im.setMatrixAt(k++, M);
      }
      im.count = k; im.instanceMatrix.needsUpdate = true;
    }
    function dropGrp() { if (!S.grp) return; if (S.grp.parent === S.scene) S.scene.remove(S.grp); S.grp.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); }); S.grp = null; }
    function attach(V, m) {
      if (S.grp === V.grp) return; dropGrp(); S.grp = V.grp; const mm = new Map();
      V.grp.traverse(o => {
        if (o.isLineSegments) { o.visible = false; return; } if (!o.isMesh) return; if (o === V.gr) { o.visible = false; return; }
        let inner = false; for (let p = o; p; p = p.parent) if (p.userData.inner) inner = true;
        const f = s => { const k = s.uuid + inner; if (!mm.has(k)) mm.set(k, convert(s, inner)); return mm.get(k); };
        o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material);
      });
      V.grp.children.forEach(o => { const n = o.userData.flushN; if (n && o.isMesh) { o.position.x += n[0] * 1.3; o.position.z += n[1] * 1.3; o.position.y -= 8; o.updateMatrix(); } });   // dzegas un frontona josla nedaudz pārklāj sienas augšmalu: nav gaišas šuves
      S.scene.add(V.grp); grass(m);
    }
    function targets(w, h) {
      if (S.rtW === w && S.rtH === h) return; S.rtW = w; S.rtH = h; [S.cur, S.a, S.b].forEach(t => t && t.dispose());
      const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: false };
      S.cur = new THREE.WebGLMultisampleRenderTarget(w, h, Object.assign({}, o, { stencilBuffer: true }));   // ar stencil three r128 dod 24 bitu dziļumu (citādi 16 un plaknes mirgo)
      const f = Object.assign({}, o, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); S.a = new THREE.WebGLRenderTarget(w, h, f); S.b = new THREE.WebGLRenderTarget(w, h, f);
    }
    const pass = (r, mat, rt) => { S.quad.material = mat; r.setRenderTarget(rt); r.render(S.quadScene, S.quadCam); };
    function aim(l, d, V) { const R = S.rad, c = S.cen; l.target.position.copy(c); l.position.copy(c).addScaledVector(d, R * 5); l.target.updateMatrixWorld(); const s = l.shadow.camera; if (s.right !== R) { s.left = s.bottom = -R; s.right = s.top = R; s.near = R; s.far = R * 11; s.updateProjectionMatrix(); } }
    const fr = x => x - Math.floor(x);
    function sample(V, i, live) {   // viens paraugs; live = kustības kadrs bez uzkrāšanas
      const L = LIGHT[S.light], cam = V.cam.clone(), w = S.rtW, h = S.rtH, G = 1.32471795724, u = fr(.5 + i / G), v = fr(.5 + i / (G * G)), u2 = fr(.5 + i * .3166247904), v2 = fr(.5 + i * .6055512755);   // katrai nobīdei sava, savstarpēji nesaistīta secība (citādi izplūdumā redz spirāles)
      cam.updateMatrixWorld();
      if (!live) {
        const e = cam.projectionMatrix.elements, jx = (u2 - .5) * 2 / w, jy = (v2 - .5) * 2 / h;
        if (cam.isPerspectiveCamera) {   // objektīva atvērums: asums uz māju, fons viegli izplūst
          const r = Math.sqrt(fr(.3 + i * .4142135624)) * Math.min(110, V.dist * .0026), a = fr(i * .7320508076) * 6.28319, dx = Math.cos(a) * r, dy = Math.sin(a) * r, d = Math.max(2000, V.dist - S.rad * .35);
          cam.translateX(dx); cam.translateY(dy); cam.updateMatrixWorld(); e[8] += jx - e[0] * dx / d; e[9] += jy - e[5] * dy / d;
        } else { e[12] += jx; e[13] += jy; }
        cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
        // debess virziens: vienmērīgi pa puslodi
        const y = Math.max(.03, u), q = Math.sqrt(1 - y * y), a = v * 6.28319, d = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q), k = 1 - Math.exp(-y * 5.5), glow = Math.pow(Math.max(0, d.dot(S.sunDir)), 6) * .12, cl = L.cloud * .4;
        S.amb.color.setRGB(...[0, 1, 2].map(j => ((L.hor[j] + (L.zen[j] - L.hor[j]) * k + L.sun[j] * glow) * (1 - cl) + .93 * cl) * L.sky)); S.amb.intensity = 2; aim(S.amb, d, V);
      } else { S.amb.intensity = 0; aim(S.amb, S.sunDir, V); }
      const sd = S.sunDir.clone(); if (!live) { const s = Math.tan(L.soft * Math.PI / 180), t = Math.sqrt(fr(i * .2360679775)) * s, a = fr(i * .6457513111) * 6.28319; sd.add(new THREE.Vector3(Math.cos(a) * t, Math.sin(a * 1.7) * t * .5, Math.sin(a) * t)).normalize(); } aim(S.sun, sd, V);
      uIbl.value = live ? .8 : 0;
      S.dome.visible = S.trees.visible = V.cam.isPerspectiveCamera; S.scene.background = V.cam.isPerspectiveCamera ? null : new THREE.Color(L.hor[0], L.hor[1], L.hor[2]).multiplyScalar(L.sky);
      S.dome.position.set(cam.position.x, 0, cam.position.z);
      const r = V.renderer; r.setRenderTarget(S.cur); r.clear(); r.render(S.scene, cam);
    }
    function prep(V, m) {
      if (!S.ready) { buildWorld(); S.treeM.forEach(t => { t.userData.hz = { value: new THREE.Color(0) }; t.onBeforeCompile = sh => { sh.uniforms.hz = t.userData.hz; sh.fragmentShader = "uniform vec3 hz;\n" + sh.fragmentShader.replace("gl_FragColor = vec4( outgoingLight, diffuseColor.a );", "gl_FragColor = vec4( outgoingLight + hz, diffuseColor.a );"); }; }); }
      const bb = V.bb; S.cen = new THREE.Vector3((bb.x0 + bb.x1) / 2, 1500, (bb.y0 + bb.y1) / 2); S.rad = Math.ceil(Math.hypot(bb.x1 - bb.x0, bb.y1 - bb.y0, bb.z1 - bb.z0) / 2 / 500) * 500 + 1500;
      attach(V, m); applyLight(V.renderer, V.az);
      const a = V.az * Math.PI / 180, dx = Math.sin(a), dz = Math.cos(a); S.trees.position.set(S.cen.x, 0, S.cen.z);
      S.trees.children.forEach(t => { if (t.userData.band) return; t.visible = t.position.x * dx + t.position.z * dz < -S.rad - 9000; t.rotation.y = a; });
    }
    const note = t => { if (S.on) S.on(t); };
    function show(V) { S.out.uniforms.a.value = S.a.texture; pass(V.renderer, S.out, null); }
    function add(V) { sample(V, S.n + 1, false); S.mix.uniforms.a.value = S.a.texture; S.mix.uniforms.b.value = S.cur.texture; S.mix.uniforms.k.value = 1 / (S.n + 1); pass(V.renderer, S.mix, S.b); const t = S.a; S.a = S.b; S.b = t; S.n++; }
    function stop() { clearTimeout(S.timer); S.timer = 0; }
    function draw(V, m) {   // uzreiz ātrs kadrs, pēc brīža sāk uzkrāt
      if (S.busy) return; stop(); const pr = V.renderer.getPixelRatio(); prep(V, m); targets(Math.round(V.w * pr), Math.round(V.h * pr)); S.n = 0;
      sample(V, 0, true); S.out.uniforms.a.value = S.cur.texture; pass(V.renderer, S.out, null); note("");
      const step = () => { if (!V.open || !V.real || V.kar || S.busy) return; const t0 = performance.now(); if (!S.n) sow(V); do add(V); while (S.n < S.nView && performance.now() - t0 < 24);
        if (S.n >= 12 || S.n >= S.nView) show(V); note(S.n < S.nView ? `Attīra attēlu: ${Math.round(S.n / S.nView * 100)} %` : "Attēls gatavs"); if (S.n < S.nView) S.timer = setTimeout(step, 0); };
      S.timer = setTimeout(step, 180);
    }
    // bilde pilnā kvalitātē: JPG mājaslapai
    async function save(V, m, applyCam, W, H) {
      if (S.busy) return null; stop(); S.busy = true; const r = V.renderer, w0 = V.w, h0 = V.h, pr = r.getPixelRatio();
      try {
        V.w = W; V.h = H; r.setPixelRatio(1); r.setSize(W, H, false); applyCam(); prep(V, m); targets(W, H); S.n = 0; sow(V);
        while (S.n < S.nSave) { const t0 = performance.now(); do add(V); while (S.n < S.nSave && performance.now() - t0 < 60); if (S.n >= 8) show(V); note(`Renderē: ${Math.round(S.n / S.nSave * 100)} %`); await new Promise(k => setTimeout(k, 0)); }
        show(V); return await new Promise(k => V.canvas.toBlob(k, "image/jpeg", .93));
      } finally { S.busy = false; V.w = w0; V.h = h0; r.setPixelRatio(pr); r.setSize(w0, h0, false); }
    }
    return { draw, save, stop, state: S, LIGHT, setLight: k => { if (LIGHT[k]) S.light = k; }, off: () => { stop(); dropGrp(); } };
  })();
  window.MM_REAL = MMREAL;
