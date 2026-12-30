/* Arte do cartao. Medidas em milimetros, origem no canto superior esquerdo da face. */
(function (root) {
  const A = {
    W: 86,
    H: 54,
    R: 3.2, // chapa
    m: 9,
    nome: 2.4,
    dado: 1.5, // margem (1/6 da altura), altura das maiusculas
    s: 0.16,
    t1: 0.8,
    t2: 0.8,
    esp: 1.15, // traco, espaco entre letras e entre palavras
    F: [-2, -3, 80, 60], // imagem de gravacao: a largura toda da area da DJ6. Aberta sem mexer, o app Engraver poe sempre no mesmo lugar e nao reamostra
    fio: { A: [0.06, 1, 0.03], B: [0.11, 2, 0.02], C: [0.15, 3, 0] },
  }; // no arquivo: traco das letras (mm), traco em pixels de 0,05 mm, recuo do simbolo (mm)
  A.dados = { nome: 'Seu Nome', tel: '32 90000 0000', email: 'voce@zirtuno.com' };
  const linha = (t, Hc, tr, max) => {
    const L = root.Letra,
      s = A.s;
    let l,
      h = Hc;
    for (let k = tr; ; k -= 0.04) {
      l = L.layout(t || '', { H: h, s, track: k, word: A.esp * (0.45 + (0.55 * k) / tr) });
      l.sobra = max - l.w - s;
      if (l.sobra >= 0 || (k <= 0.46 && h <= Hc * 0.72)) return l;
      if (k <= 0.46) {
        k = tr;
        h -= 0.05;
      }
    }
  };
  /* as tres linhas, com o eixo do primeiro traco (x) e a linha de base (y): nome no centro da chapa, contatos nos cantos de baixo */
  const contatos = (d) => {
    const util = A.W - 2 * A.m,
      tel = linha(d.tel, A.dado, A.t2, util * 0.45),
      vao = tel.g.length ? tel.w + 5 : 0;
    return [tel, linha(d.email, A.dado, A.t2, util - vao)];
  };
  A.linhas = (d) => {
    const { W, H, m, s } = A,
      f = (campo, l, al, y) => ({ campo, l, y, x: al == 'l' ? m + s / 2 : al == 'r' ? W - m - l.w - s / 2 : W / 2 - l.w / 2 });
    const [tel, email] = contatos(d);
    return [f('nome', linha(d.nome, A.nome, A.t1, W - 2 * m), 'c', H / 2 + A.nome / 2), f('tel', tel, 'l', H - m), f('email', email, 'r', H - m)].filter(
      (t) => t.l.g.length,
    );
  };
  /* folga ate a margem (mm); negativa quando nem no menor corpo o texto cabe */
  A.sobra = (campo, d) => (campo == 'nome' ? linha(d.nome, A.nome, A.t1, A.W - 2 * A.m) : contatos(d)[campo == 'tel' ? 0 : 1]).sobra;
  const letras = (ctx, d, o = {}) => {
    for (const t of A.linhas(d)) root.Letra.draw(ctx, t.l, t.x, t.y, { w: o.w || A.s, snap: o.snap || 0, par: o.par });
  };
  /* grao metalico do fundo do verso: pontos de 0,1 mm. Coordenadas em mm, x e y alternados */
  let pontos;
  A.grao = () => {
    if (pontos) return pontos;
    const b = atob(root.GRAO || ''),
      P = new Float32Array(b.length / 2);
    for (let i = 0; i < P.length; i++) P[i] = (b.charCodeAt(2 * i) | (b.charCodeAt(2 * i + 1) << 8)) * 0.005 - 1;
    return (pontos = P);
  };
  const salpica = (ctx, P, r) => {
    ctx.beginPath();
    for (let i = 0; i < P.length; i += 2) {
      ctx.moveTo(P[i] + r, P[i + 1]);
      ctx.arc(P[i], P[i + 1], r, 0, 7);
    }
    ctx.fill();
  };
  /* no arquivo, cada ponto ocupa celulas inteiras de 0,05 mm: 2 x 1, 2 x 2 ou uma cruz de 3 */
  const CEL = {
    A: [2, 1, [[0, 0, 2, 1]]],
    B: [2, 2, [[0, 0, 2, 2]]],
    C: [3, 3, [[0, 1, 3, 1], [1, 0, 1, 3]]],
  };
  const crava = (x, P, ln, dx = 0, dy = 0) => {
    const e = 0.05,
      [w, h, R] = CEL[ln];
    for (let i = 0; i < P.length; i += 2) {
      const u = Math.round((P[i] + dx + 1) / e - w / 2) * e - 1,
        v = Math.round((P[i + 1] + dy + 1) / e - h / 2) * e - 1;
      for (const r of R) x.fillRect(u + r[0] * e, v + r[1] * e, r[2] * e, r[3] * e);
    }
  };
  A.crava = crava;
  /* contornos em inteiros (0,002 mm), curvas quadraticas pelos pontos medios */
  const abre = (c) => {
    let x = 0,
      y = 0;
    const P = [];
    for (let i = 0; i < c.length; i += 2) {
      x += c[i];
      y += c[i + 1];
      P.push([x * 0.002, y * 0.002]);
    }
    return P;
  };
  const curva = (cs) => {
    const p = new Path2D();
    for (const c of cs || []) {
      const P = abre(c),
        n = P.length,
        M = (i) => [(P[i][0] + P[(i + 1) % n][0]) / 2, (P[i][1] + P[(i + 1) % n][1]) / 2];
      p.moveTo(...M(n - 1));
      for (let i = 0; i < n; i++) p.quadraticCurveTo(...P[i], ...M(i));
      p.closePath();
    }
    return p;
  };
  A.marca = () => A._m || (A._m = curva(root.MARCAP)); // o simbolo pequeno da frente
  A.caminho = () => A._v || (A._v = curva(root.VERSOP)); // o simbolo do verso
  A.frente = (ctx, d, o = {}) => {
    ctx.fill(A.marca());
    letras(ctx, d, o);
  };
  A.verso = (ctx, o = {}) => {
    ctx.fill(A.caminho());
    salpica(ctx, A.grao(), o.g || 0.06);
  };
  /* desenho vetorial em mm: eixo do traco na frente, contorno no verso */
  const semente = (P) => {
    let s = '';
    for (let i = 0; i < P.length; i += 2) s += `M${+P[i].toFixed(2)} ${+P[i + 1].toFixed(2)}h0`;
    return s;
  };
  const contorno = (cs) => {
    const n = (v) => +v.toFixed(3);
    let p = '';
    for (const c of cs) {
      const P = abre(c),
        N = P.length,
        M = (i) => n((P[i][0] + P[(i + 1) % N][0]) / 2) + ' ' + n((P[i][1] + P[(i + 1) % N][1]) / 2);
      p += 'M' + M(N - 1);
      for (let i = 0; i < N; i++) p += 'Q' + n(P[i][0]) + ' ' + n(P[i][1]) + ' ' + M(i);
      p += 'Z';
    }
    return p;
  };
  /* cheio: area preenchida; p e pt: eixo das letras e pontos; g: grao */
  A.traco = (face, d) => {
    if (face != 'f') return { cheio: contorno(root.VERSOP), p: '', pt: [], g: semente(A.grao()) };
    const n = (v) => +v.toFixed(3);
    let p = '',
      pt = [];
    for (const t of A.linhas(d))
      for (const c of root.Letra.pathOf(t.l, t.x, t.y)) {
        if (c[0] == 'P') pt.push([n(c[1]), n(c[2])]);
        else p += c[0] + c.slice(1).map(n).join(' ');
      }
    return { cheio: contorno(root.MARCAP), p, pt, g: '' };
  };
  A.svg = (face, d) => {
    const { cheio, p, pt, g } = A.traco(face, d),
      c =
        `<path d="${cheio}"/>` +
        (g ? `<path fill="none" stroke="#000" stroke-width=".1" stroke-linecap="round" d="${g}"/>` : '') +
        (p ? `<path fill="none" stroke="#000" stroke-width="${A.s}" stroke-linecap="round" stroke-linejoin="round" d="${p}"/>` : '') +
        pt.map((q) => `<circle cx="${q[0]}" cy="${q[1]}" r="${+(A.s * 0.68).toFixed(3)}"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="86mm" height="54mm" viewBox="0 0 86 54">${c}</svg>`;
  };
  /* imagem em tons de cinza de uma face (ou de um recorte dela) para a cena 3D */
  A.tela = (face, d, pw, r) => {
    const [x0, y0, x1, y1] = r || [0, 0, A.W, A.H],
      k = pw / (x1 - x0),
      c = document.createElement('canvas');
    c.width = pw;
    c.height = Math.round(k * (y1 - y0));
    const x = c.getContext('2d');
    x.fillStyle = '#000';
    x.fillRect(0, 0, c.width, c.height);
    x.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
    x.fillStyle = x.strokeStyle = '#fff';
    face == 'f' ? A.frente(x, d || A.dados) : A.verso(x);
    return c;
  };
  /* a chapa, com folga o para fora */
  const chapa = (p, o) => {
    const { W, H, R } = A;
    p.moveTo(R, -o);
    p.arcTo(W + o, -o, W + o, H + o, R + o);
    p.arcTo(W + o, H + o, -o, H + o, R + o);
    p.arcTo(-o, H + o, -o, -o, R + o);
    p.arcTo(-o, -o, W + o, -o, R + o);
    p.closePath();
  };
  /* arquivo de gravacao: 80 x 60 mm, preto = queima. As quatro imagens tem o mesmo tamanho e a chapa no mesmo lugar.
     l: contorno da chapa, para um papelao; t: teste; f: frente; v: verso */
  A.gravar = (face, d, ln = 'B', k = 40) => {
    const [fx, fy, fw, fh] = A.F,
      [w, n, off] = A.fio[ln],
      c = document.createElement('canvas');
    c.width = Math.round(fw * k);
    c.height = Math.round(fh * k);
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.setTransform(k, 0, 0, k, -fx * k, -fy * k);
    x.fillStyle = x.strokeStyle = '#000';
    const simb = (o, p = A.caminho()) => {
      x.fill(p);
      if (o) {
        x.save();
        x.strokeStyle = '#fff';
        x.lineJoin = 'round';
        x.lineWidth = 2 * o;
        x.stroke(p);
        x.restore();
      }
    };
    if (face == 'f') {
      simb(off, A.marca());
      letras(x, d || A.dados, { w, snap: 0.05, par: n % 2 == 0 });
    } else if (face == 'v') {
      simb(off);
      crava(x, A.grao(), ln);
    } else if (face == 'l') {
      const p = new Path2D(); // 0,6 mm por fora: com a chapa no lugar, sobra um fio igual em cima, a esquerda e embaixo
      chapa(p, 0.6);
      chapa(p, 0);
      x.fill(p, 'evenodd');
    } else
      ['A', 'B', 'C'].forEach((q, i) => {
        const [w, n, o] = A.fio[q],
          X = 9, // perto da ponta: com a chapa girada meia volta, o segundo teste cai do outro lado
          y = 4 + i * 16.4,
          L = root.Letra; // teste: a mesma palavra e o mesmo recorte do verso, com linha, metal cheio e grao, nas tres espessuras
        L.draw(x, L.layout('Zirtuno', { H: A.dado, s: A.s, track: A.t2 }), X + 1.2, y + A.dado, { w, snap: 0.05, par: n % 2 == 0 });
        L.draw(x, L.layout(q, { H: A.dado, s: A.s }), X + 1.2, y + 5.6, { w, snap: 0.05, par: n % 2 == 0 });
        x.save();
        x.beginPath();
        x.rect(X + 5.2, y + 2.9, 7.4, 10.8);
        x.clip();
        x.translate(X + 5.2 - A.gota[0], y + 2.9 - A.gota[1]);
        simb(o);
        x.setTransform(k, 0, 0, k, -fx * k, -fy * k);
        crava(x, A.grao(), q, X + 5.2 - A.gota[0], y + 2.9 - A.gota[1]);
        x.restore();
      });
    // marcas de 1 mm nos quatro cantos, 2,9 mm fora da chapa: o app apara o branco e centraliza o resto,
    // entao as quatro imagens precisam ter exatamente o mesmo contorno
    for (const y of [fy, fy + fh - 0.1]) for (const u of [fx, fx + fw - 1]) x.fillRect(u, y, 1, 0.1);
    const I = x.getImageData(0, 0, c.width, c.height),
      D = I.data;
    for (let i = 0; i < D.length; i += 4) {
      const v = D[i] < 128 ? 0 : 255;
      D[i] = D[i + 1] = D[i + 2] = v;
      D[i + 3] = 255;
    }
    x.putImageData(I, 0, 0);
    return k == 40 ? metade(c) : c;
  };
  /* desenha com o dobro da resolucao e sai na grade do laser: 1 pixel = 0,05 mm. Nem o celular nem o computador reamostram */
  const metade = (c) => {
    const w = c.width / 2,
      h = c.height / 2,
      o = document.createElement('canvas');
    const E = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    o.width = w;
    o.height = h;
    const x = o.getContext('2d'),
      S = x.createImageData(w, h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const a = 4 * (2 * j * c.width + 2 * i),
          b = a + 4 * c.width,
          p = 4 * (j * w + i);
        S.data[p] = S.data[p + 1] = S.data[p + 2] = E[a] + E[a + 4] + E[b] + E[b + 4] <= 510 ? 0 : 255;
        S.data[p + 3] = 255;
      }
    x.putImageData(S, 0, 0);
    return o;
  };
  A.gota = [35.4, 17.6];
  /* PNG de 1 bit com a densidade gravada */
  const crcT = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  const crc = (u) => {
    let c = 0xffffffff;
    for (let i = 0; i < u.length; i++) c = crcT[(c ^ u[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (id, u) => {
    const o = new Uint8Array(u.length + 12),
      v = new DataView(o.buffer);
    v.setUint32(0, u.length);
    for (let i = 0; i < 4; i++) o[4 + i] = id.charCodeAt(i);
    o.set(u, 8);
    v.setUint32(8 + u.length, crc(o.subarray(4, 8 + u.length)));
    return o;
  };
  const zlib = async (u) => {
    if (typeof CompressionStream !== 'undefined') {
      const s = new Blob([u]).stream().pipeThrough(new CompressionStream('deflate'));
      return new Uint8Array(await new Response(s).arrayBuffer());
    }
    const n = Math.ceil(u.length / 65535),
      o = new Uint8Array(2 + n * 5 + u.length + 4);
    o[0] = 0x78;
    o[1] = 1;
    let p = 2,
      a = 1,
      b = 0;
    for (let i = 0; i < n; i++) {
      const s = u.subarray(i * 65535, (i + 1) * 65535),
        l = s.length;
      o[p] = i == n - 1 ? 1 : 0;
      o[p + 1] = l & 255;
      o[p + 2] = l >> 8;
      o[p + 3] = ~l & 255;
      o[p + 4] = (~l >> 8) & 255;
      o.set(s, p + 5);
      p += 5 + l;
    }
    for (let i = 0; i < u.length; i++) {
      a = (a + u[i]) % 65521;
      b = (b + a) % 65521;
    }
    o[p] = b >> 8;
    o[p + 1] = b & 255;
    o[p + 2] = a >> 8;
    o[p + 3] = a & 255;
    return o;
  };
  A.png = async (c, dpm) => {
    const N = c.width,
      M = c.height,
      D = c.getContext('2d').getImageData(0, 0, N, M).data,
      row = Math.ceil(N / 8) + 1,
      raw = new Uint8Array(row * M);
    for (let y = 0; y < M; y++) for (let x = 0; x < N; x++) if (D[(y * N + x) * 4] > 127) raw[y * row + 1 + (x >> 3)] |= 128 >> (x & 7);
    const h = new Uint8Array(13),
      v = new DataView(h.buffer);
    v.setUint32(0, N);
    v.setUint32(4, M);
    h[8] = 1;
    h[9] = 0;
    const p = new Uint8Array(9),
      w = new DataView(p.buffer);
    w.setUint32(0, dpm);
    w.setUint32(4, dpm);
    p[8] = 1;
    return new Blob(
      [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('pHYs', p), chunk('IDAT', await zlib(raw)), chunk('IEND', new Uint8Array(0))],
      { type: 'image/png' },
    );
  };
  A.jpg = async (c, dpi) => {
    const bl = await new Promise((r) => c.toBlob(r, 'image/jpeg', 1)),
      u = new Uint8Array(await bl.arrayBuffer());
    for (let i = 2; i < u.length - 18; ) {
      if (u[i] != 0xff) break;
      const L = (u[i + 2] << 8) | u[i + 3];
      if (u[i + 1] == 0xe0 && u[i + 4] == 0x4a && u[i + 5] == 0x46) {
        u[i + 11] = 1;
        u[i + 12] = u[i + 14] = dpi >> 8;
        u[i + 13] = u[i + 15] = dpi & 255;
        break;
      }
      i += 2 + L;
    }
    return new Blob([u], { type: 'image/jpeg' });
  };
  root.Arte = A;
})(window);
