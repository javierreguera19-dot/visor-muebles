// Modelo 3D de un herraje: girar, acercar y mover. Lo carga herrajes.html al tocar «Girar en 3D».
(() => {
  const CDN = 'https://cdn.jsdelivr.net/npm/three@0.147.0/';
  const guion = u => new Promise((ok, mal) => { const s = document.createElement('script'); s.src = CDN + u; s.onload = ok; s.onerror = () => { s.remove(); mal(Error(u)); }; document.head.append(s); });
  let libs;
  const carga = () => libs = libs || guion('build/three.min.js')
    .then(() => Promise.all(['controls/OrbitControls.js', 'loaders/GLTFLoader.js', 'libs/meshopt_decoder.js'].map(f => guion('examples/js/' + f))))
    .catch(e => { libs = null; throw e; });
  // color, aspereza, metal, luz propia: los mismos materiales de los renders
  const MAT = {
    blanco: ['#eceae5', .42], zinc: ['#c9ccce', .3, 1], acero: ['#b4b8bb', .36, 1], niquel: ['#d4d3cf', .24, 1], laton: ['#c9a45a', .32, 1], negro: ['#1c1c1d', .42], gris: ['#55585b', .5],
    antra: ['#3c4043', .4, .5], hueco: ['#17120e', 1], opal: ['#f7f5ef', .5], luz: ['#fff0d2', .5, 0, .9], led: ['#f6e7b0', .4, 0, .3], cobre: ['#c8803c', .32, 1], papel: ['#f3f1ec', .6],
    plata: ['#b4b7b9', .38, .65], naranja: ['#d9701e', .45], goma: ['#d8d9d6', .3], rojo2: ['#b3261e', .45], carmin: ['#c62420', .45], verde: ['#2f8f4e', .45], ladrillo: ['#b3664b', .9], yeso: ['#e4e1da', .85], vidrio: ['#cfe6e1', .05], canto: ['#6fb0a2', .1], taladro: ['#6f5133', .95],
    agl: ['#c0a077', .9, 0, 0, 'agl'], roblex: ['#c9a477', .5, 0, 0, 'x'], robley: ['#c9a477', .5, 0, 0, 'y'], roblez: ['#c9a477', .5, 0, 0, 'z']
  };
  // roble y aglomerado sin imagen: ruido según la posición (ejes de glTF: z del render = y)
  const RUIDO = `
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
varying vec3 vPos3;`;
  const madera = (m, t) => {
    const esc = { x: '1.6,38.,38.', y: '38.,38.,1.6', z: '38.,1.6,38.' }[t];
    const col = t === 'agl'
      ? 'float q=n3(vPos3*70.)*.6+n3(vPos3*150.)*.4;diffuseColor.rgb=mix(vec3(.262,.145,.060),vec3(.694,.509,.287),smoothstep(.3,.68,q));'
      : `vec3 p=vPos3*vec3(${esc});float q=n3(p+n3(p*.25)*2.)*.55+n3(p*2.3)*.3+n3(p*.4)*.15;diffuseColor.rgb=mix(vec3(.50,.30,.14),vec3(.70,.485,.275),smoothstep(.2,.8,q));`;
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPos3;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPos3=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + RUIDO).replace('#include <color_fragment>', '#include <color_fragment>\n' + col);
    };
    m.customProgramCacheKey = () => 'mad' + t;
  };
  const material = n => {
    const [c, r, me = 0, emi = 0, t] = MAT[n] || MAT.gris;
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), roughness: r, metalness: me, side: THREE.DoubleSide });
    if (emi) { m.emissive = m.color.clone(); m.emissiveIntensity = emi; }
    if (n === 'vidrio' || n === 'canto') { m.transparent = true; m.opacity = n === 'vidrio' ? .3 : .75; m.depthWrite = false; }
    if (t) madera(m, t);
    return m;
  };
  const reflejos = rn => { // paneles de luz de un plató, para que el metal tenga qué reflejar
    const s = new THREE.Scene(), g = new THREE.BoxGeometry(1, 1, 1);
    const pon = (c, i, p, e) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.scale.set(...e); s.add(m); };
    pon('#d9d6cf', .5, [0, 0, 0], [30, 30, 30]); pon('#6d6a65', .5, [0, -9, 0], [28, .1, 28]);
    pon('#fff6ea', 7, [-8, 7, 7], [6, 6, .2]); pon('#eef4ff', 4, [11, 2, 3], [.2, 11, 4]); pon('#ffffff', 5, [0, 12, -2], [12, .2, 5]); pon('#ffffff', 3, [2, 3, -12], [9, 4, .2]);
    const p = new THREE.PMREMGenerator(rn), t = p.fromScene(s, .02).texture;
    p.dispose(); g.dispose(); s.traverse(o => o.material && o.material.dispose()); return t;
  };
  // abre(caja, url, [az, el, ancho mm, x, y, z]) → {quita}
  window.herraje3D = async (caja, url, v) => {
    await carga(); await MeshoptDecoder.ready;
    const g = await new Promise((ok, mal) => new THREE.GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(url, ok, null, mal));
    const rn = new THREE.WebGLRenderer({ antialias: true }), cv = rn.domElement, es = new THREE.Scene(), ra = Math.PI / 180, K = .01;
    rn.outputEncoding = THREE.sRGBEncoding; rn.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); rn.setClearColor(0xdfddd7);
    const env = es.environment = reflejos(rn), usados = {};
    g.scene.traverse(o => { if (o.isMesh) { const n = o.material.name; o.material.dispose(); o.material = usados[n] = usados[n] || material(n); } }); es.add(g.scene);
    const [az, el, w, x, y, z] = v, d = w * 85 / 36 * K, a = az * ra, e = el * ra;
    const cam = new THREE.PerspectiveCamera(2 * Math.atan(.8 * 18 / 85) / ra, 1.25, d / 50, d * 12), mira = new THREE.Vector3(x * K, z * K, -y * K);
    const dir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); cam.position.copy(mira).addScaledVector(dir, d);
    const sol = new THREE.DirectionalLight(0xfff6ea, .6); cam.add(sol); sol.position.set(-1.5, 1.6, .6); sol.target = new THREE.Object3D(); sol.target.position.set(0, 0, -1); cam.add(sol.target); es.add(cam);
    const oc = new THREE.OrbitControls(cam, cv); oc.target.copy(mira); oc.minDistance = d * .2; oc.maxDistance = d * 2.2; oc.rotateSpeed = .9; oc.listenToKeyEvents(cv);
    let pide = 0; const dibuja = () => { pide = 0; rn.render(es, cam); }, otra = () => { pide = pide || requestAnimationFrame(dibuja); };
    oc.addEventListener('change', otra); oc.update();
    cv.tabIndex = 0; cv.setAttribute('role', 'img');
    cv.addEventListener('keydown', ev => { // flechas giran, + y - acercan
      const g_ = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[ev.key], zo = { '+': .85, '-': 1.18 }[ev.key]; if (!g_ && !zo) return;
      ev.preventDefault(); ev.stopImmediatePropagation(); const s = new THREE.Spherical().setFromVector3(cam.position.clone().sub(oc.target));
      if (g_) { s.theta += g_[0] * .2; s.phi = Math.max(.05, Math.min(3.09, s.phi - g_[1] * .2)); } else s.radius = Math.max(oc.minDistance, Math.min(oc.maxDistance, s.radius * zo));
      cam.position.copy(oc.target).add(new THREE.Vector3().setFromSpherical(s)); oc.update(); otra();
    }, true);
    const mide = () => { const q = caja.clientWidth; if (q) { rn.setSize(q, q * .8, false); dibuja(); } }, ro = new ResizeObserver(mide);
    caja.append(cv); mide(); ro.observe(caja);
    return { cv, quita() { ro.disconnect(); cancelAnimationFrame(pide); oc.dispose(); es.traverse(o => o.geometry && o.geometry.dispose()); Object.values(usados).forEach(m => m.dispose()); env.dispose(); rn.dispose(); rn.forceContextLoss(); cv.remove(); } };
  };
})();
