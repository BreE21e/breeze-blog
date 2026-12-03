(() => {
  "use strict";
  const root=document.documentElement;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  if(!root.classList.contains("read-intro"))return;
  if(reduced.matches || !window.IntersectionObserver || !CSS.supports("mask-image","linear-gradient(black,transparent)")){
    root.classList.remove("read-intro");return;
  }
  // Keep the original DOM. Measure wrapped lines directly so links, selection and heading targets stay usable.
  const selector=".intro-deck,.byline,.prose :is(p,h1,h2,h3,h4,h5,h6,li,dt,dd,figcaption,td,th),.prose pre>code";
  const targets=[...document.querySelectorAll(selector)].filter(el=>el.textContent.trim() && !el.querySelector("p,ul,ol,table,pre,img,figure"));
  const active=new Map();
  const timePerLine=57, fadeMs=235;
  let frame=0, enabled=true;
  function lineBoundaries(el) {
    const box=el.getBoundingClientRect(), style=getComputedStyle(el);
    const lineHeight=parseFloat(style.lineHeight) || parseFloat(style.fontSize)*1.45;
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT), range=document.createRange(), centers=[];
    for(let node=walker.nextNode();node;node=walker.nextNode()){
      if(!node.textContent.trim())continue;
      range.selectNodeContents(node);
      for(const r of range.getClientRects()) if(r.width>.1 && r.height>.5) centers.push(r.top+r.height/2-box.top);
    }
    centers.sort((a,b)=>a-b);
    const rows=[];
    for(const center of centers) if(!rows.length || center-rows[rows.length-1]>lineHeight*.47)rows.push(center);
    const edges=[0];
    for(let i=1;i<rows.length;i++)edges.push((rows[i-1]+rows[i])*.5);
    edges.push(box.height);
    return edges.map(value=>value.toFixed(1)+"px");
  }
  function reveal(el) {
    active.delete(el);el.removeAttribute("data-lines");el.style.removeProperty("mask-image");
  }
  function paint(now) {
    frame=0;
    for(const [el,a] of active){
      const age=now-a.start;
      if(age>=a.end){reveal(el);continue;}
      if(age<0)continue;
      const stops=[];
      for(let i=0;i<a.edges.length-1;i++){
        const t=Math.max(0,Math.min(1,(age-i*a.step)/fadeMs));
        const alpha=(t*t*(3-2*t)).toFixed(2);
        stops.push("rgba(0,0,0,"+alpha+") "+a.edges[i]+" "+a.edges[i+1]);
      }
      el.style.maskImage="linear-gradient(to bottom,"+stops.join(",")+")";
      el.dataset.lines="showing";
    }
    if(active.size)frame=requestAnimationFrame(paint);
  }
  const observer=new IntersectionObserver(entries=>{
    if(!enabled)return;
    const incoming=entries.filter(e=>e.isIntersecting && e.target.dataset.lines==="waiting")
      .sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top || a.boundingClientRect.left-b.boundingClientRect.left);
    const now=performance.now();
    let delay=0;
    for(const item of incoming){
      const el=item.target;
      observer.unobserve(el);
      const edges=lineBoundaries(el), step=Math.min(timePerLine,600/Math.max(1,edges.length-2));
      active.set(el,{edges,step,start:now+delay,end:(edges.length-2)*step+fadeMs});
      delay=Math.min(310,delay+Math.min(160,(edges.length-1)*step));
    }
    if(active.size && !frame)frame=requestAnimationFrame(paint);
  },{rootMargin:"0px 0px 8px 0px"});
  function finish(){
    enabled=false;cancelAnimationFrame(frame);observer.disconnect();
    targets.forEach(reveal);root.classList.remove("read-intro","lines-ready");
  }
  targets.forEach(el=>{el.dataset.lines="waiting";});
  root.classList.add("lines-ready");
  const title=document.querySelector(".post-intro h1");
  const gate=title?.getAnimations?.().filter(a=>a.animationName==="reading-title") || [];
  Promise.allSettled(gate.map(a=>a.finished)).then(()=>{
    if(enabled)targets.forEach(el=>observer.observe(el));
  });
  let viewWidth=window.innerWidth;
  window.addEventListener("resize",()=>{
    if(window.innerWidth!==viewWidth){viewWidth=window.innerWidth;for(const el of active.keys())reveal(el);}
  });
  document.fonts?.addEventListener("loadingdone",()=>{for(const el of active.keys())reveal(el);});
  document.addEventListener("focusin",event=>{const el=event.target.closest("[data-lines]");if(el)reveal(el);});
  window.addEventListener("hashchange",finish,{once:true});
  window.addEventListener("beforeprint",finish,{once:true});
  window.addEventListener("pageshow",e=>{if(e.persisted)finish();});
  reduced.addEventListener("change",e=>{if(e.matches)finish();});
})();