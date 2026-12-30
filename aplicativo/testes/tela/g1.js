const {abre}=require('/tmp/claude-0/s/409297747384/scratchpad/ap/b2.js');
const D='/tmp/claude-0/s/409297747384/scratchpad/r22/lista-t/';
let ruins=0;const ok=(n,v)=>{console.log((v?'ok    ':'FALHA ')+n);if(!v)ruins++};
(async()=>{
const grade=process.argv[2]=='grade';
const s0=await abre({gl:false,w:384,h:832,porta:26000+Math.floor(Math.random()*900)});
const st=await s0.p.evaluate(g=>{const m=['zirtuno','moment','bora','zirtuno','moment','bora','moment','bora'];return JSON.stringify({v:2,pref:g?{lista:'grade'}:{},cartoes:m.map((x,i)=>{const k=Cartoes.novo(x);k.nome='C'+(i+1);return k})})},grade);
await s0.fecha();
const t=await abre({gl:false,w:384,h:832,guardado:st,porta:27000+Math.floor(Math.random()*900)});const {p}=t;
const cdp=await p.context().newCDPSession(p);
const tc=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x===undefined?[]:[{x,y,id:1}]});
const espera=ms=>p.waitForTimeout(ms);
const nomes=()=>p.locator('.peca:not(.nova) b').allTextContents().then(a=>a.join(' '));
const guard=()=>p.evaluate(()=>{const g=JSON.parse(Dj6.chama('inicio','{}')).guardado;return g?JSON.parse(g).cartoes.map(k=>k.nome).join(' '):'(nada)'});
const meio=async i=>{const b=await p.locator('.peca:not(.nova) .abre').nth(i).boundingBox();return [b.x+b.width/2,b.y+b.height/2,b]};
const estado=()=>p.evaluate(()=>({folha:document.body.classList.contains('aberta')?document.querySelector('#folha h2').textContent:'',tela:document.body.dataset.tela,y:Math.round(document.querySelector('#t-casa').scrollTop),erg:document.querySelectorAll('.erguido').length,mao:document.querySelectorAll('.mao').length,sobra:[...document.querySelectorAll('.peca')].filter(e=>e.style.transform).length}));
const arrasta=async(x0,y0,x1,y1,n=14)=>{for(let i=1;i<=n;i++){await tc('touchMove',x0+(x1-x0)*i/n,y0+(y1-y0)*i/n);await espera(20)}};
await espera(1200);
ok('comeca: '+await nomes(),(await nomes())=='C1 C2 C3 C4 C5 C6 C7 C8');
// toque curto abre
let [x,y]=await meio(0);await tc('touchStart',x,y);await espera(70);await tc('touchEnd');await espera(1300);
let e=await estado();ok('toque curto abre o cartao',e.tela=='cartao'&&!e.folha);
await p.click('#topo .redondo[aria-label="Voltar aos cartões"]');await espera(900);
// rolar: nao ergue, nao abre
[x,y]=await meio(1);const y0=(await estado()).y;await tc('touchStart',x,y);await arrasta(x,y,x,y-260,6);await tc('touchEnd');await espera(900);
e=await estado();ok(`arrastar depressa rola a lista (${y0} -> ${e.y}) sem erguer`,e.y>y0+100&&!e.erg&&e.tela=='casa'&&!e.folha&&(await nomes())=='C1 C2 C3 C4 C5 C6 C7 C8');
await p.evaluate(()=>document.querySelector('#t-casa').scrollTop=0);await espera(300);
// segurar e soltar sem mexer: opcoes
[x,y]=await meio(1);await tc('touchStart',x,y);await espera(650);e=await estado();ok('segurar ergue o cartao, sem abrir a folha ainda',e.erg==1&&e.mao==1&&!e.folha);
await p.screenshot({path:D+(grade?'gr':'um')+'-erguido.png'});
await tc('touchEnd');await espera(700);e=await estado();ok('soltar sem mexer abre as opcoes dele ('+e.folha+')',e.folha=='C2'&&!e.erg&&!e.mao&&e.tela=='casa');
await p.click('#folha .f-topo button[aria-label=Fechar]');await espera(600);
// segurar e arrastar
[x,y]=await meio(0);const [x2,y2]=await meio(grade?3:1);
await tc('touchStart',x,y);await espera(600);await arrasta(x,y,x2,y2+(grade?0:30),18);await espera(350);
e=await estado();ok('arrastando a lista nao rola ('+e.y+')',e.y==0&&e.erg==1);
await p.screenshot({path:D+(grade?'gr':'um')+'-arrastando.png'});
await tc('touchEnd');await espera(900);e=await estado();
const depois=await nomes();const quer=grade?'C2 C3 C4 C1 C5 C6 C7 C8':'C2 C1 C3 C4 C5 C6 C7 C8';
ok('nova ordem na tela: '+depois,depois==quer);ok('nova ordem guardada: '+await guard(),(await guard())==quer);
ok('soltar depois de arrastar nao abre nada',!e.folha&&e.tela=='casa'&&!e.erg&&!e.mao&&!e.sobra);
// de baixo para cima
[x,y]=await meio(grade?2:1);const [x3,y3]=await meio(0);await tc('touchStart',x,y);await espera(600);await arrasta(x,y,x3,y3,16);await espera(200);await tc('touchEnd');await espera(800);
const q2=grade?'C4 C2 C3 C1 C5 C6 C7 C8':'C1 C2 C3 C4 C5 C6 C7 C8';ok('de baixo para cima: '+await nomes(),(await nomes())==q2&&(await guard())==q2);
// rolagem automatica na borda de baixo
[x,y]=await meio(0);const primeiro=(await nomes()).split(' ')[0];const fim=await p.evaluate(()=>document.querySelector('#t-casa').getBoundingClientRect().bottom);
await tc('touchStart',x,y);await espera(600);await arrasta(x,y,x,fim-18,14);await espera(2600);
e=await estado();ok(`parado na borda de baixo, a lista anda sozinha (rolou ${e.y})`,e.y>400&&e.erg==1);
await p.screenshot({path:D+(grade?'gr':'um')+'-borda.png'});
await tc('touchEnd');await espera(900);const l=(await nomes()).split(' ');e=await estado();
ok(`${primeiro} desceu para o lugar ${l.indexOf(primeiro)+1}: ${l.join(' ')}`,l.indexOf(primeiro)>=4&&(await guard())==l.join(' ')&&!e.folha&&e.tela=='casa');
// tres pontinhos
await p.locator('.peca:not(.nova) .tres').nth(l.indexOf(primeiro)).tap();await espera(600);e=await estado();ok('tres pontinhos seguem abrindo ('+e.folha+')',e.folha==primeiro);
await p.click('#folha .f-topo button[aria-label=Fechar]');await espera(500);
// fixados ficam no grupo deles
await p.evaluate(()=>document.querySelector('#t-casa').scrollTop=0);await espera(300);
for(const i of [1,2]){await p.locator('.peca:not(.nova) .tres').nth(i).click();await espera(500);await p.click('#folha .acao >> text=Fixar');await espera(800)}
await p.evaluate(()=>document.querySelector('#t-casa').scrollTop=0);await espera(400);
const fx=(await nomes()).split(' ');
[x,y]=await meio(0);const [xv]=await meio(grade?1:0);await tc('touchStart',x,y);await espera(600);await arrasta(x,y,xv,fim-140,16);await espera(400);await tc('touchEnd');await espera(900);
const dp=(await nomes()).split(' ');ok(`fixado nao sai do grupo: ${fx.join(' ')} -> ${dp.join(' ')}`,dp[0]==fx[1]&&dp[1]==fx[0]&&dp.slice(2).join()==fx.slice(2).join());
ok('sem erros',!t.erros.length);await t.fecha();console.log(ruins?ruins+' falhas':'tudo certo');
})().catch(e=>{console.log(e);process.exit(1)});
