/* Chat Calendar diagnostic bootstrap v1.0.5. Remove after resolving load issue. */
const VERSION='1.0.5';
const STATUS_ID='scc-load-status';
function showStatus(message, color='#3b7796') {
  let status=document.getElementById(STATUS_ID);
  if (!status) {
    status=document.createElement('div');
    status.id=STATUS_ID;
    status.setAttribute('role','status');
    Object.assign(status.style,{
      position:'fixed',left:'8px',bottom:'calc(12px + env(safe-area-inset-bottom, 0px))',
      zIndex:'2147483646',background:'#17252f',color:'#fff',padding:'8px 10px',
      border:'1px solid #7a9fb5',borderRadius:'8px',
      font:'12px/1.5 sans-serif',maxWidth:'min(92vw,360px)',
      boxShadow:'0 2px 14px #0008',display:'flex',alignItems:'center',gap:'8px'
    });
    const text=document.createElement('span');text.id='scc-load-text';
    status.append(text);
    const btn=document.createElement('button');btn.type='button';btn.textContent='打开日历';
    Object.assign(btn.style,{background:'#35536b',border:'1px solid #7394ac',color:'#fff',borderRadius:'5px',padding:'5px',cursor:'pointer'});
    btn.onclick=()=>{
      try {
        if(typeof window.sakuChatCalendarOpen!=='function')throw new Error('入口函数不存在');
        window.sakuChatCalendarOpen();
        showStatus('已尝试打开日历 '+VERSION);
      }catch(error){showStatus('打开失败：'+String(error?.message||error),'#bd584f');}
    };
    status.append(btn);
    document.body.append(status);
  }
  status.style.borderColor=color;
  status.querySelector('#scc-load-text').textContent='日历 '+VERSION+'：'+message;
}
async function boot(){
  showStatus('引导脚本运行正常，正在加载主模块');
  try{
    await import('./index.js?v=1.0.5');
    showStatus('主模块已执行，点击“打开日历”测试');
    if(location.hash==='#chat-calendar-debug') window.sakuChatCalendarOpen?.();
  }catch(error){
    console.error('[ChatCalendar] Boot failed',error);
    showStatus('加载失败：'+String(error?.message||error),'#bd584f');
  }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});
else boot();
