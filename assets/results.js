/* 學員成果：讀行政端「官網成果」公開的內容（進步的孩子（名字遮過）和家長同意的回饋），讀不到就維持頁面原本的數字 */
(function(){
var U='https://amjkgkzptvecbtezjagt.supabase.co/rest/v1/webcases?select=id,data&order=updated_at.desc&limit=60',K='sb_publishable_jCwqXiMzFVZtgQYInBHVQg_n9bvow3Z';
var M={bat:['揮棒速度','mph'],velo:['球速','km/h']};
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!==undefined&&x!==null)e.textContent=x;return e;}
function num(v){return typeof v==='number'&&isFinite(v);}
function mo(s){var m=/^\d{4}-(\d{2})$/.exec(s||'');return m?+m[1]:'';}
function gcard(q,u){var c=el('li','gx-card'),t=el('div','gx-top'),n=el('div','gx-num'),a=el('i','','→');a.setAttribute('aria-hidden','true');
 t.append(el('b','',q[0]),el('span','',q[1]));n.append(el('span','gx-a',q[2]),a,el('span','gx-z',q[3]),el('small','',u));
 c.append(t,n,el('div','gx-up','快了 '+Math.round((q[3]-q[2])*10)/10+' '+u));
 [[q[8]?'主要教練':'教練',q[6]],['上課',num(q[7])&&q[7]>0?q[7]+' 堂':'']].forEach(function(x){if(!x[1])return;var d=el('div','gx-by');d.append(el('span','',x[0]),el('b','',String(x[1])));c.append(d);});
 if(mo(q[4])&&mo(q[5]))c.append(el('div','gx-when',mo(q[4])+' 月測 → '+mo(q[5])+' 月再測'));return c;}
function agg(a){if(!a||!a.p)return;Object.keys(M).forEach(function(k){
 var L=(Array.isArray(a.p[k])?a.p[k]:[]).filter(function(q){return Array.isArray(q)&&q[0]&&num(q[2])&&num(q[3])&&q[3]>q[2];}).slice(0,200);if(!L.length)return;
 document.querySelectorAll('.gx[data-k="'+k+'"]').forEach(function(g){var u=g.querySelector('ul');u.textContent='';L.forEach(function(q){u.append(gcard(q,M[k][1]));});
  g.querySelector('.gx-n').textContent=L.length+' 位';u.dispatchEvent(new Event('scroll'));});});}
function kids(a){if(!a||!a.p)return;document.querySelectorAll('.cgain').forEach(function(g){var m={},o=[];
 [['bat','揮棒','mph'],['velo','球速','km/h']].forEach(function(k){(Array.isArray(a.p[k[0]])?a.p[k[0]]:[]).forEach(function(q){if(!Array.isArray(q)||q[6]!==g.dataset.co||!num(q[2])||!num(q[3])||q[3]<=q[2])return;
  var id=q[0]+q[1];if(!m[id]){m[id]={q:q,v:[]};o.push(m[id]);}m[id].v.push(k[1]+' '+q[2]+' → '+q[3]+' '+k[2]);});});
 o.sort(function(x,y){return y.v.length-x.v.length;});g.hidden=!o.length;var h=g.querySelector('h4'),op=!!g.querySelector('details[open]');g.textContent='';g.append(h);
 function list(L){var u=el('ul');L.forEach(function(x){var li=el('li'),b=el('b','',x.q[0]);b.append(el('small','',x.q[1]));li.append(b);x.v.forEach(function(t){li.append(el('span','',t));});u.append(li);});return u;}
 g.append(list(o.slice(0,2)));if(o.length>2){var d=el('details');d.open=op;d.append(el('summary','','再看 '+(o.length-2)+' 位'),list(o.slice(2)));g.append(d);}});}
document.querySelectorAll('.gx').forEach(function(g){var u=g.querySelector('.gx-rail'),b=g.querySelectorAll('.gx-nav button');if(!u||!b.length)return;
 function st(){b[0].disabled=u.scrollLeft<4;b[1].disabled=u.scrollLeft+u.clientWidth>u.scrollWidth-4;}
 b.forEach(function(x){x.onclick=function(){u.scrollBy({left:x.dataset.d*Math.max(264,u.clientWidth*.8),behavior:'smooth'});};});
 u.addEventListener('scroll',st,{passive:true});window.addEventListener('resize',st);st();});
function ym(s){var m=/^(\d{4})-(\d{2})$/.exec(s||'');return m?m[1]+' 年 '+(+m[2])+' 月':'';}
function span(f,t){var x=ym(f),y=ym(t);if(!x||!y)return x||y;return x+'到 '+(x.slice(0,4)===y.slice(0,4)?y.replace(/^.*年 /,''):y);}
function card(d){var c=el('article','ccard');c.append(el('h3','',d.n));
 c.append(el('p','cm',[d.lv,span(d.f,d.t),d.rn?'上完 10 堂後繼續上課':''].filter(Boolean).join('・')));
 (d.m||[]).forEach(function(q){var w=M[q[0]];if(!w||!num(q[1])||!num(q[2])||q[2]<=q[1])return;var r=el('div','crow'),x=Math.round((q[2]-q[1])*10)/10;
  r.append(el('span','',w[0]),el('em',x>0?'u':'',q[1]+' → '+q[2]+' '+w[1]+(x?'（'+(x>0?'+':'')+x+'）':'')));c.append(r);});
 [['pf','家長說'],['sf','孩子說'],['cf','教練說']].forEach(function(k){if(!d[k[0]])return;var b=el('blockquote');b.append(el('span','',k[1]),String(d[k[0]]));c.append(b);});
 return c;}
fetch(U,{headers:{apikey:K,Authorization:'Bearer '+K}}).then(function(r){return r.ok?r.json():[];}).then(function(j){
 if(!Array.isArray(j))return;var g=document.getElementById('cgrid'),n=0;
 j.forEach(function(r){var d=r.data||{};if(r.id==='agg'){agg(d);kids(d);}else if(g&&d.k==='case'&&d.n&&(d.pf||d.sf||d.cf)){g.append(card(d));n++;}});
 if(n)document.getElementById('cases').hidden=false;}).catch(function(){});
})();
