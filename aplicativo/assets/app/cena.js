/* A chapa em 3D: metal, tinta e luz que acompanha o celular. WebGL2, um passe so, desenha apenas quando algo muda.
   Serve qualquer chapa: largura, altura, canto e cor. */
(function (root) {
  const T = 0.35, // meia espessura
    E = 0.05; // um ponto do laser, em mm
  /* cor da capa e da marca, em luz linear. met: 0 e tinta, 1 e metal nu */
  const CORES = {
    preto: { nome: 'Preto', capa: [0.004, 0.0042, 0.0047], met: 0, marca: [0.46, 0.465, 0.472], mm: 1, amostra: '#1b1c1f' },
    grafite: { nome: 'Grafite', capa: [0.032, 0.034, 0.038], met: 0.15, marca: [0.47, 0.475, 0.482], mm: 1, amostra: '#4a4e54' },
    azul: { nome: 'Azul', capa: [0.004, 0.018, 0.085], met: 0.2, marca: [0.46, 0.47, 0.49], mm: 1, amostra: '#1c3d82' },
    verde: { nome: 'Verde', capa: [0.004, 0.035, 0.019], met: 0.2, marca: [0.46, 0.475, 0.47], mm: 1, amostra: '#17503a' },
    vinho: { nome: 'Vinho', capa: [0.062, 0.004, 0.01], met: 0.2, marca: [0.47, 0.465, 0.467], mm: 1, amostra: '#6a1420' },
    dourado: { nome: 'Dourado', capa: [0.42, 0.265, 0.075], met: 0.85, marca: [0.62, 0.62, 0.61], mm: 0.7, amostra: '#c19a4b' },
    prata: { nome: 'Prata', capa: [0.42, 0.425, 0.432], met: 1, marca: [0.035, 0.033, 0.032], mm: 0, amostra: '#b9bdc2', escura: true },
  };
  const VS = `#version 300 es
in vec3 a;in vec3 n;in float f;
uniform mat3 uR;uniform vec3 uFoco;uniform vec2 uEscala;uniform float uD,uDesce;
out vec3 vP,vN,vW;flat out int vF;
void main(){vec3 w=uR*(a-uFoco);vP=a;vN=uR*n;vW=w;vF=int(f);float z=uD-w.z;gl_Position=vec4(w.xy*uEscala*uD-vec2(0.,uDesce*z),0.,z);}`;
  const FS = `#version 300 es
precision highp float;precision highp int;
in vec3 vP,vN,vW;flat in int vF;out vec4 o;
uniform sampler2D uTF,uTV,uTE,uTM;uniform vec2 uL;uniform float uD,uPx,uVarre;uniform int uSel;uniform vec4 uCaixa;
uniform vec3 uCh,uCor,uMarca,uLaser;uniform vec2 uMet;uniform vec4 uMa,uMb;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 vn(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f),d=6.*f*(1.-f);float a=h21(i),b=h21(i+vec2(1,0)),c=h21(i+vec2(0,1)),e=h21(i+vec2(1,1));
  return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+e)*u.x*u.y,d*(vec2(b-a,c-a)+(a-b-c+e)*u.yx));}
float cx(float x,float a,float b,float s){return smoothstep(a-s,a+s,x)-smoothstep(b-s,b+s,x);}
// estudio: uma janela grande, uma faixa fina e um rebatedor baixo; r = quanto a superficie espalha
vec3 env(vec3 p,vec3 d,float r){
  if(d.z<.04)return vec3(.05);
  vec2 q=p.xy/280.+d.xy/d.z+uL;q=mat2(.956,-.292,.292,.956)*q;float s=.05+r*1.3;
  float a=cx(q.x,-1.05,.36,s+.05)*cx(q.y,-.235,.62,s+.04);a*=.74+.42*exp(-dot(q-vec2(-.3,.16),q-vec2(-.3,.16))*3.2);
  float b=cx(q.x,.60,.665,s*.5+.01)*cx(q.y,-.75,.85,.2+s)*(.085/(.085+s*.8));
  float c=cx(q.y,-.60,-.50,s*.6+.02)*cx(q.x,-1.,.55,.3+s)*(.10/(.10+s*.8));
  float g=.045+.06*smoothstep(-1.3,1.3,q.y-.35*q.x);
  return vec3(1.,.996,.988)*a*1.15+vec3(.94,.975,1.)*b*2.6+vec3(1.,.985,.96)*c*.8+vec3(.92,.96,1.)*g;}
void main(){
  vec3 N=normalize(vN),V=normalize(vec3(0,0,uD)-vW),K=normalize(vec3(-.35,.5,.8));
  if(vF==2){vec3 r=reflect(-V,N);vec3 c=env(vW,r,.3)*.8+vec3(.30,.302,.306)*(.4+.6*max(0.,dot(N,K)));o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);return;}
  bool fr=vF==0;vec2 m=vec2(fr?vP.x+uCh.x:uCh.x-vP.x,uCh.y-vP.y),uv=m/(2.*uCh.xy);ivec2 tm=textureSize(uTF,0);
  float pt=.05/uPx;                                     // tamanho de um ponto do laser na tela, em pixels
  float a=fr?texture(uTF,uv,-.6).r:texture(uTV,uv,-.6).r;
  if(pt>1.1){                                           // de perto, o feixe redondo arredonda os degraus da grade
    vec2 e=.55/vec2(tm);float s=0.,p=0.;for(int j=-2;j<3;j++)for(int i=-2;i<3;i++){vec2 q=vec2(i,j);float k=exp(-dot(q,q)*.30);vec2 w=uv+q*e;s+=k*(fr?textureLod(uTF,w,0.).r:textureLod(uTV,w,0.).r);p+=k;}
    a=mix(a,smoothstep(.5-.62/pt,.5+.62/pt,s/p),smoothstep(1.1,2.2,pt));}
  if(uMb.w>.5&&(uMb.w<1.5)==fr){                        // a parte que o dedo esta movendo, por cima
    vec2 q=m-uMa.xy-uMa.zw;q=vec2(q.x*uMb.y+q.y*uMb.z,-q.x*uMb.z+q.y*uMb.y)/uMb.x+uMa.xy;vec2 w=q/(2.*uCh.xy);
    if(w.x>0.&&w.y>0.&&w.x<1.&&w.y<1.)a=max(a,texture(uTM,w,-.6).r);}
  ivec2 px=clamp(ivec2(m/.05),ivec2(0),tm-1);int id=int((fr?texelFetch(uTF,px,0):texelFetch(uTV,px,0)).g*255.+.5);
  float perto=smoothstep(1.2,5.,pt);
  vec3 g1=vn(m*9.),g2=vn(mat2(.8,.6,-.6,.8)*m*21.);vec2 gr=(g1.yz*.5+g2.yz*.5)*(.03+.05*perto);
  vec3 nc=normalize(N+vec3(gr,0.)),nm=normalize(N+vec3((vn(m*vec2(2.,46.)).yz)*vec2(.0,.02)*(.4+perto),0.));
  float cc=max(0.,dot(V,nc)),dif=.35+.65*max(0.,dot(nc,K)),dm=.42+.58*max(0.,dot(nm,K));
  vec3 rm=env(vW,reflect(-V,nm),.42);
  vec3 tinta=uCor*dif*1.5+env(vW,reflect(-V,nc),.30)*(.040+.96*pow(1.-cc,5.))*.34;
  vec3 nu=uCor*dm*(.95+.1*(g2.x-.5))+rm*.44*mix(vec3(1.),uCor/max(max(uCor.r,uCor.g),max(uCor.b,.001)),.85);
  vec3 capa=mix(tinta,nu,uMet.x);
  vec3 metal=uMarca*mix(dif,dm*(.95+.1*(g2.x-.5)),uMet.y)+rm*mix(.03,.44,uMet.y);
  vec2 qb=abs(m-uCh.xy)-(uCh.xy-uCh.z);float bd=length(max(qb,0.))+min(max(qb.x,qb.y),0.)-uCh.z;  // distancia ate a beira da chapa
  float chanfro=smoothstep(-.20-uPx,-.20,bd);
  float est=uSel>=0?(id==uSel?1.:.42):1.,vis=1.;
  if(id>0){float e=texelFetch(uTE,ivec2(id,0),0).r;
    if(e<.2)vis=.13;else if(e<.8){float d=m.y-uVarre;vis=d<0.?1.:.13;}}
  vec3 c=mix(capa,mix(capa,metal,vis),a*est+(1.-est)*a*.35*step(.01,1.-est));
  c=mix(c,vec3(.34,.345,.35)*dif+env(vW,reflect(-V,normalize(N+vec3((m-uCh.xy)*vec2(.012,-.018),0.))),.3)*.4,chanfro*.85);
  if(uVarre>-1.){float d=abs(m.y-uVarre);float dentro=cx(m.x,uCaixa.x,uCaixa.z,.4),brilho=exp(-d*d/.02)*dentro*1.1+exp(-d*1.6)*dentro*.16;c+=uLaser*brilho;}
  c=c/(1.+max(0.,max(c.r,max(c.g,c.b))-.8)*.6);
  o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}`;
  const VSS = `#version 300 es
in vec2 a;out vec2 v;uniform vec4 uQ;uniform vec2 uTela;void main(){v=uQ.xy+a*uQ.zw;gl_Position=vec4(v/uTela*2.,0.,1.);}`;
  const FSS = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform vec4 uS;uniform float uF,uB;
void main(){vec2 q=abs(v-uS.xy)-uS.zw+uB*.5;float d=length(max(q,0.))+min(max(q.x,q.y),0.);float k=1.-smoothstep(-uB,uB,d-uB*.5);o=vec4(0.,0.,0.,k*k*uF);}`;

  const rot = (rx, ry) => {
    const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry);
    return [c, b * d, -a * d, 0, a, b, d, -b * c, a * c]; // Rx * Ry, por colunas
  };
  const mola = (v = 0) => ({ v, alvo: v, d: 0 });
  const PADRAO = { w: 86, h: 54, r: 3.2, cor: 'preto' };

  class Cena {
    constructor(cv, aoTocar) {
      this.cv = cv;
      this.aoTocar = aoTocar || (() => {});
      this.rx = mola();
      this.ry = mola();
      this.z = mola(1);
      this.fx = mola();
      this.fy = mola();
      this.lx = mola();
      this.ly = mola();
      this.inc = mola(1); // quanto a chapa balanca com o celular
      this.viva = mola(1); // em viagem, nem balanca nem muda de luz
      this.sy = mola(); // deslize da camera quando o palco muda de altura, em pixels
      this.quieta = false; // em viagem entre a lista e a tela: nao balanca
      this.pressa = 1;
      this.verso = false;
      this.sel = -1;
      this.est = new Uint8Array(256).fill(255); // 255 gravada, 128 gravando, 0 falta
      this.varre = -9;
      this.ch = { ...PADRAO };
      this.caixa = [0, 0, 86, 54];
      this.folga = [0.07, 0.1]; // respiro dos lados e em cima e embaixo, em fracao da tela
      this.escuro = false;
      this.laser = [0, 0.62, 0.78];
      this.topo = 0; // faixa de cima coberta pelo cabecalho: a chapa se centra no que sobra
      this.move = null;
      const gl = cv.getContext('webgl2', { antialias: true, alpha: true, depth: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
      this.gl = gl;
      if (gl) this.prepara();
      else this.c2 = cv.getContext('2d'); // sem 3D, mostra a chapa de frente
      cv.addEventListener('webglcontextlost', (e) => e.preventDefault());
      cv.addEventListener('webglcontextrestored', () => {
        this.prepara();
        if (this.faces) this.pinta(...this.faces);
      });
    }
    /* na tela: acompanha o tamanho e o dedo. Sem isto, serve so para tirar fotos */
    naTela() {
      new ResizeObserver(() => this.mede()).observe(this.cv);
      this.mede();
      this.dedo();
      return this;
    }
    prog(v, f) {
      const gl = this.gl,
        p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
        const h = gl.createShader(t);
        gl.shaderSource(h, s);
        gl.compileShader(h);
        if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h));
        gl.attachShader(p, h);
      }
      ['a', 'n', 'f'].forEach((q, i) => gl.bindAttribLocation(p, i, q));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
        const k = gl.getActiveUniform(p, i).name.replace('[0]', '');
        u[k] = gl.getUniformLocation(p, k);
      }
      return { p, u };
    }
    prepara() {
      const gl = this.gl;
      this.p = this.prog(VS, FS);
      this.ps = this.prog(VSS, FSS);
      this.vb = gl.createBuffer();
      this.va = gl.createVertexArray();
      gl.bindVertexArray(this.va);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
      [[0, 3, 0], [1, 3, 12], [2, 1, 24]].forEach(([i, k, o]) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, k, gl.FLOAT, false, 28, o);
      });
      this.vs = gl.createVertexArray();
      gl.bindVertexArray(this.vs);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.tex = [null, null, null, null];
      this.tex[2] = gl.createTexture();
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.tex[2]);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, 256, 1);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      this.forma();
      this.panos();
    }
    /* contorno arredondado; duas faces e a borda */
    forma() {
      const gl = this.gl,
        { w: W, h: H, r } = this.ch,
        R = Math.max(0.05, Math.min(r, W / 2, H / 2)),
        c = [],
        n = R > 6 ? 40 : 14;
      for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]])
        for (let i = 0; i <= n; i++) {
          const a = ((a0 + (90 * i) / n) * Math.PI) / 180;
          c.push([sx * (W / 2 - R) + R * Math.cos(a), sy * (H / 2 - R) + R * Math.sin(a), Math.cos(a), Math.sin(a)]);
        }
      const v = [];
      for (const [z, f] of [[T, 0], [-T, 1]])
        for (let i = 0; i < c.length; i++) {
          const a = c[i],
            b = c[(i + 1) % c.length];
          for (const q of f ? [[0, 0], b, a] : [[0, 0], a, b]) v.push(q[0], q[1], z, 0, 0, f ? -1 : 1, f);
        }
      for (let i = 0; i < c.length; i++) {
        const a = c[i],
          b = c[(i + 1) % c.length];
        for (const [q, z] of [[a, -T], [b, -T], [b, T], [a, -T], [b, T], [a, T]]) v.push(q[0], q[1], z, q[2], q[3], 0, 2);
      }
      this.nv = v.length / 7;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    }
    get pw() {
      return Math.round(this.ch.w / E);
    }
    get ph() {
      return Math.round(this.ch.h / E);
    }
    /* frente, verso e a parte que o dedo move: um ponto do laser por pixel */
    panos() {
      const gl = this.gl,
        af = gl.getExtension('EXT_texture_filter_anisotropic'),
        n = Math.floor(Math.log2(Math.max(this.pw, this.ph))) + 1;
      for (const i of [0, 1, 3]) {
        if (this.tex[i]) gl.deleteTexture(this.tex[i]);
        const t = (this.tex[i] = gl.createTexture());
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texStorage2D(gl.TEXTURE_2D, n, i === 3 ? gl.R8 : gl.RG8, this.pw, this.ph);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (af) gl.texParameterf(gl.TEXTURE_2D, af.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      }
    }
    chapa(c) {
      const a = this.ch,
        b = { ...PADRAO, ...c };
      if (a.w === b.w && a.h === b.h && a.r === b.r && a.cor === b.cor) return;
      const mudou = a.w !== b.w || a.h !== b.h;
      this.ch = b;
      if (mudou) this.faces = null;
      if (this.gl) {
        this.forma();
        if (mudou) this.panos();
      }
      if (this.assentada) this.assentada.base = this.base;
      this.pede();
    }
    /* cada face e um mapa com dois canais: metal e numero da parte */
    pinta(frente, verso) {
      this.faces = [frente || this.faces?.[0], verso || this.faces?.[1]];
      this.selo = (this.selo || 0) + 1;
      const gl = this.gl;
      if (gl)
        [frente, verso].forEach((d, i) => {
          if (!d) return;
          gl.activeTexture(gl.TEXTURE0 + i);
          gl.bindTexture(gl.TEXTURE_2D, this.tex[i]);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.pw, this.ph, gl.RG, gl.UNSIGNED_BYTE, d);
          gl.generateMipmap(gl.TEXTURE_2D);
        });
      this.pede();
    }
    /* uma parte solta, que acompanha o dedo sem recalcular nada */
    pega(mapa, cx, cy) {
      const gl = this.gl;
      this.move = { x: cx, y: cy, dx: 0, dy: 0, s: 1, g: 0, mapa };
      if (gl) {
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, this.tex[3]);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.pw, this.ph, gl.RED, gl.UNSIGNED_BYTE, mapa);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      this.pede();
    }
    solta() {
      this.move = null;
      this.pede();
    }
    mede() {
      const k = Math.min(3, root.devicePixelRatio || 1);
      this.tamanho(this.cv.clientWidth, this.cv.clientHeight, k);
    }
    tamanho(w, h, k) {
      if (!w || !h) return;
      if (this.w && this.assentada && !this.quieta && (w !== this.w || h !== this.h || this.topo !== this.assentada.topo)) {
        // o palco cresceu ou encolheu: a chapa parte de onde estava e desliza ate o lugar novo
        const a = this.assentada;
        this.w = w;
        this.h = h;
        this.sy.v += a.meio - (h + this.topo) / 2;
        this.z.v *= this.base / a.base;
        if (this.mirada) this.olha(...this.mirada); // olhando de perto: enquadra de novo no espaco que sobrou
      }
      this.w = w;
      this.h = h;
      this.k = k;
      this.assentada = { meio: (h + this.topo) / 2, base: this.base, topo: this.topo };
      const W = Math.round(w * k),
        H = Math.round(h * k);
      if (this.cv.width !== W || this.cv.height !== H) {
        this.cv.width = W;
        this.cv.height = H;
        this.desenha(); // mudar o tamanho apaga a tela: pinta no mesmo quadro
      }
      this.pede();
    }
    /* de frente, parada, no tamanho de repouso */
    assenta(verso = false) {
      this.mirada = null;
      this.verso = verso;
      for (const q of [this.rx, this.fx, this.fy, this.sy, this.lx, this.ly]) q.v = q.alvo = q.d = 0;
      this.ry.v = this.ry.alvo = verso ? Math.PI : 0;
      this.z.v = this.z.alvo = 1;
      this.ry.d = this.z.d = 0;
      this.inc.v = this.plana ? 0 : 1;
      this.viva.v = this.quieta ? 0 : 1;
      this.inc.d = this.viva.d = 0;
      if (this.aoMirar) this.aoMirar(false);
      this.pede();
    }
    /* onde a chapa repousa dentro do palco, em pixels */
    get repouso() {
      const w = this.ch.w / this.base,
        h = this.ch.h / this.base;
      return { x: (this.w - w) / 2, y: (this.h + this.topo - h) / 2, w, h };
    }
    /* uma foto parada da chapa, para as listas */
    foto(ch, frente, largura, { verso, luz = [0, 0] } = {}) {
      this.chapa(ch);
      const f = this.folga,
        k = 1.012;
      this.folga = [0.005, 0.005];
      this.lx.v = this.lx.alvo = luz[0];
      this.ly.v = this.ly.alvo = luz[1];
      this.ry.v = this.ry.alvo = verso ? Math.PI : 0;
      this.w = largura;
      this.h = Math.round((largura * ch.h * k) / (ch.w * k));
      this.k = 1;
      this.cv.width = this.w;
      this.cv.height = this.h;
      cancelAnimationFrame(this.quadro);
      this.pinta(verso ? null : frente, verso ? frente : null);
      cancelAnimationFrame(this.quadro);
      this.quadro = 0;
      this.desenha(true);
      this.folga = f;
      const c = document.createElement('canvas');
      c.width = this.w;
      c.height = this.h;
      c.getContext('2d').drawImage(this.cv, 0, 0);
      return c;
    }
    /* mm por pixel de tela com a chapa inteira a vista */
    get base() {
      return Math.max(this.ch.w / (this.w * (1 - 2 * this.folga[0])), this.ch.h / ((this.h - this.topo) * (1 - 2 * this.folga[1])));
    }
    vira(verso, seco) {
      if (verso === this.verso) return;
      this.verso = verso;
      const n = Math.round((this.ry.alvo - (verso ? 0 : Math.PI)) / (2 * Math.PI));
      this.ry.alvo = 2 * Math.PI * n + (verso ? Math.PI : 0);
      if (seco) this.ry.v = this.ry.alvo;
      this.pede();
    }
    /* aproxima de uma caixa em mm; sem caixa, volta a chapa inteira */
    olha(cx, margem = 0.14, seco) {
      this.mirada = cx ? [cx, margem] : null;
      if (!cx) {
        this.z.alvo = 1;
        this.fx.alvo = this.fy.alvo = 0;
      } else {
        const { w: W, h: H } = this.ch,
          w = Math.max(6, cx[2] - cx[0]),
          h = Math.max(4, cx[3] - cx[1]),
          mm = Math.max(w / (this.w * (1 - 2 * margem)), h / ((this.h - this.topo) * (1 - 2 * margem)));
        this.z.alvo = Math.max(1, Math.min(14, this.base / mm));
        const x = (cx[0] + cx[2]) / 2 - W / 2;
        this.fx.alvo = this.verso ? -x : x;
        this.fy.alvo = H / 2 - (cx[1] + cx[3]) / 2;
      }
      if (this.aoMirar) this.aoMirar(!!cx && this.z.alvo > 1.15);
      if (seco) for (const q of [this.z, this.fx, this.fy]) (q.v = q.alvo), (q.d = 0);
      this.pede();
    }
    luz(x, y) {
      this.lx.alvo = x;
      this.ly.alvo = y;
      this.pede();
    }
    pede() {
      if (this.quadro) return;
      this.quadro = requestAnimationFrame((t) => {
        this.quadro = 0;
        const dt = Math.min(0.034, this.t ? (t - this.t) / 1000 : 0.016);
        this.t = t;
        const vivo = this.anda(dt);
        this.desenha();
        if (vivo || this.sempre) this.pede();
        else this.t = 0;
      });
    }
    anda(dt) {
      let vivo = false;
      const m = (q, w, z = 1) => {
        w *= this.pressa;
        for (let i = 0; i < 2; i++) {
          const e = dt / 2;
          q.d += (w * w * (q.alvo - q.v) - 2 * z * w * q.d) * e;
          q.v += q.d * e;
        }
        if (Math.abs(q.alvo - q.v) > 4e-4 || Math.abs(q.d) > 2e-3) vivo = true;
        else {
          q.v = q.alvo;
          q.d = 0;
        }
      };
      if (!this.puxa) {
        m(this.rx, 9);
        m(this.ry, 9, 0.92);
      } else vivo = true;
      m(this.z, 8);
      m(this.fx, 8);
      m(this.fy, 8);
      m(this.sy, 9);
      this.inc.alvo = this.plana ? 0 : 1; // editando a posicao, nao balanca
      this.viva.alvo = this.quieta ? 0 : 1;
      m(this.inc, 11);
      m(this.viva, 11);
      m(this.lx, 7);
      m(this.ly, 7);
      if (this.aoAndar) this.aoAndar(vivo);
      return vivo;
    }
    desenha(semSombra) {
      const gl = this.gl;
      if (this.c2) return this.chapado();
      if (!gl || gl.isContextLost() || !this.w) return;
      const { w, h, k } = this,
        { w: W, h: H, r: R } = this.ch,
        cor = CORES[this.ch.cor] || CORES.preto,
        mm = this.base / this.z.v,
        D = 520 / Math.sqrt(this.z.v),
        viva = this.viva.v,
        incl = this.inc.v * viva,
        topo = this.topo + 2 * this.sy.v,
        rx = this.rx.v + this.ly.v * 0.09 * incl,
        ry = this.ry.v + this.lx.v * 0.11 * incl;
      gl.viewport(0, 0, this.cv.width, this.cv.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const r = rot(rx, ry);
      if (!semSombra) {
        const cw = (Math.abs(Math.cos(ry)) * W) / 2 / mm,
          ch = (Math.abs(Math.cos(rx)) * H) / 2 / mm,
          px = -(r[0] * this.fx.v + r[3] * this.fy.v) / mm,
          py = -(r[1] * this.fx.v + r[4] * this.fy.v) / mm - topo / 2;
        gl.useProgram(this.ps.p);
        gl.bindVertexArray(this.vs);
        gl.uniform2f(this.ps.u.uTela, w, h);
        for (const [dy, b, f] of [[7, 9, 0.2], [20, 34, 0.16]]) {
          const e = Math.min(2.4, this.z.v),
            B = b * e;
          gl.uniform4f(this.ps.u.uQ, px, py - dy * e, cw + 2 * B, ch + 2 * B);
          gl.uniform4f(this.ps.u.uS, px, py - dy * e, cw, ch);
          gl.uniform1f(this.ps.u.uB, B);
          gl.uniform1f(this.ps.u.uF, this.escuro ? f * 2.6 : f);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      }
      const u = this.p.u;
      gl.useProgram(this.p.p);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.tex[2]);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RED, gl.UNSIGNED_BYTE, this.est);
      gl.bindVertexArray(this.va);
      gl.enable(gl.CULL_FACE);
      gl.uniformMatrix3fv(u.uR, false, r);
      gl.uniform3f(u.uFoco, this.fx.v, this.fy.v, 0);
      gl.uniform2f(u.uEscala, 2 / (w * mm), 2 / (h * mm));
      gl.uniform1f(u.uD, D);
      gl.uniform1f(u.uDesce, semSombra ? 0 : topo / h);
      gl.uniform1f(u.uPx, mm / k);
      gl.uniform2f(u.uL, this.lx.v * 0.55 * viva, this.ly.v * 0.55 * viva);
      gl.uniform1i(u.uTF, 0);
      gl.uniform1i(u.uTV, 1);
      gl.uniform1i(u.uTE, 2);
      gl.uniform1i(u.uTM, 3);
      gl.uniform1i(u.uSel, this.sel);
      gl.uniform1f(u.uVarre, this.varre);
      gl.uniform3fv(u.uLaser, this.laser);
      gl.uniform4fv(u.uCaixa, this.caixa);
      gl.uniform3f(u.uCh, W / 2, H / 2, Math.min(R, W / 2, H / 2));
      gl.uniform3fv(u.uCor, cor.capa);
      gl.uniform3fv(u.uMarca, cor.marca);
      gl.uniform2f(u.uMet, cor.met, cor.mm);
      const v = this.move;
      gl.uniform4f(u.uMa, v ? v.x : 0, v ? v.y : 0, v ? v.dx : 0, v ? v.dy : 0);
      gl.uniform4f(u.uMb, v ? v.s : 1, v ? Math.cos(v.g) : 1, v ? Math.sin(v.g) : 0, v ? (this.verso ? 2 : 1) : 0);
      gl.drawArrays(gl.TRIANGLES, 0, this.nv);
      gl.disable(gl.CULL_FACE);
    }
    chapado() {
      const x = this.c2,
        { w: W, h: H, r: R } = this.ch,
        cor = CORES[this.ch.cor] || CORES.preto,
        d = this.faces?.[this.verso ? 1 : 0];
      if (!this.w || !d) return;
      if (this.feita !== d || this.mudou !== this.selo) {
        this.feita = d;
        this.mudou = this.selo;
        const c = (this.plano = Object.assign(document.createElement('canvas'), { width: this.pw, height: this.ph })),
          y = c.getContext('2d'),
          I = y.createImageData(this.pw, this.ph),
          b = new Uint32Array(I.data.buffer),
          h = cor.amostra,
          q = (0xff000000 | (parseInt(h.slice(5, 7), 16) << 16) | (parseInt(h.slice(3, 5), 16) << 8) | parseInt(h.slice(1, 3), 16)) >>> 0,
          m = cor.escura ? 0xff262424 : 0xffd8d5d2;
        for (let i = 0; i < b.length; i++) b[i] = d[2 * i] ? m : q;
        y.putImageData(I, 0, 0);
      }
      const mm = this.base / this.z.v,
        w = W / mm,
        h = H / mm,
        X = this.w / 2 - w / 2 - (this.verso ? -this.fx.v : this.fx.v) / mm,
        Y = (this.h + this.topo) / 2 + this.sy.v - h / 2 + this.fy.v / mm;
      x.setTransform(this.k, 0, 0, this.k, 0, 0);
      x.clearRect(0, 0, this.w, this.h);
      x.save();
      x.beginPath();
      x.roundRect(X, Y, w, h, Math.min(R, W / 2, H / 2) / mm);
      x.clip();
      x.imageSmoothingQuality = 'high';
      x.drawImage(this.plano, X, Y, w, h);
      x.restore();
    }
    /* ponto da tela -> mm na face que esta a vista, com a chapa parada */
    onde(x, y) {
      const mm = this.base / this.z.v,
        { w: W, h: H } = this.ch;
      return [(x - this.w / 2) * mm + W / 2 + (this.verso ? -this.fx.v : this.fx.v), (y - (this.h + this.topo) / 2 - this.sy.v) * mm + H / 2 - this.fy.v];
    }
    /* o contrario: mm na face -> ponto da tela */
    naFace(X, Y) {
      const mm = this.base / this.z.v,
        { w: W, h: H } = this.ch;
      return [this.w / 2 + (X - W / 2 - (this.verso ? -this.fx.v : this.fx.v)) / mm, (this.h + this.topo) / 2 + this.sy.v + (Y - H / 2 + this.fy.v) / mm];
    }
    get mm() {
      return this.base / this.z.v;
    }
    dedo() {
      const cv = this.cv;
      let p0 = null;
      cv.addEventListener('pointerdown', (e) => {
        if (this.preso) return;
        p0 = { x: e.clientX, y: e.clientY, rx: this.rx.v, ry: this.ry.v, t: e.timeStamp, m: false, vx: 0, ux: e.clientX, ut: e.timeStamp };
        try {
          cv.setPointerCapture(e.pointerId);
        } catch {}
      });
      cv.addEventListener('pointermove', (e) => {
        if (!p0) return;
        const dx = e.clientX - p0.x,
          dy = e.clientY - p0.y;
        if (!p0.m && Math.hypot(dx, dy) < 8) return;
        p0.m = this.puxa = true;
        const v = (e.clientX - p0.ux) / Math.max(1, e.timeStamp - p0.ut);
        p0.vx = 0.6 * v + 0.4 * p0.vx;
        p0.ux = e.clientX;
        p0.ut = e.timeStamp;
        this.ry.v = p0.ry + dx * 0.0105;
        this.rx.v = Math.max(-0.7, Math.min(0.7, p0.rx + dy * 0.006));
        this.ry.d = this.rx.d = 0;
        this.pede();
      });
      const solta = (e) => {
        if (!p0) return;
        const q = p0;
        p0 = null;
        this.puxa = false;
        if (!q.m) {
          if (e.type === 'pointerup') {
            const r = cv.getBoundingClientRect();
            this.aoTocar(...this.onde(e.clientX - r.left, e.clientY - r.top));
          }
          return;
        }
        const alvo = this.ry.v + q.vx * 1.6,
          n = Math.round(alvo / Math.PI);
        this.ry.alvo = n * Math.PI;
        this.ry.d = q.vx * 8;
        this.rx.alvo = 0;
        const v = Math.abs(n % 2) === 1;
        if (v !== this.verso) {
          this.verso = v;
          this.fx.alvo = -this.fx.alvo;
          this.aoVirar && this.aoVirar(v);
        }
        this.pede();
      };
      cv.addEventListener('pointerup', solta);
      cv.addEventListener('pointercancel', solta);
    }
  }
  Cena.CORES = CORES;
  root.Cena = Cena;
})(window);
