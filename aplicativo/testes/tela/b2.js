// a tela nova com o motor de verdade, a maquina de mentira e um armario de arquivos no lugar do Android
const {chromium}=require('playwright');const {spawn}=require('child_process');const fs=require('fs');const path=require('path');
const J='/tmp/claude-0/s/409297747384/scratchpad/';
exports.abre=async({porta=8100+(process.pid%1800)*3+Math.floor(Math.random()*3),ritmo=20,w=392,h=850,dpr=1,gl=true,guardado=null,tema}={})=>{
  const s=spawn('java',['-Descuro=1','-cp',(process.env.JV||J+'jv')+':'+J+'json.jar','com.zirtuno.laser.Servidor',String(porta),String(ritmo)],{cwd:process.env.RAIZ||'/home/user/zirtuno-cartao/aplicativo',env:{...process.env,JAVA_TOOL_OPTIONS:'',_JAVA_OPTIONS:''}});
  await new Promise((ok,no)=>{s.stdout.on('data',d=>String(d).includes('pronto')&&ok());s.on('exit',c=>no(new Error('servidor saiu '+c)));s.stderr.on('data',d=>{const t=String(d);if(!t.includes('Picked'))console.log('JAVA',t.slice(0,300))})});
  const b=await chromium.launch({args:gl?['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']:[]});
  const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:dpr,hasTouch:true,isMobile:true,colorScheme:'dark'});const p=await c.newPage();p.setDefaultTimeout(6000);const erros=[];
  p.on('pageerror',e=>{erros.push(e.message);console.log('ERRO',e.message,(e.stack||'').split('\n').slice(1,3).join(' | '))});p.on('console',m=>{if(m.type()=='error'&&!/favicon/.test(m.text())){erros.push(m.text());console.log('CONSOLE',m.text())}});
  await p.addInitScript(({guardado,gl})=>{
    if(!gl){const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return k=='webgl2'?null:g.call(this,k,...a)}}
    const arq=JSON.parse(sessionStorage.arq||'{}'),salva=()=>{try{sessionStorage.arq=JSON.stringify(arq)}catch{}};window.__arq=arq;window.__pega=[];window.__fora=[];
    const casa={guardaArquivo:d=>{arq[d.id]=d.b64;salva()},leArquivo:d=>arq[d.id]?{b64:arq[d.id]}:null,apagaArquivo:d=>{delete arq[d.id];salva()},arquivos:()=>({lista:Object.keys(arq)}),
      escolhe:d=>{window.__pediu=d.de;if(window.__pega.length)setTimeout(()=>recebe('arquivo',{n:window.__pega.length}),50)},pega:d=>window.__pega[d.i],exporta:d=>{window.__fora.push(d)},importa:()=>{setTimeout(()=>recebe('copia',{}),30)},pegaTexto:()=>({texto:window.__fora.at(-1)?.texto})};
    window.Dj6={chama(n,j){if(casa[n]){const r=casa[n](JSON.parse(j||'{}'));return r?JSON.stringify(r):''}const x=new XMLHttpRequest();x.open('POST','/chama?'+n,false);x.send(j);let r=x.responseText;if(n=='inicio'){const o=JSON.parse(r);if(guardado&&!o.guardado)o.guardado=guardado;if(sessionStorage.v2)o.volta=JSON.parse(sessionStorage.v2);r=JSON.stringify(o)}return r}};
    window.__ev=[];addEventListener('load',()=>{const e=new EventSource('/eventos');e.onmessage=m=>{const [t,d]=JSON.parse(m.data);window.__ev.push([t,d]);recebe(t,d)}})},{guardado:guardado&&(typeof guardado=='string'?guardado:JSON.stringify(guardado)),gl});
  await p.goto(`http://127.0.0.1:${porta}/`);await p.waitForTimeout(1100);
  const maq=async q=>p.evaluate(async u=>(await fetch(u)).text(),'/maquina?'+q);
  const poe=async fs2=>{const a=fs2.map(f=>{const e=path.extname(f).slice(1).toLowerCase();return{nome:path.basename(f),tipo:e=='svg'?'svg':e,b64:fs.readFileSync(f).toString('base64')}});await p.evaluate(a=>window.__pega=a,a)};
  const segura=async()=>{const q=await p.locator('.segura').boundingBox();await p.mouse.move(q.x+q.width/2,q.y+20);await p.mouse.down();await p.waitForTimeout(1050);await p.mouse.up()};
  const conecta=async()=>{await p.evaluate(()=>Dj6.chama('conecta','{}'));await p.waitForFunction(()=>window.__ev.some(e=>e[0]=='ligacao'&&e[1].estado=='ligada'),null,{timeout:8000});await p.waitForTimeout(150)};
  return{p,b,c,s,erros,maq,poe,segura,conecta,foto:(n,o={})=>p.screenshot({path:n,...o}),fecha:async()=>{await b.close();s.kill()}};
};
