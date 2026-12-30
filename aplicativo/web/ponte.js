/*
 * O "Android" do navegador: responde o que a tela pede, fala com a maquina por Bluetooth de baixo consumo (Web
 * Bluetooth: Chrome no Android e no computador, Bluefy no iPhone) e guarda os arquivos. O motor e o mesmo Java do
 * aplicativo, compilado para motor.js. No fim, carrega app.js.
 */
(() => {
  'use strict';
  const VERSAO = '2.2 · link';
  const DO_MOTOR = new Set(['grava', 'retoma', 'confere', 'ritmos', 'meio', 'descarta', 'pausa', 'continua', 'para', 'ajusta', 'luz', 'percorre', 'apaga', 'maquina', 'rolete', 'infra', 'destrava', 'relatorio']);
  // os canais de porta serial dos modulos dessas maquinas; o aplicativo da fabrica usa o FFF0
  const SERVICOS = [0xfff0, 0xffe0, 0xffe5, 0xff00, 0xfee7, 0x18f0, '49535343-fe7d-4ae5-8fa9-9fafd205e455', '6e400001-b5a3-f393-e0a9-e50e24dcca9e'];
  const NOMES = ['Engraver', 'engraver', 'DAJA', 'Daja', 'DJ6', 'DJ-6', 'FSC', 'Jinsuko', 'Laser', 'LASER', 'LaserEngraver'];
  const PEDACO = 180; // o maior que o iPhone e o Android aceitam de uma vez com essa maquina
  const ENERGIA = { livre: true, economia: false, avisos: true };
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const paraB64 = (b) => {
    let s = '';
    for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
    return btoa(s);
  };
  const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const paraTela = (tipo, dados) => setTimeout(() => window.recebe && window.recebe(tipo, typeof dados === 'string' ? JSON.parse(dados) : dados), 0);
  const conta = (texto) => paraTela('contou', { texto });
  const falhou = (porque) => paraTela('falhou', { porque });

  /* ---- arquivos guardados: em memoria, com copia no IndexedDB ---- */
  const arquivos = new Map();
  const banco = new Promise((ok, no) => {
    const r = indexedDB.open('zirtuno', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('arquivos');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  const noBanco = (faz) => banco.then((db) => faz(db.transaction('arquivos', 'readwrite').objectStore('arquivos'))).catch((e) => console.warn('banco', e));
  const carrega = () =>
    banco
      .then(
        (db) =>
          new Promise((ok, no) => {
            const c = db.transaction('arquivos').objectStore('arquivos').openCursor();
            c.onsuccess = () => {
              const x = c.result;
              if (!x) return ok();
              arquivos.set(x.key, x.value);
              x.continue();
            };
            c.onerror = () => no(c.error);
          }),
      )
      .catch((e) => console.warn('banco', e));

  /* ---- Bluetooth ---- */
  const L = { estado: 'desligada', nome: '', aparelho: null, canal: null, geracao: 0, ligouUmaVez: false, largada: true, religando: false, semNome: false, fila: [], escrevendo: false };
  const motivoSem = () =>
    iphone ? 'Este navegador não liga Bluetooth. No iPhone, abra este link no Bluefy (grátis na App Store).' : 'Este navegador não liga Bluetooth. Abra o link no Chrome.';
  function muda(estado, motivo = '') {
    L.estado = estado;
    zMotor.anota('bluetooth: ' + estado + (motivo ? ' (' + motivo + ')' : ''));
    zMotor.relata();
    paraTela('ligacao', { estado, nome: L.nome, motivo });
  }

  function chegou(ev) {
    const v = ev.target.value;
    zMotor.recebeu(paraB64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)));
  }

  /* como o aplicativo da fabrica: o FFF0 primeiro; avisos em tudo que avisa (menos o FFF3), escrita com resposta se houver */
  async function canais(server) {
    const servicos = await server.getPrimaryServices();
    servicos.sort((a, b) => b.uuid.startsWith('0000fff0') - a.uuid.startsWith('0000fff0'));
    for (const s of servicos) {
      const cs = await s.getCharacteristics();
      const avisa = cs.filter((c) => (c.properties.notify || c.properties.indicate) && !c.uuid.startsWith('0000fff3'));
      const escreve = cs.find((c) => c.properties.write) || cs.filter((c) => c.properties.writeWithoutResponse).pop();
      zMotor.anota('servico ' + s.uuid.slice(0, 8) + ': ' + cs.map((c) => c.uuid.slice(4, 8) + (c.properties.write ? 'W' : '') + (c.properties.writeWithoutResponse ? 'w' : '') + (c.properties.notify ? 'n' : '')).join(' '));
      if (escreve && avisa.length) return { escreve, avisa };
    }
    throw new Error('sem canal');
  }

  async function abre() {
    const g = ++L.geracao;
    const server = await L.aparelho.gatt.connect();
    const { escreve, avisa } = await canais(server);
    for (const c of avisa) {
      c.removeEventListener('characteristicvaluechanged', chegou);
      c.addEventListener('characteristicvaluechanged', chegou);
      await c.startNotifications();
    }
    if (g !== L.geracao || L.largada) return;
    L.canal = escreve;
    L.fila = [];
    zMotor.ligou();
    for (const ate = Date.now() + 7000; !zMotor.falou() && Date.now() < ate && g === L.geracao; ) await espera(100);
    if (g !== L.geracao) return;
    if (!zMotor.falou()) throw new Error('muda');
    L.ligouUmaVez = true;
    muda('ligada');
  }

  const porQue = (e) =>
    e.name === 'NotFoundError' && /cancel|chooser/i.test(e.message)
      ? 'Nenhuma máquina escolhida. Se ela não apareceu na lista, confira se a chave está ligada e toque de novo: vão aparecer todos os aparelhos.'
      : e.message === 'sem canal'
      ? 'Esse aparelho não tem o canal de gravação. Escolha a máquina (Engraver, DAJA…).'
      : e.message === 'muda'
      ? 'A máquina abriu a ligação, mas não respondeu. Desligue a chave, espere 5 segundos, ligue e tente de novo.'
      : 'Não consegui ligar. Feche o Engraver e o Zirtuno do celular, desligue e ligue a chave da máquina e tente de novo.';

  /* so pode pedir a lista de aparelhos direto no toque da pessoa: nada de esperar antes */
  async function conecta() {
    if (!navigator.bluetooth) return muda('desligada', motivoSem());
    if (L.estado !== 'desligada') return;
    let pedido = null;
    if (!L.aparelho) {
      const todos = L.semNome;
      pedido = navigator.bluetooth.requestDevice(todos ? { acceptAllDevices: true, optionalServices: SERVICOS } : { filters: [...NOMES.map((namePrefix) => ({ namePrefix })), { services: [0xfff0] }], optionalServices: SERVICOS });
    }
    L.largada = false;
    muda(pedido ? 'procurando' : 'ligando');
    try {
      if (pedido) {
        L.aparelho = await pedido;
        L.aparelho.addEventListener('gattserverdisconnected', caiu);
        muda('ligando');
      }
      L.nome = L.aparelho.name || 'DJ6';
      await abre();
    } catch (e) {
      zMotor.anota('ligar: ' + e.name + ' ' + e.message);
      L.semNome = true; // da proxima vez, mostra todos
      desliga(porQue(e));
    }
  }

  function solta() {
    L.geracao++;
    L.canal = null;
    L.fila = [];
    try {
      L.aparelho && L.aparelho.gatt.connected && L.aparelho.gatt.disconnect();
    } catch (e) {
      console.warn(e);
    }
  }

  function desliga(motivo = '') {
    L.largada = true;
    L.ligouUmaVez = false;
    solta();
    if (motivo || L.estado !== 'desligada') {
      if (motivo) L.aparelho = null;
      zMotor.caiu('desligado pela tela');
      muda('desligada', motivo);
    }
  }

  function caiu() {
    if (!L.ligouUmaVez || L.largada) return; // na primeira ligacao quem trata e conecta()
    L.canal = null;
    L.geracao++;
    zMotor.caiu('conexao perdida');
    muda('ligando');
    religa();
  }

  async function religa() {
    if (L.religando) return;
    L.religando = true;
    let vezes = 0;
    while (!L.largada && L.estado !== 'ligada') {
      await espera(vezes < 20 ? 1200 : 3600);
      if (L.largada) break;
      try {
        await abre();
      } catch (e) {
        zMotor.anota('religar: ' + e.message);
        solta();
      }
      // com trabalho no meio nao desiste nunca: quem decide parar de esperar e o motor
      if (L.estado !== 'ligada' && ++vezes >= 40 && !zMotor.precisa()) desliga('Perdi a máquina. Veja se ela está ligada e toque em Conectar.');
    }
    L.religando = false;
  }

  /* um pedido por vez e inteiro; em ligacao lenta, um bloco do desenho ou um pedido repetido em seguida nao entra de novo */
  function manda(b64) {
    if (!L.canal || !L.aparelho.gatt.connected) return false;
    const dados = deB64(b64.slice(0, 4))[1] === 101;
    if (dados ? !L.fila.includes(b64) : L.fila[L.fila.length - 1] !== b64 || L.fila.length === 0) L.fila.push(b64);
    escoa();
    return true;
  }
  async function escoa() {
    if (L.escrevendo) return;
    L.escrevendo = true;
    const c = L.canal,
      g = L.geracao;
    try {
      while (c && g === L.geracao && L.fila.length) {
        const b = deB64(L.fila[0]);
        for (let i = 0; i < b.length && g === L.geracao; i += PEDACO) {
          const p = b.subarray(i, i + PEDACO);
          if (c.properties.write) await (c.writeValueWithResponse ? c.writeValueWithResponse(p) : c.writeValue(p));
          else {
            await c.writeValueWithoutResponse(p);
            await espera(15);
          }
        }
        if (g === L.geracao) L.fila.shift();
      }
    } catch (e) {
      zMotor.anota('escrita: ' + e.message);
      if (g === L.geracao) solta(), caiu();
    }
    L.escrevendo = false;
    if (L.canal && L.fila.length) escoa();
  }

  /* ---- manter a tela acesa enquanto grava: no navegador, com a tela apagada o trabalho para ---- */
  let trava = null,
    acesa = false;
  async function acende() {
    if (!acesa || document.visibilityState !== 'visible') return;
    try {
      trava = await navigator.wakeLock?.request('screen');
    } catch (e) {
      console.warn('tela', e);
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') acende();
  });

  /* ---- escolher arquivos ---- */
  let itens = [],
    textoCopia = '';
  function pede(accept, faz) {
    const i = document.createElement('input');
    i.type = 'file';
    if (accept) i.accept = accept;
    i.style.cssText = 'position:fixed;left:-999px;opacity:0';
    document.body.append(i);
    i.addEventListener('change', () => {
      const f = i.files[0];
      i.remove();
      if (f) faz(f);
    });
    i.addEventListener('cancel', () => i.remove());
    i.click();
  }
  const LADO = 2200; // mais que isso nao aparece na grade do laser
  async function abreArquivo(f) {
    const nome = f.name || '',
      tipo = (f.type || '').toLowerCase(),
      fim = nome.toLowerCase();
    try {
      if (f.size > 40 * 1024 * 1024) throw new Error('grande demais');
      if (tipo.includes('svg') || fim.endsWith('.svg')) itens = [{ nome, tipo: 'svg', b64: paraB64(new Uint8Array(await f.arrayBuffer())) }];
      else if (tipo.includes('json') || fim.endsWith('.json')) itens = [{ nome, tipo: 'json', b64: paraB64(new Uint8Array(await f.arrayBuffer())) }];
      else if (tipo.includes('font') || /\.(ttf|otf|woff2?)$/.test(fim)) {
        const b = new Uint8Array(await f.arrayBuffer()),
          c = new DataView(b.buffer).getUint32(0);
        if (![0x00010000, 0x4f54544f, 0x74727565, 0x774f4646, 0x774f4632].includes(c)) throw new Error('letra');
        itens = [{ nome, tipo: 'fonte', b64: paraB64(b) }];
      } else if (tipo.includes('pdf') || fim.endsWith('.pdf')) return falhou('PDF só abre no aplicativo Android. Aqui, use PNG, JPG ou SVG.');
      else itens = [await imagem(f, nome)];
      paraTela('arquivo', { n: itens.length, novo: false });
    } catch (e) {
      console.warn('arquivo', e);
      falhou('Não consegui abrir esse arquivo. Tente PNG, JPG ou SVG.');
    }
  }
  async function imagem(f, nome) {
    const bm = await createImageBitmap(f, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(f));
    const k = Math.min(1, LADO / Math.max(bm.width, bm.height)),
      w = Math.max(1, Math.round(bm.width * k)),
      h = Math.max(1, Math.round(bm.height * k)),
      cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const x = cv.getContext('2d');
    x.drawImage(bm, 0, 0, w, h);
    const p = x.getImageData(0, 0, w, h).data,
      passo = Math.max(1, Math.floor(Math.max(w, h) / 400));
    let vazia = false;
    for (let j = 0; j < h && !vazia; j += passo) for (let i = 0; i < w; i += passo) if (p[(j * w + i) * 4 + 3] < 250) vazia = true;
    const png = vazia || w * h < 900000,
      url = cv.toDataURL(png ? 'image/png' : 'image/jpeg', 0.93);
    return { nome, tipo: png ? 'png' : 'jpeg', b64: url.slice(url.indexOf(',') + 1) };
  }

  /* ---- salvar e mandar ---- */
  const blobDe = (d) => new Blob([d.b64 ? deB64(d.b64) : d.texto], { type: d.tipo || 'application/json' });
  function baixa(d) {
    const u = URL.createObjectURL(blobDe(d)),
      a = document.createElement('a');
    a.href = u;
    a.download = d.nome;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  }
  async function entrega(d, avisa) {
    const f = new File([blobDe(d)], d.nome, { type: d.tipo || 'application/json' });
    if ((iphone || !avisa) && navigator.canShare?.({ files: [f] }))
      try {
        await navigator.share({ files: [f] });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    baixa(d);
    if (avisa) conta('Arquivo salvo.');
  }

  // o navegador so deixa vibrar depois de um toque na pagina
  const vibra = (v) => void (navigator.userActivation?.hasBeenActive !== false && navigator.vibrate?.(v));

  /* ---- o que a tela pede ---- */
  const margens = () => {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
    document.body.append(d);
    const e = getComputedStyle(d),
      m = { cima: parseFloat(e.paddingTop) || 0, baixo: parseFloat(e.paddingBottom) || 0 };
    d.remove();
    return m;
  };
  const escuro = matchMedia('(prefers-color-scheme: dark)');
  escuro.addEventListener?.('change', () => paraTela('tema', { escuro: escuro.matches }));
  const daTela = {
    inicio() {
      const r = { versao: VERSAO, web: true, android: '', aparelho: navigator.userAgent.replace(/.*?\((.*?)\).*/, '$1').slice(0, 60), escuro: escuro.matches, margens: margens(), guardado: localStorage.getItem('zirtuno'), engraver: false, energia: ENERGIA };
      const m = zMotor.maquina(),
        meio = zMotor.meio();
      if (m) r.maquina = JSON.parse(m);
      if (meio && meio !== 'null') r.meio = JSON.parse(meio);
      return r;
    },
    energia: () => ENERGIA,
    pronto() {
      if (!navigator.bluetooth) setTimeout(() => conta(motivoSem()), 800);
    },
    guarda(d) {
      try {
        localStorage.setItem('zirtuno', d.v);
      } catch (e) {
        falhou('O navegador ficou sem espaço para guardar.');
      }
    },
    conecta: () => void conecta(),
    liga: () => void conecta(),
    desliga: () => desliga(),
    esquece: () => {
      desliga();
      L.aparelho = null;
      L.semNome = false;
    },
    vibra: (d) => vibra(d.t === 'tique' ? 8 : d.t === 'erro' ? [30, 40, 30] : 25),
    escolhe: (d) => pede(d.de === 'galeria' ? 'image/*' : '', abreArquivo),
    pega: (d) => itens[d.i] || null,
    pegaTexto: () => ({ texto: textoCopia }),
    importa: () =>
      pede('.json,application/json', async (f) => {
        textoCopia = await f.text();
        paraTela('copia', {});
      }),
    exporta: (d) => void entrega(d, true),
    manda: (d) => (entrega(d, false), {}),
    copia: (d) => (navigator.clipboard?.writeText(d.texto).catch(() => {}), { ok: true }),
    tema(d) {
      let m = document.querySelector('meta[name=theme-color]');
      if (!m) document.head.append(Object.assign((m = document.createElement('meta')), { name: 'theme-color' }));
      m.content = d.escuro ? '#090a0b' : '#eceef1';
    },
    guardaArquivo(d) {
      arquivos.set(d.id, d.b64);
      noBanco((s) => s.put(d.b64, d.id));
    },
    leArquivo: (d) => (arquivos.has(d.id) ? { b64: arquivos.get(d.id) } : null),
    apagaArquivo(d) {
      arquivos.delete(d.id);
      noBanco((s) => s.delete(d.id));
    },
    arquivos: () => ({ lista: [...arquivos.keys()] }),
  };
  window.Dj6 = {
    chama(nome, json) {
      if (DO_MOTOR.has(nome)) return zMotor.chama(nome, json);
      const r = daTela[nome]?.(JSON.parse(json || '{}'));
      return r ? JSON.stringify(r) : '';
    },
  };

  /* ---- o que o motor (Java) pede ---- */
  window.zPonte = {
    manda,
    // o motor chama de dentro dele: a resposta vai na volta seguinte, para nao entrar nele duas vezes
    fecha: () => setTimeout(() => (L.estado === 'ligada' || L.ligouUmaVez) && (solta(), caiu()), 0),
    paraTela,
    comecou(t, a) {
      acesa = true;
      acende();
    },
    progresso(t, p) {
      document.title = `${p}% · Zirtuno Laser`;
    },
    terminou(inteiro, porque) {
      acesa = false;
      trava?.release().catch(() => {});
      trava = null;
      document.title = 'Zirtuno Laser';
      if (porque !== 'parou') vibra(inteiro ? [60, 80, 60] : [200, 100, 200]);
    },
  };

  /* o gesto de voltar do Android fecha folhas e telas, como no aplicativo */
  history.pushState({ z: 1 }, '');
  addEventListener('popstate', () => {
    if (window.volta?.() !== 'nao') history.pushState({ z: 1 }, '');
    else history.back();
  });
  navigator.storage?.persist?.();

  (async () => {
    await new Promise((ok) => window.main([], ok));
    while (!window.zMotor) await espera(10);
    await carrega();
    const s = document.createElement('script');
    s.src = 'app.js';
    document.body.append(s);
  })();
})();
