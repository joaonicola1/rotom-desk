'use strict';

globalThis.RotomDealsPanel=(()=>{
  const D=RotomDeals,J=RotomJournal,G=RotomGuide,M=RotomBook;
  const trainer=()=>RotomSniperDOM.taken()?'':RotomBuyDOM.account();
  const pct=n=>(100*n).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
  const cash=(n,c='Coins')=>n==null?'—':Math.round(n).toLocaleString('pt-BR')+' '+c;
  const label=x=>x.name+' · Nv. '+x.level;
  function create({db,esc,time,readMarket,collector,badge,paused}){
    let last=null,selected=null,seq=0;
    const proof=RotomProofDOM.create(db);
    const enabled=()=>!paused()&&collector.status().enabled&&collector.status().history?.enabled;
    const highlight=()=>last?.owner===trainer()&&enabled()&&last.report.hits.some(x=>Date.now()-x.at<120000)?'Revenda simulada':'';
    const summary=()=>highlight()||'Entre moedas, treino e pós-venda';
    const update=async(nick,part,fn)=>{
      const k=J.key(nick,part);
      const save=async()=>{
        const old=(await db.get(k))[k];
        if(!nick||trainer()!==nick)throw Error('Conta alterada.');
        const next=fn(old);
        if(JSON.stringify(next)!==JSON.stringify(old)&&!(old==null&&Array.isArray(next)&&!next.length))
          await db.set({[k]:next});
        return next;
      };
      return navigator.locks?navigator.locks.request(k,save):save();
    };
    async function monitor(owner,groups,now){
      if(!owner||owner!==trainer()||!enabled())return;
      const k=J.key(owner,'training'),training=(await db.get(k))[k]||{};
      if(owner!==trainer()||!enabled()||last?.owner===owner&&last.report.now>now)return;
      const report=D.scan(groups,now,RotomSniperDOM.trainer(),training);
      last={owner,report};badge();
      await update(owner,'track',old=>D.track(old||[],report,groups));
    }
    async function market(nick){
      const book=M.key(nick);
      const [data,[raw,sales]]=await Promise.all([db.get(book),readMarket()]);
      if(!nick||trainer()!==nick)throw Error('Conta alterada.');
      const pages=RotomGems.snapshot(raw,collector.gemReads());
      const offers=raw.filter(r=>!RotomGems.isItem(r)||pages.get(r.itemId)?.at===r.lastSeenAt);
      return M.index(offers,sales,data[book],Date.now());
    }
    // A synchronous trusted click cannot await storage. Prepare a quote when
    // a Pokémon is picked, then validate owner, name, level and freshness again.
    function select(row,code){
      selected=null;
      const owner=trainer();
      if(!owner||!row)return;
      const ticket=selected={owner,row,code,at:Date.now()};
      const k=J.key(owner,'log'),pk=RotomProof.key(owner);
      Promise.all([market(owner),db.get([k,pk])]).then(([groups,data])=>{
        if(ticket!==selected||owner!==trainer())return;
        const now=Date.now();
        ticket.fx=D.exchange(groups,now);
        ticket.log=data[k]||[];
        ticket.receipts=data[pk]?.receipts||[];
        ticket.bands=D.units.map(c=>({c,band:D.quote(groups,row,c,now)}));
      }).catch(()=>{});
    }
    function review(e){
      if(!e.isTrusted||!(e.target instanceof Element))return;
      const button=e.target.closest('button,[role=button]'),sheet=button?.closest('.cm-folha,#modal-corpo');
      if(!sheet||!RotomBuyDOM.visible(sheet)||button.disabled||!/^publicar anúncio$/i.test(button.innerText.trim()))return;
      const text=G.normalize(sheet.innerText).replace(/\s+/g,' ');
      if(!/novo anuncio|total do anuncio|preco por unidade/.test(text))return;
      const t=selected,owner=trainer(),lv=text.match(/\bnv\.?\s*([\d.]+)/);
      const valid=owner&&t?.owner===owner&&Date.now()-t.at<120000&&text.includes(G.normalize(t.row.name))&&
        Number(lv?.[1].replaceAll('.',''))===t.row.level;
      const fields=[...sheet.querySelectorAll('input[type=number],input[inputmode=numeric]')].filter(RotomBuyDOM.visible);
      const raw=fields.length===1?fields[0].value:'';
      const price=/^\d+$/.test(raw)||/^\d{1,3}(?:\.\d{3})+$/.test(raw)?Number(raw.replaceAll('.','')):null;
      const unit=text.match(/(?:minimo|por unidade)\s*[\d.]*\s*(coins?|gemas?)\s*\/un/i)?.[1];
      const c=unit?.startsWith('coin')?'Coins':unit?'Gemas':null;
      const lines=[];
      let cheap=false;
      if(valid&&t.bands){
        const specific=RotomProof.code(text);
        const conflict=t.code&&specific&&t.code!==specific;
        const basis=conflict?null:RotomProof.basis(t.log,t.receipts,t.row,specific||t.code);
        lines.push(label(t.row));
        if(conflict)lines.push('Código divergente. Confira o exemplar antes de publicar.');
        else if(!basis)lines.push('Sem custo confirmado. Confira a ficha no Histórico de compras e o código do anúncio.');
        else{
          lines.push(basis.source+' #'+basis.code+' · Compra '+cash(basis.buy.gross,basis.buy.currency)+
            (basis.extra?' · Custos adicionais '+cash(basis.extra):''));
          if(basis.source==='Possível')lines.push('Sem código na seleção. Estimativa por nome e nível, confirme o exemplar.');
        }
        for(const r of t.bands){
          if(c&&r.c!==c)continue;
          const b=r.band;
          lines.push(b?'Venda rápida '+cash(b.low,r.c)+' · Mediana '+cash(b.mid,r.c)+' · '+b.count+' vendas · '+time(b.last):
            r.c+' · Sem amostra suficiente');
          const floor=basis?D.equilibrium(basis.buy,r.c,t.fx,basis.extra):null;
          if(basis)lines.push(floor?'Equilíbrio '+cash(floor,r.c):'Sem câmbio suficiente para calcular o equilíbrio.');
          if(!c||!Number.isSafeInteger(price)||price<=0)continue;
          const net=G.net(price,c,true);
          lines.push('Líquido '+cash(net.after,c)+' menos '+cash(net.pension)+' de pensão por dia.');
          const outcome=basis&&D.result(basis.buy,{gross:price,currency:c},t.fx,basis.extra);
          if(outcome)lines.push((outcome.profit<0?'Perda estimada de ':'Ganho estimado de ')+cash(Math.abs(outcome.profit))+
            ' com uma diária'+([c,basis.buy.currency].includes('Gemas')?' e câmbio estimado.':'.'));
          if(b&&price<b.low||floor&&price<floor)cheap=true;
        }
      }else lines.push('Sem ficha única e recente para estimar a venda.');
      if(!c||!Number.isSafeInteger(price)||price<=0)lines.push('Confira manualmente a moeda e o total.');
      const msg=(cheap?'Risco de venda barata':'Confira antes de publicar')+'\n'+lines.join('\n')+'\n\nPublicar este anúncio agora?';
      let ok=false;
      try{ok=!!owner&&window.confirm('Rotom Desk · '+msg)&&trainer()===owner;}
      finally{if(!ok){e.preventDefault();e.stopImmediatePropagation();}else selected=null;}
    }
    window.addEventListener('click',review,true);
    function mount(host){
      const nick=trainer(),id=++seq,root=document.createElement('section');
      root.id='deals';
      host.replaceChildren(root);
      const live=()=>root.isConnected&&id===seq&&nick&&trainer()===nick;
      if(!live()){root.textContent='Aguardando o treinador no jogo.';return;}
      const $=key=>root.querySelector('#dl-'+key);
      const small=s=>`<small>${esc(s)}</small>`;
      const card=(title,desc,cls='')=>`<article class="${cls}"><b>${esc(title)}</b>${desc}</article>`;
      const names=['Radar','Diário','Pós-venda','Revendedores'];
      const btn=(key,s)=>`<button type="button" id="dl-${key}">${s}</button>`;
      const field=(key,title,type='number',attrs='')=>`<label>${title}<input id="dl-${key}" type="${type}" ${attrs}></label>`;
      let tab=0,state={},request=0;
      root.innerHTML=`<style>
        #deals{font-size:13px;color:#fff0dc;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
        #deals article,#deals details{padding:10px;background:#372330;border:1px solid #875961;border-radius:9px;margin:7px 0}
        #deals article b,#deals summary{color:#ffdb8b}
        #deals summary{cursor:pointer;font-weight:700}
        #deals small,#deals label{display:block;color:#f1d6c6;font-size:12px;line-height:1.45;margin-top:4px}
        #deals .good{background:#183b34;border-color:#428a75}
        #deals .good b{color:#a3ffdb;font-size:14px}
        #deals nav,#deals .pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:6px 0}
        #deals input,#deals select,#deals button{font-size:12px;min-width:0;width:100%;box-sizing:border-box}
        #deals input,#deals select{margin-top:3px}
        #deals button[aria-pressed=true]{background:#ffce72;color:#381c29;text-shadow:none}
        #deals header{display:flex;justify-content:space-between;align-items:center;color:#a3ffdb}
        #deals header button{width:auto}
        #dl-msg{color:#ffcf86}
      </style><header><b>◉ Só simulação</b>${btn('reload','Atualizar')}</header>
      <nav>${names.map((n,i)=>btn(i,n)).join('')}</nav><div id="dl-msg" role="status"></div><div id="dl-body"></div>`;
      const message=s=>{if(live())$('msg').textContent=s;};
      const run=fn=>async e=>{
        if(!live()||!e.isTrusted)return;
        e.currentTarget.disabled=true;
        const control=e.currentTarget;
        try{await fn();}catch(err){message(err.message||'Falha na leitura local.');}
        finally{control.disabled=false;}
      };
      const delta=d=>d?small('Resultado estimado '+(d.profit>=0?'+':'')+cash(d.profit)+' · '+pct(d.roi)):small('Conversão indisponível');
      const hit=r=>card(r.name+' · '+pct(r.roi),small('#'+r.id+' · '+r.q+' un. · '+time(r.at))+
        small(cash(r.entry,r.from)+' → '+cash(r.exit,r.currency))+
        (r.target?small('Nv. '+r.level+' → '+r.target+' · '+(r.hours||'—')+' h · '+cash(r.extra)):'')+
        small('Taxa '+cash(r.fee,r.currency)+' · Pensão '+cash(r.pension))+
        small(r.count+' vendas em 7 dias · '+cash(r.profit)+' equivalentes')+
        (r.floor!=null?small('Concorrente por '+cash(r.floor,r.currency)+'/un.'):'')+
        (r.reason?small(r.reason):''),r.reason?'':'good');
      function radar(){
        const {report:r,training:t,track}=state,f=r.fx;
        const trained=r.hits.filter(x=>x.target),cross=r.hits.filter(x=>!x.target);
        const complete=h=>track.filter(x=>r.now-x.start>=h*3600000);
        const score=h=>complete(h).filter(x=>x.signal&&x.signal-x.start<=h*3600000).length+'/'+complete(h).length;
        $('body').innerHTML=card(r.hits.length+' sinais · '+r.checked+' ofertas',small('Entre moedas '+cross.length+' · Com treino '+trained.length)+
          small(r.priced+' cenários avaliados · '+time(r.now))+
          small('Margem mínima de 15% após taxa e uma diária. Confirme disponibilidade e negociação no RMT.'),'good')+
          (f?`<details><summary>1 Gema ≈ ${cash(f.mid)}</summary>${small('Usamos o maior custo e a menor receita. Referências das últimas 24 h.')}
          ${f.refs.map(x=>small(x.name+' · '+cash(x.rate))).join('')}</details>`:small('Câmbio indisponível. Exigimos 3 itens com 5 vendas por moeda em 24 h.'))+
          r.hits.map(hit).join('')+`<details><summary>Treino e Exp. Share</summary>
          ${small('Projeção até o próximo patamar de nível. Informe o tempo e o custo total de desviar o treino.')}
          <div class="pair">${field('hours','Horas','number','min="1" max="720"')}${field('cost','Custo em Coins','number','min="0"')}</div>
          ${btn('apply','Recalcular treino')}</details>
          <details><summary>Em revisão · ${r.watch.length}</summary>${r.watch.map(hit).join('')||small('Sem cotações comparáveis.')}</details>
          <details><summary>Sinais dos últimos 7 dias · ${track.length}</summary>${small('Vendas compatíveis após 24 h e 72 h de observação. Não comprovam compra nem lucro.')}
          ${small('Até 24 h · '+score(24)+'   |   Até 72 h · '+score(72))}
          ${track.slice(0,20).map(x=>small('#'+x.id+' '+x.name+' · '+cash(x.entry,x.from)+' → '+cash(x.exit,x.currency)+' · '+(x.signal?'compatível em '+time(x.signal):r.now-x.start>=259200000?'sem saída observada em 72 h':'em observação'))).join('')}</details>`;
        $('hours').value=t.hours||'';$('cost').value=t.cost??0;
        $('apply').onclick=run(async()=>{
          const hours=$('hours').valueAsNumber,cost=$('cost').valueAsNumber;
          if(!Number.isInteger(hours)||hours<1||hours>720||!Number.isSafeInteger(cost)||cost<0)throw Error('Informe de 1 a 720 horas e um custo inteiro em Coins.');
          await update(nick,'training',()=>({cost,hours}));await load();
        });
      }
      const pair=x=>card(label(x.purchase)+' → Nv. '+x.sale.level,small(cash(x.purchase.gross,x.purchase.currency)+' → '+cash(x.sale.gross,x.sale.currency))+
        small(time(x.purchase.at)+' → '+time(x.sale.at))+delta(D.result(x.purchase,x.sale,state.report.fx)));
      function journal(){
        const {log,data,report}=state;
        const cards=J.timeline(log,report.fx);
        $('body').innerHTML=`<details ${cards.length?'':'open'}><summary>Registrar por código individual</summary>
          ${small('Use o código da ficha no histórico do RMT. Registre em ordem. Revenda é a venda posterior por outro treinador.')}
          <div class="pair">${field('code','Código','text','inputmode="numeric" maxlength="24"')}${field('name','Espécie','text','maxlength="80"')}
          ${field('level','Nível')}<label>Evento<select id="dl-type"><option>Compra</option><option>Evolução</option><option>Venda</option><option>Revenda</option></select></label>
          ${field('gross','Preço ou custo')}<label>Moeda<select id="dl-unit"><option>Coins</option><option>Gemas</option></select></label></div>
          ${btn('save','Registrar no diário')}</details>`+
          cards.map(c=>card('#'+c.code+' · '+label(c.last),c.events.map(x=>small(x.type+' · '+label(x)+' · '+cash(x.gross,x.currency))+
            (x.delta?delta(x.delta):'')).join('')+(c.buy&&!c.sold?small('Equilíbrio em '+D.units.map(u=>cash(D.equilibrium(c.buy,u,report.fx,c.extra),u)).join(' ou ')):''))).join('')+
          small(proof.status())+
          `<details><summary>Recibos de compra · ${state.receipts.length}</summary>
          ${small('Abra uma ficha no Histórico de compras do RMT. Ao anunciar, veja a ficha na seleção para conferir o código.')}
          ${state.receipts.map(r=>small('#'+r.code+' · '+label(r)+' · '+cash(r.gross,r.currency)+' · '+time(r.at))).join('')}</details>`+
          (log.length?btn('undo','Desfazer último registro'):'')+
          small('Estimativas com uma diária de pensão, custos informados e câmbio atual. Valores em moedas diferentes são equivalências.')+
          `<details><summary>Histórico do CSV · ${data.mine?.length||0}</summary>${(data.mine||[]).slice().reverse().map(x=>small((x.buyer===nick.toLowerCase()?'Compra':'Venda')+' · '+label(x)+' · '+cash(x.gross,x.currency)+' · '+time(x.at))).join('')||small('Importe na aba Pós-venda.')}
          ${small('Pares prováveis da conta')+ (data.flips||[]).map(pair).join('')}</details>`;
        $('save').onclick=run(async()=>{
          const event={code:$('code').value.trim().replace(/^#/,''),name:$('name').value.trim(),level:$('level').valueAsNumber,
            gross:$('gross').valueAsNumber,currency:$('unit').value,type:$('type').value,at:Date.now()};
          await update(nick,'log',old=>J.append(old||[],event));await load();
        });
        if($('undo'))$('undo').onclick=run(async()=>{
          if(!window.confirm('Remover o último registro manual de #'+log.at(-1).code+' do diário?'))return;
          await update(nick,'log',old=>{
            if(JSON.stringify(old)!==JSON.stringify(log))throw Error('O diário mudou. Atualize antes de desfazer.');
            return log.slice(0,-1);
          });
          await load();
        });
      }
      function follow(){
        const {data}=state;
        $('body').innerHTML=card('Tabela de preços · Pokémon',small('Escolha o CSV do jogo. Processamento local para '+nick+'. O arquivo não é enviado.')+
          '<input id="dl-file" type="file" accept=".csv" aria-label="Importar CSV de Pokémon">'+
          small(data.count?data.count+' vendas válidas no último arquivo · '+time(data.at):'Importe novamente para acompanhar novas vendas.'))+
          small('Pares prováveis por comprador, espécie, brilho, potência, IV, qualidade, nota e nível. Confirme pelo código individual na Tabela de preços.')+
          (tab===2?small('Preço que recebemos e possível revenda. O resultado estimado é do comprador.')+
            ((data.after||[]).map(pair).join('')||small('Nenhuma revenda posterior identificada nos dados disponíveis.')):
            small('Última importação · até 20 treinadores. Estimativas com câmbio atual e uma diária, sem custo do treino.')+
            ((data.people||[]).map(r=>card(r.name+' · '+r.total+' pares',small(r.trained+' com treino · '+r.cross+' entre moedas')+
              small(r.positive+' positivos em '+r.estimated+' avaliados · '+(r.estimated?cash(r.profit):'sem estimativa')))).join('')||small('Sem pares para avaliar.')));
        $('file').onchange=run(async()=>{
          const file=$('file').files[0];
          if(!file||file.size>6000000)throw Error('Use um CSV de até 6 MB.');
          const rows=J.parse(await file.text());
          if(!live())return;
          await update(nick,'csv',prior=>({...J.analyze(rows,nick,state.report.fx,prior),at:Date.now()}));
          await load();
        });
      }
      function draw(){
        if(!live()||!state.report)return;
        names.forEach((_,i)=>$(i).setAttribute('aria-pressed',String(i===tab)));
        message(tab===0&&!enabled()?'Coleta ou histórico em pausa. Leitura local sem novos alertas.':'');
        if(tab===0)radar();else if(tab===1)journal();else follow();
      }
      async function load(){
        const current=++request;
        message('Consultando o mercado local…');
        try{
          const keys=['log','training','csv','track'].map(p=>J.key(nick,p));
          const pk=RotomProof.key(nick);
          const [groups,saved]=await Promise.all([market(nick),db.get([...keys,pk])]);
          if(!live()||request!==current)return;
          const [log=[],training={},data={},track=[]]=keys.map(k=>saved[k]);
          const report=D.scan(groups,Date.now(),RotomSniperDOM.trainer(),training);
          state={log,training,data,track,report,receipts:saved[pk]?.receipts||[]};draw();
        }catch{message('Leitura indisponível. Tente atualizar.');}
      }
      $('reload').onclick=load;
      names.forEach((_,i)=>$(i).onclick=()=>{tab=i;draw();});
      const check=setInterval(()=>{
        if(!live()){clearInterval(check);root.replaceChildren();return;}
        if(tab===0&&state.report&&Date.now()-state.report.now>60000&&!root.querySelector('details[open]'))void load();
      },500);
      void load();
    }
    return {mount,monitor,highlight,summary,select,proof};
  }
  return {create};
})();
