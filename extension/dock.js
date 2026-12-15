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
 sprites.dex=[
 '...KKKKKKKKKK...', '..KHRRRRRRRRMK..', '..KRAAKYKGKRMK..', '..KBWWKRRRRRMK..',
 '..KRRRRRRRRRMK..', '..KMMMMMMMMMMK..', '..KRKKKKKKKRMK..', '..KRKLAAABKRMK..',
 '..KRKLAGABKRMK..', '..KRKABGGBKRMK..', '..KRKKKKKKKRMK..', '..KRRRRRRRRRMK..',
 '..KRYKRKKKMRMK..', '..KRRRRRRRRRMK..', '..KMMMMMMMMMMK..', '...KKKKKKKKKK...'];
 sprites.grass=[
 '................','.............KK.','..KK........KGK.','..KGK..KK..KGGK.',
 '...KGKKGGKKGGK..','K..KGGKGGKGGGK..','KGKKGGKGGGGGGKKK','KGGKGFKGGGGGKGGK',
 '.KGGGGKGFGKGGGK.','..KGGGGGGKGGGKK.','KKKGGFGKGGGGKGK.','KGGKGGGKGKGGGKK.',
 '.KGGKGGKGKGKGGK.','..KGGKKGGGGGKK..','...KKKKKKKKK....','................'];
 sprites.radar=[
 '......KKKK......','....KKVVVVKK....','...KVAALLAAVK...','..KVALNNNNLAVK..',
 '.KVALNNABNNLAKK.','.KVANNNAKAKNAKK.','KVANNKKAALLAAAVK','KVLAAALAAYYAAALK',
 'KVLBBGLAYHYBBBLK','KVABBGGAYYABBAAK','.KVAABBABBBBAAK.','.KKVAABABBBAAVK.',
 '..KKVAAALLAAVK..','...KKVVVVVVKK...','.....KKKKKK.....','................'];
 sprites.gem=[
 '................','................','....KKKKKKKK....','...KLAAAALLAK...',
 '..KLAWALLAAABK..','.KLWALBAABLAABK.','KALLLBBBBBLLLABK','KBAAAALLLAAAABNK',
 '.KBAAABLABAABNK.','..KBAABABBABNK..','...KBBAAABBNK...','....KBBABBNK....',
 '.....KBBBNK.....','......KBNK......','.......KK.......','................'];
 const icon=(key,size=24)=>{
  const paths={};
  sprites[key].forEach((line,y)=>[...line].forEach((c,x)=>{
   if(colors[c])paths[c]=(paths[c]||'')+'M'+x+' '+y+'h1v1h-1Z';
  }));
  return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">'+Object.entries(paths).map(([c,d])=>'<path fill="'+colors[c]+'" d="'+d+'"/>').join('')+'</svg>';
 };

 // Local navigation keeps the controls mounted, including unsaved inputs.
 // Keep the selected view for this host only. No preference is persisted.
 const selections=new WeakMap();
 function sections(host,label,items){
   const nav=host.querySelector('[data-switch]');
   const panes=[...host.querySelectorAll('[data-part]')];
   nav.classList.add('rd-switch');
   nav.setAttribute('role','group');nav.setAttribute('aria-label',label);
   nav.replaceChildren();
   function select(id){
     selections.set(host,id);
     for(const el of panes)el.classList.toggle('rd-away',!el.dataset.part.split(' ').includes(id));
     for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.pane===id));
   }
   for(const [id,[name,sprite]] of Object.entries(items)){
     const b=document.createElement('button');
     b.type='button';b.dataset.pane=id;
     if(sprite)b.innerHTML=icon(sprite,18);
     b.append(name);b.onclick=()=>select(id);
     nav.append(b);
   }
   const last=selections.get(host);
   select(Object.hasOwn(items,last)?last:Object.keys(items)[0]);
 }
 const css=`
 :host{
   display:block;flex:1 1 0;min-width:0;color-scheme:dark;
   font:13px/1.43 Tahoma,Verdana,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums;
   --ink:#24141e;--deep:#33202b;--slot:#462b39;--raised:#58384a;--edge:#704558;
   --text:#fff6ef;--muted:#f1cebf;--accent:#ffde8c;--positive:#97ecc0;--negative:#ffa397;
   --outline:#461327;--wood:#bd6951;--trim:#ffc899;
   --key:linear-gradient(#784353,#603346);--gold:linear-gradient(#ffe492,#ffbf54);
   --violet:linear-gradient(#844090 0 30%,#9244a3 30% 81%,#bd60b0 81%);
   color:var(--text)
 }
 *,*::after,*::before{box-sizing:border-box}
 [hidden],.hidden{display:none!important}
 button,select,input,textarea{font:inherit;color:inherit}
 button,summary,select,input[type=checkbox]{cursor:pointer}
 button{
   min-width:0;padding:7px 10px;line-height:1.3;font-weight:700;border-radius:6px;
   background:var(--key);border:1px solid #985d64;color:var(--text);overflow-wrap:anywhere;
   box-shadow:inset 0 1px #ffdbad40,0 2px #210e1a
 }
 button:hover:not(:disabled){filter:brightness(1.13);border-color:var(--trim)}
 button:active:not(:disabled){transform:translateY(1px);filter:brightness(.93)}
 button:disabled{opacity:.64;cursor:default}
 :focus-visible{outline:2px solid var(--positive);outline-offset:2px}
 button.action,.tabs button[aria-pressed=true],#toggle[aria-expanded=true]{
   color:#3d1c2d;background:var(--gold);border-color:#faae4e;text-shadow:none;box-shadow:inset 0 2px #ffefbd,0 2px #8f3b2d
 }
 button.action :is(small,b,strong),.tabs button[aria-pressed=true] :is(small,b,strong){color:inherit}
 svg{flex:none}
 #toggle{height:42px;width:100%;display:flex;align-items:center;justify-content:center;gap:6px;padding:0 3px;
   font-size:12px;line-height:1.15;background:linear-gradient(#543044,#361c30);border-color:var(--outline)}
 #toggle svg{width:24px;height:24px;filter:drop-shadow(0 1px 0 #120d16)}
 #toggle span{display:grid;min-width:0;text-align:left;gap:3px}
 #toggle small{font-size:10px;color:var(--muted);font-weight:550;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 #toggle.low small{color:var(--negative)}#toggle.warn small{color:var(--accent)}
 #toggle[aria-expanded=true] small{color:#583225;text-shadow:none}
 #toggle.has-hit{box-shadow:inset 0 -3px #53d8a5}
 :host-context(html.dir-min:not(.mobile)) #toggle span{display:none}
 @container (max-width:364px){#toggle svg{width:19px;height:19px}#toggle small{display:none}#toggle{gap:3px;font-size:11px}}
 @container (max-width:266px){#toggle span{display:none}}
 .panel{
   position:fixed;z-index:2147483500;pointer-events:auto;display:flex;flex-direction:column;
   width:min(414px,calc(100vw - 16px));max-height:calc(100dvh - 24px);
   padding:3px 6px 7px;border:2px solid var(--outline);border-radius:10px;overflow:hidden;
   background:linear-gradient(#db454f 0 47px,#87223b 47px 50px,var(--wood) 50px calc(100% - 8px),#e18750 calc(100% - 8px));
   box-shadow:inset 0 0 0 2px var(--trim),0 3px #7d3143,0 5px var(--outline),0 14px 25px #170b185e
 }
 .head{display:flex;align-items:center;gap:9px;padding:4px 4px 7px;flex:none;min-height:45px;
   font-size:15px;line-height:1.2;font-weight:800;letter-spacing:.3px;text-transform:uppercase;
   text-shadow:0 2px #7d1834,-1px -1px #98263d}
 .head small{font-size:11px;letter-spacing:0;color:#fff1c0;font-weight:700}
 .head button{height:30px;flex:none;display:grid;place-items:center;width:30px;padding:0;font-size:19px;
   line-height:1;border:2px solid #681831;background:linear-gradient(#853449,#562034);box-shadow:inset 0 1px #ff9777,0 2px #91263a}
 .head #close{margin-left:auto;font-weight:bold;font-size:20px;border-radius:50%}
 .head #expand-panel{margin-left:auto}
 .head #expand-panel+#close{margin-left:0}
 .panel .rd-away{display:none!important}
 .panel{container-type:inline-size}
 .panel .rd-switch{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:4px;
   padding:4px;border-radius:9px;background:#211520;border:1px solid #714059;margin:9px 0}
 .panel .inside .rd-switch button{min-width:0;display:flex;justify-content:center;align-items:center;gap:5px;
   min-height:34px;font-size:12px;line-height:1.25;font-weight:700;padding:6px 2px;background:transparent;
   border:1px solid transparent;box-shadow:none;color:#ffe8cf;border-radius:5px}
 .panel .inside .rd-switch button:hover{background:#543346}
 .panel .inside .rd-switch button[aria-pressed=true],.panel .inside button.cl-box[aria-pressed=true]{
   background:var(--gold);color:#381826;text-shadow:none;box-shadow:inset 0 2px #fff2b2,0 2px #ae4b39}
 .rd-switch svg,.head svg{filter:drop-shadow(0 1px #45172a)}
 .rd-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:8px 0}
 .rd-stats>div{text-align:center;border-radius:6px;background:var(--slot);font-size:12px;color:var(--muted);padding:6px 2px}
 .rd-stats b{display:block;color:var(--accent);font-size:18px}
 .rd-stats>div:nth-child(2) b{color:var(--positive)}
 .rd-group{background:#291926;border:1px solid var(--edge);border-radius:8px;padding:9px;margin:9px 0}
 .rd-label{display:flex;gap:6px;align-items:center;margin:8px 0;color:var(--accent);font-size:12px;font-weight:bold}
 .rd-info{padding:7px 10px;margin:7px 0;border-left:3px solid #67cbbe;background:#203737;color:#c6fae6;font-size:12px}
 .rd-real{border-left-color:#ffb477;background:#492433;color:#ffe1ad}
 @container (max-width:364px){.panel .inside .rd-switch button{flex-direction:column;font-size:11px;gap:4px}}
 @media(max-width:719px){.panel .head #expand-panel{display:none}.head #expand-panel+#close{margin-left:auto}}
 @media(min-width:720px){.panel.rd-wide{width:min(742px,calc(100vw - 16px))}}
 @container (min-width:550px){
   .panel .inside{font-size:14px}
   :is(.rd-grid,#cl-list,#cc-cards,#up-options,#sn-list,#fm-stats,.tool-list):not(:empty){
     display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:start}
   :is(#up-options,#cc-cards,#sn-list,#cl-list)>:only-child{grid-column:1/-1}
   .panel .rd-grid>*{min-width:0;margin-top:0}
   #cc-cards article[data-part="today market"]{grid-column:1/-1}
   #seller .rd-grid:has(#sv-calc[hidden]){display:block}
   #seller .rd-grid:not(:has(#sv-calc[hidden])) .quotes{grid-template-columns:minmax(0,1fr)}
   #directory .tool-row{border:1px solid var(--edge);border-radius:6px}
   #directory .tool-list{background:none;border:0}
   #directory .tool-row{background:var(--slot)}
   #gm-list>article:only-child,.rd-grid>article:only-child{grid-column:1/-1}
 }
 .head .lens{width:24px;height:24px;flex:none;margin:0 32px 0 4px;border:2px solid #322443;border-radius:50%;
   background:radial-gradient(circle at 32% 25%,white 0 11%,#aefaff 12% 17%,transparent 20%),radial-gradient(circle at 54% 68%,#6bffff,#01baf6 40%,#07439e 68%);
   box-shadow:0 0 0 2px #fff2dc,0 0 0 4px #8b1d38,0 3px 0 3px #791831}
 .lens::after{content:"";display:block;position:relative;left:30px;width:7px;height:7px;border-radius:50%;
   background:#ff7a7a;box-shadow:0 0 0 1px #711f34,10px 0 #ffdf56,10px 0 0 1px #711f34,20px 0 #79eb9d,20px 0 0 1px #711f34}
 .panel>.tabs,.inside{background:var(--deep);border:2px solid #4c1829}
 .panel>.tabs{border-radius:6px 6px 0 0;border-bottom:0}
 .inside{border-radius:6px}
 .panel>.tabs+.inside{border-top:0;border-radius:0 0 6px 6px}
 .inside{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;
   scrollbar-color:#9d626b transparent;padding:12px 12px 16px;overflow-wrap:anywhere}
 p{margin:6px 0;color:var(--muted)}.small,small,.note,.top2000-source{font-size:12px;color:var(--muted)}
 h3{display:flex;align-items:center;gap:8px;margin:17px 0 8px;color:var(--accent);font-size:12px;letter-spacing:.75px;text-transform:uppercase}
 h3:first-child{margin-top:0}h3::after{content:"";flex:1;height:1px;background:var(--edge)}
 b,strong,a,dd{color:var(--accent)}
 dl,.result-grid{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:7px 10px;margin:8px 0}
 dd{margin:0;text-align:right;font-weight:700}dt{color:var(--muted)}
 .pair,.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
 .pair>div,.box,.status,.position,details{background:var(--slot);border:1px solid var(--edge);border-radius:9px;padding:10px}
 .pair b{font-size:18px;line-height:1.2;display:block;letter-spacing:-.4px;margin-top:3px}
 .pair small{display:block} b,dd,.position{font-variant-numeric:tabular-nums}
 .good{color:var(--positive)}.bad{color:var(--negative)}
 .row,.actions{display:flex;gap:7px;flex-wrap:wrap;margin:10px 0 5px}.row button,.actions button{flex:1 1 auto}
 details,.position,.box{margin-top:9px}
 summary{color:var(--text);font-weight:650}summary::marker{color:var(--accent)}
 details[open]>summary{margin-bottom:9px}
 .tabs{display:flex;gap:4px;padding-bottom:10px}
 .tabs button{flex:1;padding:7px 3px;font-size:12px;min-height:32px}
 .panel>.tabs{padding:10px 11px 4px;flex:none}
 .wide{grid-column:1/-1}.fields label,.checks label{font-size:12px;color:var(--muted)}label{display:block;margin:5px 0}
 input:not([type=checkbox]),select,textarea{
   width:100%;min-width:0;margin:3px 0 0;padding:7px 8px;background:var(--ink);border:1px solid #9d6473;border-radius:7px;color:var(--text)
 }
 option{background:var(--slot);color:var(--text)}
 ::placeholder{color:#d8b0ab}
 input[type=checkbox]{vertical-align:middle;width:16px;height:16px;accent-color:var(--accent);margin:0 5px 0 0}
 .checks{display:grid;grid-template-columns:1fr 1fr;gap:2px}.listing{display:grid;grid-template-columns:1fr auto;gap:5px 8px;padding:8px 0;border-top:1px solid var(--edge)}
 .result-grid span:nth-child(even){color:var(--accent);text-align:right}.wallet,.line{display:flex;justify-content:space-between;gap:10px;align-items:center;margin:6px 0}
 .top2000-window{display:grid;grid-template-columns:40px 1fr;gap:5px;margin:5px 0;font-size:12px}
 progress{display:block;width:100%;height:8px;accent-color:var(--positive);margin:8px 0}
 progress::-webkit-progress-bar{background:var(--ink);border-radius:6px;overflow:hidden}
 progress::-webkit-progress-value{background:var(--positive);border-radius:6px}
 .screen{position:relative;isolation:isolate;overflow:hidden;border-radius:7px 7px 7px 13px;
   background:repeating-linear-gradient(transparent 0 3px,#417d710b 3px 4px),linear-gradient(110deg,#dcf4bf,#a3e0ca);
   box-shadow:inset 0 0 0 2px #76a693,0 0 0 2px #221521,0 3px #754354;padding:12px;color:#143c37;margin-bottom:11px}
 .screen::before{content:"";position:absolute;z-index:-1;right:-8px;bottom:-28px;width:98px;height:98px;border:8px solid #31695a;opacity:.10;
   background:radial-gradient(circle,#31695a 0 10%,#cdf5d8 11% 19%,#31695a 20% 30%,transparent 31%),linear-gradient(transparent 0 44%,#31695a 44% 56%,transparent 56%);transform:rotate(-28deg);border-radius:50%}
 .screen .line{margin:0;font-size:12px;font-weight:bold}
 .screen :is(b,small,.number,strong,.small,p,dt,dd,.note){color:inherit;text-shadow:none}
 .screen .number{display:flex;align-items:center;gap:8px;letter-spacing:-.4px;margin-top:3px;font-size:clamp(18px,4.8vw,23px);font-variant-numeric:tabular-nums}
 .screen p{margin:2px 0 0}.screen.pair>div{padding:0;border:0;background:none;min-width:0}
 .screen.pair>div+div{border-left:1px solid #42745e6b;padding-left:12px}
 .screen.pair b{font-size:19px}.screen.pair .bad{color:#8e2035}
 .screen.pair svg{float:left;margin:4px 9px 0 0}.screen.pair small{font-weight:650}
 .position{border-left:3px solid var(--accent)}
 .position:has(.bad){border-left-color:var(--negative)}.position:has(.good){border-left-color:var(--positive)}
 @media(max-width:380px){
   .inside{padding:10px}.pair b{font-size:15px}.head small{display:none}
   .panel>.tabs{padding:8px 7px 3px}.tabs button{font-size:11px}.head{font-size:13px}
   .screen.pair svg{width:22px;height:22px;margin-right:5px}.screen.pair>div+div{padding-left:6px}
 }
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
  root.querySelector('.head').insertAdjacentHTML('afterbegin','<i class="lens" aria-hidden="true"></i>');
  const expand=document.createElement('button');
  expand.id='expand-panel';expand.type='button';
  close.before(expand);
  function width(wide){
    panel.classList.toggle('rd-wide',wide);
    expand.textContent=wide?'↙':'↗';
    expand.setAttribute('aria-pressed',String(wide));
    expand.title=wide?'Voltar ao painel compacto':'Ampliar painel';
    expand.setAttribute('aria-label',expand.title);
  }
  width(false);
  expand.onclick=()=>{width(!panel.classList.contains('rd-wide'));place();};
  close.addEventListener('click',e=>{if(e.isTrusted)toggle.focus({preventScroll:true});});
  for(const node of root.querySelectorAll('[data-sprite]')) node.insertAdjacentHTML('afterbegin',icon(node.dataset.sprite,32));
  let bar=document.getElementById('pi-tools-dock');
  if(!bar){
   bar=document.createElement('div');bar.id='pi-tools-dock';bar.setAttribute('role','group');bar.setAttribute('aria-label','Rotom Desk');
   const style=document.createElement('style');style.textContent=`
    #pi-tools-dock{display:flex;container-type:inline-size;gap:4px;flex:none;min-width:0;align-items:center;box-sizing:border-box;border-radius:8px;padding:6px;background:linear-gradient(#e18b5c 0 7px,#bd6951 7px calc(100% - 7px),#e88c4d calc(100% - 7px));border:2px solid #480e1e;box-shadow:inset 0 0 0 2px #ffd3ab,0 2px #722c3f,0 4px #480e1e}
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
     #pi-tools-dock[data-rotom-desk]{position:relative}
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
   panel.style.right='clamp(8px,'+Math.max(8,w-r.right)+'px, max(8px, 100vw - '+(panel.offsetWidth+8)+'px))';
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
  document.addEventListener('keydown',e=>{if(!e.defaultPrevented&&e.key==='Escape'&&toggle.getAttribute('aria-expanded')==='true'){closeSelf();toggle.focus()}},opts);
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
 return {css,icon,sections,mount,openTool,pilotStrip};
})();
