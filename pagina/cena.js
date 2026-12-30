/* Cena: um cartao de metal, luz de estudio, lente macro. WebGL2, sem bibliotecas. Medidas em milimetros. */
(function (root) {
  const VS = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
  const FS = `#version 300 es
precision highp float;precision highp int;
out vec4 o;
uniform vec2 uRes;uniform int uSeed,uSpp;uniform mat3 uR;uniform vec3 uC;uniform vec2 uT;uniform float uW,uD,uA,uF,uG,uDW,uPix;uniform vec2 uTW;uniform vec3 uBg;uniform float uAl,uKey,uEdge,uBr;
uniform sampler2D uMF,uMB,uDet;uniform vec4 uDR;uniform int uDF;uniform vec2 uL,uJ;
const vec2 HS=vec2(43.,27.);const float RC=3.2,TH=.4,BV=.07;
float rr(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float sdf(vec3 p){vec2 q=vec2(rr(p.xy,HS-BV,RC-BV),abs(p.z)-(TH-BV));return length(max(q,0.))+min(max(q.x,q.y),0.)-BV;}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 vn(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.);float a=h21(i),b=h21(i+vec2(1,0)),c=h21(i+vec2(0,1)),d=h21(i+vec2(1,1));
  return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y,du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx));}
float th(float x){return tanh(clamp(x,-9.,9.));}
float box1(float x,float a,float b,float s){return .5*(th((x-a)/s)-th((x-b)/s));}
// estudio: softbox grande perto do cartao (a posicao na chapa muda o reflexo), uma faixa fina, um rebatedor baixo. r = rugosidade
const float DL=300.;
vec3 env(vec3 p,vec3 d,float r){
  if(d.z<.03)return mix(vec3(.04),uBg*.5,smoothstep(.1,-.4,d.z)*.8+.1);
  vec2 q=p.xy/DL+d.xy/d.z*(1.-p.z/DL)+uL;q=mat2(.956,-.292,.292,.956)*q;float s=.030+r*1.25;
  float a=box1(q.x,-1.05,.36,s*1.15+.055)*box1(q.y,-.235,.62,s*1.0+.045);
  a*=.74+.40*exp(-dot(q-vec2(-.30,.16),q-vec2(-.30,.16))*3.2);
  float b=box1(q.x,.60,.665,s*.5+.004)*box1(q.y,-.75,.85,.16+s)*(.085/(.085+s*.8));
  float c=box1(q.y,-.60,-.50,s*.6+.01)*box1(q.x,-1.0,.55,.25+s)*(.10/(.10+s*.8));
  float g=.040+.060*smoothstep(-1.3,1.3,q.y-.35*q.x);
  return vec3(1.,.996,.988)*a*1.16*uKey+vec3(.94,.975,1.)*b*2.6+vec3(1.,.985,.96)*c*.75+vec3(.92,.96,1.)*g;}
vec2 suv(vec3 p,bool f){return vec2(f?(p.x+HS.x):(HS.x-p.x),HS.y-p.y);}   // mm a partir do canto superior esquerdo da face
float mask(vec2 m,bool f,float fp){
  if(uDF==(f?1:2)&&m.x>uDR.x&&m.y>uDR.y&&m.x<uDR.z&&m.y<uDR.w){vec2 u=(m-uDR.xy)/(uDR.zw-uDR.xy);return textureLod(uDet,u,max(0.,log2(fp*uDW/(uDR.z-uDR.x))-.7)).r;}
  vec2 u=m/(HS*2.);float tw=f?uTW.x:uTW.y,l=max(0.,log2(fp*tw/86.)-.7),a=f?textureLod(uMF,u,l).r:textureLod(uMB,u,l).r;
  return clamp((a-.5)*max(1.,86./(tw*fp)*.8)+.5,0.,1.);}                 // de perto, a borda continua nitida
vec3 shadeFace(vec3 p,vec3 rd,bool f,float fp){vec3 wp=uR*p+uC;
  vec2 m=suv(p,f);float a=mask(m,f,fp);float e=max(.022,fp*.75);
  vec2 g=vec2(mask(m+vec2(e,0),f,fp)-mask(m-vec2(e,0),f,fp),mask(m+vec2(0,e),f,fp)-mask(m-vec2(0,e),f,fp))*vec2(1.,-1.);   // degrau da tinta
  float near=smoothstep(.10,.018,fp);float sg=f?1.:-1.;if(!f)g.x=-g.x;
  // tinta fosca: grao fino
  const mat2 G1=mat2(.809,.588,-.588,.809),G2=mat2(.927,-.375,.375,.927);   // camadas giradas: o grao nao segue a grade do ruido
  vec3 n1=vn(G1*m*10.5),n2=vn(G2*m*24.+9.),n3=vn(G2*G1*m*5.1+31.);vec2 gr=n1.yz*G1*.50+n2.yz*G2*.46+n3.yz*(G2*G1)*.34;
  vec2 wob=(vn(m*.045+3.).yz)*.0045;                                    // chapa polida nunca e perfeitamente plana
  vec3 nc=normalize(vec3(gr*.046*near+wob*.5-g*.55*near,sg)*vec3(1,1,1));
  float scan=sin(m.y*62.83)*near;                                         // passadas do feixe
  vec3 nm=normalize(vec3(wob+vec2(0.,scan*.010)+(vn(m*vec2(3.,60.)).yz*vec2(.0,.004))*near-g*.30*near,sg));
  vec3 Nc=uR*nc,Nm=uR*nm,Rc=reflect(rd,Nc),Rm=reflect(rd,Nm);float cc=clamp(dot(-rd,Nc),0.,1.),cm=clamp(dot(-rd,Nm),0.,1.);
  float dif=.34+.66*max(0.,dot(Nc,normalize(vec3(-.35,.5,.8))));
  float sp=pow(h21(floor(m*24.)+floor(m.yx*3.)),40.)*near;                 // raros pontos do grao que pegam luz
  float rough=mix(.30,.26,uAl)-.12*uBr;vec3 coat=vec3(.0046,.0049,.0056)*dif*1.3+env(wp,Rc,rough)*(.036+.96*pow(1.-cc,5.))*(.56+.30*sp+.34*uBr);
  coat*=1.-.12*(n1.x-.5)*near;
  vec3 steel=vec3(.80,.805,.815);vec3 F=steel+(1.-steel)*pow(1.-cm,5.);
  vec3 inox=env(wp,Rm,.030+.05*(1.-near)*.6)*F;                           // aco espelhado revelado
  float d2=.42+.58*max(0.,dot(Nm,normalize(vec3(-.35,.5,.8))));
  vec3 alu=vec3(.60,.605,.61)*d2*uKey*(.94+.12*(vn(m*vec2(26.,30.)).x-.5)*near)+env(wp,Rm,.50)*.16;   // aluminio clareado: prata fosco
  vec3 met=mix(inox,alu,uAl);
  float rim=clamp(length(g)*1.0,0.,1.)*near;met*=1.-.22*rim;
  return mix(coat,met,a);}
vec3 shadeEdge(vec3 p,vec3 rd,float fp){vec2 e=vec2(.004,0);vec3 n=normalize(vec3(sdf(p+e.xyy)-sdf(p-e.xyy),sdf(p+e.yxy)-sdf(p-e.yxy),sdf(p+e.yyx)-sdf(p-e.yyx)));
  vec3 N=uR*normalize(n),r=reflect(rd,N),wp=uR*p+uC;float c=clamp(dot(-rd,N),0.,1.);float f5=pow(1.-c,5.);
  vec3 st=vec3(.80,.805,.815);                                          // corte da chapa: metal nu, acetinado
  float corte=.94+.10*(h21(vec2(floor(atan(p.y,p.x)*900.),3.))-.5);
  vec3 aco=env(wp,r,mix(.14,.34,uAl))*(st+(1.-st)*f5)*.95*corte+vec3(.02)+vec3(.34,.342,.346)*uAl*uKey*(.45+.55*max(0.,dot(N,normalize(vec3(-.35,.5,.8)))));
  vec3 pr=vec3(.0046,.0049,.0056)+env(wp,r,.24)*(.045+.95*f5)*.9;return mix(pr,aco,uEdge);}
float cover(vec3 g,vec3 L,float w0,float w1){vec3 n=uR[2];float den=dot(L,n);if(abs(den)<.02)return 0.;float s=dot(uC-g,n)/den;if(s<=0.)return 0.;vec3 q=transpose(uR)*(g+L*s-uC);float w=w0+w1*s;return .5-.5*th(rr(q.xy,HS,RC)/w*1.15);}
float gV=1.;                                                              // 0 na borda da tela: a sombra some antes do corte
vec3 ground(vec3 g){if(gV<=0.)return uBg;float k=cover(g,normalize(vec3(-.30,.50,.86)),.6,.30);float a=cover(g,vec3(0,0,1),2.,.95)*.55+cover(g,normalize(vec3(.5,-.3,.8)),2.,.8)*.25+cover(g,normalize(vec3(-.6,-.2,.75)),2.,.8)*.2;
  return uBg*mix(1.,(1.-.36*k)*(1.-.36*a),gV);}
vec3 trace(vec3 ro,vec3 rd){
  mat3 Rt=transpose(uR);vec3 o=Rt*(ro-uC),d=Rt*rd;bool f=d.z<0.;float zs=f?TH:-TH;float s=(zs-o.z)/d.z;vec3 p=o+d*s;float a=rr(p.xy,HS,RC);
  float dist=s;float fp=uPix*dist/uD/max(.12,abs(d.z));
  if(s>0.&&a<-BV)return shadeFace(p,rd,f,fp*max(.55,abs(d.z)));
  if(s>0.&&a<7.){float t=s-.02;for(int i=0;i<40;i++){vec3 q=o+d*t;float h=sdf(q);if(h<.0015){if(abs(q.z)>TH-.002&&rr(q.xy,HS,RC)<-BV*.9)return shadeFace(q,rd,f,fp);return shadeEdge(q,rd,fp);}t+=max(h,.0015);if((f&&q.z<-TH-.3)||(!f&&q.z>TH+.3))break;}}
  float sg=(-uG-ro.z)/rd.z;return ground(ro+rd*sg);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){vec3 c=vec3(0);vec2 px=gl_FragCoord.xy;vec2 be=min(px,uRes-px)/uRes.y;gV=smoothstep(0.,.11,min(be.x,be.y));
  for(int i=0;i<uSpp;i++){float k=float(uSeed+i);vec2 j=fract(vec2(.5)+k*vec2(.7548776662,.5698402910));vec2 l=fract(vec2(k*.8191725134,k*.6710436067)+vec2(ign(px),ign(px+47.3))+uJ);
    vec2 uv=(px+j-.5-uRes*.5)/uRes.x;float r=sqrt(l.x)*uA,t=6.2831853*l.y;vec3 ro0=vec3(uT,uD);vec3 pf=ro0+vec3(uv*uW,-uD)*((uD-uF)/uD);vec3 ro=ro0+vec3(r*cos(t),r*sin(t),0.);
    vec3 q=trace(ro,normalize(pf-ro));c+=min(q,vec3(6.));}
  o=vec4(c/float(uSpp),1.);}`;
  const FD = `#version 300 es
precision highp float;out vec4 o;uniform sampler2D uS;uniform float uN;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){vec3 c=texelFetch(uS,ivec2(gl_FragCoord.xy),0).rgb/uN;c=mix(c,1.-exp(-(c-.72)*1.6)*.28,step(.72,c));c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));c+=(h(gl_FragCoord.xy)-.5)/255.;o=vec4(c,1.);}`;
  const inv = (t) => (t <= 0.72 ? t : 0.72 - Math.log((1 - Math.min(t, 0.9985)) / 0.28) / 1.6);
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  function mat(rx, ry, rz) {
    const cx = Math.cos(rx),
      sx = Math.sin(rx),
      cy = Math.cos(ry),
      sy = Math.sin(ry),
      cz = Math.cos(rz),
      sz = Math.sin(rz);
    // R = Rz * Rx * Ry (colunas)
    const a = [cy, 0, -sy, 0, 1, 0, sy, 0, cy],
      b = [1, 0, 0, 0, cx, sx, 0, -sx, cx],
      c = [cz, sz, 0, -sz, cz, 0, 0, 0, 1];
    const mul = (A, B) => {
      const o = [];
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) o[j * 3 + i] = A[i] * B[j * 3] + A[3 + i] * B[j * 3 + 1] + A[6 + i] * B[j * 3 + 2];
      return o;
    };
    return mul(c, mul(b, a));
  }
  class Cena {
    constructor(cv, guarda = true) {
      const gl = cv.getContext('webgl2', {
        antialias: false,
        alpha: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: guarda,
      });
      if (!gl) throw new Error('webgl2');
      this.gl = gl;
      this.cv = cv;
      this.hf = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
      const prog = (f) => {
        const p = gl.createProgram();
        for (const [t, s] of [
          [gl.VERTEX_SHADER, VS],
          [gl.FRAGMENT_SHADER, f],
        ]) {
          const h = gl.createShader(t);
          gl.shaderSource(h, s);
          gl.compileShader(h);
          if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h));
          gl.attachShader(p, h);
        }
        gl.bindAttribLocation(p, 0, 'a');
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
        const u = {},
          n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
        for (let i = 0; i < n; i++) {
          const k = gl.getActiveUniform(p, i).name;
          u[k] = gl.getUniformLocation(p, k);
        }
        return { p, u };
      };
      this.pt = prog(FS);
      this.pd = prog(FD);
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.tex = { f: this.mk(), b: this.mk(), d: this.mk() };
      this.tw = [1, 1];
      this.dw = 1;
      this.n = 0;
      this.seed = 0;
      this.jit = 0;
      this.det = null;
      this.v = {
        rx: 0,
        ry: 0,
        rz: 0,
        x: 0,
        y: 0,
        z: 0,
        tx: 0,
        ty: 0,
        w: 120,
        d: 380,
        ap: 0,
        fz: 0,
        g: 9,
        bg: [0.965, 0.969, 0.973],
        al: 0,
        key: 1,
        edge: 0,
        br: 0,
        lx: 0,
        ly: 0,
      };
    }
    mk() {
      const gl = this.gl,
        t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
      return t;
    }
    up(t, src) {
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, src);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    arte(f, b) {
      if (f) {
        this.up(this.tex.f, f);
        this.tw[0] = f.width;
      }
      if (b) {
        this.up(this.tex.b, b);
        this.tw[1] = b.width;
      }
      this.n = 0;
    }
    detalhe(face, cv, r) {
      if (!cv) {
        if (this.det) {
          this.det = null;
          this.n = 0;
        }
        return;
      }
      this.up(this.tex.d, cv);
      this.dw = cv.width;
      this.det = { face, r };
      this.n = 0;
    }
    size(w, h) {
      if (this.cv.width == w && this.cv.height == h && this.fb) return;
      const gl = this.gl;
      this.cv.width = w;
      this.cv.height = h;
      if (this.fb) {
        gl.deleteFramebuffer(this.fb);
        gl.deleteTexture(this.at);
      }
      this.at = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.at);
      gl.texImage2D(gl.TEXTURE_2D, 0, this.hf ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, this.hf ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      this.fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.at, 0);
      this.n = 0;
    }
    set(o) {
      let ch = false;
      for (const k in o) {
        const a = this.v[k],
          b = o[k];
        if (Array.isArray(b) ? a.join() != b.join() : a !== b) {
          this.v[k] = b;
          ch = true;
        }
      }
      if (ch) this.n = 0;
      return ch;
    }
    render(spp = 4) {
      const gl = this.gl,
        v = this.v,
        u = this.pt.u,
        W = this.cv.width,
        H = this.cv.height;
      gl.viewport(0, 0, W, H);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
      gl.useProgram(this.pt.p);
      const first = this.n == 0 || !this.hf;
      if (first) {
        gl.disable(gl.BLEND);
        this.n = 0;
        this.jit++;
      } else {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
      }
      [
        [this.tex.f, 'uMF', 0],
        [this.tex.b, 'uMB', 1],
        [this.tex.d, 'uDet', 2],
      ].forEach(([t, k, i]) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.uniform1i(u[k], i);
      });
      gl.uniform2f(u.uRes, W, H);
      gl.uniform1i(u.uSeed, (this.seed = this.n ? this.seed + spp : 1));
      gl.uniform1i(u.uSpp, spp);
      gl.uniformMatrix3fv(u.uR, false, mat(v.rx, v.ry, v.rz));
      gl.uniform3f(u.uC, v.x, v.y, v.z);
      gl.uniform2f(u.uT, v.tx, v.ty);
      gl.uniform1f(u.uW, v.w);
      gl.uniform1f(u.uD, v.d);
      gl.uniform1f(u.uA, v.ap);
      gl.uniform1f(u.uF, v.fz);
      gl.uniform1f(u.uG, v.g);
      gl.uniform2f(u.uTW, this.tw[0], this.tw[1]);
      gl.uniform1f(u.uDW, this.dw);
      gl.uniform1f(u.uPix, v.w / W);
      gl.uniform3f(u.uBg, inv(lin(v.bg[0])), inv(lin(v.bg[1])), inv(lin(v.bg[2])));
      gl.uniform1f(u.uAl, v.al);
      gl.uniform1f(u.uKey, v.key);
      gl.uniform1f(u.uEdge, v.edge);
      gl.uniform1f(u.uBr, v.br);
      gl.uniform2f(u.uL, v.lx, v.ly);
      gl.uniform2f(u.uJ, (this.jit * 0.7548776662) % 1, (this.jit * 0.569840291) % 1);
      gl.uniform1i(u.uDF, this.det ? (this.det.face == 'f' ? 1 : 2) : 0);
      const r = this.det ? this.det.r : [0, 0, 1, 1];
      gl.uniform4f(u.uDR, ...r);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.BLEND);
      this.n++;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(this.pd.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.at);
      gl.uniform1i(this.pd.u.uS, 0);
      gl.uniform1f(this.pd.u.uN, this.n);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }
  root.Cena = Cena;
  root.CenaMat = mat;
})(window);
