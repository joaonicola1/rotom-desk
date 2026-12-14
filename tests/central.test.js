'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {daily}=require('../hubzy/central-panel');
const state={online:true,collecting:true,history:true,paused:false,refill:'Reposição ligada.'};
function context(){
  return {
    now:100000000,ledger:[{at:9,currency:'Gemas',profit:300,pension:90000},{at:10,currency:'Coins',profit:12},
      {at:15,currency:'Coins',profit:null},{at:17,currency:'Gemas',profit:4,pension:100000},
      {at:20,currency:'Coins',profit:500000}],
    view:{range:{from:10,to:20},farm:{net:150000,ms:240000},
      collection:{rows:[{name:'Ativo',role:'active'},{name:'Único',role:'hold'},{name:'Duplicado',role:'sale',level:60,iv:110,source:'Coleção'}],recheck:[]},
      teams:{fetchedAt:99999999},sniper:{enabled:true,armed:false,units:[{currency:'Gemas',status:'Sem sinal recente'}]}},
    account:{farm:{best:'Barboach',hunts:[{name:'Barboach',bike:'A pé',score:90,netHour:2000,xpHour:3000}]},
      sniper:{gain:15,aligned:true}},listings:[],offers:[],wallets:{Gemas:{profit:999999,open:[]}},
    projects:[{p:{name:'Magikarp',role:'project'},target:'Gyarados',result:{pve:{delta:200},pvp:{delta:100}}}],
    boards:[{board:{mode:'showdown',label:'Showdown',edition:6},options:[],reason:'Equipe já travada.'},
      {board:{mode:'pvp',power:1000},options:[{name:'Lucario',out:'Rival',currency:'Gemas',price:15,delta:150,gain:15}]}]
  };
}
test('seven daily answers, isolated profit and actionable links',()=>{
  const cards=daily(context(),state);
  assert.equal(cards.length,7);
  const all=cards.map(c=>c.lines.join(' '));
  assert.match(all[0],/50\.012 Coins e 4 Gemas/);assert.match(all[0],/pendentes · 1/);
  assert.doesNotMatch(all[0],/999|300 Gemas/);
  assert.match(all[1],/Barboach/);assert.match(all[2],/Gyarados/);
  assert.match(all[3],/Duplicado/);assert.doesNotMatch(all[3],/Ativo|Único/);
  assert.match(all[4],/Lucario/);assert.match(all[4],/histórico insuficiente/);
  assert.match(all[5],/Showdown #6 · Equipe já travada/);
  assert.match(all[6],/Gemas · Sem sinal recente/);assert.match(all[6],/Reposição ligada/);
  assert.ok(cards.every(c=>c.links.length));
});
test('no daily recommendation on unsafe sales, missing consumption or inadequate upgrades',()=>{
  const x=context();x.view.collection.recheck=['Depot'];x.view.farm.net=null;
  x.boards[1].options[0].delta=149;x.projects[0].p.role='active';
  const all=daily(x,{...state,collecting:false}).map(c=>c.lines.join(' '));
  assert.doesNotMatch(all[0],/Total apurado/);assert.match(all[0],/consumo sem preço/);
  assert.doesNotMatch(all[2],/Gyarados/);assert.doesNotMatch(all[3],/Duplicado/);
  assert.match(all[3],/Depot/);assert.doesNotMatch(all[4],/Lucario/);assert.match(all[6],/coleta ou histórico pausado/);
});
