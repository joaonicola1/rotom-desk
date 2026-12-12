'use strict';

// Hubzy only. This state machine describes one action per tick. It does not touch
// the game, DOM or storage. It never retries an unacknowledged action.
const PilotCore=(()=>{
  const stale='Sem leitura recente de combate.';
  const limits=Object.freeze({reserve:300,limit:500,perTarget:50,buffer:5});
  const count=x=>Number.isSafeInteger(x)&&x>=0;
  const wait=message=>({kind:'wait',message});
  const stop=message=>({kind:'stop',message});
  function valid(v,goal){
    if(v.config?.practice)return 'Desmarque o treino para usar Ultra reais.';
    if(!v.ready||!v.status||!v.list||(!goal&&!v.rank)||!v.catalog)return 'Aguardando as leituras do jogo.';
    if(!v.week||v.list.week!==v.week||(!goal&&v.rank.week!==v.week)||v.list.partial||v.list.initial||
       !count(v.list.score)||new Set(v.list.ids).size!==v.list.score||(!goal&&(!count(v.rank.cut)||v.rank.cut===0)))
      return 'Corte ou lista semanal incompletos.';
    if(!(goal?[v.list.at]:[v.list.at,v.rank.at]).every(t=>count(t)&&v.now>=t&&v.now-t<120000))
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
    const goal=v.config?.goal??null;
    if(goal!==null&&(!count(goal)||!goal))return stop('Meta inválida.');
    const fault=valid(v,goal);
    if(!fault&&goal&&v.list.score>=goal)return stop('Meta pessoal já atingida.');
    if(fault)return stop(fault);
    const home=v.catalog.hunts.find(h=>h.slug===v.status.hunt);
    if(!home?.region||home.region==='outland')return stop('Comece em uma hunt simples com região conhecida para garantir a rota de volta.');
    if(v.stock!==v.status.ultra||v.stock<=limits.reserve)return stop('Confira o estoque. A reserva é de 300 Ultra.');
    return {kind:'start',goal,account:v.account,home,here:home.slug,week:v.week,ultraId:v.catalog.ultraId,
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
    const fault=valid(v,s.goal);
    if(fault===stale&&v.status.at>0&&v.now>=v.status.at&&
       v.now-v.status.at<=90000&&[s.here,s.moving?.slug].includes(v.status.hunt)&&
       v.manual&&v.status.autoThrow===false&&
       [v.stock,v.status.ultra].every(n=>n===s.stock||(s.pending&&n===s.stock-1))){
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
      if(stock<s.stock-1||status.ultra<s.stock-1||stock>s.stock||status.ultra>s.stock)
        return stop('O estoque mudou fora do piloto.');
      const point=list.ids.includes(p.id)&&list.score>p.before;
      const debit=stock===s.stock-1&&status.ultra===stock;
      const age=now-p.at;
      const newBalance=status.ballsAt>=p.at+10000&&status.ballsAt<=now;
      if(debit&&(p.ok===false||(p.ok===true&&point))){
        s.stock=stock;s.pending=null;
        if(p.ok)s.target=null;
      }else if(age>=12000&&p.ok===null&&newBalance&&stock===s.stock&&status.ultra===stock&&
          v.session?.kills?.['@'+here]?.at>p.at&&!list.ids.includes(p.id)){
        // Only a real inventory snapshot counts. Keep the reservation and the
        // slot's sent marker. A KO alone never proves the balance.
        s.pending=null;
        return wait('Sem débito confirmado. Aguardando outro alvo.');
      }else if(age>=12000&&p.ok===null&&newBalance&&debit&&list.at>p.at&&point){
        s.stock=stock;s.pending=null;s.target=null;
        return wait('Ponto e débito confirmados pelo jogo.');
      }else{
        if(age>75000)return stop('Lançamento sem confirmação completa. Não houve repetição.');
        return wait(p.ok?'Captura feita. Aguardando ponto e estoque.':'Confirmando lançamento e estoque.');
      }
    }
    if(stock!==s.stock||status.ultra!==s.stock)return stop('Mudança externa no estoque de Ultra.');
    if(now<s.nextAt)return wait('Respeitando o intervalo do jogo.');
    const goal=list.score>=(s.goal??rank.cut+limits.buffer);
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
      if(s.goal)return stop('Meta pessoal atingida. De volta à hunt original.');
      return wait('Meta atingida. Na hunt original, acompanhando o corte.');
    }
    return {kind:'aim',dest};
  }
  // Conditional expectation for a truncated geometric distribution. The
  // attempt in flight counts once and cannot increase the available budget.
  function forecast(s,now,kills){
    const h=s.target;
    if(!h||s.here!==h.slug||s.moving||s.pending?.ok===true||
       !(h.p>0&&h.p<=1)||!Number.isFinite(h.p))return null;
    const pending=s.pending?.ok===null;
    const held=s.pending?1:0;
    const n=Math.max(0,Math.min(limits.perTarget-(s.seen[h.id]||0),
      limits.limit-s.spent,s.stock-held-limits.reserve))+(pending?1:0);
    if(!n)return null;
    let mass=1,probability=0,weighted=0;
    for(let i=1;i<=n;i++){
      const hit=mass*h.p;
      probability+=hit;weighted+=i*hit;
      mass*=1-h.p;
    }
    const throws=s.timing?.id===h.id?s.timing.at:[];
    const last=throws.at(-1);
    const k=kills?.['@'+h.slug];
    let cadence=null,source='medindo';
    if(throws.length>=4&&now-last<=30000){
      cadence=(last-throws[0])/(throws.length-1);
      source='lançamentos';
    }else if(k?.n>=3&&k.ms>0&&now-k.at<=30000){
      cadence=k.ms/k.n;
      source='abates';
    }
    const result={probability:Math.min(1,probability),attempts:n,source,
      mean:null,untilLimit:null};
    if(!cadence)return result;
    cadence=Math.max(1300,cadence);
    const elapsed=last?Math.max(0,now-last):0;
    // A delayed spawn is not a reason to claim that the target is due.
    const first=pending?0:elapsed>=cadence?cadence:cadence-elapsed;
    result.mean=first+Math.max(0,weighted/probability-1)*cadence;
    result.untilLimit=first+(n-1)*cadence;
    return result;
  }
  // The game reuses one button per slot. A redraw or a new element is
  // not proof of a new body. Wait for a timer reset and a subsequent KO.
  function createQueue(){
    const slots=new Map();
    let observed=0;
    function scan(rows,now,lastKill){
      const options=[];
      const unique=new Set();
      for(const row of rows){
        if(!row.slot||unique.has(row.slot))continue;
        unique.add(row.slot);
        const ms=row.remaining;
        const timed=Number.isFinite(ms)&&ms>=0;
        let entry=slots.get(row.slot);
        const reset=entry&&timed&&entry.minimum!=null&&
          (ms>entry.minimum+450||(entry.absent&&now+ms>entry.expires+1200))&&
          lastKill>entry.first&&lastKill<=now;
        if(!entry||reset){
          entry={first:now,minimum:timed?ms:null,sent:false,expires:timed?now+ms:now+30000};
          slots.set(row.slot,entry);
          observed++;
        }else if(timed){
          entry.minimum=Math.min(entry.minimum??ms,ms);
          entry.expires=Math.min(entry.expires,now+ms);
        }
        entry.absent=false;
        if(entry.sent||entry.expires-now<650||(!timed&&row.ending))continue;
        options.push({row,entry});
      }
      for(const [slot,entry] of slots){
        if(!unique.has(slot))entry.absent=true;
        if(entry.absent&&now-entry.first>65000)slots.delete(slot);
      }
      options.sort((a,b)=>a.entry.expires-b.entry.expires);
      return options[0]||null;
    }
    return {scan,get observed(){return observed;}};
  }
  function sent(s,now,slot,before){
    s.spent++;
    const id=s.target.id;
    if(s.timing?.id!==id||now-s.timing.at.at(-1)>30000)s.timing={id,at:[]};
    s.timing.at.push(now);
    if(s.timing.at.length>11)s.timing.at.shift();
    s.seen[id]=(s.seen[id]||0)+1;
    s.pending={slot,before,id,at:now,ok:null};
    s.nextAt=now+1300;
  }
  return {begin,confirm,step,sent,limits,forecast,createQueue};
})();
if(typeof module!=='undefined')module.exports=PilotCore;
