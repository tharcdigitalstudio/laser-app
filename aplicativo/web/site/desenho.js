/* Do desenho aos pontos do laser. Cada parte do cartao vira um mapa de pontos de 0,05 mm (1 = queima) com o acabamento escolhido. */
(function (root) {
  const A = root.Arte,
    E = 0.05, // um ponto, em mm
    CW = A.W / E,
    CH = A.H / E,
    ALCANCE = 78 / E; // o laser para a 78 mm da borda esquerda da chapa
  const D = { E, CW, CH, ALCANCE };

  /* ruido azul 64 x 64: grao fino sem manchas */
  let azul;
  const ruido = () => {
    if (!azul) {
      const s = atob(root.AZUL);
      azul = Uint8Array.from(s, (c) => c.charCodeAt(0));
    }
    return azul;
  };
  /* sorteio que sempre da o mesmo resultado para o mesmo lugar */
  const sorte = (a, b) => {
    let h = (a * 374761393 + b * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  /* pinta com o dobro da resolucao e reduz para a grade do laser: a mesma regra dos arquivos de gravacao.
     lim = ate onde vale, em pontos: a chapa, cortada no que o laser alcanca */
  const pinta = (x0, y0, x1, y1, f, lim = [ALCANCE, CH]) => {
    const X = Math.max(0, Math.floor(x0 / E)),
      Y = Math.max(0, Math.floor(y0 / E)),
      w = Math.min(lim[0], Math.ceil(x1 / E)) - X,
      h = Math.min(lim[1], Math.ceil(y1 / E)) - Y;
    if (w < 1 || h < 1) return { x: X, y: Y, w: 1, h: 1, m: new Uint8Array(1) };
    const c = document.createElement('canvas');
    c.width = 2 * w;
    c.height = 2 * h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.setTransform(40, 0, 0, 40, -2 * X, -2 * Y);
    x.fillStyle = x.strokeStyle = '#000';
    f(x);
    const d = x.getImageData(0, 0, 2 * w, 2 * h).data,
      m = new Uint8Array(w * h);
    for (let j = 0, p = 0; j < h; j++)
      for (let i = 0; i < w; i++, p++) {
        const a = 4 * (2 * j * 2 * w + 2 * i),
          b = a + 8 * w;
        m[p] = (d[a] < 128) + (d[a + 4] < 128) + (d[b] < 128) + (d[b + 4] < 128) > 1 ? 1 : 0;
      }
    return { x: X, y: Y, w, h, m };
  };

  /* so o retangulo que tem desenho: e o que o laser percorre */
  const apara = (r) => {
    let a = r.w,
      b = -1,
      c = r.h,
      d = -1;
    for (let j = 0, p = 0; j < r.h; j++)
      for (let i = 0; i < r.w; i++, p++)
        if (r.m[p]) {
          if (i < a) a = i;
          if (i > b) b = i;
          if (j < c) c = j;
          d = j;
        }
    if (b < 0) return null;
    const w = b - a + 1,
      h = d - c + 1,
      m = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) m.set(r.m.subarray((c + j) * r.w + a, (c + j) * r.w + a + w), j * w);
    return { x: r.x + a, y: r.y + c, w, h, m };
  };

  /* ---- formas ---- */
  const inteiro = (cs) =>
    cs.map((c) => {
      let x = 0,
        y = 0;
      const P = [];
      for (let i = 0; i < c.length; i += 2) {
        x += c[i];
        y += c[i + 1];
        P.push([x * 0.002, y * 0.002]);
      }
      return P;
    });
  const curva = (cs, k = 1, dx = 0, dy = 0) => {
    const p = new Path2D();
    for (const c of cs) {
      const n = c.length,
        q = (i) => [c[i][0] * k + dx, c[i][1] * k + dy],
        M = (i) => {
          const a = q(i),
            b = q((i + 1) % n);
          return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        };
      p.moveTo(...M(n - 1));
      for (let i = 0; i < n; i++) p.quadraticCurveTo(...q(i), ...M(i));
      p.closePath();
    }
    return p;
  };
  const caixa = (cs) => {
    let a = [1e9, 1e9, -1e9, -1e9];
    for (const c of cs) for (const [x, y] of c) a = [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)];
    return a;
  };
  let forma;
  const formas = () => {
    if (forma) return forma;
    const m = inteiro(root.MARCAP),
      v = inteiro(root.VERSOP),
      b = caixa(m),
      g = caixa(v),
      k = (g[3] - g[1]) / (b[3] - b[1]),
      dx = (g[0] + g[2]) / 2 - (k * (b[0] + b[2])) / 2,
      dy = g[1] - k * b[1];
    const [corpo, bola] = m;
    // no verso, a esfera sao os dois contornos que ficam dentro da caixa dela
    const e = caixa([bola]).map((q, i) => q * k + (i % 2 ? dy : dx)),
      dentro = (c) => {
        const q = caixa([c]);
        return q[0] > e[0] - 0.9 && q[1] > e[1] - 0.9 && q[2] < e[2] + 0.9 && q[3] < e[3] + 0.9 && q[2] - q[0] > 3;
      };
    return (forma = {
      frente: { corpo: curva([corpo, bola]), caixa: b },
      verso: { corpo: curva([corpo], k, dx, dy), bola: curva([bola], k, dx, dy), caixa: g, bolaCaixa: e },
      linhas: curva(v.filter((c) => !dentro(c))),
      esfera: curva(v.filter(dentro)),
    });
  };
  D.formas = formas;
  const cheia = (x, p, recuo) => {
    x.fill(p);
    if (!recuo) return;
    x.strokeStyle = '#fff';
    x.lineJoin = 'round';
    x.lineWidth = 2 * recuo;
    x.stroke(p);
  };

  /* ---- acabamentos ---- */

  /* altura de um volume inflado dentro da forma: a base do reflexo cromado */
  const infla = (r, passo) => {
    const w = Math.ceil(r.w / passo) + 2,
      h = Math.ceil(r.h / passo) + 2,
      d = new Uint8Array(w * h),
      u = new Float32Array(w * h);
    for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) if (r.m[j * r.w + i]) d[(((j / passo) | 0) + 1) * w + ((i / passo) | 0) + 1]++;
    const cheio = (passo * passo) / 2;
    const volta = Math.min(500, 60 + 3 * Math.max(w, h)),
      o = 1.9;
    for (let k = 0; k < volta; k++)
      for (let j = 1; j < h - 1; j++)
        for (let i = 1 + ((j + k) & 1); i < w - 1; i += 2) {
          const p = j * w + i;
          if (d[p] >= cheio) u[p] += o * (0.25 * (u[p - 1] + u[p + 1] + u[p - w] + u[p + w] + 1) - u[p]);
        }
    let mx = 0;
    for (let p = 0; p < u.length; p++) {
      u[p] = Math.sqrt(Math.max(0, u[p]));
      if (u[p] > mx) mx = u[p];
    }
    return { w, h, u, mx };
  };
  const mistura = (a, b, t) => a + (b - a) * t,
    suave = (a, b, x) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
  /* o ceu e o chao que o metal polido reflete: claro em cima, horizonte preto, chao que volta a clarear */
  const reflexo = (t, pequeno) => {
    if (pequeno) return t > 0.05 ? 1 : mistura(0, 1, suave(-0.2, -0.46, t)); // em peca pequena, so o horizonte
    if (t > 0.04) return mistura(1, 0.36, suave(0.1, 0.8, t)) + 0.6 * suave(0.72, 1, t);
    return mistura(0.02, 1, suave(-0.02, -0.85, t));
  };
  /* distancia ate a borda, em pontos, so ate onde interessa */
  const beira = (r, n) => {
    const { w, h, m } = r,
      d = new Uint8Array(w * h);
    for (let k = 1; k <= n; k++)
      for (let j = 0, p = 0; j < h; j++)
        for (let i = 0; i < w; i++, p++)
          if (m[p] && !d[p]) {
            const f = (a, b) => (a < 0 || b < 0 || a >= w || b >= h ? 0 : m[b * w + a] ? d[b * w + a] || 99 : 0);
            if (Math.min(f(i - 1, j), f(i + 1, j), f(i, j - 1), f(i, j + 1)) === k - 1) d[p] = k;
          }
    return d; // 1 = na borda; 0 = longe dela
  };
  const cromado = (r) => {
    const passo = Math.max(1, Math.round(Math.max(r.w, r.h) / 190)),
      { w, h, u, mx } = infla(r, passo),
      R = ruido(),
      s = new Float32Array(r.w * r.h);
    // alisa a altura antes de tirar a inclinacao
    const v = new Float32Array(u);
    for (let k = 0; k < 2; k++) {
      const q = Float32Array.from(v);
      for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) v[j * w + i] = (4 * q[j * w + i] + q[j * w + i - 1] + q[j * w + i + 1] + q[j * w + i - w] + q[j * w + i + w]) / 8;
    }
    const pega = (x, y) => {
      const i = Math.max(0, Math.min(w - 2, x | 0)),
        j = Math.max(0, Math.min(h - 2, y | 0)),
        a = x - i,
        b = y - j,
        p = j * w + i;
      return (v[p] * (1 - a) + v[p + 1] * a) * (1 - b) + (v[p + w] * (1 - a) + v[p + w + 1] * a) * b;
    };
    const pequeno = r.h < 260,
      fio = beira(r, 2),
      forca = pequeno ? 2.2 : 1.9; // quanto o volume se curva
    for (let j = 0; j < r.h; j++)
      for (let i = 0; i < r.w; i++) {
        const x = (i + 0.5) / passo + 0.5,
          y = (j + 0.5) / passo + 0.5,
          gx = (pega(x + 0.7, y) - pega(x - 0.7, y)) / 1.4,
          gy = (pega(x, y + 0.7) - pega(x, y - 0.7)) / 1.4,
          z = 1 / Math.sqrt(1 + forca * forca * (gx * gx + gy * gy)),
          nx = -gx * forca * z,
          ny = -gy * forca * z;
        // para onde o olhar bate: para cima e positivo
        const t = -(2 * z * ny) * 0.96 + 2 * z * nx * 0.28 + 0.1 * Math.sin((3.1 * i) / r.w + 1);
        s[j * r.w + i] = fio[j * r.w + i] ? 1 : reflexo(Math.max(-1, Math.min(1, t)), pequeno); // a borda fica inteira
      }
    return tinge(r, (i, j) => s[j * r.w + i], R);
  };
  /* tom em pontos de 0,1 mm, com ruido azul */
  const tinge = (r, tom, R) => {
    const m = new Uint8Array(r.w * r.h);
    for (let j = 0; j < r.h; j++)
      for (let i = 0; i < r.w; i++) {
        const p = j * r.w + i;
        if (!r.m[p]) continue;
        const a = (r.x + i) >> 1,
          b = (r.y + j) >> 1,
          t = tom(i, j);
        m[p] = t > (R[((b & 63) << 6) | (a & 63)] + 0.5) / 256 ? 1 : 0;
      }
    return m;
  };
  const jateado = (r, c) => tinge(r, () => c.cobre / 100, ruido());
  /* riscos longos e desiguais, na direcao escolhida, com 0,1 mm de grossura; entre eles sobra o preto */
  const escovado = (r, c) => {
    const m = new Uint8Array(r.w * r.h),
      g = (c.graus * Math.PI) / 180,
      cs = Math.cos(g),
      sn = Math.sin(g),
      corte = 1 - c.cobre / 100,
      onda = (k, u, L, s) => {
        const q = u / L + 53 * sorte(k, s),
          n = Math.floor(q),
          t = q - n;
        return mistura(sorte(k + 977 * s, n), sorte(k + 977 * s, n + 1), t * t * (3 - 2 * t));
      };
    // o corte sai da propria mistura, para a cobertura pedida ser a que aparece
    const prova = [];
    for (let i = 0; i < 3000; i++) prova.push(0.5 * onda(i % 71, i * 17, 130, 1) + 0.32 * onda(i % 71, i * 17, 38, 2) + 0.18 * sorte(i % 71, 3));
    prova.sort((x, y) => x - y);
    const lim = prova[Math.floor(corte * prova.length)];
    for (let j = 0; j < r.h; j++)
      for (let i = 0; i < r.w; i++) {
        const p = j * r.w + i;
        if (!r.m[p]) continue;
        const X = r.x + i + 0.5,
          Y = r.y + j + 0.5,
          u = X * cs - Y * sn,
          k = Math.floor((X * sn + Y * cs) / 2);
        if (0.5 * onda(k, u, 130, 1) + 0.32 * onda(k, u, 38, 2) + 0.18 * sorte(k, 3) >= lim) m[p] = 1;
      }
    return m;
  };

  /* linhas que acompanham o volume da forma, como numa cedula: mais grossas do lado da luz */
  const relevo = (r, c) => {
    const passo = Math.max(1, Math.round(Math.max(r.w, r.h) / 190)),
      { w, h, u, mx } = infla(r, passo),
      m = new Uint8Array(r.w * r.h),
      p = c.passo || 7, // de uma linha a outra, em pontos
      A = Math.min(46, 0.42 * Math.min(r.w, r.h)) / (mx || 1),
      v = new Float32Array(u);
    for (let k = 0; k < 3; k++) {
      const q = Float32Array.from(v);
      for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) v[j * w + i] = (4 * q[j * w + i] + q[j * w + i - 1] + q[j * w + i + 1] + q[j * w + i - w] + q[j * w + i + w]) / 8;
    }
    const pega = (x, y) => {
      const i = Math.max(0, Math.min(w - 2, x | 0)),
        j = Math.max(0, Math.min(h - 2, y | 0)),
        a = x - i,
        b = y - j,
        o = j * w + i;
      return (v[o] * (1 - a) + v[o + 1] * a) * (1 - b) + (v[o + w] * (1 - a) + v[o + w + 1] * a) * b;
    };
    for (let j = 0; j < r.h; j++)
      for (let i = 0; i < r.w; i++) {
        const o = j * r.w + i;
        if (!r.m[o]) continue;
        const x = (i + 0.5) / passo + 0.5,
          y = (j + 0.5) / passo + 0.5,
          H = pega(x, y),
          gx = ((pega(x + 0.6, y) - pega(x - 0.6, y)) / 1.2 / passo) * A,
          gy = ((pega(x, y + 0.6) - pega(x, y - 0.6)) / 1.2 / passo) * A,
          f = (r.y + j + 0.5 + A * H) / p,
          d = Math.abs(f - Math.floor(f) - 0.5) * p,
          g = Math.sqrt(gx * gx + (1 + gy) * (1 + gy)) || 1e-3,
          luz = Math.max(0, Math.min(1, 0.5 + 0.55 * gy + 0.25 * gx));
        if (d / g < mistura(0.9, p * 0.34, luz)) m[o] = 1;
      }
    return m;
  };

  /* tom em desenho de pontos redondos ou de linhas; o tom vem em r.t, de 0 a 255 */
  const PASSOS = { fina: 8, media: 11, grossa: 16 };
  const graoFoto = (r) => tinge({ ...r, m: r.t }, (i, j) => (r.t[j * r.w + i] + 0.5) / 256, ruido());
  const pontosFoto = (r, c) => {
    const m = new Uint8Array(r.w * r.h),
      p = PASSOS[c.trama] || 11,
      a = ((c.graus ?? 45) * Math.PI) / 180,
      k = (2 * Math.PI) / p,
      cs = Math.cos(a) * k,
      sn = Math.sin(a) * k;
    // a mesma area de metal que o tom pede: o corte sai da distribuicao da propria trama
    const v = [];
    for (let i = 0; i < 128; i++) for (let j = 0; j < 128; j++) v.push(Math.cos((i / 128) * 2 * Math.PI) + Math.cos((j / 128) * 2 * Math.PI));
    v.sort((x, y) => x - y);
    const corte = Float32Array.from({ length: 256 }, (_, t) => v[Math.min(v.length - 1, Math.floor((1 - t / 255) * v.length))]);
    for (let j = 0; j < r.h; j++)
      for (let i = 0; i < r.w; i++) {
        const o = j * r.w + i,
          t = r.t[o];
        if (t < 10) continue;
        const X = r.x + i + 0.5,
          Y = r.y + j + 0.5;
        if (t > 245 || Math.cos(X * cs + Y * sn) + Math.cos(-X * sn + Y * cs) >= corte[t]) m[o] = 1;
      }
    return m;
  };
  const linhasFoto = (r, c) => {
    const m = new Uint8Array(r.w * r.h),
      R = ruido(),
      p = PASSOS[c.trama] ? Math.round(PASSOS[c.trama] * 0.75) : 8,
      a = ((c.graus ?? 0) * Math.PI) / 180,
      cs = Math.cos(a),
      sn = Math.sin(a);
    for (let j = 0; j < r.h; j++)
      for (let i = 0; i < r.w; i++) {
        const o = j * r.w + i,
          t = r.t[o] / 255;
        if (t < 0.08) continue;
        const f = ((r.x + i + 0.5) * sn + (r.y + j + 0.5) * cs) / p,
          d = Math.abs(f - Math.floor(f) - 0.5) * p; // distancia ate o eixo da linha
        const s = (R[(((r.y + j) & 63) << 6) | (((r.x + i) >> 1) & 63)] + 0.5) / 256 - 0.5;
        if (d < Math.max(0.75, t > 0.97 ? p : Math.min(t * p * 0.5, p * 0.5 - 0.75) + s * 0.95)) m[o] = 1;
      }
    return m;
  };

  D.ACABAMENTOS = {
    pronto: { nome: 'Original', dica: 'Como foi desenhado.' },
    liso: { nome: 'Liso', dica: 'Tira toda a cor. É o metal limpo.' },
    cromado: { nome: 'Cromado', dica: 'Claros e escuros imitam o reflexo de metal polido.' },
    escovado: { nome: 'Escovado', dica: 'Riscos longos, com o preto entre eles.', cobre: 62, graus: 0 },
    jateado: { nome: 'Jateado', dica: 'Grão fino e uniforme.', cobre: 66 },
    relevo: { nome: 'Relevo', dica: 'Linhas que acompanham o volume.' },
    grao: { nome: 'Grão', dica: 'Pontinhos soltos. O que guarda mais detalhe.', foto: true },
    pontos: { nome: 'Pontos', dica: 'Pontos maiores no claro e menores no escuro.', foto: true, graus: 45, trama: 'media' },
    linhas: { nome: 'Linhas', dica: 'Linhas que engrossam no claro, como numa cédula.', foto: true, graus: 0, trama: 'media' },
    esboco: { nome: 'Esboço', dica: 'Só os traços da foto, como a lápis.', foto: true },
    contorno: { nome: 'Contorno', dica: 'Só a beira do desenho. O meio fica com a cor da chapa.', borda: 4, afasta: 0 },
    degrade: { nome: 'Degradê', dica: 'Some aos poucos em pontinhos.', esvai: 'baixo', beira: 0 },
    padrao: { nome: 'Padrão', dica: 'Preenche com linhas, ondas, carbono e outros.', desenho: 'riscas', esc: 40, risco: 3, graus: 0, sem: 1, beira: 2 },
  };
  /* tudo o que muda o resultado de uma textura */
  D.AJUSTES = ['cobre', 'graus', 'trama', 'borda', 'afasta', 'esvai', 'beira', 'desenho', 'esc', 'risco', 'sem', 'micro', 'linha'];
  D.selo = (c) => [c.acab, ...D.AJUSTES.map((k) => c[k])];

  /* fio de metal na beira, com n pontos de largura */
  const beirada = (r, n) => {
    const d = D.distancia(r.m, r.w, r.h, 0, true),
      m = new Uint8Array(r.w * r.h);
    for (let p = 0; p < m.length; p++) if (r.m[p] && d[p] <= n * 5) m[p] = 1;
    return m;
  };
  const contornado = (r, c) => {
    const e = c.borda || 4,
      a = c.afasta || 0;
    if (!a) return beirada(r, e);
    // dois fios: o da beira e outro para dentro
    const d = D.distancia(r.m, r.w, r.h, 0, true),
      m = new Uint8Array(r.w * r.h);
    for (let p = 0; p < m.length; p++) if (r.m[p] && (d[p] <= e * 5 || (d[p] > (e + a) * 5 && d[p] <= (2 * e + a) * 5))) m[p] = 1;
    return m;
  };
  const dePadrao = (r, c) => {
    const P = root.Padroes.pinta(c.acab === 'degrade' ? 'grao' : c.desenho, r, c.acab === 'degrade' ? { some: c.esvai, fio: 9 } : { esc: c.esc, fio: c.risco, graus: c.graus, sem: c.sem, texto: c.micro }, [r.x + r.w, r.y + r.h]),
      m = new Uint8Array(r.w * r.h),
      b = c.beira ? beirada(r, c.beira) : null,
      dx = P.x - r.x,
      dy = P.y - r.y;
    for (let j = 0, p = 0; j < r.h; j++)
      for (let i = 0; i < r.w; i++, p++) {
        if (!r.m[p]) continue;
        const u = i - dx,
          v = j - dy;
        m[p] = (b && b[p]) || (u >= 0 && v >= 0 && u < P.w && v < P.h && P.m[v * P.w + u]) ? 1 : 0;
      }
    return m;
  };
  /* tracos de lapis: onde o tom muda depressa. Borra em duas medidas e guarda a diferenca */
  const esboco = (r) => {
    const { w, h, t } = r,
      borra = (o, n) => {
        const a = new Float32Array(w * h),
          s = new Float32Array(w * h);
        for (let j = 0; j < h; j++) {
          let v = 0;
          for (let i = -n; i < w; i++) {
            if (i + n < w) v += o[j * w + i + n];
            if (i - n - 1 >= 0) v -= o[j * w + i - n - 1];
            if (i >= 0) a[j * w + i] = v / (Math.min(w - 1, i + n) - Math.max(0, i - n) + 1);
          }
        }
        for (let i = 0; i < w; i++) {
          let v = 0;
          for (let j = -n; j < h; j++) {
            if (j + n < h) v += a[(j + n) * w + i];
            if (j - n - 1 >= 0) v -= a[(j - n - 1) * w + i];
            if (j >= 0) s[j * w + i] = v / (Math.min(h - 1, j + n) - Math.max(0, j - n) + 1);
          }
        }
        return s;
      },
      a = borra(borra(t, 2), 2),
      b = borra(borra(a, 6), 5),
      m = new Uint8Array(w * h);
    for (let j = 0, p = 0; j < h; j++)
      for (let i = 0; i < w; i++, p++) {
        const d = Math.abs(a[p] - b[p]);
        if (d > 4) m[p] = (d - 4) / 15 > D.sorteio(r.x + i, r.y + j) ? 1 : 0;
      }
    return m;
  };
  const acaba = (r, c) => {
    if (r.t) {
      // tem tons: a forma cheia nao basta
      const f = { pontos: pontosFoto, linhas: linhasFoto, esboco }[c.acab] || graoFoto;
      r.m = f(r, c);
      return r;
    }
    const faz = { cromado, jateado, escovado, relevo: c.pronto ? null : relevo, contorno: contornado, degrade: dePadrao, padrao: dePadrao }[c.acab];
    if (!faz) return r;
    if (['contorno', 'degrade', 'padrao'].includes(c.acab)) return { ...r, m: faz(r, c) };
    const m = faz(r, c);
    // peca pequena: um fio de metal na borda segura a forma
    if (r.h < 260) beira(r, 2).forEach((v, p) => v && (m[p] = 1));
    r.m = m;
    return r;
  };

  /* ---- partes ---- */
  const RECUO = 0.02;
  const texto = (campos) => (d, c) => {
    const [w, n] = A.fio[c.traco],
      ls = A.linhas(d).filter((t) => campos.includes(t.campo));
    if (!ls.length) return null;
    const y = Math.max(...ls.map((t) => t.y)),
      x0 = Math.min(...ls.map((t) => t.x)) - 0.4,
      x1 = Math.max(...ls.map((t) => t.x + t.l.w)) + 0.4;
    return pinta(x0, y - 3.6, x1, y + 0.9, (x) => {
      for (const t of ls) root.Letra.draw(x, t.l, t.x, t.y, { w, snap: E, par: n % 2 == 0 });
    });
  };
  const area = (face, qual, recuo) => (d, c) => {
    const f = formas()[face],
      b = qual === 'bola' ? f.bolaCaixa : f.caixa;
    return acaba(
      pinta(b[0] - 0.3, b[1] - 0.3, b[2] + 0.3, b[3] + 0.3, (x) => cheia(x, f[qual], recuo)),
      c,
    );
  };
  const contorno = (qual) => () => {
    const b = formas().verso.caixa;
    return pinta(b[0] - 0.3, b[1] - 0.3, b[2] + 0.3, b[3] + 0.3, (x) => cheia(x, formas()[qual], RECUO));
  };
  const grao = (d, c) => {
    let a = [1e9, 1e9, -1e9, -1e9];
    const P = A.grao();
    for (let i = 0; i < P.length; i += 2) a = [Math.min(a[0], P[i]), Math.min(a[1], P[i + 1]), Math.max(a[2], P[i]), Math.max(a[3], P[i + 1])];
    return pinta(a[0] - 0.3, a[1] - 0.3, a[2] + 0.3, a[3] + 0.3, (x) => A.crava(x, P, c.traco));
  };
  D.PARTES = {
    f: [
      { id: 'simbolo', nome: 'Símbolo', tipo: 'area', acab: ['liso', 'cromado', 'escovado', 'jateado', 'contorno', 'degrade', 'padrao'], faz: area('frente', 'corpo', RECUO) },
      { id: 'nome', nome: 'Nome', tipo: 'traco', faz: texto(['nome']) },
      { id: 'contatos', nome: 'Contatos', tipo: 'traco', faz: texto(['tel', 'email']) },
    ],
    v: [
      { id: 'corpo', nome: 'Símbolo', tipo: 'area', acab: ['relevo', 'cromado', 'escovado', 'jateado', 'liso', 'contorno', 'degrade', 'padrao'], faz: (d, c) => (c.acab === 'relevo' ? contorno('linhas')() : area('verso', 'corpo', RECUO)(d, c)) },
      { id: 'bola', nome: 'Esfera', tipo: 'area', acab: ['relevo', 'cromado', 'escovado', 'jateado', 'liso', 'contorno', 'degrade', 'padrao'], faz: (d, c) => (c.acab === 'relevo' ? contorno('esfera')() : area('verso', 'bola', RECUO)(d, c)) },
      { id: 'fundo', nome: 'Fundo', tipo: 'grao', faz: grao },
    ],
  };
  D.parte = (id) => [...D.PARTES.f, ...D.PARTES.v].find((p) => p.id === id);
  /* pontos de uma parte, ja aparados, em pontos da chapa; guarda o ultimo resultado */
  const guardado = new Map();
  D.pontos = (id, dados, cfg) => {
    const ch = JSON.stringify([D.parte(id).tipo === 'traco' ? dados : 0, D.selo(cfg), cfg.traco]),
      g = guardado.get(id);
    if (g && g.ch === ch) return g.r;
    const b = D.parte(id).faz(dados, cfg),
      r = b && apara(b);
    guardado.set(id, { ch, r });
    return r;
  };
  /* distancia, em quintos de ponto, ate o ponto mais proximo que vale v; o lado de fora do quadro vale fora */
  D.distancia = (m, w, h, v, fora) => {
    const W = w + 4,
      G = 60000,
      d = new Uint16Array(W * (h + 4)).fill(fora ? 0 : G),
      a = [[-1, 5], [-W, 5], [-W - 1, 7], [-W + 1, 7], [-W - 2, 11], [-W + 2, 11], [-2 * W - 1, 11], [-2 * W + 1, 11]];
    for (let j = 0, p = 0; j < h; j++) for (let i = 0, q = (j + 2) * W + 2; i < w; i++, p++, q++) d[q] = !!m[p] === !!v ? 0 : G;
    const passa = (q, s) => {
      let k = d[q];
      if (!k) return;
      for (let i = 0; i < 8; i++) {
        const n = d[q + s * a[i][0]] + a[i][1];
        if (n < k) k = n;
      }
      d[q] = k;
    };
    for (let j = 0; j < h; j++) for (let i = 0, q = (j + 2) * W + 2; i < w; i++, q++) passa(q, 1);
    for (let j = h - 1; j >= 0; j--) for (let i = w - 1, q = (j + 2) * W + 1 + w; i >= 0; i--, q--) passa(q, -1);
    const s = new Uint16Array(w * h);
    for (let j = 0; j < h; j++) s.set(d.subarray((j + 2) * W + 2, (j + 2) * W + 2 + w), j * w);
    return s;
  };
  /* o feixe engorda o desenho: tira n pontos de cada trecho, sem sumir com o que e fino */
  D.desconta = (r, n) => {
    const m = Uint8Array.from(r.m),
      { w, h } = r,
      corre = (q0, passo, total) => {
        for (let i = 0; i < total; ) {
          if (!r.m[q0 + i * passo]) {
            i++;
            continue;
          }
          let j = i;
          while (j < total && r.m[q0 + j * passo]) j++;
          if (j - i > n + 1) {
            m[q0 + (j - 1) * passo] = 0;
            if (n > 1) m[q0 + i * passo] = 0;
          }
          i = j;
        }
      };
    for (let j = 0; j < h; j++) corre(j * w, 1, w);
    for (let i = 0; i < w; i++) corre(i, w, h);
    return D.apara({ ...r, m });
  };
  /* o mesmo desenho em outra malha: a precisao da maquina e a correcao de tamanho */
  D.estica = (r, sx, sy) => {
    const x = Math.round(r.x * sx),
      y = Math.round(r.y * sy),
      w = Math.max(1, Math.round((r.x + r.w) * sx) - x),
      h = Math.max(1, Math.round((r.y + r.h) * sy) - y),
      m = new Uint8Array(w * h);
    for (let j = 0, p = 0; j < h; j++) {
      const v = Math.min(r.h - 1, Math.max(0, Math.floor((y + j + 0.5) / sy - r.y))) * r.w;
      for (let i = 0; i < w; i++, p++) m[p] = r.m[v + Math.min(r.w - 1, Math.max(0, Math.floor((x + i + 0.5) / sx - r.x)))];
    }
    return D.apara({ x, y, w, h, m });
  };
  /* tira de um desenho o que passa da chapa */
  D.corta = (r, lim) => {
    const x = Math.max(0, r.x),
      y = Math.max(0, r.y),
      w = Math.min(lim[0], r.x + r.w) - x,
      h = Math.min(lim[1], r.y + r.h) - y;
    if (w < 1 || h < 1) return null;
    if (w === r.w && h === r.h) return r;
    const m = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) m.set(r.m.subarray((y - r.y + j) * r.w + x - r.x, (y - r.y + j) * r.w + x - r.x + w), j * w);
    return D.apara({ x, y, w, h, m });
  };
  /* engrossa (n > 0) ou afina (n < 0) o desenho em n pontos de cada lado */
  D.engrossa = (r, n) => {
    if (!n) return r;
    const k = Math.abs(n),
      v = n > 0 ? 1 : 0,
      w = r.w,
      h = r.h,
      R = [];
    for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) if (i * i + j * j <= k * k + 0.5 && (i || j)) R.push([i, j]);
    const m = Uint8Array.from(r.m);
    for (let j = 0, p = 0; j < h; j++)
      for (let i = 0; i < w; i++, p++)
        if (r.m[p] === v) {
          // so a beira muda alguma coisa
          if (i && j && i < w - 1 && j < h - 1 && r.m[p - 1] === v && r.m[p + 1] === v && r.m[p - w] === v && r.m[p + w] === v) continue;
          for (const [a, b] of R) {
            const x = i + a,
              y = j + b;
            if (x >= 0 && y >= 0 && x < w && y < h) m[y * w + x] = v;
          }
        }
    return { ...r, m };
  };
  D.mistura = mistura;
  D.ruido = ruido;
  /* o mesmo grao fino, sem repetir a cada 6,4 mm: cada ladrilho entra deslocado. De 0 a 1, em pontos de 0,1 mm */
  D.sorteio = (x, y) => {
    const a = x >> 1,
      b = y >> 1,
      h = (Math.imul((a >> 6) + 17, 374761393) ^ Math.imul((b >> 6) + 31, 668265263)) >>> 3;
    return (ruido()[(((b + (h >> 6)) & 63) << 6) | ((a + h) & 63)] + 0.5) / 256;
  };
  D.pinta = pinta;
  D.apara = apara;
  D.acaba = acaba;
  D.formaLivre = (r, c) => apara(acaba(r, c));

  /* 1 bit por ponto, linha completa em bytes, o primeiro ponto no bit mais alto */
  D.empacota = (r) => {
    const b = (r.w + 7) >> 3,
      o = new Uint8Array(b * r.h);
    let n = 0;
    for (let j = 0, p = 0; j < r.h; j++)
      for (let i = 0; i < r.w; i++, p++)
        if (r.m[p]) {
          o[j * b + (i >> 3)] |= 128 >> (i & 7);
          n++;
        }
    return { dados: o, queima: n };
  };
  D.base64 = (u) => {
    let s = '';
    for (let i = 0; i < u.length; i += 8190) s += btoa(String.fromCharCode(...u.subarray(i, i + 8190)));
    return s;
  };
  root.Desenho = D;
})(window);
