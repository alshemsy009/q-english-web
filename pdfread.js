/* Reads a text PDF inside the app (no internet) and turns an English exam paper into the app's own sections.
   PdfRead.read(Uint8Array) -> [{w,h,lines:[{y,size,segs:[{x,x2,t}]}],images:[{x,y,w,h,blob()}]}]
   PdfRead.exam(pages)      -> [{head,secs,images...}], one for each paper in the file */
(()=>{
const MAXPAGES=12;
/* ---------- objects ---------- */
const WS=/[\s\0]/;
class Name{constructor(n){this.n=n}}
class Ref{constructor(r){this.r=r}}
class Op{constructor(o){this.o=o}}
const END={};
class Lex{
  constructor(s,p=0){this.s=s;this.p=p}
  skip(){const s=this.s;for(;;){while(this.p<s.length&&WS.test(s[this.p]))this.p++;if(s[this.p]!=='%')return;while(this.p<s.length&&s[this.p]!=='\n'&&s[this.p]!=='\r')this.p++}}
  next(){
    this.skip();const s=this.s,c=s[this.p];
    if(c===undefined)return END;
    if(c==='/'){let e=this.p+1;while(e<s.length&&!/[\s\0()<>\[\]{}\/%]/.test(s[e]))e++;const n=s.slice(this.p+1,e);this.p=e;return new Name(n.replace(/#([0-9a-f]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16))))}
    if(c==='(')return this.str();
    if(c==='<'){
      if(s[this.p+1]==='<'){this.p+=2;const d={};for(;;){const k=this.next();if(k===END||k instanceof Op&&k.o==='>>')return d;if(!(k instanceof Name))continue;const v=this.val();if(v===END||v instanceof Op&&v.o==='>>')return d;d[k.n]=v}}
      const e=s.indexOf('>',this.p);let h=s.slice(this.p+1,e<0?s.length:e).replace(/[^0-9a-f]/gi,'');this.p=e<0?s.length:e+1;if(h.length%2)h+='0';return h.replace(/../g,x=>String.fromCharCode(parseInt(x,16)));
    }
    if(c==='>'&&s[this.p+1]==='>'){this.p+=2;return new Op('>>')}
    if(c==='['){this.p++;const a=[];for(;;){const v=this.val();if(v===END||v instanceof Op&&v.o===']')return a;a.push(v)}}
    if(c===']'||c==='{'||c==='}'||c==='>'||c===')'){this.p++;return new Op(c)}
    let e=this.p;while(e<s.length&&!/[\s\0()<>\[\]{}\/%]/.test(s[e]))e++;
    const w=s.slice(this.p,e);this.p=e;
    if(/^[+-]*(\d+\.?\d*|\.\d+)/.test(w))return parseFloat(w.replace(/^[+-]*-/,'-').replace(/^\+/,''))||0;
    return w==='true'?true:w==='false'?false:w==='null'?null:new Op(w);
  }
  val(){const v=this.next();if(typeof v==='number'&&Number.isInteger(v)&&v>=0){const m=/^[\s\0]+(\d+)[\s\0]+R(?![A-Za-z])/.exec(this.s.substr(this.p,24));if(m){this.p+=m[0].length;return new Ref(v)}}return v}
  str(){const s=this.s;let o='',d=1,i=this.p+1;
    for(;i<s.length;i++){const c=s[i];
      if(c==='\\'){const n=s[++i],k='nrtbf'.indexOf(n);
        if(k>=0&&n)o+='\n\r\t\b\f'[k];else if(n>='0'&&n<='7'){let v=n;while(v.length<3&&s[i+1]>='0'&&s[i+1]<='7')v+=s[++i];o+=String.fromCharCode(parseInt(v,8)&255)}
        else if(n==='\r'){if(s[i+1]==='\n')i++}else if(n!=='\n')o+=n??''}
      else if(c==='('){d++;o+=c}else if(c===')'){if(!--d)break;o+=c}else o+=c}
    this.p=i+1;return o}
}
const bin=u=>{let o='';for(let i=0;i<u.length;i+=32768)o+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return o};
const bytes=s=>{const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u};
async function inflate(u,kind='deflate'){
  const d=new DecompressionStream(kind),w=d.writable.getWriter(),r=d.readable.getReader(),out=[];let n=0;
  w.write(u).catch(()=>{});w.close().catch(()=>{});
  try{for(;;){const{done,value}=await r.read();if(done)break;out.push(value);n+=value.length;if(n>6e7)break}}catch(e){/* rubbish after the data: keep what came out */}
  if(!n&&kind==='deflate')return inflate(u.subarray(2),'deflate-raw');
  const b=new Uint8Array(n);let p=0;for(const c of out){b.set(c,p);p+=c.length}return b;
}
function unpredict(u,p){
  const pr=p.Predictor||1;if(pr<10)return u;
  const bpp=Math.max(1,(p.Colors||1)*(p.BitsPerComponent||8)>>3),row=((p.Columns||1)*(p.Colors||1)*(p.BitsPerComponent||8)+7)>>3,n=Math.floor(u.length/(row+1)),o=new Uint8Array(n*row);
  for(let y=0;y<n;y++){const t=u[y*(row+1)];for(let x=0;x<row;x++){
    const a=x>=bpp?o[y*row+x-bpp]:0,b=y?o[(y-1)*row+x]:0,c=x>=bpp&&y?o[(y-1)*row+x-bpp]:0;let v=u[y*(row+1)+1+x];
    if(t===1)v+=a;else if(t===2)v+=b;else if(t===3)v+=(a+b)>>1;else if(t===4){const q=a+b-c,pa=Math.abs(q-a),pb=Math.abs(q-b),pc=Math.abs(q-c);v+=pa<=pb&&pa<=pc?a:pb<=pc?b:c}
    o[y*row+x]=v}}
  return o;
}
class Doc{
  constructor(u){this.u=u;this.s=bin(u);this.o=new Map()}
  get(v){for(let i=0;v instanceof Ref&&i<20;i++)v=this.o.get(v.r)??null;return v}
  async open(){
    const s=this.s,re=/(\d+)[\s\0]+(\d+)[\s\0]+obj\b/g;let m;const packs=[];
    if(!s.slice(0,1100).includes('%PDF'))throw new Error('notpdf');
    while(m=re.exec(s)){
      const l=new Lex(s,re.lastIndex),v=l.val(),n=+m[1];re.lastIndex=l.p;
      if(v&&typeof v==='object'&&!Array.isArray(v)){
        const st=/^[\s\0]*stream(\r\n|\n|\r)/.exec(s.substr(l.p,40));
        if(st){const a=l.p+st[0].length,len=typeof v.Length==='number'&&/^\s*endstream/.test(s.substr(a+v.Length,20))?v.Length:-1;
          let e=len>=0?a+len:s.indexOf('endstream',a);if(e<0)e=s.length;v.$a=a;v.$e=e;re.lastIndex=e}
        if(v.Type instanceof Name&&v.Type.n==='ObjStm')packs.push(v);
      }
      this.o.set(n,v);
    }
    if(/\/Encrypt[\s\0]+\d+[\s\0]+\d+[\s\0]+R/.test(s)||[...this.o.values()].some(v=>v&&v.Encrypt))throw new Error('locked');
    for(const v of packs){const t=bin(await this.data(v)),l=new Lex(t),h=[];for(let i=0;i<this.get(v.N);i++)h.push([l.next(),l.next()]);
      for(const[n,p]of h)if(!this.o.has(n))this.o.set(n,new Lex(t,this.get(v.First)+p).val())}
    let root=null;for(const v of this.o.values())if(v&&v.Type instanceof Name&&v.Type.n==='Catalog')root=v;
    if(!root)throw new Error('broken');
    const pages=[],seen=new Set(),walk=(r,inh)=>{const p=this.get(r);if(!p||seen.has(p)||pages.length>=MAXPAGES)return;seen.add(p);
      const q={Resources:p.Resources??inh.Resources,MediaBox:p.MediaBox??inh.MediaBox};
      const k=this.get(p.Kids);if(k)k.forEach(x=>walk(x,q));else pages.push({...p,...q})};
    walk(root.Pages,{});return pages;
  }
  async data(v,keepImage){
    let u=this.u&&v.$s==null?this.u.subarray(v.$a,v.$e):null;
    let f=this.get(v.Filter);f=f?(Array.isArray(f)?f:[f]).map(x=>this.get(x).n):[];
    let p=this.get(v.DecodeParms);p=Array.isArray(p)?p:[p];
    for(let i=0;i<f.length;i++){
      if(f[i]==='FlateDecode'||f[i]==='Fl'){u=await inflate(u);const q=this.get(p[i]);if(q)u=unpredict(u,q)}
      else if(f[i]==='ASCII85Decode'||f[i]==='A85'){let o=[],b=[];for(const c of bin(u)){if(c==='~')break;if(c==='z'){o.push(0,0,0,0);continue}if(c<'!'||c>'u')continue;b.push(c.charCodeAt(0)-33);if(b.length===5){let n=b.reduce((a,x)=>a*85+x,0);o.push(n/16777216&255,n>>16&255,n>>8&255,n&255);b=[]}}
        if(b.length>1){const k=b.length;while(b.length<5)b.push(84);const n=b.reduce((a,x)=>a*85+x,0);o.push(...[n/16777216&255,n>>16&255,n>>8&255,n&255].slice(0,k-1))}u=Uint8Array.from(o)}
      else if(f[i]==='ASCIIHexDecode'||f[i]==='AHx')u=bytes(new Lex('<'+bin(u).split('>')[0]+'>').next());
      else if(f[i]==='DCTDecode'||f[i]==='DCT'){if(keepImage)return{jpeg:u};return new Uint8Array()}
      else{if(keepImage)return null;return new Uint8Array()}
    }
    return keepImage?{raw:u}:u;
  }
}
/* ---------- fonts ---------- */
const GN={space:' ',exclam:'!',quotedbl:'"',numbersign:'#',dollar:'$',percent:'%',ampersand:'&',quotesingle:"'",parenleft:'(',parenright:')',asterisk:'*',plus:'+',comma:',',hyphen:'-',minus:'-',period:'.',slash:'/',zero:'0',one:'1',two:'2',three:'3',four:'4',five:'5',six:'6',seven:'7',eight:'8',nine:'9',colon:':',semicolon:';',less:'<',equal:'=',greater:'>',question:'?',at:'@',bracketleft:'[',backslash:'\\',bracketright:']',underscore:'_',quoteleft:'‘',quoteright:'’',quotedblleft:'“',quotedblright:'”',braceleft:'{',bar:'|',braceright:'}',endash:'–',emdash:'—',ellipsis:'…',bullet:'•',fi:'fi',fl:'fl',ff:'ff',ffi:'ffi',ffl:'ffl',eacute:'é',nbspace:' '};
const gname=n=>GN[n]??(n.length===1?n:/^uni[0-9A-F]{4}/i.test(n)?String.fromCharCode(parseInt(n.substr(3,4),16)):/^u[0-9A-F]{4,5}$/i.test(n)?String.fromCodePoint(parseInt(n.slice(1),16)):'');
const u16=s=>{let o='';for(let i=0;i+1<s.length;i+=2)o+=String.fromCharCode(s.charCodeAt(i)<<8|s.charCodeAt(i+1));return o};
const num=s=>{let n=0;for(let i=0;i<s.length;i++)n=n*256+s.charCodeAt(i);return n};
function cmap(t){
  const m=new Map(),l=new Lex(t);let a=[];
  for(;;){const v=l.next();if(v===END)return m;
    if(!(v instanceof Op)){a.push(v);continue}
    if(v.o==='endbfchar')for(let i=0;i+1<a.length;i+=2)m.set(num(a[i]),u16(a[i+1]));
    if(v.o==='endbfrange')for(let i=0;i+2<a.length;i+=3){const s=num(a[i]),e=Math.min(num(a[i+1]),s+65535),d=a[i+2];
      for(let c=s;c<=e;c++){if(Array.isArray(d)){if(d[c-s]!=null)m.set(c,u16(d[c-s]))}else{const b=u16(d);m.set(c,b.slice(0,-1)+String.fromCharCode(b.charCodeAt(b.length-1)+c-s))}}}
    a=[]}
}
async function font(doc,f){
  const g=v=>doc.get(v),tu=g(f.ToUnicode),map=tu&&tu.$a!=null?cmap(bin(await doc.data(tu))):null,sub=g(f.Subtype);
  if(sub&&sub.n==='Type0'){
    const d=g(g(f.DescendantFonts)[0]),w=new Map(),W=g(d.W)||[],dw=g(d.DW)??1000;
    for(let i=0;i<W.length;){const a=g(W[i]),b=g(W[i+1]);if(Array.isArray(b)){b.forEach((x,k)=>w.set(a+k,g(x)));i+=2}else{for(let c=a;c<=b;c++)w.set(c,g(W[i+2]));i+=3}}
    return{two:true,u:c=>map?map.get(c)??'':'',w:c=>(w.get(c)??dw)/1000};
  }
  let e=g(f.Encoding),base='windows-1252';const diff={};
  if(e&&!(e instanceof Name)){let c=0;for(const x of g(e.Differences)||[]){const v=g(x);if(typeof v==='number')c=v;else if(v instanceof Name)diff[c++]=gname(v.n)}e=g(e.BaseEncoding)}
  if(e instanceof Name&&e.n==='MacRomanEncoding')base='macintosh';
  const tab=new TextDecoder(base).decode(Uint8Array.from({length:256},(_,i)=>i)),fc=g(f.FirstChar)||0,W=g(f.Widths),k=sub&&sub.n==='Type3'?Math.abs((g(f.FontMatrix)||[.001])[0]):.001;
  return{two:false,u:c=>map&&map.has(c)?map.get(c):diff[c]??tab[c],w:c=>W&&W[c-fc]!=null?g(W[c-fc])*k:.5};
}
/* ---------- page ---------- */
const mul=(a,b)=>[a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3],a[4]*b[0]+a[5]*b[2]+b[4],a[4]*b[1]+a[5]*b[3]+b[5]];
async function run(doc,code,res,ctm,out,depth){
  const g=v=>doc.get(v),l=new Lex(code),R=g(res)||{},F=g(R.Font)||{},X=g(R.XObject)||{};
  let a=[],st={m:ctm,f:null,z:1,c:0,w:0,h:1,l:0,r:0};const stack=[];let tm=[1,0,0,1,0,0],lm=tm;
  const show=s=>{const f=st.f;if(!f||typeof s!=='string')return;
    for(let i=0;i<s.length;i+=f.two?2:1){
      const c=f.two?s.charCodeAt(i)<<8|s.charCodeAt(i+1):s.charCodeAt(i),adv=(f.w(c)*st.z+st.c+(!f.two&&c===32?st.w:0))*st.h,t=mul([1,0,0,1,0,st.r],mul(tm,st.m)),k=Math.hypot(t[0],t[1]);
      let u=f.u(c).normalize('NFKC');if(u.length>1&&AR.test(u))u=[...u].reverse().join('');
      if(u&&Math.abs(t[1])<Math.abs(t[0])*.3)out.glyphs.push({x:t[4],y:t[5],w:f.w(c)*st.z*st.h*k,z:st.z*Math.hypot(t[2],t[3]),t:u});
      tm=mul([1,0,0,1,adv,0],tm)}};
  const move=(x,y)=>{lm=mul([1,0,0,1,x,y],lm);tm=lm};
  for(;;){
    const v=l.next();if(v===END)break;
    if(!(v instanceof Op)){a.push(v);if(a.length>4000)a=[];continue}
    switch(v.o){
      case'q':stack.push({...st});break;case'Q':if(stack.length)st=stack.pop();break;
      case'cm':st.m=mul(a,st.m);break;case'BT':tm=lm=[1,0,0,1,0,0];break;
      case'Tf':{const n=a[0]&&a[0].n,d=g(F[n]);if(d){if(!d.$f)d.$f=await font(doc,d).catch(()=>null);st.f=d.$f}else st.f=null;st.z=a[1]||1;break}
      case'Td':move(a[0],a[1]);break;case'TD':st.l=-a[1];move(a[0],a[1]);break;case'Tm':lm=tm=a.slice(0,6);break;case'T*':move(0,-st.l);break;
      case'Tc':st.c=a[0];break;case'Tw':st.w=a[0];break;case'Tz':st.h=a[0]/100;break;case'TL':st.l=a[0];break;case'Ts':st.r=a[0];break;
      case'Tj':show(a[0]);break;case"'":move(0,-st.l);show(a[0]);break;case'"':st.w=a[0];st.c=a[1];move(0,-st.l);show(a[2]);break;
      case'TJ':for(const x of a[0]||[])if(typeof x==='number')tm=mul([1,0,0,1,-x/1000*st.z*st.h,0],tm);else show(x);break;
      case'BI':{const m=/\sEI(?=\s|$)/g;m.lastIndex=l.p;const e=m.exec(code);l.p=e?e.index+3:code.length;break}
      case'Do':{const x=g(X[a[0]&&a[0].n]);if(!x||x.$a==null)break;const k=g(x.Subtype)?.n;
        if(k==='Image'){const m=st.m,xs=[m[4],m[4]+m[0],m[4]+m[2],m[4]+m[0]+m[2]],ys=[m[5],m[5]+m[1],m[5]+m[3],m[5]+m[1]+m[3]],x0=Math.min(...xs),y0=Math.max(...ys);out.images.push({x:x0,y:y0,w:Math.max(...xs)-x0,h:y0-Math.min(...ys),o:x})}
        else if(k==='Form'&&depth<6)await run(doc,bin(await doc.data(x)),x.Resources??res,mul((g(x.Matrix)||[1,0,0,1,0,0]).map(g),st.m),out,depth+1);break}
    }
    a=[];
  }
}
const AR=/[\u0600-\u06ff]/;
function lines(gl){
  gl.sort((a,b)=>b.y-a.y||a.x-b.x);const rows=[];
  for(const c of gl){if(!c.t.trim()&&c.t!==' ')continue;const r=rows.find(r=>Math.abs(r.y-c.y)<Math.max(2,Math.min(r.z,c.z)*.38));if(r){r.g.push(c);if(c.t.trim()&&c.z>r.z)r.z=c.z}else rows.push({y:c.y,z:c.z,g:[c]})}
  rows.sort((a,b)=>b.y-a.y);
  for(let i=rows.length-2;i>=0;i--){const a=rows[i],b=rows[i+1];if(a.z<b.z*.8&&a.y-b.y<b.z*.75&&/^(st|nd|rd|th)+$/i.test(a.g.slice().sort((p,q)=>p.x-q.x).map(c=>c.t.trim()).join(''))){b.g.push(...a.g);rows.splice(i,1)}} // 5th, 1st
  return rows.map(r=>{
    const g=r.g.filter(c=>c.t.trim()).sort((a,b)=>a.x-b.x),segs=[];let s=null,p=null;
    for(const c of g){
      if(p&&p.t===c.t&&Math.abs(p.x-c.x)<c.z*.08)continue; // bold drawn twice
      const gap=p?c.x-p.x-p.w:0;
      if(!s||gap>c.z*1.6){s={x:c.x,x2:c.x+c.w,t:c.t};segs.push(s)}
      else{const sp=gap>c.z*.14||r.g.some(q=>q.t===' '&&q.x>p.x&&q.x<c.x+.01&&q.x+q.w>p.x+p.w*.5);s.t+=(sp?' ':'')+c.t;s.x2=c.x+c.w}
      p=c;
    }
    for(const s of segs)if(AR.test(s.t)&&/[A-Za-z]/.test(s.t))s.t=s.t.replace(/[\u0600-\u06ff](?:[\u0600-\u06ff\s]*[\u0600-\u06ff])?/g,x=>[...x].reverse().join(''));else if(AR.test(s.t))s.t=[...s.t].reverse().join('').replace(/[A-Za-z0-9][A-Za-z0-9.:,' ]*[A-Za-z0-9]/g,x=>[...x].reverse().join('')).replace(/[()\[\]]/g,x=>({'(':')',')':'(','[':']',']':'['}[x]));
    return{y:r.y,size:r.z,segs};
  }).filter(r=>r.segs.length);
}
async function picture(doc,o){
  const g=v=>doc.get(v),w=g(o.Width),h=g(o.Height);if(!w||!h||w*h>4e7)return null;
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d'),d=await doc.data(o,true);if(!d)return null;
  const paint=async(d,o,x)=>{
    if(d.jpeg){const u=URL.createObjectURL(new Blob([d.jpeg],{type:'image/jpeg'}));try{const i=new Image();i.src=u;await i.decode();x.drawImage(i,0,0,w,h)}finally{URL.revokeObjectURL(u)}return true}
    const W=g(o.Width),H=g(o.Height),bits=g(o.BitsPerComponent)||(g(o.ImageMask)?1:8);let cs=g(o.ColorSpace),pal=null,n;
    if(Array.isArray(cs)&&g(cs[0]).n==='Indexed'){const b=g(cs[1]);pal=g(cs[3]);if(pal&&pal.$a!=null)pal=bin(await doc.data(pal));pal={s:pal,n:Array.isArray(b)&&g(b[0]).n==='ICCBased'?g(g(b[1]).N):b instanceof Name&&b.n==='DeviceGray'?1:b instanceof Name&&b.n==='DeviceCMYK'?4:3};n=1}
    else if(Array.isArray(cs))n=g(cs[0]).n==='ICCBased'?g(g(cs[1]).N):g(cs[0]).n==='CalRGB'||g(cs[0]).n==='Lab'?3:1;else n=!cs?1:cs.n==='DeviceRGB'?3:cs.n==='DeviceCMYK'?4:1;
    if(bits===16||bits<8&&n>1)return false;
    const u=d.raw,row=(W*n*bits+7)>>3,im=new ImageData(W,H),q=im.data;
    for(let y=0;y<H;y++)for(let i=0;i<W;i++){let v=[];
      if(bits===8)for(let k=0;k<n;k++)v.push(u[y*row+i*n+k]);else{const b=u[y*row+(i*bits>>3)]>>(8-bits-(i*bits&7))&((1<<bits)-1);v=[pal?b:b*255/((1<<bits)-1)]}
      if(pal)v=Array.from({length:pal.n},(_,k)=>pal.s.charCodeAt(v[0]*pal.n+k));
      if(v.length===4)v=[0,1,2].map(k=>(255-v[k])*(255-v[3])/255);const p=(y*W+i)*4;q[p]=v[0];q[p+1]=v[1]??v[0];q[p+2]=v[2]??v[0];q[p+3]=255}
    const t=document.createElement('canvas');t.width=W;t.height=H;t.getContext('2d').putImageData(im,0,0);x.drawImage(t,0,0,w,h);return true};
  if(!await paint(d,o,x))return null;
  const m=g(o.SMask);
  if(m&&m.$a!=null){const e=await doc.data(m,true);if(e){const k=document.createElement('canvas');k.width=w;k.height=h;const y=k.getContext('2d',{willReadFrequently:true});if(await paint(e,m,y)){const A=y.getImageData(0,0,w,h).data,B=x.getImageData(0,0,w,h);for(let i=0;i<A.length;i+=4)B.data[i+3]=A[i];x.putImageData(B,0,0)}}}
  return new Promise(r=>c.toBlob(r,'image/png'));
}
async function read(u){
  if(typeof DecompressionStream==='undefined')throw new Error('oldphone');
  const doc=new Doc(u),out=[];
  for(const p of await doc.open()){
    const c=doc.get(p.Contents),o={glyphs:[],images:[]};let code='';
    for(const x of Array.isArray(c)?c:[c]){const v=doc.get(x);if(v&&v.$a!=null)code+=bin(await doc.data(v))+'\n'}
    await run(doc,code,p.Resources,[1,0,0,1,0,0],o,0);
    const b=(doc.get(p.MediaBox)||[0,0,595,842]).map(x=>doc.get(x));
    out.push({w:b[2]-b[0],h:b[3]-b[1],lines:lines(o.glyphs),images:o.images.map(i=>({x:i.x,y:i.y,w:i.w,h:i.h,blob:()=>picture(doc,i.o).catch(()=>null)}))});
  }
  return out;
}

/* ---------- the exam ---------- */
const WN={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,first:1,second:2,third:3,fourth:4,fifth:5,sixth:6};
const QRE=/^\s*(?:[(\[]([^()\[\]]{2,60})[)\]]\s*)?[\/\\.\-:\s]*(?:Question|Q)\s*[.\-:\/]?\s*(\d{1,2}|one|two|three|four|five|six|seven|eight)(?![\d\w])\s*[.\-–\/\\):]*\s*(?:\(?([A-E])\)?(?=[\s\/\\)\-–:.]|$))?[\s\/\\.\-–:)]*(.*)$/i;
const BLANK=/(?:[.…]\s?){3,}|_{2,}|…+/g;
const clean=s=>s.replace(/[\uf000-\uf0ff\u200b-\u200f]/g,'').replace(/\s+/g,' ').replace(/\s+([,;:?!])/g,'$1').trim();
const gaps=s=>clean(s.replace(BLANK,' ___ ')).replace(/___(?: ?___)+/g,'___').replace(/___ ?\.$/,'___.');
const onlyDots=s=>!/[A-Za-z0-9\u0600-\u06ff✓✗]/.test(s);
const FOOT=/^(good\s*luck|best wishes|with my best|(the )?teacher\s*(of|:)|english teacher|set\s+by|page\s*\d)/i;
const BOX=/^\s*[({\[]\s*([^(){}\[\]]+?)\s*[)}\]]?\s*$/;
const optSplit=s=>s.split(/\s*[\/,|–]\s*|\s+[-_]\s*|\s*[-_]\s+|\s+or\s+/i).map(x=>x.trim()).filter(Boolean);
const boxWords=s=>{const w=optSplit(s);return w.length>1?w:s.trim().split(/\s+/)};
function heading(t){
  let marks='',note='';
  t=t.replace(/[(\[]?\s*\b(\d{1,3})\s*\.?\s*(?:M|marks?|degrees?)\b\s*\.?\s*[)\]]?\s*\.?/i,(_,n)=>{marks=n+'M';return' '});
  t=t.replace(/[.\s]*[(\[]?\s*\b(?:(?:choose|answer|only|write)\s*\(?\d\)?\s*(?:only)?|\d\s*only)\b\s*(?![)\]]?\s*of\b)[)\]]?/i,m=>{const x=m.replace(/^[.\s]*[(\[]?|[)\]]\s*$/g,'').trim();if(!x)return m;note='('+x+')';return' '});
  return{title:clean(t).replace(/^[.\-:\/\s]+/,'').replace(/[\s:;.]*$/,m=>/:/.test(m)?':':/\./.test(m)?'.':''),marks,note};
}
/* numbered pieces of a list of lines -> [{n,t}] ; right-hand pieces with letters go to B */
function pieces(ls,letters){
  const it=[],B=[];let head=[];
  for(const L of ls){let cur=null;
    for(const sg of L.segs){
      let t=sg.t.trim();if(!t)continue;
      const parts=[];const re=/(^|\s)(\d{1,2})\s*[-.)–=:]+\s*(?=\D|$)/g;let m,last=0,n0=null;const exp=()=>(parts.length?parts[parts.length-1].n:it.length?it[it.length-1].n:0)+1;
      while(m=re.exec(t)){const n=+m[2],at0=!m[1]&&m.index===0||m.index===0;if(!(at0||n===(n0??exp()-1)+1)||n>40)continue;const p=m.index+m[1].length;if(p>last)parts.push({n:n0,t:t.slice(last,p)});n0=n;last=m.index+m[0].length;parts.length&&(parts[parts.length-1].end=1)}
      parts.push({n:n0,t:t.slice(last)});
      for(const p of parts){
        const x=p.t.trim();
        if(p.n!=null){cur={n:p.n,t:x,L};it.push(cur);
          if(letters){const m=/^(.*\S)\s{1,}([A-Ha-h])\s*[-)]\s*(\S.*)$/.exec(x);if(m){cur.t=m[1];B.push({n:m[2].toLowerCase(),t:m[3],L})}}
          continue}
        if(!x)continue;
        const b=letters&&/^\(?([A-Ha-h])\s*[-.)]+\s*(\S.*)$/.exec(x);
        if(b){B.push({n:b[1].toLowerCase(),t:b[2],L});continue}
        if(cur){cur.t+=(cur.t?' ':'')+x;continue}
        if(!it.length){head.push(x);continue}
        const z=it[it.length-1],zt=z.t.trim();
        if(letters&&B.length&&sg.x>250){B[B.length-1].t+=' '+x;continue}
        if(/^[(\[]/.test(x)||!/[.?!)…_]$/.test(zt)&&!(/^[A-Z][a-z]+(,? (and )?[A-Z][a-z]+)*$/.test(x)))z.t+=' '+x;
      }}}
  return{it,B,head};
}
function kind(t,body){
  const s=t.toLowerCase();
  if(/true|false|passage|comprehension|read the (text|paragraph|story)|✓/.test(s))return'passage';
  if(/re\s*-?\s*write|punctuat|capital/.test(s))return'rewrite';
  if(/\bmatch/.test(s))return'match';
  if(/letters?/.test(s)&&/missing|complete|fill|write/.test(s))return/words?\s+(or|and)\s+(the\s+)?(missing\s+)?letters?/.test(s)?'missing':'letter';
  if(/pictures?|photos?/.test(s))return'pics';
  if(/composition|paragraph|write (a|about|some|five|\d)/.test(s)&&!/choose either/.test(s))return'writing';
  if(/choose either/.test(s))return'list';
  const its=body.it,own=its.filter(x=>/\([^()]*[\/,_\-–|][^()]*\)|\([^()]+ or [^()]+\)/.test(x.t)).length;
  if(own>its.length/2&&/choose|correct|bracket|circle|underline/.test(s))return'choose';
  if(/fill|complete|suitable|box|correct words?|between|choose/.test(s))return body.head.some(h=>BOX.test(h)&&boxWords(BOX.exec(h)[1]).length>2)||!own?'wordbox':'choose';
  return own>its.length/2?'choose':'list';
}
function section(raw){
  const h=heading(raw.head),ls=raw.lines.filter(l=>!onlyDots(l.segs.map(s=>s.t).join(''))),body=pieces(ls,/match/i.test(h.title));
  let type=kind(h.title+' '+(raw.cat||''),body),it=body.it.slice();
  const s={title:h.title,note:h.note,marks:h.marks,ar:'',items:[]};
  const arabic=x=>x.replace(/[\u0600-\u06ff](?:[\u0600-\u06ff\s\d()\/.,،:]*[\u0600-\u06ff])?/g,m=>{if(m.length>5)s.ar=(s.ar+' '+clean(m)).trim();return' '});
  s.title=clean(arabic(s.title));body.head=body.head.map(arabic).filter(x=>!onlyDots(x));
  if(type==='passage'&&/^\s*[a-z]{1,3}\s*$/.test(body.head[0]||''))body.head.shift();
  const byN=a=>new Set(a.map(x=>x.n)).size===a.length?a.sort((p,q)=>p.n-q.n):a;
  const box=()=>{const w=[];body.head=body.head.filter(x=>{const m=BOX.exec(x);if(m&&boxWords(m[1]).length>1){w.push(optSplit(m[1]).length>1?clean(m[1]):boxWords(m[1]).join(' - '));return false}return true});return w.join(' - ')};
  if(type==='wordbox'||type==='pics'){
    s.words=box();
    const again=it.findIndex((x,i)=>i&&x.n===1); // "1.doll 2.karting ..." and then "1..... 2....." : names to write under pictures
    if(again>0&&it.slice(again).every(x=>onlyDots(x.t))&&!it.slice(0,again).some(x=>gaps(x.t).includes('___'))){type='pics';s.words=it.slice(0,again).map(x=>clean(x.t)).join(' - ');it=it.slice(again)}
    if(type==='wordbox'&&it.length&&it.every(x=>onlyDots(x.t)))type='pics';
    if(type==='wordbox'&&!it.length&&raw.images.length)type='pics';
    if(!s.words&&body.head.length){s.words=clean(body.head.join(' '));body.head=[]}
  }
  if(!h.title&&!it.length&&raw.images.length){type='pics';s.words=body.head.every(x=>x.trim().length<2)?'':clean(body.head.join(' - '))}
  s.type=type;
  if(type==='passage'){
    s.passage=clean(body.head.join(' '));s.img='';s.tfw=/✓|✗/.test(raw.head)?'✓/✗':/yes.{0,12}no\b/i.test(raw.head)?'Yes/No':'True/False';
    s.items=byN(it).map(x=>({t:gaps(x.t),a:''}));
  }else if(type==='choose')s.items=byN(it).map(x=>{let t=gaps(x.t),o='';const m=/^(.*?)\s*\(([^()]+)\)\s*[.]?$/.exec(t);if(m&&/___/.test(m[1])){t=m[1].trim();o=optSplit(m[2]).join(' / ')}return{t,o,a:''}});
  else if(type==='match'){
    const L=byN(it).map(x=>gaps(x.t)),R=body.B.sort((a,b)=>a.n<b.n?-1:1).map(x=>gaps(x.t)),n=Math.max(L.length,R.length);
    s.items=Array.from({length:n},(_,i)=>({q:L[i]||'',a:R[i]||''}));s.order=s.items.map((_,i)=>i);s.un=true;
  }else if(type==='pics')s.items=it.map(()=>({img:'',a:''}));
  else if(type==='letter'){
    const w=[];ls.forEach(l=>l.segs.forEach(g=>g.t.replace(/\d{1,2}\s*[-.)]\s*/g,' ').replace(BLANK,m=>/\./.test(m)?' ':m).replace(/\s*_\s*/g,'_').split(/\s+/).forEach(x=>{if(/_/.test(x)&&/[A-Za-z]/.test(x)||/^[A-Za-z]*-[A-Za-z-]*$/.test(x)&&/[a-z]/i.test(x))w.push(x)})));
    s.items=w.map(x=>({img:'',w:x,a:''}));
  }else if(type==='rewrite'){
    const strip=x=>clean(x).replace(/^[(\[{\s]+|[)\]}\s]+$/g,'').replace(/\s*[^\w\s'’".,?!()-]+$/,'').replace(/^[(\[{\s]+|[)\]}\s]+$/g,'');
    s.items=(it.length?byN(it).map(x=>x.t):[/^\s*\(.*\)\s*$/.test(body.head[0]||'')?body.head[0]:body.head.join(' ')]).map(strip).filter(Boolean).map(t=>({t,a:''}));
  }else if(type==='wordbox')s.items=byN(it).map(x=>({t:gaps(x.t),a:''}));
  else if(type==='missing')s.items=byN(it).map(x=>({t:gaps(x.t),a:''}));
  else if(type==='writing'){s.lines=0;s.title=clean([h.title,...body.head,...it.map(x=>x.n+'- '+x.t)].join(' '))}
  else{ // free questions
    if(it.length)s.items=byN(it).map(x=>({t:gaps(x.t),a:''}));
    else s.items=clean(body.head.join(' ')).split(/\s(?=[A-E][.)]\s+[A-Z])/).filter(Boolean).map(t=>({t:gaps(t),a:''}));
    if(body.head.length&&it.length)s.title=clean(s.title+' '+body.head.join(' '));
  }
  return s;
}
function answers(sec,k){ // k: the same question on the answers page
  const p=pieces(k.lines.filter(l=>!onlyDots(l.segs.map(s=>s.t).join(''))),false),un=x=>clean(x).replace(/^[(\[\s]+|[)\]\s]+$/g,'').replace(/\s*\.$/,'');let n=0;
  if(sec.type==='rewrite'){const t=p.it.length?null:un(p.head.join(' '));if(t&&sec.items.length===1){sec.items[0].a=t;return 1}}
  const m={};p.it.forEach(x=>{const v=un(x.t);if(v&&v.length<200&&!onlyDots(v)&&!/\.\./.test(v)&&!(x.n in m))m[x.n]=v});
  if(sec.type==='match'){
    const L=sec.items.map((_,i)=>{const v=/^([a-h])\b/i.exec(m[i+1]||'');return v?v[1].toLowerCase().charCodeAt(0)-97:-1});
    return pair(sec,L)?sec.items.length:0;
  }
  if(sec.type==='pics'&&Object.keys(m).length>sec.items.length){if(!sec.big)return 0;sec.items[0].a=Object.keys(m).map(k=>k+'-'+m[k]).join(', ');return 1}
  sec.items.forEach((x,i)=>{let v=m[i+1];if(!v)return;
    if(sec.type==='passage'){if(/^(t|true|yes|✓|√)\b|^[✓√]/i.test(v))v='T';else if(/^(f|false|no|x|✗)$/i.test(v))v='F'}
    if(sec.type==='choose'&&x.o){const o=x.o.split(' / ').find(q=>q.toLowerCase()===v.toLowerCase());if(!o)return;v=o}
    x.a=v;n++});
  return n;
}
/* L[i] = which line of list B answers question i. True when it is complete. */
function pair(sec,L){
  const n=sec.items.length;if(L.length!==n||new Set(L).size!==n||L.some(v=>!(v>=0&&v<n)))return false;
  const B=sec.items.map(x=>x.a);sec.items.forEach((x,i)=>x.a=B[L[i]]);
  sec.order=B.map((_,j)=>L.indexOf(j));delete sec.un;return true;
}
function header(segs){
  const h={grade:'',date:'',attempt:'',top:'',title:'',school1:'',school2:'',teacher:''},rest=[];
  for(const x of segs){const t=clean(x);let m;
    if(m=/\bdate\s*[:\/]?\s*(.*)$/i.exec(t))h.date=m[1]||'  /  /';
    else if(/name of (allah|god)/i.test(t))h.top=t;
    else if(/\bexam/i.test(t))h.title=h.title?h.title+' '+t:t;
    else if(/attempt/i.test(t))h.attempt=t;
    else if(m=/\b([1-6])\s*(st|nd|rd|th)\b/i.exec(t))h.grade=m[1]+m[2].toLowerCase();
    else if(m=/\b(first|second|third|fourth|fifth|sixth)\b.*(class|grade|primary|stage)/i.exec(t))h.grade=['1st','2nd','3rd','4th','5th','6th'][WN[m[1].toLowerCase()]-1];
    else if(/primary|intermediate|secondary|\bschool\b/i.test(t)){if(h.school1)rest.push(t);else h.school1=t}
    else if(/^20\d\d$/.test(t))h.date=h.date||'  /  / '+t;
    else if(/republic|ministry|time\s*[:\/]|^\W*$/i.test(t));
    else rest.push(t)}
  const s=rest.find(x=>/^AL\b|^AL[\s_\-–']/i.test(x))||rest.find(x=>/^[A-Z][A-Z\s_\-']{4,}$/.test(x));if(s)h.school2=s.replace(/_/g,'-');
  const u=rest.find(x=>/^\W*unit/i.test(x));if(u)h.title=(h.title+' '+u.replace(/^\W+/,'')).trim();
  h.title=h.title.replace(/^[^A-Za-z]+/,'');return h;
}
function exam(pages){
  const groups=[];let g=null,s=null,pre=[],cat='',keyNext=false,foot='',lastPre=[];
  const newG=()=>{g={pre,secs:[],key:keyNext,foot:''};groups.push(g);pre=[];keyNext=false};
  pages.forEach((pg,pi)=>{pg.lines.forEach(l=>{
    const text=l.segs.map(x=>x.t).join('   ').trim(),at=pi*1e5-l.y;let m;
    if(!text)return;
    if(m=QRE.exec(text)){
      const n=WN[m[2].toLowerCase()]||+m[2],sub=(m[3]||'').toUpperCase();
      if(!g||g.secs.length&&n<g.secs[g.secs.length-1].n)newG();else pre=[];
      s={n,sub,head:m[4],cat:(m[1]||cat||'').trim(),lines:[],at,pi};cat='';g.secs.push(s);return}
    if(/^\W*(model\s+)?answers?(\s+key)?\W*$|^\W*(answer\s+key|key answers?|solutions?)\W*$/i.test(text)){s=null;keyNext=true;return}
    if((m=/^\s*\(\s*([A-Za-z][A-Za-z ,&]{3,40})\s*\)\s*$/.exec(text))&&/^(reading|grammar|functions?|vocabulary|spelling|hand\s*writing|punctuation|writing|phonics|listening|speaking|literature|comprehension|dictation|orthography)\b/i.test(m[1])){cat=m[1];if(s&&g){s={n:s.n,sub:s.sub?String.fromCharCode(s.sub.charCodeAt(0)+1):'B',head:'',cat,lines:[],at,pi,soft:true};g.secs.push(s)}return}
    const f=l.segs.find(x=>FOOT.test(x.t.trim()));
    if(f){const k=/teacher[^:]*?(?:of english)?\s*:?\s*((?:mr|ms|mrs)?\.?\s*\S.*)$/i.exec(l.segs.map(x=>x.t).find(x=>/teacher/i.test(x))||'');if(k&&g&&!g.foot)g.foot=clean(k[1].replace(/^of english\s*:?\s*/i,''));s=null;return}
    if(s)s.lines.push(l);else pre.push(...l.segs.map(x=>x.t));
  })});
  if(!groups.length)return[];
  const papers=[],keys=[];
  for(const x of groups){
    const bare=x.secs.filter(q=>heading(q.head).title.replace(/\W/g,'').length<8&&!q.soft).length;
    (papers.length&&(x.key||bare>=x.secs.length/2)?keys:papers).push(x);
  }
  const same=(a,b)=>Math.abs(a.x-b.x)<9&&Math.abs(a.y-b.y)<9&&Math.abs(a.w-b.w)<9;
  const imgs=pages.flatMap((p,pi)=>p.images.filter((i,k)=>!p.images.some((j,q)=>q>k&&same(i,j))).filter(i=>i.w>22&&i.h>22&&i.w<p.w*.75&&i.h<p.h*.6).map(i=>({...i,at:pi*1e5-i.y,pi})));
  const all=papers.concat(keys).flatMap(x=>x.secs).sort((a,b)=>a.at-b.at);all.forEach(q=>q.images=[]);
  let logos=0;for(const i of imgs){const mid=i.at+i.h*.6;let q=null;for(const a of all)if(a.at<=mid)q=a;if(q)q.images.push(i);else logos++}
  return papers.map((x,pi)=>{
    const secs=[],info={unread:[],pics:0,lost:0,answers:0,key:false};let n=null;
    x.secs=x.secs.filter(q=>!(q.soft&&!q.lines.length&&!q.images.length));
    for(const q of x.secs){
      const o=section(q);o.sub=n===q.n;if(!o.sub)delete o.sub;n=q.n;o.$q=q;
      const im=q.images.slice().sort((a,b)=>a.pi-b.pi||(Math.abs(a.y-b.y)<Math.min(a.h,b.h)*.6?a.x-b.x:b.y-a.y));
      if(o.type==='pics'||o.type==='letter'){if(o.type==='pics')while(o.items.length<im.length)o.items.push({img:'',a:''});im.forEach((i,k)=>{if(o.items[k]){o.items[k].$img=i;info.pics++}else info.lost++})}
      else if(o.type==='passage'&&im.length){o.$img=im[0];info.pics++;info.lost+=im.length-1}
      else info.lost+=im.length;
      if(o.type==='pics'&&o.items.length===1&&im.length===1&&im[0].w>200)o.big=true; // the whole question is one picture
      secs.push(o)}
    const k=keys[pi];
    if(k){info.key=true;for(const o of secs){const q=o.$q,a=k.secs.find(z=>z.n===q.n&&(z.sub===q.sub||!z.sub&&q.sub==='A'&&!k.secs.some(y=>y.n===q.n&&y.sub==='A')));if(a){info.answers+=answers(o,a)}}}
    secs.forEach(o=>delete o.$q);
    const head=header(x.pre);head.teacher=x.foot;
    return{head,secs,info};
  });
}
window.PdfRead={read,exam,pair};
})();
