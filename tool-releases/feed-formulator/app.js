'use strict';

/* Minimise cost · x with finite nonnegative box bounds and two-sided rows.
   Each call owns its tableau. No hidden mass balance or unit conversions. */
function solveLP(cost, constraints, lower, upper) {
  'use strict';
  const fail = (reason, labels = []) => ({ok:false, reason, conflicts:[...new Set(labels.filter(Boolean))]});
  const invalid = '原料数、变量范围或约束数据有误，请检查各项数值。';
  const unstable = '数值精度不足，未能确认计算结果。请检查极小的容差或重复的等式。';
  const many = '求解次数超过上限，请减少重复条件或放宽部分容差。';
  const vec = x => Array.isArray(x) || (ArrayBuffer.isView(x) && typeof x.length === 'number');
  const finite = Number.isFinite;
  if (!vec(cost) || !vec(lower) || !vec(upper) || !Array.isArray(constraints) ||
      lower.length !== cost.length || upper.length !== cost.length) return fail(invalid);
  // Shift variables by their lower bounds and eliminate fixed variables.
  const free = [], widths = [], bad = [];
  let scale = 0;
  for (let i=0; i<cost.length; i++) {
    if (!finite(cost[i]) || !finite(lower[i]) || !finite(upper[i]) ||
        lower[i]<0 || lower[i]>upper[i]) {
      bad.push('第 '+(i+1)+' 个变量的价格或范围');
    } else if (upper[i] > lower[i]) {
      free.push(i);
      widths.push(upper[i]-lower[i]);
      scale = Math.max(scale, Math.abs(cost[i]));
    }
  }
  if (bad.length) return fail(invalid,bad);
  const n=free.length, z=n, rhs=n+1, size=n+2;
  const rows=[], labels=[], checks=[];
  const add = (row, label) => { rows.push(row); labels.push(label); };
  const numTol = (a,b) => 2e-9 + 6e-14 * Math.max(Math.abs(a),Math.abs(b));
  let arithmeticError = false;
  for (let i=0; i<constraints.length; i++) {
    const item=constraints[i];
    const label=String(item?.label || ('约束 '+(i+1)));
    const lo=item?.lo ?? -Infinity, hi=item?.hi ?? Infinity, a=item?.a;
    if (!vec(a) || a.length!==cost.length || (!finite(lo) && lo!==-Infinity) ||
        (!finite(hi) && hi!==Infinity)) return fail(invalid,[label]);
    if (lo>hi) return fail('同一项的下限大于上限。',[label]);
    let shift=0, norm=0, low=0, high=0;
    for (let j=0; j<a.length; j++) {
      if (!finite(a[j])) return fail(invalid,[label]);
      shift += a[j]*lower[j];
    }
    if (lo===-Infinity && hi===Infinity) continue;
    for (let j=0; j<n; j++) {
      const v=a[free[j]];
      norm=Math.max(norm,Math.abs(v));
      if (v<0) low+=v*widths[j]; else high+=v*widths[j];
    }
    if (!finite(shift) || !finite(low) || !finite(high)) return fail(unstable,[label]);
    checks.push({a,lo,hi,label});
    // Reject contradictory ranges without pivoting. Omit implied inequalities.
    const put = (sign,bound,minLHS,maxLHS) => {
      if (!finite(bound)) return;
      if (!norm) {
        if (sign*shift>bound+numTol(shift,bound)) bad.push(label);
        return;
      }
      const b=(bound-sign*shift)/norm;
      const l=minLHS/norm, h=maxLHS/norm;
      if (!finite(b)) { arithmeticError=true; return; }
      if (b<l-numTol(b,l)) {bad.push(label); return;}
      if (b>=h) return;
      const row=new Float64Array(size);
      for (let j=0; j<n; j++) row[j]=sign*a[free[j]]/norm;
      row[rhs]=Math.max(b,l);
      add(row,label);
    };
    put(1,hi,low,high);
    put(-1,-lo,-high,-low);
  }
  if (arithmeticError) return fail(unstable);
  if (bad.length) return fail('在当前添加范围内，以下条件无法满足，请检查锁定量、上下限和目标值。',bad);
  for (let j=0; j<n; j++) {
    const row=new Float64Array(size);
    row[j]=1;
    row[rhs]=widths[j];
    add(row,null);
  }
  // Each basic row reads x_basic = rhs - sum(row[j] * x_nonbasic).
  // The extra column is one phase-I variable relaxing all inequalities.
  const m=rows.length, basic=new Int32Array(m), nonbasic=new Int32Array(n+1);
  const obj=new Float64Array(size), phase=new Float64Array(size);
  rows.push(obj,phase);
  let start=-1;
  for (let i=0; i<m; i++) {
    rows[i][z]=-1;
    basic[i]=n+i;
    if (rows[i][rhs]<0 && (start<0 || rows[i][rhs]<rows[start][rhs])) start=i;
  }
  for (let j=0; j<n; j++) {
    nonbasic[j]=j;
    obj[j]=cost[free[j]]/(scale||1);
  }
  nonbasic[z]=-1;
  phase[z]=1;
  const EPS=1e-11, PTOL=5e-9;
  let steps=0;
  const limit=Math.min(30000,Math.max(1800,25*(n+m)));
  function pivot(r,s) {
    const row=rows[r], inv=1/row[s];
    for (let j=0;j<size;j++) row[j]*=inv;
    row[s]=inv;
    for (let i=0;i<rows.length;i++) {
      if (i===r) continue;
      const other=rows[i], v=other[s];
      if (v===0) continue;
      for (let j=0;j<size;j++) other[j]-=v*row[j];
      other[s]=-v*inv;
    }
    const leaving=basic[r];
    basic[r]=nonbasic[s]; nonbasic[s]=leaving;
  }
  function minimise(o) {
    let stagnant=0, bland=false;
    while (++steps<=limit) {
      let s=-1;
      for (let j=0;j<=n;j++) {
        if (nonbasic[j]===-1 || o[j]>=-EPS) continue;
        if (s<0 || (bland ? nonbasic[j]<nonbasic[s] :
            o[j]<o[s]-EPS || (Math.abs(o[j]-o[s])<=EPS && nonbasic[j]<nonbasic[s]))) s=j;
      }
      if (s===-1) return null;
      let r=-1, best=Infinity;
      for (let i=0;i<m;i++) {
        const t=rows[i];
        if (t[s]<=EPS) continue;
        const q=Math.max(0,t[rhs])/t[s];
        const tie=5e-14*(1+q);
        if (q<best-tie || (Math.abs(q-best)<=tie && (r<0 || basic[i]<basic[r]))) {
          best=q; r=i;
        }
      }
      if (r<0 || !finite(best)) return fail(unstable);
      if (best*Math.abs(o[s])<EPS) { if (++stagnant>=12) bland=true; }
      else stagnant=0;
      pivot(r,s);
    }
    return fail(many);
  }
  if (start>=0) {
    pivot(start,z);
    const err=minimise(phase);
    if (err) return err;
    if (!finite(phase[rhs])) return fail(unstable);
    if (phase[rhs]<-PTOL) {
      // Positive reduced costs on slack columns identify conflicting rows.
      const conflicts=[];
      for (let j=0;j<=n;j++) {
        const index=nonbasic[j]-n;
        if (index>=0 && phase[j]>EPS && labels[index]) conflicts.push(labels[index]);
      }
      return fail('这些条件与当前原料范围不能同时满足。请调整锁定量、添加范围或营养目标。',conflicts);
    }
    const r=basic.indexOf(-1);
    if (r!==-1) {
      let s=-1;
      for (let j=0;j<=n;j++) {
        if (Math.abs(rows[r][j])>(s<0 ? EPS : Math.abs(rows[r][s]))) s=j;
      }
      rows[r][rhs]=0;
      if (s!==-1) pivot(r,s);
    }
  }
  const err=minimise(obj);
  if (err) return err;
  const x=Array.from(lower);
  for (let i=0;i<m;i++) {
    const j=basic[i], d=rows[i][rhs];
    if (j>=n || j<0) continue;
    if (!finite(d) || d<-1e-7 || d>widths[j]+1e-7) return fail(unstable);
    x[free[j]]+=Math.min(widths[j],Math.max(0,d));
  }
  // Verify unscaled constraints and compute the actual, unshifted objective.
  let value=0;
  for (let j=0;j<x.length;j++) value+=x[j]*cost[j];
  if (!finite(value)) return fail(unstable);
  for (const {a,lo,hi,label} of checks) {
    let sum=0, mag=0;
    for (let j=0;j<x.length;j++) {const t=a[j]*x[j]; sum+=t; mag+=Math.abs(t);}
    const tol=1e-7 + 2e-12*mag;
    if (!finite(sum) || sum<lo-tol || sum>hi+tol) bad.push(label);
  }
  if (bad.length) return fail(unstable,bad);
  return {ok:true,x,value};
}


