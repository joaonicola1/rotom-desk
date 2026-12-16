'use strict';

// Only navigation preferences belong here. Never persist a query, a trainer or
// a form payload. The same directory supplies search results and page titles.
globalThis.RotomDirectory=(()=>{
  const preference='rotomDesk:favorites';
  const groups=[
    ['Visão geral','guia',[
      ['central','Central de comando','Central','hoje ganhos automações alertas'],
      ['account','Minha conta','Conta','saldo dados mcp ia'],
      ['strategy','Relatório diário','Relatório','dia receita investimentos'],
      ['farm','Farm inteligente','Farm','hunt xp caçar rendimento progresso ao2 nível bônus abates']
    ]],
    ['Time e PvP','pvp',[
      ['team','Montar time','Time','equipe pokédex posicionamento cobertura'],
      ['collection','Gestor de coleção','Coleção','depot depósito manter vender'],
      ['matches','Partidas PvP','Partidas','winrate vitórias derrotas formação dano'],
      ['events','Torneios','Torneios','showdown campeonato inscrições'],
      ['arena','Evolução e competição','Evolução','simulador refino evoluir'],
      ['pvp','PvP mensal','PvP mensal','ranking top 2000 pr']
    ]],
    ['Mercado','feira',[
      ['price','Consultar preços','Preços','avaliar valor pedras'],
      ['radar','Radar de mercado','Radar','rmt alertas catálogo'],
      ['upgrades','Radar de upgrades','Upgrades','ofertas melhorar farm pvp descartadas'],
      ['shinyLeads','Capturas shiny','Shiny','capturas públicas proposta mensagem rascunho'],
      ['gems','Radar de itens em Gemas','Itens','bicicleta bike rmt'],
      ['resale','Sniper de revenda','Revenda','pokémon alto valor oportunidade coins margem lucro'],
      ['deals','Negociação e revenda','Negociação','sniper moedas treino valorização diário revendedores pós-venda simulação'],
      ['trade','Meu mercado','Mercado','rmt revenda'],
      ['ads','Meus anúncios','Anúncios','concorrência reajuste'],
      ['sales','Histórico de vendas','Vendas','lucro taxas pensão'],
      ['assets','Economia e patrimônio','Patrimônio','carteira saldo bens']
    ]],
    ['Automações','dex',[
      ['buy','Compras e reposição','Compras','loja estoque ultra ball revive potion rmt'],
      ['sniper','Sniper de upgrades PvP','Sniper','compra alertas coins gemas'],
      ['fair','Feira real em Coins','Feira real','compras pedidos revenda carteira'],
      ['bolas','Top Catch','Top Catch','bolas captura piloto']
    ]],
    ['Simulações','coin',[
      ['feira','Feira virtual','Feira virtual','coleta coins simular'],
      ['coins','Simular em Coins','Simular Coins','feira revenda carteira'],
      ['economy','Feira em Gemas','Simular Gemas','revenda simular carteira']
    ]]
  ];
  const titles=new Map(groups.flatMap(([, ,links])=>links.map(([id,title])=>[id,title])));
  const normalize=s=>RotomGuide.normalize(s).replace(/[^a-z0-9]+/g,' ').trim();
  // A small route scene at the right edge of the trainer card. The text has
  // its own opaque space and can grow beyond one line at large font sizes.
  const tree=`<path fill="#205349" d="M5 0h4v2h2v3h2v4h1v4h-2v2H9v3H5v-3H2v-2H0V9h1V5h2V2h2Z"/>
    <path fill="#418953" d="M5 1h4v2h2v3h1v4h1v2h-3v2H4v-2H1v-2h1V6h1V4h2Z"/>
    <path fill="#80bc4d" d="M5 1h4v2h1v2h1v3H8v2H4V8H2V6h1V4h2Z"/>
    <path fill="#cae85e" d="M5 2h3v2H5v2H3V4h2Z"/><path fill="#cb7546" d="M6 14h2v3H6Z"/>`;
  const scene=`<svg class="route" viewBox="0 0 62 34" aria-hidden="true" shape-rendering="crispEdges">
    <path fill="#82d2ee" d="M0 0h62v34H0z"/>
    <path fill="#b3ebf9" d="M0 9h62v12H0z"/>
    <path fill="#fcffec" d="M6 11h5V9h4V6h7v2h3v3h4v2H6ZM37 6h4V4h3V2h5v2h2v2h3v2H37Z"/>
    <path fill="#74bab2" d="M0 16h10v-2h3v-2h4v-2h3v-2h6v2h3v3h4v2h8v-3h4v-2h3V8h4V6h7v3h3v16H0Z"/>
    <path fill="#459e87" d="M0 19h18v-2h8v-2h4v-2h4v-2h7v2h3v2h5v2h13v8H0Z"/>
    <path fill="#3c8752" d="M0 18h18v-2h4v2h3v2h2v-1h4v-2h4v1h4v2h23v5H0Z"/>
    <path fill="#90cd5a" d="M0 21h62v13H0Z"/><path fill="#c8e878" d="M0 22h62v3H0Z"/>
    <path fill="#f6d380" d="M30 21h4v2h3v2h3v3h-7v3h-5v3H13v-3h9v-3h8v-2h4v-2h-4Z"/>
    <g transform="translate(14 8)">${tree}</g><g transform="translate(41 8)">${tree}</g>
    <g transform="translate(48 2) scale(1.4)">${tree}</g>
    <path fill="#479550" d="M18 26h2v2h-2zm-3-1h2v2h-2zm23 6h3v2h-3zm4-2h2v2h-2zm16-1h3v2h-3zm-3 1h2v2h-2z"/>
    <path fill="#fff3a3" d="M19 25h2v1h-2zm21 4h2v1h-2zm17 2h2v1h-2z"/>
    <path fill="#639749" d="M43 29h12v2H43z"/>
    <g transform="translate(42 16) scale(.9)">${PiTools.icon('bolas',16)}</g>
  </svg>`;
  const sprites={
    central:'dex',account:'dex',strategy:'guia',farm:'grass',sniper:'radar',upgrades:'radar',
    price:'coin',resale:'coin',deals:'gem',assets:'coin',gems:'gem',economy:'gem',radar:'radar',bolas:'ultra',buy:'feira',
    team:'bolas',collection:'guia',fair:'feira',ads:'guia',sales:'coin'
  };
  const css=`
    #trainer{background:#e6f7cb;padding:10px 12px;min-height:82px;display:grid;align-content:center;margin-bottom:12px}
    #trainer::before{display:none}
    #trainer .route{position:absolute;height:100%;right:0;top:0;z-index:-1;mask-image:linear-gradient(90deg,transparent,#000 46%)}
    #trainer>div{width:calc(100% - 114px)}
    #trainer::after{content:"";position:absolute;inset:0;z-index:-1;
      background:linear-gradient(90deg,#e6f7cb calc(100% - 122px),transparent calc(100% - 82px));
      box-shadow:inset 0 0 0 2px #446f655c;border-radius:inherit}
    @media(max-width:380px){
      #trainer>div{width:calc(100% - 86px)}
      #trainer::after{background:linear-gradient(90deg,#e6f7cb calc(100% - 96px),transparent calc(100% - 54px))}
    }
    #trainer-name{font-size:20px;line-height:1.22;font-weight:780;letter-spacing:-.4px}
    #trainer-level{font-size:10px;letter-spacing:1px;font-weight:750}
    #trainer-tip{display:block;margin-top:3px}
    #finder{position:relative;display:flex;align-items:center}
    #finder svg{position:absolute;left:12px;color:var(--muted);pointer-events:none}
    #finder input{margin:0;padding:9px 32px 9px 38px;border-color:#90606a;background:var(--ink);border-radius:6px}
    #find-clear{position:absolute;right:4px;background:transparent;border:0;box-shadow:none;font-size:20px;padding:2px 7px}
    #finder input::-webkit-search-cancel-button{display:none}
    #pin-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
    #pin-list button{display:flex;flex-direction:column;align-items:center;gap:4px;padding:7px 2px 9px;
      font-size:12px;line-height:1.3;background:var(--violet);border:2px solid #531737;
      color:white;text-shadow:0 2px #531749;box-shadow:inset 0 2px #ffdebb,0 0 0 1px #d49074,0 3px #1f101c}
    #pin-list button svg{filter:drop-shadow(0 2px #411f4f)}
    #pin-list button:hover{border-color:var(--accent)}
    #pin-list button:first-child:last-child{grid-column:1/-1;flex-direction:row;justify-content:center;gap:9px}
    #pins h3{margin-top:14px}#pins h3 span{font-size:11px;letter-spacing:0;text-transform:none;color:var(--muted);font-weight:500}
    #directory-status:empty{display:none}
    #directory-status{color:var(--muted);font-size:12px;margin:8px 1px}
    #directory section{margin-top:17px}
    .tool-list{background:var(--slot);border:1px solid var(--edge);border-radius:7px;box-shadow:0 2px #24131e}
    .tool-row{display:flex;flex-wrap:wrap;align-items:center;gap:3px;padding-right:6px}
    .tool-row+.tool-row{border-top:1px solid var(--edge)}
    .tool-row button{background:transparent;border:0;box-shadow:none}
    .tool-row button:hover{background:#ffffff0b}
    .tool-link{flex:1;text-align:left;padding:10px 12px;line-height:1.35}
    .tool-link small{display:block;font-size:12px;color:var(--muted);font-weight:450;margin-top:2px}
    .tool-link[data-live] small{color:var(--positive);font-weight:600}
    .pin{flex:none;display:grid;place-items:center;color:#cc9e94;width:34px;height:34px;padding:0}
    .pin[aria-pressed=true]{color:var(--accent)}
    .pin[aria-pressed=true] svg{fill:currentColor}
    #replace-pin{flex:0 0 100%;padding:4px 8px 12px 12px;display:flex;flex-wrap:wrap;gap:5px}
    #replace-pin small{width:100%;margin-bottom:2px}
    #replace-pin button{background:var(--key);font-size:12px;padding:7px}
    #go-central{color:var(--positive)}
    #rd-perf{margin-top:16px}#rd-perf p{font-size:12px}
  `;
  function create({$,db,enabled,saved,go}){
    const sections=groups.map(([group,icon,links])=>[group,icon,links.filter(([id])=>enabled[id])])
      .filter(([, ,links])=>links.length);
    const entries=new Map();
    for(const [group,icon,links] of sections)for(const [id,title,short,aliases] of links)
      entries.set(id,{icon:sprites[id]||icon,title,short,index:normalize([group,title,short,aliases].join(' '))});
    const initial=enabled.central?['central','farm','sniper']:['team','price','radar'];
    let pins=[...new Set(Array.isArray(saved)?saved:initial)].filter(id=>entries.has(id)).slice(0,3);
    let query='',scroll=0;
    function remember(){
      if(!$('tool-search'))return;
      query=$('tool-search').value;
      scroll=$('view').parentElement.scrollTop;
    }
    function mount(metrics,back){
      $('view').innerHTML=`
        <div class="screen" id="trainer">${scene}<div>
          <small id="trainer-level"></small><div id="trainer-name"></div><small id="trainer-tip"></small>
        </div></div>
        <div id="finder">
          <svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="8" r="6"/><path d="M13 13l5 5"/></svg>
          <input id="tool-search" type="search" autocomplete="off" aria-label="Buscar ferramentas" placeholder="Buscar ferramentas…" maxlength="80">
          <button id="find-clear" aria-label="Limpar busca" hidden>×</button>
        </div>
        <p id="directory-status" role="status"></p>
        <section id="pins"><h3>Favoritos <span>Escolha até 3</span></h3><div id="pin-list"></div></section>
        <nav id="directory" aria-label="Ferramentas"></nav>
        ${metrics?'<details id="rd-perf"><summary>Desempenho da Rotom</summary><p id="rd-cache"></p><p id="rd-reads"></p><p id="rd-memory"></p></details>':''}`;
      const input=$('tool-search'),status=$('directory-status');
      function filter(){
        $('replace-pin')?.remove();
        const searching=!!input.value.trim();
        const words=normalize(input.value).split(' ');
        $('find-clear').hidden=!input.value;
        $('pins').hidden=searching||!pins.length;
        $('trainer').hidden=searching;
        if($('rd-perf'))$('rd-perf').hidden=searching;
        let count=0;
        for(const section of $('directory').children){
          let visible=false;
          for(const row of section.lastElementChild.children){
            row.hidden=!words.every(word=>entries.get(row.dataset.id).index.includes(word));
            if(!row.hidden){visible=true;count++;}
          }
          section.hidden=!visible;
        }
        status.textContent=!searching?'':!count?'Nenhum resultado. Tente outra palavra.':
          count===1?'1 ferramenta encontrada':count+' ferramentas encontradas';
      }
      function drawPins(){
        $('pin-list').replaceChildren();
        for(const id of pins){
          const {title,short,icon}=entries.get(id);
          const b=document.createElement('button');
          b.id='favorite-'+id;b.innerHTML=PiTools.icon(icon,28)+short;b.title=title;
          b.onclick=()=>go(id);
          $('pin-list').append(b);
        }
        for(const [id,{title}] of entries){
          const pin=$('pin-'+id),active=pins.includes(id);
          pin.setAttribute('aria-pressed',String(active));
          pin.setAttribute('aria-label','Favorito · '+title);
          pin.title=active?'Remover dos favoritos':'Adicionar aos favoritos';
        }
        filter();
      }
      function chooseSlot(id){
        $('replace-pin')?.remove();
        const picker=document.createElement('div'),pin=$('pin-'+id);
        picker.id='replace-pin';
        picker.innerHTML='<small>Qual favorito quer substituir por '+entries.get(id).short+'?</small>';
        const close=()=>{picker.remove();pin.focus({preventScroll:true});};
        for(const [i,key] of pins.entries()){
          const button=document.createElement('button');
          button.textContent=entries.get(key).short;
          button.onclick=()=>{close();void savePins(pins.map((k,j)=>j===i?id:k));};
          picker.append(button);
        }
        const cancel=document.createElement('button');
        cancel.textContent='Cancelar';cancel.onclick=close;
        picker.append(cancel);
        picker.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();close();}};
        pin.parentElement.append(picker);
        picker.querySelector('button').focus({preventScroll:true});
        picker.scrollIntoView({block:'nearest'});
      }
      function togglePin(id){
        if(pins.includes(id))return savePins(pins.filter(k=>k!==id));
        if(pins.length===3)return chooseSlot(id);
        return savePins([...pins,id]);
      }
      async function savePins(next){
        pins=next;
        drawPins();
        try{await db.set({[preference]:pins});}
        catch{status.textContent='Não foi possível salvar os favoritos neste perfil.';}
      }
      for(const [group,icon,links] of sections){
        const section=document.createElement('section');
        section.innerHTML='<h3>'+PiTools.icon(icon,18)+group+'</h3><div class="tool-list"></div>';
        for(const [id,title] of links){
          const row=document.createElement('div');
          row.className='tool-row';row.dataset.id=id;
          row.innerHTML=`<button class="tool-link" id="go-${id}">${title}<small id="info-${id}"></small></button>
            <button class="pin" id="pin-${id}"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="m12 2 3.1 6.3 7 1-5 5 .9 7-6-3.4-6 3.4.9-7-5-5 7-1Z"/></svg></button>`;
          row.firstElementChild.onclick=()=>go(id);
          row.lastElementChild.onclick=()=>togglePin(id);
          section.lastElementChild.append(row);
        }
        $('directory').append(section);
      }
      const clear=()=>{input.value='';filter();input.focus();};
      input.oninput=filter;$('find-clear').onclick=clear;
      input.onkeydown=e=>{
        if(e.isComposing)return;
        if(e.key==='Escape'&&input.value){e.preventDefault();e.stopPropagation();clear();}
        if(e.key==='Enter'&&input.value.trim()){
          const found=$('directory').querySelectorAll('.tool-row:not([hidden]) .tool-link');
          if(found.length===1)found[0].click();else found[0]?.focus();
        }
      };
      input.value=back?query:'';
      drawPins();
      return back?scroll:0;
    }
    return {mount,remember};
  }
  const category=key=>groups.find(([, ,links])=>links.some(([id])=>id===key))?.[0];
  return {css,create,preference,category,sprite:key=>sprites[key]||groups.find(([, ,rows])=>rows.some(([id])=>id===key))?.[1]||"guia",title:key=>titles.get(key)};
})();
