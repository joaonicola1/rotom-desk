globalThis.PiTools = (() => {
 const colors={K:'#23192e',W:'#fff8de',S:'#c0c5d8',D:'#74748e',R:'#ed3d46',H:'#ff8865',M:'#972344',Y:'#ffce39',F:'#fff5a0',O:'#da7727',A:'#59e1ff',B:'#2871ce',N:'#1e367e',G:'#72dd94',V:'#31567c',L:'#d6fcff'};
 const sprites={
 feira:[
 '......KKKK......',
 '.....KYYYYK.....',
 '...KKKSKKSKKK...',
 '..KHHHHHHHHRRK..',
 '..KHRRRRRRRMRK..',
 '.KKRRKKKKRRMMKK.',
 'KYKRMKYYKMMMMKYK',
 'KOKKKKYYKKKKKKOK',
 'KOKWWKKKKWWSKKOK',
 'KOKSSSKKSSSSKKOK',
 'KOKKKKWWKKKKKKOK',
 '.KKHHKSSKRRMMKK.',
 '..KHRRKKRRRMMK..',
 '..KRRRRRRRMMMK..',
 '...KMMMMMMMMK...',
 '....KKKKKKKK....'],
 bolas:[
 '......KKKK......',
 '....KKHHHRKK....',
 '...KHRRRRRRRK...',
 '..KHWWHRRRRRMK..',
 '.KHWWHRRRRRRRMK.',
 '.KHRRRRRRRRRRMK.',
 'KRRRRRKKKKRRRMMK',
 'KKKKKKKWWKKKKKKK',
 'KKKKKKWLLSKKKKKK',
 'KWWWWKKSSKKWSSDK',
 '.KWWWWKKKKWSSDK.',
 '.KWWWWWWWWSSSDK.',
 '..KWWWWWWSSSDK..',
 '...KSSSSSSSDK...',
 '....KKDDDDKK....',
 '......KKKK......'],
 pvp:[
 '.......KK.......',
 '......KFFK......',
 '..KKKKFYYFKKKK..',
 '.KFYYFFYYFFYYFK.',
 '.KYYOKKRRKKOYYK.',
 'KFOOKHRRRRMKOOFK',
 'KYOKHRRWWRRMKOYK',
 'KYOKKKWSSWKKKOYK',
 '.KOKWWKSSKWWKOK.',
 '.KYYKSSKKSSKYYK.',
 '..KFKKSSSSKKOK..',
 '...KFYKKKKYOK...',
 '....KFYYYYOK....',
 '.....KFYOOK.....',
 '......KYYK......',
 '.......KK.......'],
 ultra:[
 '......KKKK......','....KKDDDDKK....','...KFFKKKKFFK...','..KYYKDDDDKYYK..',
 '.KYYKKKKKKKKYYK.','.KYKKKKKKKKKKYK.','KDYKKKYYYYKKKYDK','KKKKKKKWWKKKKKKK',
 'KKKKKKWLLSKKKKKK','KWWWWKKSSKKWSSDK','.KWWWWKKKKWSSDK.','.KWWWWWWWWSSSDK.',
 '..KWWWWWWSSSDK..','...KSSSSSSSDK...','....KKDDDDKK....','......KKKK......'],
 beast:[
 '.....KKKKKK.....','...KKANNBBAKK...','..KYYKBAABKYYK..','.KYNYKBNNBKYNYK.',
 '.KAYNBKAAKBNYAK.','KBNYABNNNNBAYNBK','KNABYAKKKKAYBANK','KKKKKKKAAKKKKKKK',
 'KKKKKKALLAKKKKKK','KNABYAKAAKAYBANK','KBNYABKKKKBAYNBK','.KAYNBKAAKBNYAK.',
 '.KYNYKBNNBKYNYK.','..KYYKBAABKYYK..','...KKANNBBAKK...','.....KKKKKK.....'],
 coin:[
 '.....KKKKKK.....','...KKFFFFFFKK...','..KFFYYYYYYOOK..','.KFWYYOOOOYYOOK.',
 '.KFYOOFFFFOYYOK.','KFYOFYYYYYYOYOKK','KFYOFYYFFYYOYOKK','KFYOFYYFFYYOYOKK',
 'KFYOFYYFFYYOYOKK','KFYOOYYFFYYOYOKK','KFYYOOYYYYOOYOKK','.KFYOOOOOOYYOOK.',
 '.KOFYYYYYYYOOOK.','..KOOOOOOOOOOK..','...KKOOOOOOKK...','.....KKKKKK.....']
 };
 sprites.guia=[
 '......KKKK......','.....KFFFFK.....','..KKKKYYYYKKKK..','.KAABKOOOOBAABK.',
 '.KBLLLKWWKLLLBK.','.KBLLLGKGGGLLBK.','.KBLLGGMKLGLLBK.','.KBLGGLRRMKLLBK.',
 '.KBLLLKRRMKLLBK.','.KBLLLGKKGLLLBK.','.KBLLGLLLGGLLBK.','.KBLLLLLLLLLLBK.',
 '.KBAAAAKAAAAABK.','.KKKKKKYKKKKKKK.','....KKKYKKK.....','.......K........'];
 const icon=(key,size=24)=>{
  const paths={};
  sprites[key].forEach((line,y)=>[...line].forEach((c,x)=>{
   if(colors[c])paths[c]=(paths[c]||'')+'M'+x+' '+y+'h1v1h-1Z';
  }));
  return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">'+Object.entries(paths).map(([c,d])=>'<path fill="'+colors[c]+'" d="'+d+'"/>').join('')+'</svg>';
 };

 const css=`
 :host{display:block;flex:1 1 0;min-width:0;font:13px/1.38 Tahoma,Verdana,"Segoe UI",sans-serif;color:var(--sobre-mad,#fff6ef);--ink:var(--mad-linha,#480e1e);--deep:var(--vao,#33202b);--slot:var(--vao2,#462b39);--trim:var(--mad-luz,#f1d3b7);--accent:var(--ouro-luz,#ffe9a3);--muted:var(--sobre-mad-dim,#f5cdb9);--edge:var(--vao-luz,#5c3948);--wood:var(--mad,#bd6951)}
 *,*::after,*::before{box-sizing:border-box}
 button,select,input{font:inherit;color:inherit}button,summary,select,input[type=checkbox]{cursor:pointer}
 button{border:0;padding:7px 10px;border-radius:6px;font-weight:700;background:linear-gradient(#844955,#633648);box-shadow:inset 0 0 0 2px var(--ink),inset 0 3px #e1a67d,0 2px var(--ink);text-shadow:0 1px 1px var(--ink)}
 button:hover:not(:disabled){filter:brightness(1.14)}button:active:not(:disabled){transform:translateY(1px)}button:disabled{opacity:.6;cursor:default}
 :focus-visible{outline:2px solid var(--accent);outline-offset:1px}
 #toggle{height:40px;width:100%;display:flex;align-items:center;justify-content:center;gap:5px;padding:0 4px;line-height:1.1;font-size:12px;background:linear-gradient(#593345,#37202d);box-shadow:inset 0 0 0 2px var(--ink),inset 0 -3px #743944,0 1px var(--trim)}
 svg{flex:none;filter:drop-shadow(0 2px 0 #260f18)}
 #toggle span{display:grid;min-width:0;text-align:left;gap:3px}
 #toggle small{font-size:10px;color:var(--accent);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 #toggle[aria-expanded=true],button.action,.tabs button[aria-pressed=true]{color:#442031;background:linear-gradient(#ffe599,#edaa41);box-shadow:inset 0 0 0 2px var(--ink),inset 0 4px #fff0bb,0 2px var(--ink);text-shadow:none}
 #toggle[aria-expanded=true] small{color:#652b33}#toggle.low small{color:#ffab9c}#toggle.warn small{color:#ffcd6e}
 :host-context(html.dir-min:not(.mobile)) #toggle span{display:none}
 [hidden],.hidden{display:none!important}
 .panel{pointer-events:auto;position:fixed;z-index:2147483500;width:min(414px,calc(100vw - 16px));max-height:calc(100dvh - 32px);display:flex;flex-direction:column;padding:10px 10px 12px;border-radius:9px;background:linear-gradient(var(--mad-esc,#914850) 0 10px,var(--wood) 10px calc(100% - 14px),var(--mad-quente,#df824c) calc(100% - 14px));box-shadow:inset 0 0 0 2px var(--ink),inset 0 0 0 4px var(--trim),inset 0 0 0 6px var(--wood),0 4px var(--mad-base,#722c3f),0 6px var(--ink),0 12px 25px #170b1866}
 .head{display:flex;align-items:center;gap:8px;min-height:36px;padding:1px 4px 7px;font-weight:bold;font-size:14px;letter-spacing:.6px;text-transform:uppercase;text-shadow:1px 2px var(--ink),-1px -1px var(--ink);color:white}
 .head small{font-size:10px;color:#fff3c5;letter-spacing:.3px}
 #close{margin-left:auto;font-size:19px;line-height:1;padding:3px 8px}
 .inside{background:var(--deep);border:2px solid var(--ink);border-radius:6px;box-shadow:inset 0 2px #1f141b,0 1px var(--trim);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--wood) var(--slot);padding:12px;min-height:0;overflow-wrap:anywhere}
 p{margin:6px 0;color:var(--muted)}.small,small,.note,.top2000-source{font-size:12px;color:var(--muted)}
 h3{margin:14px 0 6px;color:var(--accent);font-size:12px;letter-spacing:.7px;text-transform:uppercase}h3:first-child{margin-top:0}
 b,strong,a,dd{color:var(--accent)}dl,.result-grid{display:grid;grid-template-columns:1fr auto;align-items:center;gap:7px 10px;margin:8px 0}dd{margin:0;text-align:right;font-weight:700}dt{color:var(--muted)}
 .pair,.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
 .pair>div,.box,.status,.position,details{background:var(--slot);border:1px solid var(--edge);border-radius:5px;padding:9px}
 .pair b{font-size:18px;line-height:1.2;display:block;letter-spacing:-.4px;margin-top:3px}
 .pair small{display:block;font-size:12px} b,dd,.position{font-variant-numeric:tabular-nums}
 .good{color:var(--verde,#85e694)}.bad{color:var(--vm-rosa,#ffb4a0)}
 .row,.actions{display:flex;gap:7px;flex-wrap:wrap;margin:9px 0 4px}.row button,.actions button{flex:1 1 auto}
 details,.position,.box{margin-top:8px}summary{color:var(--accent);font-weight:bold}details[open]>summary{margin-bottom:8px}
 .tabs{display:flex;gap:4px;padding-bottom:9px}.tabs button{flex:1;padding:7px 2px;font-size:12px}
 .wide{grid-column:1/-1}.fields label,.checks label{font-size:12px;color:var(--muted)}label{display:block;margin:4px 0}
 input:not([type=checkbox]),select{width:100%;min-width:0;margin-top:3px;padding:6px 7px;background:#24161e;border:1px solid #935766;border-radius:4px;color:white}
 input[type=checkbox]{vertical-align:middle;width:16px;height:16px;accent-color:var(--ouro,#e2a93f);margin:0 5px 0 0}
 .checks{display:grid;grid-template-columns:1fr 1fr;gap:2px}.listing{display:grid;grid-template-columns:1fr auto;gap:5px 8px;padding:7px 0;border-top:1px solid var(--edge)}
 .result-grid span:nth-child(even){color:var(--accent);text-align:right}.wallet,.line{display:flex;justify-content:space-between;gap:10px;align-items:center;margin:6px 0}
 .top2000-window{display:grid;grid-template-columns:40px 1fr;gap:5px;margin:5px 0;font-size:12px}
 progress{display:block;width:100%;height:12px;accent-color:var(--verde,#6fd08a);margin:8px 0}
 progress::-webkit-progress-bar{background:var(--barra-vazia,#1e1219);border:2px solid #21121c;border-radius:6px;overflow:hidden}
 progress::-webkit-progress-value{background:linear-gradient(#b9f3ab,var(--verde,#6fd08a) 50%,#489656 50%)}
 @media(max-width:380px){.inside{padding:8px}.pair b{font-size:15px}.head small{display:none}.tabs button{font-size:11px}}
 .panel{background:linear-gradient(180deg,#ff8c70 0 6px,#db434a 6px 42px,#a7273e 42px 45px,#be3945 45px 100%);box-shadow:inset 0 0 0 2px #461429,inset 0 0 0 4px #ffad85,inset 0 -8px #92253c,0 4px #8c263d,0 6px #360e21,0 12px 22px #190e1977}
 .head{min-height:39px;padding:0 4px 10px;gap:7px;font-weight:900;letter-spacing:.75px;text-shadow:1px 2px #681c37,-1px -1px #941d39;font-style:italic}
 .head small{font-size:10px;text-shadow:0 1px #55172b;font-style:normal}
 .head::before{content:"";width:23px;height:23px;border-radius:50%;background:radial-gradient(circle at 33% 26%,white 0 10%,#adf8ff 12% 17%,transparent 20%),radial-gradient(circle at 50% 65%,#45f9ff 0 6%,#1ab8f1 36%,#1162b6 60%,#14255a 72%);border:2px solid #31405b;box-shadow:0 0 0 2px ivory,0 0 0 4px #77192e,0 3px 0 3px #80223b;flex:none}
 .lights{width:7px;height:7px;flex:none;margin:0 24px 11px 3px;border-radius:50%;background:#fe707c;box-shadow:inset 1px 1px #ffb6a7,0 0 0 1px #73182f,10px 0 #ffe963,10px 0 0 1px #73182f,20px 0 #73f392,20px 0 0 1px #73182f}
 #close{background:linear-gradient(#783449,#492237);border:1px solid #661834;box-shadow:inset 0 2px #aa5a61,0 2px #7a1c35;border-radius:50%;width:26px;height:26px;flex:none;padding:0}
 .inside{border:2px solid #391626;border-radius:7px 7px 7px 15px;box-shadow:0 0 0 2px #efc6ab,0 3px #61192a;background:radial-gradient(#ffffff06 .8px,transparent .9px) 0 0/5px 5px,var(--deep);margin:1px 2px}
 .tabs{padding:2px 0 10px}
 .tabs button{background:linear-gradient(#724254,#442236)}
 .tabs button[aria-pressed=true]::before{content:"";display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:4px;vertical-align:-1px;background:radial-gradient(circle,#fff 0 12%,#29182a 14% 29%,transparent 31%),linear-gradient(#ef3e44 0 40%,#29182a 40% 60%,white 60%);border:1px solid #371821}
 .screen{position:relative;isolation:isolate;overflow:hidden;border-radius:6px 6px 6px 14px;border:2px solid #22152b;box-shadow:inset 0 0 0 2px #82b2a2,0 1px #825060;background:repeating-linear-gradient(0deg,#82c8a630 0 1px,transparent 1px 4px),linear-gradient(120deg,#d9f1bd,#a2ddc8);padding:9px 12px;color:#1a4142;margin-bottom:9px}
 .screen::before{content:"";position:absolute;z-index:-1;right:-15px;bottom:-27px;width:112px;height:112px;border:9px solid #31695a;opacity:.16;background:radial-gradient(circle,#31695a 0 10%,#cdf5d8 11% 19%,#31695a 20% 30%,transparent 31%),linear-gradient(transparent 0 44%,#31695a 44% 56%,transparent 56%);transform:rotate(-28deg);border-radius:50%}
 .screen .line{margin:0;font-size:12px;font-weight:bold}.screen b,.screen small,.screen .number,.screen strong,.screen .small{color:#1c4543;text-shadow:0 1px #e2fff6a6}
 .screen .number{display:flex;align-items:center;gap:8px;letter-spacing:-.4px;margin-top:3px;font-size:clamp(18px,4.8vw,23px);font-variant-numeric:tabular-nums}
 .screen svg{filter:none}.screen p{margin:1px 0 0}.screen.pair>div{padding:0;border:0;background:none;min-width:0}
 .screen.pair>div+div{border-left:1px solid #42745e6b;padding-left:12px}
 .screen.pair b{font-size:19px}.screen.pair .bad{color:#9c2437}
 .screen.pair svg{float:left;margin:4px 9px 0 0}
 .screen.pair small{font-weight:700;font-size:12px}
 h3{display:flex;align-items:center;gap:7px}h3::after{content:"";flex:1;height:4px;border-block:1px solid var(--edge)}
 .position{border-left:3px solid var(--ouro,#e2a93f)}
 .position:has(.bad){border-left-color:#eb687a}.position:has(.good){border-left-color:#7dc48e}
 #toggle svg{width:26px;height:26px;filter:drop-shadow(0 1px 0 #190913)}#toggle{padding:0 3px}
 #toggle[aria-expanded=true]{background:linear-gradient(#fff3bf,#f5b545)}
 @media(max-width:375px){.head{font-size:12px}.head small{display:none}.screen.pair svg{width:22px;height:22px;margin-right:5px}.tabs button[aria-pressed=true]::before{display:none}.tabs button{font-size:11px}.screen.pair>div+div{padding-left:6px}}


 @container (max-width:330px){#toggle svg{width:19px;height:19px}#toggle small{display:none}#toggle{gap:2px;font-size:11px}}
 @container (max-width:266px){#toggle span{display:none}}
 `;
 const prefsKey='rotomDesk:views';
 const modules=new Map();
 let views={};
 function applyViews(){
   for(const [key,{host,close}] of modules){
     const visible=views[key]!==false;
     if(!visible)close();
     host.style.display=visible?'':'none';
   }
   const bar=document.getElementById('pi-tools-dock');
   if(bar) bar.style.display=Array.from(modules.values()).some(m=>m.host.isConnected && m.host.style.display!=='none')?'':'none';
 }
 chrome.storage.local.get(prefsKey, res=>{views=res?.[prefsKey]||{};applyViews()});
 chrome.storage.onChanged.addListener((changes,area)=>{
   if(area==='local' && changes[prefsKey]){views=changes[prefsKey].newValue||{};applyViews()}
 });
 function mount(host,root,key,title,caption){
  const toggle=root.querySelector('#toggle'),panel=root.querySelector('.panel'),close=root.querySelector('#close');
  toggle.innerHTML=icon(key)+'<span>'+title+'<small id="pi-mini">…</small></span>';
  toggle.title=caption;toggle.setAttribute('aria-label',caption);toggle.setAttribute('aria-controls',panel.id);
  root.querySelector('.head').insertAdjacentHTML('afterbegin','<i class="lights" aria-hidden="true"></i>');
  for(const node of root.querySelectorAll('[data-sprite]')) node.insertAdjacentHTML('afterbegin',icon(node.dataset.sprite,32));
  let bar=document.getElementById('pi-tools-dock');
  if(!bar){
   bar=document.createElement('div');bar.id='pi-tools-dock';bar.setAttribute('role','group');bar.setAttribute('aria-label','Rotom Desk');
   const style=document.createElement('style');style.textContent=`
    #pi-tools-dock{display:flex;container-type:inline-size;gap:4px;flex:none;min-width:0;align-items:center;box-sizing:border-box;background:linear-gradient(#ff8971 0 7px,#dc4851 7px 48%,#531e32 48% 53%,#edd5bd 53%);border-radius:8px;padding:7px;box-shadow:inset 0 0 0 2px var(--mad-linha,#480e1e),inset 0 0 0 4px var(--mad-luz,#f1d3b7),0 3px var(--mad-base,#722c3f),0 5px var(--mad-linha,#480e1e)}
    #pi-tools-dock:not(:has(>div)){display:none}
    html.dir-min:not(.mobile) #pi-tools-dock{flex-direction:column}html.dir-min:not(.mobile) #pi-tools-dock>div{width:100%;flex:auto}
    body>#pi-tools-dock{position:fixed;right:8px;bottom:10px;width:min(390px,calc(100vw - 16px));z-index:10000}
    html.modo-imersivo #pi-tools-dock{display:none}
   `;bar.append(style);
   (document.querySelector('#app .col.dir')||document.body).prepend(bar);
  }
  if(!bar.hasAttribute('data-rotom-desk')){
   bar.setAttribute('data-rotom-desk','1');
   bar.setAttribute('aria-label','Rotom Desk');
   const skin=document.createElement('style');
   skin.textContent=`
     #pi-tools-dock[data-rotom-desk] > div:not([data-rotom-tool]){display:none!important}
     #pi-tools-dock[data-rotom-desk]:has([data-rotom-status]){flex-wrap:wrap}
     #pi-tools-dock[data-rotom-desk]{position:relative;background:linear-gradient(#ff8065 0 7px,#dc4851 7px 49%,#531e32 49% 53%,#edd5bd 53%)}
     body>#pi-tools-dock[data-rotom-desk]{position:fixed}
   `;
   bar.append(skin);
  }
  host.dataset.rotomTool=key;
  host.style.order={feira:1,bolas:2,pvp:3,guia:4}[key];bar.append(host);
  function place(){
   if(toggle.getAttribute('aria-expanded')!=='true'||!host.isConnected)return;
   const r=bar.getBoundingClientRect(),w=innerWidth,h=innerHeight;
   const below=h-r.bottom>Math.min(360,h*.55),above=!below&&r.top>h*.5;
   panel.style.right='clamp(8px,'+Math.max(8,w-r.right)+'px, max(8px, 100vw - 422px))';
   panel.style.top=above?'auto':(below?r.bottom+12:8)+'px';
   panel.style.bottom=above?(h-r.top+9)+'px':'auto';
   panel.style.maxHeight=Math.max(80,(above?r.top:below?h-r.bottom:h)-30)+'px';
  }
  const closeSelf=()=>{if(toggle.getAttribute('aria-expanded')==='true')close.click()};
  modules.set(key,{host,root,toggle,close:closeSelf});applyViews();
  host.addEventListener('pi-collapse',closeSelf);
  toggle.addEventListener('click',()=>{
   if(toggle.getAttribute('aria-expanded')!=='true')return;
   for(const other of bar.children)if(other!==host)other.dispatchEvent(new Event('pi-collapse'));
   place();
  });
  const ac=new AbortController(),opts={signal:ac.signal};
  const layout=new ResizeObserver(place);
  layout.observe(bar);
  layout.observe(panel);
  window.addEventListener('resize',place,opts);
  document.addEventListener('scroll',place,{...opts,capture:true,passive:true});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&toggle.getAttribute('aria-expanded')==='true'){closeSelf();toggle.focus()}},opts);
  new MutationObserver((_,obs)=>{if(!host.isConnected){ac.abort();layout.disconnect();obs.disconnect();if(modules.get(key)?.host===host)modules.delete(key);applyViews()}}).observe(bar,{childList:true});
 }
 function openTool(key,tab){
   const entry=modules.get(key);
   if(!entry?.host.isConnected||entry.host.style.display==='none')return false;
   if(entry.toggle.getAttribute('aria-expanded')!=='true')entry.toggle.click();
   if(tab)entry.root.getElementById(tab)?.click();
   return true;
 }
 function pilotStrip(stop){
   const bar=document.getElementById('pi-tools-dock');
   if(!bar||bar.querySelector('[data-rotom-status]'))throw Error('Barra indisponível');
   const host=document.createElement('section');
   host.dataset.rotomStatus='pilot';
   host.setAttribute('aria-label','Piloto do Top Catch');
   const r=host.attachShadow({mode:'open'});
   r.innerHTML=`<style>${css}
    :host{order:9;flex:0 0 100%;min-width:0}
    .strip{display:flex;align-items:stretch;gap:5px}
    .readout.screen{display:flex;flex:1;align-items:center;text-align:left;gap:7px;min-width:0;padding:6px 9px;line-height:1.15}
    .readout.screen svg{flex:none;width:27px;height:27px}
    .copy{min-width:0;display:grid;gap:2px;flex:1}
    .copy b,.copy small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .copy b{font-size:13px}.copy small{font-size:11px;font-variant-numeric:tabular-nums}
    #rotom-pilot-stop{display:flex;align-items:center;justify-content:center;gap:5px;padding:7px 10px;font-size:12px}
    #rotom-pilot-stop i{background:#af3238;box-shadow:inset 0 1px #ff9585;border:1px solid #6d2227;border-radius:2px;width:11px;height:11px}
    @container (max-width:280px){.readout.screen svg,#rotom-pilot-stop span{display:none}}
    @container (max-width:160px){.readout.screen{display:none}#rotom-pilot-stop{width:100%;height:39px}}
    :host-context(html.dir-min:not(.mobile)){flex:auto}
   </style><div class="strip"><button type="button" class="readout screen" aria-label="Abrir Top Catch">${icon('ultra',28)}
    <span class="copy"><b>Top Catch</b><small>Piloto ativo</small></span></button>
    <button type="button" id="rotom-pilot-stop" class="action" aria-label="Parar piloto imediatamente" title="Parar piloto"><i aria-hidden="true"></i><span>Parar</span></button></div>`;
   r.querySelector('.readout').onclick=()=>openTool('bolas','weekly-tab');
   r.querySelector('#rotom-pilot-stop').onclick=stop;
   host.update=(title,detail)=>{
     const name=r.querySelector('b'),info=r.querySelector('small');
     if(name.textContent!==title)name.textContent=title;
     if(info.textContent!==detail)info.textContent=detail;
     host.title=title+' · '+detail;
   };
   bar.append(host);
   return host;
 }
 return {css,icon,mount,openTool,pilotStrip};
})();
