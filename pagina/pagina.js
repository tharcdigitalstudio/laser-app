/* Pagina do cartao: palco 3D, dados da pessoa, arquivos de gravacao e pranchas de medida.
   Depende de letra.js (alfabeto), marca.js e verso.js (contornos do simbolo), grao.js (pontos), arte.js (layout e exportacao) e cena.js (WebGL). */
{
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const PI = Math.PI;
  const limita = (v, a, b) => Math.min(b, Math.max(a, v));
  const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');
  const toque = matchMedia('(pointer: coarse)');

  /* ------------------------------------------------------------------ estado */
  const exemplo = { nome: 'Seu Nome', tel: '32 90000 0000', email: 'voce@zirtuno.com' };
  const estado = { ...exemplo, fio: 'B' };
  const chave = 'zirtuno-cartao';
  const recebe = (o) => {
    if (!o || typeof o !== 'object' || o.nome === 'Ana Ribeiro') return; // exemplo antigo
    for (const k of ['nome', 'tel', 'email']) if (typeof o[k] === 'string') estado[k] = o[k].slice(0, 60);
    if (['A', 'B', 'C'].includes(o.fio)) estado.fio = o.fio;
  };
  const guarda = () => {
    try {
      localStorage.setItem(chave, JSON.stringify(estado));
    } catch {}
  };
  try {
    recebe(JSON.parse(localStorage.getItem(chave)));
  } catch {}

  /* ------------------------------------------------------------------ molas
     Amortecimento critico, solucao exata: nao passa do ponto nem explode com quadro lento. */
  const mola = (x, k, e) => ({ x, v: 0, t: x, k, e });
  const passo = (m, dt) => {
    const a = m.x - m.t;
    if (!a && !m.v) return false;
    const b = m.v + a * m.k;
    const d = Math.exp(-m.k * dt);
    m.x = m.t + (a + b * dt) * d;
    m.v = (m.v - b * m.k * dt) * d;
    if (Math.abs(m.x - m.t) < m.e && Math.abs(m.v) < m.e * 10) {
      m.x = m.t;
      m.v = 0;
      return false;
    }
    return true;
  };

  /* Para onde deslocar a luz para que o reflexo no centro da vista caia no ponto (a, b) do softbox. */
  const mira = (rx, ry, rz, a, b) => {
    const R = CenaMat(rx, ry, rz);
    const s = Math.cos(ry) < 0 ? -1 : 1;
    const n = [R[6] * s, R[7] * s, R[8] * s];
    const z = 2 * n[2] * n[2] - 1;
    return [0.956 * a - 0.292 * b - (2 * n[2] * n[0]) / z, 0.292 * a + 0.956 * b - (2 * n[2] * n[1]) / z];
  };

  /* ------------------------------------------------------------------ palco 3D */
  // [densidade de pixels, amostras por quadro]: desce um degrau quando a placa nao acompanha
  const NIVEIS = [
    [2, 3],
    [2, 2],
    [1.5, 2],
    [1.25, 1],
    [1, 1],
    [0.7, 1],
    [0.5, 1],
  ];

  class Palco {
    constructor(cv, avisa) {
      this.cv = cv;
      this.avisa = avisa;
      this.cena = new Cena(cv, false);
      const gl = this.cena.gl;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const placa = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
      const software = /swiftshader|llvmpipe|software|basic render/i.test(placa);
      this.direto = software; // sem placa de video: nada de animacao, so quadros parados e nitidos
      this.nivel = software ? 5 : toque.matches ? 2 : 1;
      this.tex = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), toque.matches || software ? 4096 : 6144);
      this.m = {
        rx: mola(0, 8, 1e-4),
        ry: mola(0, 6, 1e-4),
        rz: mola(0, 8, 1e-4),
        w: mola(130, 6, 1e-2),
        tx: mola(0, 9, 1e-3),
        ty: mola(0, 9, 1e-3),
        lx: mola(0, 6, 1e-4),
        ly: mola(0, 6, 1e-4),
        ap: mola(0, 6, 1e-3),
      };
      this.giro = 0; // meias voltas: par = frente, impar = verso
      this.perto = false;
      this.cx = this.cy = 0; // centro da vista de perto, em mm
      this.rato = null;
      this.arrasto = null;
      this.visivel = true;
      this.parado = this.amostras = this.q = this.media = this.antes = 0;
      this.fundo = [0.965, 0.969, 0.973];
      this.gestos();
      this.medir();
      new ResizeObserver(() => this.medir()).observe(cv);
      new IntersectionObserver((v) => {
        this.visivel = v[v.length - 1].isIntersecting;
        if (this.visivel) this.acorda();
      }).observe(cv);
      cv.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        cancelAnimationFrame(this.raf);
        this.raf = 0;
        this.perdido = true;
      });
      cv.addEventListener('webglcontextrestored', () => {
        this.perdido = false;
        this.cena = new Cena(cv, false);
        this.cena.arte(Arte.tela('f', this.d, this.tex), Arte.tela('b', null, this.tex));
        this.acorda();
      });
    }

    get face() {
      return Math.abs(this.giro % 2);
    }

    medir() {
      const W = this.cv.clientWidth;
      const H = this.cv.clientHeight;
      if (!W || !H) return;
      const folga = parseFloat(getComputedStyle(this.cv).marginTop) || 0; // a cena passa por baixo do titulo e dos controles
      this.px = Math.min(W * 0.88, ((H + 2 * folga) * 0.82 * 86) / 54, 780); // largura do cartao na tela
      this.w0 = (86 * W) / this.px; // largura da vista, em mm: cartao inteiro
      this.w1 = limita(20 + W / 90, 24, 34); // e de perto
      this.h0 = (this.w0 * H) / W;
      this.h1 = (this.w1 * H) / W;
      Object.assign(this, { W, H });
      this.alvos();
      this.m.w.x = this.m.w.t;
      this.acorda();
    }

    /* pose que cada mola persegue */
    alvos() {
      const { m } = this;
      const base = this.giro * PI;
      const r = this.direto && !this.perto ? null : this.rato;
      const x = r ? limita(r.x, -1, 1) : 0;
      const y = r ? limita(r.y, -1, 1) : 0;
      if (this.arrasto?.girando) return;
      if (this.perto) {
        this.cx = limita(this.cx, this.w1 / 2 - 45, 45 - this.w1 / 2);
        this.cy = limita(this.cy, Math.min(0, this.h1 / 2 - 29), Math.max(0, 29 - this.h1 / 2));
        m.w.t = this.w1;
        m.tx.t = this.cx;
        m.ty.t = this.cy;
        m.ap.t = 2.6;
        m.rx.t = -0.44 - y * 0.08;
        m.ry.t = base + 0.33 + x * 0.1;
        m.rz.t = 0.09;
        [m.lx.t, m.ly.t] = mira(m.rx.t, m.ry.t, m.rz.t, (this.face ? 0.42 : 0.28) - this.cx / 300, 0.03 - this.cy / 300);
      } else {
        m.w.t = this.w0;
        m.tx.t = m.ty.t = m.ap.t = m.rz.t = 0;
        m.lx.t = m.ly.t = 0;
        m.rx.t = -y * 0.15;
        m.ry.t = base + x * 0.2;
      }
    }

    gestos() {
      const { cv, m } = this;
      const ponto = (e) => {
        const b = cv.getBoundingClientRect();
        return { x: ((e.clientX - b.left) / b.width - 0.5) * 2, y: (0.5 - (e.clientY - b.top) / b.height) * 2 };
      };
      // de perto, o ponto do cartao que estava sob o cursor continua sob o cursor
      const segue = (p) => {
        this.cx = (p.x * (this.w0 - this.w1)) / 2;
        this.cy = (p.y * (this.h0 - this.h1)) / 2;
      };
      this.segue = segue;
      cv.addEventListener('pointerdown', (e) => {
        if (e.button || this.arrasto) return;
        this.arrasto = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          ux: e.clientX,
          ut: e.timeStamp,
          v: 0,
          rx: m.rx.x,
          ry: m.ry.x,
          cx: this.cx,
          cy: this.cy,
          giro: this.giro,
          andou: false,
          girando: false,
        };
        cv.setPointerCapture(e.pointerId);
      });
      cv.addEventListener('pointermove', (e) => {
        const a = this.arrasto;
        const mouse = e.pointerType === 'mouse';
        if (a && a.id !== e.pointerId) return;
        if (a) {
          const dx = e.clientX - a.x;
          const dy = e.clientY - a.y;
          if (!a.andou && Math.hypot(dx, dy) < 7) return;
          a.andou = true;
          if (!this.perto) {
            a.girando = true;
            m.rx.k = m.ry.k = 32;
            m.ry.t = a.ry + (dx / this.px) * PI;
            m.rx.t = limita(a.rx + dy * 0.004, -0.6, 0.6);
            const dt = e.timeStamp - a.ut;
            if (dt > 0) a.v = a.v * 0.6 + (((e.clientX - a.ux) / dt) * 1000 * PI * 0.4) / this.px;
            a.ux = e.clientX;
            a.ut = e.timeStamp;
          } else if (!mouse) {
            this.cx = a.cx - (dx * this.w1) / this.W;
            this.cy = a.cy + (dy * this.w1) / this.W;
          }
        }
        if (mouse) {
          this.rato = ponto(e);
          if (this.perto) segue(this.rato);
        }
        this.alvos();
        this.acorda();
      });
      const solta = (e, valeu) => {
        const a = this.arrasto;
        if (!a || a.id !== e.pointerId) return;
        this.arrasto = null;
        if (!a.andou) {
          if (valeu) this.lupa(!this.perto, ponto(e));
          return;
        }
        if (a.girando) {
          const embalo = e.timeStamp - a.ut < 80 ? limita(a.v, -14, 14) : 0;
          m.rx.k = 8;
          m.ry.k = 6;
          this.giro = limita(Math.round((m.ry.t + embalo * 0.16) / PI), a.giro - 1, a.giro + 1);
          this.alvos();
          this.avisa();
        }
        this.acorda();
      };
      cv.addEventListener('pointerup', (e) => solta(e, true));
      cv.addEventListener('pointercancel', (e) => solta(e, false));
      cv.addEventListener('pointerleave', (e) => {
        if (e.pointerType !== 'mouse' || this.arrasto || this.perto) return;
        this.rato = null;
        this.alvos();
        this.acorda();
      });
    }

    lado(face) {
      if (this.face !== face) this.giro += face ? 1 : -1;
      this.alvos();
      this.avisa();
      this.acorda();
    }

    lupa(liga, p) {
      this.perto = liga;
      this.cv.classList.toggle('perto', liga);
      if (liga && p) this.segue(p);
      else if (liga) this.cx = this.cy = 0;
      this.alvos();
      this.avisa();
      this.acorda();
    }

    cor(c) {
      this.fundo = c;
      this.acorda();
    }

    /* a frente muda a cada tecla: primeiro uma textura leve, depois a definitiva */
    dados(d) {
      this.d = d;
      if (!this.temVerso) this.cena.arte(null, Arte.tela('b', null, 2048));
      this.cena.arte(Arte.tela('f', d, 2048));
      this.acorda();
      clearTimeout(this.espera);
      this.espera = setTimeout(() => {
        if (this.perdido) return;
        this.cena.arte(Arte.tela('f', this.d, this.tex), this.temVerso ? null : Arte.tela('b', null, this.tex));
        this.temVerso = true;
        this.acorda();
      }, 280);
    }

    /* chega mostrando o verso e vira para a frente */
    entra() {
      const { m } = this;
      if (semMovimento.matches || this.direto || this.giro || this.perto) return;
      m.ry.x = -PI * 1.04;
      m.rx.x = 0.42;
      m.lx.x = -0.35;
      m.ry.k = m.rx.k = m.lx.k = 2.7;
      setTimeout(() => {
        m.ry.k = 6;
        m.rx.k = 8;
        m.lx.k = 6;
      }, 2600);
      this.acorda();
    }

    acorda() {
      this.amostras = 0;
      if (this.raf || !this.visivel || this.perdido || !this.W) return;
      this.t0 = 0;
      this.raf = requestAnimationFrame((t) => this.quadro(t));
    }

    /* mede o quadro e desce um degrau; se nao adiantou, o limite nao era a placa: volta e trava */
    mede(ms) {
      if (!ms) {
        this.q = this.media = 0;
        return;
      }
      this.media += (Math.min(ms, 250) - this.media) / Math.min(++this.q, 8);
      if (this.q < 8 || this.travado || this.media < 27) return;
      if (this.antes && this.media > this.antes * 0.88) {
        this.nivel--;
        this.travado = true;
      } else if (this.nivel < NIVEIS.length - 1) {
        this.antes = this.media;
        this.nivel++;
      }
      this.q = 0;
    }

    quadro(t) {
      const { m, cena } = this;
      const ms = this.t0 ? t - this.t0 : 0;
      this.t0 = t;
      const dt = semMovimento.matches || this.direto ? 9 : ms ? Math.min(0.12, ms / 1000) : 1 / 60;
      let vivo = false;
      for (const k in m) vivo = passo(m[k], dt) || vivo;
      if (vivo) {
        this.mede(ms);
        this.parado = 0;
      } else this.parado++;
      const fino = this.parado > 2;
      const [dens, spp] = fino ? (this.nivel < 4 ? [this.W < 620 ? 3 : 2, 2] : [1.25, 1]) : NIVEIS[this.nivel];
      const r = Math.min(dens, window.devicePixelRatio || 1);
      cena.size(Math.round(this.W * r), Math.round(this.H * r));
      cena.set({
        rx: m.rx.x,
        ry: m.ry.x,
        rz: m.rz.x,
        w: m.w.x,
        tx: m.tx.x,
        ty: m.ty.x,
        d: 400,
        lx: m.lx.x,
        ly: m.ly.x,
        al: 1, // aluminio: gravacao prata fosca e borda sem tinta
        edge: 1,
        ap: m.ap.x,
        g: 15 + 30 * Math.abs(Math.sin(m.ry.x)),
        bg: this.fundo,
        br: this.fundo[0] > 0.5 ? 0.15 : 0.3,
      });
      cena.render(spp);
      this.cv.classList.add('pronta');
      if (fino) this.amostras += spp;
      const meta = this.nivel < 4 ? (this.perto ? 96 : 48) : 16;
      this.raf = (vivo || this.amostras < meta) && this.visivel ? requestAnimationFrame((u) => this.quadro(u)) : 0;
    }
  }

  /* ------------------------------------------------------------------ sem WebGL: o mesmo desenho, plano */
  class Plano {
    constructor(cv, avisa) {
      this.cv = cv;
      this.avisa = avisa;
      this.face = 0;
      this.perto = false;
      this.x = cv.getContext('2d');
      cv.style.cursor = 'default';
      new ResizeObserver(() => this.pinta()).observe(cv);
      cv.classList.add('pronta');
    }
    pinta() {
      const { cv, x } = this;
      const r = window.devicePixelRatio || 1;
      const W = cv.clientWidth;
      const H = cv.clientHeight;
      if (!W || !this.d) return;
      cv.width = W * r;
      cv.height = H * r;
      const folga = parseFloat(getComputedStyle(cv).marginTop) || 0;
      const c = Math.min(W * 0.88, ((H + 2 * folga) * 0.82 * 86) / 54, 780);
      x.setTransform((c / 86) * r, 0, 0, (c / 86) * r, ((W - c) / 2) * r, ((H - (c * 54) / 86) / 2) * r);
      const preto = x.createLinearGradient(0, 0, 86, 54);
      preto.addColorStop(0, '#2b2b2c');
      preto.addColorStop(1, '#1b1c1f');
      x.shadowColor = 'rgba(0,0,0,.28)';
      x.shadowBlur = 40 * r;
      x.shadowOffsetY = 14 * r;
      x.fillStyle = preto;
      x.beginPath();
      if (x.roundRect) x.roundRect(0, 0, 86, 54, 3.2);
      else x.rect(0, 0, 86, 54);
      x.fill();
      x.shadowColor = 'transparent';
      x.fillStyle = x.strokeStyle = '#d3d5d6';
      if (this.face) Arte.verso(x);
      else Arte.frente(x, this.d);
    }
    lado(f) {
      this.face = f;
      this.avisa();
      this.pinta();
    }
    dados(d) {
      this.d = d;
      this.pinta();
    }
    lupa() {}
    cor() {}
    entra() {}
  }

  /* ------------------------------------------------------------------ pranchas */
  const svg = (id, W, H, corpo) => {
    const s = $(id);
    s.setAttribute('viewBox', `0 0 ${W} ${H}`);
    s.style.height = H + 'px';
    s.innerHTML = corpo; // so numeros e tracados calculados aqui
  };
  const gravado = (face, k, x, y, cor) => {
    const { cheio, p, pt, g } = Arte.traco(face, estado);
    const s = Math.max(Arte.s, 1 / k); // no celular a linha nao some
    return (
      `<g transform="translate(${x} ${y}) scale(${k})" stroke-linecap="round" stroke-linejoin="round">` +
      (g ? `<path d="${g}" fill="none" stroke="${cor}" stroke-width="${Math.max(0.12, 0.6 / k)}" opacity=".55"/>` : '') +
      `<path d="${cheio}" fill="${cor}"/>` +
      (p ? `<path d="${p}" fill="none" stroke="${cor}" stroke-width="${s}"/>` : '') +
      pt.map((q) => `<circle cx="${q[0]}" cy="${q[1]}" r="${s * 0.68}" fill="${cor}"/>`).join('') +
      '</g>'
    );
  };
  const linha = (x1, y1, x2, y2, cor = 'var(--tinta2)', mais = '') => `<path d="M${x1} ${y1}L${x2} ${y2}" fill="none" stroke="${cor}" ${mais}/>`;
  const cotaH = (x1, x2, y, t, abaixo) =>
    linha(x1, y, x2, y) +
    linha(x1, y - 5, x1, y + 5) +
    linha(x2, y - 5, x2, y + 5) +
    `<text x="${(x1 + x2) / 2}" y="${abaixo ? y + 19 : y - 10}" text-anchor="middle">${t}</text>`;
  const cotaV = (y1, y2, x, t, lado) =>
    linha(x, y1, x, y2) +
    linha(x - 5, y1, x + 5, y1) +
    linha(x - 5, y2, x + 5, y2) +
    `<text x="${x + lado * 11}" y="${(y1 + y2) / 2 + 4.5}" text-anchor="${lado > 0 ? 'start' : 'end'}">${t}</text>`;

  const pranchas = () => {
    const W = $('#prancha-f').clientWidth;
    if (!W) return;
    const [e, d, c, b] = [40, 34, 36, 40]; // folgas: esquerda, direita, cima, baixo
    const k = (W - e - d) / 86;
    const X = (v) => +(e + v * k).toFixed(2);
    const Y = (v) => +(c + v * k).toFixed(2);
    const H = Math.round(54 * k + c + b);
    const chapa =
      linha(X(43), Y(-2.6), X(43), Y(56.6), 'var(--tinta3)', 'stroke-dasharray="12 4 2 4"') +
      linha(X(-2.6), Y(27), X(88.6), Y(27), 'var(--tinta3)', 'stroke-dasharray="12 4 2 4"') +
      `<rect x="${X(0)}" y="${Y(0)}" width="${86 * k}" height="${54 * k}" rx="${3.2 * k}" fill="none" stroke="var(--tinta)"/>`;
    const L = Arte.linhas(estado);
    const nome = L.find((t) => t.campo === 'nome');
    const tel = L.find((t) => t.campo === 'tel');
    const fim = (t) => X(t.x + t.l.w + 1.6);
    const vao = (x1, y1, x2, y2) => `<rect x="${X(x1)}" y="${Y(y1)}" width="${(x2 - x1) * k}" height="${(y2 - y1) * k}" fill="var(--fundo)"/>`; // o eixo para antes do desenho
    let f = chapa + `<rect x="${X(9)}" y="${Y(9)}" width="${68 * k}" height="${36 * k}" fill="none" stroke="var(--tinta3)" stroke-dasharray="2 4"/>`;
    f += vao(37.6, 7.6, 54.6, 18.8);
    for (const t of L) f += vao(t.x - 1.4, t.y - t.l.H - 1.2, t.x + t.l.w + (t.campo === 'email' ? 1.4 : 8.2), t.y + 1.2);
    f += gravado('f', k, X(0), Y(0), 'var(--tinta)');
    f += cotaH(X(0), X(86), 14 + 6, '86') + cotaV(Y(0), Y(54), 24, '54', -1);
    f += cotaH(X(0), X(9), Y(54) + 12, '9', true) + cotaV(Y(45), Y(54), X(86) + 12, '9', 1);
    if (nome) f += cotaV(Y(nome.y - nome.l.H), Y(nome.y), fim(nome) + 4, nome.l.H.toFixed(1).replace('.', ','), 1);
    if (tel) f += cotaV(Y(tel.y - tel.l.H), Y(tel.y), fim(tel) + 4, tel.l.H.toFixed(1).replace('.', ','), 1);
    f += cotaV(Y(9), Y(17.4), X(48.6), '8,4', 1);
    svg('#prancha-f', W, H, f);
    const topo = 8.83;
    let v = chapa + vao(25, 7, 74, 46.6) + gravado('v', k, X(0), Y(0), 'var(--tinta)');
    v += cotaV(Y(topo), Y(topo + 36), X(66), '36', 1) + cotaV(Y(topo + 36), Y(54), X(86) + 12, '9', 1);
    v += cotaH(X(82.8), X(86), 14 + 6, 'R 3,2');
    svg('#prancha-v', W, H, v);
  };

  /* miniaturas do arquivo: preto onde o laser queima. A linha engrossa um pouco para aparecer neste tamanho */
  const mini = (face) => {
    const c = $('#mini-' + face);
    const r = Math.max(2, window.devicePixelRatio || 1);
    c.width = c.clientWidth * r;
    c.height = c.clientHeight * r;
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    const [fx, fy, , fh] = Arte.F;
    const k = c.height / fh;
    if (face === 'l' || face === 't') {
      let g = Arte.gravar(face, null, 'B', 20);
      x.imageSmoothingQuality = 'high';
      while (g.width > c.width * 2) {
        const m = document.createElement('canvas');
        m.width = g.width / 2;
        m.height = g.height / 2;
        m.getContext('2d').drawImage(g, 0, 0, m.width, m.height);
        g = m;
      }
      x.drawImage(g, 0, 0, c.width, c.height);
      return;
    }
    x.setTransform(k, 0, 0, k, -fx * k, -fy * k);
    x.fillStyle = x.strokeStyle = '#000';
    if (face === 'v') Arte.verso(x);
    else Arte.frente(x, estado, { w: { A: 0.32, B: 0.4, C: 0.5 }[estado.fio] });
  };

  /* ------------------------------------------------------------------ liga tudo */
  const avisa = () => {
    const f = palco.face;
    $(f ? '#lado-verso' : '#lado-frente').checked = true;
    $('#lupa').setAttribute('aria-pressed', palco.perto);
    $('#lupa').textContent = palco.perto ? 'Voltar' : 'Ver de perto';
    const dedo = toque.matches;
    $('#dica').textContent = palco.plano
      ? ''
      : palco.perto
        ? dedo
          ? 'Arraste para percorrer. Toque para voltar.'
          : 'Mova o mouse para percorrer. Clique para voltar.'
        : `Arraste para girar. ${dedo ? 'Toque' : 'Clique'} para ver de perto.`;
    $('#cena').setAttribute(
      'aria-label',
      f ? 'Verso do cartão: o símbolo da Zirtuno em linhas gravadas, erguido sobre um fundo de grão metálico' : `Frente do cartão: símbolo da Zirtuno, ${estado.nome}, ${estado.tel}, ${estado.email}`,
    );
  };

  let palco;
  try {
    palco = new Palco($('#cena'), avisa);
  } catch {
    const novo = $('#cena').cloneNode();
    $('#cena').replaceWith(novo);
    palco = new Plano(novo, avisa);
    palco.plano = true;
    $('#lupa').hidden = true;
  }

  const confere = () => {
    const falta = new Set();
    for (const v of [estado.nome, estado.tel, estado.email])
      for (const c of v.toUpperCase()) {
        const [letra, ...ac] = c.normalize('NFD');
        if (!/\s/.test(c) && (!Letra.G[letra] || ac.some((a) => !Letra.AC[a]))) falta.add(c);
      }
    const nomes = ['O telefone', 'O nome', 'O e‑mail'];
    const campos = [estado.tel, estado.nome, estado.email];
    const aperto = campos.map((v, i) => [nomes[i], v]).filter(([n, v]) => v && Arte.sobra(n === 'O nome' ? 'nome' : n === 'O telefone' ? 'tel' : 'email', estado) < 0);
    $('#aviso').textContent = falta.size
      ? `Não existe no alfabeto do cartão: ${[...falta].join(' ')}`
      : aperto.length
        ? `${aperto[0][0]} passa da margem. Use uma forma mais curta.`
        : estado.email === exemplo.email
          ? 'Confira o e‑mail antes de gravar.'
          : '';
  };

  let espera;
  const mudou = () => {
    palco.dados({ ...estado });
    confere();
    avisa();
    guarda();
    clearTimeout(espera);
    espera = setTimeout(() => {
      mini('f');
      pranchas();
    }, 220);
  };

  const campos = ['nome', 'tel', 'email'];
  const mostra = () => {
    for (const k of campos) $('#' + k).value = estado[k];
    $('#fio-' + estado.fio.toLowerCase()).checked = true;
  };
  for (const k of campos) {
    $('#' + k).addEventListener('input', (e) => {
      estado[k] = e.target.value;
      if (palco.face) palco.lado(0);
      mudou();
    });
  }
  for (const r of $$('input[name=lado]')) r.addEventListener('change', () => palco.lado(+r.value));
  for (const r of $$('input[name=fio]'))
    r.addEventListener('change', () => {
      estado.fio = r.value;
      mini('f');
      mini('v');
      guarda();
    });
  $('#lupa').addEventListener('click', () => palco.lupa(!palco.perto));

  /* fundo da cena igual ao da pagina, nos dois temas */
  const tema = () => {
    const c = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g);
    if (c) palco.cor(c.slice(0, 3).map((v) => v / 255));
  };
  new MutationObserver(tema).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', tema);

  /* arquivos */
  const recado = $('#recado');
  const padrao = recado.textContent;
  const downloads = (async () => (window.claude?.use ? await window.claude.use('downloads') : null))().catch(() => null);
  const semBaixar = () => {
    for (const b of $$('[data-face]')) b.hidden = true;
    recado.textContent = 'Nesta janela não dá para salvar arquivos. Abra a página no navegador, com a sua conta do Claude, para baixar.';
  };
  downloads.then((d) => d || semBaixar());
  const arquivo = (face, tipo) => {
    const quem = estado.nome
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const nome = { l: '1-lugar-do-cartao', t: '2-teste', f: `3-frente-${quem || 'cartao'}`, v: '4-verso' }[face];
    const fio = tipo === 'jpg' && 'fv'.includes(face) && estado.fio !== 'B' ? '-' + estado.fio.toLowerCase() : '';
    return `${nome}${fio}.${tipo}`;
  };
  for (const b of $$('[data-face]'))
    b.addEventListener('click', async () => {
      const { face, tipo } = b.dataset;
      b.disabled = true;
      try {
        const d = await downloads;
        if (!d) return semBaixar();
        let data;
        if (tipo === 'svg') data = new Blob([Arte.svg(face, estado)], { type: 'image/svg+xml' });
        else {
          const tela = Arte.gravar(face, estado, estado.fio, 40);
          data = await Arte.jpg(tela, Math.round((tela.height / Arte.F[3]) * 25.4)); // 60 mm de altura em todos
        }
        const filename = arquivo(face, tipo);
        await d.save({ filename, data });
        recado.textContent = `${filename} salvo.`;
      } catch (e) {
        const c = e?.code;
        if (c === 'declined') recado.textContent = padrao;
        else if (c === 'rate_limited') recado.textContent = 'Já existe um pedido aberto. Espere um instante e tente de novo.';
        else if (['bad_request', 'transform_error', 'too_large', undefined].includes(c)) recado.textContent = 'Não deu para gerar o arquivo. Tente de novo.';
        else semBaixar();
      } finally {
        b.disabled = false;
      }
    });

  const inicia = () => {
    mostra();
    tema();
    palco.dados({ ...estado });
    confere();
    avisa();
    for (const f of ['l', 't', 'f', 'v']) mini(f);
    pranchas();
  };
  inicia();
  palco.entra();

  let largura = 0;
  const redesenha = new ResizeObserver(([v]) => {
    const w = Math.round(v.contentRect.width);
    if (w === largura) return;
    largura = w;
    pranchas();
  });
  redesenha.observe($('.pranchas'));

  /* uma versao nova da pagina nao apaga o que foi digitado */
  const quente = window.claude?.hot;
  quente?.snapshot?.(() => ({ ...estado }));
  quente?.ready?.((s) => {
    if (!s || !s.nome) return;
    recebe(s);
    inicia();
  });
}
