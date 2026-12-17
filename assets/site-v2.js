(function(){
var d=document.getElementById('drawer');
if(d){
  var set=function(o){d.classList.toggle('open',o);document.body.style.overflow=o?'hidden':''};
  document.querySelectorAll('[data-menu]').forEach(function(b){b.addEventListener('click',function(){set(!d.classList.contains('open'))})});
  d.querySelectorAll('.scrim,.close').forEach(function(x){x.addEventListener('click',function(){set(false)})});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')set(false)});
  d.querySelectorAll('a').forEach(function(a){a.addEventListener('click',function(){set(false)})});
}
var pb=document.querySelector('.progress'),top=document.querySelector('.totop'),art=document.querySelector('article');
if(pb||top){
  var on=function(){var y=window.scrollY||0;
    if(pb&&art){var r=art.getBoundingClientRect(),h=art.offsetHeight-window.innerHeight;pb.style.width=Math.max(0,Math.min(100,(-r.top)/Math.max(h,1)*100))+'%'}
    if(top)top.classList.toggle('show',y>700)};
  window.addEventListener('scroll',on,{passive:true});on();
  if(top)top.addEventListener('click',function(){window.scrollTo({top:0,behavior:'smooth'})});
}
var cp=document.querySelector('[data-copy]');
if(cp)cp.addEventListener('click',function(){var u=cp.getAttribute('data-copy');var ok=function(){cp.textContent='已複製';setTimeout(function(){cp.textContent='複製連結'},1600)};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(u).then(ok,function(){window.prompt('複製連結',u)});else window.prompt('複製連結',u)});
var openHash=function(){var h=location.hash.slice(1);if(!h)return;var el;try{el=document.getElementById(decodeURIComponent(h))}catch(e){return}
  if(el&&el.tagName==='DETAILS'){el.open=true;el.scrollIntoView({block:'center',behavior:'instant'})}};
window.addEventListener('hashchange',openHash);openHash();
})();

/* 詢問小幫手（2026-12-18）：點任何「加 LINE」先選幾個項目，幫家長把要問的話寫好、複製，再打開 LINE。內容只留在手機上，不會傳到任何地方 */
(function(){
var CO=['陳凱文','謝長霖','陳建廷','鄭原成','盧瑞祥','彭威寰','鐘子靖','闕鈞宇'];
var Q=[['lv','孩子幾年級？',['小一','小二','小三','小四','小五','小六','國一','國二','國三'],0],
 ['need','想加強什麼？',['打擊','投球','守備','捕手','體能','還不確定'],1],
 ['way','想怎麼上？',['一對一','一對二','團班','新課開課通知'],0],
 ['time','什麼時候方便？',['週一','週二','週三','週四','週五','週六','下午','晚上'],1],
 ['co','想找哪位教練？',['都可以'].concat(CO),0]];
var HINT={'一對二':'一對二請先找好一起上課的孩子，名字可以寫在下面','團班':'團班可以先找好夥伴再來約，也可以問現在有沒有名額'};
var dlg,v={},href='https://line.me/ti/p/C7_3eDtcAF',slot='';
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x)e.textContent=x;return e}
function txt(){var L=['你好，想詢問港湖特訓班的課程'],n=dlg.querySelector('[name=n]').value.trim(),m=dlg.querySelector('[name=m]').value.trim();
 var kid=[n,v.lv[0]].filter(Boolean).join('，');if(kid)L.push('孩子：'+kid);
 if(v.need.length)L.push('想加強：'+v.need.join('、'));if(v.way[0])L.push('上課方式：'+v.way[0]);
 if(v.time.length)L.push('方便的時間：'+v.time.join('、'));if(v.co[0])L.push('教練：'+v.co[0]);if(m)L.push('其他：'+m);return L.join('\n')}
function draw(){Q.forEach(function(q){dlg.querySelectorAll('[data-q='+q[0]+'] button').forEach(function(b){var on=v[q[0]].indexOf(b.textContent)>=0;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)})});
 var h=dlg.querySelector('.ask-hint');h.textContent=HINT[v.way[0]]||'';h.hidden=!h.textContent;dlg.querySelector('.ask-msg').textContent=txt();dlg.querySelector('.ask-ok').hidden=true}
