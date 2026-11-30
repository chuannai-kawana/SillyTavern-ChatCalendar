/* Chat Calendar for SillyTavern · read-only local statistics */
const PREFIX='saku_chat_calendar_v1',context=()=>SillyTavern.getContext(),pad=x=>String(x).padStart(2,'0');
const state={month:new Date(new Date().getFullYear(),new Date().getMonth(),1),day:dayKey(new Date()),filter:'all',tab:'summary',sessions:{},scanning:false,cancel:false,progress:'',opened:false};
function dayKey(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
const escapeHTML=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function timestamp(x){if(x==null||x==='')return null;let d;
 if(typeof x==='number'||/^\d+$/.test(String(x)))d=new Date(Number(x));
 else{const s=String(x).trim(),m=s.match(/(\d{4})-(\d{1,2})-(\d{1,2})\s*@\s*(\d{1,2})h\s*(\d{1,2})m\s*(\d{1,2})s(?:\s*(\d{1,3})ms)?/);
 if(m)d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+m[6],+(m[7]||0)));else d=new Date(s);}
 return Number.isFinite(d.getTime())&&d.getFullYear()>=2000?d:null;
}
function estimate(text){let asian=0,other=0;for(const c of String(text||'')){if(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(c))asian++;else other++;}return Math.ceil(asian*1.5+other/4)}
function loadCache(){try{const c=JSON.parse(localStorage.getItem(PREFIX+':cache')||'{}');if(c.version===1&&c.sessions)state.sessions=c.sessions;}catch(e){console.warn('[ChatCalendar] Cache invalid',e)}}
function persist(){try{localStorage.setItem(PREFIX+':cache',JSON.stringify({version:1,sessions:state.sessions}));}catch(e){state.progress='浏览器缓存空间不足';console.warn(e)}}
function sessionKey(type,owner,file){return [type,encodeURIComponent(String(owner)),encodeURIComponent(String(file))].join(':')}
function aggregate(messages,descriptor){const days={},offset=messages[0]&&!('mes' in messages[0])?1:0;
 messages.forEach((m,i)=>{if(!m||typeof m.mes!=='string'||m.is_system===true||m.extra?.type==='narrator')return;
 const d=timestamp(m.send_date);if(!d)return;const key=dayKey(d),row=days[key] ||= {messages:0,floors:0,tokens:0,estimated:0,first:Infinity,last:0,index:i-offset};
 row.messages++;if(m.is_user===true)row.floors++;
 const token=[m.extra?.token_count,m.extra?.tokens,m.token_count].find(v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0);
 if(token===undefined){row.tokens+=estimate(m.mes);row.estimated++;}else row.tokens+=Number(token);
 row.first=Math.min(row.first,d.getTime());row.last=Math.max(row.last,d.getTime());row.index=Math.min(row.index,i-offset);
 });return {...descriptor,days,indexedAt:Date.now()};}
function capture(){const c=context();if(!Array.isArray(c.chat)||!c.chat.length)return;let d;
 if(c.groupId){const g=c.groups?.find(g=>String(g.id)===String(c.groupId));const file=c.chatId||g?.chat_id;if(!file)return;d={type:'group',owner:c.groupId,file,role:g?.name||'群聊'};}
 else{const ch=c.characters?.[c.characterId];if(!ch?.avatar||!ch?.chat)return;d={type:'char',owner:ch.avatar,file:ch.chat,role:ch.name||'未命名角色'};}
 d.key=sessionKey(d.type,d.owner,d.file);state.sessions[d.key]=aggregate(c.chat,d);persist();render();}
