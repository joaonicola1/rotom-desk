'use strict';

// Observe the same battles the game uses for its session totals. Keep the game
// catalog and player state in MAIN, send only hunt facts to the isolated guide.
globalThis.RotomFarmFeed=function createFarmFeed(emit,now=Date.now){
  const protocol=globalThis.__FeiraLabMarketProtocol??require('../extension/src/global-market-protocol');
  const text=s=>typeof s==='string'?s.trim().slice(0,96):'';
  const amount=n=>Number.isSafeInteger(n)&&n>=0?n:null;
  const hunts=new Map(),balls=new Map(),items=new Map();
  // Base supplies ship separately in /assets/items.json. Max Revive uses
  // the in-game override from /shared/ajuste-item-espelho.mjs.
  const basePrices=new Map([[200,50],[201,150],[202,400],[203,800],[204,1500],[205,600],[206,5000]]);
  let nick,slug,bike,event,flags,ready;
  function reset(){
    ready=false;nick=slug='';bike='unknown';event=null;flags={};
    hunts.clear();balls.clear();items.clear();
    emit(null);
  }
  function state(s){
    if(!s||!ready)return;
    if(s.nick&&text(s.nick)!==nick){reset();return;}
    const old=slug;
    if('huntSlug' in s)slug=text(s.huntSlug);
    if('bicicleta' in s)bike=text(s.bicicleta?.equipadaRar)||(s.bicicleta?.equipada?'unknown':'none');
    if('evento' in s){
      const e=s.evento;
      event=e&&amount(e.terminaEm)?{end:e.terminaEm,bonus:[e.xpTreinadorPct,e.xpPokemonPct,e.farmPct].map(x=>amount(x)??0)}:null;
    }
    for(const k of ['torre','safari','boss','mistico','noCentro','casa']){
      if(k in s)flags[k]=!!(k==='safari'||k==='casa'?s[k]?.dentro:k==='boss'?s.boss?.arena:s[k]);
    }
    if(old!==slug||!slug||Object.values(flags).some(Boolean))emit(null);
  }
  function read(m){
    if(m.t==='welcome'){
      reset();nick=text(m.estado?.nick);ready=!!nick;
      if(!ready)return;
      for(const h of m.hunts||[]){
        if(!h?.slug)continue;
        const only=h.especies?.length===1?h.especies[0]:null;
        hunts.set(text(h.slug),{name:text(only?.nome)||text(h.nome)||text(h.slug),level:amount(h.nivel)});
      }
      for(const b of m.catalogoBolas||[])if(b)balls.set(Number(b.id),amount(Number(b.priceGold)));
      for(const i of m.itensNossos||[])if(i)items.set(Number(i.id),{price:amount(Number(i.npcPrice)),name:text(i.name)});
      state(m.estado);return;
    }
    if(m.t==='estado'){state(m.estado);return;}
    if(!ready||m.t!=='batalha'||!Array.isArray(m.ev))return;
    for(const e of m.ev){
      if(!e)continue;
      if(e.k==='bicicletaEquipada'||e.k==='bicicletaCraftada'&&e.equipada){
        bike=text(e.raridade)||(e.bicicletaId?'unknown':'none');emit(null);continue;
      }
      if(e.k==='hunt'||e.k==='morte'&&e.quem==='jogador'){emit(null);continue;}
      if(!slug||flags.noCentro!==false||Object.values(flags).some(Boolean)||e.safari)continue;
      let fact;
      if(e.k==='morte'&&e.quem==='selvagem'){
        const xp=amount(e.xpTreinador??e.xp),mon=amount(e.xpPokemon??e.xp),gold=amount(e.ouro??0);
        if(xp===null||mon===null||gold===null){emit(null);continue;}
        const drops=[];
        for(const d of Array.isArray(e.drops)?e.drops.slice(0,64):[]){
          const name=text(d?.nome)||items.get(d?.itemId)?.name||'Item sem nome';
          drops.push({name,qty:amount(d?.qtd)||1});
        }
        fact={type:'kill',xp,mon,gold,drops};
      }else if(e.k==='bola'||e.k==='cura'||e.k==='revive'){
        const id=Number(e.itemId);
        const price=e.k==='bola'?balls.get(Number(e.ballId)):
          items.has(id)?items.get(id).price:basePrices.get(id);
        fact={type:'use',kind:e.k,cost:price||null};
      }else if(e.k==='capturado'){
        const p=e.pokemon;
        const row=p&&!e.vendidoAuto?protocol.sanitizeLine({id:'capture',preco:1,ficha:p},'Coins','pokemon'):null;
        fact={type:'catch',shiny:!!p?.shiny,auto:!!e.vendidoAuto,pokemon:row?.pokemon??null};
      }else continue;
      const h=hunts.get(slug);
      emit({nick,slug,bike,name:h?.name||slug,level:h?.level??0,
        bonus:event?.end>now()?event.bonus:null,at:now(),fact});
    }
  }
  return {read,reset};
};
if(typeof module!=='undefined')module.exports=globalThis.RotomFarmFeed;
