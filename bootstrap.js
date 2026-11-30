(async()=>{
const show=(t,c)=>{const d=document.createElement('div');d.textContent=t;d.style.cssText='position:fixed;top:60px;left:10px;right:10px;z-index:2147483647;color:white;padding:16px;font-size:16px;background:'+c;document.body.append(d);setTimeout(()=>d.remove(),c==='green'?4000:60000);};
try{await import('./index.js?v=1.0.9');show('日历已加载','green');}catch(e){show('日历加载失败：'+(e&&e.message||e),'red');}
})();