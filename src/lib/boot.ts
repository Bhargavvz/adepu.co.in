/**
 * Runs before the first paint so the saved colours and text size never flash. Its hash goes into the
 * content security policy, so it must stay a plain string that never changes per request.
 */
export const BOOT_SCRIPT = `try{var d=document.documentElement,s=localStorage;d.dataset.theme=s.theme||'auto';d.dataset.text=s.text||'normal';if(/(^|; )adepu_in=1/.test(document.cookie)){d.dataset.family='';if('publicHome'in d.dataset)location.replace((d.lang==='te'?'/te':'')+'/home')}}catch(e){}`
