/* Padroes de linhas e pontos, para fundo e para textura. Medidas em mm; o zero e o meio da area pedida.
   Cada um e uma funcao que risca num papel branco; o que fica preto o laser queima. */
(function (root) {
  const D = root.Desenho,
    E = D.E,
    PD = {},
    TAU = Math.PI * 2;
  /* sorteio com semente: a mesma variacao sempre sai igual */
  const dado = (s) => {
    let a = (s * 2654435761) >>> 0 || 1;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  /* relevo macio e aleatorio, sem cara de grade: para as curvas de nivel e as montanhas. Vai de -1 a 1 */
  const terreno = (s) => {
    const g = (i, j, dx, dy) => {
        let n = Math.imul(i + 1013 * s, 374761393) + Math.imul(j + 71 * s, 668265263);
        n = Math.imul(n ^ (n >>> 13), 1274126177);
        const a = (((n ^ (n >>> 16)) >>> 0) / 4294967296) * TAU;
        return Math.cos(a) * dx + Math.sin(a) * dy;
      },
      u = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    return (x, y) => {
      const i = Math.floor(x),
        j = Math.floor(y),
        dx = x - i,
        dy = y - j,
        a = u(dx),
        b = u(dy);
      return 1.5 * ((g(i, j, dx, dy) * (1 - a) + g(i + 1, j, dx - 1, dy) * a) * (1 - b) + (g(i, j + 1, dx, dy - 1) * (1 - a) + g(i + 1, j + 1, dx - 1, dy - 1) * a) * b);
    };
  };
  const curva = (x, de, ate, passo, f) => {
    x.beginPath();
    for (let t = de; ; t += passo) {
      const q = Math.min(t, ate);
      t === de ? x.moveTo(...f(q)) : x.lineTo(...f(q));
      if (q >= ate) break;
    }
    x.stroke();
  };

  /* e = tamanho (1 e o natural), s = semente, W e H = meia largura e meia altura do que precisa cobrir */
  const FAZ = {
    guilhoche(x, W, H, { e, s }) {
      const alto = 9 * e,
        L = 15 * e,
        n = 9;
      for (let r = -Math.ceil(H / alto) - 1; r <= Math.ceil(H / alto) + 1; r++)
        for (let j = 0; j < n; j++) {
          const f = (TAU * j) / n + s;
          curva(x, -W, W, 0.35, (a) => [a, r * alto * 0.86 + (alto / 2) * Math.sin((TAU * a) / L + f) * (0.7 + 0.3 * Math.cos((TAU * a) / (L * 3.4) + r * 1.7 + s))]);
        }
    },
    rosacea(x, W, H, { e, s }) {
      const R = Math.min(W, H) * 0.96,
        n = Math.max(6, Math.round((R / 1.1) / e)),
        k = 6 + (s % 5) * 2;
      for (let j = 0; j < n; j++) {
        const u = (j + 0.5) / n;
        curva(x, 0, TAU, 0.012, (t) => {
          const p = R * (0.1 + 0.9 * u) * (1 + 0.11 * Math.cos(k * t + u * TAU * 1.5) * Math.min(1, u * 2.2)) * 0.93;
          return [p * Math.cos(t), p * Math.sin(t)];
        });
        if (u > 0.3)
          curva(x, 0, TAU, 0.012, (t) => {
            const p = R * (0.1 + 0.9 * u) * (1 + 0.11 * Math.cos(k * t - u * TAU * 1.5)) * 0.93;
            return [p * Math.cos(t), p * Math.sin(t)];
          });
      }
    },
    ondas(x, W, H, { e, s }) {
      const p = 1.15 * e,
        L = 26 * e;
      for (let y = -H - 5 * e, i = 0; y < H + 5 * e; y += p, i++) curva(x, -W, W, 0.4, (a) => [a, y + 2.6 * e * Math.sin((TAU * a) / L + i * 0.085 + s) + 0.9 * e * Math.sin((TAU * a) / (L * 0.43) - i * 0.05)]);
    },
    montanhas(x, W, H, { e, s }) {
      const f = terreno(s),
        p = 1.35 * e,
        alto = 13 * e;
      for (let y = -H + alto * 0.5, i = 0; y < H; y += p, i++) {
        const pt = (a) => {
          const m = Math.exp(-((a / (W * 0.46)) ** 4)), // chao dos lados, serra no meio
            v = Math.max(0, 0.42 + f(a / (6.5 * e) + 50, i * 0.31) + 0.5 * f(a / (2.7 * e) + 9, i * 0.47 + 20)) ** 1.5;
          return [a, y - alto * 0.52 * m * v - 0.12 * e * f(a / (1.6 * e), i * 1.7)];
        };
        const pinta = x.fillStyle;
        x.beginPath();
        x.moveTo(-W, y + alto);
        for (let a = -W; a <= W; a += 0.2) x.lineTo(...pt(a));
        x.lineTo(W, y + alto);
        x.fillStyle = '#fff'; // o que esta atras some
        x.fill();
        x.fillStyle = pinta;
        curva(x, -W, W, 0.2, pt);
      }
    },
    niveis(x, W, H, { e, s }) {
      const f = terreno(s + 3),
        g = 0.4,
        k = 1 / (17 * e),
        nx = Math.ceil((2 * W) / g) + 1,
        ny = Math.ceil((2 * H) / g) + 1,
        v = new Float32Array(nx * ny);
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const X = (-W + i * g) * k + 40,
            Y = (-H + j * g) * k + 40,
            a = X + 0.55 * f(X * 0.8 + 11, Y * 0.8), // entorta o mapa: curvas de rio, nao bolhas
            b = Y + 0.55 * f(X * 0.8, Y * 0.8 + 23);
          v[j * nx + i] = f(a, b) + 0.22 * f(a * 2.3 + 5, b * 2.3);
        }
      x.beginPath();
      for (let n = -1.05; n < 1.05; n += 0.088)
        for (let j = 0; j < ny - 1; j++)
          for (let i = 0; i < nx - 1; i++) {
            const o = j * nx + i,
              a = v[o] - n,
              b = v[o + 1] - n,
              c = v[o + nx + 1] - n,
              d = v[o + nx] - n,
              q = (a > 0) | ((b > 0) << 1) | ((c > 0) << 2) | ((d > 0) << 3);
            if (q === 0 || q === 15) continue;
            const X = -W + i * g,
              Y = -H + j * g,
              t = [X + (g * a) / (a - b), Y],
              r = [X + g, Y + (g * b) / (b - c)],
              u = [X + (g * d) / (d - c), Y + g],
              l = [X, Y + (g * a) / (a - d)],
              risca = (p, w) => (x.moveTo(...p), x.lineTo(...w));
            if (q === 1 || q === 14) risca(l, t);
            else if (q === 2 || q === 13) risca(t, r);
            else if (q === 4 || q === 11) risca(r, u);
            else if (q === 8 || q === 7) risca(u, l);
            else if (q === 3 || q === 12) risca(l, r);
            else if (q === 6 || q === 9) risca(t, u);
            else if (q === 5) risca(l, t), risca(r, u);
            else risca(t, r), risca(u, l);
          }
      x.stroke();
    },
    raios(x, W, H, { e, s }) {
      const R = Math.hypot(W, H) * 1.5,
        n = Math.max(12, Math.round(96 / e)),
        r0 = Math.max(2.2, (n * 0.32) / TAU);
      for (let i = 0; i < n; i++) {
        const a = (TAU * (i + 0.5)) / n,
          d = i % 2 ? r0 * 1.9 : r0;
        x.beginPath();
        x.moveTo(d * Math.cos(a), d * Math.sin(a));
        x.lineTo(R * Math.cos(a), R * Math.sin(a));
        x.stroke();
      }
    },
    circulos(x, W, H, { e }) {
      const R = Math.hypot(W, H) * 1.4;
      for (let r = 1.1 * e; r < R; r += 1.1 * e) {
        x.beginPath();
        x.arc(0, 0, r, 0, TAU);
        x.stroke();
      }
    },
    riscas(x, W, H, { e }) {
      for (let y = -H; y <= H; y += 0.8 * e) {
        x.beginPath();
        x.moveTo(-W, y);
        x.lineTo(W, y);
        x.stroke();
      }
    },
    losangos(x, W, H, { e }) {
      const R = Math.hypot(W, H);
      for (const a of [30, -30]) {
        x.save();
        x.rotate((a * Math.PI) / 180);
        for (let y = -R; y <= R; y += 1.7 * e) {
          x.beginPath();
          x.moveTo(-R, y);
          x.lineTo(R, y);
          x.stroke();
        }
        x.restore();
      }
    },
    colmeia(x, W, H, { e }) {
      const l = 1.9 * e,
        a = l * Math.sqrt(3),
        k = 0.86; // cada celula fica solta da vizinha
      for (let j = -Math.ceil(H / (1.5 * l)) - 1; j <= Math.ceil(H / (1.5 * l)) + 1; j++)
        for (let i = -Math.ceil(W / a) - 1; i <= Math.ceil(W / a) + 1; i++) {
          const X = (i + (j & 1 ? 0.5 : 0)) * a,
            Y = j * 1.5 * l;
          x.beginPath();
          for (let q = 0; q < 6; q++) x.lineTo(X + l * k * Math.sin((TAU * q) / 6), Y + l * k * Math.cos((TAU * q) / 6));
          x.closePath();
          x.stroke();
        }
    },
    leques(x, W, H, { e }) {
      const R = 4.4 * e;
      for (let j = -Math.ceil(H / (R / 2)) - 2; j <= Math.ceil(H / (R / 2)) + 3; j++)
        for (let i = -Math.ceil(W / (2 * R)) - 1; i <= Math.ceil(W / (2 * R)) + 1; i++) {
          const X = (2 * i + (j & 1)) * R,
            Y = (j * R) / 2;
          const c = x.fillStyle;
          x.fillStyle = '#fff';
          x.beginPath();
          x.arc(X, Y, R, 0, TAU);
          x.fill();
          x.fillStyle = c;
          for (let k = 1; k > 0.18; k -= 0.235) {
            x.beginPath();
            x.arc(X, Y, R * k, 0, TAU);
            x.stroke();
          }
        }
    },
    facetas(x, W, H, { e, s }) {
      const r = dado(s + 9),
        g = 8.5 * e,
        nx = Math.ceil((2 * W) / g) + 3,
        ny = Math.ceil((2 * H) / g) + 3,
        P = [];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) P.push([-W + (i - 1 + (j & 1 ? 0.5 : 0) + 0.62 * (r() - 0.5)) * g, -H + (j - 1 + 0.62 * (r() - 0.5)) * g]);
      const tri = [];
      for (let j = 0; j < ny - 1; j++)
        for (let i = 0; i < nx - 1; i++) {
          const a = P[j * nx + i],
            b = P[j * nx + i + 1],
            c = P[(j + 1) * nx + i],
            d = P[(j + 1) * nx + i + 1];
          j & 1 ? tri.push([a, b, d], [a, d, c]) : tri.push([a, b, c], [b, d, c]);
        }
      for (const [a, b, c] of tri) {
        x.save();
        x.beginPath();
        x.moveTo(...a);
        x.lineTo(...b);
        x.lineTo(...c);
        x.closePath();
        const luz = r(),
          passo = luz < 0.24 ? 0 : 0.42 + (1 - luz) * 1.25,
          m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
        x.stroke();
        if (passo) {
          x.clip();
          x.translate(...m);
          x.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
          for (let y = -g * 1.6; y < g * 1.6; y += passo) {
            x.beginPath();
            x.moveTo(-g * 1.8, y);
            x.lineTo(g * 1.8, y);
            x.stroke();
          }
        }
        x.restore();
      }
    },
    circuito(x, W, H, { e, s }) {
      const r = dado(s + 5),
        g = 1.55 * e,
        nx = Math.floor((2 * W) / g),
        ny = Math.floor((2 * H) / g),
        o = new Uint8Array((nx + 1) * (ny + 1)),
        livre = (i, j) => i >= 0 && j >= 0 && i <= nx && j <= ny && !o[j * (nx + 1) + i],
        R = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]],
        ponto = (i, j) => [-W + i * g, -H + j * g];
      for (let t = 0; t < nx * ny * 0.6; t++) {
        let i = Math.floor(r() * (nx + 1)),
          j = Math.floor(r() * (ny + 1));
        if (!livre(i, j)) continue;
        let d = Math.floor(r() * 4) * 2;
        const c = [[i, j]],
          n = 3 + Math.floor(r() * r() * 26);
        o[j * (nx + 1) + i] = 1;
        for (let k = 0; k < n; k++) {
          if (d & 1) d = (d + (r() < 0.5 ? 1 : 7)) % 8; // depois da diagonal, volta a reto
          else if (r() < 0.2) d = (d + (r() < 0.5 ? 1 : 7)) % 8;
          const a = i + R[d][0],
            b = j + R[d][1];
          if (!livre(a, b) || (d & 1 && !livre(a, j) && !livre(i, b))) break;
          (i = a), (j = b);
          o[j * (nx + 1) + i] = 1;
          c.push([i, j]);
        }
        const q = 0.36 * e;
        if (c.length > 2) {
          x.beginPath();
          c.forEach((p, k) => {
            const [X, Y] = ponto(...p);
            if (k === 0 || k === c.length - 1) {
              const [u, v] = ponto(...c[k ? k - 1 : 1]),
                l = Math.hypot(u - X, v - Y);
              k ? x.lineTo(X + ((u - X) * q) / l, Y + ((v - Y) * q) / l) : x.moveTo(X + ((u - X) * q) / l, Y + ((v - Y) * q) / l);
            } else x.lineTo(X, Y);
          });
          x.stroke();
          for (const p of [c[0], c[c.length - 1]]) x.beginPath(), x.arc(...ponto(...p), q, 0, TAU), x.stroke();
        }
      }
    },
    micro(x, W, H, { e, texto }) {
      const h = 1.05 * e,
        t = (String(texto || '').trim() || 'SEU TEXTO').toUpperCase() + '  ·  ',
        l = root.Letra.layout(t, { H: h, s: 0.1, track: 0.55 }),
        w = l.w + 0.6 * h;
      for (let y = -H - h, j = 0; y < H + 2 * h; y += h * 1.95, j++) for (let a = -W - w - ((j * w * 0.382) % w); a < W; a += w) root.Letra.draw(x, l, a, y + h, { w: x.lineWidth });
    },
  };

  /* estes sao contas por ponto, sem risco */
  const CONTA = {
    /* sarja de fibra: cada fio passa por cima de dois e por baixo de dois */
    carbono: (o) => {
      const c = 1.55 * o.e,
        p = 5;
      return (x, y) => {
        const i = Math.floor(x / c),
          j = Math.floor(y / c),
          u = x / c - i,
          v = y / c - j,
          k = (((i + j) % 4) + 4) % 4,
          deitado = k < 2,
          longo = deitado ? (k + u) / 2 : (k - 2 + v) / 2,
          largo = deitado ? v : u,
          luz = (0.16 + 0.84 * Math.sin(Math.PI * longo) ** 1.3) * Math.min(1, Math.sin(Math.PI * largo) * 1.9) * (deitado ? 1 : 0.55),
          q = Math.floor((deitado ? y : x) / E);
        return (((q % p) + p) % p) + 0.5 < luz * p;
      };
    },
    pontos: (o) => {
      const p = 1.25 * o.e,
        s3 = Math.sqrt(3) / 2;
      return (x, y, f) => {
        const j = Math.round(y / (p * s3)),
          dx = x - (Math.round(x / p - (j & 1) / 2) + (j & 1) / 2) * p,
          dy = y - j * p * s3;
        return Math.hypot(dx, dy) < p * 0.46 * Math.sqrt(f) * o.peso;
      };
    },
    grao: () => null,
  };

  PD.lista = [
    { id: 'guilhoche', nome: 'Guilhochê' },
    { id: 'rosacea', nome: 'Rosácea' },
    { id: 'ondas', nome: 'Ondas' },
    { id: 'montanhas', nome: 'Montanhas' },
    { id: 'niveis', nome: 'Curvas de nível' },
    { id: 'facetas', nome: 'Facetas' },
    { id: 'leques', nome: 'Leques' },
    { id: 'raios', nome: 'Raios' },
    { id: 'circulos', nome: 'Círculos' },
    { id: 'riscas', nome: 'Riscas' },
    { id: 'losangos', nome: 'Losangos' },
    { id: 'colmeia', nome: 'Colmeia' },
    { id: 'carbono', nome: 'Carbono' },
    { id: 'pontos', nome: 'Pontos' },
    { id: 'grao', nome: 'Grão' },
    { id: 'circuito', nome: 'Circuito' },
    { id: 'micro', nome: 'Microtexto' },
  ];
  PD.nome = (id) => PD.lista.find((p) => p.id === id)?.nome || 'Padrão';
  PD.sorteia = new Set(['guilhoche', 'rosacea', 'ondas', 'montanhas', 'niveis', 'facetas', 'circuito']); // tem outras versoes
  PD.gira = new Set(['guilhoche', 'ondas', 'montanhas', 'niveis', 'facetas', 'riscas', 'losangos', 'colmeia', 'leques', 'carbono', 'pontos', 'micro', 'circuito']);
  PD.centro = new Set(['rosacea', 'raios', 'circulos', 'montanhas']); // tem um meio que da para tirar do lugar

  /* para onde o padrao some. u e v vao de -1 a 1 dentro da area */
  const SOME = {
    nada: () => 1,
    esq: (u) => (u + 1) / 2,
    dir: (u) => (1 - u) / 2,
    cima: (u, v) => (v + 1) / 2,
    baixo: (u, v) => (1 - v) / 2,
    meio: (u, v) => Math.hypot(u, v) / 1.15,
    beira: (u, v) => 1 - Math.max(Math.abs(u) ** 1.5, Math.abs(v) ** 1.5),
  };
  PD.SOME = [['nada', 'Não'], ['esq', 'À esquerda'], ['dir', 'À direita'], ['cima', 'Em cima'], ['baixo', 'Embaixo'], ['meio', 'No meio'], ['beira', 'Nas beiras']];

  PD.PADRAO = { esc: 50, fio: 2, graus: 0, sem: 1, some: 'nada', cx: 0, cy: 0 };
  /* o padrao numa area em pontos { x, y, w, h }. o: desenho, esc (0 a 100), fio (pontos), graus, sem, some, texto, cx e cy (em % da meia area) */
  PD.pinta = (id, a, opc, lim) => {
    const o = { ...PD.PADRAO, ...opc },
      e = Math.pow(2, (o.esc - 50) / 25), // 0 e um quarto, 100 e quatro vezes
      W = (a.w * E) / 2,
      H = (a.h * E) / 2,
      X = a.x * E + W,
      Y = a.y * E + H,
      g = (o.graus * Math.PI) / 180,
      dx = (W * o.cx) / 100,
      dy = (H * o.cy) / 100,
      some = SOME[o.some] || SOME.nada,
      f = FAZ[id];
    let r;
    if (f) {
      // girado, precisa cobrir ate a quina; com o meio fora do lugar, ate o lado mais longe
      const c = Math.abs(Math.cos(g)),
        s = Math.abs(Math.sin(g)),
        w = W + Math.abs(dx),
        h = H + Math.abs(dy);
      r = D.pinta(
        X - W,
        Y - H,
        X + W,
        Y + H,
        (x) => {
          x.translate(X + dx, Y + dy);
          x.rotate(g);
          x.lineWidth = o.fio * E;
          x.lineCap = x.lineJoin = 'round';
          f(x, w * c + h * s + 0.5, w * s + h * c + 0.5, { e, s: o.sem, texto: o.texto });
        },
        lim,
      );
    } else {
      r = { x: Math.max(0, Math.round(a.x)), y: Math.max(0, Math.round(a.y)) };
      r.w = Math.max(1, Math.min(lim[0], Math.round(a.x + a.w)) - r.x);
      r.h = Math.max(1, Math.min(lim[1], Math.round(a.y + a.h)) - r.y);
      r.m = new Uint8Array(r.w * r.h);
      const q = CONTA[id]({ e, peso: 0.5 + o.fio * 0.17 }),
        c = Math.cos(g),
        s = Math.sin(g);
      for (let j = 0, p = 0; j < r.h; j++)
        for (let i = 0; i < r.w; i++, p++) {
          const x = (r.x + i + 0.5) * E - X - dx,
            y = (r.y + j + 0.5) * E - Y - dy;
          if (id === 'grao') {
            const v = some((x + dx) / W, (y + dy) / H) * (0.1 + 0.11 * o.fio);
            r.m[p] = v > D.sorteio(r.x + i, r.y + j) ? 1 : 0;
          } else r.m[p] = q(x * c + y * s, -x * s + y * c, id === 'pontos' ? Math.max(0, Math.min(1, some((x + dx) / W, (y + dy) / H))) : 1) ? 1 : 0;
        }
      if (id === 'grao' || id === 'pontos') return r;
    }
    if (o.some !== 'nada') {
      for (let j = 0, p = 0; j < r.h; j++)
        for (let i = 0; i < r.w; i++, p++)
          if (r.m[p]) {
            const v = some(((r.x + i + 0.5) * E - X) / W, ((r.y + j + 0.5) * E - Y) / H);
            if (Math.max(0, Math.min(1, v * 1.35 - 0.1)) < D.sorteio(r.x + i, r.y + j)) r.m[p] = 0;
          }
    }
    return r;
  };
  root.Padroes = PD;
})(window);