function chip(q,t){var b=el('button','',t);b.type='button';b.onclick=function(){var a=v[q[0]],i=a.indexOf(t);if(i>=0)a.splice(i,1);else if(q[3])a.push(t);else v[q[0]]=[t];draw()};return b}
function copy(s){var t=el('textarea');t.value=s;t.setAttribute('readonly','');t.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px;opacity:0';dlg.append(t);t.focus({preventScroll:true});t.select();t.setSelectionRange(0,s.length);
 var ok=false;try{ok=document.execCommand('copy')}catch(e){}t.remove();if(!ok&&navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(s).catch(function(){});ok=true}return ok}
function make(){dlg=el('dialog','ask');dlg.setAttribute('aria-labelledby','askh');
 var x=el('button','ask-x','×'),top=el('div','ask-top'),h=el('h2','','先選一下，幫你把話寫好');x.type='button';x.setAttribute('aria-label','關閉');x.onclick=function(){dlg.close()};h.id='askh';top.append(h,x);
 var bd=el('div','ask-bd');bd.append(el('p','ask-sub','選你知道的就好，不用每題都填。'));
 Q.forEach(function(q){var f=el('div','ask-q'),c=el('div','ask-c');f.dataset.q=q[0];f.setAttribute('role','group');f.setAttribute('aria-label',q[1]);f.append(el('b','',q[1]));q[2].forEach(function(t){c.append(chip(q,t))});f.append(c);if(q[0]==='way'){var p=el('p','ask-hint');p.hidden=true;f.append(p)}bd.append(f);v[q[0]]=[]});
 [['n','孩子的名字（可以不填）',20],['m','還想說什麼（可以不填）',120]].forEach(function(k){var l=el('label','ask-in',k[1]),i=el('input');i.name=k[0];i.maxLength=k[2];i.autocomplete='off';i.oninput=draw;l.append(i);bd.append(l)});
 bd.append(el('b','ask-t','會幫你複製這段話'),el('div','ask-msg'));
 var ft=el('div','ask-ft'),a=el('a','btn line','複製，打開 LINE'),ok=el('p','ask-ok'),sk=el('a','ask-sk','不用選，直接加 LINE');ok.hidden=true;ok.setAttribute('role','status');
 a.target=sk.target='_blank';a.rel=sk.rel='noopener';a.className='btn line ask-go';
 a.onclick=function(){var r=copy(txt());ok.textContent=r?'複製好了，到 LINE 的對話框長按貼上，就可以送出':'這支手機沒辦法自動複製，請長按上面那段話自己複製';ok.hidden=false};
 ft.append(a,ok,el('p','ask-how','加好友之後，在對話框長按貼上就好'),sk);dlg.append(top,bd,ft);
 dlg.addEventListener('click',function(e){if(e.target===dlg)dlg.close()});dlg.addEventListener('close',function(){document.documentElement.style.overflow=''});document.body.append(dlg)}
function open(o){if(!window.HTMLDialogElement)return false;if(!dlg)make();o=o||{};
 if(o.way)v.way=[o.way];if(o.co)v.co=[o.co];
 if(slot){v.time=v.time.filter(function(t){return t!==slot});var old=dlg.querySelector('.ask-slot');if(old)old.remove();slot=''}
 if(o.slot){slot=o.slot;v.time=[slot];var q=Q[3],b=chip(q,slot);b.className='ask-slot';dlg.querySelector('[data-q=time] .ask-c').prepend(b)}
 dlg.querySelector('.ask-go').href=dlg.querySelector('.ask-sk').href=href;draw();document.documentElement.style.overflow='hidden';dlg.showModal();dlg.querySelector('.ask-bd').scrollTop=0;return true}
window.ghAsk=open;
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href*="line.me/ti/"]');if(!a||a.closest('.ask')||e.metaKey||e.ctrlKey||e.shiftKey)return;
 href=a.href;if(open({way:a.dataset.way,co:a.dataset.coach}))e.preventDefault()});
})();
