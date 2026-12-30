/* Do desenho em pontos ao caminho do laser: acha o eixo de cada traco e a silhueta do conjunto.
   Ponto vizinho a ponto vizinho o laser queima; onde ha salto, a maquina apaga o laser e anda. */
(function (root) {
  const L = {};

  /* afina ate sobrar um ponto de largura, sem partir o traco (Zhang e Suen, so na beira) */
  L.eixo = (r) => {
    const W = r.w + 2,
      H = r.h + 2,
      m = new Uint8Array(W * H);
    let vivos = [];
    for (let j = 0, p = 0; j < r.h; j++) for (let i = 0, q = (j + 1) * W + 1; i < r.w; i++, p++, q++) if (r.m[p]) (m[q] = 1), vivos.push(q);
    const N = [-W, -W + 1, 1, W + 1, W, W - 1, -1, -W - 1];
    for (let mudou = true; mudou; ) {
      mudou = false;
      for (let passo = 0; passo < 2; passo++) {
        const sai = [];
        for (const q of vivos) {
          let n = 0,
            t = 0,
            a = m[q + N[7]];
          for (let k = 0; k < 8; k++) {
            const v = m[q + N[k]];
            n += v;
            if (!a && v) t++;
            a = v;
          }
          if (n < 2 || n > 6 || t !== 1) continue;
          const c = m[q + N[0]],
            d = m[q + N[2]],
            b = m[q + N[4]],
            e = m[q + N[6]];
          if (passo ? c * d * e || c * b * e : c * d * b || d * b * e) continue;
          sai.push(q);
        }
        if (!sai.length) continue;
        mudou = true;
        for (const q of sai) m[q] = 0;
        vivos = vivos.filter((q) => m[q]);
      }
    }
    // degraus em L: o ponto do canto sobra quando tira-lo nao parte o traco. Um por vez, para nunca abrir vao
    for (const q of vivos) {
      let c = 0,
        n = 0;
      for (let k = 0; k < 8; k++) n += m[q + N[k]];
      if (n < 2) continue;
      for (let k = 0; k < 8; k += 2) if (!m[q + N[k]] && (m[q + N[k + 1]] || m[q + N[(k + 2) % 8]])) c++;
      const canto = [0, 2, 4, 6].some((k) => m[q + N[k]] && m[q + N[(k + 2) % 8]]);
      if (canto && c === 1) m[q] = 0;
    }
    return { m, W, H, lista: vivos.filter((q) => m[q]) };
  };

  /* segue o eixo e devolve os tracos: listas de [x, y] em pontos da parte */
  L.tracos = (r) => {
    const { m, W, lista } = L.eixo(r),
      N = [1, W, -1, -W, W + 1, W - 1, -W - 1, -W + 1], // primeiro os vizinhos de lado
      visto = new Uint8Array(m.length),
      grau = (q) => N.reduce((s, k) => s + m[q + k], 0),
      saida = [];
    const segue = (q0) => {
      const c = [];
      // um ramo comeca no ponto de onde ele sai, para nao ficar falha na emenda
      if (grau(q0) > 1) {
        const pai = N.find((k) => m[q0 + k] && visto[q0 + k]);
        if (pai !== undefined) c.push(q0 + pai);
      }
      let q = q0,
        rumo = c.length ? q0 - c[0] : 0;
      while (true) {
        visto[q] = 1;
        c.push(q);
        let melhor = 0,
          nota = -9;
        for (const k of N) {
          if (!m[q + k] || visto[q + k]) continue;
          const x = (d) => ((d + W + 1) % W) - 1,
            y = (d) => Math.round((d - x(d)) / W),
            a = rumo ? (x(k) * x(rumo) + y(k) * y(rumo)) / (Math.hypot(x(k), y(k)) * Math.hypot(x(rumo), y(rumo))) : 0,
            v = a + (Math.abs(k) === 1 || Math.abs(k) === W ? 0.3 : 0); // reto primeiro
          if (v > nota) (nota = v), (melhor = k);
        }
        if (!melhor) break;
        rumo = melhor;
        q += melhor;
      }
      if (c.length > 6 && N.includes(c[0] - q)) c.push(c[0]); // fecha a volta
      saida.push(c.map((p) => [(p % W) - 1, ((p / W) | 0) - 1]));
    };
    for (const q of lista) if (!visto[q] && grau(q) === 1) segue(q);
    for (const q of lista) if (!visto[q] && N.some((k) => m[q + k] && visto[q + k])) segue(q);
    for (const q of lista)
      if (!visto[q]) {
        segue(q);
        // o que sobrou preso a esta volta
        let mais = true;
        while (mais) {
          mais = false;
          const u = saida[saida.length - 1];
          for (const [x, y] of u) {
            const p = (y + 1) * W + x + 1,
              k = N.find((d) => m[p + d] && !visto[p + d]);
            if (k !== undefined) {
              segue(p + k);
              mais = true;
              break;
            }
          }
        }
      }
    return saida;
  };

  /* do fim de um traco ao comeco do mais proximo, virando o traco quando a outra ponta esta mais perto */
  L.ordena = (ts) => {
    const falta = ts.map((t) => t),
      ok = [];
    let x = 0,
      y = 0;
    while (falta.length) {
      let m = 0,
        d = Infinity,
        inv = false;
      for (let i = 0; i < falta.length; i++) {
        const t = falta[i],
          a = t[0],
          b = t[t.length - 1],
          p = (a[0] - x) ** 2 + (a[1] - y) ** 2,
          q = (b[0] - x) ** 2 + (b[1] - y) ** 2;
        if (p < d) (d = p), (m = i), (inv = false);
        if (q < d) (d = q), (m = i), (inv = true);
      }
      const t = falta[m];
      falta[m] = falta[falta.length - 1];
      falta.pop();
      if (inv) t.reverse();
      ok.push(t);
      [x, y] = t[t.length - 1];
    }
    return ok;
  };

  /* quanto o traco tem de largura, em pontos: so o que e fino vale a pena percorrer */
  L.largura = (r) => {
    const n = r.m.reduce((s, v) => s + v, 0),
      e = L.eixo(r).lista.length;
    return e ? n / e : 99;
  };

  /* a parte como o laser vai deixar: uma passada so em cima do eixo, com a largura do feixe */
  L.previa = (r) => {
    const { m, W, lista } = L.eixo(r),
      s = new Uint8Array((r.w + 1) * (r.h + 1)),
      w = r.w + 1;
    for (const q of lista) {
      const x = (q % W) - 1,
        y = ((q / W) | 0) - 1;
      s[y * w + x] = s[y * w + x + 1] = s[(y + 1) * w + x] = s[(y + 1) * w + x + 1] = 1;
    }
    return { x: r.x, y: r.y, w, h: r.h + 1, m: s };
  };

  /* x e y de 2 bytes cada, a partir do canto da caixa, com um ponto de folga: nenhum programa oficial usa o zero */
  L.empacota = (r) => {
    const ts = L.ordena(L.tracos(r)),
      n = ts.reduce((s, t) => s + t.length, 0),
      b = new Uint8Array(n * 4),
      mx = r.x > 0 ? 1 : 0, // encostado na beira da area, vai sem a folga
      my = r.y > 0 ? 1 : 0;
    let p = 0,
      salto = 0,
      a = null;
    for (const t of ts)
      for (const [x, y] of t) {
        if (a && Math.max(Math.abs(a[0] - x), Math.abs(a[1] - y)) > 1) salto += Math.hypot(a[0] - x, a[1] - y);
        a = [x, y];
        b[p++] = (x + mx) >> 8;
        b[p++] = (x + mx) & 255;
        b[p++] = (y + my) >> 8;
        b[p++] = (y + my) & 255;
      }
    return { dados: b, pontos: n, salto, tracos: ts.length, x: r.x - mx, y: r.y - my, w: r.w + mx, h: r.h + my };
  };

  /* a silhueta de um conjunto de partes, para a luz andar em volta. Devolve pontos da chapa, no maximo max */
  L.silhueta = (rs, max = 1900) => {
    const C = 4, // celulas de 0,2 mm
      vale = rs.filter(Boolean);
    if (!vale.length) return [];
    const x0 = Math.min(...vale.map((r) => r.x)),
      y0 = Math.min(...vale.map((r) => r.y)),
      w = Math.ceil((Math.max(...vale.map((r) => r.x + r.w)) - x0) / C) + 10,
      h = Math.ceil((Math.max(...vale.map((r) => r.y + r.h)) - y0) / C) + 10,
      o = new Uint8Array(w * h),
      g = 3; // junta letras vizinhas
    for (const r of vale) for (let j = 0, p = 0; j < r.h; j++) for (let i = 0; i < r.w; i++, p++) if (r.m[p]) o[((((r.y - y0 + j) / C) | 0) + 5) * w + (((r.x - x0 + i) / C) | 0) + 5] = 1;
    const m = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (o[j * w + i]) for (let b = Math.max(1, j - g); b <= Math.min(h - 2, j + g); b++) for (let a = Math.max(1, i - g); a <= Math.min(w - 2, i + g); a++) if ((a - i) ** 2 + (b - j) ** 2 <= g * g + 1) m[b * w + a] = 1;
    const enche = (de) => {
      const f = [de];
      visto[de] = 1;
      while (f.length) {
        const q = f.pop();
        for (const k of [1, -1, w, -w, w + 1, w - 1, -w + 1, -w - 1]) if (m[q + k] && !visto[q + k]) (visto[q + k] = 1), f.push(q + k);
      }
    };
    const visto = new Uint8Array(w * h),
      R = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]],
      voltas = [];
    for (let q = 0; q < w * h; q++) {
      if (!m[q] || visto[q]) continue;
      enche(q);
      let x = q % w,
        y = (q / w) | 0,
        d = 0;
      const v = [[x, y]],
        [xi, yi] = [x, y];
      for (let n = 0; n < 4 * (w + h) * 8; n++) {
        let k = 0;
        for (; k < 8; k++) {
          const t = (d + 5 + k) % 8;
          if (m[(y + R[t][1]) * w + x + R[t][0]]) {
            x += R[t][0];
            y += R[t][1];
            d = t;
            break;
          }
        }
        if (k === 8) break;
        if (x === xi && y === yi) break;
        v.push([x, y]);
      }
      v.push([xi, yi]);
      voltas.push(v.map(([a, b]) => [x0 + (a - 5) * C, y0 + (b - 5) * C]));
    }
    const n = voltas.reduce((s, v) => s + v.length, 0),
      p = Math.max(1, n / max),
      s = [];
    for (const v of L.ordena(voltas)) for (let i = 0; i < v.length; i += p) s.push(v[Math.floor(i)]);
    return s.slice(0, max);
  };
  root.Linha = L;
})(window);
