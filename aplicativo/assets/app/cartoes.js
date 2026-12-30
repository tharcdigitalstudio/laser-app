/* Os cartoes: o que cada um tem em cada face e como isso vira pontos do laser.
   Um cartao pronto traz partes desenhadas sob medida; qualquer cartao aceita camadas: imagem, texto, QR Code e forma. */
(function (root) {
  const D = root.Desenho,
    E = D.E,
    K = {};
  const CHAPA = { w: 86, h: 54, r: 3.2, cor: 'preto' };
  K.CHAPA = CHAPA;
  K.TAMANHOS = [
    { nome: 'Cartão', w: 86, h: 54, r: 3.2 },
    { nome: 'Cartão em pé', w: 54, h: 86, r: 3.2 },
    { nome: 'Quadrada', w: 50, h: 50, r: 3 },
    { nome: 'Plaquinha', w: 50, h: 28, r: 4 },
    { nome: 'Redonda', w: 40, h: 40, r: 20 },
  ];
  K.LIMITE = { w: 120, h: 120 };
  K.novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* ---- a chapa dentro da maquina ---- */
  const AREA = [1600, 1520]; // 80 x 76 mm em pontos
  K.area = AREA;
  /* o canto da chapa fica sempre no mesmo lugar, o do contorno queimado no papelao, a nao ser que a pessoa mude.
     A chapa em pe entra deitada, com o topo para a esquerda */
  K.lugares = {};
  K.medida = (ch) => `${Math.max(ch.w, ch.h)}x${Math.min(ch.w, ch.h)}`;
  K.lugarPadrao = (ch) => ({ x: 2, y: Math.min(11, Math.max(0, Math.round((76 - Math.min(ch.w, ch.h)) / E) * E)) });
  K.lugar = (ch) => {
    const W = Math.round(ch.w / E),
      H = Math.round(ch.h / E),
      deita = H > W,
      meu = K.lugares[K.medida(ch)] || K.lugarPadrao(ch),
      ox = Math.round(meu.x / E),
      oy = Math.round(meu.y / E),
      ax = AREA[0] - ox,
      ay = AREA[1] - oy;
    return { W, H, deita, ox, oy, lim: deita ? [Math.min(W, ay), Math.min(H, ax)] : [Math.min(W, ax), Math.min(H, ay)] };
  };
  K.paraMaquina = (r, ch, aj = { x: 0, y: 0 }) => {
    const l = K.lugar(ch);
    if (!l.deita) return { x: l.ox + aj.x + r.x, y: l.oy + aj.y + r.y, w: r.w, h: r.h, m: r.m };
    const w = r.h,
      h = r.w,
      m = new Uint8Array(w * h);
    for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) if (r.m[j * r.w + i]) m[(h - 1 - i) * w + j] = 1;
    return { x: l.ox + aj.x + r.y, y: l.oy + aj.y + (l.W - r.x - r.w), w, h, m };
  };

  /* ---- letras ---- */
  K.LETRAS = [
    { id: 'traco', nome: 'Traço' },
    { id: 'reta', nome: 'Reta', f: '600 100px Geist' },
    { id: 'romana', nome: 'Romana', f: '600 100px Cinzel' },
    { id: 'serifa', nome: 'Serifa', f: '400 100px "Instrument Serif"' },
    { id: 'cursiva', nome: 'Cursiva', f: '400 100px "Great Vibes"' },
    { id: 'mono', nome: 'Mono', f: '500 100px "Geist Mono"' },
    { id: 'classica', nome: 'Clássica', f: '600 100px Cormorant', mais: 1 },
    { id: 'elegante', nome: 'Elegante', f: '600 100px Playfair', mais: 1 },
    { id: 'moda', nome: 'Moda', f: '600 100px Bodoni', mais: 1 },
    { id: 'lapidar', nome: 'Lapidar', f: '400 100px Marcellus', mais: 1 },
    { id: 'italiana', nome: 'Italiana', f: '400 100px Italiana', mais: 1 },
    { id: 'geometrica', nome: 'Geométrica', f: '500 100px Jost', mais: 1 },
    { id: 'urbana', nome: 'Urbana', f: '600 100px Montserrat', mais: 1 },
    { id: 'grotesca', nome: 'Grotesca', f: '600 100px "Space Grotesk"', mais: 1 },
    { id: 'estreita', nome: 'Estreita', f: '500 100px Oswald', mais: 1 },
    { id: 'cartaz', nome: 'Cartaz', f: '400 100px Bebas', mais: 1 },
    { id: 'larga', nome: 'Larga', f: '700 100px Syncopate', mais: 1 },
    { id: 'tecnica', nome: 'Técnica', f: '400 100px Michroma', mais: 1 },
    { id: 'deco', nome: 'Déco', f: '400 100px Poiret', mais: 1 },
    { id: 'assinatura', nome: 'Assinatura', f: '400 100px Pinyon', mais: 1 },
    { id: 'pincel', nome: 'Pincel', f: '400 100px "Alex Brush"', mais: 1 },
    { id: 'mao', nome: 'À mão', f: '600 100px Caveat', mais: 1 },
    { id: 'neon', nome: 'Neon', f: '400 100px Monoton', mais: 1 },
    { id: 'gotica', nome: 'Gótica', f: '700 100px Unifraktur', mais: 1 },
    { id: 'datilo', nome: 'Datilógrafo', f: '400 100px "Special Elite"', mais: 1 },
  ];
  K.letra = (id) => K.LETRAS.find((l) => l.id === id) || K.LETRAS[0];
  const medidor = document.createElement('canvas').getContext('2d');
  /* o que o texto diz na hora de gravar: {n} vira o numero da vez e {data} o dia de hoje */
  K.fala = (c) => {
    let t = String(c.texto || '')
      .replace(/\{n\}/gi, String(c.num ?? 1).padStart(c.casas ?? 3, '0'))
      .replace(/\{data\}/gi, new Date().toLocaleDateString('pt-BR'));
    if (c.maiusc) t = t.toLocaleUpperCase('pt-BR');
    return t;
  };
  /* o texto composto, em mm, com o zero no meio do bloco: largura pela tinta, altura do topo das maiusculas ate a ultima linha de base */
  K.compoe = (c) => {
    const L = K.letra(c.letra),
      ls = K.fala(c).split('\n'),
      H = c.alt,
      passo = H * (1.75 + ((c.entre ?? 50) - 50) / 60);
    let linhas;
    if (!L.f) {
      const s = c.fio * E;
      linhas = ls.map((t) => {
        const l = root.Letra.layout(t, { H, s, track: 0.42 + (c.espaco ?? 0) / 60, word: 0.95 + (c.espaco ?? 0) / 80 }),
          op = (solto) => (solto ? { w: s } : { w: s + (c.fio < 3 ? 0.01 : 0), snap: E, par: c.fio % 2 === 0 });
        return {
          a: 0,
          b: l.w + s,
          pinta: (x, X, Y, solto) => root.Letra.draw(x, l, X + s / 2, Y, op(solto)),
          glifos: () => l.g.map((g) => ({ x: g.x + s / 2, w: root.Letra.G[g.c].w * g.h, pinta: (x) => root.Letra.draw(x, { ...l, g: [{ ...g, x: 0 }] }, 0, 0, op(true)) })),
        };
      });
    } else {
      medidor.font = L.f;
      const cap = medidor.measureText('H').actualBoundingBoxAscent || 70,
        k = H / cap,
        sp = ((c.espaco ?? 0) / 100) * cap;
      if ('letterSpacing' in medidor) medidor.letterSpacing = sp + 'px';
      linhas = ls.map((t) => {
        const m = medidor.measureText(t || ' '),
          escreve = (x, q) => {
            x.scale(k, k);
            x.font = L.f;
            if ('letterSpacing' in x) x.letterSpacing = sp + 'px';
            x.fillText(q, 0, 0);
          };
        return {
          a: -m.actualBoundingBoxLeft * k,
          b: (t ? m.actualBoundingBoxRight : 0) * k,
          pinta: (x, X, Y) => {
            x.save();
            x.translate(X, Y);
            escreve(x, t);
            x.restore();
          },
          glifos: () => {
            medidor.font = L.f;
            if ('letterSpacing' in medidor) medidor.letterSpacing = sp + 'px';
            const cs = [...t];
            return cs.map((q, i) => {
              const antes = medidor.measureText(cs.slice(0, i).join('')).width,
                com = medidor.measureText(cs.slice(0, i + 1).join('')).width;
              return { x: antes * k, w: (com - antes - sp) * k, pinta: (x) => escreve(x, q) };
            });
          },
        };
      });
      if ('letterSpacing' in medidor) medidor.letterSpacing = '0px';
    }
    const w = Math.max(0.1, ...linhas.map((l) => l.b - l.a)),
      h = H + passo * (ls.length - 1),
      inclina = c.italico ? 0.21 : 0;
    if (c.curva) return emArco(c, linhas, w, H, passo, inclina);
    return {
      w: w + inclina * H,
      h,
      pinta: (x, solto) =>
        linhas.forEach((l, i) => {
          const larg = l.b - l.a,
            x0 = c.alinha === 'e' ? -w / 2 : c.alinha === 'd' ? w / 2 - larg : -larg / 2,
            Y = -h / 2 + H + passo * i;
          if (!inclina) return l.pinta(x, x0 - l.a, Y, solto);
          x.save();
          x.transform(1, 0, -inclina, 1, inclina * Y - (inclina * H) / 2, 0);
          l.pinta(x, x0 - l.a, Y, true);
          x.restore();
        }),
    };
  };
  /* letra por letra em volta de um circulo: positivo faz arco, negativo faz sorriso */
  const emArco = (c, linhas, w, H, passo, inclina) => {
    const sobe = c.curva > 0,
      ang = (Math.min(360, Math.abs(c.curva)) * Math.PI) / 180,
      R = Math.max(H * 0.7, w / ang) + (sobe ? 0 : H), // raio da linha de base
      gs = [];
    let a = [1e9, 1e9, -1e9, -1e9];
    linhas.forEach((l, i) => {
      const r = sobe ? R - i * passo : R + i * passo,
        larg = l.b - l.a;
      if (r < H * 0.4) return;
      for (const g of l.glifos()) {
        const t = (g.x - l.a + g.w / 2 - larg / 2) / (R - (sobe ? 0 : H)),
          giro = sobe ? t : -t,
          X = r * Math.sin(t),
          Y = (sobe ? -1 : 1) * r * Math.cos(t);
        gs.push({ g, X, Y, giro });
        for (const [u, v] of [[-g.w / 2, 0], [g.w / 2, 0], [-g.w / 2, -H], [g.w / 2, -H], [0, -H]]) {
          const px = X + u * Math.cos(giro) - v * Math.sin(giro),
            py = Y + u * Math.sin(giro) + v * Math.cos(giro);
          a = [Math.min(a[0], px), Math.min(a[1], py), Math.max(a[2], px), Math.max(a[3], py)];
        }
      }
    });
    if (a[2] < a[0]) a = [0, 0, 1, 1];
    const cx = (a[0] + a[2]) / 2,
      cy = (a[1] + a[3]) / 2;
    return {
      w: a[2] - a[0],
      h: a[3] - a[1],
      pinta: (x) => {
        for (const q of gs) {
          x.save();
          x.translate(q.X - cx, q.Y - cy);
          x.rotate(q.giro);
          if (inclina) x.transform(1, 0, -inclina, 1, 0, 0);
          x.translate(-q.g.w / 2, 0);
          q.g.pinta(x);
          x.restore();
        }
      },
    };
  };

  /* ---- camadas ---- */
  const girada = (w, h, g) => {
    const a = (g * Math.PI) / 180,
      c = Math.abs(Math.cos(a)),
      s = Math.abs(Math.sin(a));
    return [w * c + h * s, w * s + h * c];
  };
  const pintaEm = (c, w, h, lim, f) => {
    const [W, H] = girada(w, h, c.g || 0);
    return D.pinta(
      c.x - W / 2,
      c.y - H / 2,
      c.x + W / 2,
      c.y + H / 2,
      (x) => {
        x.translate(c.x, c.y);
        x.rotate(((c.g || 0) * Math.PI) / 180);
        f(x);
      },
      lim,
    );
  };
  /* o padrao nao gira a area, gira o desenho dentro dela */
  K.giro = (c) => (c.tipo === 'padrao' ? 0 : c.g || 0);
  /* desenha um caminho cheio ou, com espessura, so a beira por dentro */
  const cheioOuFio = (x, p, esp) => {
    if (!esp) return x.fill(p, 'evenodd');
    x.save();
    x.clip(p, 'evenodd');
    x.lineWidth = 2 * esp;
    x.lineJoin = 'miter';
    x.stroke(p);
    x.restore();
  };
  const poligono = (n, w, h, giro = 0, estrela) => {
    const p = new Path2D(),
      v = [],
      t = estrela ? 2 * n : n;
    for (let i = 0; i < t; i++) {
      const a = -Math.PI / 2 + giro + (i * 2 * Math.PI) / t,
        r = estrela && i & 1 ? estrela : 1;
      v.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    const x0 = Math.min(...v.map((q) => q[0])),
      x1 = Math.max(...v.map((q) => q[0])),
      y0 = Math.min(...v.map((q) => q[1])),
      y1 = Math.max(...v.map((q) => q[1]));
    v.forEach(([a, b], i) => p[i ? 'lineTo' : 'moveTo'](((a - x0) / (x1 - x0) - 0.5) * w, ((b - y0) / (y1 - y0) - 0.5) * h));
    p.closePath();
    return p;
  };
  const redondo = (w, h, r) => {
    const p = new Path2D();
    p.roundRect(-w / 2, -h / 2, Math.max(0.01, w), Math.max(0.01, h), Math.max(0, Math.min(r, w / 2, h / 2)));
    return p;
  };
  /* retangulo com os cantos mordidos para dentro */
  const mordido = (w, h, r) => {
    const p = new Path2D(),
      a = w / 2,
      b = h / 2,
      q = Math.min(r, a * 0.8, b * 0.8);
    p.moveTo(-a + q, -b);
    p.lineTo(a - q, -b);
    p.arc(a, -b, q, Math.PI, Math.PI / 2, true);
    p.lineTo(a, b - q);
    p.arc(a, b, q, -Math.PI / 2, Math.PI, true);
    p.lineTo(-a + q, b);
    p.arc(-a, b, q, 0, -Math.PI / 2, true);
    p.lineTo(-a, -b + q);
    p.arc(-a, -b, q, Math.PI / 2, 0, true);
    p.closePath();
    return p;
  };
  K.FORMAS = {
    moldura: { nome: 'Moldura', canto: true },
    dupla: { nome: 'Moldura dupla', canto: true, vao: true, faz: (x, w, h, c) => (cheioOuFio(x, redondo(w, h, c.canto), c.esp), cheioOuFio(x, redondo(w - 2 * (c.esp + c.vao), h - 2 * (c.esp + c.vao), c.canto - c.esp - c.vao), Math.max(0.1, c.esp * 0.5))), linha: true },
    deco: { nome: 'Déco', canto: true, vao: true, faz: (x, w, h, c) => (cheioOuFio(x, mordido(w, h, c.canto + 1.5), c.esp), cheioOuFio(x, mordido(w - 2 * (c.esp + c.vao), h - 2 * (c.esp + c.vao), c.canto + 1.5), Math.max(0.1, c.esp * 0.5))), linha: true },
    cantos: {
      nome: 'Cantos',
      canto: true,
      linha: true,
      faz: (x, w, h, c) => {
        const l = Math.min(w, h) * 0.2,
          r = Math.min(c.canto, l),
          e = c.esp || 0.2,
          a = w / 2 - e / 2,
          b = h / 2 - e / 2;
        x.lineWidth = e;
        x.lineCap = 'butt';
        for (const [i, j] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
          x.beginPath();
          x.moveTo(i * (a - l), j * b);
          x.lineTo(i * (a - r), j * b);
          x.quadraticCurveTo(i * a, j * b, i * a, j * (b - r));
          x.lineTo(i * a, j * (b - l));
          x.stroke();
        }
      },
    },
    linha: { nome: 'Linha' },
    circulo: { nome: 'Círculo' },
    triangulo: { nome: 'Triângulo', faz: (x, w, h, c) => cheioOuFio(x, poligono(3, w, h), c.esp) },
    losango: { nome: 'Losango', faz: (x, w, h, c) => cheioOuFio(x, poligono(4, w, h), c.esp) },
    hexagono: { nome: 'Hexágono', faz: (x, w, h, c) => cheioOuFio(x, poligono(6, w, h), c.esp) },
    estrela: { nome: 'Estrela', faz: (x, w, h, c) => cheioOuFio(x, poligono(5, w, h, 0, 0.4), c.esp) },
    selo: {
      nome: 'Selo',
      faz: (x, w, h, c) => {
        const p = new Path2D(),
          n = 24;
        for (let i = 0; i <= n * 12; i++) {
          const a = (i * 2 * Math.PI) / (n * 12),
            r = 0.955 + 0.045 * Math.cos(n * a);
          p[i ? 'lineTo' : 'moveTo']((w / 2) * r * Math.cos(a), (h / 2) * r * Math.sin(a));
        }
        p.closePath();
        cheioOuFio(x, p, c.esp);
      },
    },
    coracao: {
      nome: 'Coração',
      faz: (x, w, h, c) => {
        const p = new Path2D(),
          a = w / 2,
          b = h / 2;
        p.moveTo(0, b);
        p.bezierCurveTo(-a * 0.55, b * 0.55, -a, b * 0.12, -a, -b * 0.42);
        p.bezierCurveTo(-a, -b * 1.18, -a * 0.18, -b * 1.18, 0, -b * 0.5);
        p.bezierCurveTo(a * 0.18, -b * 1.18, a, -b * 1.18, a, -b * 0.42);
        p.bezierCurveTo(a, b * 0.12, a * 0.55, b * 0.55, 0, b);
        p.closePath();
        cheioOuFio(x, p, c.esp);
      },
    },
  };
  K.fontes = new Map(); // imagens ja abertas: id -> { fonte, info }
  const TIPOS = {
    imagem: (c, lim) => {
      const f = K.fontes.get(c.arq);
      return f ? root.Imagem.pontos(f, c, lim) : null;
    },
    texto: (c, lim) => {
      if (!K.fala(c).trim()) return null;
      const t = K.compoe(c),
        reto = !((c.g || 0) % 360);
      c.w = t.w;
      c.h = t.h;
      return pintaEm(c, t.w + 2 * c.alt, t.h + 2.4 * c.alt, lim, (x) => t.pinta(x, !reto));
    },
    qr: (c, lim) => {
      const q = K.qr(c.conteudo);
      if (!q) return null;
      const z = c.fundo ? 3 : 0,
        t = q.n + 2 * z,
        d = Math.max(1, Math.floor(c.w / E / t)), // modulo em pontos inteiros: borda reta em todos
        l = d * t * E,
        m = d * E;
      c.h = c.w;
      const dx = Math.round((c.x - l / 2) / E) * E - (c.x - l / 2),
        dy = Math.round((c.y - l / 2) / E) * E - (c.y - l / 2);
      return pintaEm(c, l + 0.2, l + 0.2, lim, (x) => {
        if (!((c.g || 0) % 90)) x.translate(dx, dy);
        x.translate(-l / 2, -l / 2);
        if (c.fundo) {
          x.beginPath();
          x.roundRect(0, 0, l, l, Math.min(1.6, l * 0.07));
          x.fill();
          x.fillStyle = '#fff';
        }
        const e = (i, j) => i >= 0 && j >= 0 && i < q.n && j < q.n && q.m[j * q.n + i],
          canto = (i, j) => (i < 7 && j < 7) || (i >= q.n - 7 && j < 7) || (i < 7 && j >= q.n - 7);
        x.beginPath();
        for (let j = 0; j < q.n; j++)
          for (let i = 0; i < q.n; i++) {
            if (!e(i, j)) continue;
            const X = (i + z) * m,
              Y = (j + z) * m;
            if (c.redondo && !canto(i, j)) x.roundRect(X, Y, m, m, m * 0.26);
            else if (!c.redondo || !canto(i, j)) x.rect(X, Y, m, m);
          }
        x.fill();
        if (c.redondo)
          for (const [a, b] of [[0, 0], [q.n - 7, 0], [0, q.n - 7]]) {
            const X = (a + z) * m,
              Y = (b + z) * m;
            x.beginPath();
            x.roundRect(X, Y, 7 * m, 7 * m, 1.3 * m);
            x.roundRect(X + m, Y + m, 5 * m, 5 * m, 0.7 * m);
            x.fill('evenodd');
            x.beginPath();
            x.roundRect(X + 2 * m, Y + 2 * m, 3 * m, 3 * m, 0.6 * m);
            x.fill();
          }
      });
    },
    /* um icone de 24 x 24, riscado ou cheio */
    icone: (c, lim) => {
      const i = root.Icones.acha[c.icone];
      if (!i) return null;
      return pintaEm(c, c.w + 0.6, c.h + 0.6, lim, (x) => {
        const k = Math.min(c.w, c.h) / (i.cheio ? 24 : 21); // os riscados tem folga em volta
        x.scale(k, k);
        x.translate(-12, -12);
        const p = new Path2D(i.d);
        if (i.cheio) return x.fill(p);
        x.lineWidth = Math.max(E * 1.5, c.esp) / k;
        x.lineCap = x.lineJoin = 'round';
        x.stroke(p);
      });
    },
    padrao: (c, lim) => {
      const a = { x: Math.round((c.x - c.w / 2) / E), y: Math.round((c.y - c.h / 2) / E), w: Math.round(c.w / E), h: Math.round(c.h / E) };
      if (a.w < 4 || a.h < 4 || a.x >= lim[0] || a.y >= lim[1] || a.x + a.w < 1 || a.y + a.h < 1) return null;
      const r = root.Padroes.pinta(c.desenho, a, { esc: c.esc, fio: c.risco, graus: (c.graus || 0) + (c.g || 0), sem: c.sem, some: c.esvai, texto: c.micro, cx: c.cx, cy: c.cy }, lim);
      if (c.area === 'circulo' || c.canto > 0) {
        // a area tambem tem forma
        const W = c.w / 2,
          H = c.h / 2,
          q = Math.min(c.canto || 0, W, H);
        for (let j = 0, p = 0; j < r.h; j++)
          for (let i = 0; i < r.w; i++, p++) {
            if (!r.m[p]) continue;
            const u = Math.abs((r.x + i + 0.5) * E - c.x),
              v = Math.abs((r.y + j + 0.5) * E - c.y);
            if (c.area === 'circulo' ? (u / W) ** 2 + (v / H) ** 2 > 1 : Math.hypot(Math.max(0, u - W + q), Math.max(0, v - H + q)) > q) r.m[p] = 0;
          }
      }
      return r;
    },
    forma: (c, lim) =>
      pintaEm(c, c.w + 0.2, c.h + 0.2, lim, (x) => {
        if (K.FORMAS[c.forma]?.faz) return K.FORMAS[c.forma].faz(x, c.w, c.h, { ...c, canto: c.canto || 0, vao: c.vao ?? 0.6 });
        const f = c.forma,
          e = c.esp,
          w = c.w,
          h = c.h;
        x.beginPath();
        if (f === 'linha') return x.fillRect(-w / 2, -h / 2, w, h);
        if (f === 'circulo') {
          x.ellipse(0, 0, w / 2, h / 2, 0, 0, 7);
          if (e) x.ellipse(0, 0, Math.max(0, w / 2 - e), Math.max(0, h / 2 - e), 0, 0, 7);
        } else {
          x.roundRect(-w / 2, -h / 2, w, h, Math.min(c.canto || 0, w / 2, h / 2));
          if (e) x.roundRect(-w / 2 + e, -h / 2 + e, Math.max(0, w - 2 * e), Math.max(0, h - 2 * e), Math.max(0, Math.min(c.canto || 0, w / 2, h / 2) - e));
        }
        x.fill('evenodd');
      }),
  };
  const qrs = new Map();
  K.qr = (t) => {
    t = String(t || '').trim();
    if (!t) return null;
    if (!qrs.has(t)) {
      if (qrs.size > 40) qrs.clear();
      qrs.set(t, root.QR.faz(t));
    }
    return qrs.get(t);
  };
  /* tamanho de um quadradinho do QR, em mm: abaixo de 0,35 a camera do celular se perde */
  K.moduloQr = (c) => {
    const q = K.qr(c.conteudo);
    return q ? Math.floor(c.w / E / (q.n + (c.fundo ? 6 : 0))) * E : 0;
  };
  K.minimoQr = (c) => {
    const q = K.qr(c.conteudo);
    return q ? Math.ceil((q.n + (c.fundo ? 6 : 0)) * 0.4 * 2) / 2 : 10;
  };

  const FORCA = { pot: 100, vel: 40, pas: 1 };
  const AREAS = ['liso', 'cromado', 'escovado', 'jateado', 'relevo', 'contorno', 'degrade', 'padrao'];
  K.NOMES = { imagem: 'Imagem', texto: 'Texto', qr: 'QR Code', forma: 'Forma', icone: 'Ícone', padrao: 'Fundo' };
  K.camada = (tipo, ch, forca, o = {}) => ({
    id: K.novoId(),
    tipo,
    nome: K.NOMES[tipo],
    x: ch.w / 2,
    y: ch.h / 2,
    w: 20,
    h: 20,
    g: 0,
    acab: 'liso',
    ...FORCA,
    ...forca,
    ...{
      imagem: { fundo: true, neg: false, corte: 50, brilho: 50, contraste: 50, grossura: 0 },
      texto: { texto: 'Seu texto', letra: 'reta', alt: 4, espaco: 0, entre: 50, alinha: 'c', fio: 3 },
      qr: { conteudo: '', fundo: true, redondo: false, w: 20, h: 20 },
      forma: { forma: 'moldura', esp: 0.2, canto: 2 },
      icone: { icone: 'estrela', esp: 0.25, w: 9, h: 9 },
      padrao: { desenho: 'guilhoche', esc: 50, risco: 2, graus: 0, sem: 1, esvai: 'nada', cx: 0, cy: 0, canto: 0, folga: 1.2 },
    }[tipo],
    ...o,
  });
  /* uma imagem entra inteira, do maior tamanho que ainda deixa margem */
  K.encaixa = (c, ch, prop, parte = 0.62) => {
    const l = K.lugar(ch),
      W = Math.min(ch.w, l.lim[0] * E),
      H = Math.min(ch.h, l.lim[1] * E),
      k = Math.min(W * parte, H * parte * prop);
    c.w = Math.round(k * 10) / 10;
    c.h = c.w / prop;
    c.x = ch.w / 2;
    c.y = ch.h / 2;
    return c;
  };

  /* ---- cartoes prontos: partes desenhadas sob medida ---- */
  K.MODELOS = {
    zirtuno: {
      nome: 'Zirtuno',
      fixo: true, // o desenho foi medido para esta chapa
      novo: () => ({
        pessoas: [{ nome: 'Seu Nome', tel: '32 90000 0000', email: 'voce@zirtuno.com' }],
        ativa: 0,
        cfg: { simbolo: { acab: 'liso' }, nome: { traco: 'B' }, contatos: { traco: 'B' }, corpo: { acab: 'relevo' }, bola: { acab: 'relevo' }, fundo: { traco: 'B' } },
      }),
      sob: (k) => k.pessoas[k.ativa]?.nome || 'Sem nome',
      partes: (k, f) =>
        D.PARTES[f].map((p) => {
          const c = k.cfg[p.id];
          return {
            id: p.id,
            nome: p.nome,
            tipo: p.tipo,
            acab: p.acab,
            c,
            selo: () => [p.tipo === 'traco' ? k.pessoas[k.ativa] : 0, D.selo(c), c.traco],
            calc: () => D.pontos(p.id, k.pessoas[k.ativa], { ...D.ACABAMENTOS[c.acab], ...c }),
          };
        }),
    },
  };
  /* desenhos que ja vem na malha do laser: um bit por ponto */
  const malhas = {};
  const malha = (id) => {
    if (!malhas[id]) {
      const [x, y, w, h, b] = root.MOMENT[id],
        s = atob(b),
        l = (w + 7) >> 3,
        m = new Uint8Array(w * h);
      for (let j = 0, p = 0; j < h; j++) for (let i = 0; i < w; i++, p++) m[p] = (s.charCodeAt(j * l + (i >> 3)) >> (7 - (i & 7))) & 1;
      malhas[id] = { x, y, w, h, m };
    }
    return { ...malhas[id] };
  };
  const VERSO_M = [['v_simbolo', 'verso_simbolo_escovado', 'Símbolo', ['pronto']], ['v_borda', 'verso_simbolo_borda', 'Borda', ['pronto']], ['v_casa', 'verso_casa_cheia', 'Pontos', ['pronto']]];
  const pronto = (nome, frente) => {
    const face = { f: frente, v: VERSO_M };
    return {
      nome,
      fixo: true,
      novo: () => ({ cfg: Object.fromEntries([...frente, ...VERSO_M].map(([id, , , a]) => [id, { acab: a[0] }])) }),
      partes: (k, f) =>
        face[f].map(([id, qual, n, acab]) => {
          const c = k.cfg[id];
          return { id, nome: n, tipo: 'area', acab, c, selo: () => D.selo(c), calc: () => D.apara(D.acaba(malha(qual), { ...D.ACABAMENTOS[c.acab], ...c })) };
        }),
    };
  };
  K.MODELOS.moment = pronto('The Moment', [['f_simbolo', 'minimalista_simbolo', 'Símbolo', AREAS], ['f_nome', 'minimalista_nome', 'Nome', ['liso']]]);
  K.MODELOS.bora = pronto('The Moment, Bóra', [
    ['b_convite', 'frente_convite', 'Bóra', ['pronto']],
    ['b_contorno', 'frente_contorno', 'Contorno', ['pronto']],
    ['b_jateado', 'frente_jateado', 'Halo', ['pronto']],
    ['b_nome', 'frente_nome', 'Nome', ['liso']],
    ['b_site', 'frente_site', 'Site', ['pronto']],
    ['b_insta', 'frente_instagram', 'Instagram', ['pronto']],
  ]);
  K.novo = (modelo, forca, o = {}) => {
    const m = K.MODELOS[modelo],
      k = { id: K.novoId(), modelo: modelo || null, nome: m ? m.nome : 'Novo cartão', chapa: { ...CHAPA }, f: [], v: [], ...(m ? m.novo() : {}), ...o };
    if (k.cfg) for (const p in k.cfg) k.cfg[p] = { ...FORCA, ...forca, ...k.cfg[p] };
    return k;
  };

  /* ---- partes de uma face ---- */
  const guardado = new Map(); // cartao + parte -> { selo, r }
  K.esquece = (id) => {
    for (const k of guardado.keys()) if (k.startsWith(id + '/')) guardado.delete(k);
  };
  const FORA = new Set(['pot', 'vel', 'pas', 'nome', 'id', 'some', 'vaza', 'folga', 'papel']);
  K.partes = (k, f) => {
    const m = K.MODELOS[k.modelo],
      l = K.lugar(k.chapa);
    const livres = k[f].map((c) => ({
      id: c.id,
      nome: c.nome,
      tipo: c.tipo,
      livre: true,
      acab: c.tipo === 'imagem' ? (K.fontes.get(c.arq)?.info.foto ? ['grao', 'pontos', 'linhas', 'esboco', ...AREAS] : [...AREAS, 'grao', 'pontos', 'linhas', 'esboco']) : c.tipo === 'qr' ? ['liso', 'jateado'] : c.tipo === 'padrao' ? ['liso'] : AREAS,
      c,
      selo: () => [Object.entries(c).filter(([q]) => !FORA.has(q)), k.chapa.w, k.chapa.h, l.lim, c.tipo === 'imagem' && !!K.fontes.get(c.arq)],
      calc: () => {
        const r = TIPOS[c.tipo](c, l.lim);
        return r && D.apara(D.acaba(r, { ...D.ACABAMENTOS[c.acab], ...c }));
      },
    }));
    return [...(m ? m.partes(k, f) : []), ...livres].map((p) => ({
      ...p,
      face: f,
      r: () => {
        const s = JSON.stringify([p.selo(), !p.livre && [p.c.dx, p.c.dy], p.c.linha]),
          ch = k.id + '/' + p.id,
          g = guardado.get(ch);
        if (g && g.s === s) return g.r;
        let r = p.calc();
        if (r && !p.livre && (p.c.dx || p.c.dy)) r = D.corta({ ...r, x: r.x + (p.c.dx || 0), y: r.y + (p.c.dy || 0) }, l.lim); // parte pronta, tirada do lugar
        if (r && p.c.linha) r = D.corta(root.Linha.previa(r), l.lim); // o laser passa uma vez so em cima do traco
        guardado.set(ch, { s: JSON.stringify([p.selo(), !p.livre && [p.c.dx, p.c.dy], p.c.linha]), r }); // o texto acerta a propria largura enquanto calcula
        return r;
      },
    }));
  };
  /* o padrao se afasta do que esta por cima dele: em volta de cada letra ou num quadro em volta de cada parte */
  const respira = (r, oc, l, n, jeito) => {
    const C = 4, // conta em celulas de 0,2 mm: a beira do respiro nao precisa mais que isso
      W = Math.ceil(l.W / C),
      H = Math.ceil(l.H / C),
      o = new Uint8Array(W * H);
    let algo = false;
    for (let j = 0, p = 0; j < l.H; j++) for (let i = 0; i < l.W; i++, p++) if (oc[p]) (o[((j / C) | 0) * W + ((i / C) | 0)] = 1), (algo = true);
    if (!algo) return r;
    let d = D.distancia(o, W, H, 1);
    const f = (n * 5) / C;
    if (jeito !== 'letra') {
      // fecha os vaos entre letras: o texto fica numa faixa limpa, sem riscos no meio dele
      const g = Math.max(f * 1.6, 60),
        m = new Uint8Array(W * H);
      for (let p = 0; p < m.length; p++) m[p] = d[p] <= g ? 1 : 0;
      const v = D.distancia(m, W, H, 0);
      for (let p = 0; p < m.length; p++) m[p] = m[p] && v[p] > g - f ? 1 : 0;
      d = Uint16Array.from(m, (q) => (q ? 0 : 9999));
    }
    const s = Uint8Array.from(r.m);
    for (let j = 0, p = 0; j < r.h; j++) for (let i = 0, a = (((r.y + j) / C) | 0) * W; i < r.w; i++, p++) if (s[p] && d[a + (((r.x + i) / C) | 0)] <= f) s[p] = 0;
    return D.apara({ ...r, m: s });
  };
  /* a face montada: cada ponto pertence a uma parte so, a de cima. Camada que vaza nao queima: abre um vao no que esta embaixo */
  K.face = (k, f) => {
    const ps = K.partes(k, f).filter((p) => !p.c.some),
      l = K.lugar(k.chapa),
      res = ps.map((p, i) => ({ p, n: i + 1, r: p.r() })),
      livres = res.filter((q) => q.p.livre && q.r);
    if (livres.length && res.filter((q) => q.r).length > 1) {
      const oc = new Uint8Array(l.W * l.H);
      for (let i = res.length - 1; i >= 0; i--) {
        const q = res[i];
        if (!q.r) continue;
        const { x, y, w, h, m } = q.r,
          vaza = q.p.c.vaza,
          folga = q.p.c.tipo === 'padrao' ? Math.round((q.p.c.folga || 0) / E) : 0;
        if (folga) {
          q.r = respira(q.r, oc, l, folga, q.p.c.respiro);
          if (!q.r) continue;
          for (let j = 0; j < q.r.h; j++) for (let u = 0, o = (q.r.y + j) * l.W + q.r.x, s = j * q.r.w; u < q.r.w; u++) if (q.r.m[s + u]) oc[o + u] = 1;
          continue;
        }
        let bate = false;
        if (!vaza)
          for (let j = 0; j < h && !bate; j++) for (let u = 0, o = (y + j) * l.W + x, s = j * w; u < w; u++) if (m[s + u] && oc[o + u]) { bate = true; break; }
        if (bate) {
          const n = Uint8Array.from(m);
          for (let j = 0; j < h; j++) for (let u = 0, o = (y + j) * l.W + x, s = j * w; u < w; u++) if (oc[o + u]) n[s + u] = 0;
          q.r = D.apara({ x, y, w, h, m: n });
          if (!q.r) continue;
        }
        const r = q.r;
        for (let j = 0; j < r.h; j++) for (let u = 0, o = (r.y + j) * l.W + r.x, s = j * r.w; u < r.w; u++) if (r.m[s + u]) oc[o + u] = 1;
        if (vaza) q.r = null;
      }
    }
    return res;
  };
  /* o mapa que o 3D mostra: metal e numero da parte */
  K.mapa = (ch, rs, fora) => {
    const l = K.lugar(ch),
      t = new Uint8Array(l.W * l.H * 2);
    for (const { r, n } of rs) {
      if (!r || n === fora) continue;
      for (let j = 0, q = 0; j < r.h; j++) {
        let o = ((r.y + j) * l.W + r.x) * 2;
        for (let i = 0; i < r.w; i++, q++, o += 2)
          if (r.m[q]) {
            t[o] = 255;
            t[o + 1] = n;
          }
      }
    }
    return t;
  };
  K.sozinha = (ch, r) => {
    const l = K.lugar(ch),
      t = new Uint8Array(l.W * l.H);
    if (r) for (let j = 0, q = 0; j < r.h; j++) for (let i = 0, o = (r.y + j) * l.W + r.x; i < r.w; i++, q++) if (r.m[q]) t[o + i] = 255;
    return t;
  };
  /* a caixa de uma camada, em mm, sem o giro */
  K.caixa = (c) => [c.x - c.w / 2, c.y - c.h / 2, c.x + c.w / 2, c.y + c.h / 2];
  /* passa do que o laser alcanca? */
  K.corta = (k, c) => {
    const l = K.lugar(k.chapa),
      [w, h] = girada(c.w, c.h, K.giro(c)),
      f = 0.06;
    return c.x - w / 2 < -f || c.y - h / 2 < -f || c.x + w / 2 > l.lim[0] * E + f || c.y + h / 2 > l.lim[1] * E + f;
  };
  /* um lugar vago para uma parte nova, o mais perto do meio; sem espaco, o meio */
  K.vago = (ch, rs, w, h) => {
    const l = K.lugar(ch),
      P = 20,
      W = Math.floor(l.lim[0] / P),
      H = Math.floor(l.lim[1] / P),
      s = new Uint32Array((W + 1) * (H + 1)),
      o = new Uint8Array(W * H);
    let algo = false;
    for (const { r } of rs) if (r) for (let j = 0, q = 0; j < r.h; j++) for (let i = 0; i < r.w; i++, q++) if (r.m[q]) (o[Math.min(H - 1, ((r.y + j) / P) | 0) * W + Math.min(W - 1, ((r.x + i) / P) | 0)] = 1), (algo = true);
    if (!algo) return [ch.w / 2, ch.h / 2];
    for (let j = 0; j < H; j++) for (let i = 0, q = 0; i < W; i++) (q += o[j * W + i]), (s[(j + 1) * (W + 1) + i + 1] = s[j * (W + 1) + i + 1] + q);
    const a = Math.ceil(w) + 2,
      b = Math.ceil(h) + 2;
    let m = null;
    for (let y = 1; y + b < H; y++)
      for (let x = 1; x + a < W; x++) {
        const u = (i, j) => s[j * (W + 1) + i];
        if (u(x + a, y + b) - u(x, y + b) - u(x + a, y) + u(x, y)) continue;
        const X = x + a / 2,
          Y = y + b / 2,
          d = Math.min(Math.abs(X - ch.w / 2) * 0.6, 9) + Math.hypot(X - ch.w / 2, Y - ch.h / 2);
        if (!m || d < m[0]) m = [d, X, Y];
      }
    return m ? [Math.abs(m[1] - ch.w / 2) < 0.8 ? ch.w / 2 : m[1], Math.abs(m[2] - ch.h / 2) < 0.8 ? ch.h / 2 : m[2]] : [ch.w / 2, ch.h / 2];
  };
  /* a chapa mudou de tamanho: tudo acompanha */
  K.reparte = (k, a, b) => {
    if (a.w === b.w && a.h === b.h) return;
    for (const f of ['f', 'v'])
      for (const c of k[f]) {
        c.x *= b.w / a.w;
        c.y *= b.h / a.h;
        if (c.tipo === 'padrao' && c.w > a.w * 0.6) {
          const q = K.moldura(b); // o fundo continua cobrindo a chapa
          Object.assign(c, { x: q.x, y: q.y, w: q.w, h: q.h });
          continue;
        }
        if (c.tipo === 'forma' && ['moldura', 'dupla', 'deco', 'cantos'].includes(c.forma)) {
          Object.assign(c, K.moldura(b), { canto: c.canto });
          continue;
        }
        const e = Math.min(1, (b.w * 0.9) / c.w, (b.h * 0.9) / c.h);
        c.w *= e;
        c.h *= e;
        if (c.alt) c.alt *= e;
      }
  };
  /* a area de um fundo: a mesma margem da moldura */
  K.fundo = (ch) => {
    const { x, y, w, h } = K.moldura(ch);
    return { x, y, w, h };
  };
  /* moldura igual dos quatro lados, dentro do que o laser alcanca */
  K.moldura = (ch) => {
    const l = K.lugar(ch).lim,
      m = Math.max(4, ch.w - l[0] * E + 0.6, ch.h - l[1] * E + 0.6);
    return { x: ch.w / 2, y: ch.h / 2, w: ch.w - 2 * m, h: ch.h - 2 * m, canto: Math.max(0, Math.min(ch.r, 2)), g: 0 };
  };
  K.imagens = (k) => [...new Set([...[...k.f, ...k.v].filter((c) => c.tipo === 'imagem').map((c) => c.arq), k.monta?.simbolo?.arq].filter(Boolean))];
  /* letras que a pessoa trouxe e este cartao usa */
  K.letrasDe = (k) => [...new Set([...[...k.f, ...k.v].map((c) => c.letra), k.monta?.simbolo?.letra].filter((l) => /^p-/.test(l || '')).map((l) => l.slice(2)))];
  /* so a forma de uma camada, sem textura: para as miniaturas */
  K.solta = (c, lim) => TIPOS[c.tipo](c, lim);
  root.Cartoes = K;
})(window);
