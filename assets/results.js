/* 學員成果：讀行政端「官網成果」公開的內容（只有總數字和家長同意的匿名卡片），讀不到就維持頁面原本的數字 */
(function(){
var U='https://amjkgkzptvecbtezjagt.supabase.co/rest/v1/webcases?select=id,data&order=updated_at.desc&limit=60',K='sb_publishable_jCwqXiMzFVZtgQYInBHVQg_n9bvow3Z';
var M={bat:['揮棒速度','mph','揮得更快'],velo:['球速','km/h','投得更快'],bj:['立定跳遠','cm','跳得更遠'],ev:['擊球初速','km/h','打得更強']};
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!==undefined&&x!==null)e.textContent=x;return e;}
function num(v){return typeof v==='number'&&isFinite(v);}
function agg(a){var g=document.getElementById('rgrid');if(!g||!a||!Array.isArray(a.m))return;
 a.m.forEach(function(q){var c=g.querySelector('[data-k="'+(M[q.k]?q.k:'x')+'"]');if(!c||!num(q.n)||!num(q.up)||!num(q.a)||!num(q.z)||q.n>300)return;
  var w=M[q.k],b=c.querySelector('.rbig'),d=c.querySelector('.rdots'),v=c.querySelector('.ravg');
  b.textContent='';b.append(el('b','',q.n),' 位裡有 ',el('b','o',q.up),' 位'+w[2]);
  d.textContent='';for(var i=0;i<q.n;i++)d.append(el('i',i<q.up?'u':(i<q.up+(q.eq||0)?'e':'d')));
  v.textContent='';v.append('平均 '+q.a+' → ',el('b','',q.z),' '+w[1]);});
 var t=document.getElementById('rat');if(t&&a.at)t.textContent=String(a.at).replace(/-/g,'.');}
function ym(s){var m=/^(\d{4})-(\d{2})$/.exec(s||'');return m?m[1]+' 年 '+(+m[2])+' 月':'';}
function span(f,t){var x=ym(f),y=ym(t);if(!x||!y)return x||y;return x+'到 '+(x.slice(0,4)===y.slice(0,4)?y.replace(/^.*年 /,''):y);}
function card(d){var c=el('article','ccard');c.append(el('h3','',d.n));
 c.append(el('p','cm',[d.lv,span(d.f,d.t),d.rn?'上完 10 堂後繼續上課':''].filter(Boolean).join('・')));
 (d.m||[]).forEach(function(q){var w=M[q[0]];if(!w||!num(q[1])||!num(q[2]))return;var r=el('div','crow'),x=Math.round((q[2]-q[1])*10)/10;
  r.append(el('span','',w[0]),el('em',x>0?'u':'',q[1]+' → '+q[2]+' '+w[1]+(x?'（'+(x>0?'+':'')+x+'）':'')));c.append(r);});
 [['pf','家長說'],['sf','孩子說'],['cf','教練說']].forEach(function(k){if(!d[k[0]])return;var b=el('blockquote');b.append(el('span','',k[1]),String(d[k[0]]));c.append(b);});
 return c;}
fetch(U,{headers:{apikey:K,Authorization:'Bearer '+K}}).then(function(r){return r.ok?r.json():[];}).then(function(j){
 if(!Array.isArray(j))return;var g=document.getElementById('cgrid'),n=0;
 j.forEach(function(r){var d=r.data||{};if(r.id==='agg')agg(d);else if(g&&d.k==='case'&&d.n){g.append(card(d));n++;}});
 if(n)document.getElementById('cases').hidden=false;}).catch(function(){});
})();
