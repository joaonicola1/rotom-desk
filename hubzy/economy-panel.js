'use strict';
globalThis.RotomEconomyPanel=(()=>{
  const E=RotomEconomy,M=RotomBook,A=RotomAccount,D=RotomBuyDOM,R=RotomStrategy;
  const trainer=()=>RotomSniperDOM.taken()?'':D.account();
  function create({db,fmt,esc,time,readMarket,badge,collector,go,deals}){
    let current='',alert='',tip='',root,mode='Gemas',session=0,busy=false;
    const money=(n,c)=>n==null?'—':fmt(n)+' '+c;
    const small=s=>`<small>${esc(s)}</small>`;
    const pair=(a,b)=>`<div class="ec-line"><b>${esc(a)}</b><strong>${esc(b)}</strong></div>`;
    const $=s=>root.querySelector('#ec-'+s);
    async function read(nick,update=true,background=false){
      if(!nick||nick!==trainer())throw Error();
      const at=Date.now(),range=R.period(at),bk=M.key(nick),ck=E.costsKey(nick);
      const keys=background?[bk]:[...R.keys(nick,at,range),ck];
      const [data,[raw,sales]]=await Promise.all([db.get(keys),readMarket()]);
      if(nick!==trainer())throw Error();
      const now=Date.now();
      const book=data[bk],pages=RotomGems.snapshot(raw,collector.gemReads());
      const offers=raw.filter(r=>!RotomGems.isItem(r)||pages.get(r.itemId)?.at===r.lastSeenAt);
      const groups=M.index(offers,sales,book,now);
      const listings=(book?.own?.rows||[]).map(r=>E.pricing(r,groups,now));
      const counter=listings.filter(r=>r.cheaper).length,latest=now-book?.at<86400000;
      const newAlert=latest&&counter?counter+' abaixo do seu preço':'';
      const wallets=await change(nick,previous=>{
        const updated={};
        for(const unit of E.units){
          const old=E.wallet(previous[unit],unit);
          updated[unit]=update&&collector?.status().enabled&&collector?.status().history?.enabled&&
            (!old.at||now-old.at>=30000)?E.simulate(old,unit,groups,now,RotomSniperDOM.trainer()):old;
        }
        return updated;
      });
      if(nick!==trainer())throw Error();
      current=nick;alert=newAlert;
      tip=wallets.Gemas.open.length+' em estoque · '+money(wallets.Gemas.profit,'Gemas')+' de lucro virtual';
      badge();
      if(background){
        await deals?.monitor(nick,groups,now);
        return;
      }
      const view=R.report(data,nick,now,range),account=A.report(data,nick,now);
      const ledger=E.basis(book,data[ck]);
      return {view,data,book,ledger,groups,listings,wallets,account,offers,sales,latest,now};
    }
    async function change(nick,fn){
      const key=E.key(nick);
      const run=async()=>{
        if(!nick||nick!==trainer())throw Error();
        const old=(await db.get(key))[key]||{};
        if(nick!==trainer())throw Error();
        const next=fn(old);
        if(JSON.stringify(old)!==JSON.stringify(next))await db.set({[key]:next});
        return next;
      };
      return navigator.locks?navigator.locks.request(key,run):run();
    }
    const styles=`#economy{color:#fff2de;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
      #economy small{display:block;color:#edcebf;line-height:1.45;font-size:12px}
      #economy button,#economy input,#economy select{font-size:12px;min-width:0}
      #economy .ec-line{display:flex;justify-content:space-between;align-items:center;gap:6px;margin:5px 0;font-size:13px}
      #economy strong{color:#ffda88;text-align:right}
      #economy article,#economy details{display:block;padding:9px;border-radius:8px;background:#382633;border:1px solid #795362;margin:7px 0}
      #economy summary{cursor:pointer;font-size:13px}
      #economy .ec-main{background:#203d3a;border-color:#4b7d75}
      #economy .ec-main strong{color:#aaf5d6;font-size:17px}
      #economy nav{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin:6px 0}
      #economy nav button[aria-pressed=true]{background:#ffda89;color:#301923;text-shadow:none}
      #economy .ec-warning{color:#ffd395}
      #economy button{padding:6px 8px}
      #economy .ec-num{display:grid;grid-template-columns:1fr 1fr;gap:5px}`;
    function mount(host,initial){
      const nick=trainer(),gen=++session;mode=initial;
      root=document.createElement('section');root.id='economy';host.replaceChildren(root);
      const live=()=>session===gen&&root.isConnected&&nick&&nick===trainer();
      let result,seq=0;
      root.innerHTML=`<style>${styles}</style><div class="ec-line"><b>Economia e Feira</b><button id="ec-update">Atualizar</button></div>
        <div class="rd-group">
          <nav aria-label="Dados da conta" class="ec-account">
            <button data-mode="assets">Patrimônio</button><button data-mode="ads">Anúncios</button>
            <button data-mode="sales">Vendas reais</button><button id="ec-market">Meu mercado</button>
          </nav>
          <div class="rd-label">${PiTools.icon('guia',18)} Simulações · saldo virtual</div>
          <nav aria-label="Carteiras virtuais"><button data-mode="Gemas">Gemas</button><button data-mode="Coins">Coins</button></nav>
        </div>
        <small id="ec-status" role="status"></small><div id="ec-body"></div>`;
      const tiles=(rows,render)=>{
        const container=document.createElement('div'),more=document.createElement('button');
        const filters={assets:['Sem valor estimado',p=>!E.units.some(k=>p.quotes[k].value)],
          ads:['Concorrente mais barato',p=>p.cheaper],sales:['Custo pendente',p=>p.profit==null]};
        const [label,matches]=filters[mode];
        const filtered=rows.filter(matches);
        let selected=rows;
        if(filtered.length){
          const focus=document.createElement('input'),line=document.createElement('label');
          focus.type='checkbox';line.append(focus,label+' · '+fmt(filtered.length));$('body').append(line);
          focus.onchange=()=>{
            selected=focus.checked?filtered:rows;
            shown=0;container.replaceChildren();append();
          };
        }
        container.className='rd-grid';
        $('body').append(container,more);
        const rendered=new Map();
        let shown=0;
        function append(){
          for(const item of selected.slice(shown,shown+20)){
            if(!rendered.has(item))rendered.set(item,render(item));
            container.append(rendered.get(item));
          }
          shown+=20;more.hidden=shown>=selected.length;
        }
        more.textContent='Mostrar mais';more.onclick=append;append();
      };
      const tile=(s,tag='article')=>{const el=document.createElement(tag);el.innerHTML=s;return el;};
      function wallet(unit,w){
        const amount=n=>money(n,unit);
        const scan=E.signals(unit,result.groups,result.now,RotomSniperDOM.trainer());
        const signals=scan.hits.slice(0,6).map(h=>{
          const why=w.seen.includes(h.id)?'Entrada já simulada':h.cost>w.cap?'Acima do teto virtual':
            result.now-h.at>120000?'Mais de 2 min desde a leitura':'Confira a próxima simulação';
          const traits=h.traits?'Nv. '+fmt(h.traits.level)+' · P'+h.traits.power+' · IV '+h.traits.iv:h.q+' un.';
          return tile(pair(h.name,amount(h.cost))+small(traits+' · mediana por unidade '+amount(h.mid))+
            small('Saída por unidade '+amount(h.exit)+' · ganho estimado '+amount(h.profit)+' ('+fmt(h.roi*100)+'%)')+
            small(h.daily+' vendas em 24 h · '+time(h.at)+' · '+why)+
            (unit==='Gemas'&&h.pension?small('Pensão adicional · '+money(h.pension,'Coins')):'')).outerHTML;
        }).join('');
        $('body').innerHTML=`<article class="ec-main">${pair('Saldo virtual',amount(w.cash))}
          ${pair('Lucro simulado',amount(w.profit))}${small('Inicial '+amount(w.initial)+' · até '+amount(w.cap)+' por lote')}
          ${small('Estoque a custo · '+amount(w.open.reduce((s,p)=>s+p.cost,0))+' · '+w.open.length+' de 3 vagas')}
          ${unit==='Gemas'?small('Pensão à parte · '+money(w.pension,'Coins')):''}</article>
          ${unit==='Coins'?'<button id="ec-real">Configurar Feira real em Coins</button>':''}
          <div class="ec-line"><b>Margem mínima de 15%</b><button id="ec-switch">${w.enabled?'Pausar':'Retomar'}</button></div>
          ${small(!w.enabled?'Simulação pausada.':!collector.status().enabled||!collector.status().history?.enabled?'Ative a coleta e o histórico da Feira.':
            w.at?'Última análise · '+time(w.at)+' · '+w.checked+' ofertas examinadas':'Aguardando coleta.')}
          ${small('Sem ordens reais. Uma entrada virtual pressupõe que foi possível comprar. A saída exige outra venda pública compatível depois de 2 min.')}
          <details><summary>Ofertas com margem · ${scan.hits.length}</summary>
            ${small('Inclui lotes acima do teto. Últimos 15 min · '+scan.priced+' com preço de referência em '+scan.checked+' examinados.')}
            ${signals||small('Nenhuma oferta atingiu a margem com confiança e giro suficientes.')}</details>
          <div data-switch></div><div data-part="open"><h3>Estoque virtual</h3>${w.open.length?'':small('Nenhuma entrada pendente.')}
          ${w.open.map(p=>`<article>${pair(p.name,amount(p.cost))}${small('Alvo por unidade · '+amount(p.exit)+' · mediana '+amount(p.mid))}
            ${small(time(p.at)+(p.kind==='pokemon'&&result.now-p.at>=86400000?' · pensão vencida, capital preso':''))}</article>`).join('')}
          </div><div data-part="closed"><h3>Saídas simuladas</h3>${w.closed.length?'':small('Sem saídas confirmadas na simulação.')}
          ${w.closed.map(p=>`<article>${pair(p.name,amount(p.profit))}${small('Custo '+amount(p.cost)+' · saída '+amount(p.exit*p.quantity)+' · '+time(p.sold))}</article>`).join('')}</div>`;
        PiTools.sections($('body'),'Carteira virtual',{open:['Estoque','feira'],closed:['Saídas','coin']});
        if($('real'))$('real').onclick=()=>go('fair');
        const reset=tile('<summary>Reiniciar carteira virtual</summary>'+small('Apaga só a simulação em '+unit+' e deixa a carteira pausada.')+
          '<button>Confirmar reinício</button>','details');
        $('body').append(reset);
        reset.querySelector('button').onclick=async()=>{
          if(!live())return;
          try{await change(nick,old=>({...old,[unit]:{...E.wallet(null,unit),enabled:false}}));if(live())void load();}
          catch{if(live())$('status').textContent='Falha ao reiniciar a simulação.';}
        };
        $('switch').onclick=async()=>{
          if(!live())return;
          try{await change(nick,old=>({...old,[unit]:{...E.wallet(old[unit],unit),enabled:!w.enabled}}));if(live())void load();}
          catch{if(live())$('status').textContent='Falha ao salvar a pausa.';}
        };
      }
      function draw(){
        if(!live()||!result)return;
        for(const b of root.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
        const {view,book,groups,ledger,wallets,account,now,listings,latest}=result;
        $('status').textContent=(E.units.includes(mode)?'Simulação em '+mode+' · sem gastar saldo':{assets:'Patrimônio estimado',ads:'Anúncios da conta',sales:'Vendas da conta'}[mode])+' · '+time(now);
        $('body').replaceChildren();
        if(E.units.includes(mode))return wallet(mode,wallets[mode]);
        if(mode==='assets'){
          const {totals,rows}=E.wealth(view,groups,now,account.assets.inventory);
          $('body').innerHTML=small('Cenários parciais e independentes. Não some as moedas. Cada total usa o saldo e as medianas das vendas.')+
            E.units.map(c=>{const x=totals[c];return `<article class="ec-main">${pair(x.quoted?'Total em '+c:'Só saldo',x.cash==null?'—':money(x.cash+x.value,c))}
              ${small('Saldo '+money(x.cash,c)+' · bens '+money(x.quoted?x.value:null,c)+' · '+x.quoted+'/'+rows.length+' fichas')}
              ${x.asks?small('Fora do total · '+money(x.asking,c)+' pedidos por '+x.asks+' fichas sem mediana.'):''}</article>`;}).join('')+
            small('Confira restrições e melhorias. Preços pedidos são os menores anúncios comparáveis lidos nas últimas 2 h. Não garantem venda.')+
            (view.collection.recheck.length?small('Atualize · '+view.collection.recheck.join(', ')):'');
          tiles(rows,p=>tile(`<summary>${esc(p.name)} · ${p.level?'Nv. '+fmt(p.level):fmt(p.quantity)+' un.'}</summary>`+
            small(p.source)+E.units.map(c=>{
              const q=p.quotes[c];
              if(!q.allowed)return small(c+' · fora do corte comum');
              return small(c+' · '+(q.value?money(q.value,c)+' por unidade · '+q.confidence+(q.included?'':' · fora do total'):
                'sem mediana')+' · '+q.count+' vendas')+
                (!q.value&&q.last?small('Última venda comparável · '+money(q.last,c)):'')+
                (q.asking?small('Pedido por unidade · '+money(q.asking,c)+' · '+time(q.seen)):'');
            }).join(''),'details'));
        }else if(mode==='ads'){
          $('body').innerHTML=small(latest?'RMT lido em '+time(book.at):'Abra Meu mercado e use Ler meu RMT para atualizar seus anúncios.')+
            small('Prazo aproximado pelo volume das últimas 24 h e fila observada. Reajuste manual, com piso no primeiro quartil.')+
            (listings.length?'':small('Sem anúncios observados.'));
          tiles(listings,r=>tile(pair(r.name,money(r.price,r.currency))+
            small((r.cheaper?'Concorrência abaixo · ':'Menor concorrente · ')+money(r.floor,r.currency))+
            pair('Preço sugerido',latest?money(r.target,r.currency):'Atualize')+
            small(r.hours&&latest?'Giro estimado · cerca de '+r.hours+' h · '+r.volumeDay+' un./dia':'Sem amostra para estimar o prazo.')));
        }else{
          const total=E.receipts(ledger);
          $('body').innerHTML=`<article class="ec-main">${pair('Lucro apurado',money(total.Coins,'Coins'))}
            ${pair('Em Gemas',money(total.Gemas,'Gemas'))}${small(total.complete+' com custo · '+total.pending+' pendentes')}</article>`+
            small('Histórico parcial de vendas reais lidas em Meu mercado. Informe o custo total do lote e a pensão efetivamente paga. Zero só se não houve custo. Taxas calculadas pelas regras da moeda.');
          tiles(ledger,r=>{
            const el=tile(`<summary>${esc(r.name)} · ${money(r.gross,r.currency)}</summary>${small(time(r.at)+' · '+r.quantity+' un. · taxa '+money(r.fee,r.currency))}
              <label>Custo do lote em ${r.currency}<input class="paid" type="number" min="0" value="${r.paid??''}"></label>
              ${r.kind==='pokemon'?`<label>Pensão paga em Coins<input class="pension" type="number" min="0" value="${r.pension??''}"></label>`:''}
              ${pair('Lucro',r.profit==null?'Pendente':money(r.profit,r.currency))}<button>Salvar custos</button><small role="status"></small>`,'details');
            el.querySelector('button').onclick=async()=>{
              if(!live())return;
              const paid=el.querySelector('.paid').valueAsNumber,pension=el.querySelector('.pension')?.valueAsNumber??0;
              const msg=el.querySelector('[role=status]');
              if(![paid,pension].every(n=>Number.isSafeInteger(n)&&n>=0)){msg.textContent='Informe valores inteiros a partir de zero.';return;}
              const k=E.costsKey(nick);
              try{
                const old=(await db.get(k))[k]||{};
                if(!live())return;
                const next=Object.fromEntries(ledger.filter(p=>old[p.key]).map(p=>[p.key,old[p.key]]));
                await db.set({[k]:{...next,[r.key]:{paid,pension}}});
                if(live())void load();
              }catch{if(live())msg.textContent='Não foi possível salvar.';}
            };
            return el;
          });
        }
      }
      async function load(){
        const revision=++seq;
        $('status').textContent='Consultando o histórico local…';
        try{const data=await read(nick);if(!live()||revision!==seq)return;result=data;draw();}
        catch{if(live())$('status').textContent='Leitura indisponível. Confira a Feira.';}
      }
      for(const b of root.querySelectorAll('[data-mode]'))b.onclick=()=>{mode=b.dataset.mode;draw();};
      $('update').onclick=load;$('market').onclick=()=>go('trade');
      void load();
      const id=setInterval(()=>{
        if(!live()){clearInterval(id);if(gen===session)root.textContent='Treinador mudou. Reabra Economia.';}
      },500);
    }
    async function tick(){
      const nick=trainer();
      if(current!==nick){current=nick;alert='';tip='';badge();}
      if(!nick||busy||!collector?.status().enabled)return;
      busy=true;
      try{await read(nick,true,true);}catch{if(nick===current){alert='';tip='Leitura pendente';}}finally{busy=false;}
    }
    setTimeout(tick,12000);setInterval(tick,90000);
    return {mount,read,highlight:()=>trainer()===current?alert:'',summary:()=>trainer()===current&&tip||'Simulação · sem compras'};
  }
  return {create};
})();