async function post(path,body){const c=context(),r=await fetch(path,{method:'POST',headers:c.getRequestHeaders(),body:JSON.stringify(body),cache:'no-cache'});if(!r.ok)throw Error(path+' HTTP '+r.status);return r.json();}
async function scan(){if(state.scanning)return;state.scanning=true;state.cancel=false;let completed=0,failed=0;
 try{const c=context(),list=[];
 for(const ch of c.characters||[]){if(!ch?.avatar)continue;try{const result=await post('/api/characters/chats',{avatar_url:ch.avatar});if(result?.error)continue;
 for(const item of Object.values(result||{})){if(!item?.file_name)continue;const file=String(item.file_name).replace(/\.jsonl$/i,'');list.push({type:'char',owner:ch.avatar,file,role:ch.name||'未命名角色'});}}
 catch(e){failed++;console.warn('[ChatCalendar] List failed',ch.name,e);}}
 for(const g of c.groups||[]){if(g?.id==null)continue;for(const file of g.chats||[])list.push({type:'group',owner:g.id,file,role:g.name||'群聊'});}
 const unique=[...new Map(list.map(d=>{d.key=sessionKey(d.type,d.owner,d.file);return [d.key,d]})).values()];
 for(let i=0;i<unique.length&&!state.cancel;i++){const d=unique[i];state.progress='扫描 '+(i+1)+'/'+unique.length+' · 成功 '+completed+' · 失败 '+failed;render();
 try{const messages=d.type==='char'?await post('/api/chats/get',{ch_name:d.role,file_name:d.file,avatar_url:d.owner}):await post('/api/chats/group/get',{id:d.file});
 if(!Array.isArray(messages))throw Error('Unexpected chat response');state.sessions[d.key]=aggregate(messages,d);completed++;}
 catch(e){failed++;console.warn('[ChatCalendar] Read failed',d.key,e);}
 if(i%8===0)persist();await new Promise(r=>setTimeout(r,0));}
 persist();capture();state.progress=(state.cancel?'已暂停':'扫描完成')+'：'+completed+' 个会话'+(failed?'，'+failed+' 个失败':'');
 }catch(e){state.progress='扫描出错：'+e.message;console.error(e)}
 finally{state.scanning=false;render();}}
function rowsFor(day){return Object.values(state.sessions).filter(d=>(state.filter==='all'||d.role===state.filter)&&d.days?.[day]).map(d=>({...d.days[day],session:d}));}
function totals(rows){let floors=0,messages=0,tokens=0,estimated=0,first=Infinity,last=0;const roles=new Map();
 for(const r of rows){floors+=r.floors;messages+=r.messages;tokens+=r.tokens;estimated+=r.estimated;first=Math.min(first,r.first);last=Math.max(last,r.last);
 const p=roles.get(r.session.role)||{role:r.session.role,floors:0,messages:0};p.floors+=r.floors;p.messages+=r.messages;roles.set(p.role,p)}
 return {floors,messages,tokens,estimated,first,last,people:[...roles.values()].sort((a,b)=>b.floors-a.floors||b.messages-a.messages)};}
function clock(ms){return Number.isFinite(ms)&&ms>0?new Date(ms).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit',hour12:false}):'—'}
function root(){let el=document.getElementById('scc-root');if(el)return el;el=document.createElement('div');el.id='scc-root';el.className='scc-hidden';
 el.innerHTML='<div class="scc-backdrop" data-scc-action="close"></div><section class="scc-panel" role="dialog" aria-modal="true" aria-label="聊天日历"><header class="scc-header"><div><strong>聊天日历</strong><small>Chat Calendar</small></div><button class="scc-icon-btn" data-scc-action="close" aria-label="关闭">×</button></header><main class="scc-content" id="scc-content"></main></section>';
 document.body.append(el);
 el.addEventListener('click',async e=>{const b=e.target.closest('[data-scc-action]');if(!b)return;const a=b.dataset.sccAction;
 if(a==='close'){close();return}if(a==='prev'||a==='next')state.month=new Date(state.month.getFullYear(),state.month.getMonth()+(a==='next'?1:-1),1);
 else if(a==='today'){const d=new Date();state.month=new Date(d.getFullYear(),d.getMonth(),1);state.day=dayKey(d)}
 else if(a==='day')state.day=b.dataset.day;else if(a==='tab')state.tab=b.dataset.tab;
 else if(a==='scan')void scan();else if(a==='cancel')state.cancel=true;
 else if(a==='clear'){if(confirm('只清除聊天日历统计缓存？不会删除任何酒馆聊天记录。')){state.sessions={};persist();state.progress='已清除统计索引';}}
 else if(a==='open'){await go(b.dataset.key,Number(b.dataset.index));return}
 render();});
 el.addEventListener('change',e=>{if(e.target.id==='scc-role'){state.filter=e.target.value;render()}});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!el.classList.contains('scc-hidden'))close()});
 return el;}
