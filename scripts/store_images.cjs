const {chromium}=require('playwright-core'),path=require('path'),fs=require('fs'),assert=require('assert/strict');
const {pathToFileURL}=require('url');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 const dir=path.resolve('store');fs.mkdirSync(dir,{recursive:true});
 const page=await b.newPage({viewport:{width:1280,height:800}});
 page.setDefaultTimeout(3000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,150))});
 await page.route(/^https?:/,r=>{errors.push(r.request().url());return r.abort()});
 await page.goto(pathToFileURL(path.resolve('index.html')).href);
 await page.waitForTimeout(690);
 const tool=k=>page.locator('[data-rotom-tool='+k+']');
 const g=tool('guia');
 const slides={
  '01-elenco':['Guia / Elenco','Quem entra no seu time?','Encontre Pokémon por nome ou tipo. Selecione até 12 espécies e escolha os rivais para testar sua formação.','Busca','Tipos','Elenco'],
  '02-time':['Guia / Time','Escolha cinco para o duelo.','Use a cobertura de tipos e o alcance de cada espécie para montar as fileiras do seu time.','6 no elenco','5 titulares','200 treinos'],
  '03-feira':['Feira / Carteira','Teste uma revenda antes de gastar.','A carteira virtual separa reservas, estoque e resultado após os custos. Nenhuma ordem real é enviada.','Anúncio','Sorteio','Revenda'],
  '04-vendas':['Feira / Coleta','Quanto vale uma pedra?','Compare vendas por unidade, mesmo quando as pedras são negociadas em lote. O histórico fica no dispositivo.','4 pedras','244.000','61.000 cada'],
  '05-bolas':['Bolas / Estoque','Quando repor o estoque?','Veja a autonomia de Ultra Balls e Beast Balls. As reposições são contadas separadamente do consumo.','Estoque','Ritmo','Autonomia']
 };
 await page.addStyleTag({content:`
  body{background:#201722;max-width:none;overflow:hidden;padding:0}
  #app{grid-template-columns:1fr 414px;gap:22px;height:800px;padding:25px 48px 0 0;background:radial-gradient(ellipse at 74% 45%,#643442 0%,transparent 70%),repeating-linear-gradient(125deg,#261927 0 12px,#271b28 12px 24px)}
  main.wood{background:transparent;box-shadow:none;padding:24px 36px 0 70px}
  .title{margin-bottom:85px}.title h1{font-size:36px}.title span{color:#ffd99f;font-size:13px}
  .store-hero{max-width:640px}.store-hero em{color:#ffcf67;letter-spacing:3px;text-transform:uppercase;font:bold 17px Tahoma;letter-spacing:3px}
  .store-hero h2{font:900 61px/1.08 'Arial Black',Tahoma;letter-spacing:-2.6px;color:#fff3db;margin:14px 0 26px;text-shadow:0 5px #541f2f;text-wrap:balance}
  .store-hero p{font:23px/1.45 'Segoe UI',Tahoma;color:#f6cebd;max-width:560px}
  .store-hero .trail{display:flex;align-items:center;gap:13px;margin-top:42px;color:#d47865;font-size:22px}
  .store-hero strong{font:bold 18px Tahoma;background:#34222f;border:2px solid #8b4e52;border-radius:9px;color:#ffd781;padding:12px 15px;box-shadow:0 3px #190d15}
  .store-hero strong:last-child{color:#9defca;border-color:#609c88}.store-hero footer{position:absolute;bottom:38px;color:#dbac9f;font:15px Tahoma}
  #preview,figure{display:none}`});
 const snap=async(name,tool,copy)=>{
  await page.evaluate(([key,title,intro,a,b,c])=>{
   document.querySelector('.store-hero')?.remove();
   const el=document.createElement('div');el.className='store-hero';
   el.innerHTML='<em>'+key+'</em><h2>'+title+'</h2><p>'+intro+'</p><div class="trail"><strong>'+a+'</strong> › <strong>'+b+'</strong> › <strong>'+c+'</strong></div><footer>Interface da extensão com dados de exemplo · Projeto independente</footer>';
   document.querySelector('main').append(el);
  },slides[name]);
  await page.waitForTimeout(120);
  await page.screenshot({path:path.join(dir,name+'.png')});
  if(copy){
   const bar=await page.locator('#pi-tools-dock').boundingBox(),end=await tool.locator('.panel').boundingBox();
   await page.screenshot({path:'docs/img/'+copy+'.png',clip:{x:Math.min(bar.x,end.x)-10,y:bar.y-10,width:Math.max(bar.x+bar.width,end.x+end.width)-Math.min(bar.x,end.x)+20,height:end.y+end.height-bar.y+20}})
  }
 };
 assert.equal(await page.locator('[data-rotom-tool]').count(),4);
 await snap('03-feira',tool('feira'),'feira');
 await tool('feira').locator('[data-tab=trial]').click();
 await tool('feira').locator('#trial-select').selectOption('3');
 await tool('feira').locator('#trial-rank').getByText('Dinâmica').waitFor();
 await tool('feira').locator('#panel').screenshot({path:'docs/img/carteiras.png'});
 await tool('feira').locator('[data-tab=data]').click();
 await tool('feira').locator('[data-page=data] [data-pane=sales]').click();
 await snap('04-vendas',tool('feira'),'vendas');
 await g.locator('#toggle').click();
 await g.locator('#go-team').waitFor();
 await g.locator('#guide').screenshot({path:'docs/img/inicio.png'});
 await g.locator('#go-team').click();
 await g.locator('#roster summary').click();
 await g.locator('#lookup').fill('eletri');
 await snap('01-elenco',g);
 await g.locator('#guide').screenshot({path:'docs/img/seletor.png'});
 await g.locator('#team').click();
 await snap('02-time',g,'time');
 await g.locator('#price').click();
 await g.locator('#sv-item').click();await g.locator('#sv-name').fill('Leaf Stone');
 await g.locator('#sv-name').press('Enter');await g.locator('#sv-quantity').fill('4');
 await g.locator('#sv-run').click();
 await g.locator('#sv-results .quote').first().waitFor();
 assert.equal(await g.locator('#sv-results .quote button').count(),6);
 await g.locator('#guide').screenshot({path:'docs/img/avaliador.png'});
 await g.locator('#history-tab').click();await g.locator('#name').fill('Leaf Stone');await g.locator('#name').press('Enter');await g.locator('#check').click();
 await g.locator('#prices').getByText(/Mediana · Coins/).waitFor();
 await g.locator('#guide').screenshot({path:'docs/img/precos.png'});
 await g.locator('#calculator summary').click();
 await g.locator('#cost').fill('40000');await g.locator('#ask').fill('61000');
 assert.match(await g.locator('#net').innerText(),/11.850/);
 await g.locator('#radar').click();await g.locator('#name').fill('Magneton');await g.locator('#name').press('Enter');await g.locator('#limit').fill('2000000');await g.locator('#watch').click();
 await g.locator('#rules').getByText(/Magneton/).waitFor();
 await g.locator('#guide').screenshot({path:'docs/img/alertas.png'});
 await page.locator('#use').evaluate(btn=>btn.click());await page.waitForTimeout(550);
 await snap('05-bolas',tool('bolas'),'bolas');
 const balls=tool('bolas');
 await balls.locator('#weekly-tab').click();
 await balls.locator('#tc-target').selectOption('100');
 await balls.locator('#tc-start').click();
 await balls.locator('#tc-route').getByText('Bulbasaur').waitFor({timeout:3000});
 await balls.locator('#card').screenshot({path:'docs/img/top-catch.png'});
 await balls.locator('#tc-target').selectOption('100');
 await balls.locator('#tc-start').click();
 await tool('pvp').locator('#toggle').click();
 const pvp=tool('pvp');
 await pvp.locator('#ranking').screenshot({path:'docs/img/pvp.png'});
 await pvp.locator('[data-pane=tracker]').click();
 await pvp.locator('.top2000-tracker summary').click();await page.waitForTimeout(500);
 await pvp.locator('.inside').evaluate(e=>e.scrollTop=e.scrollHeight);
 await pvp.locator('#ranking').screenshot({path:'docs/img/tracker.png'});
 console.log('error count',errors.length,errors.slice(0,3));
 assert.deepEqual(errors,[]);
 await page.goto('about:blank');
 await page.setViewportSize({width:440,height:280});
 const img=fs.readFileSync('extension/icons/desk-128.png').toString('base64');
 await page.setContent(`<style>body{margin:0;background:#251821;font-family:Tahoma;color:#ffeaa6;box-shadow:inset 0 0 0 5px #411827,inset 0 0 0 8px #ffc994;width:440px;height:280px;display:grid;place-content:center;justify-items:center;position:relative;overflow:hidden}
 body:before,body:after{content:"";position:absolute;inset:12px;background:repeating-linear-gradient(135deg,#cc3a4d 0 8px,#d74352 8px 16px);clip-path:polygon(0 0,100% 0,100% 36%,0 50%);border-radius:10px}body:after{inset:13px;background:linear-gradient(125deg,#482232,#301529);clip-path:polygon(0 54%,100% 40%,100% 100%,0 100%)}
 img,b,span{z-index:2}img{width:117px;filter:drop-shadow(0 6px #301627);image-rendering:pixelated}b{font:italic 900 44px/1.45 'Arial Black';text-shadow:0 5px #711e2f;letter-spacing:-2px;color:#ffdc69}span{font:bold 15px Tahoma;letter-spacing:4px;color:#ffdec6}</style><img src="data:image/png;base64,${img}"><b>Rotom Desk</b><span>POKÉIDLE</span>`);
 await page.screenshot({path:dir+'/promo-440x280.png'});
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
