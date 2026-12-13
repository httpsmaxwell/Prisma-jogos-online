/* Histórico de telas; não guarda nem restaura jogadas ou informação privada. */
(() => {
  window.PrismaNavigation={register(options){
    const init=()=>{
      const ids=options.screens, token=crypto.randomUUID();
      let applying=false,index=0,trail=[];
      const visible=id=>{const el=document.getElementById(id);return el&&!el.hidden&&!el.classList.contains('hide');};
      function snapshot(){const id=ids.find(visible);if(!id)return null;return {id,...(options.snapshot?.(id)||{}),url:location.pathname+location.search+location.hash};}
      const signature=route=>route.id+':'+Boolean(route.join)+':'+Boolean(route.waiting);
      function stamp(route,replace=false){const data={...(history.state||{}),prismaScreen:{token,index,route}};history[replace?'replaceState':'pushState'](data,'',route.url);}
      function sync(){
        if(applying)return;const next=snapshot();if(!next)return;
        const previous=trail[index];
        if(previous&&signature(next)===signature(previous)){trail[index]=next;stamp(next,true);return;}
        if(previous?.waiting && /(?:game|place)$/.test(next.id)){trail[index]=next;stamp(next,true);return;}
        const ancestor=trail.slice(0,index).findLastIndex(route=>signature(route)===signature(next));
        if(ancestor>=0){applying=true;history.go(ancestor-index);return;}
        index++;trail=trail.slice(0,index);trail[index]=next;stamp(next);
      }
      const first=snapshot();if(!first)return;
      const menu={id:options.menu,url:location.pathname+location.search};
      trail=[menu];stamp(menu,true);
      if(signature(first)!==signature(menu)){index=1;trail.push(first);stamp(first);}
      const observer=new MutationObserver(sync);
      for(const id of ids){const el=document.getElementById(id);if(el)observer.observe(el,{attributes:true,attributeFilter:['class','hidden']});}
      for(const id of ['waiting-room','invite','join']){const el=document.getElementById(id);if(el)observer.observe(el,{attributes:true,attributeFilter:['class','hidden']});}
      document.querySelector('main')?.addEventListener('input',sync);
      addEventListener('popstate',event=>{
        const entry=event.state?.prismaScreen;if(entry?.token!==token)return;
        applying=true;
        try{
          document.activeElement?.blur();
          const previous=trail[index];index=entry.index;
          options.dispose?.(previous,entry.route);
          // Forward never resurrects a discarded match or a closed waiting room.
          let target=entry.route;
          if(/(?:game|place)$/.test(target.id)||target.waiting){
            target={id:options.fallback||options.menu,url:location.pathname+location.search};
            // O fallback não pode herdar o convite da entrada descartada.
            history.replaceState(history.state,'',target.url);
          }
          options.restore(target);
          trail[index]=snapshot()||target;stamp(trail[index],true);
        }finally{queueMicrotask(()=>{applying=false;});}
      });
    };
    if(document.readyState!=='complete')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  }};
})();
