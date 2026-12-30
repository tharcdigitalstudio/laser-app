/* node testes/tempo.test.js — a conta do tempo, com o que a DJ6 de verdade mostrou */
const assert = require('assert');
global.window = global;
require('../assets/app/tempo.js');
require('../assets/app/moment.js'); // os desenhos de verdade, um bit por ponto
const T = window.Tempo;
let n = 0;
const caso = (nome, faz) => (faz(), n++, console.log('ok', nome));
const perto = (v, alvo, folga, o) => assert(Math.abs(v - alvo) <= folga, `${o}: ${v.toFixed(2)} nao esta a ${folga} de ${alvo}`);

/* o desenho como o aplicativo manda: as partes de mesma forca juntas numa so */
const junta = (...ids) => {
  const rs = ids.map((id) => {
    const [x, y, w, h, b] = window.MOMENT[id];
    return { x, y, w, h, b: Buffer.from(b, 'base64') };
  });
  const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y)),
    w = Math.max(...rs.map((r) => r.x + r.w)) - x, h = Math.max(...rs.map((r) => r.y + r.h)) - y, m = new Uint8Array(w * h);
  for (const r of rs) for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) if ((r.b[j * ((r.w + 7) >> 3) + (i >> 3)] >> (7 - (i & 7))) & 1) m[(r.y - y + j) * w + r.x - x + i] = 1;
  return { w, h, m };
};
const parte = (r, vel = 40, hist = []) => T.parte(hist, { w: r.w, h: r.h, ...T.olha(r.m, r.w, r.h), vel });
const total = (...ps) => ps.reduce((s, p) => s + p.envio + p.laser, 0) / 60000; // minutos
const bora = junta('frente_convite', 'frente_contorno', 'frente_jateado'),
  site = junta('frente_site'), insta = junta('frente_instagram'),
  verso = junta('verso_simbolo_escovado', 'verso_simbolo_borda');

