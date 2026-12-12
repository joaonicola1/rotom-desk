'use strict';

// Shared by the embedded guide, the standalone guide and the market form.
globalThis.RotomPicker = (() => {
  const G = globalThis.RotomGuide;
  const normal = text => G.normalize(text).replace(/[^a-z0-9♀♂]+/g,'');
  const palette = ['#b3ad9f','#ff9476','#7fc8ff','#92dc85','#ffd965','#81e6df','#ef9781','#da99ef',
    '#e7bf79','#abbeff','#ff95bd','#bfd571','#d6b778','#b597e7','#a69aff','#b79789','#bed0df','#f7aeca'];
  let catalog;
  function load(){
    return catalog ||= fetch(chrome.runtime.getURL('data/dex.json')).then(r=>{
      if(!r.ok) throw Error('Pokédex indisponível');
      return r.json();
    });
  }

  function visibleSpecies(dex){
    const owned=new Map();
    if(typeof document==='undefined') return owned;
    const byName=new Map(dex.map(p=>[normal(p.name),p]));
    const sources=[
      ['Equipe','#time .pl-nome'],
      ['Depósito','#centro-depot-modal:not(.hidden) #depot-guardados .pl-nome']
    ];
    for(const [origin,selector] of sources){
      for(const label of document.querySelectorAll(selector)){
        if(!label.getClientRects().length) continue;
        const copy=label.cloneNode(true);
        copy.querySelectorAll('.pl-lv,.pl-colecao-marca,.tm-selo,.pk-medalha-top,img,svg,small,sup,i,[aria-hidden=true]').forEach(n=>n.remove());
        const name=normal(copy.textContent.replace(/^\s*(?:✨\s*)?(?:shiny\s+)?/i,''));
        const p=byName.get(name);
        if(p && !owned.has(p.name)) owned.set(p.name,origin);
      }
    }
    return owned;
  }
  function search(options,text,onlyOwned=false){
    const words=G.normalize(text).split(/\s+/).map(normal).filter(Boolean);
    const term=normal(text);
    return options.filter(p=>(!onlyOwned||p.origin) && words.every(w=>p.key.includes(w)||p.tags.some(t=>t.startsWith(w))))
      .sort((a,b)=>Number(b.key===term)-Number(a.key===term) ||
        Number(b.key.startsWith(term))-Number(a.key.startsWith(term)) ||
        Number(!!b.origin)-Number(!!a.origin));
  }
  function option(p,origin){
    const types=p.types||[];
    return {name:p.name,types,origin,key:normal(p.name),tags:types.map(t=>normal(G.types[t]))};
  }
  const css=`
    .rd-picker{margin:6px 0 8px;min-width:0}
    .rd-picker input{font-size:13px!important}
    .rd-search{display:flex;align-items:center;gap:5px}
    .rd-search input{flex:1}
    .rd-search button{flex:none;padding:6px 9px}
    .rd-options{border:1px solid #985c56;border-radius:6px;margin:3px 0 5px;background:#291820;overflow:hidden}
    .rd-scroll{max-height:182px;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
    .rd-entry{display:flex;align-items:center;gap:6px;padding:6px 8px;min-height:35px;cursor:pointer;border-bottom:1px solid #663947;line-height:1.2}
    .rd-entry:last-child{border:0}
    .rd-entry[aria-selected=true]{box-shadow:inset 3px 0 #8ce0b3;background:#27423e}
    .rd-entry:hover,.rd-entry.active{background:#603844;box-shadow:inset 3px 0 #ffd26c}
    .rd-entry .rd-title{flex:1;min-width:0;font-weight:700;font-size:12px;overflow-wrap:anywhere}
    .rd-title small{display:block;font-size:10px;color:#95e3b4}
    .rd-type{font-weight:700;font-size:10px;padding:3px 5px;border-radius:4px;color:#251722}
    .rd-entry .rd-mark{min-width:13px;color:#ffdb85;font-weight:bold;text-align:center}
    .rd-footer{display:flex;align-items:center;justify-content:space-between;gap:5px;padding:5px 7px;background:#4f2c3b}
    .rd-footer button{padding:3px 9px}
    .rd-footer small{font-size:11px;text-align:center}
    .rd-footer button:disabled{opacity:.4}
    .rd-chips{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0}
    .rd-chips button{display:inline-flex;gap:6px;align-items:center;font-size:11px;background:#2f4141;color:#acedd2;border:1px solid #527765;border-radius:6px;box-shadow:none;padding:4px 7px;text-shadow:none}
    .rd-chips button:hover{background:#653943;color:#ffd0b5}
    .rd-sides{display:flex;gap:6px;margin-top:10px}
    .rd-sides button{flex:1;font-size:12px;padding:7px 2px}
    .rd-sides [aria-pressed=true]{background:#ffe0a1;color:#371922;text-shadow:none}
    .rd-note{display:block;color:#ffd398;font-size:11px}
    .rd-scope{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
    .rd-scope label{display:flex;gap:4px;align-items:center;margin:0}
    .rd-scope button{margin-left:auto;font-size:11px;padding:5px 7px}
    .rd-picker [hidden]{display:none!important}
  `;

  function mount(input,dex,{multi=false,onPick=null,chosen=()=>[],items=[],allowed=()=>true}={}){
    const wrapper=document.createElement('div');
    wrapper.className='rd-picker';
    const parent=input.parentElement;
    if(parent.tagName==='LABEL'){
      parent.htmlFor=input.id;
      parent.after(wrapper);
      if(parent.classList.contains('wide')) wrapper.classList.add('wide');
    } else input.before(wrapper);
    wrapper.innerHTML=`<style>${css}</style><div class="rd-search"><button type="button" tabindex="-1" aria-label="Mostrar opções">▾</button></div>
      <div class="rd-options" hidden><div class="rd-scroll" role="listbox"></div>
      <div class="rd-footer"><button type="button" aria-label="Página anterior">‹</button><small aria-live="polite"></small><button type="button" aria-label="Próxima página">›</button></div></div>`;
    const list=wrapper.querySelector('.rd-scroll'), pane=wrapper.querySelector('.rd-options');
    const opener=wrapper.querySelector('.rd-search button');
    const [prev,next]=wrapper.querySelectorAll('.rd-footer button');
    const caption=wrapper.querySelector('.rd-footer small');
    wrapper.querySelector('.rd-search').prepend(input);
    list.id='rd-options-'+input.id;
    list.setAttribute('aria-label','Resultados da pesquisa');
    if(multi) list.setAttribute('aria-multiselectable','true');
    input.autocomplete='off';
    input.setAttribute('role','combobox');
    input.setAttribute('aria-autocomplete','list');
    input.setAttribute('aria-controls',list.id);
    const size=12;
    let filtered=[],active=-1,page=0,ownedOnly=false,owned=new Map(),options=[];
    const refresh=()=>{
      owned=visibleSpecies(dex);
      options=dex.map(p=>option(p,owned.get(p.name)));
      for(const name of new Set(items)) if(name) options.push(option({name}));
    };
    function expanded(value){
      pane.hidden=!value;
      input.setAttribute('aria-expanded',String(value));
      opener.textContent=value?'▴':'▾';
      if(!value) input.removeAttribute('aria-activedescendant');
    }
    function highlight(){
      const selected=list.children[active-page*size];
      for(const child of list.children) child.classList.toggle('active',child===selected);
      if(selected){
        input.setAttribute('aria-activedescendant',selected.id);
        const rect=selected.getBoundingClientRect(), box=list.getBoundingClientRect();
        if(rect.top<box.top) list.scrollTop-=box.top-rect.top;
        if(rect.bottom>box.bottom) list.scrollTop+=rect.bottom-box.bottom;
      } else input.removeAttribute('aria-activedescendant');
    }
    function draw(){
      const from=page*size;
      const end=Math.min(filtered.length,from+size);
      list.replaceChildren();
      for(let i=from;i<end;i++){
        const p=filtered[i],row=document.createElement('div');
        const selected=multi?chosen().includes(p.name):input.value===p.name;
        row.className='rd-entry';row.id=list.id+'-'+i;
        row.setAttribute('role','option');row.setAttribute('aria-selected',String(selected));
        const title=document.createElement('span');
        title.className='rd-title'; title.textContent=p.name;
        if(p.origin){
          const origin=document.createElement('small');origin.textContent=p.origin;title.append(origin);
        }
        row.append(title);
        for(const t of p.types){
          const tag=document.createElement('span');tag.className='rd-type';
          tag.style.backgroundColor=palette[t];tag.textContent=G.types[t];row.append(tag);
        }
        const mark=document.createElement('span');mark.className='rd-mark';
        mark.textContent=selected?'✓':!p.types.length?'Item':multi?'+':'›';
        row.append(mark);row.onmousedown=e=>e.preventDefault();row.onclick=()=>pick(i);
        list.append(row);
      }
      caption.textContent=end?(from+1)+'–'+end+' de '+filtered.length:ownedOnly?'Sem correspondência na equipe ou no depósito visível.':'Nenhum resultado';
      prev.disabled=page===0;next.disabled=end>=filtered.length;
      highlight();
    }
    function filter(){
      filtered=search(options.filter(allowed),input.value,ownedOnly);
      active=-1;page=0;list.scrollTop=0;draw();
    }
    function show(){
      if(!wrapper.isConnected) return;
      refresh();expanded(true);filter();
    }
    function pick(i){
      if(!filtered[i]) return;
      const name=filtered[i].name;
      if(multi){
        onPick(name);
        if(input.value) {input.value='';filter();}
        else {const scroll=list.scrollTop;draw();list.scrollTop=scroll;}
        input.focus({preventScroll:true});
      }else{
        input.value=name;input.dispatchEvent(new Event('input',{bubbles:true}));
        input.dispatchEvent(new Event('change',{bubbles:true}));
        expanded(false);
      }
    }
    input.addEventListener('focus',()=>{if(pane.hidden) show();});
    input.addEventListener('input',()=>{if(pane.hidden) show();else filter();});
    input.addEventListener('keydown',e=>{
      if(e.key==='Escape' && !pane.hidden){e.preventDefault();e.stopPropagation();expanded(false);return;}
      if(e.key==='Enter' && !pane.hidden && filtered.length){
        e.preventDefault();e.stopPropagation();pick(active<0?0:active);return;
      }
      if(!['ArrowUp','ArrowDown'].includes(e.key)) return;
      e.preventDefault();e.stopPropagation();
      if(pane.hidden)show();
      if(!filtered.length)return;
      active=Math.max(0,Math.min(filtered.length-1,active+(e.key==='ArrowDown'?1:-1)));
      if(Math.floor(active/size)!==page){page=Math.floor(active/size);draw();}
      else highlight();
    });
    for(const b of [prev,next,opener]) b.onmousedown=e=>e.preventDefault();
    opener.onclick=()=>{if(pane.hidden){input.focus();show();}else expanded(false);};
    for(const [b,delta] of [[prev,-1],[next,1]]) b.onclick=()=>{
      page+=delta;active=-1;list.scrollTop=0;draw();input.focus({preventScroll:true});
    };
    if(!multi) wrapper.addEventListener('focusout',e=>{
      if(wrapper.contains(e.relatedTarget)) return;
      // Keep the target under the pointer until the click reaches the next action.
      if(e.relatedTarget?.matches('button')) {
        const close=()=>{if(!wrapper.contains(wrapper.getRootNode().activeElement)) expanded(false);};
        e.relatedTarget.addEventListener('click',close,{once:true});
        e.relatedTarget.addEventListener('blur',close,{once:true});
      }else expanded(false);
    });
    if(multi)show();else expanded(false);
    return {
      reset(only=false){ input.value='';ownedOnly=only;show(); },
      repaint(){draw();},
      team(){return [...owned].filter(([,v])=>v==='Equipe').map(([k])=>k);},
      addItems(values){items=values;if(!pane.hidden)show();}
    };
  }
  return {load,mount,search,option,visibleSpecies};
})();
if(typeof module!=='undefined') module.exports=globalThis.RotomPicker;
