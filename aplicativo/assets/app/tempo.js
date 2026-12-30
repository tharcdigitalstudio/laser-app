/* Quanto tempo uma gravacao leva. A maquina recebe o atraso = 100 - velocidade: o tempo de cada ponto cresce com ele.
   Medido na DJ6 a velocidade 40: "Bóra, contorno e halo" (774 x 426) com 6:36 aos 28% e "faltam 12 min"; o verso com o
   M do The Moment (1027 x 692) com "faltam 35 min" aos 23%. Os dois dao de 3 a 4 ms por ponto de largura em cada linha,
   mais no verso, que e escovado e liga e desliga o laser muito mais vezes em cada linha. Linha em branco, so atravessa. */
(function (root) {
  const Tempo = {};
  Tempo.VIRADA = 100; // ms por linha, fora os pontos: frear e voltar
  Tempo.VAZIA = 100; // ms por linha em branco
  Tempo.IDA = 2000; // ms para a cabeca chegar ao comeco da parte (a maquina ja conta como tempo de laser)
  Tempo.TRECHO = 10; // cada trecho separado numa linha pesa como mais 10 pontos
  Tempo.TRECHOS = 60; // ate quantos contam por linha
  Tempo.ponto = (v) => 0.7 + 0.03 * (100 - v); // ms por ponto: andar mais o atraso
  Tempo.linha = (w, v, trechos = 0) => Tempo.VIRADA + (w + Tempo.TRECHO * Math.min(Tempo.TRECHOS, trechos)) * Tempo.ponto(v);
  /* h linhas, n com algo para queimar, t trechos ao todo */
  Tempo.varre = (w, h, n, t, v) => n * Tempo.VIRADA + (n * w + Tempo.TRECHO * t) * Tempo.ponto(v) + (h - n) * Tempo.VAZIA;
  Tempo.bytes = (w, h, pontos) => (pontos ? 4 * pontos : Math.ceil(w / 8) * h);
  Tempo.envio = (bytes) => 1800 + bytes / 10; // preparar, apagar a memoria e mandar o desenho, a uns 10 KB/s

  /* o que ha em cada linha do desenho. deitada: o laser varre as colunas */
  const vistas = new WeakMap();
  const linhasDe = (m, w, h, deitada) => {
    let v = vistas.get(m);
    if (!v || v.deitada !== !!deitada) {
      const nl = deitada ? w : h,
        np = deitada ? h : w,
        l = new Array(nl);
      let n = 0,
        t = 0;
      for (let a = 0; a < nl; a++) {
        let trechos = 0,
          antes = 0;
        for (let b = 0; b < np; b++) {
          const p = m[deitada ? b * w + a : a * w + b];
          if (p && !antes) trechos++;
          antes = p;
        }
        l[a] = trechos;
        if (trechos) n++, (t += Math.min(Tempo.TRECHOS, trechos));
      }
      vistas.set(m, (v = { deitada: !!deitada, l, n, t }));
    }
    return v;
  };
  /* n: linhas com algo; t: trechos, para a conta */
  Tempo.olha = (m, w, h, deitada) => {
    const { n, t } = linhasDe(m, w, h, deitada);
    return { n, t };
  };
  /* por onde o tempo de uma parte se espalha: fracao do tempo aos 0%, 5%, ... 100% das linhas, na ordem da maquina */
  Tempo.perfil = (m, w, h, v) => {
    const { l } = linhasDe(m, w, h),
      soma = [0];
    for (let j = 0; j < h; j++) soma.push(soma[j] + (l[j] ? Tempo.linha(w, v, l[j]) : Tempo.VAZIA));
    return Array.from({ length: 21 }, (_, k) => Math.round((10000 * soma[Math.round((k * h) / 20)]) / soma[h]) / 10000);
  };

  /* o que a sua maquina ja gravou corrige a conta: quanto mais parecido o trabalho (velocidade, largura) e mais longo,
     mais pesa. Sem nada parecido, puxa de leve para a conta de fabrica */
  const fator = (hist, v, w) => {
    const linha = w === undefined;
    let s = 0.02,
      n = 0.02;
    for (const t of hist.filter((q) => (q.k === 'linha') === linha).slice(-24)) {
      const conta = (t.p || 1) * (linha ? t.l * Tempo.percorre(t.v) : Tempo.varre(t.w, t.l, t.n ?? t.l, t.t ?? 0, t.v)),
        medido = Math.max(t.ms - Tempo.IDA, t.ms / 2);
      if (!(medido > 0 && conta > 0)) continue;
      const k = Math.exp(-Math.abs(t.v - v) / 18 - (linha ? 0 : 3 * Math.abs(Math.log(t.w / w)))) * (0.1 + 0.9 * Math.min(1, t.ms / 600000));
      s += k * Math.max(0.25, Math.min(4, medido / conta));
      n += k;
    }
    return s / n;
  };
  Tempo.percorre = (v) => 1.3 * Tempo.ponto(v); // linha continua, por ponto do traco: todos queimam
  Tempo.porLinha = (hist, w, v) => Tempo.linha(w, v) * fator(hist, v, w);
  Tempo.porPonto = (hist, v) => Tempo.percorre(v) * fator(hist, v);

  /* uma parte: w na direcao em que o laser anda, h linhas, n delas com algo, t trechos; pontos quando e linha continua */
  Tempo.parte = (hist, { w, h, n = h, t = 0, vel, pas = 1, pontos = 0 }) => ({
    envio: Tempo.envio(Tempo.bytes(w, h, pontos)),
    laser: pas * (Tempo.IDA + (pontos ? pontos * Tempo.porPonto(hist, vel) : Tempo.varre(w, h, n, t, vel) * fator(hist, vel, w))),
  });

  /* como se fala o tempo que falta. minutos: arredondado; abaixo de um, "menos de 1 minuto" */
  const partes = (ms) => {
    const m = Math.round(ms / 60000);
    return ms < 59500 ? null : { h: Math.floor(m / 60), m: m % 60, total: Math.max(1, m) };
  };
  const horasEMinutos = (p) => `${p.h} h ${String(p.m).padStart(2, '0')} min`;
  Tempo.curto = (ms) => {
    const p = partes(ms);
    return !p ? 'menos de 1 min' : !p.h ? p.total + ' min' : p.m ? horasEMinutos(p) : p.h + ' h';
  };
  Tempo.longo = (ms) => {
    const p = partes(ms);
    if (!p) return 'menos de 1 minuto';
    if (!p.h) return p.total === 1 ? '1 minuto' : p.total + ' minutos';
    return p.m ? horasEMinutos(p) : p.h === 1 ? '1 hora' : p.h + ' horas';
  };
  /* "falta" no singular: menos de um minuto, um minuto ou uma hora redonda */
  Tempo.falta = (ms) => {
    const p = partes(ms);
    return !p || (p.total === 1 || (p.h === 1 && !p.m)) ? 'falta' : 'faltam';
  };
  Tempo.hora = (quando) => {
    const d = new Date(quando);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  };
  Tempo.porVolta = (quando) => `por volta ${new Date(quando).getHours() === 1 ? 'da' : 'das'} ${Tempo.hora(quando)}`;
  root.Tempo = Tempo;
})(typeof window !== 'undefined' ? window : globalThis);