caso('os desenhos sao os que a pessoa gravou', () => assert.deepEqual([bora.w, bora.h, verso.w, verso.h], [774, 426, 1027, 692]));
caso('medido 1: "Bóra, contorno e halo", 6:36 aos 28% e faltando 12 min', () => {
  const [a, b, c] = [site, insta, bora].map((r) => parte(r));
  const real = (396 + 12 * 60) / 60; // 18,6 min
  perto(total(a, b, c) / real, 1, 0.2, 'total previsto / real');
  const decorrido = a.laser + b.laser + T.IDA + 0.28 * (c.laser - T.IDA);
  perto(decorrido / 396000, 1, 0.2, 'decorrido aos 28%');
  perto((0.72 * (c.laser - T.IDA)) / (12 * 60000), 1, 0.2, 'faltando aos 28%');
});
caso('medido 2: o verso com o M, "faltam 35 min" aos 23%', () => {
  const p = parte(verso);
  const real = 35 / 0.77; // 45,5 min
  perto(total(p) / real, 1, 0.2, 'total previsto / real');
});
caso('cerca de 3 a 4 ms por ponto de largura a velocidade 40; mais devagar demora mais', () => {
  for (const r of [bora, verso]) {
    const l = T.olha(r.m, r.w, r.h);
    perto(T.varre(r.w, r.h, l.n, l.t, 40) / (r.w * r.h), 3.5, 0.6, 'ms por ponto de largura');
  }
  const t = [10, 40, 70, 100].map((v) => T.porLinha([], 774, v));
  assert(t.every((x, i) => !i || x < t[i - 1]), String(t));
});
caso('linha em branco passa depressa', () => {
  const m = new Uint8Array(100 * 300);
  for (let j = 0; j < 300; j++) if (j < 30 || j >= 270) m[j * 100 + 5] = 1;
  assert.deepEqual(T.olha(m, 100, 300), { n: 60, t: 60 });
  assert.deepEqual(T.olha(m, 100, 300, true), { n: 1, t: 2 });
  const com = T.parte([], { w: 100, h: 300, n: 60, t: 60, vel: 40 }).laser, cheio = T.parte([], { w: 100, h: 300, vel: 40 }).laser;
  assert(com < 0.6 * cheio, com + ' ' + cheio);
  const p = T.perfil(m, 100, 300, 40);
  assert(p.length === 21 && p[0] === 0 && p[20] === 1 && Math.abs(p[10] - 0.5) < 0.02 && p[5] - p[4] < 0.4 * (p[1] - p[0]), String(p)); // no meio, em branco, o tempo quase nao anda
});
caso('cada parte conta o envio e a ida da cabeca; passada repetida nao reenvia', () => {
  const um = T.parte([], { w: 774, h: 426, vel: 40 }), dois = T.parte([], { w: 774, h: 426, vel: 40, pas: 2 });
  perto(um.envio, 1800 + 97 * 426 / 10, 1, 'envio');
  assert.equal(dois.envio, um.envio);
  perto(dois.laser, 2 * um.laser, 1, 'duas passadas');
});
const feita = (r, vezes, vel = 40) => ({ w: r.w, l: r.h, ...T.olha(r.m, r.w, r.h), v: vel, p: 1, ms: T.IDA + vezes * (parte(r, vel).laser - T.IDA) });
caso('uma gravacao ja acerta (1,4 vez mais lenta, ou mais rapida)', () => {
  for (const [r, k] of [[bora, 1.4], [verso, 0.7], [site, 0.8]]) {
    const h = [feita(r, k)];
    perto(parte(r, 40, h).laser / h[0].ms, 1, 0.05, 'mesma parte');
  }
});
caso('aprendendo com a frente, o verso fica perto do real', () => {
  // o historico que a frente deixaria, se a maquina fosse exatamente a medida
  const h = [{ w: 774, l: 426, ...T.olha(bora.m, 774, 426), v: 40, p: 1, ms: 1000000 }];
  perto(total(parte(verso, 40, h)) / (35 / 0.77), 1, 0.2, 'verso depois da frente');
});
caso('larguras muito diferentes continuam sensatas', () => {
  const base = T.porLinha([], 774, 40);
  const media = T.porLinha([feita(site, 1.3)], 774, 40) / base;
  assert(media > 1.1 && media <= 1.3, 'de 405 para 774: ' + media);
  const tira = { w: 24, h: 30, m: new Uint8Array(720).fill(1) };
  perto(T.porLinha([feita(tira, 3)], 774, 40) / base, 1, 0.1, 'uma tira de 24 pontos nao manda na larga');
  perto(T.porLinha([feita(bora, 1), ...Array(6).fill(feita(tira, 2.5))], 774, 40) / base, 1, 0.08, 'a grande manda');
});
caso('historico antigo (sem n) e estragado nao estraga a conta', () => {
  const base = T.porLinha([], 774, 40), um = (ms, l = 426) => T.porLinha([{ w: 774, l, v: 40, p: 1, ms }], 774, 40);
  assert(um(9e9) <= 4 * base && um(10) >= 0.25 * base && Number.isFinite(um(10, 0)));
  perto(um(T.IDA + 426 * base) / base, 1, 0.02, 'sem n nem t conta as linhas todas, lisas');
});
caso('linha continua: por ponto, e aprende', () => {
  const p = { w: 700, h: 400, vel: 40, pontos: 9000 };
  perto(T.parte([], p).laser, T.IDA + 9000 * T.percorre(40), 1, 'sem historico');
  const h = [{ k: 'linha', l: 9000, v: 40, p: 1, ms: T.IDA + 1.5 * 9000 * T.percorre(40) }];
  perto(T.parte(h, p).laser / h[0].ms, 1, 0.05, 'uma gravacao');
  assert.equal(T.porLinha(h, 774, 40), T.porLinha([], 774, 40), 'linha nao mexe no varrido');
});
caso('como se fala', () => {
  const v = [[0, 'falta', 'menos de 1 minuto', 'menos de 1 min'], [59499, 'falta', 'menos de 1 minuto', 'menos de 1 min'], [59500, 'falta', '1 minuto', '1 min'], [12 * 60000, 'faltam', '12 minutos', '12 min'],
    [3600000, 'falta', '1 hora', '1 h'], [65 * 60000, 'faltam', '1 h 05 min', '1 h 05 min'], [7200000, 'faltam', '2 horas', '2 h']];
  for (const [ms, f, l, c] of v) assert.deepEqual([T.falta(ms), T.longo(ms), T.curto(ms)], [f, l, c], String(ms));
  assert.equal(T.porVolta(new Date(2026, 0, 1, 5, 58).getTime()), 'por volta das 05:58');
  assert.equal(T.porVolta(new Date(2026, 0, 1, 1, 5).getTime()), 'por volta da 01:05');
});
const min = (r) => total(parte(r)).toFixed(1);
console.log(n, 'casos | previsto sem historico: frente', total(parte(site), parte(insta), parte(bora)).toFixed(1), 'min, verso', min(verso), 'min');
