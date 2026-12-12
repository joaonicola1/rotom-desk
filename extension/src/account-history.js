// A chave inclui a instalação, o treinador e o período. O pacote público não tem amostras.
globalThis.RotomHistory = (()=>{
  const source=globalThis.__rotomLocalHistory || {};
  async function restore(key){
    if(!Object.keys(source).length || !globalThis.crypto?.subtle || !chrome.runtime.id)return;
    const message=new TextEncoder().encode(chrome.runtime.id+'|'+key);
    const hash=await crypto.subtle.digest('SHA-256',message);
    const id=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
    if(!Object.hasOwn(source,id))return;
    const current=await chrome.storage.local.get(key);
    if(current[key]===undefined) await chrome.storage.local.set({[key]:source[id]});
    delete source[id];
  }
  return {restore};
})();
