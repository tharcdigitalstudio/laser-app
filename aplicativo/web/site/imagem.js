/* De uma imagem qualquer ao que o laser queima: acha o fundo, decide se e desenho ou foto e devolve forma ou tons.
   No metal preto, o que o laser queima fica claro. Por isso um logo preto em papel branco vira metal, e o branco vira chapa. */
(function (root) {
  const D = root.Desenho,
    E = D.E,
    I = {};
  const tela = (w, h) => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  };
  const lum = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

  /* olha a imagem uma vez e tira as conclusoes que o resto usa */
  I.analisa = (fonte) => {
    const k = Math.min(1, 420 / Math.max(fonte.width, fonte.height)),
      c = tela(fonte.width * k, fonte.height * k),
      x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high';
    x.drawImage(fonte, 0, 0, c.width, c.height);
    const { width: w, height: h } = c,
      d = x.getImageData(0, 0, w, h).data;
    let vazios = 0;
    for (let p = 3; p < d.length; p += 4) if (d[p] < 200) vazios++;
    const alfa = vazios > w * h * 0.004;
    // a cor da beirada, e se ela e uma so
    const beira = [];
    for (let i = 0; i < w; i++) beira.push(i, (h - 1) * w + i);
    for (let j = 1; j < h - 1; j++) beira.push(j * w, j * w + w - 1);
    let fundo = null,
      ruido = 0;
    if (!alfa) {
      const meio = (o) => beira.map((p) => d[4 * p + o]).sort((a, b) => a - b)[beira.length >> 1],
        f = [meio(0), meio(1), meio(2)],
        dist = beira.map((p) => Math.hypot(d[4 * p] - f[0], d[4 * p + 1] - f[1], d[4 * p + 2] - f[2])),
        perto = dist.filter((v) => v < 42);
      if (perto.length > beira.length * 0.86) {
        fundo = f;
        ruido = perto.reduce((s, v) => s + v, 0) / perto.length;
      }
    }
    // o que e conteudo, a caixa dele e as cores que tem
    const tol = Math.max(26, ruido * 3 + 16),
      cores = new Map(),
      luz = [];
    let a = w,
      b = -1,
      e = h,
      f = -1,
      n = 0,
      soma = 0;
    for (let j = 0, p = 0; j < h; j++)
      for (let i = 0; i < w; i++, p += 4) {
        if (d[p + 3] < 128) continue;
        if (fundo && Math.hypot(d[p] - fundo[0], d[p + 1] - fundo[1], d[p + 2] - fundo[2]) < tol) continue;
        n++;
        if (i < a) a = i;
        if (i > b) b = i;
        if (j < e) e = j;
        f = j;
        const l = lum(d[p], d[p + 1], d[p + 2]),
          q = ((d[p] >> 5) << 6) | ((d[p + 1] >> 5) << 3) | (d[p + 2] >> 5);
        soma += l;
        luz.push(l);
        cores.set(q, (cores.get(q) || 0) + 1);
      }
    if (!n) return { alfa, fundo, foto: false, escuro: true, um: true, tol, caixa: [0, 0, 1, 1], de: 0, ate: 1 };
    const ordem = [...cores.values()].sort((u, v) => v - u);
    let ac = 0,
      quantas = 0;
    for (const v of ordem) {
      ac += v;
      quantas++;
      if (ac > n * 0.86) break;
    }
    luz.sort((u, v) => u - v);
    const pc = (t) => luz[Math.min(luz.length - 1, Math.floor(t * luz.length))],
      foto = quantas > 9 && pc(0.95) - pc(0.05) > 0.22,
      junto = alfa || fundo;
    return {
      alfa,
      fundo,
      tol,
      foto,
      escuro: soma / n < 0.5, // o conteudo e escuro?
      um: pc(0.92) - pc(0.08) < 0.24, // uma cor so
      caixa: junto && b > a ? [Math.max(0, a - 1) / w, Math.max(0, e - 1) / h, Math.min(w, b + 2) / w, Math.min(h, f + 2) / h] : [0, 0, 1, 1],
      de: pc(0.015),
      ate: Math.max(pc(0.985), pc(0.015) + 0.15),
    };
  };

  /* tira o fundo a partir das beiradas: o branco de dentro do desenho continua la */
  I.recorta = (fonte, info, folga = 0) => {
    const c = tela(fonte.width, fonte.height),
      x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(fonte, 0, 0);
    if (!info.fundo) return c;
    const { width: w, height: h } = c,
      M = x.getImageData(0, 0, w, h),
      d = M.data,
      [r, g, b] = info.fundo,
      lim = (info.tol + folga) ** 2,
      fora = new Uint8Array(w * h),
      fila = new Int32Array(w * h);
    let n = 0;
    const poe = (p) => {
      if (fora[p]) return;
      const q = 4 * p,
        s = (d[q] - r) ** 2 + (d[q + 1] - g) ** 2 + (d[q + 2] - b) ** 2;
      if (s < lim) (fora[p] = 1), (fila[n++] = p);
    };
    for (let i = 0; i < w; i++) poe(i), poe((h - 1) * w + i);
    for (let j = 0; j < h; j++) poe(j * w), poe(j * w + w - 1);
    for (let k = 0; k < n; k++) {
      const p = fila[k],
        i = p % w;
      if (i) poe(p - 1);
      if (i < w - 1) poe(p + 1);
      if (p >= w) poe(p - w);
      if (p < (h - 1) * w) poe(p + w);
    }
    if (info.foto) {
      // na foto, a beirada misturada com o fundo vira um fio claro: come mais dois pixels
      for (let v = 1; v < 3; v++)
        for (let j = 1; j < h - 1; j++)
          for (let i = 1, p = j * w + 1; i < w - 1; i++, p++) if (!fora[p] && (fora[p - 1] === v || fora[p + 1] === v || fora[p - w] === v || fora[p + w] === v)) fora[p] = v + 1;
    }
    for (let p = 0; p < w * h; p++) if (fora[p]) d[4 * p + 3] = 0;
    x.putImageData(M, 0, 0);
    return c;
  };

  /* quanto cada cor deve queimar, de 0 a 1, antes do negativo */
  const peso = (info, foto) => {
    if (foto) return lum;
    if (info.fundo) {
      // desenho em papel: o que se afasta da cor do papel e tinta, seja qual for a cor
      const [r, g, b] = info.fundo,
        cheio = Math.max(70, 0.62 * Math.hypot(Math.max(r, 255 - r), Math.max(g, 255 - g), Math.max(b, 255 - b)) * (info.um ? 0.62 : 1));
      return (R, G, B) => Math.min(1, Math.hypot(R - r, G - g, B - b) / cheio);
    }
    if (info.alfa && info.um) return () => 1;
    return info.escuro ? (r, g, b) => 1 - lum(r, g, b) : lum;
  };

  /* o corte que a pessoa pediu, em % de cada lado */
  const aparado = ([a, b, c, d], r) => (r ? [a + ((c - a) * (r.e || 0)) / 100, b + ((d - b) * (r.t || 0)) / 100, c - ((c - a) * (r.d || 0)) / 100, d - ((d - b) * (r.b || 0)) / 100] : [a, b, c, d]);
  /* a camada na grade do laser. Devolve forma (m) ou, para foto, tons (t) */
  I.pontos = (f, c, lim) => {
    const { info } = f,
      foto = !!D.ACABAMENTOS[c.acab]?.foto,
      tira = c.fundo && (info.fundo || info.alfa),
      fonte = tira && info.fundo ? (f.recorte ||= I.recorta(f.fonte, info)) : f.fonte,
      [x0, y0, x1, y1] = aparado(f.caixa || info.caixa, c.recorte),
      a = (c.g * Math.PI) / 180,
      cs = Math.abs(Math.cos(a)),
      sn = Math.abs(Math.sin(a)),
      W = c.w * cs + c.h * sn,
      H = c.w * sn + c.h * cs,
      X = Math.max(0, Math.floor((c.x - W / 2) / E)),
      Y = Math.max(0, Math.floor((c.y - H / 2) / E)),
      w = Math.min(lim[0], Math.ceil((c.x + W / 2) / E)) - X,
      h = Math.min(lim[1], Math.ceil((c.y + H / 2) / E)) - Y;
    if (w < 1 || h < 1) return null;
    const s = foto ? 1 : 2,
      cv = tela(w * s, h * s),
      x = cv.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';
    x.setTransform(s / E, 0, 0, s / E, -X * s, -Y * s);
    x.translate(c.x, c.y);
    x.rotate(a);
    if (c.espelha) x.scale(-1, 1);
    x.drawImage(fonte, x0 * fonte.width, y0 * fonte.height, (x1 - x0) * fonte.width, (y1 - y0) * fonte.height, -c.w / 2, -c.h / 2, c.w, c.h);
    if (!foto && c.neg && !c.fundo) {
      // fora do retangulo da imagem nao ha fundo para queimar
      x.globalCompositeOperation = 'destination-over';
      x.fillStyle = `rgba(${info.fundo ? info.fundo.join() : '0,0,0'},.03)`;
      x.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
    }
    const d = x.getImageData(0, 0, w * s, h * s).data,
      q = peso(info, foto),
      neg = !!c.neg;
    if (foto) {
      const t = new Uint8Array(w * h),
        k = 1 / (info.ate - info.de),
        br = ((c.brilho ?? 50) - 50) / 50,
        gama = Math.pow(2, -br * 1.5),
        ct = Math.pow(2, ((c.contraste ?? 50) - 50) / 32),
        cv2 = Float32Array.from({ length: 256 }, (_, i) => {
          let v = Math.max(0, Math.min(1, (i / 255 - info.de) * k));
          if (neg) v = 1 - v;
          v = Math.pow(v, gama);
          v = 0.5 + (v - 0.5) * ct;
          return Math.max(0, Math.min(1, v));
        });
      for (let p = 0, o = 0; p < t.length; p++, o += 4) {
        const al = d[o + 3] / 255;
        if (al > 0.02) t[p] = Math.round(255 * al * cv2[Math.round(255 * lum(d[o], d[o + 1], d[o + 2]))]);
      }
      return { x: X, y: Y, w, h, t };
    }
    const corte = 0.06 + 0.88 * (1 - (c.corte ?? 50) / 100),
      m = new Uint8Array(w * h),
      l = 4 * w * 2,
      v = (o) => {
        const al = d[o + 3] / 255;
        if (al < 0.02) return 0;
        if (al < 0.06) return neg && !c.fundo ? 1 : 0; // sem tirar o fundo, o negativo queima em volta do desenho
        const k = q(d[o], d[o + 1], d[o + 2]);
        return (c.fundo ? al * (neg ? 1 - k : k) : neg ? 1 - al * k : al * k) > corte ? 1 : 0;
      };
    for (let j = 0, p = 0; j < h; j++)
      for (let i = 0; i < w; i++, p++) {
        const o = 2 * j * l + 8 * i;
        m[p] = v(o) + v(o + 4) + v(o + l) + v(o + l + 4) > 1 ? 1 : 0;
      }
    return D.engrossa({ x: X, y: Y, w, h, m }, c.grossura || 0);
  };
  I.tela = tela;
  root.Imagem = I;
})(window);
