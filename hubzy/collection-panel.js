'use strict';

globalThis.RotomCollectionPanel=(()=>{
  const C=RotomCollection,R=RotomCollectionRead;
  const styles=`
    #collection{font-variant-numeric:tabular-nums;color:#fff0da;overflow-wrap:anywhere}
    #collection small{display:block;color:#e6caba;font-size:12px;line-height:1.45}
    #collection header,#collection .cl-line{display:flex;align-items:center;justify-content:space-between;gap:7px}
    #collection header b{font-size:15px}
    #collection header button{font-size:12px;padding:6px 9px}
    #collection .cl-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin-block:10px 6px}
    #collection .cl-box{border:1px solid #835663;border-radius:7px;background:#382630;padding:8px 7px;text-align:left}
    #collection .cl-box b{color:#ffda83;font-size:19px;display:block;line-height:1.2}
    #collection .cl-box small{font-weight:bold}
    #collection .cl-status{padding:6px 0;color:#a2f0c8}
    #collection .cl-alert{color:#ffcc8f}
    #collection summary{cursor:pointer;font-size:12px}
    #collection details p{font-size:12px;color:#f6d6c5;line-height:1.45}
    #collection .cl-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
    #collection select,#collection input{font-size:13px;background:#271b27;color:#fff0da}
    #collection .cl-result{display:block;margin:5px 0;font-size:12px;color:#edccba}
    #collection article{padding:9px 10px;border:1px solid #744656;border-radius:7px;background:#382430;margin-bottom:6px}
    #collection .cl-name{font-size:14px;font-weight:bold}
    #collection .cl-role{font-size:11px;font-weight:bold;background:#513548;color:#ffdf98;border-radius:5px;padding:4px 6px;text-align:center}
    #collection .cl-active{color:#a6f3dc;background:#204945}
    #collection .cl-project{color:#cee2ff;background:#354366}
    #collection .cl-sale,#collection .cl-discard{background:#673638;color:#ffd492}
    #collection .cl-why{color:#ffdfad;font-size:12px;line-height:1.45;margin:5px 0 0}
    #collection article summary{padding:5px 0 0;color:#bfe5ff}
    #collection article details{margin:2px 0 0}
    #collection article small{margin-top:3px}
    #collection [hidden]{display:none!important}
    #collection .cl-empty{padding:10px;background:#382430;border-radius:7px;margin-top:7px}
    #collection button:focus-visible,#collection summary:focus-visible{outline:2px solid #ffdd89}
  `;
  function create({db,dex,esc,fmt,time,deals}){
    let owner='',seq=0,root,expiry,model={rows:[],reasons:[]},inventory={},error='',saving=false;
    const $=id=>root?.querySelector('#cl-'+id);
    const live=()=>root?.isConnected&&owner&&owner===R.trainer();
    const number=n=>Number.isSafeInteger(n)?fmt(n):'—';
    const count=()=>model.rows.filter(C.candidate).length;
    const option=(value,label)=>`<option value="${value}">${esc(label)}</option>`;
    function summary(){
      if(!owner||owner!==R.trainer()||!inventory.collection)return 'Equipe, Coleção, Depot e planos';
      return inventory.collection.rows.length+' na Coleção · '+(model.reasons.length?'Conferir leituras':count()+' para revisar');
    }
    async function load(problem=''){
      const gen=++seq,nick=R.trainer();
      if(nick!==owner){
        clearTimeout(expiry);
        owner=nick;model={rows:[],reasons:[]};inventory={};error='';
        if(root?.isConnected)layout();
      }
      if(!nick)return;
      try{
        const data=await db.get(C.dataKeys(nick));
        if(gen!==seq||nick!==R.trainer())return;
        const state=C.context(data,nick);
        inventory=state.inventory||{};
        model=C.review(state,Date.now());
        clearTimeout(expiry);
        if(model.expires)expiry=setTimeout(()=>void load(),Math.max(0,model.expires-Date.now()));
        error=problem;
        if(live())draw();
      }catch{if(gen===seq&&live())$('status').textContent='Leitura indisponível. Tente atualizar.';}
    }
    const tick=R.observe({db,dex,changed:load});
    R.guard(nick=>nick&&nick===owner&&(!model.expires||model.expires>Date.now())?model.rows:[],deals);
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area!=='local'||!owner)return;
      if(C.dataKeys(owner).some(k=>Object.hasOwn(changes,k)))void load();
    });
    function layout(){
      root.innerHTML=`<style>${styles}</style>
        <style>#cl-stats .cl-box[aria-pressed=true] :is(b,small){color:inherit}#cl-stats button{text-align:left}</style>
        <header><b>Origem e planos</b><button id="cl-refresh">Atualizar</button></header>
        <div id="cl-stats" class="cl-stats"></div>
        <small id="cl-status" role="status" class="cl-status">Aguardando o treinador…</small>
        <details id="cl-help"><summary>Leituras e proteção</summary>
          <div id="cl-dates"></div>
          <p>Abra o Depot no Centro Pokémon. Visite as abas Depot e Coleção por alguns segundos, sem filtros. Atualizar lê só o que está aberto.</p>
          <p>Confira o PvP no Sniper e abra suas inscrições em Torneio. O Guia só conhece os times lidos. Planos pessoais ficam neste aparelho.</p>
          <p>O Guia pede confirmação ao reconhecer a seleção manual de um Pokémon para o RMT ou o envio ao Depot. A Auto Venda de capturas e a venda no NPC continuam sob controle do jogo.</p>
          <p>Antes de qualquer saída, confira a ficha, as passivas e as formações salvas. A indicação de evolução é uma triagem por atributos. Nenhum botão aqui move, anuncia ou vende.</p>
        </details>
        <div class="cl-filters"><label>Origem<select id="cl-source">${option('','Todas')+
          Object.entries(C.sources).map(([k,v])=>option(k,v)).join('')}</select></label>
          <label>Função<select id="cl-role"></select></label></div>
        <input type="search" id="cl-query" placeholder="Buscar espécie" aria-label="Buscar espécie" maxlength="60">
        <div class="cl-line"><small id="cl-count" class="cl-result"></small><button id="cl-clear" hidden>Limpar filtros</button></div><div id="cl-list"></div>
        <button id="cl-more" hidden>Mostrar mais</button>`;
      $('refresh').onclick=async()=>{await tick(true);await load();};
      $('clear').onclick=()=>{
        $('source').value=$('role').value=$('query').value='';renderList();$('query').focus();
      };
      $('stats').onclick=e=>{
        const b=e.target.closest('[data-source]');
        if(!b)return;
        $('source').value=$('source').value===b.dataset.source?'':b.dataset.source;
        renderList();
      };
      $('query').oninput=()=>renderList();
      $('source').onchange=$('role').onchange=()=>renderList();
    }
    function draw(){
      const role=$('role').value;
      $('stats').innerHTML=Object.entries(C.sources).map(([id,name])=>{
        const box=inventory[id],count=box?.rows.length;
        return `<button data-source="${id}" class="cl-box"><small>${name}</small><b>${number(count)}</b></button>`;
      }).join('');
      $('dates').innerHTML=Object.entries(C.sources).map(([id,name])=>{
        const box=inventory[id];
        return `<small>${name} · ${box?time(box.at)+(box.partial?' · parcial':''):'sem leitura'}</small>`;
      }).join('');
      $('status').classList.toggle('cl-alert',!!(error||model.reasons.length));
      $('status').textContent=error||(model.reasons.length?'Sem sugestões de saída. Confira '+model.reasons.join(', ')+'.':
        count()?count()+' para revisar. Nenhuma ação automática.':'Nenhuma saída sugerida.');
      $('role').innerHTML=option('','Todas')+option('out','Saídas ('+count()+')')+
        Object.entries(C.roles).map(([k,v])=>option(k,v+' ('+model.rows.filter(r=>r.role===k).length+')')).join('');
      $('role').value=role;
      renderList();
    }
    async function choose(p,value){
      if(!live()||saving||!C.valid(p)||p.duplicate||!Object.hasOwn(C.options,value))return;
      const nick=owner,key=C.plans(nick);
      const save=async()=>{
        const values=(await db.get(key))[key]||{};
        if(!live()||nick!==owner)return;
        if(value==='auto')delete values[p.id];else values[p.id]=value;
        await db.set({[key]:values});
      };
      saving=true;
      try{
        if(navigator.locks)await navigator.locks.request(key,save);else await save();
        if(live()&&nick===owner)await load();
      }catch{if(live())$('status').textContent='Não foi possível salvar este plano.';}
      finally{saving=false;}
    }
    function renderList(max=24){
      for(const b of $('stats').children)b.setAttribute('aria-pressed',String(b.dataset.source===$('source').value));
      $('clear').hidden=!['source','role','query'].some(k=>$(k).value);
      const role=$('role').value,source=$('source').value,term=RotomGuide.normalize($('query').value);
      const list=model.rows.filter(r=>(!source||source===r.source)&&(!role||(role==='out'?C.candidate(r):role===r.role))&&
        RotomGuide.normalize(r.name).includes(term));
      const opened=new Set([...$('list').querySelectorAll('details[open]')].map(d=>d.dataset.id));
      $('count').textContent=number(list.length)+' de '+number(model.rows.length)+' Pokémon';
      $('list').replaceChildren();
      $('more').hidden=list.length<=max;
      $('more').onclick=()=>renderList(max+24);
      for(const p of list.slice(0,max)){
        const card=document.createElement('article');
        const title=esc(p.name)+' · Nv. '+number(p.level);
        card.innerHTML=`<div class="cl-line"><span class="cl-name">${p.shiny?'✨ ':''}${title}</span>
          <span class="cl-role cl-${p.role}">${C.roles[p.role]}</span></div>
          <small>${C.sources[p.source]} · P${number(p.power)} · IV ${number(p.ivTotal)} · Q ${C.decimal(p.quality)} · N ${C.decimal(p.note)}</small>
          <p class="cl-why">${esc(p.why)}</p>`;
        if(C.valid(p)&&!p.duplicate){
          const details=document.createElement('details');
          details.dataset.id=p.id;
          details.open=opened.has(p.id);
          details.innerHTML=`<summary>${p.manual==='auto'?'Definir plano':'Plano · '+C.options[p.manual]}</summary>
            <select aria-label="Plano de ${title} IV ${number(p.ivTotal)}">${Object.entries(C.options).map(([k,v])=>option(k,v)).join('')}</select>
            <small>Vale para esta ficha mesmo ao subir de nível. Titulares continuam protegidos.</small>`;
          const select=details.querySelector('select');
          select.value=p.manual;
          select.onchange=()=>choose(p,select.value);
          card.append(details);
        }
        $('list').append(card);
      }
      if(!list.length)$('list').innerHTML='<small class="cl-empty">'+(role==='out'?'Sem sugestões com estes filtros. Não há venda automática.':
        'Sem fichas nesta seleção. Confira as leituras e os filtros.')+'</small>';
    }
    function mount(host){
      root=document.createElement('div');root.id='collection';host.replaceChildren(root);
      layout();void load();
    }
    return {mount,summary};
  }
  return {create};
})();