let lastCalendarLaunch=0;
function launchCalendar(event){
 if(Date.now()-lastCalendarLaunch<450){event?.preventDefault();return;}
 lastCalendarLaunch=Date.now();
 if(event){event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();}
 console.info('[ChatCalendar] Menu click received; opening panel');
 // SillyTavern closes the quick-action menu on click. Open after the menu
 // handler finishes so focus and overlays can't discard the panel.
 window.setTimeout(()=>{
   try{
     const menu=document.getElementById('options');
     if(menu)menu.style.display='none';
     open();
     const rootElement=document.getElementById('scc-root');
     if(!rootElement || rootElement.classList.contains('scc-hidden'))throw Error('面板未能显示');
     console.info('[ChatCalendar] Panel opened');
   }catch(error){
     console.error('[ChatCalendar] Open failed:',error);
     window.alert('聊天日历打开失败：'+(error?.message||error));
   }
 },0);
}
function menu(){
 const m=document.querySelector('#options .options-content')||document.getElementById('options');
 if(!m)return;
 let a=document.getElementById('scc-open');
 if(!a){
   a=document.createElement('a');a.id='scc-open';a.title='打开聊天日历';
   a.innerHTML='<i class="fa-lg fa-regular fa-calendar-days"></i><span>聊天日历</span>';
   a.setAttribute('role','button');a.setAttribute('tabindex','0');
   a.addEventListener('click',launchCalendar);
   a.addEventListener('touchend',launchCalendar,{passive:false});
   const after=m.querySelector('#option_regenerate');
   if(after)after.insertAdjacentElement('afterend',a);else m.append(a);
 }
}
// Capture at document level: works even if SillyTavern rewrites or clones
// entries in its action menu and drops per-element event listeners.
function installMenuClickHandler(){
 if(window.__scc_click_handler_installed)return;
 window.__scc_click_handler_installed=true;
 // Diagnostic and alternative access when mobile plugin menus swallow clicks.
 window.sakuChatCalendarOpen=()=>open();
 window.sakuChatCalendarDiagnostics=()=>({
   menu:!!document.getElementById('scc-open'),
   root:!!document.getElementById('scc-root'),
   visible:!document.getElementById('scc-root')?.classList.contains('scc-hidden'),
   version:'1.0.3'
 });
 document.addEventListener('click',e=>{
   const target=e.target instanceof Element?e.target.closest('#scc-open'):null;
   if(target)launchCalendar(e);
 },true);
 document.addEventListener('pointerup',e=>{
   const target=e.target instanceof Element?e.target.closest('#scc-open'):null;
   if(target)launchCalendar(e);
 },true);
}
function open(){
 const panel=root();
 // Show the dialog BEFORE any optional statistics/indexing operation.
 // An unexpected old chat format must never prevent opening the UI.
 panel.classList.remove('scc-hidden');
 if(panel.parentNode!==document.body)document.body.appendChild(panel);
 panel.style.setProperty('position','fixed','important');
 panel.style.setProperty('inset','0','important');
 panel.style.setProperty('visibility','visible','important');
 panel.style.setProperty('opacity','1','important');
 panel.style.setProperty('pointer-events','auto','important');
 panel.style.setProperty('display','flex','important');
 panel.style.setProperty('z-index','2147483000','important');
 panel.querySelector('#scc-content').innerHTML='<p class="scc-empty" style="padding:18px">正在载入聊天日历…</p>';
 state.opened=true;
 try{render()}catch(e){console.error('[ChatCalendar] Failed to render calendar:',e);panel.querySelector('#scc-content').textContent='日历显示出错：'+e.message;}
 try{capture()}catch(e){console.error('[ChatCalendar] Failed to index current chat:',e);state.progress='当前聊天统计暂不可用：'+e.message;}
}
function close(){const panel=document.getElementById('scc-root');if(panel){panel.classList.add('scc-hidden');panel.style.removeProperty('display');}}
async function go(key,index){const d=state.sessions[key];if(!d)return;try{const c=context();
 if(d.type==='char'){const i=c.characters.findIndex(x=>x?.avatar===d.owner);if(i<0)throw Error('找不到该角色');if(String(c.characterId)!==String(i))await c.selectCharacterById(i);await context().openCharacterChat(d.file);}
 else {const g=c.groups.find(x=>String(x.id)===String(d.owner));if(!g)throw Error('找不到该群聊');await c.openGroupChat(g.id,d.file)}
 close();setTimeout(()=>{const e=document.querySelector('#chat .mes[mesid="'+index+'"]');e?.scrollIntoView({behavior:'smooth',block:'center'})},650);
 }catch(e){state.progress='打开失败：'+e.message;render();console.error(e)}}
