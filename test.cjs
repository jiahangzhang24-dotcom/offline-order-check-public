const fs=require('node:fs'),vm=require('node:vm'),a=require('node:assert/strict');
const src=fs.readFileSync('index.html','utf8');
const c=vm.runInNewContext(src.match(/<script id="core">([\s\S]+?)<\/script>/)[1]+';core',{TextDecoder});
const p=c.parse;
a.equal(p('\uFEFF号,金额,备注\r\n0001,1.20,"有,逗号\n和""引号"""').rows[0][2],'有,逗号\n和"引号"');
a.equal(c.decode(Uint8Array.from([0xb6,0xa9,0xb5,0xa5])), '订单');
a.throws(()=>p('号,钱\n1,"2'),/引号/);
a.throws(()=>p('号,钱\n1'),/列数/);
a.equal(c.cents('￥1,000.10'),100010n);
a.equal(c.cents('1,00'),null);
a.equal(c.cents('1.234'),null);
a.equal(c.cents('-0.01'),-1n);
a.equal(c.format(-1n),'-0.01');
const r=c.compare(p('号,钱\n0001,1.20\n1,2\nB,5\nB,6\nC,4\nD,??\n,2'),p('单号,金额\n0001,1.20\n1,2.01\nB,5\nE,3\nD,2'),[0,1],[0,1]);
a.deepEqual(Array.from(r,x=>x.type),['matched','difference','duplicate','left','invalid','blank','right']);
a.equal(r[1].delta,-1n);a.equal(r[2].left,'5.00 / 6.00');
a.match(c.report([{type:'left',key:'=unsafe',left:'1.00',right:'',delta:null,note:''}]),/"'=unsafe"/);
a.doesNotMatch(c.report(r),/"matched"/);
console.log('PASS: CSV quoting, GB18030, leading zeros, cent precision, 7 reconciliation outcomes, CSV export');
const raw=Buffer.from('b6a9b5a5bac52cbdf0b6ee2cb1b8d7a20d0a3030312c302e31302c22c4cfc0d62cbcd72222d2d222220d0a9532823622','hex');
a.equal(c.parse(c.decode(raw)).rows[0][2],'南乐,甲"乙"\r\n𠀀');
a.equal(c.cents('90071992547409.93')-c.cents('90071992547409.92'),1n);
a.equal(c.cents('0'),0n);
a.equal(c.compare(p('ID,金额\n__proto__,0'),p('ID,金额\n__proto__,0.00'),[0,1],[0,1])[0].type,'matched');
class El{
 constructor(){this.children=[];this.dataset={};this.value='';this.hidden=false;this.disabled=false;this.textContent=''}
 replaceChildren(...xs){this.children=xs}
 append(...xs){this.children.push(...xs)}
 setAttribute(k,v){this[k]=v}
 click(){if(this.download)capturedName=this.download;else this.onclick?.()}
 remove(){}
}
const ids=new Map();const get=id=>{if(!ids.has(id))ids.set(id,new El());return ids.get(id)};
let capturedBlob,capturedName;
const runtime={document:{getElementById:get,createElement:()=>new El(),body:new El()},TextDecoder,Option:function(t,v){this.textContent=t;this.value=String(v)},Blob,URL:{createObjectURL(blob){capturedBlob=blob;return 'blob:test'},revokeObjectURL(){}},setTimeout:cb=>cb()};
for(const m of src.matchAll(/<script(?: id="core")?>([\s\S]*?)<\/script>/g))vm.runInNewContext(m[1],runtime);
get('demo').click();
a.equal(get('summary').textContent,'2 条相符 · 5 条需处理');
a.equal(get('rows').children.length,5);
get('filters').children[1].click();
a.equal(get('rows').children.length,7);
get('save').click();
a.match(capturedName,/异常清单/);
capturedBlob.text().then(txt=>{
 const t=p(txt);a.equal(t.rows.length,5);
 get('k0').onchange();a.equal(get('save').disabled,true);a.equal(get('results').hidden,true);
 get('file0').files=[{size:20,name:'重新导入.csv',arrayBuffer:async()=>new TextEncoder().encode('单号,金额\n000741,129.90').buffer}];
 get('file0').onchange();
 setImmediate(()=>{a.match(get('state0').textContent,/重新导入.csv/);get('run').click();a.match(get('summary').textContent,/1 条相符/);console.log('PASS: sample click, filtering, export, stale result invalidation, CSV re-import (DOM smoke harness)')});
}).catch(e=>{console.error(e);process.exitCode=1});
const multi=c.compare(p('ID,金额\n001,70.20\n001,29.80\n001,-10.00\n002,5\n002,?'),p('ID,金额\n001,90\n002,5'),[0,1],[0,1],{group:true});
a.equal(multi[0].type,'matched');
a.equal(multi[0].left,'90.00');
a.equal(multi[0].leftRows,'1, 2, 3');
a.equal(multi[0].rightRows,'1');
a.equal(multi[1].type,'invalid');
const lone=c.compare(p('ID,金额\n003,5\n003,6'),p('ID,金额'),[0,1],[0,1],{group:true})[0];
a.equal(lone.type,'left');
a.match(c.report([lone]),/店铺数据行/);
console.log('PASS: opt-in subtotal, refund offset, invalid subtotals and row trace');

const dom2=new Map(); const get2=id=>{if(!dom2.has(id))dom2.set(id,new El());return dom2.get(id)};
const runtime2={...runtime,document:{...runtime.document,getElementById:get2}};
for(const m of src.matchAll(/<script(?: id="core")?>([\s\S]*?)<\/script>/g))vm.runInNewContext(m[1],runtime2);
const file=n=>({size:200,name:n,arrayBuffer:async()=>{const b=fs.readFileSync(''+n);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}});
for(const [i,n] of [[0,'split-shop.csv'],[1,'split-warehouse.csv']]) {
 const e=get2('file'+i); e.files=[file(n)]; e.onchange();
}
setImmediate(()=>{
 get2('run').click();
 a.match(get2('summary').textContent,/0 条相符/);
 get2('group').checked=true;
 get2('group').onchange();
 a.equal(get2('save').disabled,true);
 get2('run').click();
 a.match(get2('summary').textContent,/1 条相符 · 4 条需处理/);
 get2('filters').children[1].click();
 const groups=get2('rows').children;
 a.equal(groups[0].children[0].textContent,'相符');
 a.equal(groups[0].children[5].textContent,'1, 2, 3 ／ 1');
 console.log('PASS: UI defaults to strict mode and toggles opt-in grouping');
});
setImmediate(assertSplitDemo);
function assertSplitDemo(){
 get2('splitDemo').click();
 a.equal(get2('group').checked,true);
 a.match(get2('summary').textContent,/1 条相符 · 4 条需处理/);
}
