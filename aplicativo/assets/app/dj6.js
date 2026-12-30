/* DAJA DJ6 em miniatura: WebGL2 puro, sem bibliotecas (se faltar, um desenho 2D simples).
   Medidas em mm, da folha do fabricante: 167 x 167 x 165. x = direita, y = cima, z = frente.
   window.Dj6Modelo.monta(canvas, opcoes) -> { estado('desligada'|'ligada'|'gravando'), progresso(0..1), toca(), para() }
   opcoes: { giro: angulo inicial em graus, parado: true (sem girar sozinho), protetor: false (sem o acrilico verde) } */
(function (root) {
  'use strict';
  const RAD = Math.PI / 180, H = 83.5, TOPO = 165, ZC = 10; // ZC: centro da area de trabalho
  // materiais: r, g, b (linear), aspereza, metal
  const MAT = [
    [.084, .087, .094, .52, .55], // 0 casca grafite
    [.011, .0115, .0125, .74, 0], // 1 tampa preta fosca
    [.052, .055, .060, .60, .55], // 2 suporte
    [.013, .013, .015, .40, .40], // 3 preto anodizado
    [.006, .006, .006, .95, 0],   // 4 borracha
    [.50, .51, .53, .34, 1],      // 5 metal claro
    [.55, .010, .006, .30, 0],    // 6 vermelho
    [.70, .71, .72, .60, 0],      // 7 tinta branca
    [.0015, .0015, .0015, .9, 0], // 8 vao escuro
    [.022, .023, .026, .50, 0],   // 9 botao
    [.45, .29, .08, .35, 1],      // 10 latao
  ];
  // fundo da cabeca: raso na frente, fundo atras, com a rampa vista de lado
  const fundo = (z) => (z >= 27.5 ? 90 : z <= -34.5 ? 76 : 76 + (14 * (z + 34.5)) / 62);

  /* ---------- geometria ---------- */
  // retangulo arredondado no plano (u,v): [u, v, nu, nv]; cantos na ordem (+,+) (-,+) (-,-) (+,-); cortes: pontos extras em v
  function contorno(u0, v0, u1, v1, r, cortes = [], seg = 5) {
    const R = Array.isArray(r) ? r : [r, r, r, r], p = [];
    const C = [[u1 - R[0], v1 - R[0]], [u0 + R[1], v1 - R[1]], [u0 + R[2], v0 + R[2]], [u1 - R[3], v0 + R[3]]];
    C.forEach(([cu, cv], i) => {
      for (let k = 0; k <= seg; k++) { const a = (i + k / seg) * 90 * RAD, c = Math.cos(a), s = Math.sin(a); p.push([cu + R[i] * c, cv + R[i] * s, c, s]); }
      if (i === 1) for (const z of [...cortes].reverse()) p.push([u0, z, -1, 0]);
      if (i === 3) for (const z of cortes) p.push([u1, z, 1, 0]);
    });
    return p;
  }
  const disco = (u, v, r, seg = 6) => contorno(u - r, v - r, u + r, v + r, r, [], seg);
  const EIXO = { x: (u, v, w) => [w, v, u], y: (u, v, w) => [u, w, v], z: (u, v, w) => [u, v, w] };
  function Malha() {
    const d = [];
    const vert = (p, n, m, t) => d.push(p[0], p[1], p[2], n[0], n[1], n[2], t ? t[0] : 0, t ? t[1] : 0, m);
    const tri = (a, b, c, n, m, t) => { [a, b, c].forEach((p, i) => vert(p, Array.isArray(n[0]) ? n[i] : n, m, t && t[i])); };
    const quad = (a, b, c, e, n, m, t) => {
      const q = Array.isArray(n[0]);
      tri(a, b, c, q ? [n[0], n[1], n[2]] : n, m, t && [t[0], t[1], t[2]]);
      tri(a, c, e, q ? [n[0], n[2], n[3]] : n, m, t && [t[0], t[2], t[3]]);
    };
    const W = (w, p) => (typeof w === 'function' ? w(p[0], p[1]) : w);
    // faixa entre dois contornos com o mesmo numero de pontos
    const faixa = (e, A, wa, na, B, wb, nb, m) => {
      const f = EIXO[e];
      for (let i = 0; i < A.length; i++) {
        const j = (i + 1) % A.length, a = A[i], b = A[j], c = B[j], g = B[i];
        quad(f(a[0], a[1], W(wa, a)), f(b[0], b[1], W(wa, b)), f(c[0], c[1], W(wb, c)), f(g[0], g[1], W(wb, g)),
          [f(...na(a)), f(...na(b)), f(...nb(c)), f(...nb(g))], m);
      }
    };
    const lado = (s) => (p) => [s * p[2], s * p[3], 0];
    const tampa = (e, P, w, s, m) => {
      const f = EIXO[e], n = f(0, 0, s);
      let cu = 0, cv = 0;
      for (const p of P) { cu += p[0] / P.length; cv += p[1] / P.length; }
      for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; tri(f(cu, cv, W(w, [cu, cv])), f(a[0], a[1], W(w, a)), f(b[0], b[1], W(w, b)), n, m); }
    };
    const prisma = (e, P, w0, w1, m, plano) => {
      if (plano) { // faces chapadas (aletas e serrilha)
        const f = EIXO[e];
        for (let i = 0; i < P.length; i++) {
          const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          quad(f(a[0], a[1], w0), f(b[0], b[1], w0), f(b[0], b[1], w1), f(a[0], a[1], w1), f((b[1] - a[1]) / l, (a[0] - b[0]) / l, 0), m);
        }
      } else faixa(e, P, w0, lado(1), P, w1, lado(1), m);
      tampa(e, P, w1, 1, m);
      tampa(e, P, w0, -1, m);
    };
    // placa com janela
    const moldura = (e, A, B, w0, w1, m) => {
      const c = (s) => () => [0, 0, s];
      faixa(e, A, w0, lado(1), A, w1, lado(1), m);
      faixa(e, B, w0, lado(-1), B, w1, lado(-1), m);
      faixa(e, A, w1, c(1), B, w1, c(1), m);
      faixa(e, A, w0, c(-1), B, w0, c(-1), m);
    };
    return { d, tri, quad, faixa, lado, tampa, prisma, moldura };
  }

  function monteMaquina() {
    const G = Malha(), { quad, faixa, lado, tampa, prisma, moldura } = G;
    /* cabeca */
    const cortes = [-34.5, 27.5], o = (i) => contorno(-H + i, -H + i, H - i, H - i, 11 - i, cortes, 7);
    const o0 = o(0), o1 = o(1.8), o4 = o(4.6), bx = (u, v) => fundo(v), cima = () => [0, 0, 1];
    faixa('y', o0, bx, lado(1), o0, TOPO - 1.8, lado(1), 0);
    faixa('y', o0, TOPO - 1.8, lado(1), o1, TOPO, (p) => [.25 * p[2], .25 * p[3], .97], 0);
    faixa('y', o1, TOPO, cima, o4, TOPO, cima, 9);
    faixa('y', o4, TOPO, lado(-1), o4, TOPO - 1.7, lado(-1), 9);
    tampa('y', o4, TOPO - 1.7, 1, 1);
    const zs = [-82.8, -81, -78, -72.5, -34.5, 27.5, 72.5, 78, 81, 82.8];
    const meia = (z) => { const a = Math.abs(z) - 72.5; return a <= 0 ? H - .7 : 72.5 + Math.sqrt(Math.max(0, 116 - a * a)); };
    for (let i = 1; i < zs.length; i++) {
      const a = zs[i - 1], b = zs[i], ya = fundo(a) + .4, yb = fundo(b) + .4;
      quad([-meia(a), ya, a], [meia(a), ya, a], [meia(b), yb, b], [-meia(b), yb, b], [0, -1, 0], 8);
    }
    /* botoes */
    const T = TOPO - 1.7;
    const botao = (x, z, w, h, r) => {
      tampa('y', contorno(x - w / 2 - 1.3, z - h / 2 - 1.3, x + w / 2 + 1.3, z + h / 2 + 1.3, r + 1.3), T + .06, 1, 8);
      prisma('y', contorno(x - w / 2, z - h / 2, x + w / 2, z + h / 2, r), T, T + 1.5, 9);
    };
    const seta = (x, z, dx, dz) => { const y = T + 1.56, s = 3.2; G.tri([x + dx * s, y, z + dz * s], [x - dx * s * .5 - dz * s * .8, y, z - dz * s * .5 - dx * s * .8], [x - dx * s * .5 + dz * s * .8, y, z - dz * s * .5 + dx * s * .8], [0, 1, 0], 7); };
    botao(0, 0, 13, 10.5, 2);
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      botao(dx * 18, dz * 15.5, 17, 10.5, 5.2);
      seta(dx * 18, dz * 15.5, dx, dz);
    }
    seta(-.6, 0, 1, 0);
    tampa('y', contorno(2.6, -3.1, 3.9, 3.1, .4), T + 1.56, 1, 7);
    /* selo na frente */
    tampa('z', disco(53, 101, 3.8), H + .07, 1, 5);
    tampa('z', disco(53, 101, 1.3), H + .12, 1, 9);
    /* lado direito: chave, tomada e USB */
    prisma('x', contorno(27.5, 139.8, 43.5, 152.2, 1.4), H - .2, H + 1.4, 3);
    prisma('x', contorno(29.4, 141.6, 41.6, 150.4, 1), H + 1.4, H + 2.8, 6);
    faixa('x', disco(38.4, 146, 2), H + 2.86, cima, disco(38.4, 146, 1.2), H + 2.86, cima, 7);
    tampa('x', contorno(31.3, 145.5, 35, 146.5, .3), H + 2.86, 1, 7);
    prisma('x', contorno(.8, 140, 12.2, 152, 1.2), H - .2, H + .8, 3);
    tampa('x', disco(6.5, 146, 3.5), H + .86, 1, 8);
    tampa('x', disco(6.5, 146, 1.2), H + .92, 1, 5);
    prisma('x', contorno(-17.2, 140, -3.8, 152, 1.2), H - .2, H + .9, 5);
    tampa('x', contorno(-15, 141.8, -6, 150.2, 1.8), H + .96, 1, 8);
    tampa('x', contorno(-13, 143.4, -8, 147.8, .5), H + 1.02, 1, 7);
    /* suporte em L: chapa de tras com janela, dobra e base */
    moldura('z', contorno(-70, 11.4, 70, 92, 1.5), contorno(-40.5, 31, 40.5, 72, 6), -83, -79, 2);
    for (let i = 0; i < 8; i++) {
      const pt = (k, r, x) => { const a = (k / 8) * 90 * RAD; return [x, 11.4 - r * Math.sin(a), -73 - r * Math.cos(a)]; };
      const nn = (k, s) => { const a = (k / 8) * 90 * RAD; return [0, -s * Math.sin(a), -s * Math.cos(a)]; };
      for (const [r, s] of [[10, 1], [6, -1]]) quad(pt(i, r, -70), pt(i, r, 70), pt(i + 1, r, 70), pt(i + 1, r, -70), [nn(i, s), nn(i, s), nn(i + 1, s), nn(i + 1, s)], 2);
      for (const x of [-70, 70]) quad(pt(i, 10, x), pt(i, 6, x), pt(i + 1, 6, x), pt(i + 1, 10, x), [Math.sign(x), 0, 0], 2);
    }
    moldura('y', contorno(-70, -73.2, 70, 81, [6, 6, .3, .3]), contorno(-51, -57, 51, 63, 8), 1.4, 5.4, 2);
    for (const x of [-60.5, 60.5]) for (const z of [-66, 72]) prisma('y', disco(x, z, 5.6), 0, 1.4, 4);
    return G.d;
  }

  // modulo do laser (anda em x e z): dissipador com aletas, anel de latao e a rosca do foco
  function monteModulo() {
    const G = Malha(), { prisma } = G;
    const p = [];
    for (let i = 0; i <= 12; i++) { const u = 15 - i * 2.5, v = i % 2 ? 12.4 : 15; if (i) p.push([u + 2.5, v]); p.push([u, v]); }
    p.push([-15, -15], [15, -15]);
    prisma('y', p, 70, 98, 3, true);
    prisma('y', disco(0, 0, 9, 8), 68.4, 70, 10);
    prisma('y', disco(0, 0, 4.8), 64.5, 68.4, 3);
    const k = [];
    for (let i = 0; i < 40; i++) { const a = (i / 40) * 360 * RAD, r = i % 2 ? 7.3 : 8.3; k.push([r * Math.cos(a), r * Math.sin(a)]); }
    prisma('y', k, 57, 64.5, 3, true);
    G.tampa('y', disco(0, 0, 2.6), 56.94, -1, 8);
    return G.d;
  }

  function monteExtras(protetor) {
    const cartao = Malha(), logo = Malha(), vidro = Malha(), chao = Malha(), feixe = Malha(), ponto = Malha();
    const cc = contorno(-42.8, ZC - 27, 42.8, ZC + 27, 3.2);
    cartao.faixa('y', cc, 0, cartao.lado(1), cc, .9, cartao.lado(1), 3);
    for (let i = 0; i < cc.length; i++) {
      const tri = [[0, ZC], cc[i], cc[(i + 1) % cc.length]];
      cartao.tri(...tri.map((p) => [p[0], .9, p[1]]), [0, 1, 0], 11, tri.map((p) => [(p[0] + 42.8) / 85.6, (p[1] - ZC + 27) / 54]));
    }
    // logotipo (textura) na frente
    logo.quad([-35.5, 140.5, H + .08], [35.5, 140.5, H + .08], [35.5, 123.4, H + .08], [-35.5, 123.4, H + .08], [0, 0, 1], 0, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    // protetor de acrilico: frente e lado direito, com o canto dobrado
    if (protetor) {
      const c = [[-83, 82.6, 0, 1]];
      for (let i = 0; i <= 8; i++) { const a = (i / 8) * 90 * RAD; c.push([70.6 + 12 * Math.sin(a), 70.6 + 12 * Math.cos(a), Math.sin(a), Math.cos(a)]); }
      c.push([82.6, 27.5, 1, 0], [82.6, -12, 1, 0]);
      const alto = (p) => Math.min(91.5, fundo(p[1]) + 1.5), borda = [[1, 0], [1, 0], [1, 0], [1, 0]];
      for (let i = 1; i < c.length; i++) {
        const a = c[i - 1], b = c[i], n = [[a[2], 0, a[3]], [b[2], 0, b[3]], [b[2], 0, b[3]], [a[2], 0, a[3]]];
        const f = (p, y) => [p[0], y, p[1]];
        vidro.quad(f(a, 1), f(b, 1), f(b, alto(b)), f(a, alto(a)), n, 0);
        vidro.quad(f(a, 1), f(b, 1), f(b, 2.2), f(a, 2.2), n, 0, borda);
      }
      for (const p of [c[0], c[c.length - 1]]) {
        const dx = p[3] * .9, dz = -p[2] * .9;
        vidro.quad([p[0], 1, p[1]], [p[0] + dx, 1, p[1] + dz], [p[0] + dx, alto(p), p[1] + dz], [p[0], alto(p), p[1]], [p[2], 0, p[3]], 0, borda);
      }
    }
    chao.quad([-140, -.05, -140], [140, -.05, -140], [140, -.05, 140], [-140, -.05, 140], [0, 1, 0], 0);
    feixe.quad([-4.5, .9, 0], [4.5, .9, 0], [4.5, 57, 0], [-4.5, 57, 0], [0, 0, 1], 0, [[-1, 1], [1, 1], [1, 0], [-1, 0]]);
    ponto.quad([-1, 1.05, -1], [1, 1.05, -1], [1, 1.05, 1], [-1, 1.05, 1], [0, 1, 0], 0, [[-1, -1], [1, -1], [1, 1], [-1, 1]]);
    return { cartao: cartao.d, logo: logo.d, vidro: vidro.d, chao: chao.d, feixe: feixe.d, ponto: ponto.d };
  }

  /* ---------- desenhos 2D: logotipo e a arte de exemplo do cartao ---------- */
  function desenhaLogo(c, x, y, w, cor) {
    c.save();
    c.translate(x, y); c.scale(w / 915, w / 915); c.translate(-30, -20);
    c.fillStyle = c.strokeStyle = cor;
    for (const d of [
      'M40 232 95 62H245C292 62 310 82 304 112L295 142C276 202 244 232 186 232ZM150 108 123 190H176C194 190 204 176 210 160L222 132C230 116 224 108 208 108Z',
      'M232 232 356 62H442L470 232H399L393 197H347L320 232ZM385 110 361 158H392Z',
      'M452 190H520Q546 190 554 170L571 130 668 87 633 178Q612 232 556 232H458Z',
      'M563 62H674L547 122Z',
      'M636 232 760 62H838L887 232H815L808 197H752L724 232ZM788 110 765 158H798Z',
    ]) c.fill(new Path2D(d), 'evenodd');
    c.lineWidth = 6; c.beginPath(); c.arc(912, 54, 27, 0, 7); c.stroke();
    c.font = 'bold 36px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('R', 913, 56);
    c.restore();
  }
  function telaNova(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function texturaLogo() { const t = telaNova(512, 128); const c = t.getContext('2d'); c.scale(1, 128 / (512 * 220 / 915)); desenhaLogo(c, 0, 0, 512, '#fff'); return t; }
  function arteCartao() {
    const t = telaNova(428, 270), c = t.getContext('2d');
    const barra = (x, y, w, h) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, h / 2) : c.rect(x, y, w, h); c.fill(); };
    c.strokeStyle = c.fillStyle = '#fff'; c.lineJoin = c.lineCap = 'round';
    c.lineWidth = 11; c.beginPath(); c.arc(108, 135, 58, 0, 7); c.stroke();
    c.lineWidth = 15; c.beginPath(); c.moveTo(85, 110); c.lineTo(131, 110); c.lineTo(85, 160); c.lineTo(131, 160); c.stroke();
    barra(208, 68, 176, 30); barra(208, 112, 112, 13);
    for (const [y, w] of [[164, 150], [190, 126], [216, 164]]) { barra(208, y, 12, 12); barra(232, y, w, 11); }
    return t;
  }

  /* ---------- sombreadores ---------- */
  const VS = `#version 300 es
in vec3 aP;in vec3 aN;in vec2 aT;in float aM;
uniform mat4 uMVP;uniform mat3 uRot;uniform vec3 uOff,uDir;uniform float uEsc;uniform int uModo;
out vec3 vW,vN,vM,vNm;out vec2 vT;flat out int vMat;
void main(){vec3 p=aP;if(uModo==5)p=uDir*aP.x+vec3(0.,aP.y,0.);if(uModo==6)p.xz*=uEsc;p+=uOff;
vM=p;vNm=aN;vW=uRot*p;vN=uRot*aN;vT=aT;vMat=int(aM+.5);gl_Position=uMVP*vec4(p,1.);}`;
  const FS = `#version 300 es
precision highp float;precision highp int;
in vec3 vW,vN,vM,vNm;in vec2 vT;flat in int vMat;out vec4 o;
uniform vec3 uOlho,uLaser,uLaserS,uLuz;uniform vec4 uA[11];uniform float uMet[11];uniform sampler2D uTex;
uniform float uExp,uProg,uInt,uPotencia,uClaro,uViva;uniform int uModo;
float cx(float x,float a,float b,float s){return smoothstep(a-s,a+s,x)-smoothstep(b-s,b+s,x);}
vec3 estudio(vec3 r,float a){float s=.04+a*a*.8;
 float alto=smoothstep(.62-s,.62+s,r.y);
 float jan=cx(r.x,-.92,-.34,s)*cx(r.y,-.08,.72,s)*step(-.3,r.z);
 float fita=cx(r.x,.60,.72,s*.7+.01)*cx(r.y,-.35,.80,s)*(.12/(.12+s));
 float tras=cx(r.x,-.25,.55,s)*cx(r.y,.05,.45,s)*step(r.z,-.3);
 vec3 c=mix(vec3(.05,.047,.045),vec3(.34,.36,.40),smoothstep(-.35,.6,r.y));
 return c+vec3(1.,.98,.95)*(alto*.55+jan*1.5+tras*.8)+vec3(.9,.95,1.)*fita*2.2;}
vec3 luz(vec3 alb,float asp,float met,vec3 N,vec3 V){
 vec3 K=normalize(vec3(-.55,.70,.50)),F=normalize(vec3(.90,.15,.40)),B=normalize(vec3(.45,.45,-.75));
 float nk=max(dot(N,K),0.),nf=max(dot(N,F),0.),nv=max(dot(N,V),0.);
 vec3 amb=mix(vec3(.20,.19,.185),vec3(.66,.69,.75),N.y*.5+.5);
 vec3 dif=alb*(amb+vec3(1.45,1.40,1.33)*nk+vec3(.34,.37,.42)*nf)*(1.-met*.30);
 vec3 f0=mix(vec3(.035),alb*2.2+.015,met);
 vec3 fr=f0+(max(vec3(1.-asp),f0)-f0)*pow(1.-nv,5.);
 vec3 c=dif+estudio(reflect(-V,N),asp)*fr*(1.-asp*.80);
 float e=2./(asp*asp*asp+.01);c+=f0*pow(max(dot(N,normalize(K+V)),0.),e)*(e+2.)*.035*nk;
 float borda=pow(1.-nv,3.)*clamp(dot(N,B)*.8+.45,0.,1.)*(1.-smoothstep(.4,.9,N.y));
 return c+vec3(.55,.66,.85)*borda*mix(.34,.06,uClaro);}
vec4 fim(vec3 c,float a){c*=uExp;c=c/(1.+c*.12);c=mix(vec3(dot(c,vec3(.25,.65,.10))),c,uViva);return vec4(pow(clamp(c,0.,1.),vec3(1./2.2))*a,a);}
void main(){
 if(uModo==4){vec2 q=abs(vM.xz-vec2(0.,1.))-vec2(62.,62.);float d=length(max(q,0.))+min(max(q.x,q.y),0.)-20.;
  float a=(1.-smoothstep(-28.,48.,d))*mix(.55,.30,uClaro);o=vec4(0.,0.,0.,a);return;}
 if(uModo==5){float u=vT.x,n=exp(-u*u*34.),g=exp(-u*u*4.5)*.42;float a=clamp(n+g,0.,1.)*uInt*(.80+.20*vT.y);
  vec3 c=mix(uLaserS,vec3(1.),n*.75);o=vec4(c*a,a);return;}
 if(uModo==6){float r=length(vT),n=exp(-r*r*16.),g=exp(-r*r*3.6)*.55;float a=clamp(n+g,0.,1.)*uInt*(1.-smoothstep(.75,1.,r));
  vec3 c=mix(uLaserS,vec3(1.),n*.85);o=vec4(c*a,a);return;}
 vec3 N=normalize(vN),V=normalize(uOlho-vW);
 if(uModo==3){if(dot(N,V)<0.)N=-N;float f=pow(1.-clamp(dot(N,V),0.,1.),3.);float b=step(.5,vT.x);
  float a=mix(mix(.14,.21,uClaro)+.30*f,.55,b);vec3 c=mix(vec3(.02,.46,.06),vec3(.30,.95,.38),b);
  vec3 s=estudio(reflect(-V,N),.05)*.055*(1.-b);o=vec4((pow(c,vec3(1./2.2))*a+s)*uExp,a);return;}
 if(uModo==1){float t=texture(uTex,vT).a;if(t<.01)discard;o=fim(luz(vec3(.74),.6,0.,N,V)*.92,t);return;}
 int m=min(vMat,10);vec4 M=uA[m];float met=uMet[m];vec3 alb=M.rgb;float asp=M.a;float marca=0.,nova=0.;
 if(vMat==11){alb=vec3(.0055,.0062,.0085);asp=.55;met=.30;
  float t=texture(uTex,vT).a,feito=1.-smoothstep(uProg-.006,uProg+.006,vT.y);
  if(uProg<=0.)feito=0.;if(uProg>=1.)feito=1.;marca=t*feito;nova=marca*exp(-max(uProg-vT.y,0.)*16.)*step(uProg,.999);
  alb=mix(alb,vec3(.56,.57,.58),marca);asp=mix(asp,.75,marca);met=mix(met,.2,marca);}
 vec3 c=luz(alb,asp,met,N,V);
 // sombra propria do que fica embaixo da cabeca
 if(vM.y<72.){float dentro=(1.-smoothstep(55.,95.,abs(vM.x)))*(1.-smoothstep(55.,95.,abs(vM.z)));c*=1.-.30*dentro*smoothstep(-.2,1.,vNm.y);}
 if(uPotencia>0.){vec3 L=uLuz-vM;float d2=dot(L,L);float k=max(dot(vNm,L*inversesqrt(d2)),0.)*.75+.25;c+=(alb*1.6+.012)*uLaser*uPotencia*k*320./(d2+160.);}
 c+=uLaser*nova*1.3;
 o=fim(c,1.);}`;

  /* ---------- montagem ---------- */
  const vivos = new Set();
  function monta(cv, op = {}) {
    for (const i of [...vivos]) if (i.cv === cv || !i.cv.isConnected) i.api.para(i.cv === cv);
    let estado = 'desligada', prog = 0, gl = null, c2 = null, P = null, B = {}, U = {}, tex = [];
    let raf = 0, ult = 0, relogio = 0, sweep = 0, visivel = true, coberto = false, vigia = 0, morto = false;
    let giro = (op.giro ?? -32) * RAD, vel = 0, arraste = null, voltaDe = 0, inter = 0, pot = 0, exp = .8;
    let laser = [0, .7, 1], laserS = [.15, .85, .95], claro = 0, mx = 0, mz = ZC, iw = 0, ih = 0;
    const casa = giro, reduz = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    const VOLTA = 36; // segundos por volta; parada, a maquina da uma volta e descansa de frente

    function lerCores() {
      if (!cv.isConnected) return;
      const cs = getComputedStyle(cv), t = telaNova(1, 1).getContext('2d', { willReadFrequently: true });
      const ler = (v) => { t.clearRect(0, 0, 1, 1); t.fillStyle = '#25d9f2'; t.fillStyle = v; t.fillRect(0, 0, 1, 1); return [...t.getImageData(0, 0, 1, 1).data].slice(0, 3).map((x) => x / 255); };
      laserS = ler(cs.getPropertyValue('--laser').trim() || '#25d9f2');
      laser = laserS.map((x) => Math.pow(x, 2.2));
      const f = ler(cs.getPropertyValue('--fundo').trim() || '#000');
      claro = f[0] * .3 + f[1] * .6 + f[2] * .1 > .5 ? 1 : 0;
    }

    function inicia() {
      const sh = (tipo, s) => { const h = gl.createShader(tipo); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); return h; };
      P = gl.createProgram();
      gl.attachShader(P, sh(gl.VERTEX_SHADER, VS));
      gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS));
      ['aP', 'aN', 'aT', 'aM'].forEach((n, i) => gl.bindAttribLocation(P, i, n));
      gl.linkProgram(P);
      if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(P));
      gl.useProgram(P);
      U = {};
      for (const n of 'uMVP uRot uOff uDir uEsc uModo uOlho uLaser uLaserS uLuz uA uMet uTex uExp uProg uInt uPotencia uClaro uViva'.split(' ')) U[n] = gl.getUniformLocation(P, n);
      gl.uniform4fv(U.uA, MAT.flatMap((m) => m.slice(0, 4)));
      gl.uniform1fv(U.uMet, MAT.map((m) => m[4]));
      const malhas = Object.assign({ maquina: monteMaquina(), modulo: monteModulo() }, monteExtras(op.protetor !== false));
      B = {};
      for (const k in malhas) {
        const d = new Float32Array(malhas[k]), vao = gl.createVertexArray(), buf = gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
        [[3, 0], [3, 12], [2, 24], [1, 32]].forEach(([n, off], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, off); });
        B[k] = { vao, buf, n: d.length / 9 };
      }
      tex = [texturaLogo(), arteCartao()].map((img) => {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
      });
    }

    function mede() {
      const k = Math.min(2, root.devicePixelRatio || 1), w = Math.round(cv.clientWidth * k), h = Math.round(cv.clientHeight * k);
      if (w && h && (w !== iw || h !== ih)) { cv.width = iw = w; cv.height = ih = h; }
      return !!(cv.clientWidth && cv.clientHeight);
    }

    function pinta3d() {
      const asp = iw / ih, fi = 15 * RAD, D = 900, cg = Math.cos(giro), sg = Math.sin(giro), cf = Math.cos(fi), sf = Math.sin(fi);
      // enquadra a maquina em qualquer giro
      const f = Math.min((D - 70) / 122, asp * (D - 70) / 125), n = 400, far = 1500, cy = 73;
      const A = (far + n) / (n - far), Bz = (2 * far * n) / (n - far);
      // projecao * recuo * inclinacao * centro * giro (colunas)
      const vm = [cg, sf * sg, -cf * sg, 0, cf, sf, sg, -sf * cg, cf * cg, -0, -cf * cy, -sf * cy - D];
      const V = [[cg, sf * sg, -cf * sg], [0, cf, sf], [sg, -sf * cg, cf * cg], [0, -cf * cy, -sf * cy - D]];
      const mvp = [];
      V.forEach((c, i) => mvp.push(c[0] * f / asp, c[1] * f, c[2] * A + (i === 3 ? Bz : 0), -c[2]));
      gl.viewport(0, 0, iw, ih);
      gl.clearColor(0, 0, 0, 0);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(P);
      gl.uniformMatrix4fv(U.uMVP, false, mvp);
      gl.uniformMatrix3fv(U.uRot, false, [cg, 0, -sg, 0, 1, 0, sg, 0, cg]);
      gl.uniform3f(U.uOlho, 0, cy + D * sf, D * cf);
      gl.uniform3fv(U.uLaser, laser);
      gl.uniform3fv(U.uLaserS, laserS);
      gl.uniform3f(U.uDir, cg, 0, sg);
      gl.uniform3f(U.uLuz, mx, 5, mz);
      gl.uniform1f(U.uPotencia, pot);
      gl.uniform1f(U.uExp, exp);
      gl.uniform1f(U.uViva, estado === 'desligada' ? .55 : 1);
      gl.uniform1f(U.uClaro, claro);
      gl.uniform1f(U.uProg, prog);
      const passa = (k, modo, off, t) => {
        const b = B[k];
        if (!b.n) return;
        gl.uniform1i(U.uModo, modo);
        gl.uniform3fv(U.uOff, off || [0, 0, 0]);
        if (t !== undefined) gl.bindTexture(gl.TEXTURE_2D, tex[t]);
        gl.bindVertexArray(b.vao);
        gl.drawArrays(gl.TRIANGLES, 0, b.n);
      };
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      passa('chao', 4);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      passa('maquina', 0);
      passa('modulo', 0, [mx, 0, mz]);
      if (estado !== 'desligada' || prog > 0) passa('cartao', 0, null, 1);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      passa('logo', 1, null, 0);
      const grav = estado === 'gravando';
      if (estado !== 'desligada') {
        const pisca = grav && !reduz.matches ? 1 + .12 * Math.sin(relogio * 47) * Math.sin(relogio * 29) : 1;
        gl.uniform1f(U.uInt, 1);
        gl.uniform1f(U.uEsc, grav ? 10 * pisca : 7);
        passa('ponto', 6, [mx, 0, mz]);
        if (grav) { gl.uniform1f(U.uInt, .95 * pisca); passa('feixe', 5, [mx, 0, mz]); }
      }
      passa('vidro', 3);
      gl.bindVertexArray(null);
    }

    // sem WebGL2: a mesma maquina de frente, em traco limpo
    function pinta2d() {
      const c = c2, k = Math.min(iw / 250, ih / 185), liga = estado !== 'desligada';
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, iw, ih);
      c.setTransform(k, 0, 0, -k, iw / 2, ih / 2 + 83 * k);
      const rr = (x0, y0, x1, y1, r, cor) => { c.beginPath(); c.roundRect ? c.roundRect(x0, y0, x1 - x0, y1 - y0, r) : c.rect(x0, y0, x1 - x0, y1 - y0); c.fillStyle = cor; c.fill(); };
      rr(-70, 4, 70, 92, 4, '#45484e');
      c.globalCompositeOperation = 'destination-out';
      rr(-40.5, 31, 40.5, 72, 6, '#000');
      c.globalCompositeOperation = 'source-over';
      rr(-70, 1, 70, 6, 2, '#5a5e65');
      rr(-61, 0, -51, 2, 1, '#111'); rr(51, 0, 61, 2, 1, '#111');
      if (liga || prog > 0) { rr(-43, 6, 43, 10, 1.5, '#15171c'); c.fillStyle = '#c9ccd0'; c.fillRect(-36, 7.4, 72 * prog, 1.4); }
      rr(mx - 15, 70, mx + 15, 98, 2, '#1b1c20');
      rr(mx - 8, 57, mx + 8, 65, 1.5, '#33363c'); rr(mx - 5, 64, mx + 5, 71, 0, '#8d6a2c');
      const cor = `rgb(${laserS.map((x) => Math.round(x * 255))})`;
      if (estado === 'gravando') { c.strokeStyle = cor; c.lineCap = 'round'; c.globalAlpha = .35; c.lineWidth = 7; c.beginPath(); c.moveTo(mx, 57); c.lineTo(mx, 10); c.stroke(); c.globalAlpha = 1; c.lineWidth = 2; c.stroke(); }
      if (liga) { c.fillStyle = cor; c.beginPath(); c.arc(mx, 10, estado === 'gravando' ? 3.5 : 2, 0, 7); c.fill(); }
      const g = c.createLinearGradient(-H, 0, H, 0);
      g.addColorStop(0, '#6b6f76'); g.addColorStop(.6, '#55585f'); g.addColorStop(1, '#45484e');
      rr(-H, 90, H, TOPO, 9, g);
      rr(-H + 3, TOPO - 3, H - 3, TOPO, 1, '#1b1c1f');
      rr(H - 1, 141, H + 3, 151, 1, '#c8261c');
      c.fillStyle = '#c9ccd0'; c.beginPath(); c.arc(53, 101, 3.6, 0, 7); c.fill();
      c.scale(1, -1);
      desenhaLogo(c, -35.5, -140.5, 71, '#fff');
    }

    function desenha() {
      if (morto || !cv.isConnected || !mede()) return;
      if (c2) pinta2d(); else if (gl && !gl.isContextLost() && P) pinta3d();
    }
    const podeAnimar = () => !morto && visivel && !coberto && !document.hidden && cv.isConnected;
    function pede() { if (!raf && podeAnimar()) { ult = 0; raf = requestAnimationFrame(quadro); } }
    function quadro(t) {
      raf = 0;
      if (!podeAnimar()) return;
      if (!ult) ult = t - 34;
      if (t - ult < 30 && !arraste) { raf = requestAnimationFrame(quadro); return; }
      const dt = Math.min(.1, (t - ult) / 1000);
      ult = t;
      if (passo(dt)) raf = requestAnimationFrame(quadro);
      desenha();
    }
    // avanca a animacao; devolve false quando nao ha mais o que mexer
    function passo(dt) {
      const calma = reduz.matches, grav = estado === 'gravando', suave = calma ? 1 : 1 - Math.exp(-dt * 6);
      relogio += dt;
      let segue = false;
      const alvoE = estado === 'desligada' ? .8 : 1, alvoP = grav ? .9 : estado === 'ligada' ? .12 : 0;
      exp += (alvoE - exp) * suave; pot += (alvoP - pot) * suave;
      if (Math.abs(alvoE - exp) > .004 || Math.abs(alvoP - pot) > .004) segue = true; else { exp = alvoE; pot = alvoP; }
      // modulo: varre a linha e desce com o progresso
      let ax = 0, az = ZC;
      if (grav) {
        if (!calma) { sweep += dt * 1.5; segue = true; }
        const t = calma ? .25 : sweep % 1;
        ax = (Math.abs(t * 2 - 1) * 2 - 1) * -35;
        az = ZC - 22 + 44 * prog;
      }
      const sm = grav ? 1 - Math.exp(-dt * 14) : suave;
      mx += (ax - mx) * (calma ? 1 : sm); mz += (az - mz) * (calma ? 1 : sm);
      if (Math.abs(ax - mx) > .1 || Math.abs(az - mz) > .1) segue = true;
      // giro
      if (arraste) return true;
      if (Math.abs(vel) > .05 && !calma) { giro += vel * dt; vel *= Math.exp(-dt * 3.2); voltaDe = 0; inter = relogio; return true; }
      vel = 0;
      if (calma || op.parado) return segue;
      const perto = (a) => Math.atan2(Math.sin(a - giro), Math.cos(a - giro));
      if (relogio - inter < 2.2) return true;
      if (grav) { giro += perto(casa + .30 * Math.sin(relogio * .42)) * (1 - Math.exp(-dt * 1.6)); return true; }
      if (voltaDe < VOLTA) { const v = 360 / VOLTA * RAD * Math.min(1, voltaDe / 1.5 + .15); giro += v * dt; voltaDe += dt; return true; }
      const falta = perto(casa);
      if (Math.abs(falta) > .004) { giro += falta * (1 - Math.exp(-dt * 1.4)); return true; }
      return segue;
    }
    function acorda(deNovo) {
      if (deNovo) { voltaDe = 0; inter = relogio - 1.6; }
      if (reduz.matches || op.parado) passo(1);
      desenha();
      pede();
    }

    /* eventos */
    const escuta = [], ouve = (alvo, ev, f, o) => { alvo.addEventListener(ev, f, o); escuta.push(() => alvo.removeEventListener(ev, f, o)); };
    cv.style.touchAction = 'pan-y'; // arrastar de lado gira; para cima e para baixo rola a tela
    cv.style.transition = 'opacity .4s';
    ouve(cv, 'pointerdown', (e) => { arraste = { x: e.clientX, t: e.timeStamp }; vel = 0; try { cv.setPointerCapture(e.pointerId); } catch {} pede(); });
    ouve(cv, 'pointermove', (e) => {
      if (!arraste) return;
      const d = (e.clientX - arraste.x) * .012, dt = Math.max(8, e.timeStamp - arraste.t) / 1000;
      giro += d; vel = Math.max(-7, Math.min(7, d / dt)); arraste = { x: e.clientX, t: e.timeStamp };
      if (c2) return;
      pede();
    });
    const solta = (e) => { if (!arraste) return; if (e.timeStamp - arraste.t > 90) vel = 0; arraste = null; inter = relogio; voltaDe = 0; desenha(); pede(); };
    ouve(cv, 'pointerup', solta);
    ouve(cv, 'pointercancel', solta);
    ouve(document, 'visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else acorda(); });
    const io = root.IntersectionObserver && new IntersectionObserver((es) => {
      const v = es[es.length - 1].isIntersecting;
      if (v && !visivel) voltaDe = 0;
      visivel = v;
      if (v) { lerCores(); acorda(); } else { cancelAnimationFrame(raf); raf = 0; }
    });
    io && io.observe(cv);
    const ro = root.ResizeObserver && new ResizeObserver(() => desenha());
    ro && ro.observe(cv);
    const mo = new MutationObserver(() => { lerCores(); desenha(); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema', 'class', 'style'] });
    // coberta por uma folha ou um aviso grande: para de desenhar
    vigia = setInterval(() => {
      if (!visivel || document.hidden || !cv.isConnected) return;
      const r = cv.getBoundingClientRect(), p = cv.parentElement;
      // coberta so quando os tres pontos caem em outra coisa
      const c = !!r.width && [.2, .5, .8].every((f) => { const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * f); return !e || (e !== cv && !(p && p.contains(e))); });
      if (c !== coberto) { coberto = c; if (!c) pede(); }
    }, 600);
    ouve(cv, 'webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; P = null; });
    ouve(cv, 'webglcontextrestored', () => { inicia(); acorda(); });

    gl = cv.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (gl) {
      if (gl.isContextLost()) setTimeout(() => !morto && cv.__dj6 && cv.__dj6.restoreContext(), 60); // remontada depois de para()
      else inicia();
      cv.style.cursor = 'grab';
    } else c2 = cv.getContext('2d');

    const api = {
      estado(e) {
        if (morto) return;
        e = e === 'ligada' || e === 'gravando' ? e : 'desligada';
        lerCores();
        cv.style.opacity = e === 'desligada' ? '.86' : '';
        if (e === estado) return desenha();
        estado = e;
        acorda(true);
      },
      progresso(p) {
        if (morto) return;
        p = Math.max(0, Math.min(1, +p || 0));
        if (p === prog) return;
        prog = p;
        if (!raf) acorda();
      },
      toca() { if (morto) return; lerCores(); iw = ih = 0; coberto = false; acorda(); },
      para(manter) {
        if (morto) return;
        morto = true;
        vivos.delete(eu);
        cancelAnimationFrame(raf);
        clearInterval(vigia);
        io && io.disconnect(); ro && ro.disconnect(); mo.disconnect();
        escuta.forEach((f) => f());
        if (gl && !gl.isContextLost()) {
          for (const k in B) { gl.deleteVertexArray(B[k].vao); gl.deleteBuffer(B[k].buf); }
          tex.forEach((t) => gl.deleteTexture(t));
          gl.deleteProgram(P);
          const x = !manter && gl.getExtension('WEBGL_lose_context');
          if (x) { cv.__dj6 = x; cv.addEventListener('webglcontextlost', (e) => e.preventDefault(), { once: true }); x.loseContext(); }
        }
      },
    };
    const eu = { cv, api };
    vivos.add(eu);
    lerCores();
    cv.style.opacity = '.86';
    acorda(true);
    return api;
  }

  root.Dj6Modelo = { monta };
})(window);