const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],el=id=>document.getElementById(id),clone=o=>JSON.parse(JSON.stringify(o)),sum=a=>a.reduce((s,t)=>s+t,0),finite=Number.isFinite,uid=()=>'u'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]),f=(x,d=2)=>finite(x)?x.toFixed(d):'—',fmt=(x,d=4)=>finite(x)?String(+x.toFixed(d)):'',money=x=>finite(x)?x.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}):'—',num=v=>v==null||String(v).trim()===''?null:+v,arr=s=>s.split(' '),val=id=>el(id).value;
const symbols={plus:'M5 12h14M12 5v14',x:'m6 6 12 12M6 18 18 6',down:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',save:'M4 3h13l4 4v14H3V3z M8 3v6h8V3 M8 21v-8h8v8',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.83Q12 12 12 14M12 17v.1',info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7v.2',edit:'m15 5 4 4M4 16 17.5 2.5l4 4L8 20l-5 1z',lock:'M5 10h14v11H5zM8 10V6a4 4 0 1 1 8 0v4M12 14v3',unlock:'M5 10h14v11H5zM8 10V6a4 4 0 1 1 8 0M12 14v3',check:'m4 12 5 5L20 6',refresh:'M3 11a9 9 0 0 1 16-5l2 3M21 3v6h-6M21 13a9 9 0 0 1-16 5l-2-3M3 21v-6h6',arrow:'M4 12h16m-7-7 7 7-7 7',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',sliders:'M3 7h5m4 0h9M3 17h10m4 0h4M8 4v6h4V4zM13 14v6h4v-6z',sum:'M11 3a9 9 0 1 0 10 10H11zM14 2v8h8a9 9 0 0 0-8-8z',cp:'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5m-9 5v10M8 5l9 5',fat:'M12 2Q4 12 5 15a7 7 0 1 0 14 0q1-3-7-13ZM9 15q0 2 2 3',ge:'M14 2 4 14h7l-1 8 10-12h-7z',cost:'M4 5h15v4M4 5a2 2 0 0 0 0 4h17v12H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM21 13h-6v4h6',trash:'M4 6h16M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7m4-7v7',undo:'m8 4-5 5 5 5M3 9h12a6 6 0 0 1 0 12h-4',print:'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h.5',chart:'M4 20V9m8 11V3m8 17v-7',file:'M14 2H5v20h14V7zm0 0v6h5M9 13h6m-6 4h5',upload:'M12 16V3M6 9l6-6 6 6M4 16v5h16v-5'};
const icon=(k,size=17)=>k?`<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${symbols[k]}"/></svg>`:'';
function btn(t,a,i='',c='',key='',title=''){return `<button type="button" class="${c}" data-a="${a}" data-k="${h(key)}" ${title?`title="${h(title)}" aria-label="${h(title)}"`:''}>${icon(i)}${t}</button>`}
const ib=(i,a,key,title,c='')=>btn('',a,i,'iconbtn '+c,key,title),opt=(v,l,sel)=>`<option value="${h(v)}" ${String(v)===String(sel)?'selected':''}>${h(l)}</option>`,opts=(a,sel)=>a.map(([v,l])=>opt(v,l,sel)).join(''),pick=(id,a,sel,label='选择')=>`<select id="${id}" aria-label="${label}">${opts(a,sel)}</select>`;
const input=(id,v='',attr='')=>`<input id="${id}" value="${h(v)}" ${attr}>`,number=(id,v='',max=1e6,label='',other='')=>input(id,v??'',`type="number" min="0" step="any" max="${max}" inputmode="decimal" aria-label="${h(label||id)}" ${other}`),form=(l,c)=>`<label class="form">${l}${c}</label>`,pill=(t,c='')=>`<span class="pill ${c}">${t}</span>`,note=(t,c='')=>`<div class="notice ${c}">${icon('info',16)}<div>${t}</div></div>`,link=o=>`${o.url&&/^https?:\/\//i.test(o.url)?`<a href="${h(o.url)}" target="_blank" rel="noopener noreferrer">${h(o.src||'查看出处')} ↗</a>`:h(o.src||'用户录入')}`;
const segment=(a,sel,act,c='segment')=>`<div class="${c}">${a.map(([v,l])=>btn(l,act,'',String(v)===String(sel)?'active':'',v)).join('')}</div>`;
const table=(ths,body,c='',foot='')=>`<div class="scroll"><table class="${c}"><thead><tr>${ths.map(t=>`<th>${t}</th>`).join('')}</tr></thead><tbody>${body}</tbody>${foot?`<tfoot>${foot}</tfoot>`:''}</table></div>`,tr=c=>`<tr>${c.map(x=>`<td>${x}</td>`).join('')}</tr>`;
const AA=arr('Lys Met Thr Trp Arg His Ile Leu Val Phe Ala Gly Ser Pro Tyr Cys Asp Glu'),EA=AA.slice(0,10),FA=arr('TFA SFA MUFA PUFA LA ALA ARA EPA DHA n3 n6'),CORE=arr('cp fat fiber ash starch ca p dm ge na mg'),raw=[...CORE,...AA,...FA],keyset=[...CORE,'water','nfe','pe','cap',...AA,'MC','PT','EAA','TAA',...FA,'ED','de','ratio'];
const N=Object.fromEntries([...CORE,...AA,...FA].map((k,i)=>[k,arr('粗蛋白 粗脂肪 粗纤维 粗灰分 淀粉 钙 总磷 干物质 总能 钠 镁 赖氨酸 蛋氨酸 苏氨酸 色氨酸 精氨酸 组氨酸 异亮氨酸 亮氨酸 缬氨酸 苯丙氨酸 丙氨酸 甘氨酸 丝氨酸 脯氨酸 酪氨酸 胱氨酸 天冬氨酸 谷氨酸 总脂肪酸 饱和脂肪酸 单不饱和脂肪酸 多不饱和脂肪酸 亚油酸 α-亚麻酸 花生四烯酸 EPA DHA n-3 n-6')[i]]));
Object.assign(N,{water:'水分',nfe:'无氮浸出物',pe:'蛋白／总能',cap:'钙磷比',MC:'蛋氨酸＋胱氨酸',PT:'苯丙氨酸＋酪氨酸',EAA:'10 种必需氨基酸',TAA:'18 种氨基酸总量',ED:'EPA＋DHA',de:'DHA／EPA',ratio:'n-3／n-6'});
const u=k=>k==='ge'?'MJ/kg':k==='pe'?'g/MJ':['cap','de','ratio'].includes(k)?'倍':'%',titleK=k=>N[k]+(AA.includes(k)||['LA','ALA','ARA','SFA','MUFA','PUFA'].includes(k)?' '+k:''),bases=[['af','原物质'],['dm','干物质']],basisName=x=>x==='dm'?'干物质':'原物质';
const cats=['动物蛋白','植物蛋白','谷物与副产物','油脂','矿物质','单体氨基酸','微生物与藻类','其他'],palette=arr('#127860 #51ad85 #e7ac47 #6599cb #a389c7 #de8862 #7dbaad #aebd83 #49718e #c78b9b #8ca3ad #c7b483');
const demoGoal={id:'demo',basis:'af',name:'水产配合料 · 演示目标',ranges:{cp:[40,43],fat:[8,10],fiber:[null,5],ash:[null,12],Lys:[2.5,null],Met:[.8,null],p:[1,1.6],ge:[18,null]},src:'功能演示',note:'为展示计算和优化而设定的示例值，不对应具体物种。实际配制请选用合适的目标并校正原料数据。'};
function demo(){return {name:'水产配合饲料',example:true,balance:'',target:clone(demoGoal),rows:[['fm',28,40],['soya',26,75],['soft',21,50],['gn',10,25],['cg',8,45],['oil',3,8],['soyoil',2,8],['mcp',2,3,true]].map(([id,x,hi,lock])=>({id,x,p:BASE.find(a=>a.id===id).price,lo:0,hi,lock:!!lock}))}}
const init=()=>({f:demo(),mods:{},saved:[],comp:[],plans:[],ref:{},batch:100,measure:'kg',basis:'af'});
let S=init(),page=0,tab=0,aaunit='pct',faunit='pct',undoStack=[],proposal=null,storeKey='feed-workshop-gdou-v3',mainNames=['配方计算','自动配方','配方比较','原料库','营养目标','我的配方'],timer;
const F=()=>S.f,R=()=>F().rows,db=()=>[...BASE.map(a=>S.mods[a.id]||a),...Object.values(S.mods).filter(m=>!BASE.some(t=>t.id===m.id))],item=id=>S.mods[id]||BASE.find(m=>m.id===id),mat=r=>r.mat||item(r.id),kg=()=>S.batch*({g:.001,kg:1,t:1000}[S.measure]);
function snap(v=F()){let b=clone(v);b.rows.forEach(r=>r.mat=clone(mat(r)));return b}
function remember(){undoStack.push(clone(F()));if(undoStack.length>35)undoStack.shift()}
function persist(){try{localStorage.setItem(storeKey,JSON.stringify(S));el('local').textContent='已自动保存在此浏览器 · 建议定期导出备份'}catch(e){el('local').textContent='浏览器未允许本地保存，请导出备份'}}
function toast(s){clearTimeout(timer);let b=el('modal').open?el('msg'):el('toast');if(!b)return;b.textContent=s;b.classList.add('on');timer=setTimeout(()=>{b.classList.remove('on');if(b.id==='msg')b.textContent=''},3200)}
function dialog(t,body,actions='',big=false){let d=el('modal');d.className=big?'big':'';d.innerHTML=`<div class="dhead between"><h2>${h(t)}</h2>${ib('x','close','','关闭')}</div><div class="dbody">${body}</div><div class="dfoot row"><span id="msg" role="status" class="error grow small"></span>${actions||btn('知道了','close','','primary')}</div>`;if(!d.open)d.showModal();d.scrollTop=0}
function closeD(){if(el('modal').open)el('modal').close()}
let yes;
function confirmD(title,text,fn,label='确认'){yes=fn;dialog(title,text,btn('取消','close')+btn(label,'yes','','primary'))}
function blankTarget(){return {id:'custom',basis:'af',name:'自定义目标',ranges:{},src:'用户设定',note:''}}
function csv(name,rows){const esc=v=>'"'+(typeof v==='string'&&/^[=+@\-\t\r]/.test(v)?"'":"")+String(v??'').replaceAll('"','""')+'"';download(name+'.csv','\ufeff'+rows.map(r=>r.map(esc).join(',')).join('\r\n'),'text/csv;charset=utf-8')}
function download(name,content,type='application/json'){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name.replace(/[\\/:*?"<>|]/g,'_');document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),15000)}
function bar(title,desc,actions=''){return `<div class="bar between"><div class="grow"><h1>${title}</h1><p class="hint">${desc}</p></div><div class="acts">${actions}</div></div>`}
const navbtn=(label,p,i='',c='')=>btn(label,'page',i,c,p);
function go(p){closeD();page=+p;proposal=null;render();window.scrollTo(0,0)}
function webNotice(){
 const simulated=r=>mat(r)?.origins?.some(g=>g.src==='教学模拟值'&&g.keys.length);
 const active=R().some(simulated)&&scopeOf(F())==='full';
 const msg=active?'当前配方含教学模拟字段。可切换至严格模式排除，或导入本地原料库。':'内置原料含教学模拟字段，单价为演示值。请核对原料来源。';
 return '<aside class="web-note"><span>'+msg+'</span><div class="acts">'+btn('数据说明','originhelp','','tiny flat')+btn('导入原料','importdb','upload','tiny')+'</div></aside>'
}
function render(){if(page===1){diagnosis=null;proposal=null}el('nav').innerHTML=mainNames.map((t,i)=>navbtn(t,i,'',i===page?'active':'')).join('');el('headact').innerHTML=ib('help','help','','使用说明')+btn('导出','export','down')+btn('保存<span class="hide-sm">配方</span>','save','save','primary');el('main').innerHTML=webNotice()+[home,optimizer,comparison,library,goals,mine][page]();if(page===0)live();if(page===3)populate();persist()}



const sums={MC:['Met','Cys'],PT:['Phe','Tyr'],EAA:EA,TAA:AA,ED:['EPA','DHA']};
function enrich(v){let a={...v};
 for(let [k,ks] of Object.entries(sums))if(ks.every(t=>finite(a[t])))a[k]=sum(ks.map(t=>a[t]));
 if(finite(a.dm))a.water=100-a.dm;
 if(['dm','cp','fat','fiber','ash'].every(k=>finite(a[k]))){let n=a.dm-a.cp-a.fat-a.fiber-a.ash;if(n>=-1e-8)a.nfe=Math.max(0,n)}
 for(let [k,x,y,z] of [['pe','cp','ge',10],['cap','ca','p',1],['de','DHA','EPA',1],['ratio','n3','n6',1]])if(finite(a[x])&&a[y]>0)a[k]=a[x]*z/a[y];return a}
function calc(b=F()){
 let rows=b.rows.filter(r=>r.x>1e-9),total=sum(rows.map(r=>r.x)),price=total?sum(rows.map(r=>r.p*r.x))/total:null,a={},missing={};
 let ve=rows.map(r=>effective(r,b));for(let k of raw){let q=rows.filter((r,i)=>!finite(ve[i][k]));if(total&&!q.length)a[k]=sum(rows.map((r,i)=>r.x*ve[i][k]))/total;else missing[k]=q.map(r=>mat(r).name)}
 let af=enrich(a),dm={};if(a.dm>0){for(let k in a)dm[k]=a[k]*100/a.dm;dm=enrich(dm);delete dm.water}
 return {af,dm,total,price,missing,valid:Math.abs(total-100)<1e-6}
}
const rangeText=(r,d=4)=>!r?.some(finite)?'未设':r[0]==null?'≤ '+fmt(r[1],d):r[1]==null?'≥ '+fmt(r[0],d):r[0]===r[1]?fmt(r[0],d):fmt(r[0],d)+'–'+fmt(r[1],d);
const rating=(x,r)=>!r?.some(finite)?'未设':!finite(x)?'缺数据':r[0]!=null&&x<r[0]-1e-6?'偏低':r[1]!=null&&x>r[1]+1e-6?'偏高':'符合',chipStatus=s=>`<span class="chip ${s==='符合'?'':['缺数据','未设'].includes(s)?'neutral':'warn'}">${s}</span>`;
function score(c,t){let keys=Object.keys(t.ranges).filter(k=>t.ranges[k].some(finite)),a=keys.map(k=>rating(c[t.basis][k],t.ranges[k]));return{n:keys.length,ok:a.filter(t=>t==='符合').length,un:a.filter(t=>t==='缺数据').length}}
function miss(c,k,basis){let ks=sums[k]||({pe:['cp','ge'],cap:['ca','p'],de:['DHA','EPA'],ratio:['n3','n6'],nfe:['dm','cp','fat','ash','fiber'],water:['dm']}[k])||[k];let miss=[...new Set([...ks,...(basis==='dm'?['dm']:[])].flatMap(l=>c.missing[l]||[]))];return miss.length?'缺少数据的原料包括 '+miss.join('、'):'缺少有效分母或数据不足，差减值为负时不显示'}
function aaRef(){const ref=EA.map(k=>S.ref[k]);let t=sum(ref);return ref.every(x=>x>0)?Object.fromEntries(EA.map((k,j)=>[k,ref[j]/t])):null}
function ranking(a,withBio=true){if(withBio&&sampleOf(F().target)){
 let z=compareAA(F().target,a);return z.low?z.rows.map(r=>[r.k,r.actual,r.goal,r.ratio]).sort((x,y)=>x[3]-y[3]):[]}
 let ref=aaRef();return !ref||!(a.EAA>0)?[]:EA.map(k=>[k,100*a[k]/a.EAA,100*ref[k],100*a[k]/a.EAA/ref[k]]).sort((x,y)=>x[3]-y[3])}
function boundsIssue(){return R().filter(r=>r.x<r.lo-1e-6||r.x>r.hi+1e-6)}
function balance(){let z=R().find(r=>r.id===F().balance);if(z&&!z.lock){z.x=Math.max(0,+(100-sum(R().filter(r=>r!==z).map(r=>r.x))).toFixed(10))}else F().balance=''}
function norm(){let v=R().filter(r=>!r.lock),rem=100-sum(R().filter(r=>r.lock).map(r=>r.x)),den=sum(v.map(r=>r.x));if(rem<0||!v.length||(!den&&v.length!==1))return toast('请检查锁定比例，并给可调原料填写非零比例');remember();for(let r of v)r.x=den?rem*r.x/den:rem;balance();render()}


function geEstimate(v){if(finite(v.ge))return v.ge;let n=enrich(v).nfe;if(!finite(n)||v.dm<=0)return;return (23.6*v.cp+39.5*v.fat+17.2*n)/100}


const scopes=[['full','综合补全 · 含估算与模拟'],['ref','仅原表与同类参考'],['strict','严格 · 原表与手填']];
const scopeOf=b=>b.scope||'full',scopeLabel=b=>scopes.find(([i])=>i===scopeOf(b))[1];
const typeName={same:'同表补录',ref:'同类参考',est:'估算',usr:'手动录入',base:'原始资料'};
function allowOrigin(t,b){return !((t==='ref'&&scopeOf(b)==='strict')||(t==='est'&&scopeOf(b)!=='full'))}
function sourceV(a,b){
 let v={...a.v};
 for(let g of a.origins||[])if(!allowOrigin(g.kind,b))for(let k of g.keys)delete v[k];
 return v
}
function effective(r,b){
 let v=sourceV(mat(r),b);
 if(b.est&&scopeOf(b)==='full'&&!finite(v.ge)){let y=geEstimate(v);if(finite(y))v.ge=y}
 return v
}
const hasComputedGE=(r,b)=>!finite(sourceV(mat(r),b).ge)&&finite(effective(r,b).ge);
function estimateNames(b){return b.rows.filter(r=>r.x>1e-9&&(hasComputedGE(r,b)||(mat(r).origins||[]).some(g=>g.kind==='est'&&allowOrigin(g.kind,b)&&g.keys.includes('ge')))).map(r=>mat(r).name)}
const chipKind=k=>pill(typeName[k]||'资料',k==='est'?'warn':k==='ref'?'blue':k==='usr'?'violet':k==='base'?'neutral':'');
function originOf(a,k){return a.origins?.find(g=>g.keys.includes(k))?.kind||'base'}
function originInfo(a,b=F()){
 let origins=(a.origins||[]).filter(g=>g.keys.length),active=sourceV(a,b),missing=raw.filter(k=>!finite(a.v[k]));
 return `<div class="sourcecard"><div class="between"><h4>成分依据</h4><small>当前启用 ${Object.keys(active).length} / ${raw.length} 项</small></div><p class="hint">标为教学模拟的字段仅供演示。手动修改后的数值单独标记。${missing.length?'未收录 '+missing.map(k=>N[k]).join('、')+'。':''}</p>
 ${origins.map(g=>`<div class="originline">${chipKind(g.kind)} <b>${g.keys.map(k=>N[k]).join('、')}</b>${!allowOrigin(g.kind,b)?pill('未启用','neutral'):''}<span class="sub">${link(g)}　${h(g.note)}</span></div>`).join('')}</div>`
}
function markManual(a,old,dirty=[]){
 const changed=raw.filter(k=>!old||dirty.includes(k)||(!finite(old.v[k])!==!finite(a.v[k]))||finite(old.v[k])&&Math.abs(a.v[k]-old.v[k])>1e-8);
 const user=changed.filter(k=>finite(a.v[k]));
 a.origins=(old?.origins||[]).map(g=>({...g,keys:g.keys.filter(k=>!changed.includes(k))})).filter(g=>g.keys.length);
 if(user.length)a.origins.push({kind:'usr',src:a.userSource||'用户录入',url:'',note:'原物质基础',keys:user})
}
function scopeControl(b){
 let x=scopeOf(b),text=x==='strict'?'仅使用原始资料、同表补录及手动值。跨来源数据不参与计算。':x==='ref'?'可用同类原料的参考值。跨规格折算与外推仍排除。':'含估算与教学模拟字段。使用个人数据时请核对各项来源。';
 return `<div class="scopeline"><div class="between"><label for="scope" class="strong">数据范围</label>${pick('scope',scopes,x,'数据范围')}</div><p class="hint">${text}</p></div>`
}
function geControl(b){
 let nm=estimateNames(b);
 return `<div class="stack">${scopeControl(b)}${scopeOf(b)==='full'?`<div class="hint">${check('est','总能仍缺失时，按组成估算',!!b.est)}${nm.length?`<span class="sub">总能含估算　${h(nm.join('、'))}</span>`:''}</div>`:''}</div>`
}
function targetFields(b){return [...new Set([...bodyKeys(b.target),...Object.entries(b.target.ranges).filter(([,v])=>v.some(finite)).flatMap(([k])=>sums[k]||[k]),...(b.target.basis==='dm'?['dm']:[])])]}
function supportRows(b,keys=targetFields(b),all=false){
 let lines=[];
 for(let [i,r] of b.rows.entries()){
  if(!all&&r.x<=1e-9)continue;
  let m=mat(r),v=effective(r,b);
  for(let kind of ['ref','est','usr','unknown']){
   let ks=keys.filter(k=>(!finite(v[k])?'unknown':k==='ge'&&hasComputedGE(r,b)?'est':originOf(m,k))===kind);
   if(ks.length)lines.push({i,kind,name:m.name,keys:ks,values:ks.map(k=>N[k]+(finite(v[k])?' '+fmt(v[k],5)+u(k):'')).join('、')})
  }
 }
 return lines
}
function dataSummary(b,keys=targetFields(b),all=false){
 const notes=supportRows(b,keys,all);
 if(!notes.length)return '';
 const missing=notes.filter(o=>o.kind==='unknown').length,aug=notes.filter(o=>['ref','est'].includes(o.kind)),manual=notes.filter(o=>o.kind==='usr');
 return `<details class="datareview" ${missing&&all?'open':''}><summary>${[missing?missing+' 种原料缺项':'',aug.length?new Set(aug.map(o=>o.i)).size+' 种原料用到参考或估算值':'',manual.length?'含手填值':''].filter(Boolean).join(' · ')}　<span class="small">核对成分</span></summary>
 <div class="hint">按原料自身的原物质组成列出，仅针对本次指标。</div>
 ${notes.map(o=>`<div class="originline">${o.kind==='unknown'?pill('缺数据','bad'):chipKind(o.kind)} <b>${h(o.name)}</b> <span class="hint">${h(o.values)}</span></div>`).join('')}</details>`
}
function scopeCoverage(){
 let mats=db(),current=mats.map(a=>sourceV(a,F())),enough=(ks,values)=>values.filter(v=>ks.every(k=>finite(v[k]))).length;
 return `<div class="card pad below"><div class="between"><h3>原料成分覆盖</h3><div class="acts">数据范围 ${pick('scope',scopes,scopeOf(F()),'数据范围') }${btn('查看数据来源','originhelp','info','tiny')}</div></div><div class="coverage top">${[['常规 11 项',CORE],['10 种必需氨基酸',EA],['全部 18 种氨基酸',AA],['EPA 与 DHA',['EPA','DHA']],['全部 40 项',raw]].map(([label,ks])=>`<div><span class="small">${label}</span><strong>${enough(ks,current)} <small>/ ${mats.length}</small></strong></div>`).join('')}</div><p class="sub">按当前范围统计资料齐全的记录数，不含临时总能推算。数据范围与当前配方联动，存档保留各自设置。</p></div>`
}
function originHelp(){
 const stats=db().flatMap(a=>[a,...(a.origins||[])]);
 dialog('数据范围与补充方法',`<div class="help">
 <h3>官网原料库</h3><p>内置 16 条，含 9 条文献原料和 7 条教学模拟原料。部分文献原料的缺项另用教学假设演示。价格均为演示值。切换至严格模式可排除所有标注的模拟值与估算值。</p>
<h3>原料来源</h3><p>鱼粉、豆粕、玉米蛋白粉和黄玉米粉的 9 个基础字段选自 <a href="https://doi.org/10.1007/s11250-023-03690-5" target="_blank" rel="noopener noreferrer">Youssef 等（2023）表 1</a>，按原物质重排，计算器另行估算总能。原文采用 <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>。另有鸡肉粉、家禽副产物粉、血浆和血球蛋白粉的文献样品，逐项出处见各原料。</p>
<h3>在本机迁移数据</h3><p>官网未内置离线版完整的 128 条原料。选择“导入原料”，可载入离线版导出的原料库 JSON，或直接读取原始 V3 网页中的内置原料。若在离线版修改过原料，优先使用导出的原料库 JSON。最后在“我的配方”恢复个人备份。导入文件只在本机读取。</p><h3>选择合适的数据范围</h3><p>严格模式只使用原记录、同一资料补录的字段与手填值。同类参考模式增加同种原料不同来源的组成值。综合补全模式启用估算值和注明的教学模拟值。录入自己的检测结果将优先采用。切换模式不会删除数据。</p>
 <h3>新增数据如何查证</h3><p>点击原料名可按字段查看补充来源、折算方法和适用限制。原始资料可能是标准表、平均值或单批文献值，不能一概视为该批实测。不同来源的值合用时，水分、粗蛋白、灰分等未必能严格闭合。没有可信参考的字段留空，未检出不直接当成零。</p>
 <h3>本版资料目录</h3><p>可在“导出”中下载原料库 CSV，查看数值和每条记录的补充依据。</p>
 <div class="sep">${[...new Map(stats.filter(g=>g.url).map(g=>[g.url,g])).values()].map(g=>`<p class="hint">${link(g)}</p>`).join('')}</div></div>`,'',true)
}
function originText(a){return (a.origins||[]).map(g=>typeName[g.kind]+' · '+g.keys.map(k=>N[k]).join('、')+' ｜ '+g.src+' '+(g.url||'')+' '+g.note).join(' / ')}
function requiredKeys(m){return [...new Set([...(m?.required||[])].flatMap(k=>sums[k]||[k]))]}
function dataQuality(b){let notes=supportRows(b);return notes.some(o=>o.kind==='unknown')?'含缺项':notes.some(o=>o.kind==='est')?'含估算':notes.some(o=>o.kind==='ref')?'含参考值':'原表或手填'}
function migrateMaterial(a){
 const built=BASE.find(m=>m.id===a.id);if(!built||built.origins?.some(g=>g.src.includes('教学模拟')))return;
 let original=clone(built);for(let g of built.origins||[])for(let k of g.keys)if(!(built.id==='cn70'&&AA.includes(k)))delete original.v[k];
 original.origins=(built.origins||[]).filter(g=>g.keys.some(k=>finite(original.v[k])));
 const prior=clone(a);markManual(prior,original);a.origins=prior.origins;
 for(let g of built.origins||[]){let keys=g.keys.filter(k=>!finite(a.v[k])&&!finite(original.v[k]));if(keys.length){a.origins.push({...g,keys});for(let k of keys)a.v[k]=built.v[k]}}
}



// Body composition is compared over the same set on both sides. No missing value is imputed.
const speciesOf=t=>t?.bio&&BIOGROUPS.find(g=>g.samples.some(s=>s.id===t.bio)),sampleOf=t=>speciesOf(t)?.samples.find(s=>s.id===t.bio);
const bodyEnabled=()=>hard&&!!sampleOf(F().target);
const criteria=[['distance','尽量接近整体氨基酸组成'],['floor','提高最低的氨基酸相对比值']];
function bodyPreset(g){
 const s=g.samples[0];
 return {id:'zoo_'+g.id,name:g.name+' · 体氨基酸组成',basis:'af',bio:s.id,aaSet:'ea',metric:'distance',ranges:{},src:s.src,url:s.url,note:s.note}
}
const BIOPRESETS=BIOGROUPS.map(bodyPreset);
function setBodyField(id,value){
 const t=F().target,g=speciesOf(t);if(!g)return;
 remember();
 if(id==='bioSample'){
  let p=g.samples.find(o=>o.id===value);if(!p)return;
  Object.assign(t,{bio:p.id,src:p.src,url:p.url,note:p.note})
 }else if(id==='aaSet')t.aaSet=value;else t.metric=value;
 if(!t.id.startsWith('zoo_')&&t.id!=='custom'){t.id='custom';t.name=t.name+' · 自定'}
 clearResult();render()
}
function bodyKeys(t){
 const s=sampleOf(t);if(!s)return [];
 return (t.aaSet==='all'?AA:EA).filter(k=>s.v[k]>0&&(t.aaSet!=='nine'||k!=='Trp'))
}
function bodyRef(t){
 const s=sampleOf(t);if(!s)return null;
 let keys=bodyKeys(t),data=s.reps||[s.v],result={};
 for(let v of data){
  let total=sum(keys.map(k=>v[k]));
  for(let k of keys)result[k]=(result[k]||0)+v[k]/total/data.length
 }
 return result
}
function compareAA(t,a){
 let ref=bodyRef(t);if(!ref)return null;
 const keys=Object.keys(ref),missing=keys.filter(k=>!finite(a[k])),total=missing.length?null:sum(keys.map(k=>a[k]));
 let rows=keys.map(k=>{
  const goal=ref[k]*100,actual=total>0?a[k]/total*100:null;
  return {k,goal,actual,gap:actual==null?null:actual-goal,ratio:actual==null?null:actual/goal*100}
 });
 const overlap=total>0?Math.max(0,100-sum(rows.map(r=>Math.abs(r.gap)))/2):null;
 const low=total>0?rows.slice().sort((a,b)=>a.ratio-b.ratio)[0]:null;
 return {keys,rows,total,missing,overlap,low}
}
function bodyMode(t){
 return form('求解方式',pick('mode',criteria,t.metric,'氨基酸组成优化方式'))
}
const bodyHelp=t=>t.metric==='floor'?'优先提高所有单项中最低的“配方占比 ÷ 参照占比”。':'优先减小各项占比与虫体参照之间的绝对差之和。';
function bioControls(t,full=false){
 const s=sampleOf(t),g=speciesOf(t),n=bodyKeys(t).length,ns=EA.filter(k=>s.v[k]>0).length;
 const sets=[['ea','常用 '+ns+' 项'],...(ns===10?[['nine','跨物种共同 9 项']]:[]),['all','扩展至 '+Object.keys(s.v).length+' 项']];
 return `<div class="bioSet stack">
 <div class="between"><i>${h(g.latin)}</i>${pill('体组成参考 · '+n+' 项','blue')}</div>
 <div class="bioSelect">${form('发育阶段或样品',g.samples.length>1?pick('bioSample',g.samples.map(s=>[s.id,s.label]),s.id,'发育阶段或样品'):`<span class="bioSingle">${h(s.label)}</span>`)}${form('比较范围',pick('aaSet',sets,t.aaSet,'比较范围'))}</div>
 ${full?bodyMode(t):''}
 <p class="hint">${bodyHelp(t)}${ns===9?'色氨酸未定量，按同组项目重新计算占比。':''}体组成用于比较比例，实际需要量须另行验证。</p>
 <div class="between"><div class="acts">${btn('原始数据与出处','biodata','file','tiny') }${btn('四种对照','bioall','chart','tiny')}</div>${full?'':navbtn('设置额外限量',4,'arrow','tiny flat')}</div>
 </div>`
}
function compareTable(t,c,mini=false){
 let {rows,total,overlap,low,missing}=compareAA(t,c.af),s=sampleOf(t);
 let cap=total>0?`<div class="biosummary"><div><small>组成相似度</small><b>${f(overlap,2)}%</b></div><div><small>相对值最低</small><b>${low.ratio>99.9999?'各项一致':N[low.k]+' '+f(low.ratio,1)+'%'}</b></div><div><small>${rows.length} 项总量 · 原物质</small><b>${fmt(total*10,3)} g/kg</b></div></div>`:
 note(missing.length?'当前配方缺少'+missing.map(k=>N[k]).join('、')+'数据，暂时仅显示参照值。':'所选氨基酸总量为零，无法计算配方占比。','warn');
 let html=rows.map(r=>{
  let {k,actual,goal,gap,ratio}=r,cl=gap<-.00001?'gold':gap>.00001?'good':'muted';
  return tr([N[k]+(mini?'':' <small>'+k+'</small>'),f(goal,2),f(actual,2),
  `<span class="${cl}">${gap>.005?'+':''}${gap!=null&&Math.abs(gap)<.005?'0.00':f(gap,2)}</span>`,
  `<b class="${cl}">${f(ratio,1)}</b>`])
 }).join('');
 return `<div class="bioCompare"><div class="between"><b>${h(speciesOf(t).name)} · ${h(s.label)}</b>${pill(rows.length+' 项','neutral')}</div>
 ${cap}
 ${table(['氨基酸','参照 %','配方 %','差值¹','相对值 %'],html,'aatable')}
 <p class="sub">¹ 差值为配方占比减去参照占比，单位为百分点。相对值为两者之比。两列占比均以同一组 ${rows.length} 项的合计为分母。</p>
 <details class="bioNotes"><summary>如何解读相似度</summary><p class="hint">相似度等于 100% 减去各项占比绝对差总和的一半。相对值低于 100% 只说明该项占比低于参照。相似度不反映需要量满足程度、消化率或实际摄食。比例相同的两种配方，氨基酸总量可能不同。${s.reps?'本参照先对各试验组分别计算占比，再求等权均值。':''}</p></details>
 <div class="sub">${link(s)}${s.id.startsWith('pa')?'　原表未注明质量或摩尔基准，仅作探索性比较。':''}</div></div>`
}
function bioOverview(){
 const t=F().target,s=sampleOf(t),g=speciesOf(t),ref=bodyRef(t);
 let entries=AA.filter(k=>s.v[k]>0);
 const sourceRow=`<div class="hint">${link(s)} ${s.table?link({src:'原表图',url:s.table}):''} ${s.doi?link({src:'DOI',url:'https://doi.org/'+s.doi}):''}</div>`;
 let more=s.reps?`<details class="datareview"><summary>8 组样品原始值</summary>${table(['组别',...entries],s.reps.map((o,i)=>tr([h(s.labels[i]),...entries.map(k=>fmt(o[k]))])).join(''))}</details>`:'';
 dialog(g.name+' · '+s.label,`<div class="stack"><div class="between"><i>${h(g.latin)}</i>${pill('原表单位 · '+s.unit,'neutral')}</div>
 ${sourceRow}<p class="hint">${h(s.note)}</p>
 ${table(['氨基酸',s.reps?'原均值':'原表值',...(s.sd?['标准差']:[]),'参照占比 %'],entries.map(k=>tr([titleK(k),fmt(s.v[k],5),...(s.sd?[fmt(s.sd[k],4)]:[]),ref[k]?'<b class="good">'+f(ref[k]*100,4)+'</b>':'未选'])).join(''),'aatable')}
 ${s.id.startsWith('pa')?note('组氨酸在原表中的相对丰度为 '+fmt(s.v.His)+'%。缩小到当前 '+Object.keys(ref).length+' 项后，分母变为 '+fmt(sum(Object.keys(ref).map(k=>s.v[k])))+'，所以组氨酸占比为 '+f(ref.His*100,2)+'%。这一占比仅用于比较组成。'):''}
 <p class="hint">仅将已选的 ${Object.keys(ref).length} 项换算为合计 100% 的组成。未配对的组分、未报告值和痕量未定量项均不按 0 处理。${s.sd?'标准差沿用原表单位。':''}</p>
 ${more}</div>`,btn('导出参照表','biocsv','down')+btn('关闭','close','','primary'),true)
}
function commonView(){
 let t=F().target,refs=BIOGROUPS.map(g=>({...((speciesOf(t)===g)?t:bodyPreset(g)),aaSet:'nine'})),ks=bodyKeys(refs[0]);
 dialog('四种浮游动物 · 共同 9 项',`<div class="stack"><p class="hint">每种动物分别按这 9 项之和换算为 100%。当前物种沿用选中的样品，其余物种展示各自默认样品。各研究的前处理和取样条件不同，结果用于横向比较。</p>
 ${table(['氨基酸',...BIOGROUPS.map(g=>g.name)],ks.map(k=>tr([N[k],...refs.map(v=>f(bodyRef(v)[k]*100,3)+'%')])).join(''),'aatable')}
 ${refs.map(v=>`<div class="hint"><b>${speciesOf(v).name} · ${sampleOf(v).label}</b>　${link(sampleOf(v))}</div>`).join('')}
 ${note('安氏伪镖水蚤采用蛋白结合态相对组成，原表未注明质量或摩尔基准。其余物种以全虫或所选蛋白组分作参照。不能据此判断各物种饲料需求量。','warn')}</div>`,btn('导出全部样品','biocsv','down')+btn('关闭','close','','primary'),true)
}
function bioRows(t,c){
 let s=sampleOf(t);if(!s)return [];
 let z=compareAA(t,c.af);
 return [[],['体氨基酸组成参考',speciesOf(t).name,speciesOf(t).latin,s.label,z.keys.length+' 项',s.src,s.url],['原表单位',s.unit,s.note],['比较方法',criteria.find(o=>o[0]===t.metric)[1],'相似度 %',z.overlap,'所选项合计 g/kg 原物质',finite(z.total)?z.total*10:null],['氨基酸','原表值或各组算术均值','参照占比 %','配方占比 %','差值（百分点）','相对值 %','配方 g/kg 原物质'],...z.rows.map(r=>[titleK(r.k),s.v[r.k],r.goal,r.actual,r.gap,r.ratio,finite(c.af[r.k])?c.af[r.k]*10:null]),['仅供组成比较，不代表实际需求量或达标率。']]
}
function exportBio(){
 let rows=[['物种','学名','样品','原表单位','氨基酸','原值或原均值','标准差（如有）','常用组项数','常用组占比 %','跨物种 9 项占比 %','扩展组占比 %','出处','链接','备注']];
 for(let g of BIOGROUPS)for(let p of g.samples){
  let [ea,nine,all]=['ea','nine','all'].map(aaSet=>bodyRef({bio:p.id,aaSet}));
  for(let k of AA)if(p.v[k]>0)rows.push([g.name,g.latin,p.label,p.unit,titleK(k),p.v[k],p.sd?.[k],Object.keys(ea).length,...[ea,nine,all].map(v=>v[k]?v[k]*100:null),p.src,p.url,p.note]);
  if(p.reps)rows.push([],['原始分组',...AA.map(titleK)],...p.reps.map((r,i)=>[p.labels[i],...AA.map(k=>r[k])]))
 }
 csv('四种浮游动物_体氨基酸组成参照',rows)
}


function profileGoals(t,available){
 let s=sampleOf(t);
 return bar('营养目标','先选虫体参照并核对相对组成。如需控制粗蛋白、氨基酸绝对含量或成本，可另设上下限。',btn('新建目标','cleargoal','plus')+btn('另存目标','savegoal','save','primary'))+
 `<div class="layout bioLayout"><section class="card pad stack">
 <div class="between"><h2>体氨基酸组成</h2>${targetPicker()}</div>
 ${bioControls(t,true)}
 <div class="sourcecard"><div class="between"><h4>样品与测定</h4>${pill('原表 · '+s.unit,'neutral')}</div><p class="hint">${h(s.note)}</p><div class="small">${link(s)}</div></div>
 <div class="between sep"><h3>额外营养限制</h3>${segment(bases,t.basis,'tbasis')}</div>
 ${Object.keys(t.ranges).length?goalGrid():'<p class="hint">未设上下限。此时只优化相对组成，请根据试验目的决定是否增加粗蛋白、总能等约束。</p>'}
 <div class="between">${available.length?`<div class="acts">${pick('newGoalKey',available.map(k=>[k,titleK(k)]))}${btn('添加指标','addgoal','plus','tiny')}</div>`:''}${btn('用于自动配方','usebio','arrow','primary')}</div>
 </section><section class="card pad stack"><div class="between"><h2>当前配方与参照</h2>${btn('导出参照表','biocsv','down','tiny')}</div>${compareTable(t,calc())}</section></div>`
}
function bioOptimizer(t){
 let extra=Object.entries(t.ranges).filter(([,r])=>r.some(finite)).map(([k,r])=>N[k]+' '+rangeText(r)+u(k)).join('　');
 return `<div class="between">${check('hard','应用营养目标',true)}${navbtn('编辑目标',4,'sliders','tiny')}</div>
 <div>${targetPicker()}</div>${bodyMode(t)}${bioControls(t)}
 <p class="hint">${extra?basisName(t.basis)+'限制　'+extra:'尚未设绝对含量限制。可在“编辑目标”中增加粗蛋白或其他指标。'}</p>`
}
function bioResult(b,checks,extra=[]){
 let t=b.target;
 return `<div class="two layout2"><div>${ratioTable(b)}${checks.length||extra.length?verifyTable(checks,extra):note('已按所选氨基酸比较相对组成。没有设定绝对含量目标，请核对粗蛋白和氨基酸总量。')}
 <div class="top hint">${bodyHelp(t)}同样接近时，优先保留所选氨基酸合计含量较高的配方。</div><div class="acts top">${btn('原始数据与出处','biodata','file','tiny') }${btn('四种对照','bioall','chart','tiny')}</div></div><div>${compareTable(t,calc(b))}</div></div>`
}
// Minimise the L1 distance of two compositions, or maximise the minimum share ratio.
function solveBody(m,cons){
 const {profile,ref,bodyTotal,bodyMetric}=m;
 const more=bodyTotal.map(x=>-x);
 if(bodyMetric==='floor'){
  // One variable for the smallest supplied AA amount / reference share.
  // Maximise that amount divided by total selected amino acids.
  const size=m.lo.length+1;
  const extended={...m,lo:m.lo.concat(0),hi:m.hi.concat(1+100*Math.max(...bodyTotal))};
  const rows=cons.map(r=>({...r,a:lenVec(r.a,size)})),den=lenVec(bodyTotal,size);
  for(const k of profile){
   let a=lenVec(m.a(k),size);a[size-1]=-ref[k];
   rows.push({a,lo:0,label:N[k]+'相对占比'})
  }
  const obj=vec(size);obj[size-1]=-1;
  const q=fractionMin(extended,rows,obj,den);
  if(!q.ok)return q;
  const x=q.x,total=dotp(bodyTotal,x);
  let achieved=Math.min(...profile.map(k=>dotp(m.a(k),x)/ref[k]/total));
  const best=solveBox(m,more,cons.concat(profile.map(k=>({a:subvec(m.a(k),bodyTotal,Math.max(0,achieved-2e-9)*ref[k]),lo:0,label:N[k]+'相对占比'}))));
  return best.ok?best:q
 }
 let terms=profile.flatMap(k=>{let d=subvec(m.a(k),bodyTotal,ref[k]);return [1,-1].map(s=>({a:d.map(x=>s*x),hi:0,scale:1,label:N[k]+'占比差'}))});
 let level=soften(m,cons,terms,bodyTotal);
 if(!level){let x=solveBox(m,more,cons);return x.ok?{ok:false,reason:'当前数据无法稳定求解氨基酸比例，请检查用量与总含量。'}:x}
 let best=solveBox(level.m,more,level.cons);
 return best.ok?best:level.q
}



const dot=i=>`<span class="dot" style="background:${palette[i%palette.length]}"></span>`;
function home(){let b=F(),balanceChoices=[['','手动调整'],...R().filter(r=>!r.lock).map(r=>[r.id,mat(r).name])];return `
<div class="bar between"><div class="row title"><h1>${h(b.name)}</h1>${ib('edit','rename','','修改配方名称')}${b.example?pill('教学示例','neutral'):''}${ib('plus','new','','新建空白配方') }</div>
<div class="acts"><div class="row batch"><span class="muted">配制量</span>${number('batch',S.batch,1e9,'配制量')}${pick('measure',[['g','g'],['kg','kg'],['t','t']],S.measure,'配制单位')}</div>${segment(bases,S.basis,'basis')}</div></div>
<div id="metrics" class="metrics"></div>
<div class="layout"><section class="card"><div class="between panelhead"><div class="row"><h2>配方组成</h2>${pill(R().length+' 种原料','neutral')}</div><div class="acts">${ib('undo','undo','','撤销上次配方更改') }${btn('归一至 100%','norm','','tiny')}${btn('添加原料','add','plus','primary tiny')}</div></div>
<div id="strip" class="strip"></div>
${R().length?mixTable():`<div class="empty">选择原料开始设计配方${btn('从原料库选择','add','plus','primary')}</div>`}
<div class="cardfoot between"><div class="field"><span class="muted">自动补足</span>${pick('balance',balanceChoices,b.balance,'自动补足到 100% 的原料')}</div><div class="acts">${btn('按重量录入','weights','','tiny')}${btn('称量单','weigh','file','tiny')}${navbtn('自动配方',1,'sliders','tiny soft')}</div></div>
<div class="inner hint" id="mixnote"></div><div class="inner" id="gebox"></div></section>
<section class="card"><div class="panelhead between"><div class="row"><h2>营养分析</h2><span id="goalcount"></span></div>${navbtn('编辑目标',4,'sliders','flat tiny')}</div><div class="row targetrow">${targetPicker()}</div>
${segment(['目标核对','常规成分','氨基酸','脂肪酸'].map((t,i)=>[i,t]),tab,'tab','tabs')}<div id="nut"></div></section></div>
<section class="card top"><div class="panelhead between"><h2>原料贡献与成本分析</h2><div class="acts">${pick('contrib',keyset.filter(k=>!['pe','cap','de','ratio'].includes(k)).map(k=>[k,N[k]]),contrib)}${btn('价格敏感性','sensitivity','chart','tiny')}</div></div><div id="cost"></div></section>
<div class="top">${note('单价可修改。模拟字段与估算值可切换至严格模式排除，未测项目留空。'+btn('计算口径与数据说明','help','','tiny flat'))}</div>`}
let contrib='cp';
function mixTable(){return `<div class="scroll"><table class="mix"><thead><tr><th>原料名称</th><th>比例 %</th><th>元/kg</th><th id="unithead">称量</th><th class="widecol">金额 / 元</th><th class="actions">操作</th></tr></thead><tbody>${R().map((r,i)=>`<tr><td>${btn(dot(i)+h(mat(r).name),'rowmat','','mat',i,'查看原料成分和来源')}</td><td>${number('x'+i,fmt(r.x,6),100,mat(r).name+'比例',`class="num ${r.lock?'locked':r.id===F().balance?'auto':''}" ${r.lock||r.id===F().balance?'readonly':''}`)}</td><td>${number('p'+i,fmt(r.p,6),1e6,mat(r).name+'单价','class="num price"')}</td><td id="wt${i}"></td><td class="widecol" id="amt${i}"></td><td><div class="mini">${ib(r.lock?'lock':'unlock','lock',i,r.lock?'解锁比例':'锁定比例',r.lock?'locked':'') }${ib('x','remove',i,'移除原料')}</div></td></tr>`).join('')}</tbody><tfoot id="mixfoot"></tfoot></table></div>`}
function metrics(c){let v=c[S.basis],t=F().target;
 const metric=(key,label,n,un,desc,bg='',color='')=>`<div class="metric ${key==='cost'?'dark':''}"><div class="klabel">${label}<span class="sym" style="--bg:${bg};--c:${color}">${icon(key,19)}</span></div><div class="knum">${n}<small>${un}</small></div><div class="sub">${desc}</div></div>`;
 return metric('sum','配方合计',f(c.total),'%',c.valid?'<span class="good">'+icon('check',14)+' 比例已配平</span>':'<span class="error">'+(c.total<100?'还差 ':'超出 ')+fmt(Math.abs(100-c.total),6)+'%</span>','#e3f4eb','#108263')+
 [['cp','#e6f1fc','#3875ac'],['fat','#fff2d9','#b97913'],['ge','#f0ebfb','#7b60ad']].map(([k,bg,color])=>{let g=t.ranges[k],st=rating(c[t.basis][k],g);return metric(k,N[k]+(k==='ge'&&estimateNames(F()).length?' · 含估算':''),f(v[k]),u(k),!finite(v[k])?'数据不全，未估算':g?`<span class="${st==='符合'?'good':'gold'}">${t.basis===S.basis?'目标':basisName(t.basis)+'目标'} ${rangeText(g)}${u(k)==='%'?'%':''}</span>`:basisName(S.basis)+'基础',bg,color)}).join('')+
 metric('cost','原料成本 <small>单价可改</small>',finite(c.price)?'¥ '+money(c.price):'—','/ kg',c.total?'本批合计 ¥ '+money(c.price*kg()*c.total/100):'尚未添加原料')}
function live(){let c=calc(),tot=c.total,t=F().target,s=score(c,t);
 el('gebox').innerHTML=geControl(F())+dataSummary(F());el('metrics').innerHTML=metrics(c);el('strip').innerHTML=R().map((r,i)=>r.x>0?`<div title="${h(mat(r).name)} ${fmt(r.x)}%" style="width:${100*r.x/Math.max(tot,100)}%;background:${palette[i%palette.length]}"></div>`:'').join('');
 if(el('mixfoot')){el('unithead').textContent='称量 / '+S.measure;R().forEach((r,i)=>{let a=S.batch*r.x/100;el('wt'+i).textContent=fmt(a,6);el('amt'+i).textContent=money(kg()*r.x*r.p/100);if(F().balance===r.id)el('x'+i).value=fmt(r.x,6)});el('mixfoot').innerHTML=`<tr><td>合计</td><td class="${c.valid?'good':'error'}">${f(tot)}%</td><td>—</td><td>${fmt(S.batch*tot/100,6)}</td><td class="widecol">${money(kg()*(c.price||0)*tot/100)}</td><td></td></tr>`}
 let m=boundsIssue();el('mixnote').innerHTML=(!c.valid?`<div class="error">比例尚未配平。营养和每千克成本按已填比例折算，称量按输入比例计算。</div>`:'')+(m.length?`<div class="gold">超出自动配方限制的原料有 ${h(m.map(r=>mat(r).name).join('、'))}</div>`:'')+(R().some(r=>r.mat)?'使用存档成分。'+btn('同步原料库成分','unpin','','tiny flat'):'点击原料名查看成分。锁定可固定该行比例，单价仅作用于当前配方。');
 el('goalcount').innerHTML=sampleOf(t)?pill(bodyKeys(t).length+' 项组成参考','blue'):s.n?pill(s.ok+' / '+s.n+' 符合',s.ok===s.n?'':'neutral'):'';el('nut').innerHTML=nutrients(c,t);el('cost').innerHTML=costTable(c);persist()}
function nutrients(c,t){let a=c[S.basis];if(!c.total)return '<div class="empty">填写比例后在这里查看营养组成</div>';
 if(tab===0){
 let panel=sampleOf(t)?'<div class="inner bioHome">'+compareTable(t,c,true)+'<div class="acts top">'+btn('样品与出处','biodata','file','tiny')+navbtn('切换样品与范围',4,'sliders','tiny')+'</div></div>':'';
 let rows=Object.entries(t.ranges).filter(([,r])=>r.some(finite)),msg=[];
 if(!rows.length)return panel||'<div class="empty">暂未设置营养目标'+navbtn('添加目标',4,'plus')+'</div>';
 let body=rows.map(([k,r])=>{let v=c[t.basis][k],s=rating(v,r),ok=s==='符合',max=Math.max(r[1]||0,r[0]||0,v||0,1e-6)*1.16;
 if(!ok)msg.push(s==='缺数据'?N[k]+'未算出，'+miss(c,k,t.basis):N[k]+(s==='偏低'?'距下限还差 ':'高于上限 ')+fmt(Math.abs(v-(s==='偏低'?r[0]:r[1])),5)+(k==='ge'?' MJ/kg':' 个百分点'));
 let track=finite(v)?`<div class="track" title="竖线表示目标边界"><div class="fill" style="width:${100*v/max}%;background:${ok?'#25a17c':'#e1a03a'}"></div>${[...new Set(r.filter(finite))].map(n=>`<i class="tick" style="left:${100*n/max}%"></i>`).join('')}</div>`:'—';
 return `<tr><td>${N[k]}${k==='ge'?'<small> MJ/kg</small>':''}</td><td class="strong" title="${fmt(v,7)}">${f(v,k==='ge'||v>=10?2:3)}</td><td class="barcell">${track}</td><td class="muted">${rangeText(r)}</td><td>${chipStatus(s)}</td></tr>`}).join('');
 return panel+table(['指标',t.basis==='dm'?'干基值':'原物质值','','目标','状态'],body,'nut')+note(h(msg.length?msg.slice(0,2).join('。')+(msg.length>2?'。另有 '+(msg.length-2)+' 项需核对。':'。'):'所列指标均在目标范围内。请另行核对适用阶段、消化率、维生素及安全限量。'),(msg.length?'warn ':'')+'inset')+`<div class="inner small">${basisName(t.basis)}基础 · 除总能外单位为 %　｜　${link(t)}</div>`}
 let isAA=tab===2,unit=isAA?aaunit:faunit,keys=tab===1?['cp','fat','fiber','ash','starch','nfe','dm',...(S.basis==='af'?['water']:[]),'ge','pe','ca','p','cap','na','mg']:isAA?[...AA,'MC','PT','EAA','TAA']:[...FA,'ED','de','ratio'];
 let html=tab===1?'':`<div class="between inner top"><span class="hint">显示单位</span>${pick('nunit',[['pct','占饲料 %'],['g','g/kg 饲料'],...(isAA?[['cp','g/100 g 粗蛋白'],['TAA','占 18 种氨基酸 %'],['EAA','占 10 种必需氨基酸 %']]:[['TFA','占总脂肪酸 %']])],unit)}</div>`;
 let units={pct:'%',g:'g/kg',cp:'g/100 g CP',TAA:'% TAA',EAA:'% EAA',TFA:'% TFA'},missed=[];
 if(isAA&&unit==='EAA')keys=EA;
 let data=keys.map(k=>{let v=a[k],un=u(k);if(tab!==1&&un==='%'){un=units[unit];if(finite(v))v=unit==='pct'?v:unit==='g'?v*10:a[unit]>0?v/a[unit]*100:null}
 if(!finite(v))missed.push(N[k]+' · '+miss(c,!finite(a[k])?k:unit,S.basis));return tr([titleK(k),'<b>'+f(v,tab===1?2:3)+'</b>',un])});
 if(tab===2){let rank=ranking(a);html+=`<div class="inner hint">${rank.length?'相对参考占比最低的三项为 '+rank.slice(0,3).map(([k,x,y,z])=>N[k]+' '+f(z,1)+'%').join('、'):'可录入动物体氨基酸组成，比较相对供应模式。'}${navbtn('参考模式',4,'arrow','tiny flat')}</div>`}
 if(tab===3)html+='<div class="inner small">脂肪酸分组按已列组分估算。TFA 为总脂肪酸，分组之和可能不同于 TFA。</div>';
 return html+table(['成分',basisName(S.basis)+'基础','单位'],data.join(''),'nut')+(missed.length?`<details class="cardfoot hint"><summary>有 ${missed.length} 项未计算，查看缺失数据</summary>${missed.map(h).join('<br>')}</details>`:'')}
function costTable(c){let a=c.af,k=contrib;
 if(!c.total)return '<div class="empty">请输入原料用量</div>';
 let lines=R().map((r,i)=>{let v=enrich(effective(r,F()))[k],pct=a[k]>0&&finite(v)?r.x*v/c.total/a[k]*100:null,q=c.price?r.p*r.x/c.total/c.price*100:null;return tr([`<div class="row">${dot(i)}${h(mat(r).name)}</div>`,f(v,3),finite(pct)?f(pct)+'%':'—',v>0&&u(k)==='%'?f(r.p*100/v,2):'—',f(r.p*r.x/c.total,3),finite(q)?f(q)+'%':'—',`<div class="track" style="min-width:70px"><div class="fill" style="width:${q||0}%;background:${palette[i%palette.length]}"></div></div>`])}).join('');
 return table(['原料',N[k]+' · '+u(k),'该成分贡献','元/kg 该成分','元/kg 配方','成本占比',''],lines)+`<div class="cardfoot hint">按原物质计。每吨混合料成本 <b>¥ ${money(c.price*1000)}</b>　每千克粗蛋白 <b>¥ ${money(a.cp>0?100*c.price/a.cp:null)}</b>　每克赖氨酸 <b>¥ ${f(a.Lys>0?c.price/(a.Lys*10):null,3)}</b>。缺数据或无有效分母时显示 —。</div>`}
function weightSheet(){let c=calc();if(!c.valid||S.batch<=0)return toast('请先配平至 100%，并填写有效配制量');dialog('批次称量单',`<h3>${h(F().name)} · ${S.batch} ${S.measure}</h3><p class="hint below">按原物质称量，合计 ¥ ${money(c.price*kg())}。请复核称量精度与原料规格。</p>`+table(['原料','配比 %','重量 g','重量 kg','金额 元'],R().filter(r=>r.x).map(r=>tr([h(mat(r).name),fmt(r.x,6),fmt(kg()*r.x*10,6),fmt(kg()*r.x/100,9),money(kg()*r.x*r.p/100)])).join('')),btn('关闭','close')+btn('导出称量单','weighcsv','down','primary'),true)}
function sensitivity(){if(!R().length||!calc().total)return toast('请先填写原料比例');dialog('价格敏感性分析',`<div class="two">${form('变价原料',pick('senid',R().map((r,i)=>[i,mat(r).name]),0))}${form('价格变动 %（可填负数）',input('senpct',10,'type="number" min="-100" max="100000" step="any"'))}</div><div id="senresult" class="top"></div>`);updateSensitivity()}
function updateSensitivity(){let p=+val('senpct'),c=calc(),r=R()[+val('senid')],d=r.x*r.p*p/100/c.total;el('senresult').innerHTML=!el('senpct').checkValidity()?'请检查变价比例':table(['指标','原值','变动后','差值'],[['原料单价',r.p,r.p*p/100],['配方单价',c.price,d],['每吨成本',c.price*1000,d*1000]].map(([k,x,y])=>tr([k,f(x,3),f(x+y,3),f(y,3)])).join(''))+note('配比不变，单价单位为元/kg。此处只做模拟，不改动当前价格。')}


function massD(){if(!R().length)return toast('请先添加原料');dialog('按实际重量录入',`<div class="stack">${note('逐行录入实际称量值，系统按总重量反算每种原料的质量百分比，并将总重量设为新的配制量。')}
 ${table(['原料','重量','单位','折合 kg'],R().map((r,i)=>tr([h(mat(r).name)+(r.lock?' '+icon('lock',14):''),number('mass_'+i,fmt(r.x*S.batch/100,9),1e9,'称量数值','style="width:120px"'),pick('mass_u'+i,[['g','g'],['kg','kg'],['t','t']],S.measure),`<span id="kg${i}"></span>`])).join(''))}
 <div class="between"><h3 id="masstotal"></h3>${R().some(r=>r.lock)?check('massunlock','允许改动并解除原锁定比例',false):''}</div></div>`,btn('取消','close')+btn('按重量更新配方','massapply','check','primary'),true);massTotal()}
function massTotal(){let w=R().map((r,i)=>{let q=el('mass_'+i),v=q.checkValidity()&&q.value!==''?+q.value*({t:1000,g:.001,kg:1}[val('mass_u'+i)]):NaN;el('kg'+i).textContent=finite(v)?fmt(v,9):'—';return v});let t=sum(w);el('masstotal').textContent='总重量 '+(finite(t)?fmt(t,9)+' kg':'待填写');return [w,t]}
function massApply(){let [weights,total]=massTotal();if(!finite(total)||total<1e-9||total>1e9)return toast('请填写有效称量，各行不小于零且总重为正');let xs=weights.map(m=>100*m/total),unlock=el('massunlock')?.checked;
 if(!unlock&&R().some((r,i)=>r.lock&&Math.abs(xs[i]-r.x)>1e-6))return toast('换算后锁定比例有变化，请确认是否解除锁定');
 remember();undoStack.at(-1)._size=[S.batch,S.measure];F().balance='';R().forEach((r,i)=>{r.x=xs[i];if(unlock)r.lock=false});S.measure=total<1?'g':total>=1000?'t':'kg';S.batch=+fmt(total*({t:.001,kg:1,g:1000}[S.measure]),10);closeD();render();toast('已按实际重量更新配方')}



let coverage='',filterCat='',query='',editId='',pickMode=false,sortBy='',selected=new Set(),lastPicker=null;
const searchbar=()=>`<div class="row wraprow below"><div class="search">${icon('search') }${input('query',query,'type="search" placeholder="搜索原料、别名或来源" aria-label="搜索原料"')}</div>${pick('cat',[['','所有分类'],...cats.map(c=>[c,c]),['mod','已修改 / 自建']],filterCat,'筛选分类') }${pick('coverage',[['','所有数据'],['tg','目标所需数据齐全'],['ea','含 10 种必需氨基酸'],['aa','含 18 种氨基酸'],['fa','含 EPA 和 DHA'],['ge','有总能数据']],coverage,'营养数据筛选')}${pick('sort',[['','默认排序'],['cp','粗蛋白从高到低'],['p','单价从低到高'],['Lys','赖氨酸从高到低'],['ec','单位蛋白成本从低到高']],sortBy,'排序')}</div>`;
function library(){pickMode=false;return bar('饲料原料库',db().length+' 条当前记录。可导入离线版的原料 JSON 或 V3 网页文件。成分按原物质计。',btn('导入原料','importdb','upload')+btn('导出原料','dbout','down')+btn('新增原料','newmat','plus','primary'))+`${scopeCoverage()}<section class="card pad">${searchbar()}<div class="between below"><span id="count" class="muted"></span><div class="acts">${btn('将库内单价同步到当前配方','syncprices','refresh','tiny')}${navbtn('返回配方',0,'arrow','tiny soft')}</div></div><div id="materials"></div></section><div class="top">${note('点击原料名可查看对应数据表、编辑营养值与加工备注。原料库更新会影响引用该原料的草稿，已保存版本与比较组保留当时的成分和价格。')}</div>`}
function addPicker(){pickMode=true;selected.clear();coverage='';query='';filterCat='';sortBy='';dialog('选择原料',searchbar()+'<div class="between below"><span class="muted" id="count"></span>'+btn('自建原料','newmat','plus','tiny')+'</div><div id="materials"></div>',btn('取消','close')+btn('<span id="addn">添加所选</span>','pickdone','plus','primary'),true);populate();el('query').focus()}
function populate(){const normSearch=v=>v.toLowerCase().replace(/\s/g,'').replaceAll('小麦面粉','面粉').replaceAll('面粉','小麦粉').replaceAll('黄豆','大豆').replaceAll('大豆粕','豆粕').replaceAll('大豆油','豆油').replaceAll('花生仁','花生').replaceAll('花生饼粉','花生饼').replaceAll('血球粉','血球蛋白粉').replaceAll('黄豆饼粉','大豆饼').replaceAll('大豆饼粉','大豆饼').replaceAll('饲用','');let q=normSearch(query);
 let keys=({aa:AA,ea:EA,fa:['EPA','DHA'],ge:['ge'],tg:[...bodyKeys(F().target),...Object.entries(F().target.ranges).filter(([,r])=>r.some(finite)).map(([k])=>k),...(F().target.basis==='dm'?['dm']:[])]})[coverage]||[];
 let items=db().filter(a=>{let eligible=sourceV(a,F()),row=enrich(eligible);return keys.every(k=>finite(row[k])||(coverage==='tg'&&k==='ge'&&scopeOf(F())==='full'&&F().est&&finite(geEstimate(eligible))))}).filter(a=>(!filterCat||(filterCat==='mod'?S.mods[a.id]:a.cat===filterCat))&&normSearch([a.name,a.src,a.alias,a.userSource].join('')).includes(q));
 let by=a=>{let v=sourceV(a,F());return sortBy==='p'?a.price:sortBy==='ec'?v.cp>0?a.price/v.cp:Infinity:finite(v[sortBy])?-v[sortBy]:Infinity};
 if(sortBy)items.sort((a,b)=>by(a)-by(b));let box=el('materials');el('count').textContent='共 '+items.length+' 条 · 成分单位 %，单价元/kg';
 let rows=items.map(a=>{let active=R().some(r=>r.id===a.id),v=sourceV(a,F());return tr([pickMode?`<label class="row" style="cursor:pointer"><input type="checkbox" data-choose="${a.id}" ${active?'checked disabled':selected.has(a.id)?'checked':''}>${h(a.name)} ${active?pill('已选','neutral'):''}</label>`:btn(h(a.name)+(S.mods[a.id]?pill('自定'):'') ,'editmat','','mat',a.id),'<small>'+h(a.cat)+'</small>',...['cp','fat','Lys','Met'].map(k=>f(v[k],2)),f(a.price),...(pickMode?[]:[v.cp>0?f(a.price*100/v.cp):'—',Object.keys(v).length+' / 40',`<div class="mini">${ib('edit','editmat',a.id,'查看或编辑') }${active?ib('check','page',0,'已在配方中，返回计算'):ib('plus','quickadd',a.id,'加入配方')}</div>`])])}).join('');
 box.innerHTML=rows?table(['原料名称','分类','粗蛋白','粗脂肪','赖氨酸','蛋氨酸','单价',...(pickMode?[]:['元/kg 粗蛋白','启用成分','操作'])],rows,'sticky'):'<div class="empty">没有找到符合条件的原料，试试其他关键词。</div>';if(box.firstChild)box.firstChild.style.maxHeight=pickMode?'50dvh':'65dvh'}
function addIds(ids){let a=ids.filter(id=>!R().some(r=>r.id===id));if(!a.length)return toast('请先勾选要加入的原料');remember();for(let id of a){let m=item(id);R().push({id,x:0,p:m.price,lo:0,hi:100,lock:false})}closeD();render();toast('已加入 '+a.length+' 种原料，初始比例为 0%，请核对上限')}
function editMat(id,read=null){editId=id||'';let a=read||item(id)||{name:'',v:{},cat:'其他',price:0},v=a.v;
 let values=(keys)=>`<div class="four">${keys.map(k=>form(titleK(k)+(k==='ge'?' (MJ/kg)':'')+(originOf(a,k)!=='base'?' '+chipKind(originOf(a,k)):''),number('v_'+k,fmt(v[k],8),k==='cp'?300:100,N[k],'placeholder="未录入"'))).join('')}</div>`;
 if(read)return dialog(h(a.name),`<div class="stack"><p>${pill(h(a.cat))}　${link(a)}</p><p class="hint">${h(a.note)} ${h(a.tech)}</p>${originInfo(a)}${table(['原物质基础','数值','单位'],raw.filter(k=>finite(v[k])).map(k=>tr([titleK(k),fmt(v[k],6),u(k)])).join(''))}</div>`,btn('关闭','close')+navbtn('前往原料库',3,'arrow','primary'));
 dialog(id?'查看与编辑原料':'自建原料',`<div class="stack"><div class="three">${form('原料名称',input('mname',a.name,'maxlength="65"'))}${form('原料分类',pick('mcat',cats.map(c=>[c,c]),a.cat))}${form('单价 · 元/kg',number('mprice',a.price))}</div>
 ${a.src?`<p class="hint">来源　${link(a)}${a.id.startsWith('cn')&&a.url?.includes('chinafeeddata.org.cn')?'　<a href="https://chinafeeddata.org.cn/slcfb-pdf/2020-03.pdf" target="_blank" rel="noopener">表 3 ↗</a>　<a href="https://chinafeeddata.org.cn/slcfb-pdf/2020-11.pdf" target="_blank" rel="noopener">表 11 ↗</a>':''}<br>${h(a.note)}</p>`:''}
 ${note('全部按原物质基础的百分数填写，总能以 MJ/kg 填写。空白表示未知，填 0 表示含量确认为零。需确认与参考值相同的实测数据时，请重新输入该项并保存。粗蛋白按氮折算，某些单体氨基酸可超过 100%。')}
 ${originInfo(a)}<h3>常规成分</h3>${values(CORE)}
 <details><summary>氨基酸 · 18 项</summary>${values(AA)}</details><details><summary>脂肪酸 · 11 项</summary>${values(FA)}</details>
 <div class="two">${form('个人数据来源或批次',input('mcustom',a.userSource||'','maxlength="180" placeholder="如供应商报告编号"'))}${form('别名',input('malias',a.alias||'','maxlength="100"'))}</div>
 ${form('加工特性与使用备注',`<textarea id="mtech" maxlength="1200" rows="2" placeholder="记录粒径、破碎难度、悬浮性、水中稳定性或抗营养因子等">${h(a.tech)}</textarea>`)}</div>`,
 (id&&S.mods[id]?btn(BASE.some(o=>o.id===id)?'恢复默认':'删除原料','resetmat','','danger',id):'')+btn('取消','close')+(id?btn('另存为新原料','copymat'):'')+btn('保存原料','savemat','check','primary'),true)}
function saveMat(copy){let a=clone(item(editId)||{src:'自建原料'});if(!editId||copy)a.id=uid();a.name=val('mname').trim();a.price=num(val('mprice'));a.cat=val('mcat');a.tech=val('mtech');a.userSource=val('mcustom');a.alias=val('malias');a.v={};
 if(!a.name||a.price==null||!el('mprice').checkValidity())return toast('请填写名称和非负单价');
 if(db().some(y=>y.name===a.name&&y.id!==a.id))return toast('已有同名原料，建议增加批次名称');
 for(let k of raw){let z=el('v_'+k);if(!z.checkValidity())return toast('请核对 '+N[k]+' 数值');if(z.value!=='')a.v[k]=+z.value}
 if(a.v.dm!=null&&['ash','fat','fiber','starch','ca','p'].some(k=>a.v[k]>a.v.dm+.01))return toast('存在单项成分高于干物质，请检查口径');
 if(!Object.keys(a.v).length)return toast('请至少填写一项成分');
 markManual(a,item(editId),raw.filter(k=>el('v_'+k).dataset.manual));S.mods[a.id]=a;closeD();proposal=null;coverage='';query='';filterCat='';render();if(page!==3&&!editId)addIds([a.id]);else toast('已保存。配方中的单价可单独修改')}
function resetMat(id){let has=BASE.some(a=>a.id===id);if(!has&&R().some(r=>r.id===id))return toast('请先在当前配方中移除该原料');confirmD(has?'恢复默认值':'删除自建原料','将更新本机原料库，存档中的配方数据保持不变。',()=>{if(!has)for(let b of undoStack)for(let r of b.rows)if(r.id===id&&!r.mat)r.mat=clone(item(id));delete S.mods[id];render()})}



const goalList=()=>[demoGoal,...PRESETS,...BIOPRESETS,...S.plans],validGoalKeys=[...CORE,...AA,'MC','PT','EAA','TAA',...FA,'ED'];
function targetPicker(){
 let a=F().target;
 let section=(title,ts)=>ts.length?'<optgroup label="'+title+'">'+opts(ts.map(t=>[t.id,t.name]),a.id)+'</optgroup>':'';
 let base=[demoGoal,...PRESETS],known=goalList().some(t=>t.id===a.id);
 return '<select id="preset" aria-label="营养目标预设">'+(!known?opt(a.id,a.name,a.id):'')+section('常规饲料目标',base)+section('浮游动物 · 体氨基酸组成',BIOPRESETS)+section('我的目标',S.plans)+opt('blank','清空目标并自定义',a.id)+'</select>'
}
function chooseTarget(id){let v=goalList().find(t=>t.id===id);remember();F().target=v?clone(v):blankTarget();if(v?.bio)hard=true;S.basis=F().target.basis;proposal=null;tab=0;render()}
function goalGrid(){let t=F().target,c=calc()[t.basis];return table(['营养指标','当前值','下限','上限','状态',''],Object.entries(t.ranges).map(([k,r])=>tr([titleK(k)+' <small>'+u(k)+'</small>',f(c[k],4),...[0,1].map(i=>number('g_'+k+'_'+i,r[i],k==='cp'?300:150,N[k]+(i?'上限':'下限'),'class="num" placeholder="不限"')),chipStatus(rating(c[k],r)),ib('x','dropgoal',k,'移除此指标')])).join(''))}
function goals(){let t=F().target,available=validGoalKeys.filter(k=>!t.ranges[k]&&(k!=='dm'||t.basis==='af')),rank=ranking(calc().af);if(sampleOf(t))return profileGoals(t,available);
 return bar('营养目标','在目标下拉菜单中选择常规饲料目标或浮游动物体氨基酸组成，也可自定义上下限。',btn('新建目标','cleargoal','plus')+btn('另存目标','savegoal','save','primary'))+
 `<div class="layout"><section class="card"><div class="panelhead stack"><div class="between">${targetPicker()}${segment(bases,t.basis,'tbasis')}</div>
 <div class="hint"><b>${link(t)}</b>　${h(t.note||'填写上下限，留白表示该侧不限。')}</div></div>
 ${goalGrid()}<div class="cardfoot between">${available.length?`<div class="acts">${pick('newGoalKey',available.map(k=>[k,titleK(k)]))}${btn('添加指标','addgoal','plus','tiny')}</div>`:''}${navbtn('用于自动配方',1,'arrow','primary tiny')}</div>
 <div class="inner hint">修改后自动作用于当前配方。范围两端均包含边界，填入相同数值可设置等式。总能、可消化能和代谢能不可混用。</div></section>
 <section class="card pad stack"><div class="between"><h2>氨基酸参考模式</h2>${pill('研究比较')}</div><div class="acts">${BIOPRESETS.map((t,i)=>btn(BIOGROUPS[i].name,'zoopreset','','tiny soft',t.id)).join('')}</div><p class="hint">点击上方物种即可载入体组成目标。也可在下方手动输入动物体组成或其他参照的 10 种必需氨基酸，同一质量单位即可。自动换算为占这 10 种总量的比例，供相对比较和优化使用。</p>
 <div class="acts">${btn('读取当前配方','refcurrent','','tiny soft')}${btn('粘贴数据','pasteaa','','tiny')}${btn('清空','clearref','','tiny flat')}</div><div class="four">${EA.map(k=>form(titleK(k),number('ref_'+k,S.ref[k]??'',1e6,N[k],'placeholder="—"'))).join('')}</div>
 <div class="between"><small>模式在本机各配方间共用</small>${btn('保存并比较','setref','check','primary tiny')}</div>
 <div id="ranking">${rank.length?table(['氨基酸','配方 %','参照 %','相对值 %'],rank.map(([k,x,y,z])=>tr([N[k],f(x),f(y),'<b class="'+(z<100?'gold':'good')+'">'+f(z,1)+'</b>'])).join('')):note('需填写 10 个正值，且当前配方的 10 种氨基酸资料完整，才能比较。')}</div>
 <p class="hint">相对值 = 配方占比 ÷ 参照占比 × 100%。结果按相对值升序排列，仅提示相对偏低项。体组成不能替代饲养试验测得的需求量。</p></section></div><div class="top">${note('内置资料包括历史研究参考与成品料规格，来源和阶段各异。所有结果用于初筛，不代表完整营养需求、生产许可或合规结论。')}</div>`}
function customGoal(){let t=F().target;if(t.id!=='custom'){t.id='custom';t.name=t.name.replace(' · 自定','')+' · 自定';t.src='自定义，参考 '+(t.src||'用户输入');t.note='已编辑参考范围。'+(t.note||'')}}
function saveGoal(){let t=clone(F().target);t.name=val('savename').trim();if(!t.name||!t.bio&&!Object.values(t.ranges).some(r=>r.some(finite)))return toast('请填写目标名称并至少保留一项有效范围');t.id=uid();S.plans.push(t);F().target=clone(t);closeD();render()}
function applyRef(a){if(!a.every(v=>finite(v)&&v>0&&v<=1e6)||a.length!==10)return toast('请输入 10 个正数');S.ref=Object.fromEntries(EA.map((k,i)=>[k,a[i]]));closeD();render();toast('已更新参考模式')}
function editGoalValue(e){let [,k,i]=e.id.split('_'),r=[...F().target.ranges[k]];r[i]=num(e.value);if(!e.checkValidity()||(r.every(finite)&&r[0]>r[1])){toast('请检查数值范围，下限不能超过上限');e.value=F().target.ranges[k][i]??'';return}remember();customGoal();F().target.ranges[k]=r;persist();e.parentElement.parentElement.children[4].innerHTML=chipStatus(rating(calc()[F().target.basis][k],r));el('preset').outerHTML=targetPicker()}



/* All x are percentage points of the as-fed batch. Each reported indicator is
   (num dot x)/(den dot x), so dry-matter targets remain exact linear bounds. */
const vec=(n,f=()=>0)=>Array.from({length:n},(_,i)=>f(i));
const dotp=(a,x)=>a.reduce((s,v,i)=>s+v*x[i],0);
const lenVec=(v,n)=>[...v,...Array(n-v.length).fill(0)];
const subvec=(a,b,k)=>a.map((z,i)=>z-b[i]*k);
function formulation({b=F(),kind='cost',target=null,iso={},dev=0,cap=null,fix={},extra=0,extraMax=100,partial=false}={}){
 const profile=bodyKeys(target);if(profile.length)kind="bio";
 const rows=b.rows,n=rows.length,base=calc(b),food=rows.map(r=>enrich(effective(r,b))),a=k=>food.map(v=>finite(v[k])?v[k]/100:0);
 const cost=rows.map(r=>r.p/100),fixed=[],groups=[],lo=[],hi=[],excluded=[],unknown=[],required=new Set(),ref=profile.length?bodyRef(target):aaRef(),units=vec(n,()=>.01),dm=a('dm').map(v=>v/100);
 const fail=reason=>({ok:false,reason,excluded,unknown});
 if(!n)return fail('请先加入原料。');
 if(kind==='match'&&!ref)return fail('请先填写 10 项氨基酸参考值，再计算匹配程度。');
 if(kind==='match')required.add('EAA');
 const bodyMetric=target?.metric,bodyTotal=profile.length?vec(n,i=>sum(profile.map(k=>finite(food[i][k])?food[i][k]/100:0))):null;
 if(profile.length){profile.forEach(k=>required.add(k));fixed.push({a:bodyTotal,lo:1e-4,label:'所选氨基酸总量须为正'})}
 const add=(id,k,label,basis,range,coef)=>{
   let den=basis==='dm'?dm:units;
   let g={id,k,label,basis,range,coef,den,limits:[]};
   for(let j of [0,1])if(finite(range[j])){
    let v=range[j],sg=j?1:-1;
    g.limits.push({a:subvec(coef,den,v).map(x=>x*sg),hi:0,label:label+(j?'上限':'下限')+' '+fmt(v,6),scale:v||1,side:j})
   }
   groups.push(g);
 };
 if(target)for(let [k,r] of Object.entries(target.ranges)){
  if(!r.some(finite))continue;
  if(partial&&rows.some((r,i)=>(r.lock?r.x:r.hi)>0&&(!finite(food[i][k])||target.basis==='dm'&&!finite(food[i].dm)))){unknown.push(N[k]);continue}
  required.add(k);if(target.basis==='dm')required.add('dm');
  add('t_'+k,k,N[k],target.basis,r,a(k))
 }
 if(finite(cap))add('cost','price','每千克成本','af',[null,cap],cost);
 for(let [k,v] of Object.entries(iso))if(v){
  if(!base.valid||!finite(base.af[k]))return fail('要保持'+N[k]+'一致，原配方须配平且该项数据完整。');
  required.add(k);add('eq_'+k,k,'等量 · '+N[k],'af',[Math.max(0,base.af[k]-dev),base.af[k]+dev],a(k))
 }
 for(let [i,r] of rows.entries()){
  let l=r.lock?r.x:r.lo,u1=r.lock?r.x:r.hi;
  if(finite(fix[i])){if(fix[i]<l-1e-7||fix[i]>u1+1e-7)return fail(mat(r).name+' 需要 '+fmt(fix[i])+'%，超出限量或与锁定比例冲突。');l=u1=Math.max(0,fix[i])}
  if(l>u1)return fail(mat(r).name+' 的下限超过上限。');
  let ms=[...required].filter(k=>!finite(food[i][k]));
  if(ms.length&&u1>1e-9){let reason=mat(r).name+' 缺少 '+ms.map(k=>N[k]).join('、');if(l>1e-9)return {...fail(reason+'。该原料必须使用，请补录或切换数据范围。'),missing:true};u1=0;excluded.push(reason)}
  lo.push(l);hi.push(u1)
 }
 fixed.push({a:vec(n,()=>1),lo:100,hi:100,label:'总量 100%'});
 if(extra)fixed.push({a:vec(n,i=>i>=n-extra?1:0),hi:extraMax,label:'新增原料总量上限'});
 if(required.has('dm')&&groups.some(g=>g.basis==='dm'))fixed.push({a:a('dm'),lo:1e-4,label:'干物质必须为正'});
 if(kind==='match')fixed.push({a:a('EAA'),lo:1e-4,label:'氨基酸总量必须为正'});
 const shortage=sum(hi)<100-1e-7||sum(lo)>100+1e-7;
 const m={ok:true,b,n,kind,fix,profile,bodyMetric,bodyTotal,lo,hi,cost,fixed,groups,required,food,excluded,unknown,units,dm,ref,a,shortage};
 m.core=groups.filter(g=>!g.id.startsWith('t_'));m.nuts=groups.filter(g=>g.id.startsWith('t_'));
 return m
}
const constraintsOf=(m,groups=m.groups)=>m.fixed.concat(groups.flatMap(g=>g.limits));
function solveBox(m,objective=m.cost,cons=constraintsOf(m)){
 return solveLP(lenVec(objective,m.lo.length),cons.map(c=>({...c,a:lenVec(c.a,m.lo.length)})),m.lo,m.hi)
}
function tieBreak(m,cons=constraintsOf(m)){
 const {n,kind,b,a,ref}=m,L=m.lo.length;
 if(kind==='bio')return solveBody(m,cons);
 if(kind==='near'){
  const lo=m.lo.concat(vec(n)),hi=m.hi.concat(vec(n,()=>100));
  const rows=cons.map(c=>({...c,a:lenVec(c.a,L+n)}));
  b.rows.forEach((r,i)=>{for(let sg of [1,-1]){let z=vec(L+n);z[i]=sg;z[L+i]=-1;rows.push({a:z,hi:sg*r.x,label:'贴近原比例'})}});
  return solveLP(vec(L+n,i=>i<L?0:1),rows,lo,hi)
 }
 if(kind==='match'){
  let ea=a('EAA'),test=z=>solveBox(m,m.cost,cons.concat(EA.map(k=>({a:subvec(a(k),ea,z*ref[k]),lo:0,label:N[k]+'占比'}))));
  let out=test(0);if(out.ok){let l=0,r=1;for(let j=0;j<21;j++){let mid=(l+r)/2,t=test(mid);if(t.ok){l=mid;out=t}else r=mid}}return out
 }
 return solveBox(m,m.cost,cons)
}
function candidate(m,x){
 let res={...m.b,balance:'',example:false,rows:m.b.rows.map((r,i)=>({...r,x:Math.abs(x[i])<1e-9?0:x[i]}))};return res
}
function verified(m,b){
 let c=calc(b),x=b.rows.map(r=>r.x);
 return c.valid&&x.every((v,i)=>v>=m.lo[i]-1e-6&&v<=m.hi[i]+1e-6)&&m.fixed.every(z=>{let y=dotp(z.a,x);return y>=(z.lo??-Infinity)-1e-6&&y<=(z.hi??Infinity)+1e-6})&&m.groups.every(g=>rating(g.k==='price'?c.price:c[g.basis][g.k],g.range)==='符合')
}
function runLP(options={}){
 const m=formulation(options);if(!m.ok)return m;
 if(m.shortage)return {ok:false,reason:'当前可用原料的合计范围为 '+fmt(sum(m.lo))+'% 至 '+fmt(sum(m.hi))+'%，无法配平 100%。请检查锁定比例、上下限和缺项。',excluded:m.excluded};
 const q=tieBreak(m);if(!q.ok)return {...q,excluded:m.excluded};
 let res=candidate(m,q.x);if(!verified(m,res))return {ok:false,reason:'结果未通过精度复核，请检查输入或约束。',excluded:m.excluded};
 return {ok:true,res,excluded:m.excluded}
}
/* Minimise a linear fraction with a strictly positive denominator. */
function fractionMin(m,cons,num,den){
 let rho=0,r=null;
 for(let j=0;j<24;j++){
   const objective=subvec(num,den,rho);let q=solveBox(m,objective,cons);if(!q.ok)return q;
   let d=dotp(den,q.x);if(!(d>1e-10))return {ok:false};
   const next=dotp(num,q.x)/d;r={...q,ratio:next};
   if(Math.abs(next-rho)<=1e-10*(1+Math.abs(next)))return r;rho=next
 }
 return {ok:false}
}
/* A slack is the share of the boundary by which a constraint is missed.
   Lock the first-stage optimum before minimising cost or disruption. */
function soften(m,cons,terms,den){
 let l=m.lo.length,d=terms.length;if(!d)return null;
 let pad=v=>lenVec(v,l+d);
 let rows=cons.map(z=>({...z,a:pad(z.a)})),upper=[];
 terms.forEach((c,j)=>{
   let a=pad(c.a),factor=c.scale||1; a[l+j]=-factor;
   rows.push({...c,a});
   upper.push(Math.max(1,1+(Math.max(0,...c.a)*100+Math.abs(c.hi||0))/factor))
 });
 let expanded={...m,lo:m.lo.concat(vec(d)),hi:m.hi.concat(upper)};
 let obj=vec(l+d,i=>i<l?0:1);
 let q=fractionMin(expanded,rows,obj,pad(den));if(!q.ok)return null;
 rows.push({a:subvec(obj,pad(den),Math.max(0,q.ratio)+2e-9),hi:0,label:'保持最小偏差'});
 return {m:expanded,cons:rows,q,loss:q.ratio}
}
function closestMix(m){
 if(!m.ok||m.shortage)return null;
 let work=m,cons=constraintsOf(m,m.core),q=solveBox(m,m.cost,cons),relaxed=false,loss=0;
 if(!q.ok){
  if(!m.core.length)return null;
  const level=soften(m,m.fixed,m.core.flatMap(g=>g.limits),m.units);if(!level)return null;
  ({m:work,cons,q}=level);relaxed=true
 }
 if(m.nuts.length){
  const level=soften(work,cons,m.nuts.flatMap(g=>g.limits),m.nuts[0].den);if(!level)return null;
  ({m:work,cons,q,loss}=level)
 }
 let tie=tieBreak(work,cons),original=q;
 if(tie.ok)q=tie;
 let res=candidate(m,q.x);if(!calc(res).valid)return null;
 const scoreLoss=(gs,xx)=>sum(gs.map(g=>sum(g.limits.map(c=>Math.max(0,dotp(c.a,xx))/c.scale))/dotp(g.den,xx)));
 if(scoreLoss(m.nuts,q.x)>loss+1e-6||(!relaxed&&scoreLoss(m.core,q.x)>1e-6))res=candidate(m,original.x);
 res.name=m.b.name+' · 最小偏差';
 return {res,relaxed,loss,checks:checksFor(m,res)}
}
function checksFor(m,b){
 let c=calc(b);return m.groups.map(g=>{
  let value=g.k==='price'?c.price:c[g.basis][g.k],state=rating(value,g.range);
  let delta=state==='偏低'?value-g.range[0]:state==='偏高'?value-g.range[1]:state==='缺数据'?null:0;
  return {...g,value,state,delta}
 })
}
function oneByOne(m){
 if(!m.ok||m.shortage)return [];
 let result=[];
 for(const g of m.groups){
  let cons=constraintsOf(m,m.groups.filter(x=>x!==g));
  for(let side of [0,1]){
   const bound=g.range[side];if(!finite(bound))continue;
   let q=fractionMin(m,cons,g.coef.map(v=>side?v:-v),g.den);if(!q.ok)break;
   let best=(side?1:-1)*q.ratio;
   if((side?best-bound:bound-best)>1e-6){result.push({...g,best,side,bound,delta:Math.abs(best-bound)});break}
  }
 }
 return result
}


function normalBounds(m){return sum(m.lo)<=100+1e-7&&sum(m.hi)>=100-1e-7}
/* If the user's inclusion bounds are intrinsically infeasible, show a separate
   what-if. Missing rows remain unavailable and such a draft is never adopted. */
function structural(m){
 if(!m.ok||!m.shortage||Object.keys(m.fix).length)return null;
 let lo=m.lo.slice(),hi=m.hi.slice(),n=m.n,over=sum(lo)>100;
 let open=vec(n,i=>[...m.required].every(k=>finite(m.food[i][k]))&&!(m.b.rows[i].lock));
 if(over)open=vec(n,i=>!m.b.rows[i].lock);
 let locks=false;
 for(let i=0;i<n;i++)if(open[i])over?lo[i]=0:hi[i]=100;
 if(!normalBounds({lo,hi})){
  locks=true;
  for(let i=0;i<n;i++)if([...m.required].every(k=>finite(m.food[i][k])))over?lo[i]=0:hi[i]=100
 }
 if(!normalBounds({lo,hi}))return null;
 let relaxed={...m,lo,hi,shortage:false};
 const cs=[];for(let i=0;i<n;i++)if(lo[i]!==m.lo[i]||hi[i]!==m.hi[i]){
  cs.push({a:vec(n,j=>i===j?(over?-1:1):0),hi:over?-m.lo[i]:m.hi[i],scale:1,label:mat(m.b.rows[i]).name})
 }
 let stage=soften(relaxed,m.fixed,cs,m.units);if(!stage)return null;
 let bundle={...stage.m,fixed:stage.cons};
 let q=closestMix(bundle);if(!q)return null;
 q.struct=q.res.rows.map((r,i)=>r.x<m.lo[i]-1e-6||r.x>m.hi[i]+1e-6?mat(r).name+' 从'+(r.lock?'锁定 '+fmt(m.lo[i]):over?'下限 '+fmt(m.lo[i]):'上限 '+fmt(m.hi[i]))+'% 调到 '+fmt(r.x,5)+'%':'').filter(Boolean);
 q.res.name='限量调整试算 · '+m.b.name;
 return q
}
function unachievable(cfg,original){
 let m=formulation(cfg),q=null,possible=[],partial=false;
 if(!m.ok&&m.missing){
   m=formulation({...cfg,partial:true});partial=true
 }
 if(!m.ok)return {m,q,possible,reason:original.reason};
 if(m.shortage&&sum(m.hi)<100&&m.excluded.length){
   let r=formulation({...cfg,partial:true});
   if(r.ok&&!r.shortage){m=r;partial=true}
 }
 if(m.shortage)q=structural(m);
 else {q=closestMix(m);if(!partial)possible=oneByOne(m)}
 if(q&&partial){q.partial=true;q.unknown=m.unknown;q.res.name='缺项试算 · '+m.b.name}
 return {m,q,possible,reason:original.reason}
}
function specialItem(r){return ['油脂','矿物质','单体氨基酸'].includes(mat(r).cat)}
function supplementalPlans(s){return [s.combined,s.regular,...s.single].filter(Boolean).sort((x,y)=>Number(x.added.some(specialItem))-Number(y.added.some(specialItem))||x.amount-y.amount||x.price-y.price)}
function supplementSearch(cfg,maxAdd=100,category=''){
 const b=cfg.b||F(),old=b.rows,n=old.length,orig=formulation(cfg);
 let skipped=0,tries=0,all=[],single=[],combined,regular;
 if(!orig.ok)return {single,combined,tries,skipped,why:orig.reason};
 if(sum(orig.lo)>100+1e-6)return {single,combined,tries,skipped,why:'固定比例和最低用量之和已经超过 100%。增加原料不能消除这项冲突。'};
 if(sum(orig.lo)>100-1e-8)return {single,combined,tries,skipped,why:'锁定和最低用量已占满配方，须先腾出添加空间。'};
 const reserved=new Set(old.map(r=>r.id));
 for(let a of db()){
  if(reserved.has(a.id)||category&&a.cat!==category)continue;
  let r={id:a.id,x:0,p:a.price,lo:0,hi:maxAdd,lock:false};
  let v=enrich(effective(r,b));if([...orig.required].some(k=>!finite(v[k]))){skipped++;continue}
  all.push(r)
 }
 function minimum(extra){
  if(!extra.length)return;
  let batch={...b,rows:old.concat(extra)};
  let m=formulation({...cfg,b:batch,extra:extra.length,extraMax:maxAdd});
  if(!m.ok||m.shortage)return;
  let objective=vec(m.n,i=>i<n?0:1),q=solveBox(m,objective);
  if(!q.ok||q.value<1e-8)return;
  if(m.profile.length){
   let z=tieBreak(m,constraintsOf(m).concat([{a:objective,hi:q.value+1e-8,label:'保持最少补料量'}]));if(z.ok&&verified(m,candidate(m,z.x)))q=z
  }
  let res=candidate(m,q.x);
  if(!verified(m,res))return;
  res.rows=res.rows.filter((r,i)=>i<n||r.x>1e-9);
  let added=res.rows.slice(n);
  if(!added.length)return;
  const compact=formulation({...cfg,b:{...b,rows:old.concat(added.map(r=>({...r,x:0})))},extra:added.length,extraMax:maxAdd});
  if(!compact.ok||!verified(compact,res))return;
  let names=added.map(r=>mat(r).name).join('＋');
  let category=[...new Set(added.map(r=>mat(r).cat))].join('＋');
  res.name='补料 · '+names;
  return {added,category,names,amount:sum(added.map(r=>r.x)),res,price:calc(res).price,checks:checksFor(compact,res)}
 }
 if(all.length>0){
  for(let r of all){let v=minimum([r]);tries++;if(v)single.push(v)}
  single.sort((x,y)=>x.amount-y.amount||x.price-y.price);
  if(all.length>1){let v=minimum(all);if(v&&v.added.length>1)combined=v;
    if(v&&v.added.some(specialItem)&&!category){let w=minimum(all.filter(r=>!specialItem(r)));if(w&&w.added.length>1)regular=w}}
 }
 return {single,combined,regular,tries,skipped,why:!all.length?'当前范围内没有数据齐全的候选原料，可切换数据范围或手动补录。':''}
}



let mode='cost',budget=null,isos={cp:false,fat:false,ge:false},tol=.01,hard=true;
const boundTable=()=>table(['可用原料','当前 %','最少 %','最多 %','元/kg','固定'],R().map((r,i)=>tr([btn(dot(i)+h(mat(r).name),'rowmat','','mat',i),fmt(r.x,6),...['lo','hi'].map(k=>number('lim_'+i+'_'+k,r[k],100,mat(r).name+(k==='lo'?'下限':'上限'),'class="num" '+(r.lock?'disabled':''))),f(r.p),ib(r.lock?'lock':'unlock','lock',i,r.lock?'解锁':'锁定至当前比例',r.lock?'locked':'')])).join(''));
const check=(id,text,b)=>`<label class="field" style="gap:2px"><input type="checkbox" id="${id}" ${b?'checked':''}>${text}</label>`;
function isoUI(prefix,ob){return `<div class="acts">${Object.entries({cp:'等粗蛋白',fat:'等脂',ge:'等总能'}).map(([k,t])=>check(prefix+k,t,ob[k])).join('')}</div>`}
function optimizer(){let t=F().target;
 return bar('自动配方','按当前配方中的原料求解。可先添加比例为 0 的候选原料，无解时将计算最接近目标的比例，并搜索补料方案。',btn('四原料示例','shrimp','file')+navbtn('修改用量与价格',0,'edit')+btn('添加候选原料','add','plus','primary'))+`<div class="layout"><section class="card"><div class="panelhead between"><h2>原料用量限制</h2>${pill(R().length+' 种','neutral')}</div>${boundTable()}<div class="cardfoot hint">上下限为原物质质量百分比。锁定行以当前用量为准。新原料默认范围为 0–100%，粉剂、添加剂和矿物质需按实际要求限量。自动补足仅作用于手动编辑。</div><div class="inner">${dataSummary(F(),inputsNeeded(),true)}<div class="acts">${btn('手动补录与来源','editmissing','edit','tiny')}${btn('补料筛选范围','addprefs','sliders','tiny')}</div></div></section>
 <section class="card pad stack"><h2>优化设置</h2>${bodyEnabled()?bioOptimizer(t):`${form('求解方式',pick('mode',[['cost','满足约束，成本最低'],['near','满足约束，尽量少改动原配方'],['match','尽量匹配氨基酸参考模式']],mode))}${mode==='match'?note('在满足约束的配方中，提高 10 种必需氨基酸相对参考占比的最小值。'+(aaRef()?'已设置参考模式。':navbtn('先填写参考模式',4,'arrow','tiny'))):''}
 <div class="between">${check('hard','应用营养目标',hard)}${navbtn('编辑目标',4,'sliders','tiny')}</div>${hard?`<div>${targetPicker()}<div class="top small">${basisName(t.basis)}基础 · ${Object.entries(t.ranges).filter(([,r])=>r.some(finite)).map(([k,r])=>N[k]+' '+rangeText(r)+u(k)).join('　')||'无有效目标'}</div></div>`:''}`}
 ${geControl(F())}<div class="sep"><h4 class="below">与原配方保持一致 · 原物质基础</h4>${isoUI('iso_',isos)}</div>
 <div class="two">${form('允许偏差 ±（百分点或 MJ/kg）',number('tol',tol,100))}${form('成本上限 · 元/kg',number('budget',budget,1e6,'成本上限','placeholder="不限制"'))}</div>
 ${btn('计算候选配方','solve','sliders','primary wide')}<p class="hint">未锁定且下限为零的缺项原料会列出并排除。无解时按各指标相对偏差之和最小试算，不更改已设目标。</p></section></div><div id="solution" class="top"></div>`}


let diagnosis=null,addMax=100,addCat='';
const gapUnit=g=>g.k==='price'?' 元/kg':g.k==='ge'?' MJ/kg':' 个百分点',valUnit=g=>g.k==='price'?' 元/kg':u(g.k);
function inputsNeeded(){return [...new Set([...(hard?targetFields(F()):[]),...Object.keys(isos).filter(k=>isos[k]),...(mode==='match'&&!bodyEnabled()?EA:[])])]}
function loadShrimp(){
 remember();S.f={name:'花生饼与血球蛋白粉',balance:'',example:true,scope:'full',target:clone(PRESETS[0]),rows:['cn34','rbc','s44','mcp'].map((id,i)=>({id,x:i?0:100,p:item(id).price,lo:0,hi:100,lock:false}))};
 S.basis='af';mode='near';hard=true;isos={cp:false,fat:false,ge:false};tol=.01;budget=null;addCat='';addMax=100;go(1);solve()
}
function editMissing(){
 let keys=inputsNeeded(),rs=R().map((r,i)=>{let v=effective(r,F()),absent=keys.filter(k=>!finite(v[k]));
  return tr([h(mat(r).name),absent.length?'<span class="gold">'+absent.map(k=>N[k]).join('、')+'</span>':pill('齐全'),btn(r.mat?'查看存档':'编辑与补录','rowmat',r.mat?'file':'edit','tiny',i)])});
 dialog('本次求解的数据检查',note('当前使用「'+scopeLabel(F())+'」。可录入批次检测值或产品标签值。手填值在所有模式下生效。存档配方请先在配方计算页同步原料库。')+table(['候选原料','本次缺少的指标','操作'],rs.join('')),'',true)
}
function suppPrefs(){
 dialog('补料筛选范围',`<div class="stack"><p>只在原配方无解时搜索新增原料。已选原料的锁定和用量限制继续生效。</p><div class="two">${form('允许新增的类别',pick('addCat',[['','所有类别'],...cats.map(t=>[t,t])],addCat))}${form('新增原料合计上限 · %',number('addMax',addMax,100))}</div>${note('搜索先逐一检查可用原料，再计算多种原料共同补充时的最少总添加量。上限为本次搜索的数学范围，实际用量请另核产品规格。')}</div>`,btn('取消','close')+btn('应用并计算','prefsave','check','primary'))
}
function saveSuppPrefs(){if(!el('addMax').checkValidity()||!val('addMax')||+val('addMax')<=0)return toast('请填写大于 0、不超过 100 的上限');addCat=val('addCat');addMax=+val('addMax');closeD();solve()}
function ratioTable(res,all=true){
 const ref=new Map(R().map(r=>[r.id,r.x]));
 return table(['原料','原比例 %','新比例 %','变化量¹'],res.rows.filter(r=>all||r.x>0||ref.get(r.id)>0).map(r=>{
   let org=ref.get(r.id)||0,d=r.x-org;return tr([h(mat(r).name)+(ref.has(r.id)?'':' '+pill('新增')),fmt(org,6),'<strong>'+fmt(r.x,6)+'</strong>',`<span class="${d>1e-6?'good':d< -1e-6?'gold':'muted'}">${d>1e-6?'+':''}${fmt(d,6)}</span>`])
 }).join(''),'resulttable',tr(['合计',fmt(calc().total,5),fmt(calc(res).total,5),'']))+'<p class="sub">¹ 变化量单位为百分点。按未舍入值核算。</p>'
}
function verifyTable(checks,missed=[]){
 const rows=checks.slice().sort((a,b)=>(b.state!=='符合')-(a.state!=='符合')).map(g=>tr([g.label+' <small>'+valUnit(g)+'</small>',rangeText(g.range,6),'<strong>'+fmt(g.value,6)+'</strong>',g.state==='符合'?chipStatus(g.state):g.state==='缺数据'?pill('缺数据','neutral'):pill((g.delta<0?'差 ':'超 ')+fmt(Math.abs(g.delta),6),'warn')]));
 for(let k of missed)rows.push(tr([h(k),'—','—',pill('未核对','warn')]));
 return rows.length?table(['指标','目标','计算值','与界限差距'],rows.join(''),'resulttable')+'<p class="sub">营养目标按'+basisName(F().target.basis)+'计，百分比差距为百分点。等量条件按原物质计。</p>':note('未设置有效营养目标。','warn')
}
function showPair(b,checks,unknown=[]){if(bodyEnabled())return bioResult(b,checks,unknown);return `<div class="two layout2"><div>${ratioTable(b)}</div><div>${verifyTable(checks,unknown)}</div></div>`}
function bioDelta(b,a,c){
 const key=z=>b.target.metric==='floor'?z.low?.ratio:z.overlap;
 const before=key(compareAA(b.target,a.af)),after=key(compareAA(b.target,c.af));
 return [(b.target.metric==='floor'?'最低相对值':'组成相似度')+' · 优化前后', (finite(before)?f(before,2)+'%':'—')+' → '+(finite(after)?f(after,2)+'%':'—')]
}
function solutionHead(b,checks,absent=[]){
 let c=calc(b),a=calc(),s=checks.filter(g=>g.state==='符合').length;
 return `<div class="resultnums">${[bodyEnabled()?bioDelta(b,a,c):['约束符合',s+' / '+(checks.length+absent.length)],['原料成本','¥ '+f(c.price,3)+' / kg'],['每吨成本变化',finite(a.price)?(c.price>a.price?'+':'')+money((c.price-a.price)*1000)+' 元':'—'],['粗蛋白 · 原物质',f(c.af.cp)+'%']].map(([l,v])=>`<div><span class="small">${l}</span><strong>${v}</strong></div>`).join('')}</div>`
}
const solutionCaution='仅核对已选限制。配方未必覆盖消化率、微量营养和产品限量，单价可能为演示值。';
function dataDependence(b){
 const active=inputsNeeded();
 const involved=supportRows(b,active).filter(s=>s.kind==='ref'||s.kind==='est');
 let summary=dataSummary(b,active);
 const sets=b.rows.filter(r=>r.x>1e-9&&mat(r).cat!=='单体氨基酸').filter(r=>{let a=effective(r,b);return a.cp+a.fat+a.ash+a.fiber>a.dm+.2});
 if(sets.length)summary+=note(h(sets.map(r=>mat(r).name).join('、'))+'的粗蛋白、粗脂肪、粗灰分和粗纤维之和高于干物质。氮折算或跨批次合并可能造成这一差异，请复核成分。','warn');if(!involved.length)return summary;
 let strict={...b,scope:'strict'},abs=supportRows(strict,active).filter(s=>s.kind==='unknown');
 return note('本结果采用 '+new Set(involved.map(o=>o.i)).size+' 种原料的补充值。'+(abs.length?'改用严格模式后，'+h(abs.slice(0,3).map(s=>s.name).join('、'))+(abs.length>3?' 等':'')+'会缺少本次所需成分。请优先核验批次数据。':''),'warn')+summary
}
function switchSource(){
 let use=scopeOf(F()),to=use==='full'?'strict':'full';
 if(!R().some(r=>inputsNeeded().some(k=>finite(effective(r,F())[k])!==finite(effective(r,{...F(),scope:to})[k]))))return '';
 return btn((to==='strict'?'切换严格模式':'切换综合补全')+'并复算','rescope','sliders','tiny',to)
}
function tightLimits(checks){
 let keys=checks.filter(c=>c.id.startsWith('t_')&&c.range.some(v=>finite(v)&&Math.abs(v-c.value)<1e-6)).map(c=>c.label);
 return keys.length?'<p class="hint"><b>临界指标</b>　'+h(keys.join('、'))+'恰好达到目标边界，原料波动或称量取整可能使其超出范围。</p>':''
}
function strictResult(o,m){
 proposal=o.res;proposal.name=F().name+' · '+(m.profile.length?speciesOf(F().target).name+'配比':'优化');
 let cs=checksFor(m,proposal),rank=ranking(calc(proposal).af,bodyEnabled());
 return `<section class="card pad stack panelresult"><div class="between"><div class="acts"><h2>候选配方</h2>${m.profile.length?pill('体组成匹配 · '+m.profile.length+' 项','blue'):pill(m.nuts.length?'符合已选条件':'未启用营养目标',m.nuts.length?'':'warn')}</div>
 <div class="acts">${switchSource()}${btn('导出试算','diagnosticcsv','down','tiny') }${btn('加入比较','pushsolution','plus','tiny') }${btn('采用此配方','adopt','check','primary')}</div></div>
 ${solutionHead(proposal,cs)}${dataDependence(proposal)}
 ${!bodyEnabled()&&mode==='match'&&rank.length?note('相对参考占比最低的是'+N[rank[0][0]]+'，相对值 '+f(rank[0][3])+'%。') :''}
 ${showPair(proposal,cs)}${tightLimits(cs)}
 ${o.excluded.length?note('未参与求解　'+h(o.excluded.join('；')),'warn'):''}
 ${note(solutionCaution)}</section>`
}
function diagnoseView(info,o){
 const {m,q,possible}=info;
 let explain='';
 if(possible.length)explain=`<div class="reasonbox"><h3>其他限制保持不变时</h3>${possible.map(g=>`<p><b>${g.label}</b> 最${g.side?'低':'高'}能达到 <strong>${fmt(g.best,6)}${valUnit(g)}</strong>，比${g.side?'上':'下'}限 ${fmt(g.bound,6)}${valUnit(g)} ${g.side?'高':'低'} ${fmt(g.delta,6)}${gapUnit(g)}。</p>`).join('')}<small>逐项解除一个指标，再固定其余条件单独求极值。每行是独立试算，不会改动目标。</small></div>`;
 else if(m.ok&&!m.shortage&&!q?.partial)explain=note('保持现有原料和比例限制时，只调整一个指标还无法得到可行解。请查看下面的偏差和补料试算。','warn');
 let text=info.reason||'当前条件不能同时满足。';
 if(o.conflicts?.length)text+=' 相关约束包括 '+o.conflicts.join('、')+'。';
 const title=q?.partial?'缺项条件下的试算':q?.struct?'调整原料限量后的试算':'最小偏差配方';
 const msg=q?.partial?'必用或配平所需原料缺少数据。以下试算仅覆盖可以核算的项目，不能据此判断全部达标。':q?.struct?'当前固定比例或用量边界无法组成 100%。以下仅演示调整量最小的一种方案，不会修改限制。':q?.relaxed?'预算或等量条件单独就无法满足。先最小化这部分相对偏差，再求最小营养偏差。':'保留配方总量、锁定、原料限量、预算和等量条件，使营养目标相对偏差之和最小。';
 return `<section class="card pad stack panelresult infeasible"><div class="between"><div class="acts"><h2>当前条件无可行解</h2>${pill(scopeLabel(F()),'neutral')}</div><div class="acts">${switchSource()}${btn('导出诊断','diagnosticcsv','down','tiny')}${navbtn('检查目标',4,'sliders','tiny')}</div></div>
 <p class="hint">${h(text)}</p>
 ${o.excluded?.length?note('未参与求解　'+h(o.excluded.join('；')),'warn'):''}
 ${explain}
 ${q?`<div class="between sep"><div class="acts"><h2>${title}</h2>${pill('未通过全部限制','warn')}</div><div class="acts">${q.partial||q.struct?'':btn('加入比较','fallbackadd','plus','tiny')+btn('载入继续调整','fallbackload','edit','tiny')}</div></div>
 <p class="hint">${msg}</p>
 ${q.struct?note(h(q.struct.join('。')),'bad'):''}
 ${solutionHead(q.res,q.checks,q.unknown)}${showPair(q.res,q.checks,q.unknown||[])}
 ${dataSummary(q.res,inputsNeeded())}
 <details class="mutebox hint"><summary>为什么选择这组比例</summary>对每个越界指标，按超出量或不足量除以相应目标边界，边界为零时除以 1 个计量单位。满足的指标记 0，各项等权相加。营养偏差之和为 ${f(q.loss*100,4)}%。在相同偏差下，再按所选优化方式求解。此分数用于比较，不能视为营养上的安全余量。${q.struct?'本例先尽量减少对用量边界的改动。':''}</details>`:note('当前数据不足以给出可核验的配比。请先检查必用原料的缺项、锁定比例或原配方是否已配平。','warn')}
 </section><section class="card pad top stack" id="supplements"></section>`
}
function displaySupp(showAll=false){
 const {plans,supp,possible,q}=diagnosis;
 const seen=new Set(),normal=[],special=[];
 plans.forEach((s,i)=>{
   if(showAll||s.added.length>1||!seen.has(s.category))(s.added.some(specialItem)?special:normal).push(i);
   if(s.added.length===1)seen.add(s.category)
 });
 const categoryCount=new Set(supp.single.map(s=>s.category)).size;
 let msg=supp.why||('逐种核算了 '+supp.tries+' 条可用记录'+(supp.skipped?'，另有 '+supp.skipped+' 条缺少必需数据':'')+'。'+(supp.single.length?'其中 '+supp.single.length+' 条单独加入后能满足全部约束，涉及 '+categoryCount+' 类原料。':'没有单种原料能独立解除限制。'));
 if(supp.combined||supp.regular)msg+=' 联合补料按所示原料共同添加时的总用量最小求解。';
 let makeTable=indices=>table(['原料类别','可补充的原料','最少新增 %','每批新增（'+S.measure+'）','配方元/kg',''],indices.map(i=>{let x=plans[i];return tr([x.added.length>1?pill('联合补料'):pill(h(x.category),'neutral'),`<div class="suppname">${x.added.map(r=>h(mat(r).name)+(x.added.length>1?' '+fmt(r.x,5)+'%':'')).join(' ＋ ')}</div>`,'<b>'+fmt(x.amount,6)+'</b>',fmt(S.batch*x.amount/100,6),f(x.price,3),btn('查看配比','suppdetail','arrow','soft tiny',i)])}).join(''),'suppTable');
 let lead='';
 if(normal.length&&q&&!q.struct&&!q.partial){
  let first=plans[normal[0]],gaps=q.checks.filter(g=>g.state==='偏低'||g.state==='偏高').slice(0,3);
  let fixes=gaps.map(g=>g.label+'由 '+fmt(g.value,5)+valUnit(g)+' 调至 '+fmt(first.checks.find(c=>c.id===g.id)?.value,5)+valUnit(g));
  if(fixes.length)lead=note('例如，补入'+h(first.names)+'并重配其余原料，可以使'+fixes.join('，')+'。其余已选条件也全部满足。')
 }
 el('supplements').innerHTML=`<div class="between"><div class="acts"><h2>补充哪些原料可以配平</h2>${pill((addCat||'所有类别')+' · 合计 ≤ '+fmt(addMax)+'%','neutral')}</div>${btn('调整筛选范围','addprefs','sliders','tiny')}</div><p class="hint">${h(msg)}</p>
 ${plans.length?`<p class="hint">每行是一套独立方案。新增比例按最终配方质量计算，原有未锁定项可重配。最少添加量是数学边界，实际应用请设置合理的原料限量再复算。</p>
 ${lead}${normal.length?makeTable(normal):''}
 ${special.length?`<details class="datareview" ${normal.length&&!showAll?'':'open'}><summary>另含油脂、矿物质或单体氨基酸的方案 · ${special.length} 组</summary><p class="hint top below">配方可能包含高比例的浓缩原料。未指定产品限量时，以下数值仅供分析约束，不可直接用作添加建议。</p>${makeTable(special)}</details>`:''}
 <div class="between"><span class="hint">${showAll?'各表按最少添加量排列。':'单种补料按类别展示最少添加量。'}</span>${!showAll&&normal.length+special.length<plans.length?btn('展开全部 '+plans.length+' 个方案','supplist','','tiny'):''}</div>`:note('在本次筛选范围内，未验证出满足全部限制的补料方案。可检查类别、合计上限、原料使用限制和营养数据。','warn')}`
}
function showSupp(i){
 let z=diagnosis.plans[i],special=z.added.some(specialItem);
 dialog('补料试算 · '+fmt(z.amount,6)+'%',`<div class="stack"><h3>${h(z.names)}</h3>
 <p class="hint">已按原始约束重新验算。最低补充量约为每批 ${fmt(z.amount*S.batch/100,6)} ${S.measure}。显示值经过舍入，请按实际称量精度复核。</p>
 ${special?note('含新增的单体氨基酸、矿物质或油脂。当前仅求数学下限，须核对该产品的适用范围和限量。','warn'):''}${solutionHead(z.res,z.checks)}${ratioTable(z.res,false)}${bodyEnabled()?compareTable(z.res.target,calc(z.res)):''}${z.checks.length?verifyTable(z.checks):''}
 ${tightLimits(z.checks)}${dataDependence(z.res)}${note(solutionCaution,'warn')}</div>`,btn('返回','close')+btn('加入比较','suppcompare','plus','',i)+btn('载入并调整','suppapply','check','primary',i),true)
}
function solve(){
 if(!el('tol').checkValidity()||!el('budget').checkValidity())return toast('请核对允许偏差和成本上限。');
 tol=num(val('tol'))??0;budget=num(val('budget'));
 let cfg={b:F(),kind:mode,target:hard?F().target:null,iso:isos,dev:tol,cap:budget},root=el('solution'),o=runLP(cfg);proposal=null;
 if(o.ok){let m=formulation(cfg);diagnosis={m,plans:[],o,cfg};root.innerHTML=strictResult(o,m)}
 else if(!R().length||mode==='match'&&!bodyEnabled()&&!aaRef()||Object.keys(isos).some(k=>isos[k]&&(!calc().valid||!finite(calc().af[k])))){root.innerHTML=note(h(o.reason),'warn');diagnosis=null}
 else {
   let info=unachievable(cfg,o),supp=supplementSearch(cfg,addMax,addCat);
   diagnosis={...info,supp,plans:supplementalPlans(supp),o,cfg};
   root.innerHTML=diagnoseView(info,o);displaySupp()
 }
 root.scrollIntoView({behavior:'smooth',block:'start'})
}
function clearResult(){proposal=null;diagnosis=null;if(el('solution'))el('solution').innerHTML=''}
function exportDiagnosis(){
 if(!diagnosis)return toast('请先计算。');
 let {o,m,q,plans,possible}=diagnosis;
 let rows=[['配方诊断',F().name,scopeLabel(F()),basisName(F().target.basis)],['结论',o.ok?'符合已选限制':'未找到完全可行解',o.reason||''],['营养目标',hard?F().target.name:'未启用',hard?F().target.src:'',hard?F().target.url:''],['求解方式',el('mode').selectedOptions[0].textContent],['当前配制量',S.batch,S.measure],['补料范围',addCat||'全部',addMax,'%'],['已排除',...(o.excluded||[])],['原料','原比例 %','锁定','下限 %','上限 %','元/kg'],...R().map(r=>[mat(r).name,r.x,r.lock?'是':'否',r.lo,r.hi,r.p]),[]];
 for(let d of possible||[])rows.push(['其他限制不变',d.label,d.side?'最低值':'最高值',d.best,'原边界',d.bound,'差距',d.delta,gapUnit(d)]);
 function describe(name,b,checks){rows.push([],[name,b.name,'成本 元/kg',calc(b).price],['原料','比例 %','称量（'+S.measure+'）','元/kg','来源','链接','补充依据（含所有数据层）','个人来源','启用值（原物质 %，总能 MJ/kg）'],...b.rows.filter(r=>r.x).map(r=>[mat(r).name,r.x,r.x*S.batch/100,r.p,mat(r).src,mat(r).url,originText(mat(r)),mat(r).userSource,inputsNeeded().map(k=>N[k]+' '+(effective(r,b)[k]??'缺数据')).join('、')]),['指标','单位','口径','下限','上限','实际','判断','越界量（计算值减越界侧）'],...checks.map(z=>[z.label,valUnit(z),basisName(z.basis),...z.range,z.value,z.state,z.delta]));if(bodyEnabled())rows.push(...bioRows(b.target,calc(b)))}
 if(o.ok)describe('可行解',proposal,checksFor(m,proposal));
 if(q){rows.push(['偏差计算','各营养指标相对越界幅度之和，等权。零边界按 1 归一化。',q.loss],['未核对',...(q.unknown||[])],['限量变动',...(q.struct||[])]);describe('仅试算 · 未通过全部限制',q.res,q.checks)}
 if(plans.length){rows.push([],['提醒','最少新增量仅为数学边界。未设定的产品限量、适口性及安全性均未核验。'],['方案','类别','新增原料','最少新增 %','成本 元/kg','提示'],...plans.map((s,i)=>[i+1,s.category,s.names,s.amount,s.price,s.added.some(specialItem)?'含油脂、矿物质或单体氨基酸，请先核对限量':'仅按已设条件试算']));plans.forEach((s,i)=>describe('补料方案 '+(i+1),s.res,s.checks))}
 csv(F().name+'_配方诊断_V3',rows)
}



let cmpTab=0,series=[];
function pushComp(b){if(!calc(b).valid)return toast('比较前请先配平至 100%');if(S.comp.length>=20)return toast('最多并列 20 组，请先移除部分比较组');S.comp.push(snap(b));persist();if(page===2)render();toast('已加入配方比较')}
function cmpBlock(list,sel,basis=S.basis){let all=list.map(b=>calc(b)),names=list.map(b=>b.name+(estimateNames(b).length?'（总能含估算）':'')),ids=[...new Set(list.flatMap(b=>b.rows.map(r=>r.id)))],data=[];
 if(sel===0){if(list.some(b=>b.target.bio)){data.push(['氨基酸参照',...list.map(b=>sampleOf(b.target)?speciesOf(b.target).name+' · '+sampleOf(b.target).label:'—')],['比较项数',...list.map(b=>bodyKeys(b.target).length||'—')],['组成相似度 %',...list.map((b,j)=>b.target.bio?f(compareAA(b.target,all[j].af).overlap,3):'—')])}data.push(['原料成本 · 元/kg',...all.map(c=>+f(c.price,4))],['每吨成本 · 元',...all.map(c=>+f(c.price*1000))],['与首组成本差 · 元/t',...all.map(c=>+f((c.price-all[0].price)*1000))]);ids.forEach(id=>{let rows=list.map(b=>b.rows.find(r=>r.id===id));data.push([mat(rows.find(Boolean)).name+' %',...rows.map(r=>+(r?.x||0).toFixed(6))])})}
 let keys=[['cp','fat','Lys','Met','ge'],[...CORE,'nfe','cap','pe',...(basis==='af'?['water']:[])],[...AA,'MC','PT','EAA','TAA'],[...FA,'ED','de','ratio']][sel];
 for(let k of keys)data.push([titleK(k)+' · '+u(k),...all.map(c=>finite(c[basis][k])?+f(c[basis][k],5):'—')]);
 return {names,data}}
function comparison(){let list=S.comp,block=cmpBlock(list,cmpTab);
 return bar('配方比较','比较组保留加入时的价格和成分。更改当前配方后，可再次加入作为新组。',btn('加入当前配方','addcomp','plus')+btn('生成替代梯度','series','chart','primary'))+`<section class="card"><div class="between panelhead"><div class="row"><h2>试验组</h2>${pill(list.length+' 组','neutral')}${segment(bases,S.basis,'basis')}</div><div class="acts">${btn('从存档加入','fromsaved','','tiny')}${btn('导出对比表','compout','down','tiny')}${btn('清空','clearcomp','','tiny flat')}</div></div>
 ${list.length?segment(['配比与成本','常规成分','氨基酸','脂肪酸'].map((x,i)=>[i,x]),cmpTab,'cmptab','tabs')+table(['指标 · '+basisName(S.basis),...list.map((b,i)=>`<div class="mini">${btn((i+1)+' · '+h(b.name)+(estimateNames(b).length?' *':''),'cmpname','','tiny flat',i)}${ib('x','dropcomp',i,'移除该组')}</div><div class="mini">${btn('载入','loadcomp','','tiny flat',i)}${btn('存档','savecomp','','tiny flat',i)}</div>`)],block.data.map(row=>tr(row.map(h))).join(''),'sticky')+`<div class="cardfoot hint">点击组名可重命名。配比与价格均按原物质计，成分按所选基础计算。— 表示资料不足。* 表示总能含估算。每组数值独立舍入。</div>`:'<div class="empty">还没有比较组。可以加入当前配方、载入存档或生成一组替代试验。'+btn('加入当前配方','addcomp','plus','primary')+'</div>'}</section>${list.length?comparisonPlot():''}
 <div class="top">${note('替代试验支持按原料质量或粗蛋白贡献设置梯度。可选等粗蛋白、等脂与等总能，求解时让其余原料比例的总改动最小。')}</div>`}
function gradient(){let rows=R().map((r,i)=>[i,mat(r).name]);if(rows.length<2||!calc().valid)return toast('需要一份已配平且至少包含两种原料的配方');series=[];
 dialog('生成替代梯度',`<div class="stack"><p>对照组　<b>${h(F().name)}</b></p><div class="three">${form('被替代原料',pick('srA',rows,0))}${form('替代原料',pick('srB',rows,1))}${form('替代依据',pick('srkind',[['cp','粗蛋白贡献'],['mass','原料质量']],'cp'))}</div>
 <div class="two">${form('替代比例 % · 以逗号分隔',input('rates','0, 25, 50, 75, 100'))}${form('允许偏差 ±（百分点或 MJ/kg）',number('srtol',.01,100))}</div>
 ${isoUI('sr_', {cp:true,fat:true,ge:false})}${check('srhard','同时执行当前营养目标（含对照组）',false)}
 ${note('每组固定两种原料的用量，再尽量少改动其余原料。按粗蛋白替代时，替代原料增加量 = 被移除量 × 两者粗蛋白含量之比。勾选浮游动物体组成目标时，除原始对照外会优先优化所选氨基酸比例。无解组可以单独诊断。')}
 <div id="srout"></div></div>`,btn('预览梯度','srpreview','chart')+btn('加入可行组','sraccept','plus','primary'),true)}
function runSeries(){series=[];failedSeries=[];let i=+val('srA'),j=+val('srB'),a=R()[i],b=R()[j],cp=val('srkind')==='cp',p=effective(a,F()).cp,q=effective(b,F()).cp,dev=num(val('srtol')),rates=[...new Set(val('rates').trim().split(/[，,、\s;；]+/).filter(Boolean).map(Number))];
 if(i===j||!a.x||a.lock||b.lock)return toast('请选两种不同且未锁定的原料，被替代原料须有用量');
 if(cp&&!(p>0&&q>0))return toast('两种原料需有明确且非零的粗蛋白含量');
 if(!rates.length||rates.length>20||rates.some(x=>!(x>=0&&x<=100))||dev==null||dev<0||dev>100)return toast('请检查偏差与梯度，最多 20 组，替代率为 0–100%');
 let iso=Object.fromEntries(['cp','fat','ge'].map(k=>[k,el('sr_'+k).checked])),target=el('srhard').checked?F().target:null;
 let lines=rates.map(z=>{let delta=a.x*z/100,cfg={b:F(),kind:'near',iso,dev,target,fix:{[i]:a.x-delta,[j]:b.x+delta*(cp?p/q:1)}};if(!z)cfg.fix=Object.fromEntries(R().map((r,n)=>[n,r.x]));let o=runLP(cfg),lead=[z+'%'];
 if(o.ok&&z===0&&o.res.rows.some((r,k)=>Math.abs(r.x-R()[k].x)>1e-6))o={ok:false,reason:'原始对照组不满足所选约束'};
 if(!o.ok){let ix=failedSeries.push({cfg,o,z})-1;return `<tr><td>${z}%</td><td colspan="5" class="error txt">${h(o.reason+' '+(o.conflicts||[]).join('、')+' '+(o.excluded||[]).join('、'))}　${btn('诊断与补料','srdiag','','tiny',ix)}</td></tr>`}
 o.res.name=(z?mat(b).name.split('（')[0]+'替代'+mat(a).name.split('（')[0]+(cp?'蛋白':'质量')+' '+z+'%':'对照组 0%');let c=calc(o.res);series.push(o.res);return tr([...lead,fmt(c.af.cp),fmt(c.af.fat),fmt(c.af.ge),f(c.price,3),o.excluded.length?h(o.excluded.join('、')):'可行'])});
 el('srout').innerHTML=table(['替代率','粗蛋白 %','粗脂肪 %','总能 MJ/kg','元/kg','结果'],lines.join(''))+`<p class="hint">原物质基础 · 可加入 ${series.length} 组</p><div id="srdiag"></div>`}

let failedSeries=[];
function inspectSeries(idx){
 const {cfg,o,z}=failedSeries[idx],area=el('srdiag');
 const {m,q}=unachievable(cfg,o);
 let body='';
 if(q){
  const label=q.struct?'需要调整用量限制的试算':q.partial?'部分指标可核对':'最小偏差试算';
  body=`<h4>${label}</h4>${q.struct?note(h(q.struct.join('。')),'warn'):''}
  <p class="hint">${q.relaxed?'等量条件本身也无法满足，优先减少等量偏差。':''}以下比例未通过全部约束，不纳入可行组。营养相对偏差之和为 ${fmt(q.loss*100,4)}%。</p>
  ${ratioTable(q.res,false)}${verifyTable(q.checks,q.unknown||[]) }`
 }
 const s=supplementSearch(cfg),plans=supplementalPlans(s);
 let rows=plans.map(v=>`<details class="datareview"><summary>${h(v.category)} · ${h(v.names)}　新增 ${fmt(v.amount,5)}%</summary>${ratioTable(v.res,false)}${verifyTable(v.checks)}</details>`);
 area.innerHTML=`<section class="stack top reasonbox"><h3>${z}% 替代组 · 约束诊断</h3>${body}
 <h4>按原替代比例重新搜索补料</h4>
 ${rows.length?`<p class="hint">共 ${rows.length} 个方案。每组均满足原约束，点击查看配比。未设置新增原料的产品限量，数学下限只供试算。</p><div>${rows.join('')}</div>`:note(h(s.why||'在当前数据范围下，加入库内原料仍未能同时满足全部约束。请调整替代率或其他条件。'),'warn')}
 </section>`;
 area.scrollIntoView({behavior:'smooth',block:'start'})
}

function exportComparison(){if(!S.comp.length)return toast('暂无比较组');let rows=[['试验组比较',basisName(S.basis),'组成估算，单价需复核'],[]];for(let i=0;i<4;i++){let b=cmpBlock(S.comp,i);rows.push([['配比与成本','常规成分','氨基酸','脂肪酸'][i],...b.names],...b.data,[])}for(let b of S.comp)rows.push([b.name+(estimateNames(b).length?'（总能含估算）':''),'单价（元/kg）','成分来源','用户补充来源','数据范围','其他依据'],...b.rows.map(r=>[mat(r).name,r.p,mat(r).src,mat(r).userSource,scopeLabel(b),originText(mat(r))]),[]);for(let b of S.comp)if(b.target.bio)rows.push([b.name],...bioRows(b.target,calc(b)));csv('配方比较',rows)}


let plotKey='price';
function comparisonPlot(){
 let vals=S.comp.map(b=>{let c=calc(b);return plotKey==='price'?c.price:c[S.basis][plotKey]}),max=Math.max(.000001,...vals.filter(finite)),unit=plotKey==='price'?'元/kg':u(plotKey);
 return `<section class="card pad top"><div class="between below"><div class="row"><h2>各组指标对比</h2>${pill(unit,'neutral')}</div>${pick('plotKey',[['price','每千克原料成本'],...keyset.map(k=>[k,titleK(k)])],plotKey,'比较指标')}</div>
 ${S.comp.map((b,i)=>`<div class="row" style="min-height:34px"><span title="${h(b.name)}" style="width:30%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${i+1}. ${h(b.name)}</span><div class="grow track" style="height:12px"><div class="fill" style="background:${i===0?'#176957':'#62b398'};width:${finite(vals[i])?Math.max(0,100*vals[i]/max):0}%"></div></div><b class="right" style="min-width:65px">${f(vals[i],3)}</b><small class="right hide-sm" style="width:100px">${!i?'首组':finite(vals[i])&&vals[0]>0?((vals[i]>vals[0]?'+':'')+f(100*(vals[i]/vals[0]-1),2)+'%'):'—'}</small></div>`).join('')}
 <p class="hint top">柱长按选中指标从零起算。相对变化以第一组为基准，缺失值不绘制。${plotKey==='price'?'价格按原物质计。':basisName(S.basis)+'基础。'}</p></section>`}



function mine(){return bar('我的配方','配方仅保存在当前浏览器。迁移离线数据时，请先导入原料库，再恢复配方备份。',btn('恢复备份','restore','upload')+btn('导出完整备份','backup','down')+btn('新建配方','new','plus','primary'))+
 `<section class="card"><div class="panelhead between"><h2>配方存档　${pill(S.saved.length+' 份','neutral')}</h2><div class="acts">${btn('载入示例','demo','refresh','tiny') }${btn('保存当前配方','save','save','tiny')}</div></div>${S.saved.length?table(['配方名','保存时间','原料数','粗蛋白 %','粗脂肪 %','元/kg','操作'],S.saved.map((b,i)=>{let c=calc(b);return tr([h(b.name),'<small>'+h(b.date)+'</small>',b.rows.length,f(c.af.cp),f(c.af.fat),f(c.price),'<div class="mini">'+btn('载入','loadsaved','','tiny soft',i)+btn('加入比较','compfrom','','tiny',i)+ib('trash','delsaved',i,'删除存档')+'</div>'])}).join('')):'<div class="empty">尚未存档。可在任意页面保存当前配方。'+btn('保存当前配方','save','save','primary')+'</div>'}</section>
 <section class="card pad top stack"><div class="between"><h2>个人原料与目标</h2><div class="acts">${btn('导入原料','importdb','upload','tiny') }${btn('导出原料库','dbout','down','tiny')}</div></div><p class="hint">原料库有 ${db().length} 条记录，其中自定义或修改 ${Object.keys(S.mods).length} 条。另存的营养目标可在下拉列表中再次使用。</p>
 ${S.plans.map((t,i)=>`<div class="between"><div>${h(t.name)} · ${basisName(t.basis)}</div><div class="acts">${btn('应用','useplan','','tiny',i)}${ib('trash','delplan',i,'删除该目标')}</div></div>`).join('')}</section>`}
function nameD(title,name,action,k=''){dialog(title,form('名称',input('savename',name,'maxlength="85"')),btn('取消','close')+btn('确定',action,'check','primary',k));el('savename').select()}
function saveF(b=F(),name){if(!b.rows.length)return toast('请先添加原料');if(!name?.trim())return toast('请填写名称');let v=snap(b);v.name=name.trim();v.date=new Date().toLocaleString('zh-CN',{hour12:false});v.batch=S.batch;v.measure=S.measure;S.saved.unshift(v);closeD();render();toast('已保存独立版本，可在“我的配方”中载入')}
function loadF(b){remember();S.f=clone(b);if(b.batch){S.batch=b.batch;S.measure=b.measure}S.basis=b.target.basis;tab=0;go(0)}
function exportD(){dialog('导出与备份',`<div class="stack"><p class="hint">CSV 用于电子表格分析。JSON 完整备份可在本页恢复并继续编辑。</p>${btn('当前配方、营养、目标与出处 · CSV','outcsv','down','wide primary') }${btn('批次称量单 · CSV','weighcsv','down','wide') }${btn('全部试验组对比 · CSV','compout','chart','wide') }${btn('原料数据库 · CSV','dbcsv','file','wide') }${btn('可重新导入的原料库 · JSON','dbout','down','wide') }${btn('完整备份 · JSON','backup','save','wide') }${btn('打印当前页面','print','print','wide')}</div>`,btn('关闭','close'))}
function exportF(weight=false){let c=calc(),b=F();if(!c.total)return toast('请先填写配方');if(weight&&!c.valid)return toast('请先配平配方至 100%');let t=b.target;
 let rows=[[b.name,c.valid?'已配平':'未配平，成分按实际比例折算','单价可能含演示值',estimateNames(b).length?'总能估算原料 '+estimateNames(b).join('、'):'无总能外推'],['数据范围',scopeLabel(b),dataQuality(b)],['目标配制量',S.batch,S.measure,'用量按原物质'],['原料','比例 %','称量 g','称量 kg','单价 元/kg','金额 元','下限 %','上限 %','锁定','来源','链接','个人来源','加工备注','能量来源','补录依据（全部字段，实际启用值见下表）'],...R().map(r=>[mat(r).name,+fmt(r.x,9),+fmt(kg()*r.x*10,8),+fmt(kg()*r.x/100,10),r.p,+fmt(kg()*r.x*r.p/100,6),r.lo,r.hi,r.lock?'是':'否',mat(r).src,mat(r).url,mat(r).userSource,mat(r).tech,finite(effective(r,b).ge)?hasComputedGE(r,b)?'由组成估算':typeName[originOf(mat(r),'ge')]:'无数据',originText(mat(r))]),['总计',+fmt(c.total,8),+fmt(c.total*kg()*10,8),+fmt(c.total*kg()/100,10),+fmt(c.price,6),+fmt(kg()*c.price*c.total/100,6)]];
 if(!weight)rows.push(...bioRows(t,c),[],['营养目标',t.name,t.src,t.url,t.note],['指标','单位','原物质基础','干物质基础','目标基础','下限','上限','核对','缺失说明'],...keyset.map(k=>[titleK(k),u(k),finite(c.af[k])?+fmt(c.af[k],8):'—',finite(c.dm[k])?+fmt(c.dm[k],8):'—',basisName(t.basis),...(t.ranges[k]||[null,null]),rating(c[t.basis][k],t.ranges[k]),finite(c.af[k])?'':miss(c,k,'af')]),[],['氨基酸','g/kg 原物质','g/100g CP','占18种 %','占10种必需 %',t.bio?'当前参照占比 %（'+bodyKeys(t).length+' 项）':'当前参照占比 %'],...AA.map(k=>{let a=c.af,x=a[k],v=(j)=>finite(x)&&a[j]>0?+fmt(x*100/a[j],7):'';return [titleK(k),finite(x)?+fmt(x*10,6):'',v('cp'),v('TAA'),EA.includes(k)?v('EAA'):'',(t.bio?bodyRef(t):aaRef())?.[k]?+fmt((t.bio?bodyRef(t):aaRef())[k]*100,6):'']}),[],['原料营养值（原物质）',...raw.map(k=>titleK(k)+' '+u(k))],...R().map(r=>[mat(r).name,...raw.map(k=>effective(r,b)[k]??'')]));
 csv(b.name+(weight?'_称量单':'_配方分析'),rows)}
let importing='';
function importD(type){importing=type;el('import').accept=type==='db'?'.json,.html,.htm':'.json';el('import').value='';el('import').click()}
function validate(data,part=false){
 safeTree(data);
 const assert=x=>{if(!x)throw Error('格式或数值不正确')},obj=x=>x&&typeof x==='object'&&!Array.isArray(x),str=v=>typeof v==='string'&&v.length<10000,id=v=>str(v)&&/^[A-Za-z][A-Za-z0-9_-]{0,60}$/.test(v)&&!(v in Object.prototype),ok=(v,max=1e6)=>finite(v)&&v>=0&&v<=max;
 function material(m){assert(obj(m)&&id(m.id)&&str(m.name)&&cats.includes(m.cat)&&ok(m.price)&&obj(m.v)&&Object.entries(m.v).every(([k,v])=>raw.includes(k)&&ok(v,k==='cp'?300:100)));if(m.origins!=null){assert(Array.isArray(m.origins)&&m.origins.length<=100);
 for(let g of m.origins)assert(obj(g)&&['est','ref','same','usr'].includes(g.kind)&&str(g.src)&&str(g.url)&&str(g.note)&&Array.isArray(g.keys)&&g.keys.every(k=>raw.includes(k)&&finite(m.v[k])))}for(let k of ['note','src','url','userSource','tech','alias'])assert(m[k]==null||str(m[k]))}
 if(part){assert(Array.isArray(data)&&data.length>0&&data.length<=2000&&new Set(data.map(a=>a.id)).size===data.length);data.forEach(material);return}
 function tg(t){if(t?.bio!=null)assert(typeof t.bio==='string'&&!!sampleOf(t)&&['ea','nine','all'].includes(t.aaSet)&&criteria.some(c=>c[0]===t.metric));
 assert(t&&id(t.id)&&str(t.name)&&['af','dm'].includes(t.basis)&&obj(t.ranges)&&Object.entries(t.ranges).every(([k,r])=>validGoalKeys.includes(k)&&Array.isArray(r)&&r.length===2&&r.every(v=>v===null||ok(v,300))&&(!r.every(finite)||r[0]<=r[1])));for(let key of ['url','src','note'])assert(t[key]==null||str(t[key]))}
 assert(obj(data)&&obj(data.mods)&&obj(data.ref)&&['af','dm'].includes(data.basis)&&['g','kg','t'].includes(data.measure)&&ok(data.batch,1e9)&&data.batch>0&&[data.saved,data.comp,data.plans].every(x=>Array.isArray(x)&&x.length<2000));
 Object.entries(data.mods).forEach(([k,m])=>{material(m);assert(k===m.id)});data.plans.forEach(tg);assert(Object.entries(data.ref).every(([k,v])=>EA.includes(k)&&ok(v)));
 for(let b of [data.f,...data.saved,...data.comp]){assert(obj(b)&&str(b.name)&&(b.date==null||str(b.date))&&(b.balance==null||b.balance===''||id(b.balance))&&(b.est==null||typeof b.est==='boolean')&&Array.isArray(b.rows)&&b.rows.length<=2000&&new Set(b.rows.map(r=>r.id)).size===b.rows.length);assert(b.scope==null||scopes.some(s=>s[0]===b.scope));if(b.batch!=null)assert(ok(b.batch,1e9)&&b.batch>0&&['g','kg','t'].includes(b.measure));tg(b.target);for(let r of b.rows){assert(id(r.id)&&ok(r.x,100.000001)&&ok(r.p)&&ok(r.lo,100)&&ok(r.hi,100)&&r.lo<=r.hi&&typeof r.lock==='boolean');if(r.mat){material(r.mat);assert(r.mat.id===r.id)}else assert(BASE.some(a=>a.id===r.id)||data.mods[r.id])}}
}
function safeTree(value,depth=0){
 if(depth>20)throw Error();
 if(typeof value==='string'&&(value.length>=10000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]|<[!/?a-z]/i.test(value)))throw Error();
 if(!value||typeof value!=='object')return;
 for(const [key,v] of Object.entries(value)){
  if(!/^[a-z0-9_-]{1,75}$/i.test(key)||Object.hasOwn(Object.prototype,key)||key==='prototype')throw Error();
  if(key==='url' && v!=null && v!==''){
   if(typeof v!=='string'||!/^https?:\/\//i.test(v)||/[\r\n\t<>]/.test(v))throw Error();
   const url=new URL(v);
   if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error();
  }
  safeTree(v,depth+1)
 }
}
function embeddedIngredients(text){
 // Treat the file as text only. Parse just the strict JSON array of the original V3 edition.
 const start='const BASE=',end=', PRESETS=',at=text.indexOf(start),stop=text.indexOf(end,at);
 if(at<0||stop<0||text.indexOf(start,at+1)!==-1||!text.includes('const BIOGROUPS=')||!text.includes('feed-workshop-gdou-v3'))throw Error();
 const data=JSON.parse(text.slice(at+start.length,stop));
 if(!Array.isArray(data)||data.length!==128||!BASE.every(m=>data.some(a=>a.id===m.id)))throw Error();
 return {type:'feed-materials-v3',data}
}
async function ingest(file){
 if(!file)return;
 try{
  if(file.size>30e6)throw Error();
  const part=importing==='db',family=part?'feed-materials-':'feed-workshop-',text=await file.text();
  const fromHtml=part&&/\.html?$/i.test(file.name);
  const x=fromHtml?embeddedIngredients(text):JSON.parse(text);
  if(![family+'v1',family+'v2',family+'v3'].includes(x.type))throw Error();
  const older=!part&&x.edition!=='web-1';
  if(older){
   if(!x.data?.mods||Array.isArray(x.data.mods)||typeof x.data.mods!=='object')throw Error();
   if(!BASE.every(a=>Object.hasOwn(S.mods,a.id)||Object.hasOwn(x.data.mods,a.id))){
    dialog('先导入离线原料库','离线备份不包含全部默认原料。请先选择“导入原料”，载入离线版导出的原料库 JSON 或原始 V3 网页，再恢复个人备份。');return
   }
   x.data.mods={...S.mods,...x.data.mods}
  }
  validate(x.data,part);
  if(x.type===family+'v1'){
   for(let a of part?x.data:Object.values(x.data.mods))migrateMaterial(a);
   validate(x.data,part)
  }
  const msg=part?'将合并 '+x.data.length+' 条原料记录，相同编号会覆盖本机原料。已存配方仍保留其保存时的成分。'+(fromHtml?'网页仅包含内置原料，个人修改请另行导入原料库 JSON。':''):'将用备份替换草稿、目标、比较组和配方存档。'+(older?'本机原料将与离线备份合并，同编号以备份为准。':'现有原料将替换为备份中的数据。')+'请先备份当前版本。';
  confirmD(part?'合并原料库':'恢复完整备份',msg,()=>{
   if(part){
    const updated={...S.mods};
    for(let m of x.data){
     if(JSON.stringify(m)!==JSON.stringify(BASE.find(b=>b.id===m.id)))updated[m.id]=m;
     else delete updated[m.id]
    }
    S.mods=updated
   }else S=x.data;
   undoStack=[];query='';filterCat='';go(part?3:0);toast('导入成功')
  })
 }catch(e){toast('无法导入。请检查备份类型、原料数值与来源链接，网页仅支持原始 V3 离线版。')}
}
function help(){dialog('使用与计算说明',`<div class="help">
<h3>用浮游动物的体氨基酸组成试配</h3><p>在自动配方中勾选“应用营养目标”，在“浮游动物”分组选择物种，再指定样品与比较项目。默认按常用的 10 项中原文有定量结果的部分比较。四种动物可按共同 9 项比较，也可选择更多同名项目。未定量值不纳入分母。每个物种均单独保留来源与处理说明。</p><p>整体匹配会让配方与目标的各项占比绝对差之和尽量小。也可优先提高最低相对比值。同分时优先保留所选项合计含量较高的配方。相对占比按所选项之和归一，不能反映实际日粮的供给总量。请在“营养目标”额外设置蛋白或单项含量限值。相似度用于比较配比，不能据此推定营养需求、生长率或实际摄食量。</p>
<h3>从四原料示例开始</h3><p>在“自动配方”中载入四原料示例，点击计算，再将数据范围切换至严格模式进行比较。点击原料名称可补录成分并核对来源。已存配方优先读取当时的成分，如需更新，在配方页同步原料库。</p><h3>无解时怎样比较配方</h3><p>先保证总量、锁定、用量限制、预算和等量条件，再把各营养指标越界幅度除以所越过的目标边界并求和，选取总和最小的比例。零边界用 1 个计量单位归一化。各指标等权，处于范围内不扣分。同分时按选中的成本、原配方改动量或氨基酸模式再作比较。干基目标按各方案实际干物质折算。</p><p>若预算或等量条件本身不可行，先将这部分相对偏差之和降至最低，再比较营养偏差。如原料限量本身无法配平，会另列需要调整的比例，不能直接当成可行解。必用原料缺数据时仅对可核对的指标试算。补料结果必须满足全部原条件，显示的添加量为配方中的最低占比，允许其他未锁定原料同步重配。建议按批次规格重新设置添加限量。</p><h3>称量与保存</h3><p>点击原料名称核对成分。选择一种原料自动补足到 100%，再调整其他比例。锁定固定用量后可按未锁定行的现有比例归一。称量与单价按含水原物质计算。保存后可在“我的配方”载入，也可一键加入比较。</p>
<h3>数据、计量和边界</h3><p>成分以各原料质量为权重。例如，1 kg 混合料中有 0.20 kg 的 46.2% 豆粕，可贡献 92.4 g 粗蛋白。干基值 = 原物质值 ÷ 干物质质量分数。未配平时按已填份额归一展示营养，实际称量仍按原比例。单项缺失时不当作 0，不对剩余原料重新加权。显示值舍入，运算保留原始精度。</p>
<h3>营养指标</h3><p>粗蛋白按氮折算，不能代表可消化蛋白。总能按数据范围优先取表列值，综合补全模式可采用资料折算值。可选按组成估算缺项，原物质总能（MJ/kg）=（23.6 × 粗蛋白% + 39.5 × 粗脂肪% + 17.2 × 无氮浸出物%）÷ 100。只有差减数据完整且有效时才估算。粗纤维未计入，原料之间误差可能较大，精确等能试验请采用实测值。<a href="https://pubmed.ncbi.nlm.nih.gov/26967957/" target="_blank" rel="noopener">系数与预测误差 · Sales 2009 ↗</a>。蛋白／总能以 g/MJ 计。无氮浸出物 = 干物质 − 粗蛋白 − 粗脂肪 − 粗纤维 − 粗灰分，缺项或出现负数时不报告。粗蛋白含量高于干物质的特殊含氮原料请查原始检测方法。总磷不能代表可利用磷。</p>
<h3>氨基酸和脂肪酸</h3><p>比例先按配方加权每种成分的绝对量，再除以对应总量。10 种必需氨基酸按界面所列集合计算，需按物种解释。脂肪酸分组优先使用各来源的合计值，部分原表仅能汇总已列出的组分。若未标明异构体，部分原表把 18:3 按 α 型、22:5 按 n-3 估计，n-6 按 LA 与 ARA 合计。请查看具体原料的来源说明。部分原料缺脂肪酸或总能时，相关指标将显示 —。</p>
<h3>优化和试验比较</h3><p>最低成本按原物质计。最少改动以各行比例变化绝对值之和为目标。模式匹配最大化 10 项中“配方占比 / 参考占比”的最小值，建议同时约束蛋白和氨基酸绝对含量。各模式只在所选原料、边界与营养约束内搜索，无法代替适口性、抗营养因子、消化率、加工损失、安全限量或饲养试验评估。</p>
<h3>资料与保存</h3><p>官网版内置 16 条原料，部分成分为教学模拟值，严格模式可排除。原料库的“查看数据来源”提供详细出处和离线资料迁移方法。可在原料页查看原始链接。内置价格为演示数字，目标参考包括历史标准，示例配方未覆盖完整微量元素和维生素。使用前请按采购批次、现行要求及适用动物核对。计算在本机完成，配方和导入文件不会上传到服务器。隐私浏览结束或清除本站数据后，存档可能丢失，请定期导出 JSON 备份。</p></div>`,'',true)}



function action(a,k,e){
 const i=+k;
 switch(a){
 case 'shrimp':confirmD('载入四原料示例','用机榨花生饼、血球蛋白粉、豆粕和磷酸二氢钙检查幼虾料目标。会替换当前草稿，可在配方计算页撤销。',loadShrimp,'载入并试算');break;
 case 'rescope':remember();F().scope=k;render();solve();break;
 case 'zoopreset':chooseTarget(k);break;
 case 'biodata':bioOverview();break;
 case 'biocsv':exportBio();break;
 case 'bioall':commonView();break;
 case 'usebio':hard=true;go(1);break;
 case 'originhelp':originHelp();break;
 case 'editmissing':editMissing();break;
 case 'addprefs':suppPrefs();break;
 case 'prefsave':saveSuppPrefs();break;
 case 'suppdetail':showSupp(i);break;
 case 'suppcompare':pushComp(diagnosis.plans[i].res);closeD();break;
 case 'suppapply':loadF(diagnosis.plans[i].res);break;
 case 'supplist':displaySupp(true);break;
 case 'diagnosticcsv':exportDiagnosis();break;
 case 'fallbackadd':pushComp(diagnosis.q.res);break;
 case 'fallbackload':loadF(diagnosis.q.res);break;
 case 'page':go(i);break;
 case 'close':closeD();break;
 case 'yes':closeD();yes();break;
 case 'help':help();break;
 case 'rename':nameD('更改配方名称',F().name,'renamed');break;
 case 'renamed':if(!val('savename').trim())return toast('请填写名称');remember();F().name=val('savename').trim();F().example=false;closeD();render();break;
 case 'new':confirmD('新建空白配方','当前草稿将被替换，可以使用撤销按钮恢复。保存到“我的配方”的版本会保留。',()=>loadF({name:'新建配方',rows:[],balance:'',target:blankTarget()}),'开始新配方');break;
 case 'demo':confirmD('重新载入示例','当前草稿将被替换，已保存配方不会变动。',()=>loadF(demo()));break;
 case 'undo':if(!undoStack.length)return toast('还没有可以撤销的配方更改');let prev=undoStack.pop();if(prev._size){S.batch=prev._size[0];S.measure=prev._size[1];delete prev._size}S.f=prev;render();break;
 case 'basis':S.basis=k;render();break;
 case 'tab':tab=i;render();break;
 case 'norm':norm();break;
 case 'lock':remember();R()[i].lock=!R()[i].lock;if(R()[i].id===F().balance)F().balance='';proposal=null;render();break;
 case 'remove':if(R()[i].lock)return toast('请先解锁此行，再移除');remember();R().splice(i,1);balance();render();break;
 case 'rowmat':{let r=R()[i];editMat(r.id,r.mat);break}
 case 'unpin':if(R().some(r=>!item(r.id)))return toast('原库缺少该批次，请先导入完整原料库');confirmD('更新成分','将用本机原料库替换当前草稿中的存档成分，保留单价。',()=>{remember();R().forEach(r=>delete r.mat);render()});break;
 case 'add':addPicker();break;
 case 'quickadd':addIds([k]);break;
 case 'pickdone':addIds([...selected]);break;
 case 'newmat':editMat('');break;
 case 'editmat':editMat(k);break;
 case 'savemat':saveMat(false);break;
 case 'copymat':saveMat(true);break;
 case 'resetmat':resetMat(k);break;
 case 'syncprices':confirmD('同步单价','原料库可能包含演示价格。此操作将替换当前草稿中有对应记录的单价。',()=>{remember();R().forEach(r=>r.p=item(r.id)?.price??r.p);toast('已同步当前配方的单价');render()});break;
 case 'weights':massD();break;
 case 'massapply':massApply();break;
 case 'weigh':weightSheet();break;
 case 'sensitivity':sensitivity();break;
 case 'export':exportD();break;
 case 'print':closeD();window.print();break;
 case 'outcsv':exportF();break;
 case 'weighcsv':exportF(true);break;
 case 'compout':exportComparison();break;
 case 'dbcsv':csv('饲料原料库',[['原料','分类','演示或自设单价 元/kg',...raw.map(k=>titleK(k)+' '+u(k)),'来源','链接','备注','个人来源','加工特性','补录与估算依据（全部模式）'],...db().map(a=>[a.name,a.cat,a.price,...raw.map(k=>a.v[k]??''),a.src,a.url,a.note,a.userSource,a.tech,originText(a)])]);break;
 case 'dbout':download('原料库_V3.json',JSON.stringify({type:'feed-materials-v3',data:db()}));break;
 case 'backup':download('饲料配方完整备份_V3.json',JSON.stringify({type:'feed-workshop-v3',edition:'web-1',data:S}));break;
 case 'restore':importD('all');break;
 case 'importdb':importD('db');break;
 case 'save':if(!R().length)return toast('请先加入原料');nameD('保存配方副本',F().name,'saveok');break;
 case 'saveok':saveF(F(),val('savename'));break;
 case 'loadsaved':loadF(S.saved[i]);break;
 case 'delsaved':confirmD('删除存档','将删除本机的这一份存档，已加入比较的副本不受影响。',()=>{S.saved.splice(i,1);render()});break;
 case 'savegoal':nameD('另存为个人目标',F().target.name,'savegoalok');break;
 case 'savegoalok':saveGoal();break;
 case 'useplan':chooseTarget(S.plans[i].id);go(4);break;
 case 'delplan':confirmD('删除目标','只移除这套个人目标，已存配方的目标不变。',()=>{S.plans.splice(i,1);render()});break;
 case 'cleargoal':remember();F().target=blankTarget();render();break;
 case 'tbasis':if(F().target.basis!==k){let fn=()=>{remember();customGoal();F().target.basis=k;S.basis=k;if(k==='dm')delete F().target.ranges.dm;render()};if(Object.keys(F().target.ranges).length)confirmD('更改目标计量基础','将按'+basisName(k)+'基础解释原有目标数值，不自动换算。干基不另设干物质限值。仅切换显示口径请去配方计算页。',fn);else fn()}break;
 case 'addgoal':{let key=val('newGoalKey');remember();customGoal();F().target.ranges[key]=[null,null];render();el('g_'+key+'_0').focus();break}
 case 'dropgoal':remember();customGoal();delete F().target.ranges[k];render();break;
 case 'refcurrent':applyRef(EA.map(k=>calc().af[k]));break;
 case 'clearref':S.ref={};render();break;
 case 'setref':applyRef(EA.map(k=>num(val('ref_'+k))));break;
 case 'pasteaa':dialog('粘贴氨基酸组成','<p class="hint below">按以下顺序粘贴 10 个数，可用逗号、空格或换行分隔。<br>'+EA.map(titleK).join('、')+'</p><textarea class="wide" id="pasted" rows="4"></textarea>',btn('取消','close')+btn('载入参考模式','readpaste','check','primary'));break;
 case 'readpaste':applyRef(val('pasted').trim().split(/[，,、\s;；]+/).map(Number));break;
 case 'solve':solve();break;
 case 'adopt':if(proposal)loadF(proposal);break;
 case 'pushsolution':if(proposal)pushComp(proposal);break;
 case 'addcomp':pushComp(F());break;
 case 'cmptab':cmpTab=i;render();break;
 case 'series':gradient();break;
 case 'srdiag':inspectSeries(i);break;
 case 'srpreview':runSeries();break;
 case 'sraccept':if(!series.length)return toast('请先预览并确认有可行组');if(S.comp.length+series.length>20)return toast('比较组上限为 20，请先移除部分组');S.comp.push(...series.map(b=>snap(b)));closeD();cmpTab=0;render();break;
 case 'fromsaved':if(!S.saved.length)return toast('请先保存至少一份配方');dialog('选择存档',pick('fromid',S.saved.map((b,j)=>[j,b.name+' · '+b.date]),0),btn('加入比较','compchoose','plus','primary'));break;
 case 'compchoose':{let b=S.saved[+val('fromid')];closeD();pushComp(b);break}
 case 'compfrom':pushComp(S.saved[i]);break;
 case 'loadcomp':loadF(S.comp[i]);break;
 case 'savecomp':saveF(S.comp[i],S.comp[i].name);break;
 case 'dropcomp':S.comp.splice(i,1);render();break;
 case 'cmpname':nameD('修改比较组名称',S.comp[i].name,'rencomp',k);break;
 case 'rencomp':if(!val('savename').trim())return toast('名称不能为空');S.comp[i].name=val('savename').trim();closeD();render();break;
 case 'clearcomp':confirmD('清空比较组','操作不会影响“我的配方”中的存档。',()=>{S.comp=[];render()});break
 }}
document.addEventListener('click',e=>{let t=e.target.closest('[data-a]');if(t)action(t.dataset.a,t.dataset.k,t)});
document.addEventListener('focusin',e=>{let z=e.target;if(/^[xp]\d+$/.test(z.id)&&!z.readOnly){z.dataset.before=z.value;z.dataset.started='';z.select()}});
document.addEventListener('input',e=>{let z=e.target,id=z.id,v=z.value;
 if(/^([xp])\d+$/.test(id)&&!z.readOnly){if(v===''||!z.checkValidity())return;let k=id[0],i=+id.slice(1);if(!z.dataset.started){remember();z.dataset.started='1'}R()[i][k]=+v;if(k==='x')balance();live()}
 if(id==='batch'&&z.checkValidity()&&+v>0){S.batch=+v;live()}
 if(id.startsWith('v_'))z.dataset.manual='1';
 if(id==='query'){query=v;populate()}
 if(id.startsWith('mass_'))massTotal();
 if(id==='senpct')updateSensitivity();
 if(id.startsWith('sr')||id==='rates'){series=[];if(el('srout'))el('srout').innerHTML=''}
 if(['budget','tol'].includes(id)||id.startsWith('lim_'))clearResult()
});
document.addEventListener('change',e=>{let z=e.target,id=z.id,v=z.value;
 if(/^[xp]\d+$/.test(id)){if(!z.checkValidity()||v===''){let r=R()[+id.slice(1)];if(z.dataset.before!==undefined&&z.dataset.started)r[id[0]]=+z.dataset.before;z.value=fmt(r[id[0]],6);if(id[0]==='x')balance();live();toast('已保留有效数值，比例范围为 0–100%')}return}
 if(id==='batch'){if(!z.checkValidity()||+v<=0){z.value=S.batch;toast('配制量应大于零')}return}
 if(id==='measure'){S.measure=v;live()}
 if(id==='balance'){remember();F().balance=v;balance();render()}
 if(id==='preset')chooseTarget(v);
 if(id==='nunit'){if(tab===2)aaunit=v;else faunit=v;live()}
 if(id==='contrib'){contrib=v;live()}
 if(id==='coverage'){coverage=v;populate()}
 if(id==='plotKey'){plotKey=v;render()}
 if(id==='cat'||id==='sort'){if(id==='cat')filterCat=v;else sortBy=v;populate()}
 if(z.dataset.choose){if(z.checked)selected.add(z.dataset.choose);else selected.delete(z.dataset.choose);el('addn').textContent='添加所选（'+selected.size+'）'}
 if(id==='senid')updateSensitivity();
 if(id.startsWith('g_'))editGoalValue(z);
 if(id.startsWith('lim_')){let [,i,k]=id.split('_'),r=R()[+i];if(v===''||!z.checkValidity()||(k==='lo'?+v>r.hi:+v<r.lo)){z.value=r[k];toast('请输入有效范围，最少比例不可高于最多比例');return}remember();r[k]=+v;persist()}
 if(id==='scope'){remember();F().scope=v;clearResult();render()}
 if(id==='est'){remember();F().est=z.checked;clearResult();render()}
 if(id==='hard'){hard=z.checked;clearResult();render()}
 if(id==='mode'){if((page===4&&sampleOf(F().target))||bodyEnabled())setBodyField(id,v);else{mode=v;clearResult();render()}}
 if(id==='bioSample'||id==='aaSet')setBodyField(id,v)
 if(id.startsWith('iso_')){isos[id.slice(4)]=z.checked;clearResult();render()}
 if(id==='budget')budget=num(v);
 if(id==='tol')tol=num(v)??0;
 if(id==='import')ingest(z.files[0])
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='savename')el('modal').querySelector('.dfoot .primary').click()});
try{let d=JSON.parse(localStorage.getItem(storeKey));if(d){validate(d);S=d}}catch(err){console.warn('没有可载入的本地版本',err)}
render()
