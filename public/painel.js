// Painel da Venus no celular: dashboard (Venus e investimentos), avisos push e alerta em tela cheia
(()=>{
const $=id=>document.getElementById(id);
function h(tag,attrs={},...kids){const n=document.createElement(tag);for(const[k,v]of Object.entries(attrs)){if(k==='class')n.className=v;else if(k.startsWith('on'))n[k]=v;else if(v!==false&&v!=null)n.setAttribute(k,v===true?'':v)}
  for(const k of kids.flat(9)){if(k==null||k===false)continue;n.append(k instanceof Node?k:document.createTextNode(String(k)))}return n}
const qs=new URLSearchParams(location.search);
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const modoApp=qs.has('app')||standalone;
const iOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const TZ='America/Cuiaba';
const hora=t=>new Intl.DateTimeFormat('pt-BR',{timeZone:TZ,hour:'2-digit',minute:'2-digit'}).format(new Date(t));
const dia=t=>{const d=new Date(t),hoje=new Intl.DateTimeFormat('en-CA',{timeZone:TZ}).format(new Date()),x=new Intl.DateTimeFormat('en-CA',{timeZone:TZ}).format(d);
  return x===hoje?'hoje '+hora(t):new Intl.DateTimeFormat('pt-BR',{timeZone:TZ,day:'2-digit',month:'2-digit'}).format(d)+' '+hora(t)};
const brl=v=>'R$ '+Number(v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const LS='venus_alertas_vistos';
const vistos=()=>{try{return JSON.parse(localStorage.getItem(LS)||'[]')}catch{return[]}};
const marcar=id=>{try{const v=vistos();if(!v.includes(id)){v.push(id);localStorage.setItem(LS,JSON.stringify(v.slice(-300)))}}catch{}};
const app=()=>window.VenusApp||{};

let dados=null,aba='venus',aberto=false,timer=null,mostrado=null;

/* ---------- dados ---------- */
async function carregar(){
  try{const r=await fetch('/api/painel',{cache:'no-store'});if(r.status===401){dados=null;return false}if(!r.ok)throw 0;dados=await r.json();return true}
  catch{return !!dados}
}
async function ciclo(){
  const ok=await carregar();
  if(ok){if(aberto)render();checarNovos()}
  clearTimeout(timer);timer=setTimeout(ciclo,aberto?45000:dados?90000:300000);
}
function todosAlertas(){return dados?[...(dados.investimentos?dados.investimentos.alertas:[]),...dados.venus.alertas].sort((a,b)=>b.t-a.t):[]}
function checarNovos(){
  const v=vistos(),novo=todosAlertas().find(a=>Date.now()-a.t<24*3600e3&&!v.includes(a.id));
  if(novo&&mostrado!==novo.id)mostrarAlerta(novo);
}

/* ---------- alerta em tela cheia ---------- */
/* Binance: o link https abre o app da Binance no celular quando ele está instalado (senão, o site).
   Campo "binance" vindo das tarefas: par verificado (ex.: SKYUSDT ou SKY_USDT), "não listado", ou vazio (não conferido). */
function binance(a){
  const b=String(a.binance||'').trim(),ativo=String(a.ativo||'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(/n[ãa]o\s*listad/i.test(b))return{listado:false};
  let par=b.toUpperCase().replace(/[^A-Z0-9_]/g,'');
  if(par&&!par.includes('_'))par=par.replace(/(USDT|FDUSD|USDC|BRL|BTC)$/,'_$1');
  const conferido=!!par;if(!par&&ativo)par=ativo+'_USDT';
  if(!par)return null;
  return{listado:true,conferido,par:par.replace('_','/'),url:'https://www.binance.com/pt-BR/trade/'+par+'?type=spot'};
}
const ehGatilho=a=>/GATILHO CONFIRMADO/i.test(a.estado||'');
function botaoBinance(a,grande){
  const b=binance(a);if(!b)return null;
  if(!b.listado)return h('p',{class:'bn-no'},'Não negociado na Binance'+(a.corretora?'; disponível na '+a.corretora:'')+'.');
  return h('a',{class:'bn'+(grande?' big':''),href:b.url,target:'_blank',rel:'noopener'},h('span',{class:'bn-i'},'◆'),'Abrir na Binance · '+b.par,b.conferido?null:h('small',{},'par não conferido pela tarefa'));
}
const COR={'GATILHO CONFIRMADO':'ok','INVALIDADA':'bad','ENTRADA JÁ PASSOU':'off','OBSERVAR':'obs'};
function mostrarAlerta(a){
  mostrado=a.id;
  const est=(a.estado||'').toUpperCase(),cls=COR[est]||'obs';
  const linha=(r,v)=>v?h('div',{class:'al-l'},h('span',{},r),h('b',{},v)):null;
  const box=h('div',{class:'al-box '+cls},
    h('div',{class:'al-est'},est||'ALERTA'),
    h('div',{class:'al-ativo'},a.ativo||a.titulo||'Venus'),
    a.par||a.corretora?h('div',{class:'al-par'},[a.par,a.corretora].filter(Boolean).join(' · ')):null,
    a.preco?h('div',{class:'al-preco'},a.preco,a.hora?h('small',{},' às '+a.hora):null):null,
    h('div',{class:'al-ls'},linha('Faixa de entrada',a.faixa),linha('Preço máximo',a.max),linha('Invalidação',a.invalidacao)),
    a.motivo||(!a.ativo&&a.resumo)?h('p',{class:'al-mot'},a.motivo||a.resumo):null,
    h('p',{class:'al-quando'},'Registrado '+dia(a.t)+'. A decisão e a ordem são suas.'),
    ehGatilho(a)?botaoBinance(a,true):null,
    a.fonte?h('a',{class:'al-fonte',href:a.fonte,target:'_blank',rel:'noopener'},'Conferir na fonte ↗'):null,
    h('div',{class:'al-bt'},h('button',{class:'cta',onclick:()=>{marcar(a.id);fecharAlerta();abrir('invest')}},'Ver no painel'),h('button',{class:'al-ok',onclick:()=>{marcar(a.id);fecharAlerta()}},'Entendi')));
  let ov=$('alertao');if(!ov){ov=h('div',{id:'alertao',role:'alertdialog','aria-modal':'true','aria-label':'Alerta'});document.body.append(ov)}
  ov.replaceChildren(box);ov.hidden=false;
  try{if(navigator.vibrate)navigator.vibrate([400,150,400,150,800])}catch{}
  box.querySelector('.al-ok').focus();
}
function fecharAlerta(){const ov=$('alertao');if(ov)ov.hidden=true;mostrado=null;setTimeout(checarNovos,400)}
function mostrarTeste(){mostrarAlerta({id:'teste-'+Date.now(),t:Date.now(),estado:'Aviso de teste',ativo:'Tudo certo',motivo:'Os avisos estão chegando neste aparelho. Quando um gatilho for confirmado, a tela fica assim.'})}

/* ---------- avisos (push) ---------- */
const u8=s=>{const p='='.repeat((4-s.length%4)%4),b=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(b,c=>c.charCodeAt(0))};
let swReg=null;
if('serviceWorker' in navigator){navigator.serviceWorker.register('/sw.js').then(r=>{swReg=r}).catch(()=>{});
  navigator.serviceWorker.addEventListener('message',async e=>{const m=e.data||{};
    if(m.tipo==='alerta'){await carregar();const a=todosAlertas().find(x=>x.id===(m.dados||{}).tag);if(a)mostrarAlerta(a);else if((m.dados||{}).tag==='teste')mostrarTeste();else if(aberto)render()}
    if(m.tipo==='abrir'){try{const u=new URL(m.url,location.href);await rota(u.searchParams)}catch{}}})}
function suportePush(){return 'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window}
async function estadoAvisos(){
  if(!suportePush())return iOS&&!standalone?'instalar':'sem-suporte';
  if(Notification.permission==='denied')return 'bloqueado';
  try{const r=swReg||await navigator.serviceWorker.ready;const s=await r.pushManager.getSubscription();return s&&Notification.permission==='granted'?'ativo':'desligado'}catch{return 'desligado'}
}
async function ativarAvisos(){
  const perm=await Notification.requestPermission();if(perm!=='granted')throw new Error('Permissão negada. Libere as notificações do app nas configurações do celular.');
  const r=swReg||await navigator.serviceWorker.ready;
  const k=await(await fetch('/api/push/chave',{cache:'no-store'})).json();if(!k.chave)throw new Error('O servidor ainda não está pronto para avisos. Tente em um minuto.');
  let s=await r.pushManager.getSubscription();
  if(s&&s.options&&s.options.applicationServerKey){const atual=new Uint8Array(s.options.applicationServerKey),nova=u8(k.chave);if(atual.length!==nova.length||atual.some((b,i)=>b!==nova[i])){await s.unsubscribe();s=null}}
  if(!s)s=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:u8(k.chave)});
  const ap=iOS?'iPhone':/Android/.test(navigator.userAgent)?'Android':'Computador';
  const res=await fetch('/api/push/inscrever',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sub:s.toJSON(),aparelho:ap})});
  if(!res.ok)throw new Error((await res.json().catch(()=>({}))).erro||'Não consegui registrar este aparelho.');
}
async function testarAvisos(){const r=await fetch('/api/push/teste',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.erro||'Falhou');return j}

