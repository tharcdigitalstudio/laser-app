/* Letra de gravacao: um traco so, pontas redondas, mesma espessura em qualquer corpo (a largura do feixe).
   Coordenadas do eixo do traco: y=0 linha de base, y=1 topo das maiusculas; x na mesma unidade. */
(function (root) {
  const K = 0.5523,
    O = 0.014; // O = compensacao optica das curvas
  const arc = (cx, cy, rx, ry, a0, a1) => {
    // arco em graus (anti-horario) -> cubicas
    const out = [],
      n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 90 - 1e-6)),
      d = (((a1 - a0) / n) * Math.PI) / 180,
      k = (4 / 3) * Math.tan(d / 4);
    let a = (a0 * Math.PI) / 180;
    for (let i = 0; i < n; i++) {
      const b = a + d,
        x0 = cx + rx * Math.cos(a),
        y0 = cy + ry * Math.sin(a),
        x3 = cx + rx * Math.cos(b),
        y3 = cy + ry * Math.sin(b);
      if (!i) out.push(['M', x0, y0]);
      out.push(['C', x0 - k * rx * Math.sin(a), y0 + k * ry * Math.cos(a), x3 + k * rx * Math.sin(b), y3 - k * ry * Math.cos(b), x3, y3]);
      a = b;
    }
    return out;
  };
  const cont = (a) => a.slice(1); // continua o traco anterior
  const M = (x, y) => ['M', x, y],
    L = (x, y) => ['L', x, y],
    C = (...a) => ['C', ...a],
    P = (x, y) => ['P', x, y];
  // tigela: sai da horizontal (x0,yt), vai ate xr e volta em (x0,yb); q>K deixa a curva mais cheia
  const bowl = (x0, yt, xr, yb, q = 0.575) => {
    const ym = (yt + yb) / 2,
      h = (yt - yb) / 2,
      w = xr - x0;
    return [C(x0 + q * w, yt, xr, ym + q * h, xr, ym), C(xr, ym - q * h, x0 + q * w, yb, x0, yb)];
  };
  const R = 0.5 + O,
    G = {
      A: { w: 0.88, d: [M(0, 0), L(0.44, 1 + O * 0.6), L(0.88, 0), M(0.1364, 0.31), L(0.7436, 0.31)] },
      B: { w: 0.655, d: [M(0, 0), L(0, 1), L(0.31, 1), ...bowl(0.31, 1, 0.585, 0.53), L(0, 0.53), M(0.31, 0.53), L(0.36, 0.53), ...bowl(0.36, 0.53, 0.655, 0), L(0, 0)] },
      C: { w: 0.915, d: arc(R, 0.5, R, R, 41, 319) },
      D: { w: 0.87, d: [M(0, 0), L(0, 1), L(0.335, 1), ...bowl(0.335, 1, 0.87, 0), L(0, 0)] },
      E: { w: 0.6, d: [M(0.6, 1), L(0, 1), L(0, 0), L(0.6, 0), M(0, 0.515), L(0.515, 0.515)] },
      F: { w: 0.575, d: [M(0.575, 1), L(0, 1), L(0, 0), M(0, 0.49), L(0.49, 0.49)] },
      G: { w: 1.028, d: [...arc(R, 0.5, R, R, 41, 355.2), L(0.6, 0.457)] },
      H: { w: 0.77, d: [M(0, 0), L(0, 1), M(0.77, 0), L(0.77, 1), M(0, 0.515), L(0.77, 0.515)] },
      I: { w: 0, d: [M(0, 0), L(0, 1)] },
      J: { w: 0.44, d: [M(0.44, 1), L(0.44, 0.262), C(0.44, 0.1, 0.36, -O, 0.215, -O), C(0.09, -O, 0.012, 0.07, 0, 0.205)] },
      K: { w: 0.7, d: [M(0, 0), L(0, 1), M(0.655, 1), L(0, 0.345), M(0.232, 0.577), L(0.7, 0)] },
      L: { w: 0.55, d: [M(0, 1), L(0, 0), L(0.55, 0)] },
      M: { w: 0.93, d: [M(0, 0), L(0, 1), L(0.465, 0.1), L(0.93, 1), L(0.93, 0)] },
      N: { w: 0.785, d: [M(0, 0), L(0, 1), L(0.785, 0), L(0.785, 1)] },
      O: { w: 1.028, d: [...arc(R, 0.5, R, R, 90, 450), ['Z']] },
      P: { w: 0.63, d: [M(0, 0), L(0, 1), L(0.335, 1), ...bowl(0.335, 1, 0.63, 0.45), L(0, 0.45)] },
      Q: { w: 1.028, d: [...arc(R, 0.5, R, R, 90, 450), ['Z'], M(0.635, 0.285), L(0.985, -0.055)] },
      R: { w: 0.665, d: [M(0, 0), L(0, 1), L(0.335, 1), ...bowl(0.335, 1, 0.625, 0.46), L(0, 0.46), M(0.325, 0.46), L(0.665, 0)] },
      S: {
        w: 0.62,
        d: [
          M(0.572, 0.8),
          C(0.535, 0.935, 0.44, 1 + O, 0.305, 1 + O),
          C(0.15, 1 + O, 0.044, 0.925, 0.044, 0.775),
          C(0.044, 0.615, 0.165, 0.572, 0.315, 0.532),
          C(0.475, 0.49, 0.62, 0.435, 0.62, 0.262),
          C(0.62, 0.09, 0.49, -O, 0.312, -O),
          C(0.15, -O, 0.03, 0.075, 0, 0.225),
        ],
      },
      T: { w: 0.79, d: [M(0, 1), L(0.79, 1), M(0.395, 1), L(0.395, 0)] },
      U: { w: 0.765, d: [M(0, 1), L(0, 0.4), C(0, 0.155, 0.15, -O, 0.3825, -O), C(0.615, -O, 0.765, 0.155, 0.765, 0.4), L(0.765, 1)] },
      V: { w: 0.86, d: [M(0, 1), L(0.43, -O * 0.6), L(0.86, 1)] },
      W: { w: 1.26, d: [M(0, 1), L(0.325, -O * 0.6), L(0.63, 0.93), L(0.935, -O * 0.6), L(1.26, 1)] },
      X: { w: 0.775, d: [M(0.02, 1), L(0.775, 0), M(0.755, 1), L(0, 0)] },
      Y: { w: 0.82, d: [M(0, 1), L(0.41, 0.43), L(0.82, 1), M(0.41, 0.43), L(0.41, 0)] },
      Z: { w: 0.715, d: [M(0.025, 1), L(0.7, 1), L(0, 0), L(0.715, 0)] },
      0: { w: 0.64, d: [...arc(0.32, 0.5, 0.32, R, 90, 450), ['Z']] },
      1: { w: 0.235, d: [M(0, 0.79), L(0.235, 1), L(0.235, 0)] },
      2: {
        w: 0.6,
        d: [
          M(0.022, 0.735),
          C(0.03, 0.905, 0.14, 1 + O, 0.3, 1 + O),
          C(0.462, 1 + O, 0.568, 0.915, 0.568, 0.765),
          C(0.568, 0.625, 0.475, 0.52, 0.35, 0.385),
          L(0, 0),
          L(0.6, 0),
        ],
      },
      3: {
        w: 0.6,
        d: [
          M(0.04, 0.8),
          C(0.075, 0.93, 0.165, 1 + O, 0.3, 1 + O),
          C(0.445, 1 + O, 0.552, 0.925, 0.552, 0.78),
          C(0.552, 0.625, 0.43, 0.535, 0.255, 0.535),
          M(0.255, 0.535),
          C(0.47, 0.535, 0.6, 0.44, 0.6, 0.27),
          C(0.6, 0.095, 0.47, -O, 0.295, -O),
          C(0.14, -O, 0.028, 0.07, 0, 0.215),
        ],
      },
      4: { w: 0.655, d: [M(0.475, 0), L(0.475, 1), L(0, 0.265), L(0.655, 0.265)] },
      5: {
        w: 0.605,
        d: [
          M(0.545, 1),
          L(0.115, 1),
          L(0.062, 0.52),
          C(0.125, 0.585, 0.2, 0.615, 0.3, 0.615),
          C(0.48, 0.615, 0.605, 0.495, 0.605, 0.305),
          C(0.605, 0.11, 0.47, -O, 0.292, -O),
          C(0.14, -O, 0.03, 0.065, 0, 0.2),
        ],
      },
      6: {
        w: 0.62,
        d: [
          M(0.505, 1),
          C(0.225, 0.905, 0, 0.655, 0, 0.315),
          C(0, 0.125, 0.12, -O, 0.31, -O),
          C(0.5, -O, 0.62, 0.125, 0.62, 0.31),
          C(0.62, 0.495, 0.5, 0.62, 0.315, 0.62),
          C(0.15, 0.62, 0.03, 0.52, 0.004, 0.37),
        ],
      },
      7: { w: 0.6, d: [M(0, 1), L(0.6, 1), L(0.205, 0)] },
      8: { w: 0.615, d: [...arc(0.3075, 0.772, 0.248, 0.242, 90, 450), ['Z'], ...arc(0.3075, 0.258, 0.3075, 0.272, 90, 450), ['Z']] },
      9: { w: 0.62, d: null },
      '@': {
        w: 1.13,
        d: [
          M(0.752, 0.7),
          L(0.752, 0.415),
          C(0.752, 0.3, 0.815, 0.245, 0.905, 0.245),
          C(1.045, 0.245, 1.13, 0.385, 1.13, 0.54),
          C(1.13, 0.83, 0.9, 1.06, 0.575, 1.06),
          C(0.235, 1.06, 0, 0.81, 0, 0.495),
          C(0, 0.175, 0.235, -0.075, 0.575, -0.075),
          C(0.69, -0.075, 0.795, -0.05, 0.885, 0.005),
          ...arc(0.557, 0.495, 0.195, 0.215, 90, 450),
          ['Z'],
        ],
      },
      '.': { w: 0, d: [P(0, 0)], dot: 1 },
      ',': { w: 0.06, d: [M(0.06, 0.02), L(0, -0.17)] },
      '\u00b7': { w: 0, d: [P(0, 0.5)], dot: 1 },
      ':': { w: 0, d: [P(0, 0), P(0, 0.62)], dot: 1 },
      '-': { w: 0.36, d: [M(0, 0.44), L(0.36, 0.44)] },
      '\u2013': { w: 0.6, d: [M(0, 0.44), L(0.6, 0.44)] },
      '+': { w: 0.6, d: [M(0, 0.47), L(0.6, 0.47), M(0.3, 0.17), L(0.3, 0.77)] },
      '/': { w: 0.44, d: [M(0, -0.09), L(0.44, 1.09)] },
      "'": { w: 0, d: [M(0, 1), L(0, 0.76)] },
      _: { w: 0.6, d: [M(0, -0.08), L(0.6, -0.08)] },
      '(': { w: 0.2, d: [M(0.2, 1.1), C(-0.066, 0.78, -0.066, 0.22, 0.2, -0.1)] },
      ')': { w: 0.2, d: [M(0, 1.1), C(0.266, 0.78, 0.266, 0.22, 0, -0.1)] },
      '&': {
        w: 0.82,
        d: [
          M(0.8, 0),
          L(0.215, 0.64),
          C(0.13, 0.735, 0.115, 0.8, 0.125, 0.85),
          C(0.145, 0.95, 0.225, 1 + O, 0.325, 1 + O),
          C(0.44, 1 + O, 0.52, 0.935, 0.52, 0.825),
          C(0.52, 0.69, 0.4, 0.62, 0.265, 0.545),
          C(0.09, 0.45, 0, 0.375, 0, 0.245),
          C(0, 0.085, 0.12, -O, 0.29, -O),
          C(0.52, -O, 0.69, 0.14, 0.735, 0.44),
        ],
      },
    };
  G['9'].d = G['6'].d.map((c) => (c[0] == 'Z' ? c : [c[0], ...c.slice(1).map((v, i) => (i % 2 ? 1 - v : 0.62 - v))]));
  // acentos: x relativo ao centro optico da letra
  const AC = {
    '\u0301': [M(-0.055, 1.205), L(0.085, 1.375)],
    '\u0300': [M(0.055, 1.205), L(-0.085, 1.375)],
    '\u0302': [M(-0.15, 1.205), L(0, 1.365), L(0.15, 1.205)],
    '\u0303': [M(-0.185, 1.235), C(-0.13, 1.345, -0.055, 1.33, 0, 1.285), C(0.055, 1.24, 0.13, 1.225, 0.185, 1.335)],
    '\u0308': [P(-0.145, 1.275), P(0.145, 1.275)],
    '\u030a': [...arc(0, 1.305, 0.095, 0.095, 90, 450), ['Z']],
    '\u0327': [M(0.02, -O), C(0.02, -0.12, -0.02, -0.21, -0.1, -0.29)],
  };
  const CX = { A: 0.44, C: 0.52, E: 0.31, I: 0, O: R, U: 0.3825, N: 0.3925, Y: 0.41 };
  // --- metrica
  const flat = (d, n = 14) => {
    const out = [];
    let x = 0,
      y = 0,
      s = [0, 0];
    for (const c of d) {
      if (c[0] == 'M') {
        x = c[1];
        y = c[2];
        s = [x, y];
        out.push([[x, y]]);
      } else if (c[0] == 'L') {
        x = c[1];
        y = c[2];
        out[out.length - 1].push([x, y]);
      } else if (c[0] == 'P') {
        out.push([
          [c[1], c[2]],
          [c[1], c[2]],
        ]);
      } else if (c[0] == 'Z') {
        out[out.length - 1].push(s);
      } else {
        const [, a, b, e, f, g, h] = c;
        for (let i = 1; i <= n; i++) {
          const t = i / n,
            u = 1 - t;
          out[out.length - 1].push([
            u * u * u * x + 3 * u * u * t * a + 3 * u * t * t * e + t * t * t * g,
            u * u * u * y + 3 * u * u * t * b + 3 * u * t * t * f + t * t * t * h,
          ]);
        }
        x = g;
        y = h;
      }
    }
    return out;
  };
  const NS = 33,
    prof = {};
  const profile = (ch) => {
    if (prof[ch]) return prof[ch];
    const g = G[ch],
      l = new Float64Array(NS).fill(1e9),
      r = new Float64Array(NS).fill(-1e9);
    for (const s of flat(g.d))
      for (let i = 1; i < s.length; i++) {
        const [x0, y0] = s[i - 1],
          [x1, y1] = s[i],
          n = Math.max(1, Math.ceil(Math.abs(y1 - y0) * NS * 2));
        for (let k = 0; k <= n; k++) {
          const x = x0 + ((x1 - x0) * k) / n,
            y = y0 + ((y1 - y0) * k) / n,
            j = Math.round(y * (NS - 1));
          if (j >= 0 && j < NS) {
            l[j] = Math.min(l[j], x);
            r[j] = Math.max(r[j], x);
          }
        }
      }
    return (prof[ch] = { l, r, w: g.w });
  };
  // espacamento optico: "bola rolando" pela borda de cada letra (reentrancia so conta ate 45 graus) e media que pesa mais onde as letras se aproximam
  const DEPTH = 0.3,
    BETA = 0.95,
    sm = {};
  const side = (ch, k) => {
    const id = ch + k;
    if (sm[id]) return sm[id];
    const p = profile(ch),
      raw = new Float64Array(NS),
      o = new Float64Array(NS);
    for (let j = 0; j < NS; j++) raw[j] = k == 'r' ? (p.r[j] < -1e8 ? 9 : p.w - p.r[j]) : p.l[j] > 1e8 ? 9 : p.l[j];
    for (let j = 0; j < NS; j++) {
      let m = 9;
      for (let i = 0; i < NS; i++) m = Math.min(m, raw[i] + (BETA * Math.abs(i - j)) / (NS - 1));
      o[j] = Math.min(DEPTH, m);
    }
    return (sm[id] = o);
  };
  const gap = (a, b, t) => {
    const A = side(a, 'r'),
      B = side(b, 'l');
    let lo = -0.5,
      hi = 2;
    const e = 0.12;
    const mean = (d) => {
      let q = 0;
      for (let j = 0; j < NS; j++) q += 1 / Math.pow(Math.max(0.02, d + A[j] + B[j] + e), 2);
      return Math.sqrt(NS / q) - e;
    };
    for (let i = 0; i < 30; i++) {
      const m = (lo + hi) / 2;
      mean(m) < t ? (lo = m) : (hi = m);
    }
    const d = (lo + hi) / 2;
    return Math.max(d, t * 0.4);
  };
  const split = (s) => {
    const o = [];
    for (const c of s.toUpperCase().normalize('NFD')) {
      if (/[\u0300-\u036f]/.test(c)) {
        if (o.length && AC[c]) o[o.length - 1].ac.push(c);
      } else o.push({ c: G[c] || c == ' ' ? c : '', ac: [] });
    }
    return o.filter((g) => g.c);
  };
  /* compoe uma linha. H=altura das maiusculas (mm, por fora do traco), s=traco (mm), track=espaco otico (fracao da altura), word=espaco entre palavras */
  function layout(str, { H, s, track = 0.42, word = 0.95 }) {
    const h = H - s,
      gl = split(str);
    let x = 0,
      prev = null,
      out = [];
    gl.forEach((g) => {
      if (g.c == ' ') {
        prev = null;
        x += word * h;
        return;
      }
      if (prev !== null) x += gap(prev, g.c, track) * h;
      out.push({ c: g.c, ac: g.ac, x, h, s });
      x += G[g.c].w * h;
      prev = g.c;
    });
    return { g: out, w: out.length ? out[out.length - 1].x + G[out[out.length - 1].c].w * h : 0, H, s };
  }
  // desenha: ox = eixo do traco mais a esquerda, by = linha de base por fora do traco (y para baixo). T converte mm->px
  function pathOf(line, ox, by, snap, par) {
    // par: traco com numero par de pixels encosta na divisa, impar no centro
    const cmds = [],
      q = snap ? (par ? (v) => Math.round(v / snap) * snap : (v) => (Math.round(v / snap - 0.5) + 0.5) * snap) : (v) => v;
    for (const g of line.g) {
      const gd = G[g.c],
        h = g.h,
        X0 = ox + g.x,
        Y0 = by - g.s / 2;
      let map = (x, y) => [X0 + x * h, Y0 - y * h];
      if (snap) {
        // encaixe na grade do laser: hastes, barras e extremos caem no centro dos pixels
        const ax = new Set([0, gd.w]),
          ay = new Set([0, 1]);
        const f = gd.d;
        let px = 0,
          py = 0;
        for (const c of f) {
          if (c[0] == 'L') {
            if (Math.abs(c[1] - px) < 1e-6) ax.add(c[1]);
            if (Math.abs(c[2] - py) < 1e-6) ay.add(c[2]);
          }
          if (c[0] != 'Z') {
            px = c[c.length - 2];
            py = c[c.length - 1];
          }
        }
        const S = (set, f0) => {
          const v = [...set].sort((a, b) => a - b),
            t = v.map((u) => f0(u));
          return (u) => {
            if (u <= v[0]) return t[0] + (f0(u, 1) - f0(v[0], 1));
            const n = v.length;
            if (u >= v[n - 1]) return t[n - 1] + (f0(u, 1) - f0(v[n - 1], 1));
            let i = 1;
            while (u > v[i]) i++;
            return t[i - 1] + ((t[i] - t[i - 1]) * (u - v[i - 1])) / (v[i] - v[i - 1]);
          };
        };
        const x0 = q(X0),
          y0 = q(Y0);
        const fx = S(ax, (u, raw) => (raw === 1 ? X0 + u * h : x0 + Math.round((u * h) / snap) * snap)),
          fy = S(ay, (u, raw) => (raw === 1 ? Y0 - u * h : y0 - Math.round((u * h) / snap) * snap));
        map = (x, y) => [fx(x), fy(y)];
      }
      const put = (d, dx = 0) => {
        for (const c of d) {
          if (c[0] == 'Z') {
            cmds.push(['Z']);
            continue;
          }
          const o = [c[0]];
          for (let i = 1; i < c.length; i += 2) {
            const p = map(c[i] + dx, c[i + 1]);
            o.push(p[0], p[1]);
          }
          cmds.push(o);
        }
      };
      put(gd.d);
      for (const a of g.ac) put(AC[a], CX[g.c] !== undefined ? CX[g.c] : gd.w / 2);
    }
    return cmds;
  }
  function draw(ctx, line, ox, by, { w = line.s, snap = 0, par = false } = {}) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = w;
    ctx.beginPath();
    const dots = [];
    for (const c of pathOf(line, ox, by, snap, par)) {
      if (c[0] == 'M') ctx.moveTo(c[1], c[2]);
      else if (c[0] == 'L') ctx.lineTo(c[1], c[2]);
      else if (c[0] == 'C') ctx.bezierCurveTo(...c.slice(1));
      else if (c[0] == 'Z') ctx.closePath();
      else dots.push(c);
    }
    ctx.stroke();
    for (const p of dots) {
      ctx.beginPath();
      ctx.arc(p[1], p[2], w * 0.68, 0, 7);
      ctx.fill();
    }
  }
  root.Letra = { G, AC, layout, draw, pathOf, gap, flat, split, arc };
})(typeof window !== 'undefined' ? window : globalThis);
