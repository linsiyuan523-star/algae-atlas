Object.assign(icons,{
arr:'<path d="M3 12h17m-7-7 7 7-7 7"/>',
out:'<path d="M5 19 18.5 5.5M6 5h13v13"/>',
list:'<path d="M8 5h13M8 12h13M8 19h13M3 5h.8M3 12h.8M3 19h.8"/>',
check:'<path d="M4 12.5 9 18 20 6"/>',
note:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
xplus:'<path d="M4 12h16M12 4v16"/>',xminus:'<path d="M4 12h16"/>',
copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V3H3v13h2"/>'
})
const c=choose, lesson=Object.fromEntries(equipment.map(x=>[x[0],x]))
const labKeys=Object.keys(lesson)
let page="home",labType=0,answers={},doneSteps=[],pract=0,collabType=0,trans=50
const actualName=()=>c('广东海洋大学藻类团队','Algae Research Team · Guangdong Ocean University')
const two=i=>String(i).padStart(2,'0')
const labels={home:['首页','Home'],learning:navlearn,team:navteam,collab:navcol,overview:navres,training:['新生入门','Getting started'],practice:['易错题库','Practice'],privacy:['隐私说明','Privacy'],credits:navorigin}
const nameOf=k=>t(labels[k]||lesson[k]?.[1]||research[k]?.name||labels.home)
const refLink=(ref)=>ref?`<div class="ref flex">${icon('note')}${ext(ref[1],safe(ref[0])+icon('out'))}</div>`:''
const jump=(k,label=nameOf(k),cls='link')=>btn(k,label+icon('arr'),cls)
const crumbs=(...ids)=>`<nav class="trail" aria-label="${c('当前位置','Breadcrumb')}">${['home',...ids].map(k=>btn(k,nameOf(k))+icon('next')).join('')}<span aria-current="page">${nameOf(page)}</span></nav>`
const band=(k,sub,img,cta='',trail=[],tag='')=>`<section class="band band-${k}"><div class="backstage" aria-hidden="true">${img==='lab'?`<div class="labHalo"></div><div class="labMachine">${instrumentArt('scope')}</div>`:`<div class="shot shot-${img}" ${photo(img)}></div>`}</div><div class="wrap">${crumbs(...trail)}<div class="bandTitle"><h1>${nameOf(k)}</h1>${!lang&&tag?`<span class="enTag">${tag}</span>`:''}</div><p>${sub}</p>${cta}</div></section>`
const thumbnail=(id,cls='')=>`<button class="fullphoto ${cls}" data-photo="${id}" aria-label="${c('放大查看','Enlarge')} · ${t(media[id][0])}" ${photo(id)}><span>${icon('expand')}</span></button>`
const textbook=(num,title,body)=>`<div class="noteBlock"><span>${num}</span><div><h3>${title}</h3><p>${body}</p></div></div>`
const slimhead=(parent,side='')=>`<div class="slim split">${crumbs(...(parent?[parent]:[]))}${side}</div>`
const roll=(items,id)=>{let i=items.indexOf(id);return `<div class="turn flex">${btn(items.at(i-1),icon('prev')+c('上一个','Previous'))}<small>${two(i+1)} / ${two(items.length)}</small>${btn(items[(i+1)%items.length],c('下一个','Next')+icon('next'))}</div>`}
const tagLine=(msg)=>`<div class="caps">${msg}</div>`
const bottomLinks=arr=>`<div class="connections"><div class="wrap">${tagLine(c('继续探索','Explore further'))}<div class="jumpGrid">${arr.map(([k,sub])=>btn(k,`<span><strong>${nameOf(k)}</strong><small>${sub}</small></span>${icon('arr')}`,'split')).join('')}</div></div>`
