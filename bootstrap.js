// Quiet loader for Chat Calendar. Show errors only in the browser console.
import('./index.js?v=1.0.10').catch(error=>{
  console.error('[ChatCalendar] Failed to load main module',error);
  alert('聊天日历加载失败：'+(error?.message||String(error)));
});
