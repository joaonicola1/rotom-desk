'use strict';

// Hubzy only. This state machine describes one action per tick. It does not touch
// the game, DOM or storage. It never retries an unacknowledged action.
const PilotCore=(()=>{
  const stale='Sem leitura recente de combate.';
  const limits=Object.freeze({reserve:300,limit:500,perTarget:50,buffer:5});
  const count=x=>Number.isSafeInteger(x)&&x>=0;
  const wait=message=>({kind:'wait',message});
  const stop=message=>({kind:'stop',message});
  function valid(v){
    if(!v.ready||!v.status||!v.list||!v.rank||!v.catalog)return 'Aguardando as leituras do jogo.';
    if(!v.week||v.list.week!==v.week||v.rank.week!==v.week||v.list.partial||v.list.initial||
       !count(v.list.score)||new Set(v.list.ids).size!==v.list.score||!count(v.rank.cut)||v.rank.cut===0)
      return 'Corte ou lista semanal incompletos.';
    if(![v.list.at,v.rank.at].every(t=>count(t)&&v.now>=t&&v.now-t<120000))
      return 'Atualize o placar da semana.';
    const s=v.status;
    if(!s.hunt)return 'Nenhuma hunt confirmada.';
    if(s.special)return 'Área especial ou Centro. Piloto interrompido.';
    if(!count(s.areaUntil)||!count(s.combatUntil))return 'Janela de saída desconhecida.';
    if(!count(s.at)||!s.at||v.now-s.at>10000||v.now<s.at)return stale;
    if(!count(v.stock)||!count(s.ultra)||!count(v.catalog.ultraId)||!v.catalog.ultraId)
      return 'Não foi possível conferir as Ultra Balls.';
    if(!v.manual||s.autoThrow!==false)return 'Desligue os dois lançamentos automáticos do jogo.';
    if(!v.account)return 'Treinador não identificado.';
    return '';
  }
  function begin(v){
    const fault=valid(v);
    if(fault)return stop(fault);
    const home=v.catalog.hunts.find(h=>h.slug===v.status.hunt);
    if(!home?.region||home.region==='outland')return stop('Comece em uma hunt simples com região conhecida para garantir a rota de volta.');
    if(v.stock!==v.status.ultra||v.stock<=limits.reserve)return stop('Confira o estoque. A reserva é de 300 Ultra.');
    return {kind:'start',account:v.account,home,here:home.slug,week:v.week,ultraId:v.catalog.ultraId,
      nextAt:v.now,spent:0,stock:v.stock,seen:{},pending:null,moving:null,target:null,blockedSince:0,
      startScore:v.list.score,finished:false};
  }
  function confirm(s,event){
    if(!s.pending||event.id!==s.ultraId||event.slot!==s.pending.slot||
       typeof event.ok!=='boolean'||s.pending.ok!==null)return false;
    s.pending.ok=event.ok;return true;
  }
  function step(s,v){
    if(s.finished)return stop('Sessão encerrada.');
    if(v.account!==s.account||v.week!==s.week||v.catalog?.ultraId!==s.ultraId)
      return stop('Mudança de conta, semana ou catálogo.');
    const fault=valid(v);
    if(fault===stale&&v.status.at>0&&v.now>=v.status.at&&
       v.now-v.status.at<=30000&&!s.pending&&!s.moving&&v.status.hunt===s.here&&
       v.manual&&v.status.autoThrow===false&&v.stock===s.stock&&v.status.ultra===s.stock){
      return wait('Leitura atrasada. Aguardando a próxima onda sem lançar bolas.');
    }
    if(fault)return stop(fault);
    const {now,status,stock,list,rank}=v;
    const here=status.hunt;
    if(s.moving){
      if(here===s.moving.slug){
        s.here=here;s.moving=null;s.blockedSince=0;
        s.nextAt=now+1500;
      }else if(here!==s.here||now-s.moving.at>10000)return stop('Destino não confirmado. Confira a hunt.');
      else return wait('Aguardando confirmação do destino.');
    }
    if(here!==s.here)return stop('Mudança manual de hunt.');
    if(s.pending){
      const p=s.pending;
      if(now-p.at>12000)return stop('Lançamento sem confirmação completa. Não houve repetição.');
      if(stock<s.stock-1||status.ultra<s.stock-1||stock>s.stock||status.ultra>s.stock)
        return stop('O estoque mudou fora do piloto.');
      if(p.ok===null||stock!==s.stock-1||status.ultra!==stock)
        return wait('Confirmando lançamento e estoque.');
      if(p.ok&&(!list.ids.includes(p.id)||list.score<=p.before))return wait('Captura feita. Aguardando ponto semanal.');
      s.stock=stock;s.pending=null;
      if(p.ok)s.target=null;
    }
    if(stock!==s.stock||status.ultra!==s.stock)return stop('Mudança externa no estoque de Ultra.');
    if(now<s.nextAt)return wait('Respeitando o intervalo do jogo.');
    const goal=list.score>=rank.cut+limits.buffer;
    const limit=s.spent>=limits.limit||stock<=limits.reserve;
    const available=h=>h&&h.region&&h.region!=='outland'&&h.species&&h.level<=status.level&&
      !list.ids.includes(h.id)&&(s.seen[h.id]||0)<limits.perTarget;
    if(!available(s.target))s.target=null;
    if(!goal&&!limit&&!s.target)
      s.target=v.rows.find(h=>h.slug===here&&available(h))||v.rows.find(available)||null;
    const back=goal||limit||!s.target;
    const dest=back?s.home:s.target;
    if(dest.slug!==here){
      if(!s.blockedSince)s.blockedSince=now;
      if(now-s.blockedSince>90000)return stop('O jogo não liberou a troca em 90 s. Confira o mapa.');
      if(now<status.areaUntil||now<status.combatUntil)
        return wait('Aguardando saída livre para '+dest.name+'.');
      return {kind:'travel',dest,back};
    }
    s.blockedSince=0;
    if(back){
      if(limit)return stop('Limite atingido. De volta à hunt original.');
      if(!goal)return stop('Sem outros alvos. De volta à hunt original.');
      s.target=null;
      return wait('Meta atingida. Na hunt original, acompanhando o corte.');
    }
    return {kind:'aim',dest};
  }
  function sent(s,now,slot,before){
    s.spent++;
    const id=s.target.id;
    s.seen[id]=(s.seen[id]||0)+1;
    s.pending={slot,before,id,at:now,ok:null};
    s.nextAt=now+1300;
  }
  return {begin,confirm,step,sent,limits};
})();
if(typeof module!=='undefined')module.exports=PilotCore;
