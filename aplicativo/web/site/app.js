/* Zirtuno Laser: os cartoes, as amostras, a maquina e a conversa com a parte Android. */
(function () {
  const D = Desenho,
    K = Cartoes,
    T = Teste,
    I = Imagem,
    L = Linha,
    PD = Padroes,
    MT = Montagem,
    P = Pecas,
    el = P.el,
    $ = (s) => document.querySelector(s),
    $$ = (s) => [...document.querySelectorAll(s)],
    corpo = document.body,
    copia = (o) => JSON.parse(JSON.stringify(o));

  /* ---- ponte com o Android ---- */
  const chama = (nome, dados = {}) => {
    try {
      const r = window.Dj6 ? Dj6.chama(nome, JSON.stringify(dados)) : '';
      return r ? JSON.parse(r) : null;
    } catch (e) {
      console.error(nome, e);
      return null;
    }
  };

  /* ---- o que fica guardado ---- */
  const PREF = { tema: 'escuro', cor: 'ciano', lista: 'grande', vibra: true, inclina: true, confirma: 'segurar', som: true, acesa: true, avisar: true, liga: true };
  /* o que muda no jeito de gravar, para qualquer cartao */
  const MAQ = { descanso: 0, feixe: 0, junta: true, ordem: 'cima', luzMin: 5, medX: 40, medY: 40, lente: 10, onde: 'chapa' };
  const AJUSTE = { id: 'preto', nome: 'Alumínio preto', pot: 100, vel: 40, pas: 1 };
  const padrao = () => ({ v: 2, cartoes: Object.keys(K.MODELOS).map((m) => K.novo(m)), ajustes: [{ ...AJUSTE }], padrao: 'preto', pref: { ...PREF }, chapa: { ...K.CHAPA }, fino: { x: 0, y: 0 }, maq: { ...MAQ }, lugares: {}, teste: T.centra(T.novo()), feitos: [], tempos: [], capas: {}, hist: [], uso: { ms: 0, lente: 0, pecas: 0 }, eu: {}, fontes: [] });
  const ini = chama('inicio') || {};
  let E = padrao();
  try {
    const g = JSON.parse(ini.guardado || localStorage.getItem('zirtuno') || 'null');
    if (g && g.v === 2) {
      E = { ...E, ...g, pref: { ...E.pref, ...g.pref }, maq: { ...E.maq, ...g.maq }, uso: { ...E.uso, ...g.uso }, teste: { ...E.teste, ...g.teste } };
      if (!E.ajustes?.length) E.ajustes = [{ ...AJUSTE }];
    } else if (g && g.v === 1) {
      // da versao 1, que so tinha o cartao da Zirtuno
      const z = E.cartoes.find((k) => k.modelo === 'zirtuno');
      if (g.pessoas?.length) Object.assign(z, { pessoas: g.pessoas, ativa: Math.min(g.ativa || 0, g.pessoas.length - 1) });
      for (const p in z.cfg) Object.assign(z.cfg[p], g.cfg?.[p]);
      E.fino = { ...E.fino, ...g.ajuste };
      E.tempos = g.tempos || [];
    }
  } catch (e) {
    console.error('guardado', e);
  }
  /* ---- rascunho: o cartao aberto so vai para o celular quando a pessoa salva ---- */
  let rasc = null; // { id, base }: base e o cartao como esta guardado; null se ele ainda nao foi criado
  const CAMPOS_S = ['nome', 'chapa', 'f', 'v', 'cfg', 'pessoas', 'monta'];
  const norma = (k) => JSON.stringify(CAMPOS_S.map((c) => k[c]), (_, v) => (v && v.tipo === 'texto' ? { ...v, w: 0, h: 0 } : v));
  const sujo = () => {
    const k = rasc && E.cartoes.find((c) => c.id === rasc.id);
    return !!k && (rasc.base === null || norma(k) !== norma(JSON.parse(rasc.base)));
  };
  const aGuardar = () => {
    if (!rasc) return E;
    const cartoes = rasc.base === null ? E.cartoes.filter((k) => k.id !== rasc.id) : E.cartoes.map((k) => (k.id === rasc.id ? { ...JSON.parse(rasc.base), ativa: k.ativa, topo: k.topo } : k));
    return { ...E, cartoes };
  };
  const desenhaSalvar = () => {
    const b = document.querySelector('#b-salvar');
    if (b) b.hidden = !sujo();
  };
  /* o que muda por causa de uma gravacao (o numero da peca, a forca ajustada) vale tambem para o cartao guardado */
  const naBase = (id, faz) => {
    if (rasc?.id !== id || !rasc.base) return;
    const b = JSON.parse(rasc.base);
    faz(b);
    rasc.base = JSON.stringify(b);
  };
  let tg;
  const guarda = (semH) => {
    if (A && !semH) marcaH();
    desenhaSalvar();
    clearTimeout(tg);
    tg = setTimeout(() => {
      const v = JSON.stringify(aGuardar());
      if (window.Dj6) chama('guarda', { v });
      else
        try {
          localStorage.setItem('zirtuno', v);
        } catch {}
    }, 250);
  };
  P.vibra = (t) => E.pref.vibra && chama('vibra', { t });
  P.confirmaCom = E.pref.confirma;
  K.lugares = E.lugares; // onde cada tamanho de chapa fica na base, quando a pessoa mudou
  const forca = () => {
    const a = E.ajustes.find((x) => x.id === E.padrao) || E.ajustes[0] || AJUSTE;
    return { pot: a.pot, vel: a.vel, pas: a.pas };
  };
  const mm = (v, c = 1) => (Math.round(v * 10 ** c) / 10 ** c).toFixed(c).replace(/[.,]?0+$/, '').replace('.', ',') || '0';
  const selo = (s) => {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0;
    return h.toString(36) + s.length.toString(36);
  };
  const lista = (n) => (n.length < 2 ? n.join('') : n.slice(0, -1).join(', ') + ' e ' + n[n.length - 1]);

  /* ---- imagens que a pessoa trouxe ---- */
  const tipoDe = (b) => (b.startsWith('/9j/') ? 'image/jpeg' : b.startsWith('UklGR') ? 'image/webp' : 'image/png');
  const decodifica = async (url) => {
    const i = new Image();
    i.src = url;
    await i.decode();
    const c = I.tela(i.naturalWidth, i.naturalHeight);
    c.getContext('2d').drawImage(i, 0, 0);
    return c;
  };
  const abreImagens = (k) =>
    Promise.all(
      K.imagens(k)
        .filter((id) => !K.fontes.has(id))
        .map(async (id) => {
          const r = chama('leArquivo', { id });
          if (!r?.b64) return;
          const fonte = await decodifica(`data:${tipoDe(r.b64)};base64,${r.b64}`);
          K.fontes.set(id, { fonte, info: I.analisa(fonte) });
        }),
    ).catch((e) => console.error('imagem', e));
  /* as letras vem so quando alguem usa: as de sempre, as extras numa folha a parte e as que a pessoa trouxe */
  let extras;
  const abertas = new Map();
  const abreLetra = (id) => {
    if (abertas.has(id)) return abertas.get(id);
    const l = K.letra(id),
      p = (async () => {
        if (!l.f) return;
        if (l.mais)
          await (extras ||= new Promise((ok) => {
            const f = el('link', { rel: 'stylesheet', href: 'letras2.css' });
            f.onload = f.onerror = ok;
            document.head.append(f);
          }));
        if (l.minha) {
          const r = chama('leArquivo', { id: l.minha });
          if (r?.b64) document.fonts.add(await new FontFace(l.familia, Uint8Array.from(atob(r.b64), (c) => c.charCodeAt(0))).load());
        }
        await document.fonts.load(l.f, 'Aç');
      })().catch((e) => console.warn('letra', id, e));
    abertas.set(id, p);
    return p;
  };
  const minhaLetra = (f) => ({ id: 'p-' + f.id, nome: f.nome, familia: 'p' + f.id, f: `400 100px "p${f.id}"`, minha: f.id });
  for (const f of E.fontes) K.LETRAS.push(minhaLetra(f));
  const abreLetras = (cs) => Promise.all([...new Set(cs.filter((c) => c.tipo === 'texto').map((c) => c.letra))].map(abreLetra));
  const abreTudo = (k) => Promise.all([abreImagens(k), abreLetras([...k.f, ...k.v])]);

  /* ---- cena ---- */
  const cena = new Cena($('#cena'), (x, y) => tocou(x, y)).naTela();
  let tela = 'casa',
    A = null, // cartao aberto
    face = 'f',
    R = { f: [], v: [] };
  const pinta = (f, fora) => {
    R[f] = K.face(A, f);
    const m = K.mapa(A.chapa, R[f], fora);
    cena.pinta(f === 'f' ? m : null, f === 'v' ? m : null);
  };
  let pq = 0;
  const repinta = (f = face) => {
    pq |= f === 'f' ? 1 : 2;
    if (pq & 4) return;
    pq |= 4;
    requestAnimationFrame(() => {
      const q = pq;
      pq = 0;
      if (!A || G.vivo) return;
      if (q & 1) pinta('f');
      if (q & 2) pinta('v');
      if (Ed.c) desenhaGuia();
    });
  };
  const parteDe = (id) => ['f', 'v'].flatMap((f) => K.partes(A, f)).find((p) => p.id === id);
  const naFace = (id, f = face) => R[f].find((q) => q.p.id === id);
  const caixaDe = (id, f = face) => {
    const r = naFace(id, f)?.r;
    return r && [r.x * D.E, r.y * D.E, (r.x + r.w) * D.E, (r.y + r.h) * D.E];
  };
  const quem = (x, y) => {
    let melhor = null,
      m = 1e9;
    for (const { p, r } of R[face]) {
      const c = r ? [r.x * D.E, r.y * D.E, (r.x + r.w) * D.E, (r.y + r.h) * D.E] : p.livre && p.c.vaza ? K.caixa(p.c) : null;
      if (!c) continue;
      const d = Math.hypot(Math.max(c[0] - x, 0, x - c[2]), Math.max(c[1] - y, 0, y - c[3])),
        nota = d * 1000 + (c[2] - c[0]) * (c[3] - c[1]); // dentro de duas, vale a menor
      if (d < 4.5 && nota < m) (m = nota), (melhor = p.id);
    }
    return melhor;
  };
  const tocou = (x, y) => {
    if (G.vivo) return;
    if (tela === 'amostras') return tocouAmostra(x, y);
    if (tela !== 'cartao') return;
    const id = quem(x, y);
    if (id) abreParte(id);
  };
  const palco = () => $('#palco').getBoundingClientRect();
  /* o palco passa por tras do cabecalho; a chapa se centra no que sobra */
  const acerta = () => {
    const t = $('#topo').offsetHeight + (parseFloat(getComputedStyle($('#app')).paddingTop) || 0);
    document.documentElement.style.setProperty('--topo', t + 'px');
    cena.topo = t;
    cena.mede();
  };
  const abaixo = () => palco().bottom - 10;

  /* pontos de uma parte num quadradinho, com a cor do metal */
  const vista = (cv, r, [zx, zy, zl], lado, cor) => {
    const k = Math.min(3, devicePixelRatio || 1),
      o = I.tela(zl, zl),
      x = o.getContext('2d'),
      M = x.createImageData(o.width, o.width),
      b = new Uint32Array(M.data.buffer),
      cr = Cena.CORES[cor] || Cena.CORES.preto,
      L = o.width;
    cv.width = cv.height = Math.round(lado * k);
    const tinta = cr.escura ? 0xff232120 : 0xffdedbd8;
    let n = 0;
    if (r)
      for (let j = 0; j < L; j++) {
        const y = zy + j - r.y;
        if (y < 0 || y >= r.h) continue;
        for (let i = 0; i < L; i++) {
          const u = zx + i - r.x;
          if (u >= 0 && u < r.w && r.m[y * r.w + u]) (b[j * L + i] = tinta), n++;
        }
      }
    x.putImageData(M, 0, 0);
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.fillStyle = cr.escura ? '#aaafb4' : '#121417';
    c.fillRect(0, 0, cv.width, cv.height);
    c.drawImage(o, 0, 0, cv.width, cv.height);
    // linha fina some quando encolhe: pinta de novo por cima ate ela aparecer
    if (L > cv.width) for (let q = n / (L * L); q > 0 && q < 0.16; q *= 1.8) c.drawImage(o, 0, 0, cv.width, cv.height);
  };
  const enquadra = (r, folga = 1.24) => {
    const l = Math.max(12, Math.round(Math.max(r.w, r.h) * folga));
    return [Math.round(r.x + r.w / 2 - l / 2), Math.round(r.y + r.h / 2 - l / 2), l];
  };
  const vistaParte = (cv, p, lado) => {
    const r = p.r();
    if (!r) return vista(cv, null, [0, 0, 8], lado);
    if (p.tipo === 'grao') return vista(cv, r, [r.x + 30, Math.round(r.y + r.h * 0.42), 150], lado);
    if (p.tipo === 'padrao') return vista(cv, r, [r.x + Math.round(r.w * 0.12), r.y + Math.round(r.h * 0.12), Math.min(r.w, r.h, 420)], lado, A?.chapa.cor);
    if (p.tipo === 'traco' || (p.tipo === 'texto' && !p.c.curva && r.w > r.h * 2.4)) {
      const l = Math.round(r.h * (p.tipo === 'traco' ? 1.9 : 1.45));
      return vista(cv, r, [r.x - Math.round(r.h * 0.22), Math.round(r.y + r.h / 2 - l / 2), l], lado, A?.chapa.cor);
    }
    vista(cv, r, enquadra(r), lado, A?.chapa.cor);
  };
  const cheio = (l) => ({ x: 0, y: 0, w: l, h: l, m: new Uint8Array(l * l).fill(1) });
  const bola = () => {
    const r = cheio(280);
    r.m.forEach((_, p) => (r.m[p] = Math.hypot((p % 280) - 139.5, ((p / 280) | 0) - 139.5) < 118 ? 1 : 0));
    return r;
  };
  const texturas = {};
  /* um pedaco de cada textura; relevo e cromado precisam de um volume inteiro */
  const vistaTextura = (cv, acab, c, lado) => {
    const volume = ['cromado', 'relevo', 'contorno', 'degrade', 'padrao'].includes(acab),
      k = JSON.stringify([acab, D.selo(c)]);
    const r = (texturas[k] ||= D.formaLivre(volume ? bola() : cheio(300), { ...D.ACABAMENTOS[acab], ...(acab === 'contorno' ? { borda: 9 } : acab === 'padrao' ? { risco: 5 } : {}), ...c, acab }));
    vista(cv, r, volume ? [0, 0, 280] : [80, 80, 110], lado);
  };

  /* ---- tempo: a conta de Tempo, corrigida pelo que a sua maquina ja gravou ---- */
  /* w: na direcao em que o laser anda; h: linhas; n: as que tem algo para queimar; tr: trechos */
  const custo = (w, h, c, pontos, n, tr) => {
    const p = Tempo.parte(E.tempos, { w, h, n, t: tr, vel: c.vel, pas: c.pas, pontos });
    return p.envio + p.laser;
  };
  /* na chapa em pe, que entra deitada, o laser varre o desenho de lado. Sem chapa (contorno), ele ja vem virado */
  const medidas = (r, ch) => {
    const d = !!ch && K.lugar(ch).deita,
      [w, h] = d ? [r.h, r.w] : [r.w, r.h];
    return { w, h, ...(r.m ? Tempo.olha(r.m, r.w, r.h, d) : { n: h, t: 0 }) };
  };
  const custoDe = (r, ch, c, pontos) => {
    const m = medidas(r, ch);
    return custo(m.w, m.h, c, pontos, m.n, m.t);
  };
  /* uma parte guardada lembra como foi para a maquina (lin); as outras, pelo desenho */
  const custoQ = (q, ch) => (q.lin ? custo(q.lin[0], q.lin[1], q.c, pontosDe(q), q.lin[2], q.lin[3]) : custoDe(q.r, ch, q.c, pontosDe(q)));
  const relogio = (ms) => {
    const s = Math.max(0, Math.round(ms / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };
  const pontosDe = (q) => (q.linha ? (q.np ||= L.eixo(q.r).lista.length) : 0);
  /* o ritmo que a maquina mostrou em cada parte, mesmo parada no meio ou com a conexao caindo: o motor anota e guarda
     ate a tela buscar */
  const aprende = () => {
    const l = chama('ritmos')?.lista;
    if (!l?.length) return;
    E.tempos = [...E.tempos, ...l].slice(-40);
    guarda(true);
  };
  const totalDe = (t, ch = A?.chapa) => t.reduce((s, q, i) => s + custoQ(q, ch) * (1 - (q.de || 0)) + (E.maq.descanso * 1000 * (i || q.c.pas > 1 ? (i ? 1 : 0) + q.c.pas - 1 : 0)), 0);

  /* ---- trabalhos: cada parte vira um; as de mesma forca se juntam quando isso poupa tempo ---- */
  const monta = (f, ids) => {
    const t = R[f].filter((q) => q.r && ids.includes(q.p.id)).map((q, i) => ({ i, ids: [q.n], nomes: [nomeParte(q.p)], partes: [q.p.id], r: q.r, linha: !!q.p.c.linha, c: { pot: q.p.c.pot, vel: q.p.c.vel, pas: q.p.c.pas } }));
    if (E.maq.junta)
      for (let i = 0; i < t.length; i++)
        for (let j = i + 1; j < t.length; j++) {
          const a = t[i],
            b = t[j];
          if (a.c.pot !== b.c.pot || a.c.vel !== b.c.vel || a.c.pas !== b.c.pas || a.linha !== b.linha) continue;
          const u = T.une(a.r, b.r);
          if (a.linha || custoDe(u, A.chapa, a.c) < custoDe(a.r, A.chapa, a.c) + custoDe(b.r, A.chapa, b.c)) {
            t[i] = { i: a.i, ids: [...a.ids, ...b.ids], nomes: [...a.nomes, ...b.nomes], partes: [...a.partes, ...b.partes], r: u, linha: a.linha, c: a.c };
            t.splice(j, 1);
            j = i;
          }
        }
    const deitada = K.lugar(A.chapa).deita,
      o = { cima: (a, b) => (deitada ? b.r.x + b.r.w - a.r.x - a.r.w : a.r.y - b.r.y), lista: (a, b) => a.i - b.i, rapida: (a, b) => totalDe([a]) - totalDe([b]) }[E.maq.ordem];
    return t.sort(o).map((q) => ({ ...q, nome: lista(q.nomes.length > 3 ? [...q.nomes.slice(0, 2), `mais ${q.nomes.length - 2}`] : q.nomes) }));
  };
  const area = () => {
    const i = M.info;
    return i && i.largura ? [i.largura * (i.pontos || 20), i.altura * (i.pontos || 20)] : K.area;
  };
  /* da chapa para a area da maquina: lugar, precisao, tamanho medido e largura do feixe. cru: sem as correcoes */
  const envia = (t, ch, cru) => {
    const p = (M.info?.pontos || 20) / 20,
      sx = p * (cru ? 1 : 40 / E.maq.medX),
      sy = p * (cru ? 1 : 40 / E.maq.medY),
      [aw, ah] = area();
    let r = K.paraMaquina(t.r, ch, E.fino);
    if (!t.linha && !cru && E.maq.feixe) r = D.desconta(r, E.maq.feixe);
    if (sx !== 1 || sy !== 1) r = D.estica(r, sx, sy);
    if (!r) return null;
    const f = { nome: t.nome, pot: t.c.pot, vel: t.c.vel, passadas: t.c.pas };
    if (t.linha) {
      const q = L.empacota(r);
      if (!q.pontos || q.x < 0 || q.y < 0 || q.x + q.w > aw || q.y + q.h > ah) return null;
      return { ...f, x: q.x, y: q.y, w: q.w, h: q.h, linha: true, queima: q.pontos, dados: D.base64(q.dados) };
    }
    if (r.x < 0 || r.y < 0 || r.x + r.w > aw || r.y + r.h > ah) return null;
    const { dados, queima } = D.empacota(r);
    // o que ha em cada linha e o perfil: para o tempo que falta, na ordem em que a maquina varre
    return { ...f, x: r.x, y: r.y, w: r.w, h: r.h, queima, ...Tempo.olha(r.m, r.w, r.h), perfil: Tempo.perfil(r.m, r.w, r.h, t.c.vel), dados: D.base64(dados) };
  };

  /* ---- maquina ---- */
  const M = { e: 'desligada', nome: '', lista: [], info: ini.maquina || null, motivo: '', luz: '' };
  const FALA = { desligada: 'Desconectada', procurando: 'Procurando', ligando: 'Conectando', ligada: 'Conectada' };
  const liga = () => (ini.semRadio ? P.aviso('Este celular não tem Bluetooth.') : chama('conecta'));
  const ouvem = new Set(); // quem quer saber quando a ligacao muda
  const pronta = () => {
    if (M.e === 'ligada') return true;
    if (M.e === 'desligada') liga();
    P.aviso('Conectando com a máquina. Tente de novo em instantes.');
    return false;
  };
  /* o que ficou no meio, guardado pelo Android: { volta: { o, ts }, parte, feito, porque, vivo } */
  let meio = ini.meio || null,
    descarte = 0;
  const pct = (v) => Math.floor(100 * (v || 0) + 1e-6);
  /* o que no celular pode atrapalhar uma gravacao com a tela apagada */
  let energia = ini.energia || { livre: true, economia: false, avisos: true };
  const pendentes = () => (ini.web ? 0 : [!energia.livre, energia.economia, !energia.avisos].filter(Boolean).length);
  const ajustesDe = (n) => (n === 1 ? '1 ajuste' : n + ' ajustes');
  /* na folha de confirmar, uma linha so: leva a lista do que ajustar e volta para gravar */
  const linhasEnergia = (volta) => {
    const n = pendentes();
    return n ? [el('button', { type: 'button', class: 'preparar', onclick: () => abreEnergia(volta) }, el('em', { html: P.icone.celular }), el('span', {}, `Preparar o celular · ${ajustesDe(n)}`), el('u', { html: P.icone.vai }))] : [];
  };
  let pedeAvisos = false;
  /* luz fraca: r e um retangulo em pontos da chapa, ou { pontos } para ela andar pelo desenho */
  let apagaSo;
  const naMesa = (ch, x, y) => {
    const l = K.lugar(ch),
      k = (M.info?.pontos || 20) / 20;
    const [a, b] = l.deita ? [l.ox + E.fino.x + y, l.oy + E.fino.y + l.W - 1 - x] : [l.ox + E.fino.x + x, l.oy + E.fino.y + y];
    return [Math.max(0, Math.round((a * k * 40) / E.maq.medX)), Math.max(0, Math.round((b * k * 40) / E.maq.medY))];
  };
  const acende = (qual, ch, r) => {
    clearTimeout(apagaSo);
    if (M.luz === qual) {
      chama('apaga');
      M.luz = '';
    } else {
      if (ocupadaG()) return P.aviso('Espere a gravação terminar.');
      if (!pronta()) return;
      if (r.pontos) {
        const [aw, ah] = area(),
          b = new Uint8Array(r.pontos.length * 4);
        if (r.pontos.length < 2) return P.aviso('Não há nada para mostrar nesta face.');
        r.pontos.forEach(([x, y], i) => {
          const [u, v] = naMesa(ch, x, y).map((q, j) => Math.min(q, (j ? ah : aw) - 1));
          b.set([u >> 8, u & 255, v >> 8, v & 255], i * 4);
        });
        chama('percorre', { pontos: D.base64(b) });
      } else {
        const [a, b] = [naMesa(ch, r[0], r[1]), naMesa(ch, r[0] + r[2], r[1] + r[3])];
        chama('luz', { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.max(1, Math.abs(b[0] - a[0])), h: Math.max(1, Math.abs(b[1] - a[1])) });
      }
      M.luz = qual;
      if (E.maq.luzMin) apagaSo = setTimeout(() => M.luz && acende(M.luz), E.maq.luzMin * 60000);
      P.vibra('tique');
    }
    avisaLuz();
  };
  const avisaLuz = () => {
    desenhaSinais();
    marcaLuzes();
    ouvem.forEach((f) => f());
  };
  const luzChapa = (ch) => acende('chapa', ch, [0, 0, ...K.lugar(ch).lim]);

  /* ---- topo, abas e troca de tela ---- */
  const salva = () => {
    const k = rasc && E.cartoes.find((c) => c.id === rasc.id);
    if (!k) return;
    rasc.base = JSON.stringify(k);
    guarda(true);
    P.vibra('forte');
    P.aviso('Salvo.');
  };
  const descarta = () => {
    const i = rasc ? E.cartoes.findIndex((c) => c.id === rasc.id) : -1;
    if (i >= 0) {
      const k = E.cartoes[i];
      if (rasc.base === null) E.cartoes.splice(i, 1);
      else {
        const b = JSON.parse(rasc.base),
          ativa = k.ativa,
          topo = k.topo;
        for (const c of Object.keys(k)) if (!(c in b)) delete k[c];
        Object.assign(k, b, { ativa, topo });
      }
      K.esquece(k.id);
      const j = recentes.indexOf(k.id);
      if (j >= 0) recentes.splice(j, 1);
    }
    rasc = null;
    guarda(true);
  };
  const perguntaSair = (depois) => {
    const novo = rasc.base === null;
    P.folha.abre({
      titulo: novo ? 'Salvar este cartão?' : 'Salvar as mudanças?',
      corpo: el('p', { class: 'nota' }, novo ? 'Se sair sem salvar, o cartão não é criado.' : 'Se sair sem salvar, o cartão volta a ficar como estava.'),
      pe: [
        el('button', { type: 'button', class: 'perigo', style: 'flex:1', onclick: () => (P.folha.fecha(), descarta(), depois()) }, 'Sair sem salvar'),
        el('button', { type: 'button', class: 'forte', style: 'flex:1', onclick: () => (P.folha.fecha(), salva(), (rasc = null), depois()) }, 'Salvar'),
      ],
    });
  };
  /* sair da tela do cartao por outro caminho que nao a seta: pergunta antes */
  const saiDoCartao = (depois) => {
    const f = () => ((rasc = null), depois());
    sujo() ? perguntaSair(f) : f();
  };
  const redondo = (icone, fala, onclick, classe = '') => el('button', { type: 'button', class: 'redondo ' + classe, 'aria-label': fala, onclick, html: P.icone[icone] });
  const estadoM = () => (M.luz ? 'luz' : M.e);
  /* o estado da maquina aparece em mais de um lugar: todos mudam juntos, sem remontar a tela */
  const desenhaSinais = () => {
    $$('[data-maq]').forEach((b) => {
      b.dataset.e = estadoM();
      b.setAttribute('aria-label', 'Máquina: ' + (M.luz ? 'luz acesa' : FALA[M.e]));
      const t = b.querySelector('span');
      if (t) t.textContent = M.luz ? 'Luz acesa' : M.e === 'desligada' ? 'Conectar' : M.e === 'ligada' ? 'DJ6' : FALA[M.e];
    });
  };
  const sinal = () => el('button', { type: 'button', id: 'b-maquina', 'data-maq': '', onclick: () => (M.luz ? acende(M.luz) : M.e === 'ligada' ? vaiPara('maquina') : abreLigacao()) }, el('i'), el('span'));
  const botaoMaquina = (ch, rs) => el('button', { type: 'button', class: 'leve icone maq', 'data-maq': '', onclick: () => (M.luz ? acende(M.luz) : M.e === 'ligada' ? abreLuzes(ch, rs) : abreLigacao()), html: P.icone.maquina + '<i></i>' });
  const desenhaTopo = () => {
    const t = $('#topo');
    if (G.tela) return t.replaceChildren(...(G.fim ? [redondo('volta', 'Fechar', () => saiG(), 'nu')] : [el('button', { type: 'button', class: 'pilula sair', onclick: minimizaG }, el('i', { html: P.icone.baixo }), 'Usar o app'), el('span', { class: 'segue' }, ini.web ? 'Deixe o celular aceso' : 'A gravação continua')]));
    if (tela === 'casa') t.replaceChildren(el('h1', {}, 'Cartões'), sinal(), redondo('mais', 'Novo cartão', () => abreNovo(), 'cheio'));
    else if (tela === 'cartao') t.replaceChildren(redondo('volta', 'Voltar aos cartões', () => fechaCartao()), el('button', { type: 'button', id: 'b-titulo', onclick: () => (A.pessoas ? abreFicha() : renomeia(A, null)) }, el('span', {}, A.nome || 'Sem nome')), el('button', { type: 'button', id: 'b-salvar', class: 'pilula salvar', hidden: !sujo(), onclick: salva }, 'Salvar'), redondo('tres', 'Opções do cartão', () => abreOpcoes(A), 'nu'));
    else if (tela === 'amostras') t.replaceChildren(...[el('h1', {}, 'Amostras'), E.feitos.length > 0 && redondo('relogio', 'Amostras já gravadas', abreFeitos), !visto && el('button', { type: 'button', class: 'pilula', onclick: () => abreModelos() }, 'Modelos')].filter(Boolean));
    else t.replaceChildren(el('h1', {}, 'Máquina'));
    desenhaSinais();
  };
  const ABAS = [['casa', 'cartoes', 'Cartões'], ['amostras', 'amostras', 'Amostras'], ['maquina', 'maquina', 'Máquina']];
  $('#abas').replaceChildren(...ABAS.map(([v, i, n]) => el('button', { type: 'button', role: 'tab', 'data-v': v, onclick: () => (P.vibra('tique'), P.folha.fecha(), tela === 'cartao' ? (v === 'casa' ? fechaCartao() : saiDoCartao(() => vaiPara(v))) : v !== tela && vaiPara(v)), html: P.icone[i] + `<span>${n}</span>` })));
  const noPalco = (t) => t === 'cartao' || t === 'amostras';
  const vaiPara = (t, palcoFica) => {
    const antes = tela;
    if (!palcoFica) voo?.pousa();
    if (t !== 'cartao') edita(null);
    if (tela === 'amostras') saiAmostras();
    tela = t;
    corpo.dataset.tela = t;
    for (const s of ['casa', 'cartao', 'amostras', 'maquina', 'gravando']) $('#t-' + s).hidden = s !== t;
    $$('#abas button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.v === (t === 'cartao' ? 'casa' : t))));
    if (!palcoFica) $('#palco').hidden = !noPalco(t);
    if (antes !== t) cena.assentada = null;
    cena.sel = -1;
    cena.move = null;
    cena.est.fill(255);
    desenhaTopo();
    if (t === 'casa') desenhaCasa();
    if (t === 'amostras') entraAmostras();
    if (t === 'maquina') desenhaMaquina();
    if (t === 'cartao') desenhaCartao();
    desenhaAcao();
    if (noPalco(t)) requestAnimationFrame(acerta);
    if (antes !== t && !calmo.matches && t !== 'cartao' && antes !== 'cartao') for (const e of [$('#t-' + t), $('#topo')]) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 170, easing: 'ease-out' });
  };

  /* ---- casa: a colecao ---- */
  let foto;
  const seloDe = (k) => selo(JSON.stringify([k.modelo, k.f, k.v.length && !k.f.length ? k.v : 0, k.cfg && Object.values(k.cfg).map((c) => [D.selo(c), c.traco, c.some, c.dx, c.dy]), k.pessoas?.[k.ativa], k.chapa, K.lugar(k.chapa).lim, 5]));
  const capas = new Map(),
    fazendo = new Map();
  /* uma capa por vez, com folga entre elas para a tela nao travar */
  let vez = Promise.resolve();
  const respiro = () => new Promise((r) => setTimeout(r, 16));
  const ladoDaCapa = (k) => (!K.partes(k, 'f').length && K.partes(k, 'v').length ? 'v' : 'f');
  const capa = (k) => {
    const s = seloDe(k),
      g = capas.get(k.id);
    if (g?.s === s) return Promise.resolve(g.u);
    const ch = k.id + s;
    if (!fazendo.has(ch)) {
      const p = (async () => {
        if (E.capas[k.id] === s) {
          const r = chama('leArquivo', { id: 'capa-' + k.id });
          if (r?.b64) return `data:${tipoDe(r.b64)};base64,${r.b64}`;
        }
        const meu = vez.then(respiro).then(async () => {
          await abreTudo(k);
          const f = ladoDaCapa(k),
            u = tiraFoto(k.chapa, K.mapa(k.chapa, K.face(k, f)), 1000, f === 'v').toDataURL('image/webp', 0.9);
          E.capas[k.id] = s;
          chama('guardaArquivo', { id: 'capa-' + k.id, b64: u.slice(u.indexOf(',') + 1) });
          guarda();
          return u;
        });
        vez = meu.catch(() => {});
        return meu;
      })().then((u) => (capas.set(k.id, { s, u }), u));
      fazendo.set(ch, p);
      p.finally(() => fazendo.delete(ch)).catch(() => {});
    }
    return fazendo.get(ch);
  };
  const tiraFoto = (ch, mapa, largura, verso) => {
    foto ||= new Cena(document.createElement('canvas'));
    const l = K.lugar(ch);
    return foto.foto(ch, mapa || new Uint8Array(l.W * l.H * 2), ch.h > ch.w ? Math.round((largura * ch.w) / ch.h) : largura, { verso });
  };
  const sobre = (k) => K.MODELOS[k.modelo]?.sob?.(k) || (k.chapa.w === 86 && k.chapa.h === 54 ? '' : `${mm(k.chapa.w)} × ${mm(k.chapa.h)} mm`);
  const moldura = (ch) => `aspect-ratio:${ch.w}/${ch.h};--r:${((Math.min(ch.r, ch.w / 2, ch.h / 2) / ch.w) * 100).toFixed(2)}%/${((Math.min(ch.r, ch.w / 2, ch.h / 2) / ch.h) * 100).toFixed(2)}%;` + (ch.h > ch.w * 0.75 ? `width:${Math.min(100, (62 * ch.w) / ch.h).toFixed(1)}%` : '');
  const naOrdem = () => [...E.cartoes.filter((k) => k.topo), ...E.cartoes.filter((k) => !k.topo)];
  const pecas = new Map(); // id do cartao -> o que esta na lista
  /* ---- segurar levanta o cartao: mexendo o dedo ele muda de lugar e os outros abrem espaco; soltar sem mexer abre as opcoes ---- */
  let naMao = null, // o dedo em cima de um cartao; erguido = o cartao ja saiu do lugar
    engole = false; // o clique que vem depois de um cartao erguido nao abre nada
  addEventListener('pointerdown', () => (engole = false), true);
  addEventListener('click', (ev) => engole && ((engole = false), ev.preventDefault(), ev.stopImmediatePropagation()), true);
  $('#t-casa').addEventListener('touchmove', (ev) => naMao?.erguido && ev.cancelable && ev.preventDefault(), { passive: false }); // com o cartao na mao a lista nao rola
  const seguraCartao = (e, abre, k) => {
    e.addEventListener('contextmenu', (ev) => ev.preventDefault());
    e.addEventListener('pointerdown', (ev) => {
      if (ev.button || ev.isPrimary === false || ev.target.closest('.tres')) return;
      if (naMao) naMao.erguido ? soltaCartao(false) : largaDedo();
      const x = ev.clientX,
        y = ev.clientY;
      naMao = { k, e, abre, id: ev.pointerId, x0: x, y0: y, x, y };
      naMao.m = setTimeout(() => abre.classList.add('segurando'), 110);
      naMao.t = setTimeout(ergueCartao, 430);
      addEventListener('pointermove', moveDedo);
      addEventListener('pointerup', tiraDedo);
      addEventListener('pointercancel', cancelaDedo);
    });
  };
  const largaDedo = () => {
    const g = naMao;
    if (!g) return;
    naMao = null;
    clearTimeout(g.t);
    clearTimeout(g.m);
    cancelAnimationFrame(g.raf);
    g.abre.classList.remove('segurando');
    removeEventListener('pointermove', moveDedo);
    removeEventListener('pointerup', tiraDedo);
    removeEventListener('pointercancel', cancelaDedo);
  };
  const ergueCartao = () => {
    const g = naMao;
    if (tela !== 'casa' || !g.e.isConnected) return largaDedo(); // a tela mudou enquanto o dedo esperava
    clearTimeout(g.m);
    g.abre.classList.remove('segurando');
    P.vibra('forte');
    const grupo = E.cartoes.filter((q) => !q.topo === !g.k.topo); // os fixados so trocam de lugar entre si
    if (busca || grupo.length < 2) {
      // nada com que trocar de lugar: segurar abre as opcoes, como sempre
      engole = true;
      largaDedo();
      return abreOpcoes(g.k);
    }
    const r = g.e.getBoundingClientRect();
    Object.assign(g, { erguido: true, ids: new Set(grupo.map((q) => q.id)), dx: 0, dy: 0, ox: g.x - r.left - r.width / 2, oy: g.y - r.top - r.height / 2, x1: g.x, y1: g.y });
    g.e.classList.add('erguido');
    g.abre.firstChild.append(el('i', { class: 'mao', html: P.icone.arrastar || P.icone.ordem }));
    try {
      g.e.setPointerCapture(g.id);
    } catch {}
    if (!E.pref.arrastou) (E.pref.arrastou = true), guarda(), P.aviso('Arraste para mudar de lugar, ou solte para ver as opções.');
    g.raf = requestAnimationFrame(rolaNaBorda);
  };
  const moveDedo = (ev) => {
    const g = naMao;
    if (!g || ev.pointerId !== g.id) return;
    g.x = ev.clientX;
    g.y = ev.clientY;
    if (!g.erguido) return void (Math.hypot(g.x - g.x0, g.y - g.y0) > 9 && largaDedo()); // andou antes da hora: e rolagem ou toque
    if (!g.mexeu && Math.hypot(g.x - g.x1, g.y - g.y1) < 8) return;
    g.mexeu = true;
    g.e.classList.add('andando');
    segueDedo();
    cedeLugar();
  };
  const tiraDedo = (ev) => {
    const g = naMao;
    if (!g || ev.pointerId !== g.id) return;
    if (!g.erguido) return largaDedo();
    engole = true;
    soltaCartao(true);
    if (!g.mexeu) abreOpcoes(g.k);
  };
  const cancelaDedo = (ev) => naMao && ev.pointerId === naMao.id && (naMao.erguido ? soltaCartao(false) : largaDedo());
  const segueDedo = () => {
    const g = naMao,
      r = g.e.getBoundingClientRect();
    g.dx += g.x - g.ox - r.left - r.width / 2;
    g.dy += g.y - g.oy - r.top - r.height / 2;
    g.e.style.transform = `translate(${g.dx}px,${g.dy}px)`;
  };
  /* o cartao na mao chegou mais perto de outro lugar: os outros andam, com a lista respondendo na hora */
  const cedeLugar = () => {
    const g = naMao,
      lista = g.e.parentNode,
      itens = [...lista.children].filter((q) => g.ids.has(q.dataset.id)),
      i = itens.indexOf(g.e),
      centro = (q) => [q.offsetLeft + q.offsetWidth / 2, q.offsetTop + q.offsetHeight / 2], // o lugar na pagina, sem as animacoes
      [x, y] = centro(g.e);
    let j = i,
      perto = Math.hypot(g.dx, g.dy) - 10; // um pouco de folga, para nao ficar indo e voltando
    itens.forEach((q, n) => {
      if (n === i) return;
      const [a, b] = centro(q),
        d = Math.hypot(a - x - g.dx, b - y - g.dy);
      if (d < perto) (perto = d), (j = n);
    });
    if (j === i) return;
    const outros = itens.filter((q) => q !== g.e),
      antes = outros.map((q) => q.getBoundingClientRect());
    // so os outros saem e voltam na pagina: tirar o que esta na mao cortaria o toque
    if (j > i) for (let n = i + 1; n <= j; n++) lista.insertBefore(itens[n], g.e);
    else for (let n = i - 1; n >= j; n--) lista.insertBefore(itens[n], g.e.nextSibling);
    outros.forEach((q, n) => {
      q.getAnimations().forEach((a) => a.cancel());
      const r = q.getBoundingClientRect(),
        dx = antes[n].left - r.left,
        dy = antes[n].top - r.top;
      if ((dx || dy) && !calmo.matches) q.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 300, easing: MOLA });
    });
    P.vibra('tique');
    segueDedo();
  };
  /* perto do alto ou do fim da tela a lista anda sozinha, mais depressa quanto mais perto */
  const rolaNaBorda = () => {
    const g = naMao;
    if (!g?.erguido) return;
    const s = $('#t-casa'),
      r = s.getBoundingClientRect(),
      faixa = 72,
      // so anda para o lado em que o dedo foi: erguer um cartao la embaixo e subir nao puxa a lista para baixo
      passou = (g.y > g.y1 + 8 ? Math.max(0, g.y - (r.bottom - faixa)) : 0) - (g.y < g.y1 - 8 ? Math.max(0, r.top + faixa - g.y) : 0);
    if (passou) {
      const y = s.scrollTop;
      s.scrollTop += Math.sign(passou) * Math.ceil(12 * Math.min(1, Math.abs(passou) / faixa) ** 1.6);
      if (s.scrollTop !== y) segueDedo(), cedeLugar();
    }
    g.raf = requestAnimationFrame(rolaNaBorda);
  };
  /* poe o cartao no lugar e guarda a nova ordem; valeu = false (o toque foi interrompido) deixa como estava */
  const soltaCartao = (valeu) => {
    const g = naMao,
      lista = g.e.parentNode,
      de = g.e.style.transform;
    largaDedo();
    g.e.classList.remove('erguido', 'andando');
    g.e.querySelector('.mao')?.remove();
    g.e.style.transform = '';
    if (valeu && g.mexeu && lista) {
      // so os lugares do mesmo grupo mudam de dono; o resto da colecao fica onde estava
      const novos = [...lista.children].filter((q) => g.ids.has(q.dataset.id)).map((q) => E.cartoes.find((k) => k.id === q.dataset.id)),
        lugares = E.cartoes.flatMap((k, i) => (g.ids.has(k.id) ? [i] : []));
      if (novos.length === lugares.length && novos.every(Boolean)) lugares.forEach((i, n) => (E.cartoes[i] = novos[n])), guarda();
    }
    if (de && !calmo.matches) g.e.animate([{ transform: de }, { transform: 'none' }], { duration: 260, easing: MOLA });
    if (tela === 'casa') desenhaCasa(!valeu);
  };
  const fazPeca = (k) => {
    const im = el('img', { alt: '', draggable: 'false' }),
      chapa = el('span', { class: 'chapa' }, im),
      abre = el('button', { type: 'button', class: 'abre', onclick: () => abreCartao(k, im) }, chapa),
      nome = el('b'),
      sob = el('small'),
      e = el('div', { class: 'peca', 'data-id': k.id }, abre, el('div', { class: 'rotulo' }, el('button', { type: 'button', class: 'nome', tabindex: '-1', onclick: () => abreCartao(k, im) }, nome, sob), el('button', { type: 'button', class: 'tres', onclick: () => abreOpcoes(k), html: P.icone.tres })));
    seguraCartao(e, abre, k);
    e.atualiza = () => {
      const n = k.nome || 'Sem nome';
      nome.innerHTML = '';
      nome.append(...(k.topo ? [el('i', { html: P.icone.fixa })] : []), n);
      sob.textContent = sobre(k);
      sob.hidden = !sob.textContent;
      abre.setAttribute('aria-label', 'Abrir ' + n);
      e.querySelector('.tres').setAttribute('aria-label', 'Opções de ' + n);
      if (chapa.dataset.m !== moldura(k.chapa)) (chapa.dataset.m = moldura(k.chapa)), chapa.setAttribute('style', chapa.dataset.m + (chapa.style.visibility ? ';visibility:hidden' : ''));
      return capa(k).then((u) => {
        if (im.src !== u) im.src = u;
        im.classList.add('veio');
        return u;
      });
    };
    return e;
  };
  const MOLA = 'cubic-bezier(.2,.86,.24,1)';
  const calmo = matchMedia('(prefers-reduced-motion:reduce)');
  let nova, vazia, campoBusca, busca = '', aviso1;
  const nomeMeio = (m) => {
    const o = m.volta.o,
      k = E.cartoes.find((q) => q.id === o.cartao);
    return o.amostras ? 'Amostras' : k ? `${k.nome || 'Cartão'}, ${o.titulo.toLowerCase()}` : o.titulo[0].toUpperCase() + o.titulo.slice(1);
  };
  /* quanto do trabalho inteiro ja esta no metal, pelo tempo de cada parte */
  const contasMeio = (m) => {
    const o = m.volta.o,
      ch = o.contorno ? null : o.teste?.chapa || E.cartoes.find((q) => q.id === o.cartao)?.chapa;
    return m.volta.ts.map((q) => (q.lin ? custo(q.lin[0], q.lin[1], q.c, q.np, q.lin[2], q.lin[3]) : custoDe({ w: q.cx[2], h: q.cx[3] }, ch, q.c, q.np)));
  };
  const quantoMeio = (m) => {
    const c = contasMeio(m);
    return c.reduce((s, x, i) => s + x * (i < m.parte ? 1 : i === m.parte ? m.feito : 0), 0) / c.reduce((s, x) => s + x, 0);
  };
  const faltaMeio = (m) => contasMeio(m).reduce((s, x, i) => s + x * (i < m.parte ? 0 : i === m.parte ? 1 - m.feito : 1), 0);
  const faixaMeio = () => {
    const chave = JSON.stringify([meio.quando, meio.parte, meio.feito]);
    if (aviso1?.chave === chave) return aviso1;
    aviso1 = el(
      'div',
      { class: 'ficou' },
      el('button', { type: 'button', class: 'segue-dali', onclick: () => voltaMeio(meio, meio.porque || 'A gravação não terminou da última vez.') }, el('em', { html: P.icone.gira }), el('span', {}, `Continuar em ${pct(quantoMeio(meio))}%`, el('small', {}, `${Tempo.falta(faltaMeio(meio)) === 'falta' ? 'Falta' : 'Faltam'} ${Tempo.curto(faltaMeio(meio))} · ${nomeMeio(meio)}`))),
      el('button', { type: 'button', class: 'nu', 'aria-label': 'Descartar o progresso', onclick: descartaMeio, html: P.icone.fecha }),
    );
    aviso1.chave = chave;
    return aviso1;
  };
  const descartaMeio = () => {
    const m = meio;
    meio = null;
    clearTimeout(descarte);
    descarte = setTimeout(() => chama('descarta'), 6500);
    desenhaCasa(true);
    P.aviso('Progresso descartado.', { acao: 'Desfazer', faz: () => (clearTimeout(descarte), (meio = m), desenhaCasa(true)) });
  };
  function desenhaCasa(mexe) {
    if (naMao?.erguido) return; // com um cartao na mao a lista so se redesenha quando ele pousar
    const s = $('#t-casa'),
      y = s.scrollTop,
      antes = new Map();
    if (mexe && !calmo.matches) for (const [id, e] of pecas) if (e.isConnected) antes.set(id, e.getBoundingClientRect());
    s.classList.toggle('grade', E.pref.lista === 'grade');
    for (const [id, e] of pecas)
      if (!E.cartoes.some((k) => k.id === id)) {
        const r = antes.get(id);
        pecas.delete(id);
        if (r) {
          // sai de cena encolhendo, enquanto os de baixo sobem
          e.style.cssText = `position:fixed;z-index:3;margin:0;pointer-events:none;left:${r.left}px;top:${r.top}px;width:${r.width}px`;
          corpo.append(e);
          e.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.86)' }], { duration: 230, easing: 'ease-in', fill: 'forwards' }).finished.then(() => e.remove(), () => e.remove());
        } else e.remove();
      }
    const novos = [];
    const lista = naOrdem()
      .filter((k) => !busca || `${k.nome} ${k.pessoas?.map((p) => p.nome).join(' ') || ''}`.toLowerCase().includes(busca))
      .map((k) => {
        let e = pecas.get(k.id);
        if (!e) pecas.set(k.id, (e = fazPeca(k))), novos.push(e);
        e.atualiza();
        return e;
      });
    if (!nova) {
      const im = el('img', { alt: '', draggable: 'false', class: 'veio' });
      nova = el('div', { class: 'peca nova' }, el('button', { type: 'button', class: 'abre', 'aria-label': 'Novo cartão', onclick: () => abreNovo() }, el('span', { class: 'chapa', style: moldura(K.CHAPA) }, im, el('i', { html: P.icone.mais }))));
      vez = vez.then(respiro).then(() => (im.src = vazia ||= tiraFoto(K.CHAPA, null, 1000).toDataURL('image/webp', 0.9)));
    }
    if (!campoBusca) {
      campoBusca = el('input', { class: 'busca', placeholder: 'Buscar', 'aria-label': 'Buscar cartão', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search' });
      campoBusca.addEventListener('input', () => ((busca = campoBusca.value.trim().toLowerCase()), desenhaCasa()));
    }
    const todos = [...(meio && !meio.vivo && !G.vivo && !busca && (meio.volta.o.amostras || meio.volta.o.contorno || E.cartoes.some((k) => k.id === meio.volta.o.cartao)) ? [faixaMeio()] : []), ...(E.cartoes.length > 8 || busca ? [campoBusca] : []), ...lista, ...(busca ? [] : [nova])];
    if (todos.length !== s.children.length || todos.some((e, i) => s.children[i] !== e)) {
      const foco = document.activeElement === campoBusca;
      s.replaceChildren(...todos);
      if (foco) campoBusca.focus();
    }
    s.scrollTop = y;
    for (const [id, r] of antes) {
      const e = pecas.get(id);
      if (!e?.isConnected) continue;
      const q = e.getBoundingClientRect(),
        dx = r.left - q.left,
        dy = r.top - q.top;
      if (Math.abs(dx) + Math.abs(dy) > 1) e.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 400, easing: MOLA });
    }
    if (mexe && !calmo.matches) for (const e of novos) e.animate([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 340, easing: MOLA });
    if (antes.size && nova.isConnected && !busca) nova.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
    adianta();
  }
  /* calcula os cartoes que estao a vista enquanto ninguem mexe: abrir fica imediato */
  const recentes = [];
  const lembra = (id) => {
    const i = recentes.indexOf(id);
    if (i >= 0) recentes.splice(i, 1);
    recentes.push(id);
    while (recentes.length > 5) K.esquece(recentes.shift());
  };
  let ta0;
  const adianta = () => {
    clearTimeout(ta0);
    ta0 = setTimeout(async () => {
      const h = innerHeight;
      for (const k of naOrdem()) {
        if (tela !== 'casa' || voo) return;
        const r = pecas.get(k.id)?.getBoundingClientRect();
        if (!r?.height || r.bottom < 0 || r.top > h || recentes.includes(k.id)) continue;
        await abreTudo(k);
        lembra(k.id);
        for (const p of K.partes(k, 'f')) {
          await respiro();
          if (tela !== 'casa' || voo) return;
          p.r();
        }
      }
    }, 700);
  };

  /* ---- a chapa sai da lista e vira a peca em 3D, e volta para o mesmo lugar ---- */
  const FOLGA = 0.005; // a foto do cartao tem esse respiro de cada lado
  const quadro = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
  let voo = null;
  const decola = (pousa) =>
    (voo = {
      ativo: true,
      as: [],
      anima(e, q, o) {
        const a = e.animate(q, { easing: MOLA, fill: 'both', ...o });
        this.as.push(a);
        return a.finished.catch(() => {});
      },
      pousa() {
        if (!this.ativo) return;
        this.ativo = false;
        if (voo === this) voo = null;
        this.as.forEach((a) => a.cancel());
        pousa();
      },
    });
  async function abreCartao(k, im) {
    voo?.pousa();
    const casa = $('#t-casa'),
      cv = $('#cena'),
      vem = tela === 'casa' && !calmo.matches,
      slot = vem && im?.naturalWidth ? im.closest('.chapa') : null,
      de = slot?.getBoundingClientRect(), // antes de trocar de tela: depois a lista ja nao tem lugar
      r = vem && casa.getBoundingClientRect(),
      y = casa.scrollTop;
    A = k;
    if (rasc?.id !== k.id) rasc = { id: k.id, base: JSON.stringify(k) };
    face = 'f';
    R = { f: [], v: [] };
    lembra(k.id);
    comecaH();
    cena.assentada = null;
    cena.quieta = true;
    cena.chapa(k.chapa);
    cena.assenta();
    cv.classList.add('espera');
    P.vibra('tique');
    vaiPara('cartao');
    acerta();
    let ar;
    const v = decola(() => {
      casa.classList.remove('fica');
      casa.removeAttribute('style');
      casa.hidden = tela !== 'casa';
      if (slot) slot.style.visibility = '';
      ar?.remove();
      cv.classList.remove('espera');
      cena.quieta = false;
      cena.pede();
    });
    let sobe;
    if (vem) {
      // a lista continua onde estava enquanto some
      casa.hidden = false;
      casa.classList.add('fica');
      casa.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
      casa.scrollTop = y;
      v.anima(casa, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.965)' }], { duration: 230, easing: 'ease-out' });
      v.anima($('#topo'), [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
      for (const e of [$('#t-cartao'), $('#acao')]) v.anima(e, [{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 70 });
    }
    if (de?.width) {
      const p = palco(),
        q = cena.repouso,
        s = 1 / (1 - 2 * FOLGA),
        w = q.w * s,
        h = q.h * s,
        x0 = p.left + q.x - (w - q.w) / 2,
        y0 = p.top + q.y - (h - q.h) / 2,
        e = de.width / w,
        dy = de.top - y0,
        g = Math.max(-9, Math.min(9, dy / 34)); // subindo, a chapa se inclina para tras e assenta
      ar = el('div', { class: 'voa', style: `left:${x0}px;top:${y0}px;width:${w}px;height:${h}px;${moldura(k.chapa).split(';')[1]}` }, el('img', { src: im.src, alt: '' }));
      corpo.append(ar);
      slot.style.visibility = 'hidden';
      sobe = v.anima(ar, [{ transform: `translate(${de.left - x0}px,${dy}px) scale(${e})` }, { transform: 'none' }], { duration: 460 });
      v.anima(ar.firstChild, [{ transform: 'perspective(900px) rotateX(0deg)' }, { transform: `perspective(900px) rotateX(${g}deg)`, offset: 0.32 }, { transform: 'perspective(900px) rotateX(0deg)' }], { duration: 460, easing: 'ease-in-out' });
    }
    await quadro(); // a animacao corre fora daqui: so depois dela no ar vem o trabalho pesado
    await quadro();
    await abreTudo(k);
    if (A !== k) return;
    pinta('f');
    desenhaCartao();
    await sobe;
    if (A !== k) return;
    await quadro();
    if (v.ativo) {
      cv.classList.remove('espera');
      if (ar) {
        await quadro(); // a peca ja esta desenhada, igual, por baixo da foto
        await v.anima(ar, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'linear' });
      } else if (!calmo.matches) {
        cena.rx.v = 0.34;
        await v.anima(cv, [{ opacity: 0, transform: 'translateY(18px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 360 });
      }
      v.pousa();
    }
    if (A !== k) return;
    // o verso vem aos pedacos, com a tela respondendo entre eles
    for (const p of K.partes(k, 'v')) {
      await respiro();
      if (A !== k || G.tela) return;
      p.r();
    }
    await respiro();
    if (A === k && !G.tela) pinta('v');
  }
  async function fechaCartao(ja) {
    if (!ja && sujo()) return perguntaSair(() => fechaCartao(true));
    rasc = null;
    voo?.pousa();
    const k = A,
      pal = $('#palco'),
      casa = $('#t-casa');
    P.folha.fecha();
    edita(null);
    if (!k) return vaiPara('casa');
    const r = pal.getBoundingClientRect(),
      q = cena.repouso,
      existe = E.cartoes.includes(k),
      nova = existe ? capa(k) : null,
      solta = existe && !calmo.matches && tela === 'cartao';
    if (solta) {
      pal.classList.add('solto');
      pal.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
    }
    vaiPara('casa', solta);
    A = null;
    const e = pecas.get(k.id),
      slot = e?.querySelector('.chapa'),
      im = e?.querySelector('img');
    if (!solta || !slot?.isConnected) {
      pal.classList.remove('solto');
      pal.removeAttribute('style');
      return void (pal.hidden = true);
    }
    e.scrollIntoView({ block: 'nearest' });
    const t = slot.getBoundingClientRect(),
      s = (t.width * (1 - 2 * FOLGA)) / q.w;
    slot.style.visibility = 'hidden';
    // de qualquer jeito que esteja, a peca volta a face da capa enquanto voa
    cena.quieta = true;
    cena.pressa = 1.4;
    cena.vira(ladoDaCapa(k) === 'v');
    cena.rx.alvo = 0;
    cena.olha();
    const v = decola(() => {
      casa.removeEventListener('scroll', larga);
      pal.classList.remove('solto');
      pal.removeAttribute('style');
      pal.hidden = !(noPalco(tela) || G.tela);
      slot.classList.add('fosca'); // o reflexo da lista volta aos poucos
      slot.style.visibility = '';
      requestAnimationFrame(() => requestAnimationFrame(() => slot.classList.remove('fosca')));
      cena.quieta = false;
      cena.pressa = 1;
    });
    const larga = () => v.pousa();
    v.anima(casa, [{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'ease-out' });
    v.anima($('#topo'), [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
    v.anima($('#abas'), [{ opacity: 0, transform: 'translateY(20px)' }, { opacity: 1, transform: 'none' }], { duration: 320 });
    await v.anima(pal, [{ transform: 'none' }, { transform: `translate(${t.left + t.width * FOLGA - r.left - s * q.x}px,${t.top + t.height * FOLGA - r.top - s * q.y}px) scale(${s})` }], { duration: 460 });
    if (!v.ativo) return;
    casa.addEventListener('scroll', larga, { once: true, passive: true });
    const u = await nova.catch(() => null);
    if (u && im.src !== u) im.src = u;
    await im.decode?.().catch(() => {});
    await quadro();
    v.pousa();
  }

  /* ---- desfazer e refazer: o cartao inteiro, como estava ---- */
  const H = { p: [], i: 0, t: 0 };
  const CAMPOS_H = ['nome', 'chapa', 'f', 'v', 'cfg', 'pessoas', 'ativa', 'monta'];
  const retrato = () => {
    const o = Object.fromEntries(CAMPOS_H.map((c) => [c, A[c]]));
    // a largura do texto se acerta sozinha ao desenhar: nao conta como mudanca
    return { o: JSON.stringify(o), n: JSON.stringify(o, (_, v) => (v && v.tipo === 'texto' ? { ...v, w: 0, h: 0 } : v)) };
  };
  const comecaH = () => {
    clearTimeout(H.t);
    H.p = [retrato()];
    H.i = 0;
  };
  const marcaH = () => {
    clearTimeout(H.t);
    H.t = setTimeout(notaH, 320);
  };
  const notaH = () => {
    if (!A || !H.p.length) return;
    const r = retrato();
    if (r.n === H.p[H.i].n) return void (H.p[H.i] = r);
    H.p.splice(H.i + 1);
    H.p.push(r);
    if (H.p.length > 50) H.p.shift();
    H.i = H.p.length - 1;
    desenhaH();
  };
  const desenhaH = () => {
    const a = $('#desfaz'),
      b = $('#refaz');
    if (a) a.disabled = H.i < 1;
    if (b) b.disabled = H.i >= H.p.length - 1;
  };
  const andaH = async (d) => {
    clearTimeout(H.t);
    notaH();
    const i = H.i + d;
    if (!A || i < 0 || i >= H.p.length) return;
    H.i = i;
    const o = JSON.parse(H.p[i].o);
    for (const c of CAMPOS_H) c in o ? (A[c] = o[c]) : delete A[c];
    P.vibra('tique');
    await refeito();
  };
  /* o cartao aberto mudou por inteiro: redesenha as duas faces e a tela */
  const refeito = async () => {
    const k = A;
    await abreTudo(k);
    if (A !== k) return;
    cena.chapa(k.chapa);
    acerta();
    repinta('f');
    repinta('v');
    desenhaTopo();
    requestAnimationFrame(() => requestAnimationFrame(() => A === k && desenhaCartao()));
    guarda(true);
  };

  /* volta o cartao aberto a ultima versao salva */
  const descartaAqui = () => {
    const id = A.id;
    P.folha.fecha();
    descarta();
    rasc = { id, base: JSON.stringify(A) };
    comecaH();
    refeito();
    P.aviso('Mudanças descartadas.');
  };

  /* ---- opcoes de um cartao: segurar o dedo ou tocar nos tres pontinhos ---- */
  const dia = (d, hora) => new Date(d).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', ...(hora ? { hour: '2-digit', minute: '2-digit' } : {}) }).replace('.', '');
  const medida = (ch) => `${mm(ch.w)} × ${mm(ch.h)} mm`;
  const corDe = (ch) => (Cena.CORES[ch.cor] || Cena.CORES.preto).nome.toLowerCase();
  const comCartao = (k, f) => () => {
    P.folha.fecha();
    if (A === k) return f();
    abreCartao(k, pecas.get(k.id)?.querySelector('img')).then(() => A === k && f());
  };
  const cartaoMudou = () => {
    guarda();
    if (tela === 'casa') desenhaCasa(true);
    if (tela === 'cartao') desenhaTopo();
  };
  /* o cartao pronto esta diferente do que veio no aplicativo? so entao ha para onde voltar */
  const mudado = (k) => {
    if (!K.MODELOS[k.modelo]) return false;
    const limpo = (cfg) => JSON.stringify(Object.keys(cfg).sort().map((p) => [p, Object.keys(cfg[p]).sort().filter((q) => cfg[p][q]).map((q) => [q, cfg[p][q]])]));
    return k.f.length + k.v.length > 0 || k.chapa.cor !== K.CHAPA.cor || limpo(k.cfg) !== limpo(K.novo(k.modelo, forca()).cfg);
  };
  function abreOpcoes(k) {
    const dentro = A === k,
      fixo = K.MODELOS[k.modelo]?.fixo,
      feitas = E.hist.filter((h) => h.c === k.id && h.ok),
      im = el('img', { alt: '' }),
      partes = todas(k),
      mesma = partes.every((p) => p.c.pot === partes[0].c.pot && p.c.vel === partes[0].c.vel),
      fixar = P.acao('fixa', k.topo ? 'Desafixar' : 'Fixar', () => ((k.topo = !k.topo), P.folha.fecha(), cartaoMudou(), P.aviso(k.topo ? 'Fica no topo da lista.' : 'Saiu do topo.')));
    capa(k).then((u) => (im.src = u));
    P.folha.abre({
      titulo: k.nome || 'Sem nome',
      classe: 'opcoes-cartao',
      corpo: [
        el(
          'div',
          { class: 'ficha-topo' },
          el('span', { class: 'chapa', style: `aspect-ratio:${k.chapa.w}/${k.chapa.h};${k.chapa.h > k.chapa.w ? 'height:92px' : 'width:124px'}` }, im),
          el(
            'div',
            {},
            el('p', { class: 'nota' }, medida(k.chapa) + ', ' + corDe(k.chapa), el('br'), feitas.length ? `Gravado ${feitas.length > 1 ? feitas.length + ' vezes' : 'uma vez'}, em ${dia(feitas[feitas.length - 1].q)}` : 'Ainda não gravado'),
            dentro && sujo() && rasc.base && el('button', { type: 'button', class: 'volta-original', onclick: descartaAqui }, el('em', { html: P.icone.redefinir }), 'Descartar mudanças'),
            mudado(k) && el('button', { type: 'button', class: 'volta-original', onclick: () => original(k) }, el('em', { html: P.icone.desfaz }), 'Voltar ao original'),
          ),
        ),
        el('div', { class: 'acoes' }, P.acao('lapis', 'Renomear', () => renomeia(k, () => abreOpcoes(k))), P.acao('copia', 'Duplicar', () => duplica(k)), fixar, P.acao('apaga', 'Excluir', () => exclui(k), { class: 'acao perigo' })),
        el(
          'div',
          { class: 'grupo' },
          k.monta && P.leva('monta', 'Personalizar', undefined, comCartao(k, () => abreMontagem()), 'Dados, estilo e desenho'),
          k.pessoas && P.leva('pessoa', 'Pessoas', undefined, comCartao(k, () => abreFicha()), k.pessoas.length > 1 ? `${k.pessoas.length} nomes, agora ${k.pessoas[k.ativa]?.nome || 'sem nome'}` : k.pessoas[0].nome || 'Nome e contatos no cartão'),
          P.leva('chapa', fixo ? 'Cor da chapa' : 'Chapa', undefined, comCartao(k, () => mudaChapa()), fixo ? 'Só muda o desenho na tela' : 'Tamanho, canto e cor'),
          k.f.length + k.v.length > 0 && P.leva('trocaLado', 'Frente e verso', undefined, () => abreLados(k), 'Copiar, trocar ou limpar um lado'),
          partes.length > 0 && P.leva('raio', 'Velocidade e potência', undefined, () => forcaDeTudo(k, () => abreOpcoes(k)), mesma ? `Em tudo: vel. ${partes[0].c.vel}, pot. ${partes[0].c.pot}` : 'Cada parte tem a sua'),
        ),
        el(
          'div',
          { class: 'grupo' },
          P.leva('manda', 'Enviar foto', undefined, () => manda(k), 'Pelo WhatsApp e outros'),
          P.leva('nuvem', 'Exportar', undefined, () => abreExportar(k), 'Foto, desenho ou arquivo'),
        ),
      ],
    });
    if (dentro) $('#folha').classList.add('dentro');
  }
  const exclui = async (k) => {
    const i = E.cartoes.indexOf(k);
    P.folha.fecha();
    if (A === k) {
      await fechaCartao(true);
      await respiro();
    }
    E.cartoes.splice(E.cartoes.indexOf(k), 1);
    if (E.teste.sobre?.id === k.id) E.teste.sobre = null;
    guarda();
    P.vibra('forte');
    if (tela === 'casa') desenhaCasa(true);
    P.aviso(`${k.nome || 'Cartão'} excluído.`, { acao: 'Desfazer', faz: () => (E.cartoes.splice(Math.min(i, E.cartoes.length), 0, k), guarda(), tela === 'casa' && desenhaCasa(true)) });
  };
  const copiaDe = (k) => {
    const n = { ...copia(k), id: K.novoId(), nome: (k.nome || 'Cartão') + ' 2' };
    for (const f of ['f', 'v']) n[f].forEach((c) => (c.id = K.novoId()));
    return n;
  };
  const duplica = async (k) => {
    const n = copiaDe(k);
    P.folha.fecha();
    if (A === k) {
      if (sujo()) return perguntaSair(() => duplica(k)); // primeiro decide o que vale no original
      await fechaCartao();
    }
    E.cartoes.splice(E.cartoes.indexOf(k) + 1, 0, n);
    guarda();
    if (tela !== 'casa') return;
    desenhaCasa(true);
    pecas.get(n.id)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    P.aviso('Cartão duplicado.');
  };
  function renomeia(k, volta) {
    const antes = k.nome;
    const c = P.campo('Nome', k.nome, (v) => {
      k.nome = v;
      const t = $('#b-titulo span');
      if (t && A === k) t.textContent = v || 'Sem nome';
    }, { maiuscula: true });
    P.folha.abre({
      titulo: 'Nome do cartão',
      volta,
      corpo: c,
      pe: el('button', { type: 'button', class: 'forte', onclick: () => P.folha.fecha() }, 'Pronto'),
      fechou: () => {
        k.nome = k.nome.trim() || antes;
        cartaoMudou();
      },
    });
    setTimeout(() => c.querySelector('input').select(), 380);
  }
  const todas = (k) => ['f', 'v'].flatMap((f) => K.partes(k, f));
  function forcaDeTudo(k, volta) {
    const ps = todas(k);
    if (!ps.length) return P.aviso('Este cartão ainda está vazio.');
    const c = { pot: ps[0].c.pot, vel: ps[0].c.vel, pas: ps[0].c.pas };
    let mexeu = false;
    const iguais = ps.every((p) => p.c.pot === c.pot && p.c.vel === c.vel && p.c.pas === c.pas);
    P.folha.abre({
      titulo: 'Velocidade e potência',
      volta,
      corpo: [el('p', { class: 'nota', style: 'margin-bottom:10px' }, iguais ? 'Vale para todas as partes deste cartão, na frente e no verso.' : 'Hoje cada parte tem a sua. O que você escolher aqui vale para todas.'), abaForca(c, () => (mexeu = true), () => forcaDeTudo(k, volta))],
      pe: el('button', { type: 'button', class: 'forte', onclick: () => {
        for (const p of ps) Object.assign(p.c, { pot: c.pot, vel: c.vel, pas: c.pas });
        guarda();
        P.folha.fecha();
        P.vibra('forte');
        P.aviso(ps.length > 1 ? `${ps.length} partes com a mesma velocidade e potência.` : 'Velocidade e potência guardadas.');
      } }, 'Usar em todas as partes'),
    });
  }
  /* frente e verso lado a lado; aparecem so as acoes que mudam alguma coisa neste cartao */
  function abreLados(k) {
    const retrato = () => JSON.stringify({ f: k.f, v: k.v, monta: k.monta }),
      poe = (foto) => {
        const o = JSON.parse(foto);
        k.f = o.f;
        k.v = o.v;
        o.monta ? (k.monta = o.monta) : delete k.monta;
      },
      mostra = () => (guarda(), A === k ? refeito() : cartaoMudou()),
      // o texto acerta a propria largura ao desenhar: nao conta como mudanca
      compara = (o) => JSON.stringify(o, (_, v) => (v && v.tipo === 'texto' ? { ...v, w: 0, h: 0 } : v)),
      inicio = retrato(),
      passos = [],
      clona = (l) => l.map((c) => ({ ...copia(c), id: K.novoId(), papel: undefined })),
      lisa = (l) => compara(l.map(({ id, papel, ...c }) => c)),
      semVerso = () => k.monta && Object.assign(k.monta, { verso: 'nada', fundoV: 'nada' }), // senao o Personalizar refaz o verso montado
      caixa = el('div'),
      desfazer = el('button', { type: 'button', class: 'leve', onclick: () => passos.length && (poe(passos.pop()), mostra(), P.vibra('tique'), desenha()) }, 'Desfazer'),
      faz = (muda) => () => {
        passos.push(retrato());
        muda();
        mostra();
        P.vibra('tique');
        desenha();
      };
    const fotos = async (ims) => {
      await abreTudo(k);
      for (const f of ['f', 'v']) {
        await respiro(); // um lado por vez, para a folha subir sem travar
        if (!ims[f].isConnected) return;
        // cada lado visto de frente: o que esta no verso aparece como se le, com ou sem 3D
        ims[f].src = tiraFoto(k.chapa, K.mapa(k.chapa, K.face(k, f)), 440).toDataURL('image/webp', 0.9);
        ims[f].classList.add('veio');
      }
    };
    const ato = (icone, nome, dica, onclick) => el('button', { type: 'button', class: 'linha leva', onclick }, el('em', { html: P.icone[icone] }), el('span', {}, nome, el('small', {}, dica)));
    const desenha = () => {
      const f = k.f.length,
        v = k.v.length,
        diferentes = lisa(k.f) !== lisa(k.v),
        ims = {},
        lado = (l, nome, fala, limpa) =>
          el(
            'div',
            { class: 'lado' },
            el('button', { type: 'button', class: 'lado-foto', style: `aspect-ratio:${k.chapa.w}/${k.chapa.h}`, 'aria-label': 'Abrir ' + fala, onclick: comCartao(k, () => face !== l && vira(l)) }, (ims[l] = el('img', { alt: '', draggable: 'false' }))),
            el('b', {}, nome),
            k[l].length > 0 && el('button', { type: 'button', class: 'lado-limpa', 'aria-label': 'Limpar ' + fala, onclick: faz(limpa) }, el('em', { html: P.icone.limpa }), 'Limpar'),
          );
      caixa.replaceChildren(
        el(
          'div',
          { class: 'lados' + (k.chapa.h > k.chapa.w ? ' em-pe' : '') },
          lado('f', 'Frente', 'a frente', () => {
            for (const c of k.f) if (c.papel && k.monta) (k.monta.fora ||= []).push('f' + c.papel);
            k.f = [];
          }),
          (f > 0 || v > 0) && diferentes
            ? el('button', { type: 'button', class: 'lado-troca', 'aria-label': 'Trocar os dois lados', onclick: faz(() => (([k.f, k.v] = [k.v, k.f]), delete k.monta)) }, el('em', { html: P.icone.trocaLado }), 'Trocar')
            : el('span', { class: 'lado-troca' }),
          lado('v', 'Verso', 'o verso', () => ((k.v = []), semVerso())),
        ),
        ...[
          f > 0 && diferentes && ato('vai', 'Copiar a frente para o verso', v ? 'O que está no verso é substituído' : 'O verso fica igual à frente', faz(() => ((k.v = clona(k.f)), semVerso()))),
          v > 0 && diferentes && ato('volta', 'Copiar o verso para a frente', f ? 'O que está na frente é substituído' : 'A frente fica igual ao verso', faz(() => ((k.f = clona(k.v)), delete k.monta))),
        ].filter(Boolean),
        ...[
          K.MODELOS[k.modelo] && el('p', { class: 'nota sep' }, 'Só o que você adicionou muda de lado. O desenho que veio pronto fica onde está.'),
          k.monta && diferentes && (f > 0 || v > 0) && el('p', { class: 'nota sep' }, v > 0 ? 'Trocar os lados ou copiar para a frente desliga o Personalizar deste cartão.' : 'Trocar os lados desliga o Personalizar deste cartão.'),
          !f && !v && el('p', { class: 'nota sep' }, 'Não sobrou nada para mudar de lado.'),
        ].filter(Boolean),
      );
      desfazer.disabled = !passos.length;
      fotos(ims);
    };
    desenha();
    P.folha.abre({
      titulo: 'Frente e verso',
      classe: 'folha-lados',
      volta: () => abreOpcoes(k),
      corpo: caixa,
      pe: [desfazer, el('button', { type: 'button', class: 'forte', onclick: () => P.folha.fecha() }, 'Pronto')],
      fechou: () => compara(JSON.parse(retrato())) !== compara(JSON.parse(inicio)) && P.aviso('Frente e verso alterados.', { acao: 'Desfazer', faz: () => (poe(inicio), mostra()) }),
    });
  }
  const original = (k) => {
    const antes = copia(k),
      novo = K.novo(k.modelo, forca());
    Object.assign(k, { f: [], v: [], cfg: novo.cfg, chapa: { ...k.chapa, cor: K.CHAPA.cor } });
    P.folha.fecha();
    guarda();
    const mostra = () => (A === k ? refeito() : cartaoMudou());
    mostra();
    P.aviso('Voltou ao original.', { acao: 'Desfazer', faz: () => (Object.assign(k, { f: antes.f, v: antes.v, cfg: antes.cfg, chapa: antes.chapa }), guarda(), mostra()) });
  };

  /* ---- tirar do aplicativo: imagem, arquivo do cartao ou o desenho no tamanho certo ---- */
  const arquivoDe = (t) =>
    (t || 'cartao')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'cartao';
  /* frente e verso num fundo escuro, para mostrar antes de gravar */
  const vitrine = async (k) => {
    await abreTudo(k);
    const fs = ['f', 'v'].filter((f) => K.partes(k, f).some((p) => !p.c.some)),
      lados = fs.length ? fs : ['f'],
      pe = k.chapa.h > k.chapa.w,
      l = pe ? 760 : 1240,
      fotos = lados.map((f) => tiraFoto(k.chapa, K.mapa(k.chapa, K.face(k, f)), pe ? Math.round((l * k.chapa.h) / k.chapa.w) : l, f === 'v')),
      w = fotos[0].width,
      h = fotos[0].height,
      g = 110,
      W = pe ? w * fotos.length + g * (fotos.length + 1) : w + 2 * g,
      Al = pe ? h + 2 * g : h * fotos.length + g * (fotos.length + 1),
      c = I.tela(W, Al),
      x = c.getContext('2d'),
      d = x.createRadialGradient(W / 2, Al * 0.36, 0, W / 2, Al * 0.4, Math.max(W, Al) * 0.75);
    d.addColorStop(0, '#34383d');
    d.addColorStop(0.55, '#17191c');
    d.addColorStop(1, '#0a0b0c');
    x.fillStyle = d;
    x.fillRect(0, 0, W, Al);
    fotos.forEach((f, i) => {
      const X = pe ? g + i * (w + g) : g,
        Y = pe ? g : g + i * (h + g);
      x.save();
      x.shadowColor = '#000c';
      x.shadowBlur = 70;
      x.shadowOffsetY = 34;
      x.drawImage(f, X, Y);
      x.restore();
    });
    return c;
  };
  const semCabeca = (u) => u.slice(u.indexOf(',') + 1);
  const manda = async (k) => {
    P.aviso('Preparando a imagem.');
    const c = await vitrine(k);
    if (chama('manda', { nome: arquivoDe(k.nome) + '.jpg', tipo: 'image/jpeg', b64: semCabeca(c.toDataURL('image/jpeg', 0.92)) })?.erro) P.aviso('Não consegui enviar.');
  };
  const pacote = (cartoes) => {
    const arquivos = {};
    for (const k of cartoes) for (const id of [...K.imagens(k), ...K.letrasDe(k)]) arquivos[id] = chama('leArquivo', { id })?.b64;
    return { arquivos, fontes: E.fontes.filter((f) => arquivos[f.id]) };
  };
  function abreExportar(k) {
    const nome = arquivoDe(k.nome);
    const desenho = (f) => async () => {
      await abreTudo(k);
      const l = K.lugar(k.chapa),
        c = I.tela(l.W, l.H),
        x = c.getContext('2d'),
        M2 = x.createImageData(l.W, l.H),
        b = new Uint32Array(M2.data.buffer).fill(0xffffffff);
      for (const { r } of K.face(k, f)) if (r) for (let j = 0, p = 0; j < r.h; j++) for (let i = 0; i < r.w; i++, p++) if (r.m[p]) b[(r.y + j) * l.W + r.x + i] = 0xff000000;
      x.putImageData(M2, 0, 0);
      const u = new Uint8Array(await (await Arte.png(c, 20000)).arrayBuffer());
      chama('exporta', { nome: `${nome}-${nomeFace(f)}.png`, tipo: 'image/png', b64: D.base64(u) });
    };
    P.folha.abre({
      titulo: 'Exportar',
      volta: () => abreOpcoes(k),
      corpo: [
        P.leva('imagem', 'Foto do cartão', undefined, async () => chama('exporta', { nome: nome + '.png', tipo: 'image/png', b64: semCabeca((await vitrine(k)).toDataURL('image/png')) }), 'Em 3D, para mostrar a alguém'),
        P.leva('cartoes', 'Arquivo do cartão', undefined, () => chama('exporta', { nome: nome + '.json', texto: JSON.stringify({ zirtuno: 2, estado: { cartoes: [k] }, ...pacote([k]) }) }), 'Para abrir em outro celular com este aplicativo'),
        ['f', 'v'].filter((f) => K.partes(k, f).length).map((f) => P.leva('arquivo', f === 'f' ? 'Desenho da frente' : 'Desenho do verso', undefined, desenho(f), 'Preto e branco, no tamanho real, para outro laser')),
      ],
    });
  }

  /* ---- um cartao novo ---- */
  let destino = null;
  const pede = (de, d) => {
    destino = d;
    const r = chama('escolhe', { de });
    if (r?.erro) P.aviso(r.erro);
  };
  const entra = (k) => {
    rasc = { id: k.id, base: null }; // so existe de verdade depois de Salvar
    E.cartoes.unshift(k);
    guarda();
    return abreCartao(k);
  };
  const ladrilho = (icone, nome, onclick, atr = {}) => el('button', { type: 'button', class: 'ladrilho', onclick, ...atr }, el('em', { html: P.icone[icone] }), el('span', {}, nome));
  /* um cartao de faz de conta, so para a miniatura */
  const provisorio = (ch, monta) => {
    const k = K.novo(null, null, { id: 'prova', chapa: { ...ch }, monta: { ...copia(monta), base: null } });
    MT.aplica(k, forca());
    return k;
  };
  const fotoDe = (k, f, largura) => {
    const c = tiraFoto(k.chapa, K.mapa(k.chapa, K.face(k, f)), largura, f === 'v');
    K.esquece('prova');
    return c;
  };
  const cabeNo = (cv, c, w) => {
    cv.width = c.width;
    cv.height = c.height;
    cv.style.width = w + 'px';
    cv.style.height = Math.round((w * c.height) / c.width) + 'px';
    cv.getContext('2d').drawImage(c, 0, 0);
  };
  const comecaMontagem = (o, aba) => {
    P.folha.fecha();
    const k = K.novo(null, null, { chapa: { ...E.chapa }, nome: E.eu.nome || 'Novo cartão', monta: MT.novo(E.eu, o) });
    MT.aplica(k, forca());
    abreLetras([...k.f, ...k.v]).then(() => (MT.aplica(k, forca()), entra(k))).then(() => A === k && abreMontagem(aba));
  };
  const VITRINE = [['classico', 'romana', 'iniciais'], ['faixa', 'classica'], ['selo', 'larga', 'icone'], ['canto', 'traco', 'icone'], ['monograma', 'tecnica'], ['lado', 'elegante', 'iniciais'], ['centro', 'moda', 'iniciais', 'deco'], ['rodape', 'lapidar'], ['horizonte', 'reta'], ['lombada', 'estreita', 'icone']];
  function abreNovo(volta) {
    const faltam = Object.entries(K.MODELOS).filter(([m]) => !E.cartoes.some((k) => k.modelo === m)),
      w = E.chapa.h > E.chapa.w ? 92 : 148;
    const tira = el(
      'div',
      { class: 'trocas modelos-tira' },
      VITRINE.map(([modelo, par, s, moldura], i) => {
        const cv = el('canvas', { style: `width:${w}px;height:${Math.round((w * E.chapa.h) / E.chapa.w)}px;border-radius:${((w * Math.min(E.chapa.r, E.chapa.w / 2)) / E.chapa.w).toFixed(1)}px` }),
          o = { modelo, par, moldura: moldura || 'nada', simbolo: { tipo: s || 'nada', icone: E.eu.icone || 'coroa' } };
        const m = MT.novo(E.eu, o);
        setTimeout(() => abreLetras(MT.letras(m).map((letra) => ({ tipo: 'texto', letra }))).then(() => cv.isConnected && cabeNo(cv, fotoDe(provisorio(E.chapa, m), 'f', Math.round(w * Math.min(3, devicePixelRatio || 1))), w)), 120 + i * 45);
        return el('button', { type: 'button', class: 'troca', style: `width:${w}px`, onclick: () => comecaMontagem(o, 'dados') }, cv, el('span', {}, MT.MODELOS[modelo].nome));
      }),
    );
    P.folha.abre({
      titulo: 'Novo cartão',
      volta,
      corpo: [
        el('h3', {}, 'Montar com os seus dados'),
        tira,
        el('h3', {}, 'Começar de outro jeito'),
        el(
          'div',
          { class: 'ladrilhos' },
          ladrilho('imagem', 'Galeria', () => pede('galeria', {})),
          ladrilho('arquivo', 'Arquivo', () => pede('arquivo', {})),
          ladrilho('texto', 'Texto', () => comeca1('texto', 'texto')),
          ladrilho('qr', 'QR Code', () => comeca1('qr', 'codigo')),
          ladrilho('padrao', 'Fundo', () => comeca1('padrao', 'padrao', K.fundo(E.chapa))),
          ladrilho('vazio', 'Em branco', () => (P.folha.fecha(), entra(K.novo(null, null, { chapa: { ...E.chapa } })).then(() => A && !A.f.length && abreAdiciona()))),
        ),
        P.leva('chapa', 'Chapa', `${mm(E.chapa.w)} × ${mm(E.chapa.h)}, ${corDe(E.chapa)}`, () => abreChapa(E.chapa, () => guarda(), () => abreNovo())),
        faltam.length > 0 && el('h3', {}, 'Cartões prontos'),
        faltam.map(([m, d]) => P.leva('cartoes', d.nome, undefined, () => (P.folha.fecha(), entra(K.novo(m, forca()))))),
      ],
    });
  }
  const comeca1 = (tipo, aba, o) => {
    P.folha.fecha();
    const k = K.novo(null, null, { chapa: { ...E.chapa } }),
      c = K.camada(tipo, k.chapa, forca(), o);
    k.f.push(c);
    entra(k).then(() => A === k && abreParte(c.id, aba));
  };

  /* ---- montar: o cartao inteiro a partir dos dados da pessoa ---- */
  function abreMontagem(aba = 'modelo') {
    const k = A,
      m = k.monta;
    let tm;
    /* refaz as pecas; o que foi mexido a mao continua */
    const refaz = (depois) => {
      E.eu = { ...m.d, icone: m.simbolo?.icone };
      if (!k.nome || k.nome === 'Novo cartão' || k.nome === m.nomeAntes) (k.nome = m.d.nome || m.d.empresa || 'Novo cartão'), (m.nomeAntes = k.nome), ($('#b-titulo span').textContent = k.nome);
      clearTimeout(tm);
      tm = setTimeout(async () => {
        await abreLetras([...MT.letras(m).map((letra) => ({ tipo: 'texto', letra })), ...k.f, ...k.v]);
        if (A !== k) return;
        MT.aplica(k, forca());
        await abreImagens(k);
        guarda();
        repinta('f');
        repinta('v');
        depois && depois();
      }, 60);
    };
    const poe = (o, depois) => (Object.assign(m, o), refaz(depois));
    const lado = (f) => face !== f && vira(f);
    const w = k.chapa.h > k.chapa.w ? 84 : 128,
      prop = k.chapa.h / k.chapa.w,
      dpr = Math.min(3, devicePixelRatio || 1);
    const chapinhas = (nome, itens, valor, muda, f, faz) => P.trocas(nome, itens.map(([v, n]) => ({ v, nome: n, pinta: (cv) => {
      const o = faz(v);
      abreLetras(MT.letras(o).map((letra) => ({ tipo: 'texto', letra }))).then(() => cv.isConnected && cabeNo(cv, fotoDe(provisorio(k.chapa, o), f, Math.round(w * dpr)), w));
    } })), valor, muda, w, { alto: Math.round(w * prop), raio: Math.max(6, (w * Math.min(k.chapa.r, k.chapa.w / 2)) / k.chapa.w), todas: true });
    const abaModelo = () => {
      lado('f');
      return [
        chapinhas('Modelo', Object.entries(MT.MODELOS).map(([v, o]) => [v, o.nome]), m.modelo, (v) => poe({ modelo: v }), 'f', (v) => ({ ...m, modelo: v })),
        el('div', { class: 'escolhe' }, el('span', {}, 'Moldura'), P.opcoes('Moldura', [['nada', 'Sem', 'Sem moldura'], ['moldura', P.icone.forma, 'Simples'], ['dupla', svgForma('dupla'), 'Dupla'], ['deco', svgForma('deco'), 'Déco'], ['cantos', svgForma('cantos'), 'Só os cantos']], m.moldura, (v) => poe({ moldura: v }))),
        P.regua({ nome: 'Tamanho do texto', dica: 'Em %', valor: m.tam, min: 60, max: 140, passo: 2, muda: (v) => poe({ tam: v }) }),
        P.chave('Ícones nos contatos', '', m.icones, (v) => poe({ icones: v })),
      ];
    };
    const abaDados = () => {
      lado('f');
      return [el('p', { class: 'nota' }, 'Só aparece o que você preencher.'), MT.CAMPOS.map(([q, n, modo, dica]) => P.campo(n, m.d[q], (v) => ((m.d[q] = v), refaz()), { modo, dica, maiuscula: modo === 'text' && q !== 'insta' }))];
    };
    const abaSimbolo = () => {
      lado('f');
      const s = (m.simbolo ||= { tipo: 'nada' }),
        muda = (o) => (Object.assign(s, o), refaz()),
        corpoS = el('div', { style: 'margin-top:14px' });
      const desenha = () =>
        corpoS.replaceChildren(
          ...(s.tipo === 'iniciais'
            ? [P.campo('Letras', s.texto, (v) => muda({ texto: v.slice(0, 4) }), { dica: 'As iniciais do nome', maiuscula: true }), escolheLetra('Letra do símbolo', s.letra || MT.letras(m)[0], (v) => muda({ letra: v }), () => s.texto || (m.d.nome || 'A')[0])]
            : s.tipo === 'icone'
              ? [escolheIcone(s.icone, (v) => muda({ icone: v }))]
              : s.tipo === 'imagem'
                ? [
                    el('div', { class: 'ladrilhos' }, ladrilho('imagem', 'Galeria', () => pede('galeria', { simbolo: k })), ladrilho('arquivo', 'Arquivo', () => pede('arquivo', { simbolo: k }))),
                    s.arq && P.chave('Negativo', 'Troca o claro pelo escuro', s.neg, (v) => muda({ neg: v })),
                  ].filter(Boolean)
                : [el('p', { class: 'nota' }, 'O cartão fica só com texto.')]),
        );
      desenha();
      return [P.seg('Símbolo', [['nada', 'Sem'], ['iniciais', 'Iniciais'], ['icone', 'Ícone'], ['imagem', 'Logo']], s.tipo, (v) => (muda({ tipo: v }), desenha())), corpoS];
    };
    const abaLetras = () => {
      lado('f');
      return [
        P.trocas(
          'Letra',
          MT.PARES.map((p) => ({
            v: p.id,
            nome: p.nome,
            pinta: (cv, l) =>
              Promise.all([abreLetra(p.a.letra), abreLetra(p.b.letra)]).then(() => {
                const r = D.pinta(0, 0, 20, 20, (x) => {
                  const poeL = (q, texto, y, alt, max) => {
                    const c = K.compoe({ texto, alt, fio: q.letra === 'traco' ? (alt > 4 ? 7 : 4) : 3, espaco: 0, entre: 50, alinha: 'c', ...q });
                    x.save();
                    x.translate(10, y);
                    x.scale(Math.min(1, max / c.w), Math.min(1, max / c.w));
                    c.pinta(x, true);
                    x.restore();
                  };
                  poeL(p.a, (m.d.nome || 'Aa').trim().split(' ')[0].slice(0, 7), 8.4, 5.4 * (p.a.k || 1), 16.5);
                  poeL(p.b, (m.d.fone || '99 99999').slice(0, 9), 14.6, 2.3, 14);
                }, [400, 400]);
                vista(cv, r, [20, 20, 360], l, k.chapa.cor);
              }),
          })),
          m.par,
          (v) => poe({ par: v }),
          96,
          { todas: true },
        ),
        el('p', { class: 'nota', style: 'margin-top:14px' }, 'Para trocar a letra de uma parte só, feche e toque nela.'),
      ];
    };
    const abaFundo = (q = 'fundo', e = 'esvai') => {
      const f = q === 'fundo' ? 'f' : 'v';
      lado(f);
      const extra = el('div');
      const desenha = () =>
        extra.replaceChildren(
          ...(m[q] === 'nada'
            ? []
            : [
                P.regua({ nome: 'Tamanho do desenho', valor: m.esc, min: 0, max: 100, passo: 2, muda: (v) => poe({ esc: v }) }),
                escolheEsvai(m[e], (v) => poe({ [e]: v })),
                PD.sorteia.has(m[q]) && P.linha('Variação', 'Outro desenho do mesmo tipo', P.passo({ nome: 'Variação', valor: m.sem || 1, min: 1, max: 99, muda: (v) => poe({ sem: v }) })),
              ].filter(Boolean)),
        );
      desenha();
      return [chapinhas(q === 'fundo' ? 'Fundo da frente' : 'Fundo do verso', [['nada', 'Sem fundo'], ...PD.lista.map((p) => [p.id, p.nome])], m[q], (v) => (poe({ [q]: v }), desenha()), f, (v) => ({ ...m, [q]: v })), extra];
    };
    const abaVerso = () => {
      lado('v');
      const extra = el('div');
      const desenha = () => extra.replaceChildren(...(m.verso === 'qr' ? [P.linha('O código abre', '', P.opcoes('O código abre', [['contato', 'Contato', 'Salva o contato'], m.d.fone && ['zap', 'WhatsApp', 'Conversa no WhatsApp'], m.d.site && ['site', 'Site', 'O site'], m.d.insta && ['insta', 'Insta', 'O Instagram']].filter(Boolean), m.qr || 'contato', (v) => poe({ qr: v })))] : []));
      desenha();
      return [chapinhas('Verso', MT.VERSOS, m.verso, (v) => (poe({ verso: v }), desenha()), 'v', (v) => ({ ...m, verso: v })), extra, el('div', { style: 'height:14px' }), abaFundo('fundoV', 'esvaiV')];
    };
    P.folha.abre({
      titulo: 'Montar',
      cobre: false,
      abaixoDe: abaixo,
      classe: 'parte-aberta',
      abas: [['modelo', 'Modelo', abaModelo], ['dados', 'Dados', abaDados], ['simbolo', 'Símbolo', abaSimbolo], ['letra', 'Letra', abaLetras], ['fundo', 'Fundo', () => abaFundo()], ['verso', 'Verso', abaVerso]],
      aba,
      fechou: () => (desenhaTopo(), desenhaCartao()),
    });
  }
  const svgForma = (f) =>
    ({
      dupla: '<svg viewBox="0 0 24 24"><rect x="3" y="5.500" width="18" height="13" rx="2.500"/><rect x="5.800" y="8.300" width="12.400" height="7.400" rx="1"/></svg>',
      deco: '<svg viewBox="0 0 24 24"><path d="M6.500 5.500h11a3.500 3.500 0 0 0 3.500 3.500v6a3.500 3.500 0 0 0-3.500 3.500h-11A3.500 3.500 0 0 0 3 15V9a3.500 3.500 0 0 0 3.500-3.500Z"/></svg>',
      cantos: '<svg viewBox="0 0 24 24"><path d="M3 9V7.500a2 2 0 0 1 2-2h2M17 5.500h2a2 2 0 0 1 2 2V9M21 15v1.500a2 2 0 0 1-2 2h-2M7 18.500H5a2 2 0 0 1-2-2V15"/></svg>',
    })[f];

  /* ---- escolhas que aparecem em mais de um lugar ---- */
  /* letra: cada uma desenhada com o proprio texto. No fim, a letra que a pessoa tem no celular */
  const escolheLetra = (titulo, valor, muda, amostra) =>
    P.trocas(
      titulo,
      K.LETRAS.map((l) => ({
        v: l.id,
        nome: l.nome,
        pinta: (cv, lado) =>
          abreLetra(l.id).then(() => {
            const q = K.compoe({ texto: amostra(), letra: l.id, alt: 6, espaco: 0, alinha: 'c', fio: 6 }),
              r = D.pinta(0, 0, 20, 20, (x) => {
                x.translate(10, 10.4);
                const k = Math.min(1, 15 / q.w);
                x.scale(k, k);
                q.pinta(x, true);
              }, [400, 400]);
            vista(cv, r, [40, 40, 320], lado, A?.chapa.cor);
          }),
      })),
      valor,
      muda,
      72,
      { todas: true, fim: el('button', { type: 'button', class: 'troca', style: 'width:72px', onclick: () => pede('fonte', { letra: muda }) }, el('i', { class: 'mais', html: P.icone.mais }), el('span', {}, 'Sua letra')) },
    );
  const escolheIcone = (valor, muda) => {
    const g = el('div', { class: 'icones' }),
      dono = Icones.grupos.findIndex((q) => q.itens.some((i) => i.id === valor)),
      marca = (id) => g.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === id))),
      mostra = (n) =>
        g.replaceChildren(
          ...Icones.grupos[n].itens.map((i) => el('button', { type: 'button', role: 'radio', 'data-v': i.id, 'aria-label': i.nome, 'aria-checked': String(i.id === valor), onclick: () => ((valor = i.id), marca(i.id), P.vibra('tique'), muda(i.id)), html: `<svg viewBox="0 0 24 24" ${i.cheio ? 'style="fill:currentColor;stroke:none"' : ''}><path d="${i.d}"/></svg>` })),
        );
    mostra(Math.max(0, dono));
    return el('div', {}, el('div', { style: 'margin:2px 0 14px' }, P.seg('Tipo de ícone', Icones.grupos.map((q, i) => [String(i), q.nome]), String(Math.max(0, dono)), (v) => mostra(+v))), g);
  };
  const escolheEsvai = (valor, muda, sem) => P.escolhe('Some aos poucos', PD.SOME.filter(([v]) => !sem || v !== 'nada'), valor || 'nada', muda);

  /* chegou uma letra do celular: guarda e ja usa */
  const chegouLetra = async (a, d) => {
    const id = K.novoId(),
      nome = nomeLimpo(String(a.nome).replace(/[-_ ]?(regular|variablefont|wght|static).*$/i, '').replace(/([a-z])([A-Z])/g, '$1 $2')) || 'Sua letra';
    const face2 = await new FontFace('p' + id, Uint8Array.from(atob(a.b64), (c) => c.charCodeAt(0))).load();
    document.fonts.add(face2);
    chama('guardaArquivo', { id, b64: a.b64 });
    const f = { id, nome: nome.slice(0, 18) };
    E.fontes.push(f);
    const l = minhaLetra(f);
    K.LETRAS.push(l);
    abertas.set(l.id, Promise.resolve());
    d.letra(l.id);
    guarda();
    P.folha.remonta?.();
    P.aviso(`Letra ${f.nome} guardada.`);
  };

  const nomeLimpo = (n) =>
    String(n || '')
      .replace(/\.[a-z0-9]{2,5}$/i, '')
      .replace(/[_-]+/g, ' ')
      .replace(/^(IMG|DSC|Screenshot|Captura de tela|image)[\s\d]*.*$/i, '')
      .trim()
      .slice(0, 28)
      .replace(/^./, (c) => c.toUpperCase());
  const poeImagem = (k, f, fonte, b64, nome) => {
    const arq = K.novoId(),
      info = I.analisa(fonte),
      [a, b, c, d] = info.caixa;
    chama('guardaArquivo', { id: arq, b64 });
    K.fontes.set(arq, { fonte, info });
    const cam = K.encaixa(K.camada('imagem', k.chapa, forca(), { arq, nome: nome || 'Imagem', acab: info.foto ? 'grao' : 'liso' }), k.chapa, ((c - a) * fonte.width) / ((d - b) * fonte.height), info.foto ? 0.86 : 0.62);
    if (k === A && R[f].some((q) => q.r)) {
      if (!info.foto) escala(cam, 0.6);
      [cam.x, cam.y] = K.vago(k.chapa, R[f], cam.w, cam.h);
    }
    if (info.foto && Cena.CORES[k.chapa.cor]?.escura) cam.neg = true; // chapa clara: a marca e o escuro da foto
    k[f].push(cam);
    return cam;
  };
  const base64De = (c) => {
    const u = c.toDataURL('image/png');
    return u.slice(u.indexOf(',') + 1);
  };
  const svgInteiro = async (texto) => {
    const s = new DOMParser().parseFromString(texto, 'image/svg+xml').documentElement;
    s.querySelectorAll('script,foreignObject').forEach((e) => e.remove());
    const v = (s.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number),
      w = v[2] || parseFloat(s.getAttribute('width')) || 100,
      h = v[3] || parseFloat(s.getAttribute('height')) || 100,
      k = 1600 / Math.max(w, h);
    if (v.length !== 4) s.setAttribute('viewBox', `0 0 ${w} ${h}`);
    s.setAttribute('width', Math.round(w * k));
    s.setAttribute('height', Math.round(h * k));
    return decodifica('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(s)));
  };
  /* SVG: cada grupo com nome vira uma parte. Se a pagina tiver o tamanho da chapa em milimetros, tudo cai no lugar exato */
  const poeSvg = async (k, f, texto, nome) => {
    const s = new DOMParser().parseFromString(texto, 'image/svg+xml').documentElement;
    if (s.nodeName.toLowerCase() !== 'svg') throw new Error('nao e um SVG');
    s.querySelectorAll('script,foreignObject').forEach((e) => e.remove());
    const med = (v) => {
      const m = /^([\d.]+)\s*(mm|cm|in|pt|px|)$/.exec(String(v || '').trim());
      return m ? { v: m[1] * { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, px: 25.4 / 96, '': 25.4 / 96 }[m[2]], real: /mm|cm|in/.test(m[2]) } : null;
    };
    const lw = med(s.getAttribute('width')),
      lh = med(s.getAttribute('height'));
    let vb = (s.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
    if (vb.length !== 4 || !(vb[2] > 0)) vb = [0, 0, (lw?.v || 100) / (25.4 / 96), (lh?.v || 100) / (25.4 / 96)];
    s.setAttribute('viewBox', vb.join(' '));
    const real = lw?.real && lh?.real && lw.v <= 130 && lh.v <= 130,
      exato = real && Math.abs(lw.v - k.chapa.w) < 0.6 && Math.abs(lh.v - k.chapa.h) < 0.6,
      ppm = real ? 40 : 2600 / Math.max(vb[2], vb[3]),
      PW = Math.round(real ? lw.v * 40 : vb[2] * ppm),
      PH = Math.round(real ? lh.v * 40 : vb[3] * ppm);
    s.setAttribute('width', PW);
    s.setAttribute('height', PH);
    let raiz = s;
    const grupos = (r) => [...r.children].filter((e) => e.tagName.toLowerCase() === 'g');
    while (grupos(raiz).length === 1 && [...raiz.children].filter((e) => !/^(defs|style|title|desc|metadata)$/i.test(e.tagName)).length === 1) raiz = grupos(raiz)[0];
    const gs = grupos(raiz).filter((g) => g.id || g.getAttribute('inkscape:label') || g.getAttribute('data-name')),
      partes = gs.length > 1 && gs.length < 15 ? gs : [null],
      desenha = async (g) => {
        const outros = g ? [...raiz.children].filter((e) => e !== g && !/^(defs|style)$/i.test(e.tagName)) : [];
        outros.forEach((e) => e.setAttribute('display', 'none'));
        const t = new XMLSerializer().serializeToString(s);
        outros.forEach((e) => e.removeAttribute('display'));
        return decodifica('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(t));
      };
    const res = [];
    for (const g of partes) {
      const c = await desenha(g),
        d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let a = c.width,
        b = -1,
        e = c.height,
        h = -1;
      for (let j = 0, p = 3; j < c.height; j++) for (let i = 0; i < c.width; i++, p += 4) if (d[p] > 8) { if (i < a) a = i; if (i > b) b = i; if (j < e) e = j; h = j; }
      if (b < 0) continue;
      const q = I.tela(b - a + 1, h - e + 1);
      q.getContext('2d').drawImage(c, -a, -e);
      res.push({ q, a, e, nome: g ? (g.getAttribute('inkscape:label') || g.getAttribute('data-name') || g.id).replace(/[_-]+/g, ' ') : nome });
    }
    if (!res.length) throw new Error('vazio');
    const x0 = Math.min(...res.map((r) => r.a)),
      y0 = Math.min(...res.map((r) => r.e)),
      x1 = Math.max(...res.map((r) => r.a + r.q.width)),
      y1 = Math.max(...res.map((r) => r.e + r.q.height)),
      t = K.encaixa({}, k.chapa, (x1 - x0) / (y1 - y0), 0.62),
      e = exato ? 1 / 40 : t.w / (x1 - x0),
      ox = exato ? 0 : t.x - t.w / 2 - x0 * e,
      oy = exato ? 0 : t.y - t.h / 2 - y0 * e;
    let ultima;
    for (const r of res) {
      const n = r.nome ? r.nome[0].toUpperCase() + r.nome.slice(1) : 'Desenho';
      ultima = poeImagem(k, f, r.q, base64De(r.q), n);
      Object.assign(ultima, { w: r.q.width * e, h: r.q.height * e, x: ox + (r.a + r.q.width / 2) * e, y: oy + (r.e + r.q.height / 2) * e });
      const inf = K.fontes.get(ultima.arq).info; // a caixa ja veio justa
      inf.caixa = [0, 0, 1, 1];
      ultima.justa = true;
    }
    return ultima;
  };
  /* chegou o que a pessoa escolheu: uma imagem, um SVG ou as paginas de um PDF */
  const chegou = async ({ n = 1, novo } = {}) => {
    const d = novo ? {} : destino || {};
    destino = null;
    if (!d.letra && !d.simbolo) P.folha.fecha(); // letra e logo voltam para a folha de onde sairam
    if (G.tela) minimizaG();
    if (!d.k && !d.letra && !d.simbolo && sujo()) return perguntaSair(() => chegou({ n, novo: true }));
    try {
      const a0 = chama('pega', { i: 0 });
      if (a0?.tipo === 'fonte') return await chegouLetra(a0, { letra: d.letra || (() => {}) });
      if (a0?.tipo === 'json') return abreBackup(new TextDecoder().decode(Uint8Array.from(atob(a0.b64), (q) => q.charCodeAt(0))));
      if (d.letra) return P.aviso('Escolha um arquivo de letra: TTF ou OTF.');
      if (d.simbolo) {
        // o logo do montador
        const k = d.simbolo,
          arq = K.novoId(),
          fonte = a0.tipo === 'svg' ? await svgInteiro(new TextDecoder().decode(Uint8Array.from(atob(a0.b64), (q) => q.charCodeAt(0)))) : await decodifica(`data:${tipoDe(a0.b64)};base64,${a0.b64}`),
          info = I.analisa(fonte),
          [x0, y0, x1, y1] = info.caixa;
        chama('guardaArquivo', { id: arq, b64: a0.tipo === 'svg' ? base64De(fonte) : a0.b64 });
        K.fontes.set(arq, { fonte, info });
        Object.assign(k.monta.simbolo, { tipo: 'imagem', arq, prop: ((x1 - x0) * fonte.width) / ((y1 - y0) * fonte.height), foto: info.foto });
        MT.aplica(k, forca());
        guarda();
        if (A === k) repinta('f'), repinta('v'), abreMontagem('simbolo');
        return;
      }
      const k = d.k || K.novo(null, null, { chapa: { ...E.chapa } });
      let cam;
      for (let i = 0; i < Math.min(n, d.k ? 1 : 2); i++) {
        const a = chama('pega', { i });
        if (!a?.b64) throw new Error('nada veio');
        const nome = nomeLimpo(a.nome),
          f = i ? 'v' : d.f || 'f';
        const c = a.tipo === 'svg' ? await poeSvg(k, f, new TextDecoder().decode(Uint8Array.from(atob(a.b64), (q) => q.charCodeAt(0))), nome) : poeImagem(k, f, await decodifica(`data:${tipoDe(a.b64)};base64,${a.b64}`), a.b64, nome);
        if (!i) {
          cam = c;
          if (!d.k && nome) k.nome = nome;
        }
      }
      guarda();
      if (d.k) {
        repinta(d.f);
        desenhaCartao();
      } else {
        rasc = { id: k.id, base: null };
        E.cartoes.unshift(k);
        await abreCartao(k);
      }
      if ([...k.f, ...k.v].filter((c) => c.tipo === 'imagem').length === 1 || d.k) abreParte(cam.id, 'imagem');
    } catch (e) {
      console.warn('imagem', e);
      P.aviso(d.letra ? 'Não consegui usar essa letra.' : 'Não consegui abrir esse arquivo. Tente PNG, JPG, SVG ou PDF.');
    }
  };

  /* ---- a tela do cartao ---- */
  const nomeFace = (f = face) => (f === 'f' ? 'frente' : 'verso');
  const nomeParte = (p) => (p.tipo === 'texto' ? K.fala(p.c).split('\n')[0] || 'Texto' : p.nome);
  const comoIcone = (icone, nome, onclick, classe = '') => el('button', { type: 'button', class: 'parte ' + classe, onclick }, el('i', { html: P.icone[icone] }), el('span', {}, nome));
  let segFace;
  function desenhaCartao() {
    if (tela !== 'cartao' || !A) return;
    const ps = K.partes(A, face),
      velha = $('#partes')?.scrollLeft || 0;
    segFace = P.seg('Face', [['f', 'Frente'], ['v', 'Verso']], face, (v) => vira(v));
    segFace.id = 'faces';
    const tira = el(
      'div',
      { class: 'partes', id: 'partes' },
      A.pessoas && face === 'f' && comoIcone('pessoa', 'Pessoa', () => abreFicha(), 'especial'),
      A.monta && comoIcone('monta', 'Montar', () => abreMontagem(face === 'v' ? 'verso' : 'modelo'), 'especial'),
      ps.map((p) => {
        const cv = el('canvas', { 'aria-hidden': 'true' });
        vistaParte(cv, p, 76);
        return P.segurar(el('button', { type: 'button', class: 'parte' + (p.c.some ? ' some' : ''), 'data-id': p.id, onclick: () => abreParte(p.id) }, cv, el('span', {}, nomeParte(p))), () => abreOpcoesParte(p.id));
      }),
      comoIcone('mais', 'Adicionar', () => abreAdiciona(), 'mais'),
    );
    $('#t-cartao').replaceChildren(
      el('div', { class: 'barra-face' }, redondo('desfaz', 'Desfazer', () => andaH(-1), 'nu'), segFace, redondo('refaz', 'Refazer', () => andaH(1), 'nu')),
      tira,
    );
    tira.previousSibling.firstChild.id = 'desfaz';
    tira.previousSibling.lastChild.id = 'refaz';
    tira.scrollLeft = velha;
    desenhaH();
    desenhaAcao();
  }
  const vira = (f, daCena) => {
    face = f;
    if (!daCena) cena.vira(f === 'v');
    desenhaCartao();
  };
  cena.aoVirar = (v) => {
    if (G.tela || tela !== 'cartao') return;
    P.vibra('tique');
    vira(v ? 'v' : 'f', true);
  };
  const adiciona = (tipo, aba, o) => {
    P.folha.fecha();
    const c = K.camada(tipo, A.chapa, forca(), o);
    if (tipo === 'padrao') A[face].unshift(c); // o fundo entra por baixo de tudo
    else {
      if (tipo !== 'forma') [c.x, c.y] = K.vago(A.chapa, R[face], tipo === 'texto' ? 26 : c.w, tipo === 'texto' ? 5 : c.h);
      A[face].push(c);
    }
    guarda();
    abreLetras([c]).then(() => (repinta(face), abreParte(c.id, aba)));
  };
  function abreAdiciona() {
    const d = { k: A, f: face };
    P.folha.abre({
      titulo: face === 'f' ? 'Adicionar na frente' : 'Adicionar no verso',
      corpo: el(
        'div',
        { class: 'ladrilhos' },
        ladrilho('texto', 'Texto', () => adiciona('texto', 'texto')),
        ladrilho('imagem', 'Galeria', () => pede('galeria', d)),
        ladrilho('arquivo', 'Arquivo', () => pede('arquivo', d)),
        ladrilho('estrela', 'Ícone', () => adiciona('icone', 'icone')),
        ladrilho('forma', 'Forma', () => adiciona('forma', 'forma', K.moldura(A.chapa))),
        ladrilho('padrao', 'Fundo', () => adiciona('padrao', 'padrao', K.fundo(A.chapa))),
        ladrilho('qr', 'QR Code', () => adiciona('qr', 'codigo')),
        ladrilho('numero', 'Número', () => adiciona('texto', 'texto', { texto: 'Nº {n}', num: 1, casas: 3 })),
        ladrilho('relogio', 'Data', () => adiciona('texto', 'texto', { texto: '{data}' })),
      ),
    });
  }
  /* segurar numa parte: o mais usado, sem abrir a folha inteira */
  function abreOpcoesParte(id) {
    const p = parteDe(id);
    if (!p) return;
    const c = p.c,
      f = p.face,
      l = A[f],
      i = l.indexOf(c),
      fim = () => (P.folha.fecha(), guarda(), repinta(f), requestAnimationFrame(() => requestAnimationFrame(desenhaCartao)));
    P.folha.abre({
      titulo: nomeParte(p),
      corpo: [
        el(
          'div',
          { class: 'acoes' },
          P.acao('lapis', 'Editar', () => abreParte(id)),
          p.livre && P.acao('copia', 'Duplicar', () => (l.splice(i + 1, 0, { ...copia(c), id: K.novoId(), papel: undefined, x: c.x + 3, y: c.y + 3 }), fim())),
          P.acao(c.some ? 'olho' : 'cego', c.some ? 'Mostrar' : 'Ocultar', () => ((c.some = !c.some), fim())),
          p.livre && P.acao('trocaLado', f === 'f' ? 'Ao verso' : 'À frente', () => (l.splice(i, 1), A[f === 'f' ? 'v' : 'f'].push({ ...c, papel: undefined }), fim(), repinta(f === 'f' ? 'v' : 'f'), P.aviso(f === 'f' ? 'Foi para o verso.' : 'Foi para a frente.'))),
        ),
        P.leva('raio', 'Força', `vel. ${c.vel} · pot. ${c.pot}`, () => abreParte(id, 'forca')),
        P.leva('maquina', 'Gravar só esta', undefined, () => (P.folha.fecha(), face !== f && vira(f), abreGravar([id]))),
        p.livre && el('button', { type: 'button', class: 'linha leva excluir', onclick: () => apagaParte(f, c) }, el('em', { html: P.icone.apaga }), el('span', {}, 'Excluir parte')),
      ],
    });
  }
  const apagaParte = (f, c) => {
    const l = A[f];
    l.splice(l.indexOf(c), 1);
    if (c.papel && A.monta) (A.monta.fora ||= []).push(f + c.papel);
    P.folha.fecha();
    guarda();
    notaH();
    repinta(f);
    requestAnimationFrame(() => requestAnimationFrame(desenhaCartao));
    P.aviso(`${c.tipo === 'texto' ? 'Texto' : c.nome} excluído.`, { acao: 'Desfazer', faz: () => andaH(-1) });
  };

  /* ---- editar com os dedos ---- */
  const guia = $('#guia'),
    Ed = { c: null, ima: {} };
  const edita = (c) => {
    if (Ed.c === c) return;
    Ed.c = c;
    cena.plana = cena.preso = !!c;
    guia.hidden = !c;
    if (c) {
      cena.sel = -1;
      cena.olha();
    }
    desenhaGuia();
  };
  const grau = 180 / Math.PI;
  const desenhaGuia = () => {
    const c = Ed.c;
    if (!c || guia.hidden || !A) return;
    const m = cena.move,
      ch = A.chapa,
      l = K.lugar(ch),
      s = m ? m.s : 1,
      [X, Y] = cena.naFace(c.x + (m?.dx || 0), c.y + (m?.dy || 0)),
      k = 1 / cena.mm,
      w = Math.max(10, c.w * s * k),
      h = Math.max(10, c.h * s * k),
      g = c.tipo === 'padrao' ? 0 : (c.g || 0) + (m?.g || 0) * grau,
      [ax, ay] = cena.naFace(0, 0),
      [bx, by] = cena.naFace(ch.w, ch.h),
      [lx, ly] = cena.naFace(l.lim[0] * D.E, l.lim[1] * D.E),
      longe = (bx - lx > 1 ? `<path class="longe" d="M${lx} ${ay}H${bx}V${by}H${lx}Z"/>` : '') + (by - ly > 1 ? `<path class="longe" d="M${ax} ${ly}H${bx}V${by}H${ax}Z"/>` : '');
    const fora = K.corta(A, m ? { ...c, x: c.x + m.dx, y: c.y + m.dy, w: c.w * s, h: c.h * s, g } : c) && c.tipo !== 'texto';
    guia.innerHTML = `<svg width="100%" height="100%"><defs><pattern id="risco" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V7" stroke="#ff7a6e" stroke-opacity=".5" stroke-width="2"/></pattern></defs>${longe}${Ed.ima.x !== undefined ? `<path class="ima" d="M${cena.naFace(Ed.ima.x, 0)[0]} ${ay}V${by}"/>` : ''}${Ed.ima.y !== undefined ? `<path class="ima" d="M${ax} ${cena.naFace(0, Ed.ima.y)[1]}H${bx}"/>` : ''}<g transform="translate(${X} ${Y}) rotate(${g})"><rect class="quadro" x="${-w / 2 - 3}" y="${-h / 2 - 3}" width="${w + 6}" height="${h + 6}" rx="3"/>${[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => `<circle cx="${i * (w / 2 + 3)}" cy="${j * (h / 2 + 3)}" r="4.500"/>`).join('')}</g></svg>${m || fora ? `<b${fora ? ' class="fora"' : ''} style="left:${Math.max(90, Math.min(palco().width - 90, X))}px;top:${Math.min(palco().height - 30, Y + (Math.abs(Math.cos(g / grau)) * h + Math.abs(Math.sin(g / grau)) * w) / 2 + 14)}px">${fora ? 'Passa do alcance do laser' : `${mm(c.w * s)} × ${mm(c.h * s)} mm${Math.round(g) % 360 ? ` · ${Math.round(g)}°` : ''}`}</b>` : ''}`;
  };
  cena.aoAndar = () => Ed.c && !cena.move && desenhaGuia();
  /* de perto, o metal ocupa o topo: o cabecalho sai da frente */
  cena.aoMirar = (perto) => corpo.classList.toggle('perto', perto);
  (() => {
    const ps = new Map();
    let g = null;
    const comeca = () => {
      const c = Ed.c,
        q = [...ps.values()];
      g = { c, base: q.map((p) => ({ ...p })), dx: cena.move?.dx || 0, dy: cena.move?.dy || 0, s: cena.move?.s || 1, a: cena.move?.g || 0, girou: false, moveu: g?.moveu, t0: g?.t0 };
    };
    const pega = () => {
      const c = Ed.c,
        q = naFace(c.id);
      pinta(face, q?.n);
      cena.pega(K.sozinha(A.chapa, K.partes(A, face).find((p) => p.id === c.id)?.r()), c.x, c.y);
    };
    const limpa = () => {
      const c = Ed.c,
        m = cena.move;
      cena.solta();
      Ed.ima = {};
      if (!c || !m) return;
      c.x += m.dx;
      c.y += m.dy;
      escala(c, m.s);
      c.g = Math.round((((c.g || 0) + m.g * grau) % 360) * 10) / 10;
      guarda();
      pinta(face);
      desenhaGuia();
      Ed.mudou && Ed.mudou();
    };
    guia.addEventListener('pointerdown', (e) => {
      if (!Ed.c || G.tela) return;
      e.preventDefault();
      document.activeElement?.blur?.();
      ps.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        guia.setPointerCapture(e.pointerId);
      } catch {}
      if (ps.size === 1) g = { t0: { x: e.clientX, y: e.clientY } };
      comeca();
    });
    let marcado = 0;
    guia.addEventListener('pointermove', (e) => {
      if (!g || !ps.has(e.pointerId) || !g.c) return;
      ps.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!g.moveu) {
        if (ps.size < 2 && Math.hypot(e.clientX - g.t0.x, e.clientY - g.t0.y) < 7) return;
        g.moveu = true;
        pega();
      }
      if (marcado) return;
      marcado = requestAnimationFrame(() => {
        marcado = 0;
        const m = cena.move,
          c = g?.c;
        if (!m || !c) return;
        const q = [...ps.values()],
          b = g.base,
          meio = (l) => [l.reduce((s, p) => s + p.x, 0) / l.length, l.reduce((s, p) => s + p.y, 0) / l.length],
          [x0, y0] = meio(b),
          [x1, y1] = meio(q);
        let dx = g.dx + (x1 - x0) * cena.mm,
          dy = g.dy + (y1 - y0) * cena.mm;
        if (q.length > 1 && b.length > 1) {
          const v = (l) => [l[1].x - l[0].x, l[1].y - l[0].y],
            [a, d] = v(b),
            [e2, f2] = v(q),
            r = Math.hypot(e2, f2) / Math.max(1, Math.hypot(a, d));
          m.s = Math.max(2 / Math.max(c.w, c.h), Math.min(120 / Math.max(c.w, c.h), g.s * r));
          let gi = Math.atan2(f2, e2) - Math.atan2(d, a);
          if (gi > Math.PI) gi -= 2 * Math.PI;
          if (gi < -Math.PI) gi += 2 * Math.PI;
          if (!g.girou && c.tipo !== 'padrao' && Math.abs(gi) > 0.16) g.girou = gi > 0 ? 0.16 : -0.16;
          if (g.girou) {
            let t = (c.g || 0) + (g.a + gi - g.girou) * grau;
            const p = Math.round(t / 45) * 45;
            if (Math.abs(t - p) < 3.5) t = p;
            m.g = (t - (c.g || 0)) / grau;
          }
        }
        // o meio da chapa e o meio das outras partes puxam de leve
        const ima = {},
          alvos = { x: [A.chapa.w / 2, ...A[face].filter((o) => o !== c && !o.some).map((o) => o.x)], y: [A.chapa.h / 2, ...A[face].filter((o) => o !== c && !o.some).map((o) => o.y)] };
        for (const v of alvos.x) if (Math.abs(c.x + dx - v) < 0.7) (dx = v - c.x), (ima.x = v);
        for (const v of alvos.y) if (Math.abs(c.y + dy - v) < 0.7) (dy = v - c.y), (ima.y = v);
        if ((ima.x !== undefined && ima.x !== Ed.ima.x) || (ima.y !== undefined && ima.y !== Ed.ima.y)) P.vibra('tique');
        Ed.ima = ima;
        m.dx = dx;
        m.dy = dy;
        cena.pede();
        desenhaGuia();
      });
    });
    const larga = (e) => {
      if (!ps.delete(e.pointerId) || !g) return;
      if (ps.size) return comeca();
      const q = g;
      g = null;
      cancelAnimationFrame(marcado);
      marcado = 0;
      if (q.moveu) return limpa();
      const r = palco(),
        id = quem(...cena.onde(e.clientX - r.left, e.clientY - r.top));
      if (id && id !== Ed.c.id) abreParte(id);
    };
    guia.addEventListener('pointerup', larga);
    guia.addEventListener('pointercancel', larga);
  })();
  const escala = (c, s) => {
    if (s === 1) return;
    c.w *= s;
    c.h *= s;
    if (c.tipo === 'texto') c.alt *= s;
  };

  /* ---- a folha de uma parte ---- */
  function abreParte(id, aba) {
    let p = parteDe(id);
    if (!p) return;
    if (p.face !== face) {
      face = p.face;
      cena.vira(face === 'v', true);
      desenhaCartao();
    }
    const c = p.c,
      f = p.face;
    const mira = () => {
      const b = caixaDe(id, f);
      if (!p.livre && b) cena.olha(b, p.tipo === 'traco' ? 0.06 : 0.12);
    };
    const mudou = (desenho = true) => {
      guarda();
      if (!desenho) return;
      repinta(f);
      if (!p.livre) requestAnimationFrame(() => requestAnimationFrame(mira));
    };
    if (p.livre) {
      edita(c);
      Ed.mudou = () => P.folha.aba === 'posicao' && P.folha.remonta();
    } else {
      edita(null);
      cena.sel = naFace(id)?.n ?? -1;
      mira();
    }
    const abas = { imagem: [['imagem', 'Imagem', () => abaImagem(c, mudou)]], texto: [['texto', 'Texto', () => abaTexto(c, mudou)], ['letra', 'Letra', () => abaLetra(c, mudou)]], qr: [['codigo', 'Código', () => abaCodigo(c, mudou)]], forma: [['forma', 'Forma', () => abaForma(c, mudou)]], icone: [['icone', 'Ícone', () => abaIcone(c, mudou)]], padrao: [['padrao', 'Desenho', () => abaPadrao(c, mudou)]] }[p.tipo] || [];
    if (p.tipo !== 'qr' && p.tipo !== 'padrao') abas.push(['estilo', p.acab?.length > 1 || p.livre ? 'Textura' : 'Traço', () => abaEstilo(p, c, mudou)]);
    abas.push(['posicao', 'Lugar', () => (p.livre ? abaPosicao(c, f, mudou) : abaLugar(p, c, mudou))]);
    abas.push(['forca', 'Força', () => abaForca(c, mudou, () => abreParte(id, 'forca'))]);
    P.folha.abre({
      titulo: nomeParte(p),
      cobre: false,
      abaixoDe: abaixo,
      abas,
      aba,
      classe: 'parte-aberta',
      fechou: (troca) => {
        Ed.mudou = null;
        if (troca) return;
        edita(null);
        cena.sel = -1;
        cena.olha();
        desenhaCartao();
      },
    });
  }
  const refaz = (c, mudou, o) => {
    Object.assign(c, o);
    mudou();
  };
  /* o texto cresce para o lado certo: alinhado a esquerda, a beira esquerda nao sai do lugar */
  const refazTexto = (c, mudou, o) => {
    const antes = c.w || K.compoe(c).w;
    Object.assign(c, o);
    $('#folha h2').textContent = K.fala(c).split('\n')[0] || 'Texto';
    const d = K.compoe(c).w - antes,
      s = c.alinha === 'e' ? 0.5 : c.alinha === 'd' ? -0.5 : 0,
      g = ((c.g || 0) * Math.PI) / 180;
    if (s && !c.curva && Number.isFinite(d)) (c.x += d * s * Math.cos(g)), (c.y += d * s * Math.sin(g));
    mudou();
  };
  /* quatro versoes da mesma imagem: a pessoa escolhe olhando */
  function abaImagem(c, mudou) {
    const f = K.fontes.get(c.arq);
    if (!f) return el('p', { class: 'nota' }, 'A imagem não abriu. Apague esta parte e adicione de novo.');
    const tem = f.info.fundo || f.info.alfa,
      foto = !!D.ACABAMENTOS[c.acab]?.foto;
    const ponto = (o) => {
      const prop = c.w / c.h,
        w = Math.min(16, 16 * prop),
        r = I.pontos(f, { ...c, ...o, x: 10, y: 10, w, h: w / prop, g: 0, grossura: 0 }, [400, 400]);
      return r && D.acaba(r, { ...D.ACABAMENTOS[foto ? c.acab : 'liso'], acab: foto ? c.acab : 'liso' });
    };
    const vistos = [];
    const itens = [
      ['10', 'Normal', { fundo: true, neg: false }],
      ['11', 'Negativo', { fundo: true, neg: true }],
      ...(tem ? [['00', 'Com fundo', { fundo: false, neg: false }], ['01', 'Placa', { fundo: false, neg: true }]] : []),
    ]
      .filter(([v, , o]) => {
        // some o que sai vazio ou igual a outra versao
        const r = ponto(o),
          n = r ? r.m.reduce((s, x) => s + x, 0) : 0,
          marca = r && Uint8Array.from({ length: 400 * 400 });
        if (r) for (let y = 0, q = 0; y < r.h; y++) for (let x = 0; x < r.w; x++, q++) marca[(r.y + y) * 400 + r.x + x] = r.m[q];
        const atual = v === (c.fundo ? '1' : '0') + (c.neg ? '1' : '0');
        if (!atual && (n < 60 || vistos.some((u) => u.reduce((s, x, i) => s + (x !== marca[i] ? 1 : 0), 0) < n * 0.03))) return false;
        if (marca) vistos.push(marca);
        return true;
      })
      .map(([v, nome, o]) => ({ v, nome, o, pinta: (cv, lado) => vista(cv, ponto(o), [20, 20, 360], lado, A.chapa.cor) }));
    const tiras = P.trocas('Versão da imagem', itens, (c.fundo ? '1' : '0') + (c.neg ? '1' : '0'), (v) => refaz(c, mudou, itens.find((i) => i.v === v).o), 78);
    let tt;
    const depois = () => {
      clearTimeout(tt);
      tt = setTimeout(() => tiras.repinta(), 160);
    };
    const reg = (nome, k, dica) => P.regua({ nome, dica, valor: c[k], min: 0, max: 100, muda: (v) => (refaz(c, mudou, { [k]: v }), depois()) });
    const corta = (q) => c.recorte?.[q] || 0,
      apara = (q) => (v) => {
        const r = { e: 0, d: 0, t: 0, b: 0, ...c.recorte, [q]: v };
        // o que sobra continua do mesmo tamanho no metal
        const a = 1 - (corta('e') + corta('d')) / 100,
          b = 1 - (corta('t') + corta('b')) / 100;
        if (r.e + r.d > 90 || r.t + r.b > 90) return;
        c.w *= (1 - (r.e + r.d) / 100) / a;
        c.h *= (1 - (r.t + r.b) / 100) / b;
        refaz(c, mudou, { recorte: r });
      };
    return [
      tiras,
      foto
        ? [reg('Brilho', 'brilho'), reg('Contraste', 'contraste')]
        : [reg('Detalhe', 'corte', 'Mais pega o que é claro'), P.linha('Espessura', 'Engrossa ou afina o traço', P.passo({ nome: 'Espessura do traço', valor: c.grossura, min: -4, max: 6, muda: (v) => refaz(c, mudou, { grossura: v }) }))],
      P.dobra('Cortar a imagem', () => [['e', 'Da esquerda'], ['d', 'Da direita'], ['t', 'De cima'], ['b', 'De baixo']].map(([q, n]) => P.linha(n, 'Em %', P.passo({ nome: 'Cortar ' + n.toLowerCase(), valor: corta(q), min: 0, max: 80, passo: 1, muda: apara(q) })))),
    ];
  }
  function abaTexto(c, mudou) {
    const t = el('textarea', { rows: 2, spellcheck: 'false', 'aria-label': 'Texto', placeholder: 'Seu texto' });
    t.value = c.texto === 'Seu texto' ? '' : c.texto;
    const conta = el('div'),
      muda = (o) => refazTexto(c, mudou, o);
    const campos = () =>
      conta.replaceChildren(
        ...(/\{n\}/i.test(c.texto)
          ? [
              P.linha('Próximo número', 'Sobe sozinho a cada gravação', P.passo({ nome: 'Próximo número', valor: c.num ?? 1, min: 0, max: 999999, muda: (v) => muda({ num: v }) })),
              P.linha('Casas', '', P.passo({ nome: 'Casas do número', valor: c.casas ?? 3, min: 1, max: 6, muda: (v) => muda({ casas: v }) })),
            ]
          : []),
      );
    t.addEventListener('input', () => (muda({ texto: t.value || 'Seu texto' }), campos()));
    const insere = (q) => () => {
      const i = t.selectionStart ?? t.value.length;
      t.value = t.value.slice(0, i) + q + t.value.slice(t.selectionEnd ?? i);
      if (q === '{n}') Object.assign(c, { num: c.num ?? 1, casas: c.casas ?? 3 });
      muda({ texto: t.value });
      campos();
      P.vibra('tique');
    };
    campos();
    return [
      t,
      el('div', { class: 'fichas rola', style: 'margin-top:12px' }, el('button', { type: 'button', onclick: insere('{n}') }, '+ Número'), el('button', { type: 'button', onclick: insere('{data}') }, '+ Data'), ['·', '|', '•', '★'].map((q) => el('button', { type: 'button', onclick: insere(q) }, q))),
      conta,
      P.linha('Altura', 'Das maiúsculas, em mm', P.passo({ nome: 'Altura em milímetros', valor: Math.round(c.alt * 10) / 10, min: 0.8, max: 60, passo: 0.2, casas: 1, muda: (v) => muda({ alt: v }) })),
      P.linha('Alinhamento', '', P.opcoes('Alinhamento', [['e', P.icone.esq, 'À esquerda'], ['c', P.icone.meio, 'No meio'], ['d', P.icone.dir, 'À direita']], c.alinha, (v) => refaz(c, mudou, { alinha: v }))),
      P.chave('Tudo maiúsculo', '', c.maiusc, (v) => muda({ maiusc: v })),
    ];
  }
  function abaLetra(c, mudou) {
    const muda = (o) => refazTexto(c, mudou, o),
      amostra = () => (K.fala(c) || 'Aa').split('\n')[0].trim().slice(0, 3) || 'Aa';
    return [
      escolheLetra('Letra', c.letra, (v) => abreLetra(v).then(() => (muda({ letra: v }), P.folha.aba === 'letra' && P.folha.remonta())), amostra),
      P.linha('Espaço entre letras', '', P.passo({ nome: 'Espaço entre letras', valor: c.espaco, min: -10, max: 120, passo: 2, muda: (v) => muda({ espaco: v }) })),
      c.letra === 'traco' && P.linha('Espessura', 'Do traço, em pontos de 0,05 mm', P.passo({ nome: 'Espessura do traço', valor: c.fio, min: 1, max: 30, muda: (v) => muda({ fio: v }) })),
      /\n/.test(c.texto) && P.linha('Entre linhas', '', P.passo({ nome: 'Espaço entre linhas', valor: c.entre ?? 50, min: 0, max: 200, passo: 5, muda: (v) => refaz(c, mudou, { entre: v }) })),
      P.chave('Inclinar', 'Itálico', c.italico, (v) => muda({ italico: v })),
      P.regua({ nome: 'Curvar', dica: 'Em graus. Zero deixa reto', valor: c.curva || 0, min: -360, max: 360, passo: 5, muda: (v) => refaz(c, mudou, { curva: v }) }),
    ];
  }
  const campo = P.campo;
  function abaCodigo(c, mudou) {
    c.d ||= { tipo: 'link' };
    const d = c.d,
      nota = el('p', { class: 'nota', style: 'margin-top:14px' }),
      corpoC = el('div');
    const conta = () => {
      const so = (v) => String(v || '').replace(/\D/g, ''),
        fone = (v) => (so(v).length > 11 ? so(v) : '55' + so(v)),
        link = (v) => (v && !/^[a-z]+:/i.test(v) ? 'https://' + v : v || '');
      c.conteudo =
        d.tipo === 'link'
          ? link((d.link || '').trim())
          : d.tipo === 'zap'
            ? so(d.zap) && `https://wa.me/${fone(d.zap)}${d.msg ? '?text=' + encodeURIComponent(d.msg) : ''}`
            : d.tipo === 'contato'
              ? (d.nome || d.fone || d.mail) && ['BEGIN:VCARD', 'VERSION:3.0', `N:${d.nome || ''}`, `FN:${d.nome || ''}`, d.fone && `TEL:+${fone(d.fone)}`, d.mail && `EMAIL:${d.mail}`, d.site && `URL:${link(d.site)}`, 'END:VCARD'].filter(Boolean).join('\n')
              : d.livre || '';
      const m = K.moduloQr(c),
        min = K.minimoQr(c);
      nota.textContent = !c.conteudo ? 'Preencha para o código aparecer.' : !K.qr(c.conteudo) ? 'É texto demais para um código. Encurte.' : m < 0.35 ? `Pequeno demais para a câmera ler. Use pelo menos ${mm(min)} mm.` : `${mm(Math.floor(c.w / D.E / (K.qr(c.conteudo).n + (c.fundo ? 6 : 0))) * (K.qr(c.conteudo).n + (c.fundo ? 6 : 0)) * D.E)} mm de lado. Teste com a câmera depois de gravar.`;
      mudou();
    };
    const poe = (k) => (v) => ((d[k] = v), conta());
    const desenha = () =>
      corpoC.replaceChildren(
        ...({
          link: [campo('Endereço', d.link, poe('link'), { modo: 'url', dica: 'www.site.com.br' })],
          zap: [campo('Número com DDD', d.zap, poe('zap'), { modo: 'tel', dica: '32 99999 9999' }), campo('Mensagem pronta', d.msg, poe('msg'), { dica: 'Opcional' })],
          contato: [campo('Nome', d.nome, poe('nome'), { maiuscula: true }), campo('Telefone', d.fone, poe('fone'), { modo: 'tel' }), campo('E-mail', d.mail, poe('mail'), { modo: 'email' }), campo('Site', d.site, poe('site'), { modo: 'url' })],
          livre: [campo('Texto', d.livre, poe('livre'))],
        }[d.tipo] || []),
      );
    desenha();
    conta();
    return [
      P.seg('Tipo do código', [['link', 'Link'], ['zap', 'WhatsApp'], ['contato', 'Contato'], ['livre', 'Texto']], d.tipo, (v) => ((d.tipo = v), desenha(), conta())),
      corpoC,
      nota,
      P.linha('Tamanho', 'Em mm', P.passo({ nome: 'Tamanho em milímetros', valor: Math.round(c.w * 2) / 2, min: 6, max: 60, passo: 0.5, casas: 1, muda: (v) => ((c.w = c.h = v), conta()) })),
      P.chave('Fundo claro', 'Lê em qualquer celular', c.fundo, (v) => ((c.fundo = v), conta())),
      P.chave('Cantos redondos', 'Mais bonito, mas leitor antigo pode falhar', c.redondo, (v) => refaz(c, mudou, { redondo: v })),
    ];
  }
  function abaForma(c, mudou) {
    const poe = (v) => {
      const f = K.FORMAS[v],
        quadro = ['moldura', 'dupla', 'deco', 'cantos'];
      if (v === 'linha') Object.assign(c, { h: 0.2, w: Math.min(c.w, A.chapa.w * 0.6) });
      else if (quadro.includes(v)) {
        if (!quadro.includes(c.forma)) Object.assign(c, K.moldura(A.chapa));
      } else if (c.forma === 'linha' || quadro.includes(c.forma)) {
        const l = Math.min(A.chapa.w, A.chapa.h) * 0.42;
        Object.assign(c, { w: l, h: l, x: A.chapa.w / 2, y: A.chapa.h / 2 });
      }
      c.esp ||= quadro.includes(v) && v !== 'moldura' ? 0.2 : c.esp;
      if (f.vao) c.vao ??= 0.6;
      c.forma = v;
      mudou();
      desenhaGuia();
      P.folha.remonta();
    };
    const amostra = (v) => {
      const l = v === 'linha',
        r = TIPO_FORMA(v, { x: 9, y: 9, w: l ? 12 : 13, h: l ? 0.35 : ['moldura', 'dupla', 'deco', 'cantos'].includes(v) ? 9.5 : 12, esp: 0.45, canto: 1.6, vao: 0.7 });
      return (cv, lado) => vista(cv, r, [0, 0, 360], lado, A.chapa.cor);
    };
    const f = K.FORMAS[c.forma] || {};
    return [
      P.trocas('Forma', Object.entries(K.FORMAS).map(([v, q]) => ({ v, nome: q.nome, pinta: amostra(v) })), c.forma, poe, 72, { todas: true }),
      c.forma === 'linha'
        ? P.linha('Espessura', 'Em mm', P.passo({ nome: 'Espessura', valor: c.h, min: 0.1, max: 10, passo: 0.05, casas: 2, muda: (v) => refaz(c, mudou, { h: v }) }))
        : [
            P.linha('Espessura', f.linha ? 'Em mm' : 'Em mm. Zero deixa cheia', P.passo({ nome: 'Espessura', valor: c.esp, min: f.linha ? 0.1 : 0, max: 10, passo: 0.05, casas: 2, muda: (v) => refaz(c, mudou, { esp: v }) })),
            f.vao && P.linha('Espaço entre os fios', 'Em mm', P.passo({ nome: 'Espaço entre os fios', valor: c.vao ?? 0.6, min: 0.2, max: 8, passo: 0.1, casas: 1, muda: (v) => refaz(c, mudou, { vao: v }) })),
            f.canto && P.linha('Canto', 'Em mm', P.passo({ nome: 'Raio do canto', valor: c.canto, min: 0, max: 30, passo: 0.5, casas: 1, muda: (v) => refaz(c, mudou, { canto: v }) })),
          ],
    ];
  }
  const TIPO_FORMA = (forma, o) => K.solta({ ...K.camada('forma', { w: 18, h: 18 }, {}, { forma, ...o }) }, [360, 360]);
  function abaIcone(c, mudou) {
    return [
      escolheIcone(c.icone, (v) => refaz(c, mudou, { icone: v, nome: Icones.acha[v].nome })),
      !Icones.acha[c.icone]?.cheio && P.linha('Espessura', 'Do traço, em mm', P.passo({ nome: 'Espessura do traço', valor: c.esp, min: 0.1, max: 3, passo: 0.05, casas: 2, muda: (v) => refaz(c, mudou, { esp: v }) })),
    ];
  }
  /* o fundo: que desenho, de que tamanho, para onde some e quanto se afasta do texto */
  function abaPadrao(c, mudou) {
    const muda = (o) => refaz(c, mudou, o),
      extra = el('div');
    const desenha = () =>
      extra.replaceChildren(
        ...[
          c.desenho === 'micro' && P.campo('Texto', c.micro, (v) => muda({ micro: v }), { dica: 'Repetido em letra miúda' }),
          P.regua({ nome: 'Tamanho', valor: c.esc, min: 0, max: 100, passo: 2, muda: (v) => muda({ esc: v }) }),
          P.linha(c.desenho === 'grao' || c.desenho === 'pontos' ? 'Quanto metal' : 'Espessura', '', P.passo({ nome: 'Espessura', valor: c.risco, min: 1, max: 9, muda: (v) => muda({ risco: v }) })),
          PD.gira.has(c.desenho) && P.linha('Direção', 'Em graus', P.passo({ nome: 'Direção em graus', valor: c.graus || 0, min: -180, max: 180, passo: 5, muda: (v) => muda({ graus: v }) })),
          escolheEsvai(c.esvai, (v) => muda({ esvai: v })),
          PD.sorteia.has(c.desenho) && P.linha('Variação', 'Outro desenho do mesmo tipo', P.passo({ nome: 'Variação', valor: c.sem || 1, min: 1, max: 99, muda: (v) => muda({ sem: v }) })),
          P.linha('Respiro', 'Vão em volta do texto, em mm', P.passo({ nome: 'Respiro em milímetros', valor: c.folga, min: 0, max: 8, passo: 0.2, casas: 1, muda: (v) => muda({ folga: v }) })),
          P.linha('Contorno do respiro', '', P.opcoes('Contorno do respiro', [['faixa', 'Faixa', 'Uma faixa limpa'], ['letra', 'Letra', 'Em volta de cada letra']], c.respiro || 'faixa', (v) => muda({ respiro: v }))),
          PD.centro.has(c.desenho) && P.dobra('Mudar o centro', () => [['cx', 'Para o lado'], ['cy', 'Para baixo']].map(([q, n]) => P.regua({ nome: n, dica: 'Em %', valor: c[q] || 0, min: -100, max: 100, passo: 5, muda: (v) => muda({ [q]: v }) }))),
          P.linha('Área', '', P.opcoes('Forma da área', [['', P.icone.forma, 'Retângulo'], ['circulo', P.icone.foco, 'Círculo']], c.area || '', (v) => muda({ area: v }))),
          c.area !== 'circulo' && P.linha('Canto da área', 'Em mm', P.passo({ nome: 'Raio do canto', valor: c.canto || 0, min: 0, max: 40, passo: 0.5, casas: 1, muda: (v) => muda({ canto: v }) })),
        ].filter(Boolean),
      );
    desenha();
    return [
      P.trocas(
        'Desenho',
        PD.lista.map((q) => ({ v: q.id, nome: q.nome, pinta: (cv, lado) => vista(cv, PD.pinta(q.id, { x: 0, y: 0, w: 360, h: 360 }, { esc: q.id === 'micro' ? 60 : 38, fio: q.id === 'grao' ? 4 : 3, texto: c.micro }, [360, 360]), [0, 0, 360], lado, A.chapa.cor) })),
        c.desenho,
        (v) => (muda({ desenho: v }), desenha()),
        84,
        { todas: true },
      ),
      extra,
    ];
  }
  const RISCO = '<svg viewBox="0 0 24 24"><path d="';
  const direcao = (v, muda) => P.linha('Direção', '', P.opcoes('Direção', [[0, P.icone.menos, 'Deitado'], [45, RISCO + 'M6 18 18 6"/></svg>', 'Subindo'], [90, RISCO + 'M12 5v14"/></svg>', 'Em pé'], [135, RISCO + 'M6 6l12 12"/></svg>', 'Descendo']], v, muda));
  function abaEstilo(p, c, mudou) {
    if (p.tipo === 'traco' || p.tipo === 'grao')
      return P.linha(p.tipo === 'grao' ? 'Ponto' : 'Traço', '', P.opcoes(p.tipo === 'grao' ? 'Tamanho do ponto' : 'Espessura do traço', [['A', 'Fino', 'Fino'], ['B', 'Médio', 'Médio'], ['C', 'Forte', 'Forte']], c.traco, (v) => refaz(c, mudou, { traco: v })));
    const extra = el('div'),
      dica = el('p', { class: 'nota', style: 'margin:10px 0 4px' });
    const f = p.tipo === 'imagem' && K.fontes.get(c.arq),
      feito = () => p.r();
    const itens = p.acab.map((a) => ({
      v: a,
      nome: D.ACABAMENTOS[a].nome,
      pinta: (cv, lado) => {
        if (!f) return vistaTextura(cv, a, {}, lado);
        // a propria imagem da pessoa em cada acabamento
        const prop = c.w / c.h,
          w = Math.min(15, 15 * prop),
          r = I.pontos(f, { ...c, acab: a, x: 9, y: 9, w, h: w / prop, g: 0 }, [360, 360]);
        vista(cv, r && D.acaba(r, { ...D.ACABAMENTOS[a], acab: a }), [20, 20, 320], lado, A.chapa.cor);
      },
    }));
    const muda = (o) => refaz(c, mudou, o);
    const opcoes = () => {
      const a = D.ACABAMENTOS[c.acab],
        v = { ...a, ...c },
        num = (nome, d, k, min, max, passo = 1, casas = 0, fator = 1) => P.linha(nome, d, P.passo({ nome, valor: +(v[k] * fator).toFixed(3), min, max, passo, casas, muda: (q) => muda({ [k]: Math.round((q / fator) * 1000) / 1000 }) }));
      dica.textContent = a.dica;
      const fino = c.linha || (c.acab !== 'cromado' && (() => { const r = feito(); return r && r.w * r.h < 2.4e6 && L.largura(r) < 7; })());
      extra.replaceChildren(
        ...[
          a.cobre && num('Metal à mostra', 'O resto fica com a cor da chapa', 'cobre', 20, 95, 5),
          a.trama && P.linha('Trama', '', P.opcoes('Trama', [['fina', 'Fina', 'Fina'], ['media', 'Média', 'Média'], ['grossa', 'Grossa', 'Grossa']], v.trama, (q) => muda({ trama: q }))),
          c.acab === 'padrao' &&
            P.trocas(
              'Desenho do padrão',
              PD.lista.filter((q) => q.id !== 'micro' && q.id !== 'grao').map((q) => ({ v: q.id, nome: q.nome, pinta: (cv, lado) => vista(cv, PD.pinta(q.id, { x: 0, y: 0, w: 300, h: 300 }, { esc: 34, fio: 3 }, [300, 300]), [0, 0, 300], lado, A.chapa.cor) })),
              v.desenho,
              (q) => muda({ desenho: q }),
              64,
            ),
          c.acab === 'padrao' && P.regua({ nome: 'Tamanho do desenho', valor: v.esc, min: 0, max: 100, passo: 2, muda: (q) => muda({ esc: q }) }),
          c.acab === 'padrao' && num('Espessura das linhas', '', 'risco', 1, 9),
          c.acab === 'degrade' && escolheEsvai(v.esvai, (q) => muda({ esvai: q }), true),
          c.acab === 'contorno' && num('Espessura', 'Em mm', 'borda', 0.1, 2, 0.05, 2, D.E),
          c.acab === 'contorno' && num('Segundo fio', 'Distância para dentro, em mm. Zero tira', 'afasta', 0, 3, 0.1, 1, D.E),
          (c.acab === 'padrao' || c.acab === 'degrade') && num('Fio na beira', 'Segura o contorno, em mm', 'beira', 0, 1, 0.05, 2, D.E),
          a.graus !== undefined && direcao(v.graus, (q) => muda({ graus: q })),
          fino && P.chave('Linha contínua', 'O laser segue o traço em vez de varrer. Teste antes numa sobra', c.linha, (q) => muda({ linha: q })),
          p.livre && R[p.face].length > 1 && P.chave('Vazar', 'Não grava: abre um vão no que está por baixo', c.vaza, (q) => muda({ vaza: q })),
        ].filter(Boolean),
      );
    };
    opcoes();
    return [
      P.trocas('Textura', itens, c.acab, (v) => {
        const antes = !!D.ACABAMENTOS[c.acab].foto;
        c.acab = v;
        for (const k of D.AJUSTES) delete c[k];
        mudou();
        opcoes();
        if (antes !== !!D.ACABAMENTOS[v].foto && p.tipo === 'imagem') return;
      }, 72, { todas: true }),
      dica,
      extra,
    ];
  }
  /* parte pronta de um cartao: sai do lugar e some, mas nao muda de tamanho */
  function abaLugar(p, c, mudou) {
    const poe = (k) => (v) => refaz(c, mudou, { [k]: Math.round(v / D.E) });
    return [
      P.linha('Para o lado', 'Positivo vai para a direita, em mm', P.passo({ nome: 'Para o lado, em milímetros', valor: (c.dx || 0) * D.E, min: -60, max: 60, passo: 0.25, casas: 2, muda: poe('dx') })),
      P.linha('Para baixo', 'Negativo sobe, em mm', P.passo({ nome: 'Para baixo, em milímetros', valor: (c.dy || 0) * D.E, min: -60, max: 60, passo: 0.25, casas: 2, muda: poe('dy') })),
      el('div', { class: 'acoes', style: 'margin-top:14px' }, P.acao('redefinir', 'Lugar original', () => (refaz(c, mudou, { dx: 0, dy: 0 }), P.folha.remonta())), P.acao(c.some ? 'olho' : 'cego', c.some ? 'Mostrar' : 'Ocultar', () => (refaz(c, mudou, { some: !c.some }), P.folha.remonta()))),
    ];
  }
  function abaPosicao(c, f, mudou) {
    const l = K.lugar(A.chapa),
      volta = () => (mudou(), P.folha.remonta()),
      girado = Math.abs(Math.round((c.g || 0) / 90)) % 2 === 1 && c.tipo !== 'padrao',
      w = girado ? c.h : c.w,
      h = girado ? c.w : c.h,
      ordem = A[f],
      i = ordem.indexOf(c);
    const largura = (v) => {
      escala(c, v / c.w);
      mudou();
    };
    const solto = ['padrao', 'forma'].includes(c.tipo) && c.forma !== 'linha',
      W = Math.min(A.chapa.w, l.lim[0] * D.E),
      Al = Math.min(A.chapa.h, l.lim[1] * D.E);
    return [
      el(
        'div',
        { class: 'acoes' },
        P.acao('meioH', 'Centro', () => ((c.x = A.chapa.w / 2), volta())),
        P.acao('meioV', 'Meio', () => ((c.y = A.chapa.h / 2), volta())),
        c.tipo !== 'padrao' && P.acao('gira', 'Girar', () => ((c.g = ((c.g || 0) + 90) % 360), volta())),
        c.tipo === 'imagem' ? P.acao('espelha', 'Espelhar', () => ((c.espelha = !c.espelha), volta())) : null,
        c.tipo === 'imagem' &&
          P.acao('enche', 'Encher', () => {
            escala(c, Math.max(W / w, Al / h));
            c.x = W / 2;
            c.y = Al / 2;
            volta();
          }),
        c.tipo === 'padrao' && P.acao('chapa', 'Na margem', () => (Object.assign(c, K.fundo(A.chapa)), volta())),
        c.tipo === 'padrao' && P.acao('enche', 'Tudo', () => (Object.assign(c, { x: W / 2, y: Al / 2, w: W, h: Al }), volta())),
      ),
      c.tipo !== 'texto' && P.regua({ nome: 'Largura', dica: 'Em mm', valor: c.w, min: 2, max: 120, passo: 0.5, casas: 1, muda: solto ? (v) => refaz(c, mudou, { w: v }) : largura }),
      solto && P.regua({ nome: 'Altura', dica: 'Em mm', valor: c.h, min: 2, max: 120, passo: 0.5, casas: 1, muda: (v) => refaz(c, mudou, { h: v }) }),
      P.linha('Da esquerda', 'Até a parte, em mm', P.passo({ nome: 'Distância da esquerda', valor: c.x - w / 2, min: -60, max: 120, passo: 0.5, casas: 1, muda: (v) => ((c.x = v + w / 2), mudou()) })),
      P.linha('De cima', 'Até a parte, em mm', P.passo({ nome: 'Distância de cima', valor: c.y - h / 2, min: -60, max: 120, passo: 0.5, casas: 1, muda: (v) => ((c.y = v + h / 2), mudou()) })),
      c.tipo !== 'padrao' && P.linha('Giro', 'Em graus', P.passo({ nome: 'Giro em graus', valor: c.g || 0, min: -360, max: 360, passo: 1, casas: 1, muda: (v) => refaz(c, mudou, { g: v }) })),
      el(
        'div',
        { class: 'acoes' },
        P.acao('sobe', 'Subir', () => (ordem.splice(i, 1), ordem.splice(i + 1, 0, c), volta()), { disabled: i === ordem.length - 1 }),
        P.acao('desce', 'Descer', () => (ordem.splice(i, 1), ordem.splice(i - 1, 0, c), volta()), { disabled: i === 0 }),
        P.acao('copia', 'Duplicar', () => {
          const n = { ...copia(c), id: K.novoId(), papel: undefined, x: c.x + 3, y: c.y + 3 };
          ordem.push(n);
          mudou();
          abreParte(n.id, 'posicao');
        }),
        P.acao(c.some ? 'olho' : 'cego', c.some ? 'Mostrar' : 'Ocultar', () => ((c.some = !c.some), volta())),
        P.acao('apaga', 'Excluir', () => apagaParte(f, c), { class: 'acao perigo' }),
      ),
    ];
  }
  const igual = (a, b) => a.pot === b.pot && a.vel === b.vel && a.pas === b.pas;
  /* velocidade, potencia e passadas, com os ajustes guardados a mao */
  function abaForca(c, mudou, volta) {
    const fichas = el('div', { class: 'fichas rola' }),
      marca = () => fichas.querySelectorAll('[data-a]').forEach((b) => b.setAttribute('aria-pressed', String(igual(E.ajustes[b.dataset.a], c))));
    const vel = P.regua({ nome: 'Velocidade', dica: 'Menor marca mais', valor: c.vel, muda: (v) => ((c.vel = v), marca()), fim: () => mudou(false) }),
      pot = P.regua({ nome: 'Potência', valor: c.pot, muda: (v) => ((c.pot = v), marca()), fim: () => mudou(false) }),
      pas = P.passo({ nome: 'Passadas', valor: c.pas, min: 1, max: 9, muda: (v) => ((c.pas = v), marca(), mudou(false)) });
    fichas.append(
      ...E.ajustes.map((a, i) =>
        el('button', { type: 'button', 'data-a': i, onclick: () => {
          Object.assign(c, { pot: a.pot, vel: a.vel, pas: a.pas });
          vel.poe(c.vel);
          pot.poe(c.pot);
          pas.poe(c.pas);
          P.vibra('tique');
          marca();
          mudou(false);
        } }, a.nome),
      ),
      el('button', { type: 'button', class: 'guarda', onclick: () => salvaAjuste(c, volta) }, 'Salvar este'),
    );
    marca();
    return [fichas, vel, pot, P.linha('Passadas', 'Quantas vezes o laser repete', pas)];
  }
  function salvaAjuste(c, volta, nome = '', extra) {
    let n = nome;
    const b = el('button', { type: 'button', class: 'forte', disabled: !n, onclick: () => {
      E.ajustes.push({ id: K.novoId(), nome: n.trim(), pot: c.pot, vel: c.vel, pas: c.pas });
      guarda();
      P.vibra('forte');
      extra && extra.faz();
      volta ? volta() : P.folha.fecha();
      P.aviso(`${n.trim()} salvo nas suas forças.`);
    } }, 'Salvar');
    const cx = campo('Nome', n, (v) => ((n = v), (b.disabled = !v.trim())), { dica: 'Alumínio azul, aço, couro…', maiuscula: true });
    const baixo = extra || (volta && noPalco(tela));
    P.folha.abre({ titulo: extra?.titulo || 'Salvar força', volta, cobre: !baixo, abaixoDe: baixo ? abaixo : null, fechou: extra?.fechou, corpo: [el('p', { class: 'resumo' }, el('b', {}, c.vel), ' velocidade', el('b', {}, c.pot), ' potência', el('b', {}, c.pas), c.pas > 1 ? ' passadas' : ' passada'), cx, extra?.corpo], pe: b });
  }

  /* ---- as pessoas de um cartao da empresa ---- */
  function abreFicha() {
    const caixa = el('div');
    const pessoas = () => {
      const p = A.pessoas[A.ativa],
        troca = () => (P.vibra('tique'), guarda(), repinta('f'), pessoas()),
        c = (k, r, o) => campo(r, p[k], (v) => ((p[k] = v), guarda(), repinta('f'), k === 'nome' && (ficha.textContent = v || 'Sem nome')), o);
      let ficha;
      caixa.replaceChildren(
        el(
          'div',
          { class: 'fichas' },
          A.pessoas.map((q, i) => {
            const b = el('button', { type: 'button', 'aria-pressed': String(i === A.ativa), onclick: () => ((A.ativa = i), troca()) }, q.nome || 'Sem nome');
            if (i === A.ativa) ficha = b;
            return b;
          }),
          el('button', { type: 'button', onclick: () => (A.pessoas.push({ nome: '', tel: '', email: '' }), (A.ativa = A.pessoas.length - 1), troca()) }, '+ Pessoa'),
        ),
        c('nome', 'Nome no cartão', { maiuscula: true, dica: 'Nome e sobrenome' }),
        c('tel', 'Telefone', { modo: 'tel', dica: '32 99999 9999' }),
        c('email', 'E-mail', { modo: 'email', dica: 'nome@empresa.com' }),
        ...(A.pessoas.length > 1 ? [el('button', { type: 'button', class: 'perigo fio', onclick: () => (A.pessoas.splice(A.ativa, 1), (A.ativa = 0), troca()) }, 'Excluir esta pessoa')] : []),
      );
    };
    pessoas();
    if (face !== 'f') vira('f');
    P.folha.abre({ titulo: 'Pessoas', cobre: false, abaixoDe: abaixo, corpo: caixa, fechou: () => (desenhaTopo(), desenhaCartao()) });
  }
  function mudaChapa(volta) {
    let antes = { ...A.chapa };
    abreChapa(A.chapa, () => {
      K.reparte(A, antes, A.chapa);
      if (A.monta && K.medida(antes) + (antes.h > antes.w) !== K.medida(A.chapa) + (A.chapa.h > A.chapa.w)) MT.aplica(A, forca(), true);
      antes = { ...A.chapa };
      cena.chapa(A.chapa);
      acerta();
      guarda();
      repinta('f');
      repinta('v');
    }, volta, K.MODELOS[A.modelo]?.fixo, desenhaCartao);
  }
  /* chapa: cor e medidas. serve para um cartao e para as amostras */
  function abreChapa(ch, mudou, volta, fixa, fechou) {
    const nums = el('div');
    const cores = P.trocas(
      'Cor da chapa',
      Object.entries(Cena.CORES).map(([v, c]) => ({
        v,
        nome: c.nome,
        pinta: (cv, lado) => {
          const k = Math.min(3, devicePixelRatio || 1),
            im = tiraFoto({ w: 30, h: 30, r: 0.1, cor: v }, null, Math.round(lado * k * 1.3));
          cv.width = cv.height = Math.round(lado * k);
          cv.getContext('2d').drawImage(im, -im.width * 0.12, -im.height * 0.12);
        },
      })),
      ch.cor,
      (v) => ((ch.cor = v), mudou()),
      64,
      { todas: true },
    );
    const n = (k, nome, dica, max) => P.linha(nome, dica, P.passo({ nome, valor: ch[k], min: k === 'r' ? 0 : 15, max, passo: k === 'r' ? 0.2 : 1, casas: 1, muda: (v) => ((ch[k] = v), marca(), mudou()) }));
    const desenha = () => nums.replaceChildren(n('w', 'Largura', 'Em mm', K.LIMITE.w), n('h', 'Altura', 'Em mm', K.LIMITE.h), n('r', 'Canto', 'Raio, em mm', 60));
    const fichas = el('div', { class: 'fichas rola', style: 'margin-top:18px' }),
      marca = () => fichas.querySelectorAll('button').forEach((b, i) => { const t = K.TAMANHOS[i]; b.setAttribute('aria-pressed', String(t.w === ch.w && t.h === ch.h && t.r === ch.r)); });
    fichas.append(...K.TAMANHOS.map((t) => el('button', { type: 'button', onclick: () => (Object.assign(ch, { w: t.w, h: t.h, r: t.r }), P.vibra('tique'), marca(), desenha(), mudou()) }, t.nome)));
    marca();
    desenha();
    const noAlto = noPalco(tela);
    P.folha.abre({ titulo: 'Chapa', cobre: !noAlto, abaixoDe: noAlto ? abaixo : null, volta, fechou: (outra) => !outra && fechou && fechou(), corpo: [cores, el('p', { class: 'nota', style: 'margin-top:10px' }, 'A cor é só para ver na tela.'), !fixa && fichas, !fixa && nums] });
  }

  /* ---- conectar ---- */
  const ligacao = (depois) => {
    const s = el('div', { class: 'ligacao' });
    const desenha = () => {
      const lig = M.e === 'procurando' || M.e === 'ligando';
      s.dataset.e = M.e;
      s.replaceChildren(
        el('div', { class: 'estado' }, el('i'), el('b', {}, M.e === 'ligada' ? 'DJ6 conectada' : lig ? (M.e === 'ligando' ? 'Conectando' : 'Procurando a DJ6') : M.motivo ? 'Não conectou' : 'DJ6 desconectada')),
        el('p', { class: 'nota' }, M.e === 'ligada' ? M.nome : lig ? 'Pode levar meio minuto. A ligação é automática.' : M.motivo || 'Ligue a chave da máquina e feche o Engraver.'),
        ...(M.e === 'desligada' && M.lista.length ? [el('p', { class: 'nota sep' }, 'A sua máquina tem um destes nomes?'), ...M.lista.map((a) => el('button', { type: 'button', class: 'aparelho', onclick: () => chama('liga', { mac: a.mac, nome: a.nome }) }, a.nome, el('em', {}, 'É esta')))] : []),
        ...(M.e === 'desligada' && M.motivo
          ? [el('div', { class: 'botoes' }, ini.engraver && el('button', { type: 'button', class: 'leve', onclick: () => chama('engraver') }, 'Fechar o Engraver'), el('button', { type: 'button', class: 'leve', onclick: copiaRelatorio }, 'Copiar relatório'))]
          : []),
      );
      depois && depois();
    };
    desenha();
    s.desenha = desenha;
    return s;
  };
  function abreLigacao() {
    const b = el('button', { type: 'button', class: 'forte', onclick: () => (M.e === 'ligada' ? P.folha.fecha() : liga()) });
    const l = ligacao(() => {
      b.disabled = M.e === 'procurando' || M.e === 'ligando';
      b.textContent = M.e === 'ligada' ? 'Pronto' : b.disabled ? 'Aguarde' : M.motivo ? 'Tentar de novo' : 'Conectar';
    });
    ouvem.add(l.desenha);
    P.folha.abre({ titulo: 'Máquina', corpo: l, pe: b, fechou: () => ouvem.delete(l.desenha) });
    if (M.e === 'desligada') liga();
  }

  /* ---- confirmar: nada liga o laser antes desta folha ---- */
  /* chTempo: a chapa para a conta do tempo; null quando o desenho ja vem virado */
  function confirma({ titulo, itens, corpo: extra, faz, ch, chTempo = ch, luz, trabalhos }) {
    const pe = el('div', { class: 'pe' }),
      est = el('div'),
      prazo = el('div', { class: 'prazo' }),
      nota = el('p', { class: 'nota seguranca' });
    let b;
    const mostraPrazo = (t) => {
      prazo.hidden = !t.length || ocupadaG();
      if (prazo.hidden) return;
      const ms = totalDe(t, chTempo);
      prazo.replaceChildren(el('span', {}, ms < 59500 ? 'Leva ' : 'Leva cerca de ', el('b', {}, Tempo.curto(ms))), el('span', {}, `termina ${Tempo.porVolta(Date.now() + ms)}`));
    };
    const atualiza = () => {
      const t = trabalhos();
      mostraPrazo(t);
      if (ocupadaG()) {
        est.replaceChildren();
        nota.textContent = 'Só dá para começar outra quando a gravação em andamento terminar.';
        pe.replaceChildren(el('button', { type: 'button', class: 'forte', style: 'flex:1', onclick: () => (P.folha.fecha(), mostraG()) }, 'Ver a gravação'));
      } else if (M.e === 'ligada') {
        nota.textContent = (P.confirmaCom === 'tocar' ? 'O laser liga ao tocar em Gravar agora.' : 'O laser só liga depois de segurar o botão.') + ' Óculos no rosto, chapa sem película.';
        if (!b) {
          b = P.segura('Segure para gravar', () => {
            const q = trabalhos();
            P.folha.fecha();
            faz(q);
          });
        }
        b.disabled = !t.length;
        const onde = luz && (luz.so || (E.maq.onde === 'percurso' && !sabe().percorre ? 'desenho' : E.maq.onde)),
          faz2 = (q) => (q === 'chapa' ? [0, 0, ...K.lugar(ch).lim] : q === 'percurso' ? { pontos: L.silhueta(luz.rs()) } : luz.r ? luz.r() : retDe(luz.rs()));
        const mostra = (q) => {
          const r = faz2(q);
          r && acende(q, ch, r);
        };
        pe.replaceChildren(...[luz && el('button', { type: 'button', class: 'leve icone', 'aria-pressed': String(M.luz === onde), 'aria-label': 'Mostrar com luz onde vai gravar', onclick: () => mostra(onde), html: P.icone.luz }), b].filter(Boolean));
        est.replaceChildren(...linhasEnergia(abre));
        if (luz && !luz.so)
          est.append(
            P.linha('Luz de posição', '', P.opcoes('Luz de posição', [['chapa', 'Chapa', 'O lugar da chapa'], ['desenho', 'Desenho', 'Em volta do que vai gravar'], ...(sabe().percorre ? [['percurso', P.icone.percurso, 'Andando pelo desenho']] : [])], onde, (v) => {
              const acesa = M.luz;
              E.maq.onde = v;
              guarda();
              acesa ? (acende(acesa), mostra(v)) : atualiza();
            })),
          );
      } else {
        const l = ligacao();
        est.replaceChildren(l);
        nota.textContent = '';
        const lig = M.e !== 'desligada';
        pe.replaceChildren(el('button', { type: 'button', class: 'forte', disabled: lig, onclick: liga }, lig ? 'Aguarde' : M.motivo ? 'Tentar de novo' : 'Conectar a máquina'));
      }
      pe.querySelectorAll('.forte').forEach((x) => (x.style.flex = 1));
    };
    atualiza();
    const dentro = [prazo, itens && itens(atualiza), extra, est, nota];
    let gira;
    /* o mesmo conteudo de novo: e para ca que se volta depois de preparar o celular */
    function abre() {
      atualiza();
      ouvem.add(atualiza);
      gira = setInterval(() => mostraPrazo(trabalhos()), 20000); // a hora de terminar anda com o relogio
      P.folha.abre({ titulo, cobre: false, abaixoDe: tela === 'maquina' ? null : abaixo, classe: 'confirma', corpo: dentro, pe, fechou: () => { clearInterval(gira); ouvem.delete(atualiza); if (M.luz && M.luz !== 'chapa') acende(M.luz); } });
      P.folha.mede();
    }
    abre();
  }
  function abreGravar(ids) {
    const f = face,
      ps = R[f].filter((q) => q.r && (!ids || ids.includes(q.p.id))),
      tudo = R[f].filter((q) => q.r).length,
      quais = new Set(ps.map((q) => q.p.id));
    if (!ps.length) return P.aviso('Não há nada para gravar nesta face. Toque em Adicionar.');
    const cortadas = A[f].filter((c) => !c.some && !c.vaza && c.tipo !== 'padrao' && K.corta(A, c)),
      vazios = A.monta && MT.vazio(A.monta) && A[f].some((c) => c.papel === 'nome');
    const k = A,
      m = !ids && meio && !meio.vivo && meio.volta.o.cartao === k.id && meio.volta.o.face === f ? meio : null,
      marcadas = () => ps.filter((q) => quais.has(q.p.id)).map((q) => q.r);
    let segue = !!m,
      onde;
    const lista1 = el('div'),
      todas = m && montaMeio(m),
      resto = () => restoDe({ ...m, feito: onde ?? m.feito }, todas);
    const partes = (atualiza) => {
      if (!segue) return listaDe(atualiza).filter(Boolean).flat();
      const n = el('p', { class: 'nota', style: 'margin-top:14px' }, falaResto(resto()));
      return [n, ondeSegue({ feito: onde ?? m.feito }, (v) => ((onde = v), (n.textContent = falaResto(resto())), atualiza()))];
    };
    confirma({
      titulo: 'Gravar ' + nomeFace(f) + '?',
      ch: k.chapa,
      luz: { rs: () => (segue ? resto().map(sobra) : marcadas()) },
      trabalhos: () => (segue ? resto() : monta(f, [...quais])),
      itens: (atualiza) => [
        m && P.seg('De onde gravar', [['segue', `Continuar em ${pct(quantoMeio(m))}%`], ['zero', 'Do começo']], 'segue', (v) => ((segue = v === 'segue'), lista1.replaceChildren(...partes(atualiza)), atualiza(), P.folha.mede())),
        (lista1.append(...partes(atualiza)), lista1),
      ],
      faz: (t) => (segue ? continuaMeio(m, null, onde) : comeca(t, { face: f, titulo: nomeFace(f), cartao: k.id, inteira: quais.size === tudo })),
    });
    function listaDe(atualiza) {
      return [
        vazios && el('p', { class: 'nota alerta', style: 'margin:0 0 8px' }, 'O cartão ainda está com o nome de exemplo. Preencha os dados em Montar.'),
        ps.map(({ p }) => {
          const c = p.c,
            b = el('button', { type: 'button', class: 'marca-ok', role: 'checkbox', 'aria-checked': 'true' }, el('i', { html: P.icone.certo }), el('span', {}, nomeParte(p)), el('small', {}, `vel. ${c.vel} · pot. ${c.pot}${c.pas > 1 ? ' · ' + c.pas + '×' : ''}${c.linha ? ' · linha' : ''}`));
          b.addEventListener('click', () => {
            quais.has(p.id) ? quais.delete(p.id) : quais.add(p.id);
            b.setAttribute('aria-checked', String(quais.has(p.id)));
            P.vibra('tique');
            atualiza();
          });
          return b;
        }),
        cortadas.length > 0 && el('p', { class: 'nota alerta' }, `${lista(cortadas.map((c) => c.nome))}: passa do que o laser alcança e sai cortado.`),
      ];
    }
  }

  /* ---- gravando ---- */
  const G = { vivo: false, tela: false, t: [], i: 0, a: null, fim: null, ini: 0 };
  const ocupadaG = () => G.vivo && !G.fim; // ha gravacao andando
  const pedirAvisos = () => {
    if (energia.avisos || E.pref.pediuAvisos || !E.pref.avisar) return;
    E.pref.pediuAvisos = true;
    guarda(true);
    chama('avisos');
  };
  function comeca(t0, o) {
    if (ocupadaG()) return P.aviso('Já há uma gravação em andamento.', { acao: 'Ver', faz: mostraG });
    const ch = o.chapa || A?.chapa || K.CHAPA,
      desc = o.contorno ? 0 : E.maq.descanso,
      t = [],
      partes = [];
    // cada passada e uma volta: assim se sabe em qual delas parou, e da para descansar entre elas
    for (const q of t0) {
      const p = envia({ ...q, c: { ...q.c, pas: 1 } }, ch, o.cru);
      if (!p) return P.aviso('O desenho sai da área do laser. Veja a Mesa e o Ajuste fino, em Máquina.');
      // para o andamento total e o tempo que falta: a parte como vai para a maquina, ja virada
      const g = Tempo.parte(E.tempos, { w: p.w, h: p.h, n: p.n, t: p.t, vel: q.c.vel, pontos: p.linha ? p.queima : 0 });
      p.ida = Tempo.IDA;
      p.envio = Math.round(g.envio);
      p.peso = Math.round(g.envio + g.laser);
      for (let i = 1; i <= q.c.pas; i++) {
        t.push(q.c.pas > 1 ? { ...q, c: { ...q.c, pas: 1 }, volta: i, voltas: q.c.pas } : q);
        partes.push(i > 1 ? { ...p, envio: 0, peso: Math.round(g.laser) } : p); // a repetida ja esta na memoria
      }
    }
    if (!partes.length) return;
    clearTimeout(descarte);
    meio = null;
    // lin: como cada parte vai para a maquina (largura, linhas, linhas com algo, trechos), para o tempo que falta depois
    const ts = t.map((q, i) => ({ ids: q.ids, partes: q.partes, nome: q.nome, c: q.c, linha: q.linha, volta: q.volta, voltas: q.voltas, cx: [q.r.x, q.r.y, q.r.w, q.r.h], np: pontosDe(q), lin: [partes[i].w, partes[i].h, partes[i].n, partes[i].t] }));
    chama('grava', { titulo: o.titulo, partes, acesa: E.pref.acesa, avisa: E.pref.avisar, descanso: desc * 1000, volta: { o, ts } });
    acompanha(t, o);
    pedirAvisos();
  }
  /* as partes de um trabalho guardado: a forma vem do cartao, se ele ainda for o mesmo; o lugar, do que foi gravado */
  const montaMeio = (m, acha) => {
    const { o, ts } = m.volta,
      doCartao = (q) => {
        const l = (R[o.face] || []).filter((x) => x.r && q.ids.includes(x.n)).map((x) => x.r);
        return l.length ? l.reduce(T.une) : null;
      };
    return ts.map((q) => {
      const r = (acha || doCartao)(q),
        [x, y, w, h] = q.cx;
      return { ...q, r: r && r.x === x && r.y === y && r.w === w && r.h === h ? r : { x, y, w, h } };
    });
  };
  const restoDe = (m, t) => (m.feito > 0.999 ? t.slice(m.parte + 1) : t.slice(m.parte).map((q, i) => (i || !m.feito ? q : { ...q, de: m.feito })));
  /* o pedaco de uma parte que ainda falta, para a luz mostrar. Na chapa em pe, que entra deitada, falta o lado esquerdo */
  const sobra = (q) => {
    const r = q.r;
    if (!q.de || q.linha || !r.m) return r;
    const d = K.lugar(cena.ch).deita,
      j = Math.floor((d ? r.w : r.h) * q.de),
      w = d ? r.w - j : r.w,
      h = d ? r.h : r.h - j,
      y = d ? 0 : j,
      m = new Uint8Array(w * h);
    for (let k = 0; k < h; k++) m.set(r.m.subarray((y + k) * r.w, (y + k) * r.w + w), k * w);
    return { ...r, y: r.y + y, w, h, m };
  };
  /* de onde seguir: o que o aplicativo guardou, ou o que a pessoa ve na chapa */
  const ondeSegue = (m, mudou) => P.linha('Continuar em', 'Em %. Olhe a chapa e corrija, se precisar', P.passo({ nome: 'Continuar em, por cento', valor: pct(m.feito), min: 0, max: 100, muda: (v) => mudou(v / 100) }));
  const falaResto = (r) => (r.length ? `${r[0].nome}${r[0].voltas ? `, ${r[0].volta}ª passada` : ''}${r[0].de > 0.005 ? `, a partir de ${pct(r[0].de)}%` : ''}${r.length > 1 ? `, e ${r.length > 2 ? `mais ${r.length - 1} partes` : 'mais uma parte'}` : ''}. Só dá certo se a chapa não saiu do lugar.` : 'Falta só conferir.');
  const continuaMeio = (m, t, feito) => {
    clearTimeout(descarte);
    if (!chama('retoma', feito === undefined ? {} : { feito })) return P.aviso('O progresso guardado se perdeu. Grave de novo a parte que faltou.');
    meio = null;
    acompanha(t || montaMeio(m), m.volta.o, feito === undefined ? m : feito > 0.999 ? { parte: m.parte + 1, feito: 0 } : { ...m, feito });
  };
  /* abre a tela de um trabalho em andamento ou que ficou no meio. fim: por que parou */
  async function voltaMeio(m, fim) {
    const { o } = m.volta,
      k = E.cartoes.find((q) => q.id === o.cartao);
    let acha;
    if (o.amostras) {
      visto = o.teste;
      vaiPara('amostras');
      visto = null;
      const tr = T.trabalhos(o.teste);
      acha = (q) => tr.find((x) => x.ids[0] === q.ids[0])?.r;
    } else if (!o.contorno) {
      if (!k) return chama('descarta'), (meio = null), tela === 'casa' && desenhaCasa(true);
      if (A !== k || tela !== 'cartao') await abreCartao(k);
      if (!R.v.length) pinta('v');
      await quadro();
    }
    acompanha(montaMeio(m, acha), o, m);
    if (fim) acabouG({ inteiro: false, porque: fim, velho: true });
  }
  function acompanha(t, o, onde) {
    const i0 = Math.min(onde?.parte || 0, t.length - 1);
    edita(null);
    if (tela === 'amostras') saiAmostras();
    Object.assign(G, { vivo: true, t, i: i0, a: { fase: 'preparando', progresso: 0, feito: onde?.feito || 0, total: 0, falta: -1, ms: 0, parte: i0 }, fim: null, o, parando: false, soma: 0, tempos: [], aberto: false });
    M.luz = '';
    entraG();
  }
  /* mostra a tela da gravacao; o cartao dela ja esta aberto */
  function entraG() {
    G.tela = true;
    const o = G.o;
    corpo.classList.add('gravando');
    $$('main>section').forEach((s) => (s.hidden = s.id !== 't-gravando'));
    const semChapa = o.contorno || (o.face && !E.cartoes.some((k) => k.id === o.cartao));
    $('#palco').hidden = !!semChapa;
    if (o.face && cena.verso !== (o.face === 'v')) cena.vira(o.face === 'v');
    cena.sel = -1;
    cena.olha();
    cena.preso = true;
    cena.est.fill(255);
    if (o.face) for (const q of R[o.face]) cena.est[q.n] = 0;
    else cena.est.fill(0);
    for (const q of G.t) for (const n of q.ids) cena.est[n] = 0;
    chama('vendo', { sim: true });
    desenhaTopo();
    montaG();
    desenhaAcao();
    desenhaFaixaG();
    cena.assentada = null;
    requestAnimationFrame(acerta);
    if (G.fim) desenhaFim();
  }
  /* volta a usar o aplicativo com a gravacao correndo atras */
  function minimizaG() {
    if (!G.tela) return;
    G.tela = false;
    corpo.classList.remove('gravando');
    cena.preso = false;
    cena.varre = -9;
    cena.est.fill(255);
    chama('vendo', { sim: false });
    cena.assentada = null;
    vaiPara(tela);
    if (tela === 'cartao') repinta('f'), repinta('v');
    desenhaFaixaG();
  }
  async function mostraG() {
    if (!G.vivo || G.tela) return;
    P.folha.fecha();
    const o = G.o;
    if (o.face) {
      const k = E.cartoes.find((q) => q.id === o.cartao);
      if (k && (A !== k || tela !== 'cartao')) {
        if (tela === 'cartao' && sujo()) return perguntaSair(mostraG);
        await abreCartao(k);
        if (!R.v.length) pinta('v');
        await quadro();
      }
    } else if (o.amostras) {
      if (tela === 'cartao' && sujo()) return perguntaSair(mostraG);
      visto = o.teste;
      vaiPara('amostras');
      visto = null;
    }
    if (G.vivo && !G.tela) entraG();
  }
  /* quanto do trabalho inteiro ainda falta, em ms: a conta do motor, que a notificacao tambem mostra.
     Antes do primeiro aviso dele, a do aplicativo */
  const faltaG = () => {
    const a = G.a;
    if (a.resta >= 0) return a.resta;
    const t = G.t.slice(G.i);
    if (t.length && a.feito) t[0] = { ...t[0], de: a.feito };
    return totalDe(t, G.o.contorno ? null : cena.ch);
  };
  const maiuscula = (s) => s[0].toUpperCase() + s.slice(1);
  /* a faixa no alto, enquanto a pessoa esta em outra parte do aplicativo */
  function desenhaFaixaG() {
    const b = $('#andamento'),
      mostra = G.vivo && !G.tela;
    if (b.hidden === mostra) {
      b.hidden = !mostra;
      corpo.classList.toggle('com-andamento', mostra);
      if (!$('#palco').hidden) requestAnimationFrame(acerta);
    }
    if (!mostra) return;
    const f = G.fim,
      a = G.a,
      t = G.t[G.i],
      total = pct(a.total),
      falta = f ? 0 : faltaG(),
      nome = G.o.amostras ? 'amostras' : G.o.contorno ? 'contorno' : G.o.titulo.toLowerCase(),
      titulo = f ? (f.inteiro ? 'Gravação pronta' : 'A gravação parou') : a.fase === 'pausada' ? 'Gravação pausada' : a.fase === 'reconectando' ? 'Reconectando' : 'Gravando ' + nome,
      // o tempo primeiro: o fim da linha pode ser cortado
      detalhe = f ? 'Toque para ver' : `${maiuscula(Tempo.falta(falta))} ${Tempo.curto(falta)} · ${G.t.length > 1 ? `parte ${G.i + 1} de ${G.t.length}: ${t?.nome || ''}` : t?.nome || ''}`;
    b.dataset.e = f ? (f.inteiro ? 'pronta' : 'parou') : 'gravando';
    b.style.setProperty('--p', f && f.inteiro ? 1 : total / 100);
    b.replaceChildren(
      el('b', f ? { html: f.inteiro ? P.icone.certo : P.icone.info } : {}, f ? '' : total + '%'),
      el('span', {}, titulo, el('small', {}, detalhe)),
      el('u', { html: P.icone.vai }),
      el('i'),
    );
  }
  let gUI = null;
  function montaG() {
    const s = $('#t-gravando'),
      t = G.t[G.i];
    gUI = {
      nota: el('p', { class: 'nota g-nota' }),
      rotulo: el('small', { class: 'g-rotulo' }),
      nome: el('h2'),
      de: el('span'),
      num: el('b'),
      tempo: el('span', { class: 'g-decorrido' }),
      falta: el('p', { class: 'g-falta' }),
      fim: el('p', { class: 'g-fim' }),
      barras: el('div', { class: 'g-barras' }, G.t.length > 14 ? el('i') : G.t.map(() => el('i'))),
      vel: P.regua({ nome: 'Velocidade', dica: 'Menor marca mais', valor: t.c.vel, viva: true, muda: () => {}, fim: (v) => ajusta('vel', v) }),
      pot: P.passo({ nome: 'Potência', valor: t.c.pot, min: 1, max: 100, muda: (v) => ajusta('pot', v) }),
    };
    s.replaceChildren(el('div', { class: 'g-num' }, el('div', {}, gUI.num, gUI.rotulo), gUI.tempo), gUI.barras, el('div', { class: 'g-prazo' }, gUI.falta, gUI.fim), el('div', { class: 'g-topo' }, gUI.nome, gUI.de), gUI.nota, ...(G.o.face ? [gUI.vel, P.linha('Potência', '', gUI.pot)] : []));
    s.scrollTop = 0;
    andouG();
  }
  let ta;
  const ajusta = (k, v) => {
    const t = G.t[G.i];
    if (!G.vivo || !t || G.fim) return;
    t.c = { ...t.c, [k]: v };
    t.mexido = true;
    clearTimeout(ta);
    ta = setTimeout(() => {
      const g = Tempo.parte(E.tempos, { ...medidas(t.r, G.o.contorno ? null : cena.ch), vel: t.c.vel, pontos: pontosDe(t) });
      chama('ajusta', { pot: t.c.pot, vel: t.c.vel, laser: Math.round(g.laser) });
    }, 200);
  };
  const FASES = { preparando: 'Preparando', enviando: 'Enviando', gravando: '', pausada: 'Pausada', descansando: 'Esfriando', reconectando: 'Reconectando', parando: 'Parando' };
  function andouG() {
    if (!gUI || G.fim) return;
    const a = G.a,
      t = G.t[G.i],
      gr = a.fase === 'gravando' || a.fase === 'pausada',
      pr = pct(a.feito), // o que ja esta no metal continua la quando a conexao cai
      caiu = a.fase === 'reconectando';
    const frio = a.fase === 'descansando';
    const varias = G.t.length > 1;
    gUI.nome.textContent = t.nome + (t.voltas ? `, ${t.volta}ª de ${t.voltas}` : '');
    // o numero grande e do trabalho inteiro; o da parte vem ao lado do nome dela
    gUI.de.textContent = a.fase === 'enviando' ? `Enviando ${a.progresso}%` : FASES[a.fase] || (varias ? `Parte ${G.i + 1} de ${G.t.length} · ${pr}%` : '');
    gUI.rotulo.textContent = varias && !frio ? 'do trabalho todo' : '';
    const porque = caiu ? 'O progresso está guardado. ' + (gUI.motivo || 'Assim que a máquina responder, a gravação segue da mesma linha. Deixe o celular perto dela.') : '';
    if (gUI.nota.textContent !== porque) gUI.nota.textContent = porque;
    gUI.nota.hidden = !caiu;
    const muitas = G.t.length > 14,
      total = pct(a.total);
    if (frio) gUI.num.replaceChildren(String(Math.ceil(a.ms / 1000)), el('small', {}, 's'));
    else gUI.num.replaceChildren(String(total), el('small', {}, '%'));
    gUI.tempo.replaceChildren(relogio(G.soma + (frio ? 0 : a.ms || 0)), el('small', {}, 'decorrido'));
    poePrazo(faltaG());
    if (muitas) gUI.barras.firstChild.style.setProperty('--p', total / 100);
    else gUI.barras.childNodes.forEach((b, i) => b.style.setProperty('--p', i < G.i ? 1 : i === G.i ? pr / 100 : 0));
    noMetal(G.i, pr / 100, gr || pr > 0);
    cena.pede();
  }
  /* o tempo que falta, por extenso, e a hora de terminar; parado, diz por que a conta nao anda */
  const PARADO = { pausada: 'Pausada: a contagem para até você continuar', reconectando: 'Sem conexão: contagem parada até a máquina responder', parando: 'Parando a máquina' };
  const poePrazo = (ms) => {
    const parado = PARADO[G.a.fase],
      alvo = Date.now() + ms;
    // a hora so muda quando a diferenca passa de 45 s, para nao ficar piscando entre dois minutos
    if (parado || !gUI.hora || Math.abs(alvo - gUI.hora) > 45000) gUI.hora = parado ? 0 : alvo;
    gUI.falta.replaceChildren(`${maiuscula(Tempo.falta(ms))} ${ms < 59500 ? '' : 'aproximadamente '}`, el('b', {}, Tempo.longo(ms)));
    gUI.fim.textContent = parado || `Termina ${Tempo.porVolta(gUI.hora)}`;
  };
  /* na chapa da tela: o que ja esta gravado, claro; a parte atual, ate a linha em que o laser esta */
  const noMetal = (i, v, linha) => {
    for (const q of G.t.slice(0, i)) q.ids.forEach((n) => (cena.est[n] = 255));
    const t = G.t[i];
    if (!t || G.o.contorno) return;
    t.ids.forEach((n) => (cena.est[n] = 128));
    const x0 = t.r.x * D.E,
      y0 = t.r.y * D.E,
      h = t.r.h * D.E;
    cena.caixa = [x0, y0, x0 + t.r.w * D.E, y0 + h];
    // na chapa em pe, que entra deitada, o laser anda de um lado para o outro do desenho
    if (!linha || K.lugar(cena.ch).deita) cena.varre = linha ? y0 + h * v : -9;
    else anima(y0 + h * v);
  };
  /* a linha do laser desliza entre um aviso e outro */
  let va = 0;
  const anima = (alvo) => {
    if (cena.varre < 0 || alvo < cena.varre - 0.5) cena.varre = alvo;
    cancelAnimationFrame(va);
    const anda = () => {
      const d = alvo - cena.varre;
      cena.varre += d * 0.06;
      cena.pede();
      if (Math.abs(d) > 0.01 && G.vivo && (!G.fim || !G.fim.inteiro)) va = requestAnimationFrame(anda);
    };
    anda();
  };
  function desenhaAcao() {
    const a = $('#acao');
    if (G.tela) return desenhaAcaoG(a);
    if (tela === 'cartao') return a.replaceChildren(botaoMaquina(A.chapa, () => R[face].map((q) => q.r)), el('button', { type: 'button', class: 'forte', onclick: () => abreGravar() }, 'Gravar ' + nomeFace())), desenhaSinais();
    if (tela === 'amostras') return desenhaAcaoAmostras(a);
    a.replaceChildren();
  }
  function desenhaAcaoG(a) {
    if (G.fim) {
      const outro = G.o.face === 'f' && G.fim.inteiro && A && R.v.some((q) => q.r),
        resto = !G.fim.inteiro && meio;
      return a.replaceChildren(
        ...(outro
          ? [el('button', { type: 'button', class: 'leve', onclick: () => saiG() }, 'Fechar'), el('button', { type: 'button', class: 'forte', onclick: () => saiG('v') }, 'Ir para o verso')]
          : resto
            ? [el('button', { type: 'button', class: 'leve', onclick: () => saiG() }, 'Fechar'), el('button', { type: 'button', class: 'forte', onclick: () => retoma(meio) }, meio.parte || meio.feito > 0.005 ? 'Continuar de onde parou' : 'Tentar de novo')]
            : [el('button', { type: 'button', class: 'forte', onclick: () => saiG() }, G.o.amostras && G.fim.inteiro ? 'Escolher a melhor' : 'Fechar')]),
      );
    }
    // na pagina, so um toque da pessoa liga o Bluetooth de novo (depois de recarregar, por exemplo)
    if (ini.web && M.e === 'desligada' && G.a.fase !== 'parando')
      return a.replaceChildren(el('button', { type: 'button', class: 'perigo', onclick: () => chama('para') }, 'Parar'), el('button', { type: 'button', class: 'forte', style: 'flex:1', onclick: liga }, 'Conectar a máquina'));
    if (G.a.fase === 'descansando')
      return a.replaceChildren(el('button', { type: 'button', class: 'perigo', onclick: () => chama('para') }, 'Parar'), el('button', { type: 'button', class: 'leve cheia', onclick: () => chama('continua') }, 'Continuar já'));
    if (G.a.fase === 'parando') return a.replaceChildren(el('button', { type: 'button', class: 'perigo', style: 'flex:1', disabled: true }, 'Parando'));
    if (['preparando', 'enviando', 'reconectando'].includes(G.a.fase) && !G.parando) return a.replaceChildren(el('button', { type: 'button', class: 'perigo', style: 'flex:1', onclick: () => chama('para') }, 'Parar'));
    const pausa = G.a.fase === 'pausada' || G.parando;
    if (G.parando)
      return a.replaceChildren(
        el('button', { type: 'button', class: 'perigo', style: 'flex:1', onclick: () => chama('para') }, 'Parar de vez'),
        el('button', { type: 'button', class: 'forte', onclick: () => ((G.parando = false), chama('continua'), desenhaAcao()) }, 'Continuar'),
      );
    a.replaceChildren(
      el('button', {
        type: 'button',
        class: 'perigo',
        onclick: () => {
          // para o laser na hora e so depois pergunta
          if (G.a.fase === 'gravando') {
            chama('pausa');
            G.parando = true;
            desenhaAcao();
          } else if (G.a.fase === 'pausada') {
            G.parando = true;
            desenhaAcao();
          } else chama('para');
        },
      }, 'Parar'),
      el('button', { type: 'button', class: pausa ? 'forte' : 'leve cheia', onclick: () => chama(pausa ? 'continua' : 'pausa') }, pausa ? 'Continuar' : 'Pausar'),
    );
  }
  const retoma = (m) => {
    let onde;
    const r = () => restoDe({ ...m, feito: onde ?? m.feito }, G.t),
      n = el('p', { class: 'nota' }, falaResto(r())),
      comecou = m.parte || m.feito > 0.005;
    confirma({
      titulo: comecou ? 'Continuar de onde parou?' : 'Tentar de novo?',
      ch: cena.ch,
      chTempo: G.o.contorno ? null : cena.ch,
      luz: G.o.face ? (G.t.every((q) => q.r.m) ? { rs: () => r().map(sobra) } : { so: 'chapa' }) : null,
      trabalhos: r,
      corpo: [n, comecou && ondeSegue(m, (v) => ((onde = v), (n.textContent = falaResto(r())), ouvem.forEach((f) => f())))],
      faz: () => continuaMeio(m, G.t, onde),
    });
  };
  function acabouG(r) {
    if (!G.vivo) return;
    G.fim = r;
    meio = r.inteiro ? null : chama('meio');
    if (meio && !meio.volta) meio = null;
    G.parte = r.inteiro ? G.t.length : meio?.parte ?? G.i;
    G.feito = meio?.feito ?? G.a.feito ?? 0;
    G.meio = meio;
    if (!r.velho) anotaG(r);
    cancelAnimationFrame(va);
    cena.varre = -9;
    P.vibra(r.inteiro ? 'forte' : 'erro');
    if (r.inteiro && E.pref.som) toca();
    // o que foi mexido durante a gravacao vira o ajuste da parte, no cartao dela
    let mudou = 0;
    const k = G.o.face && E.cartoes.find((q) => q.id === G.o.cartao);
    if (k)
      for (const t of G.t)
        if (t.mexido) {
          const poe = (c) => ['f', 'v'].forEach((f) => K.partes(c, f).forEach((p) => t.partes.includes(p.id) && Object.assign(p.c, { pot: t.c.pot, vel: t.c.vel })));
          poe(k);
          naBase(k.id, poe);
          mudou++;
        }
    if (mudou) P.aviso('Guardei a força que você ajustou.');
    guarda(true);
    if (G.tela) return desenhaFim();
    desenhaFaixaG(); // a faixa ja diz o que houve
    if (tela === 'casa') desenhaCasa(true);
  }
  function desenhaFim() {
    const r = G.fim,
      parte = G.parte,
      feito = G.feito,
      falta = !r.inteiro && !!G.meio,
      resto = () => totalDe(restoDe(G.meio, G.t), G.o.contorno ? null : cena.ch);
    if (falta && !G.o.contorno) noMetal(parte, feito, feito > 0.005);
    const s = $('#t-gravando'),
      nome = G.o.amostras ? 'Amostras prontas' : G.o.contorno ? (G.o.cru ? 'Riscos prontos' : 'Contorno pronto') : G.o.titulo === 'verso' ? 'Verso pronto' : G.o.titulo === 'frente' ? 'Frente pronta' : G.o.titulo + ': pronto';
    if (r.inteiro) cena.est.fill(255);
    const linhas = G.o.face
      ? [
          el('p', { class: 'nota', style: 'margin:6px 0 10px' }, r.inteiro ? 'Olhe sem tirar a chapa do lugar. Se algo ficou fraco, repita só a parte.' : falta ? `O progresso está guardado. Deixe a chapa no lugar e continue da mesma linha. ${maiuscula(Tempo.falta(resto()))} cerca de ${Tempo.curto(resto())}.` : 'O celular está sem espaço e não guardou o progresso.'),
          ...G.t.map((t, i) => {
            const nome = t.nome + (t.voltas ? `, ${t.volta}ª passada` : '');
            if (r.inteiro) return P.linha(nome, `Velocidade ${t.c.vel}${G.tempos[i] ? ' · ' + relogio(G.tempos[i]) : ''}`, t.r.m ? el('button', { type: 'button', class: 'leve curta', onclick: () => denovo(t) }, 'Repetir') : el('i'));
            const pronta = i < parte,
              aqui = i === parte && feito > 0.005;
            return el('div', { class: 'linha estado-parte', 'data-e': pronta ? 'pronta' : aqui ? 'meio' : 'falta' }, el('span', {}, nome), el('b', {}, pronta ? 'Pronta' : aqui ? `Parou em ${pct(feito)}%` : 'Falta'));
          }),
        ]
      : [el('p', { class: 'nota', style: 'margin-top:6px' }, !r.inteiro ? (falta ? `Parou em ${pct(quantoMeio(G.meio))}%. O progresso está guardado: deixe a chapa no lugar e continue.` : 'Ficou pela metade.') : G.o.cru ? 'Meça de ponta a ponta com um paquímetro e escreva em Calibrar o tamanho.' : G.o.contorno ? 'Encaixe a chapa no risco. Ele tem que sobrar igual em cima, à esquerda e embaixo.' : 'Passe um pano com álcool e olhe de perto, com luz de lado.')];
    s.replaceChildren(
      el('div', { class: 'g-topo' }, el('h2', {}, r.inteiro ? nome[0].toUpperCase() + nome.slice(1) : r.porque === 'parou' ? 'Você parou a gravação' : 'A gravação parou'), el('span', {}, r.inteiro ? relogio(G.soma) : '')),
      ...(r.inteiro || r.porque === 'parou' ? [] : [el('p', { class: 'nota', style: 'margin-top:8px' }, el('b', {}, r.porque))]),
      ...linhas,
      ...botaoDestravar(r),
      ...(r.inteiro || r.porque === 'parou' ? [] : [el('button', { type: 'button', class: 'leve', style: 'flex:none;width:100%;margin-top:16px', onclick: copiaRelatorio }, 'Copiar relatório da falha')]),
    );
    s.scrollTop = 0;
    desenhaTopo();
    desenhaAcao();
    cena.pede();
  }
  /* historico, horas de laser e o numero da proxima peca */
  const anotaG = (r) => {
    const o = G.o,
      k = E.cartoes.find((q) => q.id === o.cartao);
    E.uso.ms += G.soma + (r.inteiro ? 0 : Math.min(G.a.ms || 0, 3.6e6));
    if (r.inteiro && !o.contorno) E.uso.pecas++;
    if (!o.contorno) E.hist.push({ c: o.cartao, n: o.amostras ? 'Amostras' : `${k?.nome || 'Cartão'}, ${o.titulo.toLowerCase()}`, ok: r.inteiro, ms: G.soma, q: Date.now() });
    while (E.hist.length > 80) E.hist.shift();
    if (!r.inteiro || !o.inteira || !k) return;
    const n = k[o.face].filter((c) => c.tipo === 'texto' && /\{n\}/i.test(c.texto));
    n.forEach((c) => (c.num = (c.num ?? 1) + 1));
    naBase(k.id, (b) => b[o.face].forEach((c) => c.tipo === 'texto' && /\{n\}/i.test(c.texto) && (c.num = (c.num ?? 1) + 1)));
    if (n.length) setTimeout(() => P.aviso(`A próxima peça sai com o número ${String(n[0].num).padStart(n[0].casas ?? 3, '0')}.`), 900);
  };
  const denovo = (t) =>
    confirma({
      titulo: 'Repetir ' + t.nome.toLowerCase() + '?',
      ch: cena.ch,
      chTempo: G.o.contorno ? null : cena.ch,
      luz: { rs: () => [t.r] },
      trabalhos: () => [t],
      corpo: P.regua({ nome: 'Velocidade', dica: 'Menor marca mais', valor: t.c.vel, muda: (v) => ((t.c = { ...t.c, vel: v }), ouvem.forEach((f) => f())) }),
      faz: (q) => comeca(q.map((x) => ({ ...x, mexido: false, volta: undefined, voltas: undefined })), { ...G.o, titulo: t.nome, inteira: false }),
    });
  function saiG(para) {
    G.vivo = G.tela = false;
    chama('vendo', { sim: false });
    desenhaFaixaG();
    corpo.classList.remove('gravando');
    cena.preso = false;
    cena.varre = -9;
    cena.est.fill(255);
    if (tela === 'cartao' && A) {
      face = para || (G.o.face ?? face);
      cena.vira(face === 'v');
    }
    cena.assentada = null;
    vaiPara(tela);
    if (tela === 'cartao') repinta('f'), repinta('v');
  }
  const toca = () => {
    try {
      const a = new AudioContext(),
        g = a.createGain();
      g.connect(a.destination);
      for (const [f, t] of [[659, 0], [988, 0.16]]) {
        const o = a.createOscillator(),
          v = a.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        v.gain.setValueAtTime(0, a.currentTime + t);
        v.gain.linearRampToValueAtTime(0.18, a.currentTime + t + 0.02);
        v.gain.exponentialRampToValueAtTime(0.0008, a.currentTime + t + 0.9);
        o.connect(v).connect(g);
        o.start(a.currentTime + t);
        o.stop(a.currentTime + t + 1);
      }
      setTimeout(() => a.close(), 1600);
    } catch {}
  };

  /* ---- amostras ---- */
  let visto = null, // uma grade ja gravada, para escolher a melhor
    TR = [];
  const teste = () => visto || E.teste;
  const pintaAmostras = () => {
    const t = teste(),
      ks = E.cartoes.find((k) => k.id === t.sobre?.id);
    TR = T.trabalhos(t);
    const rs = ks ? K.face(ks, t.sobre.f).map((q) => ({ r: q.r, n: 254 })) : [];
    cena.chapa(t.chapa);
    // cada quadradinho com o seu numero, para acender um por um enquanto grava
    const cols = T.valores(t.col, t).length,
      ls = T.valores(t.lin, t).length,
      l = K.lugar(t.chapa),
      m = K.mapa(t.chapa, [...rs, ...TR.map((q) => ({ r: q.r, n: q.ids[0] }))]);
    const lado = Math.round(t.lado / D.E);
    for (let j = 0; j < ls; j++)
      for (let i = 0; i < cols; i++) {
        const [x, y] = T.lugar(t, i, j).map((v) => Math.round(v / D.E)),
          n = j * cols + i + 1;
        for (let b = y; b < y + lado; b++) for (let a = x, o = (b * l.W + x) * 2; a < x + lado; a++, o += 2) if (m[o]) m[o + 1] = n;
      }
    cena.pinta(m);
    cena.est.fill(255);
    if (ks) cena.est[254] = 60;
  };
  let pa = 0;
  const repintaAmostras = () => {
    if (pa) return;
    pa = requestAnimationFrame(() => {
      pa = 0;
      if (tela !== 'amostras' || G.tela) return;
      pintaAmostras();
      desenhaAlcas();
    });
  };
  function entraAmostras() {
    A = null;
    cena.vira(false, true);
    cena.olha(null, 0, true);
    cena.plana = !visto;
    cena.preso = !visto;
    cena.sel = -1;
    guia.hidden = !!visto;
    pintaAmostras();
    desenhaAmostras();
    requestAnimationFrame(() => (acerta(), desenhaAlcas()));
  }
  const saiAmostras = () => {
    cena.plana = cena.preso = false;
    guia.hidden = true;
    guia.replaceChildren();
  };
  /* o bloco se move com o dedo; as alcas da direita e de baixo mudam quantas colunas e linhas */
  const desenhaAlcas = () => {
    if (tela !== 'amostras' || visto || G.tela) return;
    const t = E.teste,
      b = T.bloco(t),
      [x, y] = cena.naFace(b.x, b.y),
      [u, v] = cena.naFace(b.x + b.w, b.y + b.h),
      alca = (k) => T.conta(t[k].k) || t[k].k === 'acab';
    guia.innerHTML = `<svg width="100%" height="100%"><rect class="quadro" x="${x - 7}" y="${y - 7}" width="${u - x + 14}" height="${v - y + 14}" rx="7"/></svg>${alca('col') ? `<i class="alca" data-k="col" style="left:${u + 7}px;top:${(y + v) / 2}px"></i>` : ''}${alca('lin') ? `<i class="alca baixo" data-k="lin" style="left:${(x + u) / 2}px;top:${v + 7}px"></i>` : ''}`;
  };
  (() => {
    let g = null;
    guia.addEventListener('pointerdown', (e) => {
      if (tela !== 'amostras' || visto || G.tela) return;
      e.preventDefault();
      const r = palco(),
        [x, y] = cena.onde(e.clientX - r.left, e.clientY - r.top);
      g = { k: e.target.dataset?.k, x, y, t: copia(E.teste) };
      try {
        guia.setPointerCapture(e.pointerId);
      } catch {}
    });
    guia.addEventListener('pointermove', (e) => {
      if (!g || tela !== 'amostras') return;
      const r = palco(),
        [x, y] = cena.onde(e.clientX - r.left, e.clientY - r.top),
        t = E.teste,
        o = g.t,
        u = o.lado + o.vao;
      if (!g.k) {
        t.x = o.x + x - g.x;
        t.y = o.y + y - g.y;
        T.prende(t);
      } else {
        const d = Math.round((g.k === 'col' ? x - g.x : y - g.y) / u),
          n0 = T.valores(o[g.k], o).length,
          e2 = t[g.k],
          n = Math.max(1, n0 + d),
          antes = T.valores(e2, t).length;
        if (n === antes) return;
        const c = copia(t);
        if (e2.k === 'acab') t.acabs = n <= o.acabs.length ? o.acabs.slice(0, n) : [...o.acabs, ...T.ACABS.filter((a) => !o.acabs.includes(a))].slice(0, n);
        else e2.n = Math.min(12, n);
        if (e2.k === 'pas') e2.ate = Math.min(9, e2.de + n - 1), (e2.n = e2.ate - e2.de + 1);
        if (!T.cabe(t) || t.x + T.bloco(t).w > K.lugar(t.chapa).lim[0] * D.E - 0.9 || t.y + T.bloco(t).h > K.lugar(t.chapa).lim[1] * D.E - 0.9) return void (E.teste = c);
        P.vibra('tique');
        desenhaAmostras();
      }
      repintaAmostras();
    });
    for (const k of ['pointerup', 'pointercancel'])
      guia.addEventListener(k, () => {
        if (!g || tela !== 'amostras') return;
        g = null;
        guarda();
        desenhaAmostras();
      });
  })();
  const faixa = (e, t) => {
    const v = T.valores(e, t);
    if (e.k === 'nada') return 'Uma só';
    if (e.k === 'acab') return v.length + (v.length > 1 ? ' tipos' : ' tipo');
    return v.length > 1 ? `${v[0]} a ${v[v.length - 1]}` : String(v[0]);
  };
  const mudaTeste = () => (T.prende(E.teste), guarda(), repintaAmostras(), desenhaAmostras());
  /* cada azulejo mostra, em quadradinhos, o que muda ali: do mais fraco ao mais forte */
  const tirinha = (e, t) => {
    const v = T.valores(e, t),
      f = el('span', { class: 'tirinha', 'aria-hidden': 'true' });
    if (e.k === 'acab')
      v.slice(0, 6).forEach((a) => {
        const cv = el('canvas');
        vistaTextura(cv, a, {}, 24);
        f.append(cv);
      });
    else {
      const c = { ...t.fixo },
        nota = (x) => ((e.k === 'nada' ? 0 : 1), Math.log((({ ...c, [e.k]: x ?? c[e.k] }).pot * ({ ...c, [e.k]: x ?? c[e.k] }).pas) / ({ ...c, [e.k]: x ?? c[e.k] }).vel)),
        ns = v.map(nota),
        a = Math.min(...ns),
        b = Math.max(...ns);
      ns.forEach((n) => f.append(el('i', { style: `opacity:${b > a ? (0.16 + (0.84 * (n - a)) / (b - a)).toFixed(2) : 0.8}` })));
    }
    return f;
  };
  const azulejo = (rotulo, valor, sob, desenho, onclick) => el('button', { type: 'button', class: 'azulejo', onclick }, el('small', {}, rotulo), el('b', {}, valor), el('span', {}, sob || ' '), desenho);
  function desenhaAmostras() {
    const s = $('#t-amostras'),
      t = teste();
    if (visto) return s.replaceChildren(el('p', { class: 'chamada' }, 'Toque no que ficou melhor'), el('p', { class: 'nota', style: 'text-align:center' }, 'Limpe com álcool e olhe com luz de lado.'));
    const ks = E.cartoes.find((k) => k.id === t.sobre?.id),
      um = el('canvas'),
      b = T.bloco(t),
      ch = t.chapa,
      q = (e) => T.valores(e, t).length;
    vistaTextura(um, t.lin.k === 'acab' || t.col.k === 'acab' ? t.acabs[0] : t.fixo.acab, {}, 24);
    s.replaceChildren(
      el(
        'div',
        { class: 'azulejos' },
        azulejo('Colunas', T.EIXOS[t.col.k].nome, faixa(t.col, t) + (T.conta(t.col.k) && q(t.col) > 1 ? ` · ${q(t.col)}` : ''), tirinha(t.col, t), () => abreEixo('col', mudaTeste)),
        azulejo('Linhas', T.EIXOS[t.lin.k].nome, faixa(t.lin, t) + (T.conta(t.lin.k) && q(t.lin) > 1 ? ` · ${q(t.lin)}` : ''), tirinha(t.lin, t), () => abreEixo('lin', mudaTeste)),
        azulejo('Quadradinhos', mm(t.lado) + ' mm', t.col.k === 'acab' || t.lin.k === 'acab' ? 'várias texturas' : D.ACABAMENTOS[t.fixo.acab].nome, el('span', { class: 'tirinha', 'aria-hidden': 'true' }, um), () => abreQuadros(mudaTeste)),
        azulejo('Chapa', ks ? ks.nome : `${mm(ch.w)} × ${mm(ch.h)}`, ks ? nomeFace(t.sobre.f) + ' já gravada' : 'Vazia', el('span', { class: 'tirinha', 'aria-hidden': 'true', html: `<svg viewBox="0 0 ${ch.w} ${ch.h}"><rect x="1" y="1" width="${ch.w - 2}" height="${ch.h - 2}" rx="${Math.min(ch.r, ch.h / 2)}" vector-effect="non-scaling-stroke"/><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="1" class="cheio"/></svg>` }), () => abreOnde(mudaTeste)),
      ),
    );
  }
  function abreModelos() {
    const t = E.teste,
      muda = mudaTeste;
    P.folha.abre({
      titulo: 'Modelos de teste',
      cobre: false,
      abaixoDe: abaixo,
      corpo: el(
        'div',
        { class: 'modelos' },
        T.PRONTOS.map((p) => {
          const n = T.centra({ ...T.novo(), ...copia(p), chapa: { ...K.CHAPA } }),
            cv = el('canvas');
          miniatura(cv, n, 150);
          return el('button', { type: 'button', onclick: () => {
            P.vibra('tique');
            Object.assign(t, copia({ col: p.col, lin: p.lin, acabs: p.acabs, lado: p.lado, numeros: true }));
            T.centra(t);
            P.folha.fecha();
            muda();
          } }, cv, el('span', {}, p.nome));
        }),
      ),
    });
  }
  const miniatura = (cv, t, largura) => {
    const m = K.mapa(t.chapa, T.trabalhos(t).map((q) => ({ r: q.r, n: 1 }))),
      k = Math.min(3, devicePixelRatio || 1),
      c = tiraFoto(t.chapa, m, Math.round(largura * k));
    cv.width = c.width;
    cv.height = c.height;
    cv.style.cssText = `width:${largura}px;border-radius:${((largura * Math.min(t.chapa.r, t.chapa.w / 2)) / t.chapa.w).toFixed(1)}px`;
    cv.getContext('2d').drawImage(c, 0, 0);
  };
  function abreEixo(qual, muda) {
    const t = E.teste,
      e = t[qual],
      outro = t[qual === 'col' ? 'lin' : 'col'],
      extra = el('div');
    const desenha = () => {
      const x = T.EIXOS[e.k];
      if (e.k === 'acab')
        return extra.replaceChildren(
          el(
            'div',
            { class: 'trocas varias' },
            T.ACABS.map((a) => {
              const cv = el('canvas', { style: 'width:72px;height:72px' }),
                b = el('button', { type: 'button', class: 'troca', role: 'checkbox', 'aria-checked': String(t.acabs.includes(a)), style: 'width:72px' }, cv, el('span', {}, D.ACABAMENTOS[a].nome));
              vistaTextura(cv, a, {}, 72);
              b.addEventListener('click', () => {
                const tem = t.acabs.includes(a);
                if (tem && t.acabs.length === 1) return P.aviso('Deixe pelo menos uma textura.');
                t.acabs = T.ACABS.filter((q) => (q === a ? !tem : t.acabs.includes(q)));
                b.setAttribute('aria-checked', String(!tem));
                P.vibra('tique');
                muda();
              });
              return b;
            }),
          ),
        );
      if (e.k === 'nada') return extra.replaceChildren(el('p', { class: 'nota', style: 'margin-top:14px' }, 'Uma ' + (qual === 'col' ? 'coluna' : 'linha') + ' só.'));
      extra.replaceChildren(
        P.regua({ nome: qual === 'col' ? 'Da primeira coluna' : 'Da primeira linha', valor: e.de, min: x.min, max: x.max, muda: (v) => ((e.de = v), muda()) }),
        P.regua({ nome: qual === 'col' ? 'Até a última coluna' : 'Até a última linha', valor: e.ate, min: x.min, max: x.max, muda: (v) => ((e.ate = v), muda()) }),
        P.linha('Quantas', '', P.passo({ nome: 'Quantas', valor: e.n, min: 1, max: 12, muda: (v) => ((e.n = v), muda()) })),
      );
    };
    const op = ['vel', 'pot', 'pas', 'acab', 'nada'].filter((k) => k !== outro.k || k === 'nada');
    desenha();
    P.folha.abre({
      titulo: qual === 'col' ? 'O que muda nas colunas' : 'O que muda nas linhas',
      cobre: false,
      abaixoDe: abaixo,
      corpo: [
        el('div', { class: 'fichas rola' }, op.map((k) => el('button', { type: 'button', 'aria-pressed': String(k === e.k), onclick: (ev) => {
          e.k = k;
          if (k === 'pas') Object.assign(e, { de: 1, ate: 4, n: 4 });
          else if (T.conta(k) && e.ate < 10) Object.assign(e, { de: 90, ate: 20, n: 6 });
          ev.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === ev.currentTarget)));
          P.vibra('tique');
          desenha();
          muda();
        } }, T.EIXOS[k].nome))),
        extra,
      ],
    });
  }
  function abreQuadros(muda) {
    const t = E.teste,
      varia = (k) => t.col.k === k || t.lin.k === k,
      num = (k, max) => !varia(k) && P.linha(T.EIXOS[k].nome, 'A mesma em todos', P.passo({ nome: T.EIXOS[k].nome, valor: t.fixo[k], min: 1, max, muda: (v) => ((t.fixo[k] = v), muda()) }));
    P.folha.abre({
      titulo: 'Quadradinhos',
      cobre: false,
      abaixoDe: abaixo,
      corpo: [
        !varia('acab') && P.trocas('Textura', T.ACABS.map((a) => ({ v: a, nome: D.ACABAMENTOS[a].nome, pinta: (cv, l) => vistaTextura(cv, a, {}, l) })), t.fixo.acab, (v) => ((t.fixo.acab = v), muda()), 72),
        P.linha('Tamanho', 'Em mm', P.passo({ nome: 'Tamanho em milímetros', valor: t.lado, min: 2.5, max: 15, passo: 0.5, casas: 1, muda: (v) => ((t.lado = v), muda()) })),
        P.linha('Espaço', 'Entre um e outro, em mm', P.passo({ nome: 'Espaço em milímetros', valor: t.vao, min: 0.2, max: 6, passo: 0.2, casas: 1, muda: (v) => ((t.vao = v), muda()) })),
        num('vel', 100),
        num('pot', 100),
        num('pas', 9),
        P.chave('Gravar os números', 'Para lembrar depois qual é qual', t.numeros, (v) => ((t.numeros = v), muda())),
      ],
    });
  }
  function abreOnde(muda) {
    const t = E.teste;
    const usa = (k, f) => () => {
      t.sobre = k ? { id: k.id, f } : null;
      if (k) t.chapa = { ...k.chapa };
      P.vibra('tique');
      const p = k ? abreTudo(k) : Promise.resolve();
      p.then(() => {
        const ok = !k || T.acha(t, K.face(k, f));
        P.folha.fecha();
        muda();
        if (!ok) P.aviso('Não achei espaço livre. Arraste o bloco para onde der.');
      });
    };
    const marcado = (k, f) => (k ? t.sobre?.id === k.id && t.sobre.f === f : !t.sobre);
    const linha = (nome, k, f) => el('button', { type: 'button', class: 'marca-ok', role: 'radio', 'aria-checked': String(marcado(k, f)), onclick: usa(k, f) }, el('i', { class: 'bola', html: P.icone.certo }), el('span', {}, nome));
    P.folha.abre({
      titulo: 'Chapa do teste',
      cobre: false,
      abaixoDe: abaixo,
      corpo: [
        linha('Vazia', null),
        P.leva('chapa', 'Medidas e cor', `${mm(t.chapa.w)} × ${mm(t.chapa.h)}`, () => abreChapa(t.chapa, () => ((t.sobre = null), muda()), () => abreOnde(muda))),
        el('p', { class: 'nota sep' }, 'Ou use uma chapa já gravada. O teste procura um canto livre.'),
        E.cartoes.flatMap((k) => ['f', 'v'].filter((f) => K.partes(k, f).length).map((f) => linha(`${k.nome}, ${nomeFace(f)}`, k, f))),
      ],
    });
  }
  function desenhaAcaoAmostras(a) {
    if (visto) return a.replaceChildren(el('button', { type: 'button', class: 'leve cheia', onclick: () => ((visto = null), vaiPara('amostras')) }, 'Fazer outro teste'));
    a.replaceChildren(
      botaoMaquina(E.teste.chapa, () => TR.map((q) => q.r)),
      el('button', { type: 'button', class: 'forte', onclick: () => {
        const t = E.teste;
        pintaAmostras();
        const n = T.valores(t.col, t).length * T.valores(t.lin, t).length,
          b = T.bloco(t),
          q = (v) => Math.round(v / D.E);
        confirma({
          titulo: 'Gravar amostras?',
          ch: t.chapa,
          luz: { so: 'desenho', r: () => [q(b.x), q(b.y), q(b.w), q(b.h)] },
          trabalhos: () => TR,
          corpo: el('p', { class: 'nota' }, `${n} ${n > 1 ? 'quadradinhos' : 'quadradinho'} no lugar marcado.`),
          faz: (tr) => comeca(tr, { amostras: true, titulo: 'amostras', chapa: t.chapa, teste: copia(t) }),
        });
      } }, 'Gravar amostras'),
    );
    desenhaSinais();
  }
  const tocouAmostra = (x, y) => {
    if (!visto) return;
    const q = T.qual(visto, x, y);
    if (!q) return;
    P.vibra('tique');
    const t = visto,
      a = T.ajuste(t, ...q),
      cols = T.valores(t.col, t).length,
      [X, Y] = T.lugar(t, ...q);
    cena.sel = q[1] * cols + q[0] + 1;
    cena.olha([X, Y, X + t.lado, Y + t.lado], 0.24);
    const onde = new Set();
    salvaAjuste(a, null, 'Minha força ' + (E.ajustes.length + 1), {
      titulo: T.fala(t, a, true).replace(/ · Passadas 1$/, ''),
      fechou: () => {
        cena.sel = -1;
        cena.olha();
      },
      corpo: E.cartoes.length > 0 && [
        el('p', { class: 'nota', style: 'margin:18px 0 10px' }, 'Usar já nestes cartões'),
        el('div', { class: 'fichas' }, E.cartoes.map((k) => el('button', { type: 'button', 'aria-pressed': 'false', onclick: (e) => {
          onde.has(k) ? onde.delete(k) : onde.add(k);
          e.currentTarget.setAttribute('aria-pressed', String(onde.has(k)));
          P.vibra('tique');
        } }, k.nome))),
        el('div', { style: 'height:10px' }),
        P.chave('Usar em cartões novos', '', false, (v) => (onde.padrao = v)),
      ],
      faz: () => {
        for (const k of onde) for (const f of ['f', 'v']) for (const p of K.partes(k, f)) Object.assign(p.c, { pot: a.pot, vel: a.vel, pas: a.pas });
        if (onde.padrao) E.padrao = E.ajustes[E.ajustes.length - 1].id;
        guarda();
      },
    });
  };
  function abreFeitos() {
    const dia = (d) => new Date(d).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    P.folha.abre({
      titulo: 'Já gravadas',
      corpo: el(
        'div',
        { class: 'modelos' },
        [...E.feitos].reverse().map((t) => {
          const cv = el('canvas');
          miniatura(cv, t, 150);
          return el('button', { type: 'button', onclick: () => ((visto = t), P.folha.fecha(), vaiPara('amostras')) }, cv, el('span', {}, dia(t.quando)));
        }),
      ),
    });
  }

  /* ---- maquina ---- */
  /* contorno da chapa, por fora: em cima, embaixo e as laterais que o laser alcanca */
  const contorno = (ch) => {
    const l = K.lugar(ch),
      g = 12,
      W = l.deita ? l.H : l.W,
      Al = l.deita ? l.W : l.H,
      gx = Math.min(g, l.ox), // encostada na beira da area, falta um lado do risco
      gy = Math.min(g, l.oy),
      w = Math.min(W + g, K.area[0] - l.ox) + g,
      h = Math.min(Al + g, K.area[1] - l.oy) + g,
      R0 = Math.min(ch.r / D.E, W / 2, Al / 2),
      m = new Uint8Array(w * h),
      dentro = (x, y, f) => {
        const a = Math.abs(x - W / 2) - (W / 2 - R0),
          b = Math.abs(y - Al / 2) - (Al / 2 - R0);
        return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - R0 < f;
      };
    for (let j = g - gy; j < h; j++) for (let i = g - gx; i < w; i++) if (dentro(i - g + 0.5, j - g + 0.5, g) && !dentro(i - g + 0.5, j - g + 0.5, 0)) m[j * w + i] = 1;
    const c = { pot: 100, vel: 90, pas: 1 };
    if (E.maq.contornoLinha) {
      const r = D.apara({ x: -g, y: -g, w, h, m });
      return [{ ids: [1], nome: 'Contorno', r, c, linha: true }];
    }
    const corta = (y, b) => {
      const o = new Uint8Array(w * b);
      o.set(m.subarray(y * w, (y + b) * w));
      return D.apara({ x: -g, y: y - g, w, h: b, m: o });
    };
    return [['Risco de cima', corta(0, g)], ['Laterais', corta(g, h - 2 * g)], ['Risco de baixo', corta(h - g, g)]].filter((x) => x[1]).map(([nome, r]) => ({ ids: [1], nome, r, c }));
  };
  /* o que a sua maquina diz que aceita */
  const sabe = () => {
    const m = M.info?.modelo || 0;
    return { luz: !!(m & 1), precisao: !!(m & 2), percorre: !!(m & 4), rolete: !!(m & 16), infra: !!(m & 32) };
  };
  const PRECISAO = ['Alta', 'Média', 'Baixa'];
  /* enquanto a maquina grava, o que mexe nela espera, e cada linha diz por que */
  const ocupada = () => G.vivo && !G.fim;
  const ESPERE = 'Espere a gravação terminar';
  const trava = (b) => {
    if (!ocupada()) return b;
    const s = b.querySelector(':scope>span');
    (s.querySelector('small') || s.appendChild(el('small'))).textContent = ESPERE;
    b.disabled = true;
    return b;
  };
  /* um ajuste que mora na maquina: se ela nao tem, a linha diz isso em vez de fingir que mudou */
  const daMaquina = (icone, nome, tem, valor, abre, dica) => {
    const on = M.e === 'ligada';
    const b = P.leva(icone, nome, !on ? 'Conecte' : tem ? valor : 'Não tem', () => (!on ? abreLigacao() : tem ? abre() : semEsse(nome, abre)), dica);
    if (!on || !tem) b.classList.add('apagada');
    return trava(b);
  };
  const semEsse = (nome, abre) =>
    P.folha.abre({
      titulo: nome,
      corpo: el('p', { class: 'nota' }, 'A sua máquina avisa que não tem esse ajuste. Dá para tentar mesmo assim: se ela não aceitar, nada muda.'),
      pe: el('button', { type: 'button', class: 'leve cheia', onclick: () => abre() }, 'Tentar mesmo assim'),
    });
  const luzFraca = (depois) => {
    let t;
    return P.regua({ nome: 'Brilho da luz guia', dica: 'Não muda a gravação', valor: Math.min(60, M.info?.espera ?? 10), min: 0, max: 60, muda: (v) => {
      clearTimeout(t);
      t = setTimeout(() => (chama('maquina', { luz: v, precisao: M.info?.precisao || 0 }), depois && depois(v)), 160);
    } });
  };
  /* foco, lugar e desenho: tudo o que a luz fraca sabe mostrar */
  const retDe = (rs) => {
    const v = rs.filter(Boolean);
    if (!v.length) return null;
    const x = Math.min(...v.map((r) => r.x)),
      y = Math.min(...v.map((r) => r.y));
    return [x, y, Math.max(...v.map((r) => r.x + r.w)) - x, Math.max(...v.map((r) => r.y + r.h)) - y];
  };
  const luzes = (ch, rs) => {
    const l = K.lugar(ch),
      meio = [Math.round(l.W / 2), Math.round(l.H / 2)],
      ls = [
        ['foco', 'foco', 'Ponto de foco', 'Gire o anel até ele ficar menor', () => [meio[0] - 10, meio[1] - 10, 20, 20]],
        ['chapa', 'luz', 'Lugar da chapa', 'Onde ela encaixa', () => [0, 0, ...l.lim]],
        rs && ['desenho', 'enche', 'Em volta do desenho', 'Onde vai gravar', () => retDe(rs())],
        rs && ['percurso', 'percurso', 'Pelo desenho', 'A luz anda na beira dele', () => ({ pontos: L.silhueta(rs()) })],
      ].filter(Boolean);
    return ls.map(([q, i, n, d, r]) => {
      const falta = q === 'percurso' && M.e === 'ligada' && !sabe().percorre,
        b = P.chave(n, falta ? 'A sua máquina não tem' : d, M.luz === q, () => {
          if (falta) return P.aviso('A sua máquina avisa que não sabe andar pelo desenho.'), false;
          const a = r();
          if (!a) return P.aviso('Não há nada nesta face.'), false;
          acende(q, ch, a);
          return false;
        }, i);
      b.dataset.luz = q;
      return trava(b);
    });
  };
  const marcaLuzes = () => $$('[data-luz]').forEach((b) => b.poe(M.luz === b.dataset.luz));
  function abreLuzes(ch = E.chapa, rs) {
    P.folha.abre({
      titulo: 'Luz de posição',
      cobre: false,
      abaixoDe: noPalco(tela) ? abaixo : null,
      corpo: [luzes(ch, rs), sabe().luz && !ocupada() && luzFraca(), el('button', { type: 'button', class: 'leve cheia', style: 'width:100%;margin-top:18px', disabled: ocupada(), onclick: () => (P.folha.fecha(), chama('desliga')) }, 'Desconectar a máquina')],
    });
  }
  const grupo = (titulo, ...itens) => [el('h3', {}, titulo), el('div', { class: 'grupo' }, itens)];
  const segundos = (s) => (s < 60 ? `${s} s` : `${mm(s / 60)} min`);
  const horas = (ms) => (ms < 3.6e6 ? `${Math.round(ms / 60000)} min` : `${mm(ms / 3.6e6)} h`);
  const ORDEM = { cima: 'De cima', lista: 'Da lista', rapida: 'Curtas antes' };
  /* a DJ6 em pequeno no alto da tela (dj6.js): um desenho so, reaproveitado a cada vez que a tela e refeita */
  let dj6Mini,
    olho = 0,
    noBrilho = false,
    brilho = null,
    tBrilho = 0;
  const andamento = () => G.a?.total || 0; // o mesmo numero da tela da gravacao
  const telaModelo = () => (window.Dj6Modelo && dj6Mini !== false ? (dj6Mini ||= { cv: el('canvas', { class: 'modelo', width: 340, height: 180, role: 'img', 'aria-label': 'Sua DJ6' }) }).cv : null);
  const mostraModelo = () => {
    if (!dj6Mini || !dj6Mini.cv.isConnected || $('#t-maquina').hidden) return;
    try {
      const m = (dj6Mini.m ||= window.Dj6Modelo.monta(dj6Mini.cv));
      m.estado(ocupada() ? 'gravando' : M.e === 'ligada' ? 'ligada' : 'desligada');
      if (ocupada()) m.progresso(andamento());
      m.toca();
    } catch (e) {
      console.warn('modelo', e);
      dj6Mini.cv.parentNode.classList.remove('com-modelo', 'lado');
      dj6Mini.cv.remove();
      dj6Mini = false;
    }
  };
  /* saiu da tela, por qualquer caminho: o modelo para de desenhar */
  new MutationObserver(() => {
    if (!$('#t-maquina').hidden) return;
    clearInterval(olho);
    noBrilho = false;
    if (!dj6Mini?.m) return;
    dj6Mini.m.para();
    dj6Mini.m = null; // na volta, monta de novo no mesmo canvas
  }).observe($('#t-maquina'), { attributes: true, attributeFilter: ['hidden'] });
  const cartazGravando = () => {
    const nota = el('p', { class: 'nota' }),
      poe = () => (nota.textContent = `${pct(andamento())}% do total. Espere terminar para mexer na máquina.`);
    poe();
    olho = setInterval(() => {
      if (!ocupada()) return clearInterval(olho), P.folha.aberta || desenhaMaquina();
      poe();
      dj6Mini?.m?.progresso(andamento());
    }, 500);
    return el('div', { class: 'ligacao', 'data-e': M.e }, el('div', { class: 'estado' }, el('i'), el('b', {}, M.e === 'ligada' ? 'DJ6 gravando' : 'Reconectando')), nota);
  };
  /* o brilho da luz que so mostra o lugar fica na propria tela, sem folha */
  const linhaBrilho = (tem) => {
    const nome = 'Brilho da luz guia',
      dica = 'Só a luz de posição. Não muda a gravação.';
    if (M.e !== 'ligada' || !tem || ocupada()) return daMaquina('brilho', nome, tem, (M.info?.espera ?? 0) + '%', () => abreAjusteM(nome, luzFraca), dica);
    if (brilho === M.info?.espera) brilho = null;
    const v = brilho ?? Math.min(60, M.info?.espera ?? 10),
      num = el('b', {}, v + '%'),
      r = el('input', { type: 'range', min: 0, max: 60, step: 1, value: v, 'aria-label': nome }),
      pinta = () => r.style.setProperty('--v', (r.value / 60) * 100 + '%');
    pinta();
    r.addEventListener('input', () => {
      brilho = +r.value;
      num.textContent = brilho + '%';
      pinta();
      clearTimeout(tBrilho);
      tBrilho = setTimeout(() => {
        chama('maquina', { luz: brilho, precisao: M.info?.precisao || 0 });
        tBrilho = setTimeout(() => (brilho = null), 4000);
      }, 160);
    });
    r.addEventListener('pointerdown', () => (noBrilho = true));
    for (const k of ['pointerup', 'pointercancel', 'change', 'blur']) r.addEventListener(k, () => (noBrilho = false));
    return el('div', { class: 'linha leva brilho' }, el('em', { html: P.icone.brilho }), el('div', {}, el('div', {}, el('span', {}, nome), num), el('small', {}, dica), r));
  };
  function desenhaMaquina() {
    if (noBrilho) return; // o dedo esta no brilho: nada se refaz debaixo dele
    const s = $('#t-maquina'),
      on = M.e === 'ligada',
      y = s.scrollTop,
      lig = M.e === 'procurando' || M.e === 'ligando',
      q = E.maq,
      t = sabe(),
      n = pendentes(),
      volta = () => tela === 'maquina' && desenhaMaquina();
    const lente = q.lente && E.uso.ms - E.uso.lente > q.lente * 3.6e6;
    clearInterval(olho);
    const oc = ocupada(),
      cv = telaModelo(),
      botao = oc ? null : on ? el('button', { type: 'button', class: cv ? 'leve curta' : 'leve', onclick: () => chama('desliga') }, 'Desconectar') : el('button', { type: 'button', class: 'forte', disabled: lig, onclick: liga }, lig ? 'Aguarde' : M.motivo ? 'Tentar de novo' : 'Conectar');
    s.replaceChildren(
      ...[
        el('div', { class: 'cartaz' + (cv ? ' com-modelo' : '') + (cv && on && !oc ? ' lado' : ''), 'data-e': M.e }, cv, oc ? cartazGravando() : ligacao(), botao),
        lente && P.leva('limpa', 'Hora de limpar a lente', undefined, abreUso, `${horas(E.uso.ms - E.uso.lente)} de laser desde a última`),
        ...grupo('Luz', ...luzes(E.chapa), linhaBrilho(t.luz)),
        ...grupo(
          'Gravação',
          daMaquina('alvo', 'Precisão', t.precisao, PRECISAO[M.info?.precisao || 0], abrePrecisao),
          P.leva('descanso', 'Descanso', q.descanso ? segundos(q.descanso) : 'Não', () => abreDescanso()),
          P.leva('lapis', 'Largura do feixe', q.feixe ? mm(q.feixe * D.E, 2) + ' mm' : 'Não', () => abreFeixe()),
          P.leva('ordem', 'Ordem das partes', ORDEM[q.ordem], () => abreOrdem()),
          P.chave('Juntar partes iguais', 'Mesma força, uma viagem só', q.junta, (v) => ((q.junta = v), guarda()), 'enche'),
          daMaquina('rolo', 'Rolete', t.rolete, M.info?.rolete ? 'Ligado' : 'Desligado', () => abreLigaM('Rolete', 'rolete', 'Para gravar em volta de canetas e copos. Desligue antes de voltar às chapas.')),
          daMaquina('gota', 'Laser infravermelho', t.infra, M.info?.infra ? 'Ligado' : 'Desligado', () => abreLigaM('Laser infravermelho', 'infra', 'Só para máquinas com dois lasers.')),
        ),
        ...grupo(
          'Posição e medida',
          P.leva('mesa', 'Mesa', K.lugares[K.medida(E.chapa)] ? 'Sua' : 'Padrão', abreMesa, 'O que o laser alcança na chapa'),
          trava(P.leva('contorno', 'Contorno no papelão', undefined, abreContorno, 'Risca onde encaixar a chapa')),
          P.leva('meioH', 'Ajuste fino', E.fino.x || E.fino.y ? `${mm(E.fino.x * D.E, 2)} / ${mm(E.fino.y * D.E, 2)} mm` : undefined, abreFino),
          P.leva('regra', 'Calibrar o tamanho', q.medX !== 40 || q.medY !== 40 ? 'Corrigido' : undefined, abreCalibrar),
        ),
        ...grupo(
          'Cuidados',
          !ini.web && P.leva('celular', 'Preparar o celular', n ? ajustesDe(n) : 'Pronto', () => abreEnergia(), 'Para gravar com a tela apagada'),
          P.leva('relogio', 'Uso e histórico', E.uso.pecas ? `${E.uso.pecas} · ${horas(E.uso.ms)}` : undefined, abreUso),
          P.leva('info', 'Sobre a máquina', undefined, abreSobre),
          P.leva('relato', 'Copiar relatório', undefined, copiaRelatorio),
        ),
        ...grupo('Aplicativo', P.leva('ajuste', 'Forças salvas', String(E.ajustes.length), abreAjustes), P.leva('chapa', 'Chapa padrão', `${mm(E.chapa.w)} × ${mm(E.chapa.h)}`, () => abreChapa(E.chapa, () => guarda(), null, false, volta)), P.leva('engrena', 'Preferências', undefined, abrePref), P.leva('nuvem', 'Cópia de segurança', undefined, abreCopia)),
        el('p', { class: 'nota', style: 'text-align:center;margin:22px 0 6px' }, 'Zirtuno Laser ' + (ini.versao || '')),
      ].filter(Boolean),
    );
    s.scrollTop = y;
    mostraModelo();
  }
  const folhaM = (titulo, corpo, pe) => P.folha.abre({ titulo, corpo, pe, fechou: () => tela === 'maquina' && desenhaMaquina() });
  const abreAjusteM = (titulo, f) => folhaM(titulo, f());
  /* o alto das folhas da maquina: o desenho do ajuste e, numa frase, para que serve */
  const lide = (icone, texto) => el('div', { class: 'lide' }, el('em', { html: P.icone[icone] }), el('p', {}, texto));
  const escolhas = (itens) => el('div', { class: 'escolhas' }, itens);
  /* o que o celular precisa para nao atrapalhar: tres coisas diferentes, cada uma com a sua marca */
  function abreEnergia(volta) {
    const c = el('div'),
      pe = volta && el('button', { type: 'button', onclick: volta }),
      item = (icone, nome, porque, certo, acao, faz) =>
        el('div', { class: 'item-cel' + (certo ? ' certo' : '') }, el('em', { html: P.icone[icone] }), el('span', {}, nome, el('small', {}, porque)), certo ? el('i', { class: 'sim', html: P.icone.certo, role: 'img', 'aria-label': 'Certo' }) : el('button', { type: 'button', class: 'leve curta', onclick: faz }, acao)),
      desenha = () => {
        const n = pendentes();
        c.replaceChildren(
          el('div', { class: 'resumo-cel' + (n ? '' : ' certo') }, el('b', {}, n ? `${n === 1 ? 'Falta' : 'Faltam'} ${ajustesDe(n)}` : 'Tudo pronto'), el('p', {}, n ? 'Para gravar com a tela apagada, ou usando outro aplicativo.' : 'Pode apagar a tela ou usar outro aplicativo enquanto grava.')),
          item('bateria', 'Este app em segundo plano', 'Sem isso, o Android pode fechar o aplicativo no meio.', energia.livre, 'Permitir', () => ((pedeAvisos = !energia.avisos), chama('libera', { o: 'bateria' }))),
          item('economia', 'Economia de energia do celular', energia.economia ? 'Está ligada. Ela pode cortar o Bluetooth no meio.' : 'Está desligada, como deve ficar.', !energia.economia, 'Desligar', () => chama('libera', { o: 'economia' })),
          item('sino', 'Notificações', 'Mostram o andamento e avisam se parar.', energia.avisos, 'Permitir', () => chama('avisos')),
        );
        if (pe) (pe.className = n ? 'leve cheia' : 'forte'), (pe.textContent = 'Voltar para gravar');
      };
    desenha();
    ouvem.add(desenha);
    P.folha.abre({ titulo: 'Preparar o celular', volta, corpo: c, pe, fechou: () => (ouvem.delete(desenha), tela === 'maquina' && desenhaMaquina()) });
  }
  function abrePrecisao() {
    folhaM('Precisão', [
      lide('alvo', 'Quantas linhas o laser faz por milímetro. O tamanho do desenho não muda.'),
      escolhas([['Alta', '0,05 mm entre linhas. Para cartões'], ['Média', 'Mais rápida, um pouco menos nítida'], ['Baixa', 'Para testes e contornos']].map(([n, d], i) => P.escolha(n, d, (M.info?.precisao || 0) === i, () => chama('maquina', { luz: M.info?.espera || 0, precisao: i })))),
    ]);
  }
  const abreLigaM = (titulo, qual, texto) => {
    const b = P.chave(titulo, '', M.info?.[qual], (v) => (chama(qual, { liga: v }), true));
    folhaM(titulo, [lide(qual === 'rolete' ? 'rolo' : 'gota', texto), trava(b)]);
  };
  function abreDescanso() {
    const q = E.maq,
      desenho = el('div', { class: 'pausa', 'aria-hidden': 'true' }),
      fichas = el('div', { class: 'tempos', role: 'radiogroup', 'aria-label': 'Descanso' }),
      marca = () => {
        const v = q.descanso;
        fichas.childNodes.forEach((b) => b.setAttribute('aria-checked', String(+b.dataset.v === v)));
        desenho.classList.toggle('sem', !v);
        desenho.style.setProperty('--p', Math.min(1, v / 60));
        desenho.querySelectorAll('s').forEach((x) => (x.textContent = v ? segundos(v) : ''));
      },
      poe = (v) => ((q.descanso = v), guarda(), outro.poe(v), marca()),
      outro = P.passo({ nome: 'Tempo parado', valor: q.descanso, min: 0, max: 180, passo: 5, muda: poe });
    fichas.append(...[[0, 'Não'], [15, '15 s'], [30, '30 s'], [60, '1 min']].map(([v, n]) => el('button', { type: 'button', role: 'radio', 'data-v': v, onclick: () => (P.vibra('tique'), poe(v)) }, n)));
    desenho.append(el('i', {}, 'grava'), el('s'), el('i', {}, 'grava'), el('s'), el('i', {}, 'grava'));
    marca();
    folhaM('Descanso', [lide('descanso', 'Uma pausa com o laser apagado entre as partes. O metal esfria e a beira sai mais limpa.'), desenho, fichas, P.linha('Outro tempo', 'Em segundos', outro)]);
  }
  function abreFeixe() {
    folhaM('Largura do feixe', [
      lide('lapis', 'O feixe engorda um pouco o desenho. Se as linhas saírem grossas ou juntas, desconte aqui.'),
      escolhas([[0, 'Não descontar'], [1, 'Descontar 0,05 mm'], [2, 'Descontar 0,1 mm']].map(([v, n]) => P.escolha(n, '', E.maq.feixe === v, () => ((E.maq.feixe = v), guarda())))),
    ]);
  }
  function abreOrdem() {
    folhaM('Ordem das partes', [lide('ordem', 'Qual parte o laser grava primeiro.'), escolhas([['cima', 'De cima para baixo', 'O laser anda menos'], ['lista', 'Na ordem da lista', 'A de baixo primeiro'], ['rapida', 'As mais curtas antes', 'Dá para conferir cedo']].map(([v, n, d]) => P.escolha(n, d, E.maq.ordem === v, () => ((E.maq.ordem = v), guarda()))))]);
  }
  /* o desenho do primeiro cartao da lista, visto na chapa deitada, para a Mesa mostrar o que fica de fora */
  const desenhoDe = async (ch) => {
    const k = naOrdem().find((c) => K.medida(c.chapa) === K.medida(ch));
    if (!k) return null;
    await abreTudo(k);
    const f = ladoDaCapa(k),
      l = K.lugar(k.chapa),
      W = (l.deita ? l.H : l.W) >> 1, // metade dos pontos basta para a tela
      H = (l.deita ? l.W : l.H) >> 1,
      a = new Uint8ClampedArray(W * H),
      /* sobra: so o que passa do alcance, que a face montada ja vem sem */
      poe = (r, sobra) => {
        if (!r?.m) return;
        for (let j = 0, p = 0; j < r.h; j++)
          for (let i = 0; i < r.w; i++, p++) {
            const x = r.x + i,
              y = r.y + j;
            if (!r.m[p] || (sobra && x < l.lim[0] && y < l.lim[1])) continue;
            const X = (l.deita ? y : x) >> 1,
              Y = (l.deita ? l.W - 1 - x : y) >> 1;
            if (X >= 0 && Y >= 0 && X < W && Y < H) a[Y * W + X] += 64;
          }
      };
    K.face(k, f).forEach((q) => poe(q.r));
    for (const c of k[f])
      if (!c.some && !c.vaza)
        try {
          const r = K.solta(c, [l.W, l.H]);
          poe(r && D.apara(D.acaba(r, { ...D.ACABAMENTOS[c.acab], ...c })), true);
        } catch (e) {
          console.warn('mesa', e);
        }
    let x1 = W,
      y1 = H,
      x2 = 0,
      y2 = 0;
    for (let p = 0; p < a.length; p++)
      if (a[p]) {
        const i = p % W,
          j = (p - i) / W;
        (x1 = Math.min(x1, i)), (y1 = Math.min(y1, j)), (x2 = Math.max(x2, i + 1)), (y2 = Math.max(y2, j + 1));
      }
    const cv = I.tela(W, H),
      x = cv.getContext('2d'),
      img = x.createImageData(W, H),
      b = new Uint32Array(img.data.buffer),
      tinge = (cor) => {
        for (let p = 0; p < a.length; p++) b[p] = ((a[p] << 24) | cor) >>> 0;
        x.putImageData(img, 0, 0);
        return cv.toDataURL();
      },
      cr = Cena.CORES[k.chapa.cor] || Cena.CORES.preto;
    return { metal: tinge(cr.escura ? 0x21201e : 0xdedad6), fora: tinge(0x5a6aff), cor: cr.amostra, caixa: x2 ? [x1, y1, x2, y2].map((v) => v * 2 * D.E) : null };
  };
  const SVG_MESA = () => {
    const risca = Array.from({ length: 7 }, (_, i) => `M${(i + 1) * 10} 0V76M0 ${(i + 1) * 10}H80`).join('');
    return `<svg viewBox="-9 -10 108 93" role="img" aria-label="Área do laser vista de cima, com a chapa"><defs><pattern id="m-risco" width="2.6" height="2.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M.6 0V2.600"/></pattern><clipPath id="m-dentro"><rect width="80" height="76"/></clipPath><clipPath id="m-fora"><path d="M80 -40H150V120H-40V76H80Z"/></clipPath></defs><rect class="m-area" width="80" height="76" rx="1.500"/><path class="m-grade" d="${risca}"/><g class="m-cota"><path d="M0 -5v3M80 -5v3M0 -3.500H80M-5 0h3M-5 76h3M-3.500 0V76"/><text x="40" y="-5">80 mm</text><text transform="translate(-4.800 38) rotate(-90)">76 mm</text></g><g clip-path="url(#m-dentro)"><rect class="m-chapa m-corpo"/><image class="m-chapa m-arte" preserveAspectRatio="none"/></g><g clip-path="url(#m-fora)"><rect class="m-chapa m-corpo"/><image class="m-chapa m-arte-fora" preserveAspectRatio="none"/><rect class="m-chapa m-hachura" fill="url(#m-risco)"/></g><rect class="m-chapa m-borda"/><text class="m-nome"/><g class="m-passa"><path/><text class="m-mm"/><g class="m-nao"><rect x="-10" y="-3" width="20" height="6" rx="3"/><text y="1.300">não alcança</text></g></g></svg>`;
  };
  /* a base da maquina vista de cima: arrasta a chapa e a luz acompanha */
  function abreMesa() {
    const usadas = [...new Map([E.chapa, ...E.cartoes.map((k) => k.chapa)].map((c) => [K.medida(c), c])).values()];
    let ch = usadas[0],
      arte = null,
      t;
    const caixa = el('div', { class: 'mesa', html: SVG_MESA() }),
      veredito = el('div', { class: 'veredito', role: 'status' }),
      nums = el('div'),
      botoes = el('div', { class: 'mesa-botoes' }),
      aviso = el('p', { class: 'nota', style: 'margin-top:10px' }, 'Você mudou o lugar: o risco que estava no papelão não vale mais. Grave outro.'),
      fichas = el('div', { class: 'fichas rola', style: 'margin:0 -24px 12px' }),
      AW = K.area[0] * D.E,
      AH = K.area[1] * D.E,
      um = (q) => caixa.querySelector(q),
      atr = (e, o) => Object.entries(o).forEach(([k, v]) => e.setAttribute(k, v));
    const dims = () => [Math.max(ch.w, ch.h), Math.min(ch.w, ch.h)],
      onde = () => K.lugares[K.medida(ch)] || K.lugarPadrao(ch);
    const poe = (x, y, solta) => {
      const [w, h] = dims(),
        q = (v, m) => Math.round(Math.max(0, Math.min(m, v)) * 2) / 2,
        n = { x: q(x, Math.max(0, 80 - Math.min(w, 70))), y: q(y, Math.max(0, 76 - Math.min(h, 66))) },
        p = K.lugarPadrao(ch),
        a = onde();
      if (n.x === a.x && n.y === a.y && !solta) return;
      if (Math.abs(n.x - p.x) < 0.3 && Math.abs(n.y - p.y) < 0.3) delete K.lugares[K.medida(ch)];
      else K.lugares[K.medida(ch)] = n;
      desenha();
      if (n.x !== a.x || n.y !== a.y) P.vibra('tique');
      if (solta) {
        guarda();
        controles();
      }
      if (M.luz === 'chapa') {
        clearTimeout(t);
        t = setTimeout(() => ((M.luz = ''), luzChapa(ch)), 140);
      }
    };
    /* a frase que diz o que acontece: o desenho cabe, ou o que nao grava */
    const julga = () => {
      const [w, h] = dims(),
        { x, y } = onde(),
        fx = x + E.fino.x * D.E,
        fy = y + E.fino.y * D.E,
        c = arte?.caixa,
        chapa = { 'da direita': x + w - AW, 'de baixo': y + h - AH },
        perde = c ? { 'da direita': fx + c[2] - AW, 'de baixo': fy + c[3] - AH, 'da esquerda': -fx - c[0], 'de cima': -fy - c[1] } : {},
        lados = (o) => Object.keys(o).filter((k) => o[k] > 0.05),
        faixas = (ks) => ks.map((k) => `os ${mm(chapa[k] > 0.05 ? chapa[k] : perde[k])} mm ${k}`).join(' e '),
        frase = (s) => s[0].toUpperCase() + s.slice(1),
        cortado = lados(perde),
        passa = lados(chapa),
        [bom, titulo, texto] = cortado.length
          ? [false, frase(faixas(cortado)) + ' não gravam', 'Parte do desenho cai nessa faixa e fica de fora.']
          : c
            ? [true, 'O desenho cabe inteiro', passa.length ? `${frase(faixas(passa))} da chapa ficam sem laser, mas o desenho não chega lá.` : 'A chapa inteira está ao alcance do laser.']
            : passa.length
              ? [false, frase(faixas(passa)) + ' não gravam', 'O resto da chapa o laser alcança.']
              : [true, 'A chapa cabe inteira', 'O laser alcança a chapa toda.'];
      veredito.className = 'veredito ' + (bom ? 'bom' : 'ruim');
      veredito.replaceChildren(el('em', { html: P.icone[bom ? 'certo' : 'fecha'] }), el('span', {}, el('b', {}, titulo), el('small', {}, texto)));
    };
    const desenha = () => {
      const [w, h] = dims(),
        { x, y } = onde(),
        r = Math.min(ch.r, h / 2),
        dir = Math.max(0, x + w - AW);
      caixa.querySelectorAll('.m-chapa').forEach((e) => atr(e, { x, y, width: w, height: h, rx: r }));
      atr(um('.m-nome'), { x: x + w / 2, y: y + h + 5 });
      um('.m-nome').textContent = `chapa ${mm(w)} × ${mm(h)} mm`;
      um('.m-passa').style.display = dir > 0.05 ? '' : 'none';
      atr(um('.m-passa path'), { d: `M${AW} ${y - 3.5}v2.600M${x + w} ${y - 3.5}v2.600M${AW} ${y - 2.2}H${x + w}` });
      atr(um('.m-mm'), { x: AW + Math.max(dir / 2, 6), y: y - 4 });
      um('.m-mm').textContent = `${mm(dir)} mm`;
      um('.m-nao').style.display = dir >= 6 ? '' : 'none';
      atr(um('.m-nao'), { transform: `translate(${AW + dir / 2} ${y + h / 2}) rotate(-90)` });
      julga();
    };
    const veste = () => {
      const de = ch;
      arte = null;
      for (const i of caixa.querySelectorAll('image')) i.removeAttribute('href');
      caixa.style.removeProperty('--chapa');
      desenhoDe(de)
        .then((a) => {
          if (de !== ch || !a) return;
          arte = a;
          um('.m-arte').setAttribute('href', a.metal);
          um('.m-arte-fora').setAttribute('href', a.fora);
          caixa.style.setProperty('--chapa', a.cor);
          julga();
        })
        .catch((e) => console.warn('mesa', e));
    };
    const controles = () => {
      const { x, y } = onde(),
        p = K.lugarPadrao(ch),
        ganha = Math.min(x, x + dims()[0] - AW),
        botao = (nome, dica, parado, faz) => el('button', { type: 'button', class: 'leve', disabled: parado, onclick: faz }, el('span', {}, nome, el('small', {}, dica)));
      nums.replaceChildren(
        P.linha('Da esquerda', 'Em mm', P.passo({ nome: 'Da esquerda, em milímetros', valor: x, min: 0, max: 60, passo: 0.5, casas: 1, muda: (v) => poe(v, onde().y, true) })),
        P.linha('De cima', 'Em mm', P.passo({ nome: 'De cima, em milímetros', valor: y, min: 0, max: 60, passo: 0.5, casas: 1, muda: (v) => poe(onde().x, v, true) })),
      );
      botoes.replaceChildren(
        botao('Encostar à esquerda', ganha > 0 ? `grava ${mm(ganha)} mm a mais` : 'nada a ganhar', !(ganha > 0), () => poe(0, onde().y, true)),
        botao('Voltar ao padrão', `${mm(p.x)} mm e ${mm(p.y)} mm`, x === p.x && y === p.y, () => poe(p.x, p.y, true)),
      );
      aviso.hidden = !K.lugares[K.medida(ch)];
    };
    let g = null;
    caixa.addEventListener('pointerdown', (e) => {
      g = { x: e.clientX, y: e.clientY, o: { ...onde() }, k: 108 / um('svg').getBoundingClientRect().width };
      try {
        caixa.setPointerCapture(e.pointerId);
      } catch {}
    });
    caixa.addEventListener('pointermove', (e) => g && poe(g.o.x + (e.clientX - g.x) * g.k, g.o.y + (e.clientY - g.y) * g.k));
    for (const q of ['pointerup', 'pointercancel']) caixa.addEventListener(q, () => g && ((g = null), poe(onde().x, onde().y, true)));
    if (usadas.length > 1) fichas.append(...usadas.map((c) => el('button', { type: 'button', 'aria-pressed': String(c === ch), onclick: (e) => ((ch = c), fichas.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))), P.vibra('tique'), veste(), desenha(), controles()) }, medida({ w: Math.max(c.w, c.h), h: Math.min(c.w, c.h) }).replace(' mm', ''))));
    veste();
    desenha();
    controles();
    const luz = P.chave('Mostrar com a luz guia', 'Desenha o lugar na máquina enquanto você arrasta', M.luz === 'chapa', () => (luzChapa(ch), false), 'luz');
    luz.dataset.luz = 'chapa';
    folhaM('Mesa', [
      usadas.length > 1 && fichas,
      veredito,
      caixa,
      el('p', { class: 'legenda' }, el('span', { class: 'sim' }, 'O laser alcança'), el('span', { class: 'nao' }, 'Não alcança'), el('span', {}, 'Arraste a chapa')),
      nums,
      botoes,
      aviso,
      trava(luz),
      trava(P.leva('contorno', 'Gravar o contorno no papelão', undefined, () => abreContorno(ch), 'Marca onde encaixar a chapa')),
    ]);
  }
  /* dois riscos de 40 mm: mede com o paquimetro e o aplicativo corrige */
  const REGUA = 40;
  const riscos = () => {
    const n = REGUA / D.E,
      t = 30,
      b = 5,
      faz = (w, h, em) => {
        const m = new Uint8Array(w * h);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (em ? (i > t / 2 - 3 && i < t / 2 + 3) || j < b || j >= h - b : (j > t / 2 - 3 && j < t / 2 + 3) || i < b || i >= w - b) m[j * w + i] = 1;
        return { w, h, m };
      },
      c = { pot: 100, vel: 80, pas: 1 };
    return [{ ids: [1], nome: 'Deitado', r: { x: 300, y: 300, ...faz(n, t) }, c }, { ids: [1], nome: 'Em pé', r: { x: 300, y: 380, ...faz(t, n, true) }, c }];
  };
  function abreCalibrar() {
    const q = E.maq,
      nota = el('p', { class: 'nota', style: 'margin-top:12px' }),
      conta = () => {
        const f = (v) => (v === REGUA ? 'certo' : `${v < REGUA ? '+' : '−'}${mm(Math.abs((REGUA / v - 1) * 100), 2)}%`);
        nota.textContent = q.medX === REGUA && q.medY === REGUA ? 'Sem correção.' : `Correção: na largura ${f(q.medX)}, na altura ${f(q.medY)}. Vale para tudo o que você gravar.`;
      };
    conta();
    folhaM('Calibrar o tamanho', [
      lide('regra', 'Grave dois riscos de 40 mm num papelão, meça de ponta a ponta e escreva o que deu.'),
      ocupada() && el('p', { class: 'nota', style: 'margin:0 0 8px' }, ESPERE + ' para gravar os riscos.'),
      el('button', { type: 'button', class: 'leve cheia', style: 'width:100%', disabled: ocupada(), onclick: () => confirma({ titulo: 'Gravar os dois riscos?', ch: K.CHAPA, trabalhos: riscos, corpo: el('p', { class: 'nota' }, 'Tire a chapa e prenda um papelão liso na base.'), faz: (t) => comeca(t, { titulo: 'medida', contorno: true, chapa: { ...K.CHAPA }, cru: true }) }) }, 'Gravar os dois riscos'),
      P.linha('O deitado mediu', 'Em mm', P.passo({ nome: 'Medida do risco deitado', valor: q.medX, min: 38, max: 42, passo: 0.05, casas: 2, muda: (v) => ((q.medX = v), guarda(), conta()) })),
      P.linha('O em pé mediu', 'Em mm', P.passo({ nome: 'Medida do risco em pé', valor: q.medY, min: 38, max: 42, passo: 0.05, casas: 2, muda: (v) => ((q.medY = v), guarda(), conta()) })),
      nota,
    ]);
  }
  function abreUso() {
    const q = E.maq,
      feitas = [...E.hist].reverse().slice(0, 30);
    folhaM('Uso e histórico', [
      el('p', { class: 'resumo' }, el('b', {}, E.uso.pecas), E.uso.pecas === 1 ? ' gravação' : ' gravações', el('b', {}, horas(E.uso.ms)), ' de laser'),
      P.linha('Lente', E.uso.ms - E.uso.lente > 60000 ? `${horas(E.uso.ms - E.uso.lente)} desde a última limpeza` : 'Limpa há pouco', el('button', { type: 'button', class: 'leve curta', onclick: () => ((E.uso.lente = E.uso.ms), guarda(), P.vibra('forte'), abreUso(), P.aviso('Anotado.')) }, 'Limpei')),
      P.linha('Lembrar a cada', 'Horas de laser. Zero não lembra', P.passo({ nome: 'Lembrar de limpar a cada, em horas', valor: q.lente, min: 0, max: 100, passo: 5, muda: (v) => ((q.lente = v), guarda()) })),
      feitas.length > 0 && el('h3', {}, 'Últimas'),
      feitas.map((h) => {
        const k = E.cartoes.find((x) => x.id === h.c);
        return P.leva(h.ok ? 'certo' : 'fecha', h.n, relogio(h.ms), () => (k ? (P.folha.fecha(), vaiPara('casa'), abreCartao(k, pecas.get(k.id)?.querySelector('img'))) : P.aviso('Esse cartão não está mais aqui.')), dia(h.q, true) + (h.ok ? '' : ' · parou antes'));
      }),
    ]);
  }
  function abreDestravar() {
    const on = M.e === 'ligada';
    P.folha.abre({
      titulo: 'Destravar a máquina',
      volta: abreSobre,
      corpo: [
        lide('ferramenta', 'Use só se ela recusar um trabalho novo ou ficar parada sem gravar.'),
        el('p', { class: 'nota' }, 'Ela esquece o que ficou pela metade e volta ao começo, como se tivesse acabado de ligar. Se não resolver, desligue a chave dela por dez segundos.'),
      ],
      pe: el('button', { type: 'button', class: 'forte', disabled: ocupada(), onclick: () => (on ? (chama('destrava'), P.folha.fecha()) : liga()) }, on ? 'Destravar' : 'Conectar antes'),
      fechou: () => tela === 'maquina' && desenhaMaquina(),
    });
  }
  /* quando ela nao ficou pronta, nao comecou ou nao respondeu, destravar ajuda: aparece ali mesmo, no resultado */
  const botaoDestravar = (r) =>
    r.inteiro || !/não (ficou pronta|começou|respondeu|aceitou)|ficou muda/.test(r.porque)
      ? []
      : [el('button', { type: 'button', class: 'leve destravar', onclick: () => pronta() && chama('destrava') }, el('i', { html: P.icone.ferramenta }), 'Destravar a máquina')];
  function abreSobre() {
    const i = M.info,
      t = sabe(),
      l = (n, v) => P.linha(n, '', el('span', { class: 'valor' }, v)),
      destrava = trava(P.leva('ferramenta', 'Destravar a máquina', undefined, abreDestravar, 'Se ela recusar um trabalho ou ficar parada'));
    destrava.classList.add('destrava-linha');
    folhaM('Sobre a máquina', !i
      ? [el('p', { class: 'nota' }, 'Conecte uma vez para a máquina se apresentar.'), destrava]
      : [
          l('Nome', M.nome || 'DJ6'),
          l('Área', `${i.largura || 80} × ${i.altura || 76} mm`),
          l('Pontos por milímetro', mm(i.pontos || 20)),
          l('Versão da placa', String(i.versao)),
          l('Programa interno', String(i.programa)),
          el('button', { type: 'button', class: 'leve cheia', style: 'width:100%;margin-top:14px', disabled: ocupada(), onclick: () => (chama('esquece'), P.folha.fecha(), P.aviso('Esquecida. Na próxima vez, o aplicativo procura de novo.')) }, 'Esquecer esta máquina'),
          el('h3', {}, 'O que ela aceita'),
          [['luz', 'Brilho da luz guia'], ['precisao', 'Precisão'], ['percorre', 'Luz pelo desenho'], ['rolete', 'Rolete'], ['infra', 'Segundo laser']].map(([q, n]) => l(n, t[q] ? 'Sim' : 'Não')),
          el('p', { class: 'nota', style: 'margin:14px 0' }, 'A troca do programa interno ficou de fora: se falha no meio, a máquina pode não ligar mais.'),
          destrava,
        ]);
  }
  const copiaRelatorio = () => chama('copia', { texto: relatorio() }) && P.aviso('Relatório copiado. Cole na conversa com o Claude.');
  const relatorio = () => {
    const r = chama('relatorio') || {};
    return [`Zirtuno Laser ${ini.versao || ''} · Android ${ini.android || ''} · ${ini.aparelho || ''}`, 'maquina ' + JSON.stringify(M.info), 'jeito ' + JSON.stringify(E.maq) + ' lugares ' + JSON.stringify(E.lugares) + ' ajuste fino ' + JSON.stringify(E.fino), 'forcas ' + JSON.stringify(E.ajustes), 'cartoes ' + E.cartoes.map((k) => `${k.modelo || (k.monta ? 'montado' : 'livre')} ${k.f.length}+${k.v.length} ${k.chapa.w}x${k.chapa.h}`).join(', '), 'tempos ' + JSON.stringify(E.tempos.slice(-20)), r.texto || ''].join('\n');
  };
  function abreContorno(qual) {
    const ch = qual?.w ? qual : E.chapa,
      w = Math.max(ch.w, ch.h),
      h = Math.min(ch.w, ch.h),
      { x, y } = K.lugares[K.medida(ch)] || K.lugarPadrao(ch),
      AW = K.area[0] * D.E,
      AH = K.area[1] * D.E;
    confirma({
      titulo: 'Gravar o contorno?',
      ch,
      chTempo: null,
      trabalhos: () => contorno(ch),
      corpo: [
        el('div', { class: 'risco', html: `<svg viewBox="-5 -5 ${AW + 10} ${AH + 10}" role="img" aria-label="O risco no papelão"><rect class="c-papel" x="-5" y="-5" width="${AW + 10}" height="${AH + 10}" rx="6"/><rect class="c-area" width="${AW}" height="${AH}" rx="1.500"/><clipPath id="c-corta"><rect x="-1.500" y="-1.500" width="${AW + 1.5}" height="${AH + 3}"/></clipPath><rect class="c-risco" clip-path="url(#c-corta)" x="${x - 0.6}" y="${y - 0.6}" width="${w + 1.2}" height="${h + 1.2}" rx="${Math.min(ch.r, h / 2) + 0.6}"/><text x="${x + Math.min(w, AW - x) / 2}" y="${y + h / 2 + 2}">${mm(w)} × ${mm(h)} mm</text></svg>` }),
        el('ol', { class: 'passos' }, el('li', {}, 'Tire a chapa e prenda um papelão liso na base.'), el('li', {}, 'O laser risca o lugar da chapa no papelão.' + (x + w > AW ? ' O lado direito fica aberto: ele não chega lá.' : '')), el('li', {}, 'Encaixe a chapa no risco. Depois é só gravar.')),
        P.chave('Linha contínua', 'Mais rápido: segue o risco em vez de varrer', E.maq.contornoLinha, (v) => ((E.maq.contornoLinha = v), guarda(), ouvem.forEach((f) => f()))),
        !K.lugares[K.medida(ch)] && el('p', { class: 'nota centro' }, 'Já tem um risco desse tamanho no papelão? Ele continua valendo.'),
      ],
      faz: (t) => comeca(t.map((q) => q), { titulo: 'contorno', contorno: true, chapa: K.lugar(ch).deita ? { ...ch, w: ch.h, h: ch.w } : ch }),
    });
  }
  function abreFino() {
    folhaM('Ajuste fino', [
      lide('meioH', 'Se o desenho sair fora do centro da chapa, corrija aqui, em milímetros.'),
      [['x', 'Para a direita'], ['y', 'Para baixo']].map(([k, nome]) => P.linha(nome, '', P.passo({ nome: nome + ', em milímetros', valor: E.fino[k] * D.E, min: k === 'x' ? -2 : -5, max: k === 'x' ? 0.8 : 5, passo: 0.05, casas: 2, muda: (v) => ((E.fino[k] = Math.round(v / D.E)), guarda()) }))),
    ]);
  }
  function abreAjustes() {
    P.folha.abre({
      titulo: 'Forças salvas',
      corpo: [
        el('p', { class: 'nota', style: 'margin-bottom:6px' }, 'O marcado entra em tudo o que for novo.'),
        E.ajustes.map((a) =>
          el(
            'div',
            { class: 'marca-ok' },
            el('button', { type: 'button', role: 'radio', 'aria-checked': String(a.id === E.padrao), 'aria-label': 'Usar ' + a.nome + ' como padrão', onclick: () => ((E.padrao = a.id), P.vibra('tique'), guarda(), abreAjustes()) }, el('i', { class: 'bola', html: P.icone.certo })),
            el('button', { type: 'button', class: 'nome', onclick: () => editaAjuste(a) }, el('span', {}, a.nome), el('small', {}, `vel. ${a.vel} · pot. ${a.pot}${a.pas > 1 ? ' · ' + a.pas + '×' : ''}`)),
          ),
        ),
      ],
      pe: el('button', { type: 'button', class: 'leve cheia', onclick: () => {
        const a = { id: K.novoId(), nome: 'Nova força', ...forca() };
        E.ajustes.push(a);
        guarda();
        editaAjuste(a);
      } }, 'Nova força'),
      fechou: () => tela === 'maquina' && desenhaMaquina(),
    });
  }
  function editaAjuste(a) {
    P.folha.abre({
      titulo: 'Força',
      volta: abreAjustes,
      corpo: [
        campo('Nome', a.nome, (v) => ((a.nome = v), guarda()), { maiuscula: true }),
        P.regua({ nome: 'Velocidade', dica: 'Menor marca mais', valor: a.vel, muda: (v) => ((a.vel = v), guarda()) }),
        P.regua({ nome: 'Potência', valor: a.pot, muda: (v) => ((a.pot = v), guarda()) }),
        P.linha('Passadas', '', P.passo({ nome: 'Passadas', valor: a.pas, min: 1, max: 9, muda: (v) => ((a.pas = v), guarda()) })),
        E.ajustes.length > 1 && el('button', { type: 'button', class: 'perigo fio', onclick: () => {
          const i = E.ajustes.indexOf(a);
          E.ajustes.splice(i, 1);
          if (E.padrao === a.id) E.padrao = E.ajustes[0].id;
          guarda();
          abreAjustes();
          P.aviso('Força excluída.', { acao: 'Desfazer', faz: () => (E.ajustes.splice(i, 0, a), guarda(), abreAjustes()) });
        } }, 'Excluir esta força'),
      ],
    });
  }
  const CORES_APP = { ciano: '#25d9f2', ambar: '#ffb938', verde: '#41e08a', violeta: '#a996ff', rosa: '#ff83b4', prata: '#d9dde2' };
  function abrePref() {
    const p = E.pref,
      ch = (k, nome, dica, depois) => P.chave(nome, dica, p[k], (v) => ((p[k] = v), guarda(), depois && depois(v)));
    const cores = el('div', { class: 'cores', role: 'radiogroup', 'aria-label': 'Cor do laser' }, Object.entries(CORES_APP).map(([v, c]) => el('button', { type: 'button', role: 'radio', 'aria-label': v, 'aria-checked': String(p.cor === v), style: `--c:${c}`, onclick: (e) => {
      p.cor = v;
      cores.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget)));
      P.vibra('tique');
      guarda();
      poeTema();
    } })));
    P.folha.abre({
      titulo: 'Preferências',
      corpo: [
        el('h3', {}, 'Aparência'),
        P.linha('Tema', '', P.opcoes('Tema', [['escuro', 'Escuro', 'Escuro'], ['claro', 'Claro', 'Claro'], ['sistema', 'Auto', 'Igual ao celular']], p.tema, (v) => ((p.tema = v), guarda(), poeTema()))),
        P.linha('Cor', '', cores),
        P.linha('Lista de cartões', '', P.opcoes('Lista de cartões', [['grande', P.icone.chapa, 'Um por linha'], ['grade', P.icone.grade, 'Dois por linha']], p.lista, (v) => ((p.lista = v), guarda()))),
        ch('inclina', 'Metal reage ao celular', 'A luz do 3D muda quando você inclina', (v) => !v && cena.luz(0, 0)),
        el('h3', {}, 'Ao gravar'),
        P.linha('Confirmar', 'Sempre numa segunda tela', P.opcoes('Confirmar gravação', [['segurar', 'Segurar', 'Segurar o botão'], ['tocar', 'Tocar', 'Tocar no botão']], p.confirma, (v) => ((p.confirma = P.confirmaCom = v), guarda()))),
        ch('som', 'Som ao terminar'),
        !ini.web && ch('avisar', 'Avisar quando terminar', 'Quando você não estiver olhando a gravação', (v) => v && chama('avisos')),
        !ini.web && ch('acesa', 'Tela acesa enquanto grava'),
        P.linha('Apagar a luz de posição', 'Depois de quantos minutos. Zero não apaga', P.passo({ nome: 'Apagar a luz de posição depois de, em minutos', valor: E.maq.luzMin, min: 0, max: 60, muda: (v) => ((E.maq.luzMin = v), guarda()) })),
        el('h3', {}, 'Geral'),
        ch('liga', 'Conectar ao abrir'),
        ch('vibra', 'Vibração'),
      ],
    });
  }
  function abreCopia() {
    P.folha.abre({
      titulo: 'Cópia de segurança',
      corpo: [
        el('p', { class: 'nota', style: 'margin-bottom:8px' }, 'Guarda os cartões, as imagens e os ajustes num arquivo só. Serve para trocar de celular.'),
        P.leva('salvar', 'Salvar cópia', undefined, () => chama('exporta', { nome: `zirtuno-laser-${new Date().toLocaleDateString('sv')}.json`, texto: JSON.stringify({ zirtuno: 2, estado: { ...E, capas: {} }, ...pacote(E.cartoes) }) })),
        P.leva('arquivo', 'Abrir cópia', undefined, () => chama('importa'), 'Os cartões dela entram junto dos que já estão aqui'),
      ],
    });
  }
  const abreBackup = (texto) => {
    try {
      const d = JSON.parse(texto || chama('pegaTexto')?.texto || '');
      if (d.zirtuno !== 2 && d.gravura !== 2) throw new Error('outro arquivo');
      for (const id in d.arquivos) if (d.arquivos[id]) chama('guardaArquivo', { id, b64: d.arquivos[id] });
      for (const f of d.fontes || [])
        if (!E.fontes.some((q) => q.id === f.id)) {
          E.fontes.push(f);
          K.LETRAS.push(minhaLetra(f));
        }
      const novos = d.estado.cartoes.map((k) => (E.cartoes.some((q) => q.id === k.id) ? { ...k, id: K.novoId() } : k));
      E.cartoes.unshift(...novos);
      for (const a of d.estado.ajustes || []) if (!E.ajustes.some((q) => q.nome === a.nome && igual(q, a))) E.ajustes.push({ ...a, id: K.novoId() });
      guarda();
      P.folha.fecha();
      if (tela !== 'casa') vaiPara('casa');
      else desenhaCasa(true);
      P.aviso(novos.length === 1 ? 'Um cartão entrou.' : `${novos.length} cartões entraram.`);
    } catch (e) {
      console.warn('copia', e);
      P.aviso('Esse arquivo não é uma cópia do Zirtuno Laser.');
    }
  };

  /* ---- o que chega do Android ---- */
  const sistema = matchMedia('(prefers-color-scheme:dark)');
  let doCelular = ini.escuro ?? sistema.matches;
  const poeTema = () => {
    const t = E.pref.tema,
      esc = t === 'sistema' ? doCelular : t === 'escuro';
    const cor = CORES_APP[E.pref.cor] || CORES_APP.ciano;
    document.documentElement.dataset.tema = esc ? 'escuro' : 'claro';
    document.documentElement.style.setProperty('--laser', esc ? cor : `color-mix(in srgb, ${cor} 62%, #04161b)`);
    cena.laser = [1, 3, 5].map((i) => (parseInt(cor.slice(i, i + 2), 16) / 255) ** 2.2);
    cena.escuro = esc;
    cena.pede();
    chama('tema', { escuro: esc });
  };
  const recebe = {
    ligacao(d) {
      const antes = M.e;
      M.e = d.estado;
      M.motivo = d.motivo || '';
      if (d.nome) M.nome = d.nome;
      if (d.estado !== 'ligada') {
        M.luz = '';
        if (d.estado === 'procurando') M.lista = [];
      } else if (antes !== 'ligada') P.vibra('forte');
      if (d.estado === 'desligada' && d.motivo && !G.vivo && tela !== 'maquina' && !P.folha.aberta) P.aviso(d.motivo);
      if (ocupadaG() && gUI) gUI.motivo = d.estado === 'desligada' ? d.motivo : '';
      if (antes !== 'ligada' && M.e === 'ligada') pedirAvisos();
      if (G.tela) return G.fim ? (desenhaSinais(), ouvem.forEach((f) => f())) : (ini.web && desenhaAcao(), andouG()); // a folha aberta por cima tambem precisa saber
      desenhaSinais();
      ouvem.forEach((f) => f());
      if (tela === 'maquina') desenhaMaquina();
    },
    /* resposta de um ajuste que mora na maquina */
    ajeitou(d) {
      if (d.nome === 'destrava') return d.ok ? P.aviso('Pronta para começar de novo.') : P.aviso('Não respondeu. Desligue a chave da máquina por dez segundos.');
      if (!d.ok) P.aviso('A máquina não aceitou esse ajuste.');
      if (tela === 'maquina' && !P.folha.aberta) desenhaMaquina();
    },
    achou(d) {
      if (!M.lista.some((a) => a.mac === d.mac)) M.lista.push(d);
    },
    maquina(d) {
      const antes = JSON.stringify(M.info);
      M.info = d;
      if (antes === JSON.stringify(d) || G.tela) return;
      ouvem.forEach((f) => f());
      if (tela === 'maquina' && !P.folha.aberta) desenhaMaquina();
    },
    energia(d) {
      energia = d;
      if (pedeAvisos && !d.avisos && d.livre) chama('avisos');
      pedeAvisos = false;
      ouvem.forEach((f) => f());
      if (tela === 'maquina' && !G.tela && !P.folha.aberta) desenhaMaquina();
    },
    andou(a) {
      if (a.fase === 'luz' || a.fase === 'livre') {
        if (a.fase === 'livre' && M.luz) (M.luz = ''), avisaLuz();
        return;
      }
      if (!G.vivo || G.fim) return;
      const f = G.a.fase,
        i = G.i;
      G.a = a;
      G.i = a.parte;
      if (a.fase === 'gravando' && f !== a.fase) G.parando = false;
      if (!G.tela) return desenhaFaixaG();
      if (i !== a.parte && G.t[G.i]) {
        gUI.vel.poe(G.t[G.i].c.vel);
        gUI.pot.poe(G.t[G.i].c.pot);
      }
      if (f !== a.fase) desenhaAcao();
      andouG();
    },
    feita(d) {
      if (!G.vivo) return;
      G.soma += d.ms;
      G.a = { ...G.a, ms: 0 };
      G.tempos[d.i] = d.ms;
      const t = G.t[d.i];
      aprende();
      if (t && G.tela) t.ids.forEach((n) => (cena.est[n] = 255));
    },
    /* tocou na notificacao */
    andamento: () => mostraG(),
    /* mandou parar sem conexao; ela voltou e parou */
    parouTarde() {
      P.aviso('A máquina voltou a responder e parou.');
      if (G.vivo && G.fim && !G.fim.inteiro) acabouG({ inteiro: false, porque: 'parou', velho: true });
      else if (!G.vivo) {
        meio = chama('meio');
        if (tela === 'casa') desenhaCasa(true);
      }
    },
    acabou(d) {
      aprende();
      if (G.vivo && G.o.amostras && d.inteiro && G.o.teste) {
        visto = { ...G.o.teste, quando: Date.now() };
        E.feitos.push(visto);
        if (E.feitos.length > 12) E.feitos.shift();
        guarda();
      }
      acabouG(d);
    },
    inclina(d) {
      if (G.tela || !E.pref.inclina) return;
      if (tela === 'casa') return corpo.style.setProperty('--lx', d.x.toFixed(3));
      cena.luz(d.x, d.y);
    },
    margens(d) {
      const r = document.documentElement.style;
      r.setProperty('--cima', d.cima + 'px');
      r.setProperty('--baixo', d.baixo + 'px');
    },
    tema(d) {
      doCelular = d.escuro;
      if (E.pref.tema === 'sistema') poeTema();
    },
    arquivo: (d) => chegou(d),
    copia: () => abreBackup(),
    falhou: (d) => P.aviso(d.porque),
    contou: (d) => P.aviso(d.texto),
  };
  window.recebe = (tipo, dados) => {
    try {
      recebe[tipo] && recebe[tipo](dados || {});
    } catch (e) {
      console.error(tipo, e);
    }
  };
  /* gesto de voltar: 'nao' deixa o Android fechar o aplicativo */
  window.volta = () => {
    if (P.folha.aberta && P.folha.alta && P.folha.cresce) return (P.folha.alta = false), P.folha.mede(), 'sim';
    if (P.folha.aberta && P.folha.volta) return P.folha.volta(), 'sim';
    if (P.folha.fecha()) return 'sim';
    if (G.tela) return (G.fim ? saiG() : minimizaG()), 'sim';
    if (tela === 'cartao') return fechaCartao(), 'sim';
    if (tela === 'amostras' && visto) return (visto = null), vaiPara('amostras'), 'sim';
    if (tela !== 'casa') return vaiPara('casa'), 'sim';
    return 'nao';
  };
  let alta = innerHeight;
  addEventListener('resize', () => {
    if (innerWidth !== corpo.dataset.w * 1) (corpo.dataset.w = innerWidth), (alta = innerHeight);
    alta = Math.max(alta, innerHeight);
    if (!$('#palco').hidden) requestAnimationFrame(acerta);
    corpo.classList.toggle('teclando', innerHeight < alta * 0.75);
    requestAnimationFrame(() => {
      if (P.folha.aberta) P.folha.mede();
      if (Ed.c) desenhaGuia();
      desenhaAlcas();
    });
  });
  $('#veu').addEventListener('click', () => P.folha.fecha());
  $('#andamento').addEventListener('click', () => mostraG());

  /* grao fino no fundo: sem ele o degrade escuro faz faixas na tela do celular */
  (() => {
    const c = I.tela(128, 128),
      x = c.getContext('2d'),
      M2 = x.createImageData(128, 128);
    for (let i = 0; i < M2.data.length; i += 4) M2.data[i] = M2.data[i + 1] = M2.data[i + 2] = 255 * Math.random(), (M2.data[i + 3] = 7);
    x.putImageData(M2, 0, 0);
    $('#fundo').style.setProperty('--grao', `url(${c.toDataURL()})`);
  })();

  if (ini.margens) recebe.margens(ini.margens);
  poeTema();
  vaiPara('casa');
  // so ao abrir o aplicativo os cartoes chegam um a um
  if (!calmo.matches) [...pecas.values(), nova].forEach((e, i) => e.animate([{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: i * 55, easing: MOLA, fill: 'backwards' }));
  // o palco encolhe quando uma folha sobe: a camera acompanha
  P.folha.aoAbrir = () => !$('#palco').hidden && !voo && acerta();
  // fechado no meio: se a maquina ainda pode estar gravando, vai olhar; senao, fica a faixa na lista
  if (meio && !meio.volta) meio = null;
  const olha = meio && (meio.vivo || (meio.rodando && Date.now() - meio.quando < 3 * 3.6e6));
  if (olha) {
    const m = meio;
    voltaMeio(m).then(() => {
      if (G.vivo && !m.vivo && !chama('confere')) acabouG({ inteiro: false, porque: 'A gravação não terminou da última vez.', velho: true });
    });
  }
  // o que ninguem usa mais sai do celular
  setTimeout(() => {
    // o cartao guardado tambem conta: descartar as mudancas traz de volta as imagens dele
    const usados = new Set([...E.cartoes.flatMap(K.imagens), ...(rasc?.base ? K.imagens(JSON.parse(rasc.base)) : []), ...E.fontes.map((f) => f.id)]);
    for (const id of chama('arquivos')?.lista || []) if (id.startsWith('capa-') ? !E.cartoes.some((k) => 'capa-' + k.id === id) : !usados.has(id)) chama('apagaArquivo', { id });
  }, 6000);
  aprende();
  chama('pronto', { liga: E.pref.liga || !!olha });
})();
