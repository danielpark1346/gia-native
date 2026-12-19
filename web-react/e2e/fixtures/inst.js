(function(){
  const seen=new Set(); let buf=[]; let busy=false;
  function flush(){ if(!buf.length) return; const b=buf.join('\n'); buf=[]; try{navigator.sendBeacon('http://127.0.0.1:8767/', b);}catch(e){} }
  setInterval(flush,300); addEventListener('pagehide',flush);
  function desc(t){ try{ if(t===window) return 'window'; if(t===document) return 'document'; if(!t||!t.nodeType) return String(t&&t.constructor&&t.constructor.name);
      if(t.nodeType!==1) t=t.parentElement||t; if(!t||!t.tagName) return '?';
      let s=t.tagName.toLowerCase()+(t.id?'#'+t.id:'')+(typeof t.className==='string'&&t.className?'.'+t.className.trim().split(/\s+/).slice(0,2).join('.'):'');
      const a=t.parentElement&&t.parentElement.closest('[id]'); return s+(a?' in #'+a.id:'')+(t.isConnected?'':' [detached]'); }catch(e){return '?'} }
  function rec(op,t,extra){ if(busy) return; busy=true; try{
      const st=(new Error().stack||'').split('\n').slice(1);
      let fr=null; for(const l of st){ if(l.includes('inst.js')||l.includes('<anonymous>')&&!l.includes('.html')) continue; fr=l; break; }
      if(!fr||!/react\.html/.test(fr)) return;
      const m=fr.match(/at (?:async )?([^\s(]*)\s*\(?.*react\.html:(\d+):(\d+)/); if(!m) return;
      const key=op+'|'+m[2]+'|'+desc(t)+(extra?'|'+extra:'');
      if(seen.has(key)) return; seen.add(key); buf.push(key+'|'+(m[1]||'anon'));
    }finally{busy=false;} }
  const wrapM=(P,n,tFn)=>{ const o=P[n]; if(!o) return; P[n]=function(...a){ rec(n,tFn?tFn(this,a):this,(n==='addEventListener'||n==='removeEventListener')?a[0]:(n==='setAttribute'||n==='removeAttribute'||n==='toggleAttribute')?a[0]:''); return o.apply(this,a); }; };
  const wrapS=(P,n)=>{ const d=Object.getOwnPropertyDescriptor(P,n); if(!d||!d.set) return; Object.defineProperty(P,n,{...d,set(v){ rec('set:'+n,this); return d.set.call(this,v);} }); };
  ['appendChild','insertBefore','removeChild','replaceChild'].forEach(n=>wrapM(Node.prototype,n));
  ['append','prepend','remove','replaceWith','before','after','insertAdjacentHTML','insertAdjacentElement','setAttribute','removeAttribute','toggleAttribute','replaceChildren'].forEach(n=>wrapM(Element.prototype,n));
  wrapM(EventTarget.prototype,'addEventListener');
  ['innerHTML','outerHTML','className'].forEach(n=>wrapS(Element.prototype,n));
  wrapS(Node.prototype,'textContent');
  ['hidden','innerText','onclick','oninput','onchange','onscroll','onkeydown','ontouchstart','onpointerdown','dir','title'].forEach(n=>wrapS(HTMLElement.prototype,n));
  ['value','checked','disabled','placeholder'].forEach(n=>{wrapS(HTMLInputElement.prototype,n);});
  ['value','placeholder','disabled'].forEach(n=>wrapS(HTMLTextAreaElement.prototype,n));
  wrapS(HTMLButtonElement.prototype,'disabled'); wrapS(HTMLSelectElement.prototype,'value');
  ['src','poster','currentTime','muted'].forEach(n=>wrapS(HTMLMediaElement.prototype,n)||0); wrapS(HTMLImageElement.prototype,'src');
  ['scrollTop','scrollLeft'].forEach(n=>wrapS(Element.prototype,n));
  ['add','remove','toggle','replace'].forEach(n=>{ const o=DOMTokenList.prototype[n]; DOMTokenList.prototype[n]=function(...a){ rec('cls.'+n+'('+a[0]+')',this.__el||null); return o.apply(this,a); }; });
  const cl=Object.getOwnPropertyDescriptor(Element.prototype,'classList'); Object.defineProperty(Element.prototype,'classList',{...cl,get(){ const l=cl.get.call(this); try{ if(!l.__el) Object.defineProperty(l,'__el',{value:this}); }catch(e){} return l; }});
  const sp=CSSStyleDeclaration.prototype;
  for(const n of Object.getOwnPropertyNames(sp)){ const d=Object.getOwnPropertyDescriptor(sp,n); if(d&&d.set&&/^[a-z]/.test(n)&&!/^(cssText|length|parentRule)$/.test(n)||n==='cssText'){ Object.defineProperty(sp,n,{...d,set(v){ rec('style.'+n,null); return d.set.call(this,v);} }); } }
  const spp=sp.setProperty; sp.setProperty=function(...a){ rec('style.setProperty('+a[0]+')',null); return spp.apply(this,a); };
})();
