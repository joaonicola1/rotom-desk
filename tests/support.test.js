'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../extension/support.js'),'utf8');
function preview(url) {
  const link={hidden:true};
  vm.runInNewContext(url?source.replace("const supportURL = '';",'const supportURL = '+JSON.stringify(url)+';'):source,
    {document:{getElementById:()=>link}});
  return link;
}
test('apoio fica oculto sem destinatário e permite somente perfis HTTPS reconhecidos',()=>{
  assert.equal(preview().hidden,true);
  for(const url of ['https://github.com/sponsors/example','https://livepix.gg/example']){
    assert.deepEqual(preview(url),{href:url,hidden:false});
  }
  for(const url of ['https://github.com/example','https://livepix.gg.example.org/abc','http://livepix.gg/name','https://livepix.gg/name?ref=tracker']){
    assert.deepEqual(preview(url),{hidden:true});
  }
});
