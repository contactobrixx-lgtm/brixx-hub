/* La cuadra de Elit en WebGL, sin librerías: hebras de energía (violeta = red eléctrica, dorado = batería) y casas en
   alambre. `red` va de 1 (hay luz) a 0 (corte): se apagan las hebras violetas, los cables y las ventanas de los vecinos. */
(() => {
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches
  const ORO = [1, .68, .22], VIO = [.5, .28, 1]
  const VS_H = `attribute vec3 a; // t, hebra, azar
  uniform mat4 mvp; uniform vec3 p[6]; uniform vec2 ancho; uniform float T, vuelta, corre, tam, fase, corrX, corrY; varying float v; varying float az;
  vec3 en(int i){ if(i<=0) return p[0]; if(i==1) return p[1]; if(i==2) return p[2]; if(i==3) return p[3]; if(i==4) return p[4]; return p[5]; }
  vec3 curva(float t){ float x=t*5.; int i=int(min(floor(x),4.)); float f=x-float(i); vec3 a0=en(i-1),b=en(i),c=en(i+1),d=en(i+2);
    return .5*((2.*b)+(-a0+c)*f+(2.*a0-5.*b+4.*c-d)*f*f+(-a0+3.*b-3.*c+d)*f*f*f); }
  void main(){ float t=corre>0.?fract(a.x+T*corre*(.5+a.z)):a.x; float s=a.y*2.-1.; vec3 q=curva(t);
    float w=mix(ancho.x,ancho.y,.5+.5*cos(t*6.283*1.5+fase))*(.35+.65*sin(3.1416*min(1.,t*1.02)));
    float g=t*vuelta+T*.16+fase; float c1=s*w; 
    q+=vec3(sin(g)*.25,cos(g),sin(g)*.8)*c1;
    q.y+=sin(t*9.+a.y*7.+T*.5+fase)*.09*w; q.z+=sin(t*5.-a.y*9.+T*.35)*.22*w; q.x+=sin(t*7.+a.z*5.+T*.3)*.05;
    gl_Position=mvp*vec4(q,1.); gl_Position.x+=corrX*gl_Position.w; gl_Position.y+=corrY*gl_Position.w;
    gl_PointSize=tam*(.5+a.z*1.3)*9./gl_Position.w; v=smoothstep(0.,.1,t)*smoothstep(1.,.86,t)*(.35+.65*pow(abs(sin(a.y*37.+t*3.+T*.4)),2.)); az=a.z; }`
  const FS_H = `precision mediump float; uniform vec4 col; uniform float punto; varying float v; varying float az;
  void main(){ float k=1.; if(punto>.5){ float d=length(gl_PointCoord-.5); k=smoothstep(.5,.05,d)*(.4+az); } gl_FragColor=vec4(mix(col.rgb,vec3(1.,.93,.8),punto*.45*az)*col.a*v*k,1.); }`
  const VS_G = `attribute vec3 q; attribute vec4 c; attribute float g; uniform mat4 mvp; uniform float red, corrX, corrY, brillo; varying vec4 k;
  void main(){ gl_Position=mvp*vec4(q,1.); gl_Position.x+=corrX*gl_Position.w; gl_Position.y+=corrY*gl_Position.w; float l=g<.5?1.:(g<1.5?mix(.16,1.,red):(g<2.5?red:brillo)); k=vec4(c.rgb*l,c.a); }`
  const FS_G = `precision mediump float; varying vec4 k; void main(){ gl_FragColor=vec4(k.rgb*k.a,1.); }`

  function mat(fov, asp, ojo, mira) {
    const f = 1 / Math.tan(fov / 2), n = .1, l = 90, r = v => { const m = Math.hypot(...v); return v.map(x => x / m) }, x3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], pt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    const z = r(ojo.map((v, i) => v - mira[i])), x = r(x3([0, 1, 0], z)), y = x3(z, x), V = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -pt(x, ojo), -pt(y, ojo), -pt(z, ojo), 1], P = [f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (l + n) / (n - l), -1, 0, 0, 2 * l * n / (n - l), 0], o = []
    for (let c = 0; c < 4; c++) for (let q = 0; q < 4; q++) { let s = 0; for (let k = 0; k < 4; k++) s += P[k * 4 + q] * V[c * 4 + k]; o[c * 4 + q] = s }
    return o
  }

  // grupo: 0 fijo · 1 vecinos (se atenúa) · 2 solo con red · 3 casa con batería
  function cuadra() {
    const L = [], C = [], W = [], gris = [.62, .58, .74], oro = [1, .72, .3]
    const v = (A, p, c, a, g) => A.push(...p, ...c, a, g), lin = (a, b, c, al, g) => { v(L, a, c, al, g); v(L, b, c, al, g) }
    const quad = (A, a, b, c, d, col, al, g) => { for (const p of [a, b, c, a, c, d]) v(A, p, col, al, g) }
    const caja = (x, y, z, w, h, d, c, al, g) => {
      const p = i => [x + (i & 1 ? w : 0), y + (i & 2 ? h : 0), z + (i & 4 ? d : 0)], e = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
      e.forEach(([a, b]) => lin(p(a), p(b), c, al, g));
      [[0, 1, 3, 2], [4, 5, 7, 6], [0, 4, 6, 2], [1, 5, 7, 3], [2, 3, 7, 6]].forEach(f => quad(C, ...f.map(p), [.034, .032, .046], 1, 0))
    }
    // ventana en la cara del frente (z) o del costado izquierdo (x)
    const vent = (x, y, z, w, h, g, c, luz, lado) => {
      const p = lado ? (a, b) => [x - .012, y + b, z + a] : (a, b) => [x + a, y + b, z + .012], q = [p(0, 0), p(w, 0), p(w, h), p(0, h)]
      quad(W, ...q, g === 3 ? [1, .66, .24] : [.95, .72, .42], luz, g === 3 ? 3 : 2)
      q.forEach((a, i) => lin(a, q[(i + 1) % 4], c, .8, g === 3 ? 3 : 1)); lin(p(w / 2, 0), p(w / 2, h), c, .5, g === 3 ? 3 : 1)
    }
    // vereda y calle
    for (let i = -14; i <= 16; i++) lin([i * .8, 0, -7], [i * .8, 0, 6], [.4, .32, .7], .13, 1)
    for (let i = -8; i <= 7; i++) lin([-11, 0, i * .8], [13, 0, i * .8], [.4, .32, .7], .13, 1)
    // cerro San Javier de fondo
    for (let f = 0; f < 7; f++) { let ant; for (let i = 0; i <= 90; i++) { const x = -20 + i * .46, y = Math.max(0, (2.7 + Math.sin(x * .32) * .9 + Math.sin(x * .83 + 1) * .4 + Math.sin(x * 2.3) * .12) * (1 - f * .15)) , p = [x, y, -12 + f * .5]; if (ant) lin(ant, p, [.42, .3, .8], .26 - f * .025, 1); ant = p } }
    // la casa con batería
    caja(.2, 0, -.6, 3.3, 1.35, 2.2, oro, .95, 3); caja(1.1, 1.35, -.9, 2.7, 1.2, 2.1, oro, .95, 3)
    caja(.0, 1.35, -.75, 1.1, .08, 2.5, oro, .9, 3); caja(.95, 2.55, -1.05, 3, .09, 2.4, oro, .95, 3)
    vent(1.0, .16, 1.6, 1.15, 1.02, 3, oro, .85); vent(2.35, .5, 1.6, .95, .55, 3, oro, .7); vent(1.35, 1.55, 1.2, 1.0, .82, 3, oro, .62); vent(2.6, 1.55, 1.2, .95, .82, 3, oro, .9)
    vent(.2, .5, -.3, .7, .55, 3, oro, .7, true); vent(1.1, 1.62, -.5, 1.1, .6, 3, oro, .8, true)
    quad(W, [.45, 0, 1.612], [.8, 0, 1.612], [.8, .95, 1.612], [.45, .95, 1.612], [1, .6, .2], .22, 3)
    // batería en la pared del costado
    caja(.08, .32, .75, .12, .62, .44, [1, .85, .5], 1, 3); quad(W, [.07, .4, .93], [.07, .4, 1.0], [.07, .86, 1.0], [.07, .86, .93], [1, .85, .5], 1.3, 3)
    // vecinos
    const ed = (x, z, w, h, d, nx, ny, s) => { caja(x, 0, z, w, h, d, gris, .5, 1); const a = w / nx, b = h / ny; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) vent(x + i * a + a * .2, j * b + b * .25, z + d, a * .6, b * .5, 1, gris, (Math.sin(i * 7.3 + j * 3.7 + s) > -.35) ? .5 : .06) }
    ed(-4.6, -2.6, 2.1, 3.4, 1.8, 4, 6, 1); ed(-2.0, -3.4, 1.7, 1.9, 1.7, 3, 3, 4); ed(4.7, -2.2, 1.9, 4.3, 1.9, 4, 8, 2); ed(7.1, -2.6, 2.2, 2.4, 2, 4, 4, 7); ed(-7.6, -2.4, 2.3, 2.2, 1.9, 4, 4, 5); ed(2.0, -5.2, 2.2, 3.8, 1.6, 4, 7, 3)
    // postes y cables de la red
    const cr = (x) => { lin([x, 0, 2.7], [x, 2.9, 2.7], gris, .8, 1); lin([x, 2.7, 2.35], [x, 2.7, 3.05], gris, .8, 1) }
    const px = [-9, -5, -1, 4.3, 9]; px.forEach(cr)
    for (let i = 0; i < 4; i++) for (const z of [2.38, 2.7, 3.02]) { let ant; for (let j = 0; j <= 18; j++) { const t = j / 18, p = [px[i] + (px[i + 1] - px[i]) * t, 2.7 - Math.sin(t * Math.PI) * .28, z]; if (ant) lin(ant, p, VIO, 1, 2); ant = p } }
    return { L, C, W }
  }

  const HACES = {
    cuadra: [
      { c: VIO, a: .34, n: 95, w: [.12, 1.5], v: 5, red: 1, p: [[-13, 1.5, -3], [-8, 3.6, -1], [-3.6, 3.0, -.5], [-.6, 4.6, -2], [4.5, 5.2, -3], [12, 3.2, -4]] },
      { c: VIO, a: .3, n: 70, w: [.1, .9], v: 7, red: 1, p: [[-12, .6, 3.4], [-6, 1.0, 3.6], [-2, .25, 3.3], [2.5, .4, 3.4], [6, 1.3, 2.6], [12, 3.4, 0]] },
      { c: ORO, a: .4, n: 90, w: [.05, 1.15], v: 5, p: [[.05, .6, 1], [-1.2, 1.1, 1.3], [-1.9, 2.8, .4], [.3, 4.1, -.4], [3.6, 3.7, .2], [7, 5.2, .6]] },
      { c: ORO, a: .42, n: 60, w: [.03, .5], v: 8, p: [[.05, .6, 1], [-.9, .3, 2.0], [.9, .12, 2.5], [3.2, .3, 2.3], [4.5, 1.4, 1.5], [4.9, 3.3, 1]] },
    ],
    cierre: [
      { c: VIO, a: .36, n: 110, w: [.12, 1.9], v: 6, red: 1, p: [[-10, 3.4, -1], [-6, .6, 0], [-2.4, -.6, 0], [1.5, .8, -1], [5.5, 2.6, 0], [10, 1, -1]] },
      { c: ORO, a: .42, n: 120, w: [.1, 1.7], v: 5, p: [[-10, -1.6, 0], [-5.5, 1.6, -1], [-1.6, 1.5, 0], [2.4, -.9, 0], [6, -.4, -1], [10, 2.8, 0]] },
    ],
  }
  const T0 = 2.4 // segundos hasta el primer corte

  function crear(cv, cual) {
    const gl = cv.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' })
    if (!gl) return null
    const prog = (a, b) => { const p = gl.createProgram();[[gl.VERTEX_SHADER, a], [gl.FRAGMENT_SHADER, b]].forEach(([t, s]) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h)); gl.attachShader(p, h) }); gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n) } return { p, u } }
    const buf = d => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); return b }
    const H = prog(VS_H, FS_H), G = prog(VS_G, FS_G), chico = innerWidth < 700
    const N = chico ? 70 : 110
    const haces = HACES[cual].map((h, i) => { const l = [], pu = [], n = Math.round(h.n * (chico ? .6 : 1)); for (let s = 0; s < n; s++) { const z = Math.random(); for (let j = 0; j < N; j++) l.push(j / N, s / (n - 1), z, (j + 1) / N, s / (n - 1), z) } const np = n * (chico ? 7 : 11); for (let k = 0; k < np; k++) pu.push(Math.random(), Math.random(), Math.random()); return { ...h, i, l: buf(l), nl: l.length / 3, pu: buf(pu), np } })
    const geo = cual === 'cuadra' ? Object.fromEntries(Object.entries(cuadra()).map(([k, d]) => [k, { b: buf(d), n: d.length / 8 }])) : null
    let red = 1, meta = 1, t = 0, ult = 0, corte = -9, vis = false, mx = 0, my = 0, sx = 0, sy = 0, raf = 0, dpr = Math.min(devicePixelRatio || 1, 2), lentos = 0
    const attr = (P, n, s, st, o) => { const l = gl.getAttribLocation(P.p, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, st * 4, o * 4) }
    function cuadro() {
      const w = cv.clientWidth, h = cv.clientHeight, W = Math.round(w * dpr), A = Math.round(h * dpr); if (!w) return
      if (cv.width !== W || cv.height !== A) { cv.width = W; cv.height = A }
      const angosto = w / h < 1.25, asp = w / h
      sx += (mx - sx) * .04; sy += (my - sy) * .04
      const m = cual === 'cuadra' ? mat(angosto ? .74 : .6, asp, [-4.6 + sx * .7, 2.5 - sy * .35, 11.2], [angosto ? 1.4 : .9, 1.9, 0]) : mat(.62, asp, [sx * .5, .6, 9], [0, .6, 0])
      const cx = cual === 'cuadra' && !angosto ? .42 : 0, cy = cual === 'cuadra' ? (angosto ? .1 : -.1) : 0
      // parpadeo al cortarse o al volver
      const d = t - corte, luz = d < .55 && !quieto ? red * (Math.sin(d * 70) > 0 ? 1 : .25) : red
      gl.viewport(0, 0, W, A); gl.clearColor(.031, .031, .043, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL)
      if (geo) {
        gl.useProgram(G.p); gl.uniformMatrix4fv(G.u.mvp, false, m); gl.uniform1f(G.u.red, luz); gl.uniform1f(G.u.corrX, cx); gl.uniform1f(G.u.corrY, cy); gl.uniform1f(G.u.brillo, 1 + (1 - red) * .2)
        const dib = (k, modo) => { gl.bindBuffer(gl.ARRAY_BUFFER, geo[k].b); attr(G, 'q', 3, 8, 0); attr(G, 'c', 4, 8, 3); attr(G, 'g', 1, 8, 7); gl.drawArrays(modo, 0, geo[k].n) }
        gl.disable(gl.BLEND); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); dib('C', gl.TRIANGLES); gl.disable(gl.POLYGON_OFFSET_FILL)
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); dib('W', gl.TRIANGLES); dib('L', gl.LINES)
      }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.useProgram(H.p)
      gl.uniformMatrix4fv(H.u.mvp, false, m); gl.uniform1f(H.u.T, t); gl.uniform1f(H.u.corrX, cx); gl.uniform1f(H.u.corrY, cy); gl.uniform1f(H.u.tam, dpr * (chico ? 1.7 : 2.1))
      for (const b of haces) {
        const f = b.red ? .03 + .97 * luz : 1 + (1 - red) * .35
        gl.uniform3fv(H.u.p, b.p.flat()); gl.uniform2f(H.u.ancho, ...b.w); gl.uniform1f(H.u.vuelta, b.v); gl.uniform1f(H.u.fase, b.i * 1.9)
        gl.uniform1f(H.u.corre, 0); gl.uniform1f(H.u.punto, 0); gl.uniform4f(H.u.col, ...b.c, b.a * f); gl.bindBuffer(gl.ARRAY_BUFFER, b.l); attr(H, 'a', 3, 3, 0); gl.drawArrays(gl.LINES, 0, b.nl)
        gl.uniform1f(H.u.corre, .035); gl.uniform1f(H.u.punto, 1); gl.uniform4f(H.u.col, ...b.c, 1.0 * f); gl.bindBuffer(gl.ARRAY_BUFFER, b.pu); attr(H, 'a', 3, 3, 0); gl.drawArrays(gl.POINTS, 0, b.np)
      }
    }
    function paso(ms) {
      raf = 0; const dt = ult ? (ms - ult) / 1000 : 0; ult = ms; t += Math.min(dt, .05)
      if (dt > .034 && dt < .5) { if (++lentos === 40 && dpr > 1) { dpr = Math.max(1, dpr * .7); lentos = 0 } } // celulares lentos: menos resolución
      red += (meta - red) * Math.min(1, dt * 5); cuadro(); if (vis) raf = requestAnimationFrame(paso)
    }
    new IntersectionObserver(([e]) => { vis = e.isIntersecting && !quieto; if (vis && !raf) { ult = 0; raf = requestAnimationFrame(paso) } }, { rootMargin: '80px' }).observe(cv)
    new ResizeObserver(() => { if (!vis) cuadro() }).observe(cv)
    if (matchMedia('(pointer: fine)').matches) cv.parentElement.addEventListener('pointermove', e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1 })
    cuadro()
    return { red(v) { meta = v; corte = t; if (quieto) { red = v; cuadro() } } }
  }

  const s = crear(document.getElementById('escena'), 'cuadra'), llave = document.getElementById('llave'); crear(document.getElementById('cierre'), 'cierre')
  if (!s) { llave.hidden = true; return }
  let hay = true, tocada = false
  const poner = v => { hay = v; s.red(v ? 1 : 0); llave.setAttribute('aria-checked', v); document.getElementById('llaveT').textContent = v ? 'Hay luz en la cuadra' : 'Se cortó la luz'; document.getElementById('llaveS').textContent = v ? 'Tocá para cortarla' : 'La casa con Elit sigue. Tocá para que vuelva' }
  llave.onclick = () => { tocada = true; poner(!hay) }
  setTimeout(() => { if (!tocada) poner(false) }, T0 * 1000)
})()
