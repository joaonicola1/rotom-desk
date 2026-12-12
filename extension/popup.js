'use strict';
const viewsKey='rotomDesk:views';
const byId=id=>document.getElementById(id);
const message=text=>{byId('status').textContent=text};
const tabs=['feira','bolas','pvp','guia'];
const fieldset=document.querySelector('fieldset');
const api=chrome.storage.local;
async function load(){
  const data=await api.get([viewsKey,'cfg','feiraLab:config']);
  const views=data[viewsKey]||{};
  for(const key of tabs) byId(key).checked=views[key]!==false;
  if(data.cfg?.selo===false)byId('bolas').checked=false;
  if(data['feiraLab:config']?.enabled===false)byId('feira').checked=false;
  byId('alert').value=data.cfg?.alertaEstoque??300;
  fieldset.disabled=false;
  message('Perfil local · Somente simulação');
}
fieldset.addEventListener('change',async event=>{
  const alert=byId('alert').valueAsNumber;
  if(!Number.isInteger(alert)||alert<0||alert>999999){
    message('Informe um limite de 0 a 999.999.');return;
  }
  fieldset.disabled=true;
  try{
    const views=Object.fromEntries(tabs.map(k=>[k,byId(k).checked]));
    const saved=await api.get(['cfg','feiraLab:config']);
    const patch={[viewsKey]:views};
    if(event.target.id==='alert'||(views.bolas && saved.cfg?.selo===false))
      patch.cfg={...saved.cfg,alertaEstoque:alert,...(views.bolas?{selo:true}:{})};
    if(views.feira&&saved['feiraLab:config']?.enabled===false)
      patch['feiraLab:config']={...saved['feiraLab:config'],enabled:true};
    await api.set(patch);
    message('Ajustes salvos neste perfil.');
  }catch{message('Falha ao salvar. Abra o painel novamente.')}
  finally{fieldset.disabled=false;}
});
load().catch(()=>message('Não foi possível ler os ajustes.'));