function render(){const el=document.getElementById('scc-root');if(!el||el.classList.contains('scc-hidden'))return;const month=state.month,y=month.getFullYear(),m=month.getMonth(),start=new Date(y,m,1).getDay(),length=new Date(y,m+1,0).getDate(),cells=Math.ceil((start+length)/7)*7;
 const roles=[...new Set(Object.values(state.sessions).map(d=>d.role))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
 const options='<option value="all">全部角色</option>'+roles.map(r=>'<option value="'+escapeHTML(r)+'" '+(r===state.filter?'selected':'')+'>'+escapeHTML(r)+'</option>').join('');
 const dates=Array.from({length:cells},(_,i)=>{const day=i-start+1;if(day<1||day>length)return '<div class="scc-blank"></div>';const key=y+'-'+pad(m+1)+'-'+pad(day),dot=rowsFor(key).length>0;
 return '<button class="scc-day '+(state.day===key?'scc-selected':'')+'" data-scc-action="day" data-day="'+key+'" aria-label="'+key+'"><span>'+day+'</span><i class="'+(dot?'scc-dot':'')+'"></i></button>'}).join('');
 const rows=rowsFor(state.day).sort((a,b)=>b.last-a.last),t=totals(rows);
 const summary=rows.length?'<div class="scc-stats"><article><span>当天楼层</span><strong>'+t.floors.toLocaleString()+'</strong></article><article><span>消息总数</span><strong>'+t.messages.toLocaleString()+'</strong></article><article><span>'+(t.estimated?'估算 Token':'记录 Token')+'</span><strong>'+t.tokens.toLocaleString()+'</strong></article><article><span>最晚消息</span><strong>'+clock(t.last)+'</strong></article></div><div class="scc-subtitle">聊得最多的角色 <small>按楼层排序</small></div><div class="scc-ranks">'+t.people.map((p,i)=>'<div class="scc-rank"><div><span>'+(i+1)+'. '+escapeHTML(p.role)+'</span><small>'+p.floors+' 楼 · '+p.messages+' 条</small></div><div class="scc-bar"><i style="width:'+(t.floors?100*p.floors/t.floors:0)+'%"></i></div></div>').join('')+'</div><p class="scc-note">当天和 '+t.people.length+' 位角色聊天，最早 '+clock(t.first)+'，最晚 '+clock(t.last)+'。Token '+(t.estimated?'包含正文估算值':'来自消息已有计数')+'，不是 API 实际费用。</p>':'<p class="scc-empty">这一天没有已索引的聊天记录。</p>';
 const chats=rows.length?rows.map(r=>'<button class="scc-chat" data-scc-action="open" data-key="'+escapeHTML(r.session.key)+'" data-index="'+r.index+'"><div><strong>'+escapeHTML(r.session.role)+'</strong><small>'+escapeHTML(r.session.file)+' · '+r.floors+' 楼 · '+r.messages+' 条 · '+clock(r.first)+'–'+clock(r.last)+'</small></div><span>›</span></button>').join(''):'<p class="scc-empty">没有已索引的聊天记录。</p>';
 el.querySelector('#scc-content').innerHTML='<div class="scc-toolbar"><div class="scc-month"><button data-scc-action="prev">‹</button><strong>'+y+' 年 '+(m+1)+' 月</strong><button data-scc-action="next">›</button></div><button class="scc-link" data-scc-action="today">今天</button></div><div class="scc-filter"><label for="scc-role">角色筛选</label><select id="scc-role">'+options+'</select></div><div class="scc-week">'+['日','一','二','三','四','五','六'].map(w=>'<span>'+w+'</span>').join('')+'</div><div class="scc-calendar">'+dates+'</div><div class="scc-legend"><i></i> 有聊天的日期</div><section class="scc-details"><div class="scc-section-title"><strong>'+escapeHTML(state.day)+' · 每日小结</strong></div><div class="scc-tabs"><button data-scc-action="tab" data-tab="summary" class="'+(state.tab==='summary'?'active':'')+'">每日小结</button><button data-scc-action="tab" data-tab="chats" class="'+(state.tab==='chats'?'active':'')+'">聊天记录 ('+rows.length+')</button></div>'+(state.tab==='summary'?summary:chats)+'</section><footer class="scc-footer"><div class="scc-status" aria-live="polite">'+escapeHTML(state.progress||'首次使用请点击“扫描历史”建立全角色索引。')+'</div><div class="scc-actions"><button data-scc-action="'+(state.scanning?'cancel':'scan')+'">'+(state.scanning?'停止扫描':'↻ 扫描历史')+'</button><button class="scc-minor" data-scc-action="clear">清除索引</button></div></footer>';
 const sel=el.querySelector('#scc-role');sel.value=state.filter;}
function init(){
 // A stand-alone, URL-triggered diagnostic path (no menu click needed).
 // To test, add #chat-calendar-debug to the SillyTavern address and reload.
 const diagnostic=()=>location.hash==='#chat-calendar-debug';
 const diagnosticOpen=()=>{
   if(!diagnostic())return;
   const el=root();
   el.classList.remove('scc-hidden');
   el.style.setProperty('display','flex','important');
   el.style.setProperty('z-index','2147483000','important');
   const content=el.querySelector('#scc-content');
   content.innerHTML='<div style="padding:20px;line-height:1.7"><strong>聊天日历诊断模式 v1.0.4</strong><p>① 扩展 JavaScript 已执行</p><p>② 面板 DOM 已创建</p><p id="scc-diagnostic-stage">③ 正在检查日历渲染…</p><button type="button" id="scc-diagnostic-open" style="padding:10px;border:1px solid;border-radius:6px">打开正常日历</button></div>';
   content.querySelector('#scc-diagnostic-open').addEventListener('click',()=>{try{render()}catch(e){content.textContent='渲染失败：'+e.message;console.error(e)}});
   try{render();const p=content.querySelector('#scc-diagnostic-stage');if(p)p.textContent='③ 日历渲染成功';}
   catch(e){content.querySelector('#scc-diagnostic-stage').textContent='③ 渲染失败：'+e.message;console.error('[ChatCalendar] render failed',e);}
 };
 window.addEventListener('hashchange',diagnosticOpen);
 try{loadCache();root();menu();installMenuClickHandler();capture();}
 catch(e){console.error('[ChatCalendar] initialization issue',e);}
 if(diagnostic())setTimeout(diagnosticOpen,100);
 let c,events;try{c=context();events=c.eventTypes||c.event_types||{}}catch(e){console.warn('[ChatCalendar] context unavailable',e);return;}

 for(const name of ['CHAT_CHANGED','CHAT_LOADED','MESSAGE_RECEIVED','MESSAGE_SENT','MESSAGE_EDITED','MESSAGE_DELETED','MESSAGE_SWIPED','CHAT_DELETED']){if(events[name])c.eventSource.on(events[name],()=>setTimeout(capture,300));}
 new MutationObserver(()=>menu()).observe(document.body,{childList:true,subtree:true});console.log('[ChatCalendar] initialized');}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
