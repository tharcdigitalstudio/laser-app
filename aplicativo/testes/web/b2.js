// a versao por link (web/site) com o motor compilado, Bluetooth de mentira e a maquina falsa por TCP. Mesma cara do ap/b2.js
const {chromium}=require('playwright');const {spawn}=require('child_process');const fs=require('fs'),path=require('path'),http=require('http'),net=require('net');
const J='/tmp/claude-0/s/409297747384/scratchpad/';const SITE='/home/user/zirtuno-cartao/aplicativo/web/site';
const TIPOS={'.js':'text/javascript','.html':'text/html; charset=utf-8','.css':'text/css','.png':'image/png','.json':'application/json','.svg':'image/svg+xml'};
const DE_MENTIRA=({ritmo,semBt,guardado})=>{
  window.zRitmo=ritmo;if(guardado&&!localStorage.getItem('zirtuno'))localStorage.setItem('zirtuno',guardado);
  window.__ev=[];window.__fora=[];let rec;Object.defineProperty(window,'recebe',{configurable:true,set(f){rec=f},get(){return rec&&((t,d)=>{window.__ev.push([t,d]);rec(t,d)})}});
  const b64=u=>{let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s)},de=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));window.__escritas=[];
  class Car extends EventTarget{constructor(uuid,properties){super();this.uuid=uuid;this.properties=properties;this.value=null}async startNotifications(){return this}
    async writeValueWithResponse(v){const u=new Uint8Array(v.buffer,v.byteOffset,v.byteLength).slice();window.__escritas.push(u.length);if(window.__lento)await new Promise(r=>setTimeout(r,window.__lento));await window.bleEscreve(b64(u))}}
  const avisa=new Car('0000fff1-0000-1000-8000-00805f9b34fb',{notify:true}),escreve=new Car('0000fff2-0000-1000-8000-00805f9b34fb',{write:true,writeWithoutResponse:true});
  const svc={uuid:'0000fff0-0000-1000-8000-00805f9b34fb',getCharacteristics:async()=>[avisa,escreve]};const dev=new EventTarget();dev.name='Engraver-000A6B';
  dev.gatt={connected:false,async connect(){if(window.__semResposta)throw new DOMException('fora de alcance','NetworkError');await window.bleAbre();this.connected=true;return this},
    disconnect(){if(!this.connected)return;this.connected=false;window.bleFecha();setTimeout(()=>dev.dispatchEvent(new Event('gattserverdisconnected')),0)},async getPrimaryServices(){return[svc]}};
  window.__bleDados=l=>{for(const s of l){if(!dev.gatt.connected)return;const u=de(s);avisa.value=new DataView(u.buffer);avisa.dispatchEvent(new Event('characteristicvaluechanged'))}};
  window.__derruba=()=>dev.gatt.disconnect();
  Object.defineProperty(navigator,'bluetooth',{configurable:true,value:semBt?undefined:{requestDevice:async o=>{window.__pedido=o;if(window.__cancela){window.__cancela=false;throw new DOMException('User cancelled the requestDevice() chooser.','NotFoundError')}return dev}}});
};
exports.abre=async({ritmo=20,w=392,h=850,dpr=1,gl=true,guardado=null,semBt=false,msPorLinha=12,ua}={})=>{
  const porta=20000+Math.floor(Math.random()*9000)*2,ctl=porta+1;
  const s=spawn('java',['-cp',J+'web/jvm:'+J+'json.jar','com.zirtuno.laser.MaquinaWeb',String(porta),String(ctl),String(ritmo),String(msPorLinha)],{env:{...process.env,JAVA_TOOL_OPTIONS:'',_JAVA_OPTIONS:''}});
  await new Promise((ok,no)=>{s.stdout.on('data',d=>String(d).includes('pronto')&&ok());s.stderr.on('data',d=>console.log('JAVA',String(d).slice(0,300)));s.on('exit',c=>no(new Error('maquina saiu '+c)))});
  const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=path.join(SITE,u==='/'?'index.html':u);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':TIPOS[path.extname(f)]||'application/octet-stream'});r.end(d)})});
  await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));
  const b=await chromium.launch({args:gl?['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']:[]});
  const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:dpr,hasTouch:true,isMobile:true,colorScheme:'dark',acceptDownloads:true,...(ua?{userAgent:ua}:{})});const p=await c.newPage();p.setDefaultTimeout(6000);const erros=[];
  p.on('pageerror',e=>{erros.push(e.message);console.log('ERRO',e.message,(e.stack||'').split('\n').slice(1,3).join(' | '))});p.on('console',m=>{if(m.type()=='error'&&!/favicon|Failed to load resource/.test(m.text())){erros.push(m.text());console.log('CONSOLE',m.text().slice(0,300))}});
  let sock=null;
  await p.exposeFunction('bleAbre',()=>new Promise((ok,no)=>{const x=net.connect(porta,'127.0.0.1',()=>{sock=x;ok()});x.on('error',no);x.on('data',d=>{const l=[];for(let i=0;i<d.length;i+=20)l.push(d.subarray(i,i+20).toString('base64'));p.evaluate(l=>window.__bleDados&&window.__bleDados(l),l).catch(()=>{})})}));
  await p.exposeFunction('bleEscreve',x=>{sock&&sock.write(Buffer.from(x,'base64'))});
  await p.exposeFunction('bleFecha',()=>{sock&&sock.destroy();sock=null});
  await p.addInitScript(DE_MENTIRA,{ritmo,semBt,guardado:guardado&&(typeof guardado=='string'?guardado:JSON.stringify(guardado))});
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);await p.waitForSelector('#t-casa .peca',{timeout:15000});await p.waitForTimeout(600);
  const maq=async q=>{if(q=='derruba'){await manda('derruba');await p.evaluate(()=>window.__derruba());return''}if(q=='mata'){await manda('derruba');sock&&sock.destroy();sock=null;await p.reload();await p.waitForSelector('#t-casa .peca',{timeout:15000});await p.waitForTimeout(600);return''}
    return await manda(q)};
  function manda(q){return new Promise((ok,no)=>http.get(`http://127.0.0.1:${ctl}/maquina?${q}`,r=>{let t='';r.on('data',d=>t+=d);r.on('end',()=>ok(t))}).on('error',no))}
  p.on('download',async d=>{const b=fs.readFileSync(await d.path());if(/\.json$/.test(d.suggestedFilename()))copiaGuardada={name:d.suggestedFilename(),mimeType:'application/json',buffer:b};await p.evaluate(x=>window.__fora.push(x),{nome:d.suggestedFilename(),texto:b.toString('utf8'),b64:b.toString('base64')})});
  let pendentes=[],copiaGuardada=null;p.on('filechooser',async f=>{let a=pendentes;pendentes=[];
    if(!a.length&&copiaGuardada&&/json/.test(await f.element().getAttribute('accept')||''))a=[copiaGuardada];if(a.length)await f.setFiles(a)});
  const poe=async fs2=>{pendentes=fs2};
  const segura=async()=>{const q=await p.locator('.segura').boundingBox();await p.mouse.move(q.x+q.width/2,q.y+20);await p.mouse.down();await p.waitForTimeout(1050);await p.mouse.up()};
  const conecta=async()=>{await p.evaluate(()=>Dj6.chama('conecta','{}'));await p.waitForFunction(()=>window.__ev.some(e=>e[0]=='ligacao'&&e[1].estado=='ligada'),null,{timeout:9000});await p.waitForTimeout(150)};
  return{p,b,c,s,erros,maq,poe,segura,conecta,foto:(n,o={})=>p.screenshot({path:n,...o}),fecha:async()=>{await b.close();s.kill();srv.close()}};
};
