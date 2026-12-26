function oceanArt() {
  const prefix='seahelix'+(oceanArt.serial=(oceanArt.serial||0)+1)+'-'
  if (!oceanArt.svg) {
    const {sin,cos,max,min,acos,tan,PI}=Math,rad=PI/180
    const n=x=>Math.round(x*10)/10
    const cx=397,cy=186,R=166,lat=13*rad
    const center=cx+' '+cy
    const xy=(lon,phi)=>{
      const a=(lon-134)*rad,b=phi*rad
      return n(cx+R*cos(b)*sin(a))+','+n(cy-R*(cos(lat)*sin(b)-sin(lat)*cos(b)*cos(a)))
    }
    const land=[
      [38,59,43,64,43,69,51,67,61,69,67,67,68,72,71,73,73,67,76,70,82,73,88,73,94,76,104,78,115,74,119,73,112,72,126,72,132,70,138,72,149,71,154,72,161,69,170,70,177,69,181,66,190,66,190,64,183,64,180,62,172,61,168,60,163,57,162,54,158,51,155,51,156,56,161,61,159,62,153,60,150,59,144,60,140,58,137,55,141,53,140,48,135,44,131,43,129,41,130,37,127,34,126,35,126,39,124,40,121,39,122,40,119,40,118,38,122,37,120,35,120,33,122,31,121,28,119,25,116,23,112,22,109,21,108,22,106,20,109,16,109,12,105,9,105,11,100,14,100,9,104,3,103,1,100,4,99,9,97,17,95,16,93,19,91,22,88,22,85,20,83,17,80,14,78,8,76,9,74,14,72,20,69,22,67,25,63,25,59,25,55,27,49,30,48,29,52,25,56,26,59,23,54,17,48,14,46,14,45,24,43,34,41,43],
      [141,54,143,54,143,49,142,46],[142,46,146,44,143,42,140,43],[140,42,142,40,141,37,139,35,136,34,132,34,130,33,131,35,136,36,139,38],[129,33,132,33,131,31,130,31],[120,22,120,24,122,25,122,23],[109,18,109,20,111,20,111,19],[80,10,82,8,81,6,79,7],
      [95,6,99,5,103,1,106,-3,105,-6,101,-3,98,1],[105,-6,111,-7,115,-8,113,-9,107,-8],[109,2,113,4,117,7,119,4,117,1,116,-4,111,-3],[119,18,122,18,123,14,124,12,121,14],[122,11,124,12,125,10,124,9],[122,7,126,9,126,6,123,5],[119,-3,120,1,125,2,122,0,121,-2,123,-5,120,-5],[124,-9,128,-8,126,-10,123,-10],
      [130,0,133,0,135,-3,139,-2,145,-4,150,-7,151,-10,148,-10,145,-7,142,-9,138,-8,137,-5,133,-4,134,-2],
      [113,-22,116,-20,121,-18,123,-14,126,-13,129,-15,131,-12,136,-12,135,-15,138,-17,140,-17,142,-11,145,-15,147,-19,150,-21,153,-26,152,-30,150,-34,149,-37,146,-39,142,-38,138,-36,137,-33,135,-35,132,-32,128,-31,125,-33,120,-34,116,-35,114,-32,114,-27],[145,-40,148,-41,147,-44,145,-43],
      [166,-46,169,-44,173,-41,175,-41,171,-45,168,-47],[174,-41,174,-37,172,-34,176,-37,179,-38,176,-41],[165,-20,167,-21,168,-23,166,-22],
      [193,66,197,67,194,70,204,72,214,70,224,69,236,65,231,57,227,53,223,57,217,59,210,60,206,58,200,56,196,55,204,59,201,61,197,63],
      [45,12,51,12,49,7,48,6,46,8],[45,25,46,16,45,14,43,14,42,23]
    ]
    const shore=land.map(poly=>{
      let d='M'
      for(let i=0;i<poly.length;i+=2)d+=xy(poly[i],poly[i+1])+' '
      return d+'Z'
    }).join('')
    let grid=''
    for(let j=-75;j<=75;j+=15){
      const a=j*rad,b=acos(min(1,max(-1,-tan(a)*tan(lat)))),x=R*cos(a)*sin(b),y=cy-R*(sin(a)*cos(lat)-sin(lat)*cos(a)*cos(b))
      grid+='M'+n(cx-x)+','+n(y)+'A'+n(R*cos(a))+' '+n(R*cos(a)*sin(lat))+' 0 '+(b>PI/2?1:0)+' 0 '+n(cx+x)+' '+n(y)
    }
    for(let i=-165;i<=180;i+=15){
      let draw=false
      for(let j=-90;j<=90;j+=7.5){
        const vis=sin(j*rad)*sin(lat)+cos(j*rad)*cos(lat)*cos(i*rad)>=0
        if(vis)grid+=(draw?'L':'M')+xy(i+134,j)
        draw=vis
      }
    }
    let seed=309
    const rn=()=>((seed=seed*16807%2147483647)/2147483647)
    let dust='',glints=''
    for(let j=0;j<196;j++){
      const x=n(rn()*800),y=n(rn()*400),r=n(rn()**3*1.8+.35)
      dust+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" opacity="'+n(.12+.48*rn())+'"/>'
      if(j%16===0)glints+='<use href="#__o__spark" x="'+x+'" y="'+y+'"/>'
    }
    let front='',back='',bases='',lites='',shadows=''
    const phase=x=>(x-5)/46
    const axis=x=>244+32*sin((x+26)/133)
    const size=x=>46+9*cos(x/130)
    const amp=(x,s)=>axis(x)+s*size(x)*sin(phase(x))
    const pt=(x,s)=>n(x)+','+n(amp(x,s))
    for(let i=-1;i<7;i++){
      const xo=5+(i-.5)*PI*46,xe=xo+PI*46
      for(const s of [-1,1]){
        const near=(i%2===0?1:-1)===s,clr=s>0?'a':'b'
        let d='M'+pt(xo,s)
        for(let j=1;j<=12;j++){
          const dx=(xe-xo)/12,a=xo+(j-1)*dx,b=a+dx
          d+='Q'+n((a+b)/2)+','+n(2*amp((a+b)/2,s)-(amp(a,s)+amp(b,s))/2)+' '+pt(b,s)
        }
        let strand='<path d="'+d+'" stroke="url(#__o__'+clr+(near?'1':'0')+')" stroke-width="'+(near?8:5)+'"/>'
        if(near){shadows+='<path d="'+d+'" stroke="#023535" stroke-width="12" opacity=".46"/>';front+=strand+'<path d="'+d+'" stroke="#edfff4" opacity=".53" stroke-width="1.6" transform="translate(0,-2)"/>'}
        else back+=strand
      }
    }
    for(let x=-36;x<860;x+=11.1){
      if(Math.abs(sin(phase(x)))<.12)continue
      const yy=axis(x),a=amp(x,1),b=amp(x,-1),f=n(x),m=n(yy),q=n(x-3),k=n(x+3)
      bases+='<path d="M'+q+' '+n(amp(x-3,1))+'L'+f+' '+m+'" stroke="#9cebd8"/><path d="M'+f+' '+m+'L'+k+' '+n(amp(x+3,-1))+'" stroke="#e5ce89"/>'
      if(rn()>.48)lites+='<circle cx="'+f+'" cy="'+n(cos(phase(x))>0?a:b)+'" r="3.2" fill="#f9ffdc"/>'
    }
    oceanArt.svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="__o__bg" cx="49%" cy="39%" r="66%"><stop stop-color="#16877e"/><stop offset=".44" stop-color="#095854"/><stop offset="1" stop-color="#031c28"/></radialGradient>
      <radialGradient id="__o__ocean" cx="54%" cy="53%" r="54%"><stop stop-color="#064347"/><stop offset=".68" stop-color="#0b5e60"/><stop offset=".87" stop-color="#258c84"/><stop offset=".94" stop-color="#77dbc0"/><stop offset="1" stop-color="#2c8987"/></radialGradient>
      <linearGradient id="__o__shade" x1=".45" x2=".58" y1=".32" y2="1"><stop stop-color="#011725" stop-opacity="0"/><stop offset="1" stop-color="#011824" stop-opacity=".78"/></linearGradient>
      <linearGradient id="__o__a1" x1="0" x2="1"><stop stop-color="#36ab9c"/><stop offset=".5" stop-color="#bdffda"/><stop offset="1" stop-color="#329a9b"/></linearGradient>
      <linearGradient id="__o__b1" x1="0" x2="1"><stop stop-color="#c1995a"/><stop offset=".5" stop-color="#fff5bb"/><stop offset="1" stop-color="#b9a16e"/></linearGradient>
      <linearGradient id="__o__a0"><stop stop-color="#3f9f93"/><stop offset=".5" stop-color="#246561"/><stop offset="1" stop-color="#399b91"/></linearGradient>
      <linearGradient id="__o__b0"><stop stop-color="#dcba78"/><stop offset=".5" stop-color="#8f7e56"/><stop offset="1" stop-color="#c8ac70"/></linearGradient>
      <radialGradient id="__o__flare"><stop stop-color="#ffffe5"/><stop offset=".16" stop-color="#cbffd9" stop-opacity=".8"/><stop offset=".5" stop-color="#85ffcf" stop-opacity=".25"/><stop offset="1" stop-color="#9bfed9" stop-opacity="0"/></radialGradient>
      <g id="__o__spark"><circle r="16" fill="url(#__o__flare)"/><circle r="1.9" fill="#ffffe8"/></g>
      <pattern id="__o__land" patternUnits="userSpaceOnUse" width="5.6" height="9.7" x="0" y="0"><circle r="1.71" cx="2.8" cy="2.4" fill="#bff5cf"/><circle r="1.71" cx="0" cy="7.25" fill="#a2f1d5"/><circle r="1.71" cx="5.6" cy="7.25" fill="#a2f1d5"/></pattern>
      <clipPath id="__o__sphere"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath>
    </defs>
    <path fill="url(#__o__bg)" d="M0 0H800V400H0Z"/>
    <g fill="#d0ffe5">${dust}</g><g opacity=".6">${glints}</g>
    <g stroke="#70f1d1" fill="none" transform="rotate(-12 ${center})">
      <circle cx="${cx}" cy="${cy}" r="179" opacity=".45"/>
      <circle cx="${cx}" cy="${cy}" r="188" stroke-dasharray="1 6" stroke-width="5" opacity=".34"/>
      <circle cx="${cx}" cy="${cy}" r="220" opacity=".18"/>
      <ellipse cx="${cx}" cy="${cy}" rx="378" ry="92" opacity=".42"/>
      <ellipse cx="${cx}" cy="${cy}" rx="330" ry="163" opacity=".32" transform="rotate(36 ${center})"/>
      <ellipse cx="${cx}" cy="${cy}" rx="325" ry="116" stroke-dasharray="2 6" opacity=".6" transform="rotate(39 ${center})"/>
    </g>
    <g transform="rotate(-8 ${center})" clip-path="url(#__o__sphere)">
      <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#__o__ocean)"/>
      <path d="${grid}" fill="none" stroke="#91dfcc" opacity=".38" stroke-width=".8"/>
      <path d="${shore}" fill="url(#__o__land)" stroke="#d9ffd3" stroke-opacity=".47" stroke-width="1"/>
      <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#__o__shade)"/>
    </g>
    <circle cx="${cx}" cy="${cy}" r="${R}" stroke="#c1f9e4" stroke-opacity=".86" fill="none" stroke-width="1.5"/>
    <path d="M45 291Q397 -10 742 138M105 116Q375 329 718 242M183 151Q460 4 620 123" stroke="#cbffd8" stroke-opacity=".42" stroke-width="1" fill="none"/>
    <g><use href="#__o__spark" x="231" y="178"/><use href="#__o__spark" x="379" y="21"/><use href="#__o__spark" x="548" y="117"/></g>
    <g transform="rotate(-5 400 244)" fill="none" stroke-linecap="round" stroke-linejoin="round">
      ${shadows}${back}<g opacity=".73" stroke-width="3.2">${bases}</g>${front}${lites}
    </g></svg>`
  }
  return oceanArt.svg.replaceAll('__o__',prefix)
}