/* ---------- tela ---------- */
function abrir(qual){
  if(qual)aba=qual==='invest'&&dados&&dados.investimentos?'invest':qual==='invest'?'venus':qual;
  let s=$('painel');if(!s){s=h('section',{id:'painel','aria-label':'Painel da Venus'});document.body.append(s)}
  s.hidden=false;aberto=true;document.documentElement.classList.add('painel-on');render();clearTimeout(timer);timer=setTimeout(ciclo,45000);
}
function fechar(){const s=$('painel');if(s)s.hidden=true;aberto=false;document.documentElement.classList.remove('painel-on')}
const TAG={feito:['ok','Feita'],erro:['bad','Erro'],'nao-rodou':['bad','Não rodou'],fazendo:['run','Fazendo'],proxima:['off','Próxima'],agendada:['off','Agendada'],aguardando:['obs','Aguardando']};
function kpi(n,rot,onclick,alerta){return h('button',{class:'kpi'+(alerta&&n?' warn':''),onclick},h('b',{},String(n)),h('span',{},rot))}
function cartao(titulo,...kids){return h('section',{class:'pc'},h('h3',{},titulo),...kids)}
async function render(){
  const s=$('painel');if(!s||!dados)return;
  const d=dados,av=await estadoAvisos();
  const btAvisos=h('button',{class:'pv '+(av==='ativo'?'on':''),onclick:()=>{aba='avisos';render()}},av==='ativo'?'Avisos ligados':'Ativar avisos');
  const head=h('header',{class:'ph'},h('div',{class:'brand'},h('i'),'VENUS'),h('span',{class:'pmuted'},'Olá, '+String(d.nome).split(' ')[0]),h('span',{style:'flex:1'}),btAvisos,
    h('button',{class:'ghost sm',onclick:()=>{fechar();(app().go||(()=>{}))('dentro')}},'Escritório 3D'));
  const tabs=h('nav',{class:'pt'},[['venus','Venus'],...(d.investimentos?[['invest','Investimentos']]:[]),['avisos','Avisos']].map(([id,n])=>h('button',{'aria-pressed':String(aba===id),onclick:()=>{aba=id;render()}},n)));
  const corpo=h('div',{class:'pb'});
  if(aba==='venus')venus(corpo,d.venus);else if(aba==='invest'&&d.investimentos)invest(corpo,d.investimentos);else avisos(corpo,av,d);
  corpo.append(h('p',{class:'pmuted pfoot'},'Atualizado '+hora(d.agora)+(d.notion==='erro'?' · Notion não respondeu na última leitura':'')));
  s.replaceChildren(head,tabs,corpo);
}
function venus(c,v){
  const a=app();
  c.append(h('div',{class:'kpis'},kpi(v.aprovacoes.n,'Aprovações',()=>{fechar();a.go&&a.go('dentro');a.openAprovacoes&&a.openAprovacoes()},true),
    kpi(v.recados.n,'Recados',()=>{fechar();a.go&&a.go('dentro');a.openRecados&&a.openRecados()},true),kpi(v.tarefas.fila+v.tarefas.andamento,'Tarefas na fila',null),kpi(v.tarefas.erros,'Erros em 24h',null,true)));
  if(v.alertas.length)c.append(cartao('Alertas da equipe',v.alertas.slice(0,5).map(x=>h('button',{class:'li',onclick:()=>mostrarAlerta(x)},h('b',{},x.titulo),h('span',{},dia(x.t))))));
  if(v.aprovacoes.n)c.append(cartao('Esperando sua decisão',v.aprovacoes.itens.map(x=>h('div',{class:'li'},h('b',{},x.titulo),h('span',{},x.func+' · '+dia(x.t))))));
  const F=v.financeiro;
  if(F)c.append(cartao('Financeiro (Asaas)',F.lendo?h('p',{class:'pmuted'},'Lendo o Asaas…'):F.erro&&!F.vencidas?h('p',{class:'pbad'},'Asaas não respondeu: '+F.erro):[
    h('div',{class:'fin'},h('div',{class:'bad'},h('span',{},'Vencidas'),h('b',{},brl(F.vencidas.total)),h('small',{},F.vencidas.n+' cobranças')),
      h('div',{},h('span',{},'A vencer em 7 dias'),h('b',{},brl(F.aVencer.total)),h('small',{},F.aVencer.n+' cobranças')),
      h('div',{class:'ok'},h('span',{},'Recebido em 7 dias'),h('b',{},brl(F.recebido.total)),h('small',{},F.recebido.n+' cobranças'))),
    F.maiores.length?h('div',{class:'mini'},F.maiores.map(x=>h('div',{class:'li'},h('b',{},x.cliente),h('span',{},brl(x.valor)+(x.dias>0?' · '+x.dias+' dias':''))))):null,
    h('p',{class:'pmuted small'},'Lido '+dia(F.quando)+(F.erro?' · última tentativa falhou':''))]));
  const hoje=v.rotinas;
  c.append(cartao('Rotinas de hoje',!hoje.length?h('p',{class:'pmuted'},'Nenhuma rotina hoje.'):h('div',{class:'rot'},hoje.map(r=>{const[t,n]=TAG[r.status]||['off',r.status];
    return h('details',{class:'li'},h('summary',{},h('span',{class:'hr'},r.hora),h('b',{},r.nome),h('span',{class:'tg '+t},n)),h('p',{class:'pmuted small'},r.func+(r.resumo?' · '+r.resumo:'')))}))));
  c.append(cartao('Equipe agora',h('div',{class:'eq'},v.equipe.map(f=>h('div',{class:'li'},h('span',{class:'dt '+(f.atividade?'on':f.emTurno?'idle':'')}),h('b',{},f.nome.split(' ')[0]),h('span',{},f.atividade||(f.emTurno?'em pausa':'fora do turno'))))),
    h('p',{class:'pmuted small'},v.computador?'Computador da Venus ligado.':v.ia?'Computador desligado: tarefas de texto rodam na nuvem.':'Computador desligado e IA sem chave: tarefas paradas.')));
}
const ESTC={'GATILHO CONFIRMADO':'ok','OBSERVAR':'obs','ENTRADA JÁ PASSOU':'off','INVALIDADA':'bad'};
function invest(c,iv){
  const ult=iv.alertas[0];
  if(ult&&Date.now()-ult.t<24*3600e3){const cls=ESTC[(ult.estado||'').toUpperCase()]||'obs';
    c.append(h('button',{class:'hero-al '+cls,onclick:()=>mostrarAlerta(ult)},h('span',{},(ult.estado||'Alerta')+' · '+dia(ult.t)),h('b',{},ult.ativo||ult.titulo),h('small',{},[ult.par,ult.corretora,ult.preco].filter(Boolean).join(' · '))));if(ehGatilho(ult)){const bb=botaoBinance(ult,true);if(bb)c.append(bb)}}
  const R=iv.radar;
  if(!R)c.append(cartao('Radar de altcoins',h('p',{class:'pmuted'},'A primeira lista aparece aqui depois da próxima execução do radar (todo dia às 07:38 de Cuiabá).')));
  else{
    const cands=Array.isArray(R.candidatas)?R.candidatas:[];
    c.append(cartao('Radar de altcoins',h('div',{class:'rh'},R.btc&&R.btc.regime?h('span',{class:'tg '+(/ALTA/i.test(R.btc.regime)?'ok':/BAIXA/i.test(R.btc.regime)?'bad':'obs')},'BTC '+R.btc.regime+(R.btc.preco?' · '+R.btc.preco:'')):null,h('span',{class:'pmuted small'},'Lista de '+dia(R.quando))),
      R.cobertura?h('p',{class:'pmuted small'},R.cobertura):null,
      !cands.length?h('p',{class:'pmuted'},R.resumo||'Nenhuma candidata nesta varredura.'):h('div',{class:'cands'},cands.map(k=>{const cls=ESTC[String(k.estado||'').toUpperCase()]||'obs';
        return h('details',{class:'cand '+cls},h('summary',{},h('b',{},k.ativo),h('span',{class:'tg '+cls},k.estado||'—'),h('small',{},[k.par,k.corretora].filter(Boolean).join(' · '))),
          h('div',{class:'kv'},[['Tese',k.tese],['Cotação',k.cotacao],['Gatilho',k.gatilho],['Faixa de entrada',k.faixa],['Preço máximo',k.max],['Invalidação',k.invalidacao],['Alvo',k.alvo],['Retorno/risco',k.rr],['Falta',k.falta]].filter(x=>x[1]).map(([a,b])=>h('div',{},h('span',{},a),h('b',{},String(b))))),ehGatilho(k)?botaoBinance(k,false):null)})),
      R.link?h('a',{class:'plink',href:R.link,target:'_blank',rel:'noopener'},'Abrir o documento completo ↗'):null));
  }
  c.append(cartao('Monitor de gatilhos',h('p',{},iv.monitor?iv.monitor.resumo||'Sem registro.':'Ainda sem registro do monitor.'),iv.monitor?h('p',{class:'pmuted small'},'Atualizado '+dia(iv.monitor.quando)):null));
  c.append(cartao('Alertas (14 dias)',!iv.alertas.length?h('p',{class:'pmuted'},'Nenhum alerta ainda.'):iv.alertas.map(x=>h('button',{class:'li',onclick:()=>mostrarAlerta(x)},h('span',{class:'tg '+(ESTC[(x.estado||'').toUpperCase()]||'obs')},x.estado||'Alerta'),h('b',{},x.ativo||x.titulo),h('span',{},dia(x.t))))));
  c.append(h('p',{class:'pmuted small'},'Informação para estudo, não recomendação. A decisão e a execução das ordens são suas.'));
}
function avisos(c,av,d){
  const msg=h('p',{class:'pmuted',role:'status'});
  const txt={ativo:'Este aparelho recebe os avisos. Alertas de gatilho abrem em tela cheia quando você toca na notificação ou abre o app.',
    desligado:'Toque em Ativar para receber os alertas neste aparelho.',bloqueado:'As notificações estão bloqueadas para este app. Libere nas configurações do celular (Notificações → Venus) e volte aqui.',
    instalar:'No iPhone, os avisos só funcionam com o app instalado: no Safari, toque em Compartilhar → Adicionar à Tela de Início, abra pelo ícone da Venus e ative aqui.',
    'sem-suporte':'Este navegador não recebe avisos. No Android use o Chrome; no iPhone, instale pela Tela de Início (iOS 16.4 ou mais novo).'}[av];
  const bts=h('div',{class:'prow'});
  if(av==='desligado'||av==='ativo')bts.append(h('button',{class:'cta',onclick:async e=>{e.target.disabled=true;msg.textContent='Ativando…';try{await ativarAvisos();msg.textContent='Pronto: avisos ligados neste aparelho.';await carregar();render()}catch(err){msg.textContent=err.message;e.target.disabled=false}}},av==='ativo'?'Reativar':'Ativar avisos'));
  if(av==='ativo')bts.append(h('button',{class:'ghost',onclick:async e=>{e.target.disabled=true;msg.textContent='Enviando…';try{const r=await testarAvisos();msg.textContent=r.ok?'Enviado. Deve chegar em alguns segundos.':'Nenhum aparelho recebeu. Toque em Reativar e tente de novo.'}catch(err){msg.textContent=err.message}e.target.disabled=false}},'Enviar teste'));
  c.append(cartao('Avisos neste aparelho',h('p',{},txt),bts,msg,h('p',{class:'pmuted small'},`Aparelhos seus inscritos: ${d.push.aparelhos}.`)),
    cartao('O que avisa',h('ul',{class:'plist'},h('li',{},'Gatilho confirmado, preço máximo ultrapassado ou tese invalidada (monitor de hora em hora).'),h('li',{},'Ativo novo em gatilho no radar das 07:38.'),h('li',{},'Alertas marcados para a equipe da Venus.')),
      h('p',{class:'pmuted small'},'Sem mudança, nada é enviado. No iPhone o aviso segue o modo silencioso do celular; no Android ele toca e vibra.')));
}

/* ---------- rotas e ligação com o escritório ---------- */
async function rota(p){
  if(!(await carregar()))return false;
  abrir(p.get('alerta')?'invest':null);
  const id=p.get('alerta');if(id){const a=todosAlertas().find(x=>x.id===id);if(a)mostrarAlerta(a)}
  if(p.get('teste'))mostrarTeste();
  return true;
}
window.VenusPainel={abrir:async q=>{if(await carregar())abrir(q);else(app().openLogin||(()=>{}))()},fechar,
  aposLogin:async()=>{await carregar();if(modoApp)abrir();ciclo()},sair:()=>{dados=null;fechar()}};
const bp=$('bpainel');if(bp)bp.onclick=()=>window.VenusPainel.abrir();
const hl=$('hlogin');if(hl)hl.onclick=async()=>{if(await carregar())abrir();else(app().openLogin||(()=>{}))()};
(async()=>{const ok=modoApp||qs.get('alerta')||qs.get('teste')?await rota(qs):await carregar();ciclo();
  if(ok&&(qs.get('alerta')||qs.get('teste')))history.replaceState(null,'',location.pathname+(modoApp?'?app=1':''))})();
})();
