'use strict';

// A filter click can rebuild the whole community modal. Reacquire the controls
// in the owned surface after every change. Never replay a saved DOM event.
globalThis.RotomSniperFilters=(()=>{
  const D=RotomBuyDOM;
  const toggles=['shiny','p5','mega','lendario','tm-elemental','tm-aoe','sem-outland','leilao-meus','so-estoque','agregar'];
  const groups=[
    ['button.cm-filtro[data-tipo]','tipo'],['button.cm-moeda[data-moeda-filtro]','moedaFiltro'],
    ['button.cm-filtro[data-cat]','cat']
  ];
  const choices=[['#cm-tipos button.cm-elem[data-elem]','elem'],['#cm-filtrar button.cm-crit[data-crit]','crit']];
  const fields='input#cm-busca, input[id^="cm-"][id$="-min"], input[id^="cm-"][id$="-max"], select#cm-ordem, select#cm-ordem-leilao';
  const list=(root,selector)=>[...root.querySelectorAll(selector)].filter(el=>
    !el.closest('#cm-lista,.cm-folha,.cm-botoes,.cm-card')&&!el.matches('.comprar,.perigo'));
  const on=el=>el.classList.contains('on');
  function capture(root){
    if(!root||!D.one('input#cm-busca',root))return null;
    return {
      groups:groups.map(([selector,k])=>list(root,selector).find(on)?.dataset[k]),
      toggles:toggles.filter(id=>D.one('button#cm-'+id,root)?.classList.contains('on')),
      choices:choices.map(([selector,k])=>list(root,selector).filter(el=>on(el)&&el.dataset[k])
        .sort((a,b)=>Number(D.text('.cm-crit-ordem',a))-Number(D.text('.cm-crit-ordem',b))).map(el=>el.dataset[k])),
      joined:D.one('input#cm-tipos-unidos',root)?.checked,
      fields:Object.fromEntries(list(root,fields).map(el=>[el.id,el.value]))
    };
  }
  function restore(saved,owned){
    const root=()=>owned()?D.surface():null;
    const buttons=selector=>{
      const scope=root();
      return scope?list(scope,selector):[];
    };
    function press(el){
      if(!el||!root()?.contains(el)||el.disabled||el.closest('form')&&el.type==='submit')return false;
      el.click();
      return true;
    }
    if(!saved||!root())return false;
    for(const [i,[selector,k]] of groups.entries()){
      const value=saved.groups[i];
      if(value==null)continue;
      const el=buttons(selector).find(b=>b.dataset[k]===value);
      if(!el||!on(el)&&!press(el))return false;
    }
    for(const id of toggles){
      const el=buttons('button#cm-'+id)[0];
      if(el&&on(el)!==saved.toggles.includes(id)&&!press(el))return false;
    }
    for(const [i,[selector,k]] of choices.entries()){
      const wanted=saved.choices[i];
      const current=buttons(selector).filter(el=>on(el)&&el.dataset[k]).map(el=>el.dataset[k]);
      if(JSON.stringify(current)===JSON.stringify(wanted))continue;
      for(const key of [...current,...wanted]){
        if(!press(buttons(selector).find(el=>el.dataset[k]===key)))return false;
      }
    }
    const joined=buttons('input#cm-tipos-unidos')[0];
    if(joined&&saved.joined!=null&&joined.checked!==saved.joined){
      joined.checked=saved.joined;
      joined.dispatchEvent(new Event('change',{bubbles:true}));
    }
    for(const [id,value] of Object.entries(saved.fields)){
      const el=buttons(fields).find(el=>el.id===id);
      if(!el)return false;
      if(el.value===value)continue;
      if(el.disabled||el.readOnly)return false;
      el.value=value;
      el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));
    }
    return !!root()&&JSON.stringify(capture(root()))===JSON.stringify(saved);
  }
  return {capture,restore};
})();
