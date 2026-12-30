/* Amostras: uma grade de quadradinhos em que as colunas mudam uma coisa e as linhas mudam outra.
   Nao depende de cartao nenhum: a chapa, o que varia, a faixa e o tamanho sao da pessoa. */
(function (root) {
  const D = root.Desenho,
    K = root.Cartoes,
    E = D.E,
    T = {};
  T.EIXOS = {
    vel: { nome: 'Velocidade', letra: 'V', min: 1, max: 100 },
    pot: { nome: 'Potência', letra: 'P', min: 1, max: 100 },
    pas: { nome: 'Passadas', letra: 'R', min: 1, max: 9 },
    acab: { nome: 'Textura' },
    nada: { nome: 'Nada' },
  };
  T.ACABS = ['liso', 'jateado', 'escovado', 'cromado', 'relevo'];
  T.novo = () => ({
    chapa: { ...K.CHAPA },
    sobre: null, // { id, f }: a face de um cartao que ja esta gravada nessa chapa
    col: { k: 'vel', de: 90, ate: 20, n: 8 },
    lin: { k: 'acab', de: 100, ate: 40, n: 4 },
    acabs: ['liso', 'jateado'],
    fixo: { pot: 100, vel: 40, pas: 1, acab: 'liso' },
    lado: 5,
    vao: 1,
    numeros: true,
    x: 9,
    y: 9,
  });
  T.PRONTOS = [
    { nome: 'Velocidade', col: { k: 'vel', de: 90, ate: 20, n: 8 }, lin: { k: 'nada', de: 100, ate: 40, n: 4 }, acabs: ['liso', 'jateado'], lado: 7 },
    { nome: 'Velocidade e potência', col: { k: 'vel', de: 90, ate: 20, n: 8 }, lin: { k: 'pot', de: 100, ate: 40, n: 5 }, acabs: ['liso', 'jateado'], lado: 6 },
    { nome: 'Texturas', col: { k: 'vel', de: 80, ate: 20, n: 7 }, lin: { k: 'acab', de: 100, ate: 40, n: 4 }, acabs: ['liso', 'jateado', 'escovado', 'cromado', 'relevo'], lado: 7 },
    { nome: 'Passadas', col: { k: 'pas', de: 1, ate: 5, n: 5 }, lin: { k: 'vel', de: 80, ate: 30, n: 4 }, acabs: ['liso', 'jateado'], lado: 7 },
  ];
  const conta = (k) => k !== 'acab' && k !== 'nada';
  T.conta = conta;
  T.valores = (e, t) => {
    if (e.k === 'nada') return [null];
    if (e.k === 'acab') return t.acabs;
    const n = e.k === 'pas' ? Math.min(e.n, Math.abs(e.ate - e.de) + 1) : e.n;
    return Array.from({ length: n }, (_, i) => Math.round(e.de + ((e.ate - e.de) * i) / Math.max(1, n - 1)));
  };
  /* a faixa da esquerda e a de cima, para os numeros */
  const beira = (t) => {
    const H = Math.min(1.3, t.lado * 0.36);
    return { H, lat: t.numeros && conta(t.lin.k) ? H * 2.5 + 0.7 : 0, cab: t.numeros && conta(t.col.k) ? H + 1 : 0 };
  };
  T.bloco = (t) => {
    const b = beira(t),
      u = t.lado + t.vao;
    return { x: t.x, y: t.y, w: b.lat + T.valores(t.col, t).length * u - t.vao, h: b.cab + T.valores(t.lin, t).length * u - t.vao };
  };
  T.lugar = (t, i, j) => {
    const b = beira(t),
      u = t.lado + t.vao;
    return [t.x + b.lat + i * u, t.y + b.cab + j * u];
  };
  /* o que cada quadradinho leva */
  T.ajuste = (t, i, j) => {
    const a = { ...t.fixo },
      c = T.valores(t.col, t)[i],
      l = T.valores(t.lin, t)[j];
    if (t.lin.k !== 'nada') a[t.lin.k] = l;
    if (t.col.k !== 'nada') a[t.col.k] = c;
    return a;
  };
  T.cabe = (t) => {
    const b = T.bloco(t),
      l = K.lugar(t.chapa).lim;
    return b.w <= l[0] * E - 2 && b.h <= l[1] * E - 2;
  };
  /* sempre dentro do que o laser alcanca: primeiro encolhe o quadradinho, depois tira os ultimos */
  T.prende = (t) => {
    while (!T.cabe(t) && t.lado > 2.5) t.lado = Math.round((t.lado - 0.5) * 2) / 2;
    while (!T.cabe(t)) {
      const b = T.bloco(t),
        l = K.lugar(t.chapa).lim,
        e = b.w > l[0] * E - 2 ? t.col : t.lin;
      if (e.k === 'acab' && t.acabs.length > 1) t.acabs = t.acabs.slice(0, -1);
      else if (conta(e.k) && e.n > 1) e.n--;
      else break;
    }
    const b = T.bloco(t),
      l = K.lugar(t.chapa).lim,
      p = (v, m) => Math.round(Math.max(1, Math.min(m - 1, v)) * 10) / 10;
    t.x = p(t.x, l[0] * E - b.w);
    t.y = p(t.y, l[1] * E - b.h);
    return t;
  };
  T.centra = (t) => {
    const b = T.bloco(t),
      l = K.lugar(t.chapa);
    t.x = Math.min(t.chapa.w / 2 - b.w / 2, l.lim[0] * E - b.w - 1);
    t.y = t.chapa.h / 2 - b.h / 2;
    return T.prende(t);
  };
  /* procura um lugar onde o bloco nao encosta no que ja esta gravado; sem espaco, encolhe */
  T.acha = (t, rs) => {
    const l = K.lugar(t.chapa),
      P = 10, // celula de 0,5 mm
      W = Math.floor(l.lim[0] / P),
      H = Math.floor(l.lim[1] / P),
      o = new Uint8Array(W * H),
      s = new Uint32Array((W + 1) * (H + 1));
    for (const { r } of rs) if (r) for (let j = 0, k = 0; j < r.h; j++) for (let i = 0; i < r.w; i++, k++) if (r.m[k]) o[Math.min(H - 1, ((r.y + j) / P) | 0) * W + Math.min(W - 1, ((r.x + i) / P) | 0)] = 1;
    for (let j = 0; j < H; j++) for (let i = 0, q = 0; i < W; i++) (q += o[j * W + i]), (s[(j + 1) * (W + 1) + i + 1] = s[j * (W + 1) + i + 1] + q);
    const l0 = t.lado,
      troca = () => ([t.col, t.lin] = [t.lin, t.col]);
    // primeiro com folga de 2 mm ate a beira; so depois encostado nela
    for (const f of [3, 0])
    for (let q = l0; q >= 2.5; q -= 0.5)
      for (let e = 0; e < 2; e++) {
        t.lado = q;
        const b = T.bloco(t),
          w = Math.ceil(b.w * 2) + 3,
          h = Math.ceil(b.h * 2) + 3;
        let m = null;
        for (let y = f; y + h + f <= H; y++)
          for (let x = f; x + w + f <= W; x++) {
            const u = (i, j) => s[j * (W + 1) + i];
            if (u(x + w, y + h) - u(x, y + h) - u(x + w, y) + u(x, y)) continue;
            const d = Math.hypot(x + w / 2 - W / 2, (y + h / 2 - H / 2) * 1.4);
            if (!m || d < m[0]) m = [d, x, y];
          }
        if (m) {
          t.x = (m[1] + 1.5) / 2;
          t.y = (m[2] + 1.5) / 2;
          return true;
        }
        troca();
      }
    t.lado = l0;
    T.centra(t);
    return false;
  };
  const q = (mm) => Math.round(mm / E);
  const quadros = new Map();
  const quadro = (acab, x, y, l) => {
    // o relevo e o cromado seguem a forma: calcula uma vez e repete
    const solto = acab === 'relevo' || acab === 'cromado',
      ch = acab + l;
    if (solto && quadros.has(ch)) return { ...quadros.get(ch), x: x + quadros.get(ch).x, y: y + quadros.get(ch).y };
    const r = D.formaLivre({ x: solto ? 0 : x, y: solto ? 0 : y, w: l, h: l, m: new Uint8Array(l * l).fill(1) }, { ...D.ACABAMENTOS[acab], acab });
    if (!solto) return r;
    if (quadros.size > 30) quadros.clear();
    quadros.set(ch, r);
    return { ...r, x: x + r.x, y: y + r.y };
  };
  T.une = (a, b) => {
    const x = Math.min(a.x, b.x),
      y = Math.min(a.y, b.y),
      w = Math.max(a.x + a.w, b.x + b.w) - x,
      h = Math.max(a.y + a.h, b.y + b.h) - y,
      m = new Uint8Array(w * h);
    for (const r of [a, b])
      for (let j = 0, p = 0; j < r.h; j++) {
        let o = (r.y - y + j) * w + r.x - x;
        for (let i = 0; i < r.w; i++, p++, o++) if (r.m[p]) m[o] = 1;
      }
    return { x, y, w, h, m };
  };
  const NUMEROS = 255;
  /* a grade em trabalhos: quadradinhos com a mesma forca, um ao lado do outro, vao juntos */
  T.trabalhos = (t) => {
    const cs = T.valores(t.col, t),
      ls = T.valores(t.lin, t),
      l = q(t.lado),
      b = beira(t),
      B = T.bloco(t),
      grupos = new Map(),
      fora = [];
    if (b.cab || b.lat) {
      const { lim } = K.lugar(t.chapa),
        escreve = (x, s, X, Y, onde) => {
          const L = root.Letra.layout(s, { H: b.H, s: 0.15, track: 0.5 });
          root.Letra.draw(x, L, onde === 'd' ? X - L.w : X - L.w / 2, Y, { w: 0.11, snap: E, par: true });
          return L.w;
        };
      const r = D.apara(
        D.pinta(t.x - 1, t.y - 1, t.x + B.w + 1, t.y + B.h + 1, (x) => {
          if (b.cab)
            cs.forEach((v, i) => {
              const [X] = T.lugar(t, i, 0),
                com = T.EIXOS[t.col.k].letra + v,
                cabe = i === 0 && root.Letra.layout(com, { H: b.H, s: 0.15, track: 0.5 }).w < t.lado + t.vao * 0.6;
              escreve(x, cabe ? com : String(v), X + t.lado / 2, t.y + b.H);
            });
          if (b.lat)
            ls.forEach((v, j) => {
              const [, Y] = T.lugar(t, 0, j);
              escreve(x, String(v), t.x + b.lat - 0.75, Y + t.lado / 2 + b.H / 2, 'd');
            });
          if (b.lat && b.cab) escreve(x, T.EIXOS[t.lin.k].letra, t.x + b.lat - 0.75, t.y + b.H, 'd');
        }, lim),
      );
      if (r) fora.push({ ids: [NUMEROS], nome: 'Números', r, c: { pot: Math.max(80, t.fixo.pot), vel: 40, pas: 1 } });
    }
    ls.forEach((_, j) =>
      cs.forEach((__, i) => {
        const a = T.ajuste(t, i, j),
          ch = [a.pot, a.vel, a.pas].join(),
          r = quadro(a.acab, ...T.lugar(t, i, j).map(q), l),
          g = grupos.get(ch);
        if (!r) return;
        if (g) {
          g.ids.push(j * cs.length + i + 1);
          g.r = T.une(g.r, r);
        } else grupos.set(ch, { ids: [j * cs.length + i + 1], r, c: { pot: a.pot, vel: a.vel, pas: a.pas }, nome: T.fala(t, a) });
      }),
    );
    return [...fora, ...grupos.values()];
  };
  /* so o que esta variando, em palavras */
  T.fala = (t, a, tudo) => {
    const p = [];
    for (const k of ['vel', 'pot', 'pas']) if (tudo || t.col.k === k || t.lin.k === k) p.push(`${T.EIXOS[k].nome} ${a[k]}`);
    return p.join(' · ') || 'Amostras';
  };
  T.qual = (t, x, y) => {
    const [zx, zy] = T.lugar(t, 0, 0),
      u = t.lado + t.vao,
      i = Math.floor((x - zx + t.vao / 2) / u),
      j = Math.floor((y - zy + t.vao / 2) / u);
    return i >= 0 && j >= 0 && i < T.valores(t.col, t).length && j < T.valores(t.lin, t).length ? [i, j] : null;
  };
  root.Teste = T;
})(window);
