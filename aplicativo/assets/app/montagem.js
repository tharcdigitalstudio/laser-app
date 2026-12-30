/* O montador: dos dados da pessoa a um cartao inteiro. Cada peca tem um papel (nome, telefone, simbolo...) e nasce
   como camada comum, que depois se mexe a vontade. Mudar os dados refaz as pecas e guarda o que foi mexido a mao. */
(function (root) {
  const D = root.Desenho,
    K = root.Cartoes,
    E = D.E,
    MT = {};

  MT.PARES = [
    { id: 'traco', nome: 'Traço', a: { letra: 'traco', fio: 4, espaco: 6 }, b: { letra: 'traco', fio: 3 } },
    { id: 'romana', nome: 'Romana', a: { letra: 'romana', espaco: 6 }, b: { letra: 'traco', fio: 3 } },
    { id: 'elegante', nome: 'Elegante', a: { letra: 'elegante' }, b: { letra: 'geometrica', espaco: 6 } },
    { id: 'reta', nome: 'Reta', a: { letra: 'reta' }, b: { letra: 'reta' } },
    { id: 'moda', nome: 'Moda', a: { letra: 'moda', maiusc: true, espaco: 14 }, b: { letra: 'geometrica', espaco: 8 } },
    { id: 'classica', nome: 'Clássica', a: { letra: 'classica' }, b: { letra: 'classica', k: 1.12 } },
    { id: 'lapidar', nome: 'Lapidar', a: { letra: 'lapidar', maiusc: true, espaco: 12 }, b: { letra: 'lapidar', espaco: 4 } },
    { id: 'larga', nome: 'Larga', a: { letra: 'larga', maiusc: true, k: 0.72, espaco: 4 }, b: { letra: 'reta', espaco: 4 } },
    { id: 'estreita', nome: 'Estreita', a: { letra: 'cartaz', k: 1.35, espaco: 6 }, b: { letra: 'estreita', espaco: 6 } },
    { id: 'tecnica', nome: 'Técnica', a: { letra: 'tecnica', k: 0.8, espaco: 2 }, b: { letra: 'mono', k: 0.92 } },
    { id: 'deco', nome: 'Déco', a: { letra: 'italiana', maiusc: true, k: 1.1, espaco: 14 }, b: { letra: 'geometrica', espaco: 14, maiusc: true, k: 0.86 } },
    { id: 'assinatura', nome: 'Assinatura', a: { letra: 'assinatura', k: 1.45 }, b: { letra: 'lapidar', espaco: 4 } },
    { id: 'datilo', nome: 'Datilógrafo', a: { letra: 'datilo' }, b: { letra: 'datilo', k: 0.95 } },
  ];
  MT.letras = (m) => {
    const p = MT.PARES.find((q) => q.id === m.par) || MT.PARES[0];
    return [p.a.letra, p.b.letra, m.simbolo?.tipo === 'iniciais' ? (m.simbolo.letra || p.a.letra) : p.a.letra];
  };
  MT.CAMPOS = [
    ['nome', 'Nome', 'text', 'Nome e sobrenome'],
    ['cargo', 'Profissão', 'text', 'Fotografia, direito, tatuagem…'],
    ['empresa', 'Empresa', 'text', 'Se tiver'],
    ['fone', 'Telefone', 'tel', '32 99999 9999'],
    ['mail', 'E-mail', 'email', 'nome@empresa.com'],
    ['site', 'Site', 'url', 'www.site.com.br'],
    ['insta', 'Instagram', 'text', '@perfil'],
    ['lugar', 'Lugar', 'text', 'Cidade ou endereço'],
  ];
  const MOSTRA = { nome: 'Nome Sobrenome', cargo: 'Profissão', fone: '00 00000 0000', mail: 'nome@email.com' };
  MT.vazio = (m) => !MT.CAMPOS.some(([k]) => String(m.d?.[k] || '').trim());
  MT.novo = (d, o = {}) => ({ modelo: 'classico', d: { ...d }, par: 'romana', icones: false, moldura: 'nada', fundo: 'nada', esvai: 'nada', esc: 50, verso: 'nada', fundoV: 'nada', tam: 100, simbolo: { tipo: 'nada', icone: 'coroa' }, ...o });

  const ICONE = { fone: 'telefone', mail: 'carta', site: 'site', insta: 'instagram', lugar: 'lugar' };
  const iniciais = (n) => {
    const p = String(n || '').trim().split(/\s+/).filter((q) => q.length > 2 || /^[A-ZÀ-Ý]/.test(q));
    return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase() || 'A';
  };

  /* tudo o que um modelo precisa para posicionar */
  const mesa = (ch, m, aperto = 1) => {
    const l = K.lugar(ch).lim,
      red = ch.r >= Math.min(ch.w, ch.h) / 2 - 0.2, // chapa redonda: so o quadrado de dentro serve
      par = MT.PARES.find((q) => q.id === m.par) || MT.PARES[0],
      d = MT.vazio(m) ? MOSTRA : Object.fromEntries(MT.CAMPOS.map(([k]) => [k, String(m.d[k] || '').trim()])),
      k = Math.max(0.42, Math.min(ch.w / 86, ch.h / 54, 1.25) * (ch.h > ch.w ? Math.min(1.25, 54 / ch.w) : 1)) * (m.tam / 100) * aperto,
      fora = Math.max(ch.w - l[0] * E, ch.h - l[1] * E, 0),
      tem = m.moldura && m.moldura !== 'nada',
      beira = tem || (m.fundo && m.fundo !== 'nada') ? ch.w / 2 - K.moldura(ch).w / 2 : 0, // com moldura ou fundo, o texto fica dentro deles
      beiraY = beira ? ch.h / 2 - K.moldura(ch).h / 2 : 0,
      dentro = beira ? 1 : 0;
    const mx = red ? ch.w * 0.17 : Math.max(Math.min(8.6, ch.w * 0.1), ch.w - l[0] * E + 0.6, beira) + dentro * 3.2 * k,
      my = red ? ch.h * 0.17 : Math.max(Math.min(7.4, ch.h * 0.14), ch.h - l[1] * E + 0.6, beiraY) + dentro * 2.6 * k;
    const M = { ch, m, d, k, par, W: ch.w, H: ch.h, mx, my, x0: mx, x1: ch.w - mx, y0: my, y1: ch.h - my, cx: ch.w / 2, cy: ch.h / 2, L: ch.w - 2 * mx, A: ch.h - 2 * my, pe: ch.h > ch.w * 1.1, fora, f: [] };
    /* uma linha de texto, medida; encolhe para caber */
    M.texto = (papel, t, alt, tipo = 'b', { max = M.L, min = 0.95, ...o } = {}) => {
      if (!t) return null;
      const { k: kk = 1, ...l2 } = par[tipo],
        c = { tipo: 'texto', papel, nome: ROTULO[papel] || 'Texto', texto: t, alt: alt * k * kk, espaco: 0, entre: 50, alinha: 'c', fio: 3, g: 0, ...l2, ...o };
      let q = K.compoe(c);
      if (q.w > max) {
        c.alt = Math.max(min, (c.alt * max) / q.w);
        q = K.compoe(c);
      }
      c.alt = Math.round(c.alt * 20) / 20;
      if (c.letra === 'traco') c.fio = Math.max(2, Math.min(9, Math.round(c.alt * (tipo === 'a' ? 1.25 : 1.75))));
      q = K.compoe(c);
      return Object.assign(c, { w: q.w, h: q.h });
    };
    M.icone = (papel, i, l) => ({ tipo: 'icone', papel, nome: root.Icones.acha[i]?.nome || 'Ícone', icone: i, w: l, h: l, esp: Math.max(0.12, Math.min(0.3, l * 0.05)), g: 0 });
    /* o simbolo escolhido, com a altura pedida */
    M.simbolo = (h, o = {}) => {
      const s = m.simbolo || {};
      if (s.tipo === 'icone') return { ...M.icone('simbolo', s.icone, h), esp: Math.max(0.15, h * 0.03), nome: 'Símbolo', ...o };
      if (s.tipo === 'imagem' && s.arq) {
        const p = s.prop || 1,
          a = Math.min(h, (M.L * 0.8) / p);
        return { tipo: 'imagem', papel: 'simbolo', nome: 'Símbolo', arq: s.arq, w: a * p, h: a, fundo: true, neg: !!s.neg, corte: 50, brilho: 50, contraste: 50, grossura: 0, acab: s.foto ? 'grao' : 'liso', g: 0, ...o };
      }
      if (s.tipo === 'iniciais') return M.texto('simbolo', s.texto || iniciais(d.nome || d.empresa), h / k / (par.a.k || 1), 'a', { max: M.L * 0.8, espaco: 0, maiusc: false, nome: 'Símbolo', ...(s.letra ? { letra: s.letra } : {}), ...o });
      return null;
    };
    M.poe = (c, x, y, al = 'c', vert = 'meio') => {
      if (!c) return null;
      c.x = al === 'e' ? x + c.w / 2 : al === 'd' ? x - c.w / 2 : x;
      c.y = vert === 'topo' ? y + c.h / 2 : vert === 'base' ? y - c.h / 2 : y;
      if (c.tipo === 'texto') c.alinha = al;
      M.f.push(c);
      return c;
    };
    /* os contatos preenchidos, todos do mesmo tamanho, com icone se a pessoa quiser */
    M.contatos = (alt, quais = ['fone', 'mail', 'site', 'insta', 'lugar'], max = M.L) => {
      const tem = quais.filter((q) => d[q]),
        faz = (a) => tem.map((q) => M.texto(q, d[q], a, 'b', { max: max - (m.icones ? alt * k * 2.6 : 0) })),
        menor = Math.min(...faz(alt).map((c) => c.alt)) / k / (par.b.k || 1);
      return faz(Math.min(alt, menor)).map((t, n) => {
        const i = m.icones ? M.icone('i-' + tem[n], ICONE[tem[n]], t.alt * 1.7) : null;
        return { t, i, w: t.w + (i ? i.w + t.alt * 0.9 : 0), h: t.alt };
      });
    };
    /* contatos lado a lado, quebrando a linha quando enche; ancorados embaixo. Devolve a altura */
    M.fluxo = (cs, y) => {
      const v = 5.2 * k,
        ls = [];
      for (const c of cs) {
        const u = ls[ls.length - 1];
        if (u && u.w + v + c.w <= M.L && u.cs.length < 3) u.cs.push(c), (u.w += v + c.w);
        else ls.push({ cs: [c], w: c.w });
      }
      const passo = (cs[0]?.h || 0) + 1.9 * k;
      ls.forEach((l, i) => {
        const vao = l.cs.length > 1 ? Math.min(v * 1.7, (M.L - l.w) / (l.cs.length - 1) + v) : 0,
          w = l.cs.reduce((s, c) => s + c.w, 0) + vao * (l.cs.length - 1);
        let x = M.cx - w / 2;
        for (const c of l.cs) M.linhaC(c, x, y - (ls.length - 1 - i) * passo - c.h / 2, 'e'), (x += c.w + vao);
      });
      return ls.length ? ls.length * passo - 1.9 * k : 0;
    };
    M.linhaC = (q, x, y, al) => {
      const x0 = al === 'e' ? x : al === 'd' ? x - q.w : x - q.w / 2;
      if (q.i) M.poe(q.i, x0 + q.i.w / 2, y);
      M.poe(q.t, x0 + q.w - q.t.w, y, 'e');
    };
    /* uma pilha de linhas: cada item { h, poe(x, y, al) } com um vao antes */
    M.pilha = (itens, x, y, al, ancora = 'topo') => {
      const v = itens.filter((i) => i && i.c),
        h = v.reduce((s, i, n) => s + i.h + (n ? i.vao : 0), 0);
      let t = ancora === 'topo' ? y : ancora === 'base' ? y - h : y - h / 2;
      v.forEach((i, n) => {
        if (n) t += i.vao;
        i.t ? M.linhaC(i.c, x, t + i.h / 2, al) : M.poe(i.c, x, t + i.h / 2, al);
        t += i.h;
      });
      return h;
    };
    M.item = (c, vao) => c && { c, h: c.h, vao: vao * k };
    M.itensC = (cs, vao, primeiro) => cs.map((c, i) => ({ c, t: 1, h: c.h, vao: (i ? vao : (primeiro ?? vao)) * k }));
    M.linha = (x, y, w, h, papel = 'risco') => M.f.push({ tipo: 'forma', papel, nome: 'Linha', forma: 'linha', x, y, w, h, g: 0, esp: 0 });
    return M;
  };
  const ROTULO = { nome: 'Nome', cargo: 'Profissão', empresa: 'Empresa', fone: 'Telefone', mail: 'E-mail', site: 'Site', insta: 'Instagram', lugar: 'Lugar', simbolo: 'Símbolo' };

  const juntos = (M) => [M.d.cargo, M.d.empresa].filter(Boolean).join('  ·  ');

  /* ---- os modelos ---- */
  MT.MODELOS = {
    classico: {
      nome: 'Clássico',
      faz(M) {
        const s = M.simbolo(M.pe ? 13 * M.k : 8.5 * M.k),
          cs = M.contatos(1.65),
          h = M.pe ? M.pilha(M.itensC(cs, 1.7), M.cx, M.y1, 'c', 'base') : M.fluxo(cs, M.y1);
        M.pilha([M.item(s, 0), M.item(M.texto('nome', M.d.nome || M.d.empresa, 3.7, 'a'), 5), M.item(M.texto('cargo', M.d.nome ? juntos(M) : M.d.cargo, 1.6, 'b', { espaco: 16, maiusc: true }), 2.8)], M.cx, (M.y0 + M.y1 - h - (h ? 3 * M.k : 0)) / 2, 'c', 'meio');
      },
    },
    canto: {
      nome: 'Canto',
      faz(M) {
        const s = M.simbolo(9.5 * M.k);
        if (s) M.poe(s, M.x0, M.y0, 'e', 'topo');
        else if (M.d.empresa) M.poe(M.texto('empresa', M.d.empresa, 1.9, 'b', { espaco: 16, maiusc: true }), M.x0, M.y0, 'e', 'topo');
        const cs = M.contatos(1.6);
        M.pilha([M.item(M.texto('nome', M.d.nome || M.d.empresa, 3.3, 'a'), 0), M.item(M.texto('cargo', M.d.cargo, 1.55, 'b', { espaco: 14, maiusc: true }), 2.4), ...M.itensC(cs, 1.6, 4.4)], M.x0, M.y1, 'e', 'base');
      },
    },
    lado: {
      nome: 'Lado a lado',
      faz(M) {
        const s = M.simbolo(M.pe ? 15 * M.k : 17 * M.k) || M.texto('empresa', M.d.empresa || iniciais(M.d.nome), 5, 'a', { max: M.L * 0.34 });
        const itens = (max) => [M.item(M.texto('nome', M.d.nome || M.d.empresa, 2.9, 'a', { max }), 0), M.item(M.texto('cargo', M.d.cargo, 1.45, 'b', { espaco: 12, maiusc: true, max }), 2.2), ...M.itensC(M.contatos(1.5, undefined, max), 1.55, 4)];
        if (M.pe) {
          M.poe(s, M.cx, M.y0 + M.A * 0.22);
          M.linha(M.cx, M.y0 + M.A * 0.46, M.L * 0.5, 0.15);
          M.pilha(itens(M.L), M.cx, M.y0 + M.A * 0.76, 'c', 'meio');
          return;
        }
        const e = M.x0 + M.L * 0.34;
        if (s && s.w > M.L * 0.28) escala(s, (M.L * 0.28) / s.w);
        M.poe(s, M.x0 + M.L * 0.145, M.cy);
        M.linha(e, M.cy, 0.15, M.A * 0.82);
        M.pilha(itens(M.x1 - e - 4 * M.k), e + 4 * M.k, M.cy, 'e', 'meio');
      },
    },
    horizonte: {
      nome: 'Horizonte',
      faz(M) {
        const y = M.cy + 1.2 * M.k,
          s = M.simbolo(8 * M.k);
        M.linha(M.cx, y, M.L, 0.15);
        M.pilha([M.item(M.texto('nome', M.d.nome || M.d.empresa, 4, 'a', { max: s && !M.pe ? M.L * 0.76 : M.L }), 0), M.item(M.texto('cargo', juntos(M), 1.55, 'b', { espaco: 14, maiusc: true }), 2.6)], M.x0, y - 4.2 * M.k, 'e', 'base');
        if (s) M.pe ? M.poe(s, M.x0, M.y0, 'e', 'topo') : M.poe(s, M.x1, y - 4.2 * M.k, 'd', 'base');
        const cs = M.contatos(1.55, undefined, M.pe ? M.L : M.L * 0.48),
          n = M.pe ? cs.length : Math.ceil(cs.length / 2);
        M.pilha(M.itensC(cs.slice(0, n), 1.9), M.x0, y + 4.2 * M.k, 'e');
        const b = cs.slice(n);
        if (b.length) M.pilha(M.itensC(b, 1.9), M.x1 - Math.max(...b.map((c) => c.w)), y + 4.2 * M.k, 'e');
      },
    },
    centro: {
      nome: 'Só o essencial',
      faz(M) {
        const s = M.simbolo(M.pe ? 17 * M.k : 13 * M.k),
          n = M.texto('nome', M.d.nome || M.d.empresa, s ? 2.1 : 4.6, 'a', s ? { espaco: 24 } : {});
        M.pilha([M.item(s, 0), M.item(n, 5)], M.cx, M.cy, 'c', 'meio');
      },
    },
    faixa: {
      nome: 'Faixa',
      faz(M) {
        const h = (M.pe ? 17 : 14.5) * M.k,
          y = M.pe ? M.cy : M.cy - 2.5 * M.k,
          s = M.simbolo(6.5 * M.k, {});
        const n = M.texto('nome', M.d.nome || M.d.empresa, 4.3, 'a', { max: M.L * 0.86, vaza: true });
        M.f.push({ tipo: 'forma', papel: 'faixa', nome: 'Faixa', forma: 'moldura', x: M.cx, y, w: M.L, h, esp: 0, canto: 1, g: 0 });
        M.poe(n, M.cx, y);
        if (s) M.poe(s, M.cx, M.y0, 'c', 'topo');
        else M.poe(M.texto('empresa', M.d.nome ? M.d.empresa : '', 1.7, 'b', { espaco: 18, maiusc: true }), M.cx, M.y0 + 1.5 * M.k, 'c', 'topo');
        M.poe(M.texto('cargo', M.d.cargo, 1.55, 'b', { espaco: 18, maiusc: true }), M.cx, y + h / 2 + 3 * M.k, 'c', 'topo');
        const cs = M.contatos(1.5);
        M.pe ? M.pilha(M.itensC(cs, 1.6), M.cx, M.y1, 'c', 'base') : M.fluxo(cs, M.y1);
      },
    },
    rodape: {
      nome: 'Letreiro',
      faz(M) {
        const n = M.texto('nome', M.d.nome || M.d.empresa, 14, 'a', { max: M.L }),
          s = M.simbolo(8 * M.k);
        M.poe(n, M.cx, M.y1, 'c', 'base');
        const cs = M.contatos(1.55, undefined, M.pe ? M.L : M.L * 0.62);
        M.pilha([M.item(M.texto('cargo', juntos(M), 1.6, 'b', { espaco: 14, maiusc: true, max: M.L * (s ? 0.7 : 1) }), 0), ...M.itensC(cs, 1.7, 3.4)], M.x0, M.y0, 'e');
        if (s) M.pe ? M.poe(s, M.x0, M.y1 - n.h - 6 * M.k, 'e', 'base') : M.poe(s, M.x1, M.y0, 'd', 'topo');
      },
    },
    selo: {
      nome: 'Selo',
      faz(M) {
        const R = Math.min(M.pe ? M.L * 0.5 : M.L * 0.27, M.pe ? M.A * 0.3 : M.A * 0.5),
          cs = M.contatos(1.5, undefined, M.pe ? M.L : M.L * 0.38),
          resto = cs.length || (M.d.cargo && M.d.lugar) || (M.d.empresa && M.d.nome),
          x = M.pe || !resto ? M.cx : M.x0 + R,
          y = M.pe && resto ? M.y0 + R : M.cy,
          t = (M.d.empresa || M.d.nome).toUpperCase(),
          alt = R * 0.17;
        M.f.push({ tipo: 'forma', papel: 'selo1', nome: 'Aro', forma: 'circulo', x, y, w: 2 * R, h: 2 * R, esp: 0.25, g: 0 }, { tipo: 'forma', papel: 'selo2', nome: 'Aro de dentro', forma: 'circulo', x, y, w: 1.22 * R, h: 1.22 * R, esp: 0.15, g: 0 });
        const volta = { tipo: 'texto', papel: 'volta', nome: 'Volta', texto: '', alt, espaco: 18, entre: 50, alinha: 'c', fio: Math.max(2, Math.round(alt * 1.5)), g: 0, ...par2(M.par.a), curva: 180, maiusc: true };
        // o texto da volta anda no meio dos dois aros
        const r = (1.61 * R) / 2 - alt / 2,
          fecha = (q, texto, a) => {
            const c = { ...volta, ...q, texto };
            c.curva = 0;
            let w = K.compoe(c).w;
            const max = a * r;
            if (w > max) (c.alt *= max / w), (w = K.compoe(c).w);
            c.curva = Math.round((((q.baixo ? -1 : 1) * w) / r) * (180 / Math.PI));
            const z = K.compoe(c);
            delete c.baixo;
            return Object.assign(c, { w: z.w, h: z.h });
          };
        const cima = fecha({}, t, 2.7);
        M.poe(cima, x, y - r - cima.alt + cima.h / 2);
        const b = M.d.lugar || M.d.cargo || '';
        if (b) {
          const baixo = fecha({ papel: 'volta2', nome: 'Volta de baixo', baixo: true }, b.toUpperCase(), 2.2);
          M.poe(baixo, x, y + r + baixo.alt - baixo.h / 2);
        }
        const s = M.simbolo(R * 0.72) || M.texto('simbolo', iniciais(M.d.nome || M.d.empresa), (R * 0.5) / M.k, 'a', { max: R * 0.9 });
        if (s && s.w > R * 0.86) escala(s, (R * 0.86) / s.w);
        M.poe(s, x, y);
        const itens = (max) => [M.d.empresa && M.item(M.texto('nome', M.d.nome, 2.5, 'a', { max }), 0), b !== M.d.cargo && M.item(M.texto('cargo', M.d.cargo, 1.45, 'b', { espaco: 12, maiusc: true, max }), 2.2), ...M.itensC(cs, 1.6, 3.6)];
        if (!resto) return;
        if (M.pe) M.pilha(itens(M.L), M.cx, M.y1, 'c', 'base');
        else M.pilha(itens(M.x1 - x - R - 5 * M.k), x + R + 5 * M.k, M.cy, 'e', 'meio');
      },
    },
    lombada: {
      nome: 'Lombada',
      faz(M) {
        const n = M.texto('nome', M.d.nome || M.d.empresa, 4.4, 'a', { max: M.A }),
          w = n.h;
        Object.assign(n, { g: 270 });
        // em pe, a largura e a altura trocam de lugar
        n.x = M.x0 + w / 2;
        n.y = M.cy;
        M.f.push(n);
        M.linha(M.x0 + w + 3.4 * M.k, M.cy, 0.15, M.A);
        const x = M.x0 + w + 6.8 * M.k,
          max = M.x1 - x,
          s = M.simbolo(9 * M.k);
        if (s && s.w > max) escala(s, max / s.w);
        M.poe(s, x, M.y0, 'e', 'topo');
        M.pilha([M.item(M.texto('cargo', juntos(M), 1.6, 'b', { espaco: 12, maiusc: true, max }), 0), ...M.itensC(M.contatos(1.55, undefined, max), 1.7, 3.6)], x, M.y1, 'e', 'base');
      },
    },
    monograma: {
      nome: 'Monograma',
      faz(M) {
        const s = M.simbolo((M.pe ? 26 : 25) * M.k, { acab: 'contorno', borda: 3 }) || M.texto('simbolo', iniciais(M.d.nome || M.d.empresa), 21, 'a', { max: M.L * (M.pe ? 0.9 : 0.46), acab: 'contorno', borda: 3, espaco: 0 });
        if (s && s.w > M.L * (M.pe ? 0.9 : 0.46)) escala(s, (M.L * (M.pe ? 0.9 : 0.46)) / s.w);
        const itens = (max) => [M.item(M.texto('nome', M.d.nome || M.d.empresa, 2.9, 'a', { max }), 0), M.item(M.texto('cargo', juntos(M), 1.45, 'b', { espaco: 12, maiusc: true, max }), 2.2), ...M.itensC(M.contatos(1.5, undefined, max), 1.6, 3.8)];
        if (M.pe) {
          M.poe(s, M.cx, M.y0 + M.A * 0.26);
          M.pilha(itens(M.L), M.cx, M.y1, 'c', 'base');
        } else {
          M.poe(s, M.x1, M.cy, 'd');
          M.pilha(itens(M.L - (s?.w || 0) - 4 * M.k), M.x0, M.cy, 'e', 'meio');
        }
      },
    },
  };
  const par2 = ({ k, espaco, ...o }) => o;
  const escala = (c, f) => {
    c.w *= f;
    c.h *= f;
    if (c.alt) {
      c.alt = Math.round(c.alt * f * 20) / 20;
      const q = K.compoe(c);
      Object.assign(c, { w: q.w, h: q.h });
    }
    return c;
  };

  /* ---- o verso ---- */
  MT.VERSOS = [['nada', 'Vazio'], ['qr', 'QR Code'], ['simbolo', 'Símbolo'], ['nome', 'Nome'], ['volta', 'Texto em volta']];
  MT.qrDe = (m) => {
    const d = m.d || {},
      so = (v) => String(v || '').replace(/\D/g, ''),
      fone = so(d.fone) && (so(d.fone).length > 11 ? so(d.fone) : '55' + so(d.fone)),
      link = (v) => (v && !/^[a-z]+:/i.test(v) ? 'https://' + v : v || '');
    if (m.qr === 'zap' && fone) return `https://wa.me/${fone}`;
    if (m.qr === 'site' && d.site) return link(d.site);
    if (m.qr === 'insta' && d.insta) return 'https://instagram.com/' + d.insta.replace(/^@|^.*instagram\.com\//i, '').replace(/\/$/, '');
    return ['BEGIN:VCARD', 'VERSION:3.0', `N:${d.nome || d.empresa || 'Nome'}`, `FN:${d.nome || d.empresa || 'Nome'}`, d.empresa && `ORG:${d.empresa}`, d.cargo && `TITLE:${d.cargo}`, fone && `TEL:+${fone}`, d.mail && `EMAIL:${d.mail}`, d.site && `URL:${link(d.site)}`, 'END:VCARD'].filter(Boolean).join('\n');
  };
  const VERSO = {
    qr(M) {
      const t = MT.qrDe(M.m),
        q = K.qr(t);
      if (!q) return;
      const l = Math.min(M.A * (M.pe ? 0.6 : 0.82), M.L * 0.8, Math.max(23 * M.k, (q.n + 6) * 0.45)),
        leg = M.texto('legenda', { zap: 'Me chame no WhatsApp', site: M.m.d.site, insta: M.m.d.insta }[M.m.qr] || 'Aponte a câmera', 1.55, 'b');
      const c = { tipo: 'qr', papel: 'qr', nome: 'QR Code', conteudo: t, d: { tipo: 'livre', livre: t }, fundo: true, redondo: false, w: l, h: l, g: 0, acab: 'liso' };
      M.pilha([{ c, h: l, vao: 0 }, M.item(leg, 3.4)], M.cx, M.cy, 'c', 'meio');
    },
    simbolo(M) {
      const s = M.simbolo(Math.min(M.A * 0.86, 34 * M.k), { acab: 'relevo' }) || M.texto('simbolo', iniciais(M.d.nome || M.d.empresa), 24, 'a', { acab: 'relevo', max: M.L * 0.86, espaco: 0 });
      M.poe(s, M.cx, M.cy);
    },
    nome(M) {
      M.pilha([M.item(M.texto('nome', M.d.empresa || M.d.nome, 5.4, 'a', { max: M.L * 0.84 }), 0), M.item(M.texto('site', M.d.site || M.d.insta, 1.6, 'b', { espaco: 10 }), 4)], M.cx, M.cy, 'c', 'meio');
    },
    volta(M) {
      const R = Math.min(M.A, M.L) * 0.5,
        alt = R * 0.13,
        base = [(M.d.empresa || M.d.nome).toUpperCase(), (M.d.site || M.d.insta || M.d.cargo || '').toUpperCase()].filter(Boolean).join('  •  ') + '  •  ',
        c = { tipo: 'texto', papel: 'volta', nome: 'Volta', texto: base, alt, espaco: 14, entre: 50, alinha: 'c', fio: Math.max(2, Math.round(alt * 1.6)), g: 0, ...par2(M.par.a), curva: 0 },
        um = K.compoe(c).w,
        cabe = Math.max(1, Math.round((2 * Math.PI * (R - alt)) / um));
      c.texto = base.repeat(cabe).trimEnd();
      c.alt = alt * Math.min(1.25, (2 * Math.PI * (R - alt)) / (um * cabe));
      c.curva = 352;
      const q = K.compoe(c);
      M.poe(escala(Object.assign(c, { w: q.w, h: q.h }), Math.min(1, (2 * R) / Math.max(q.w, q.h))), M.cx, M.cy);
      const s = M.simbolo(R * 0.9);
      if (s && s.w > R * 1.1) escala(s, (R * 1.1) / s.w);
      M.poe(s, M.cx, M.cy);
    },
  };

  const fundo = (M, desenho, papel, esvai) => {
    const q = K.moldura(M.ch);
    return { tipo: 'padrao', papel, nome: 'Fundo', desenho, x: q.x, y: q.y, w: q.w, h: q.h, g: 0, graus: 0, esc: M.m.esc, risco: 2, sem: M.m.sem || 1, esvai: esvai || 'nada', micro: (M.d.empresa || M.d.nome || '').toUpperCase(), folga: 1.6, canto: 1.5, cx: 0, cy: 0 };
  };
  /* duas pecas uma em cima da outra? so conta o que se le */
  const LIDO = new Set(['texto', 'icone', 'qr', 'imagem']),
    LIVRE = new Set(['volta', 'volta2']);
  const batem = (f) => {
    const cs = f
      .filter((c) => LIDO.has(c.tipo) && !LIVRE.has(c.papel) && !/^i-/.test(c.papel))
      .map((c) => {
        const de = Math.abs(c.g || 0) % 180 === 90,
          w = de ? c.h : c.w,
          h = de ? c.w : c.h;
        return [c.x - w / 2, c.y - h / 2, c.x + w / 2, c.y + h / 2, h];
      });
    return cs.some((a, i) =>
      cs.slice(i + 1).some((b) => {
        const v = Math.min(1.3, 0.8 * Math.min(a[4], b[4])); // respiro entre linhas
        return a[0] < b[2] - 0.05 && b[0] < a[2] - 0.05 && a[1] < b[3] + v && b[1] < a[3] + v;
      }),
    );
  };
  const face = (ch, m, faz) => {
    let F;
    for (let a = 1; a > 0.5; a *= 0.93) {
      F = mesa(ch, m, a);
      faz(F);
      if (!batem(F.f)) break; // muita informacao: tudo encolhe junto ate caber
    }
    return F;
  };
  MT.gera = (ch, m) => {
    const F = face(ch, m, (MT.MODELOS[m.modelo] || MT.MODELOS.classico).faz),
      V = face(ch, { ...m, moldura: 'nada', fundo: m.fundoV }, (M) => VERSO[m.verso] && VERSO[m.verso](M));
    if (m.moldura && m.moldura !== 'nada') F.f.unshift({ tipo: 'forma', papel: 'moldura', nome: 'Moldura', forma: m.moldura, ...K.moldura(ch), esp: 0.2, canto: 2.2, vao: 0.6 });
    if (m.fundo && m.fundo !== 'nada') F.f.unshift(fundo(F, m.fundo, 'fundo', m.esvai));
    if (m.fundoV && m.fundoV !== 'nada') V.f.unshift(fundo(V, m.fundoV, 'fundo', m.esvaiV));
    return { f: F.f, v: V.f };
  };

  /* poe no cartao, guardando a forca de cada peca e tudo o que a pessoa mudou nela a mao */
  const MEUS = ['x', 'y', 'g', 'alt', 'letra', 'espaco', 'entre', 'curva', 'italico', 'maiusc', 'fio', 'esp', 'w', 'h', 'canto', 'vao', 'acab', 'some', 'vaza', 'folga', 'respiro', 'area', 'graus', 'cx', 'cy', 'redondo', 'fundo', 'neg', 'corte', 'grossura', 'icone', 'forma', 'desenho', ...D.AJUSTES];
  /* soTextura: a chapa mudou de tamanho, entao os lugares sao outros e so a textura continua */
  const TEXTURA = ['acab', 'some', 'vaza', 'icone', ...D.AJUSTES];
  MT.aplica = (k, forca, soTextura) => {
    const m = k.monta,
      novo = MT.gera(k.chapa, m),
      base = {};
    for (const f of ['f', 'v']) {
      const antes = new Map(k[f].filter((c) => c.papel).map((c) => [c.papel, c])),
        livres = k[f].filter((c) => !c.papel);
      k[f] = [
        ...novo[f].filter((n) => !m.fora?.includes(f + n.papel)).map((n) => {
          const a = antes.get(n.papel),
            b = m.base?.modelo === m.modelo + m.verso && m.base.par === m.par && m.base[f + n.papel],
            c = K.camada(n.tipo, k.chapa, forca, n);
          base[f + n.papel] = Object.fromEntries(MEUS.filter((q) => c[q] !== undefined).map((q) => [q, c[q]]));
          if (a && a.tipo === c.tipo) {
            Object.assign(c, { id: a.id, pot: a.pot, vel: a.vel, pas: a.pas });
            if (b) for (const q of soTextura ? TEXTURA : MEUS) if (!(c.tipo === 'texto' && (q === 'w' || q === 'h')) && JSON.stringify(a[q]) !== JSON.stringify(b[q])) a[q] === undefined ? delete c[q] : (c[q] = a[q]);
          }
          return c;
        }),
        ...livres,
      ];
    }
    m.base = { ...base, modelo: m.modelo + m.verso, par: m.par };
    return k;
  };
  root.Montagem = MT;
})(window);
