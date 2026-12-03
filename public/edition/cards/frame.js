// The original MCP card still owns its appearance, input and resize handshake.
// This local host also lets a visitor read a facts-only result and pause the sky.
window.editionMoving = false;
window.addEventListener('message', event => {
  if (event.source !== parent || event.data?.method !== 'edition/motion') return;
  const playing=event.data.params?.playing===true;
  if (playing && !window.editionMoving) requestAnimationFrame(()=>window.redrawEditionSky?.());
  window.editionMoving=playing;
  document.documentElement.dataset.editionPaused=String(!playing);
});
document.addEventListener('DOMContentLoaded',()=>{
  const root=document.getElementById('root');
  const observe=new MutationObserver(()=>{
    for(const text of root.querySelectorAll('span.info')){
      const index=[...text.closest('ol').children].indexOf(text.closest('li'));
      const button=document.createElement('button');
      button.type='button';button.className='info';button.dataset.details='';
      button.textContent=text.textContent;
      button.setAttribute('aria-label','View facts for '+text.closest('li').querySelector('b').textContent);
      button.addEventListener('click',()=>parent.postMessage({jsonrpc:'2.0',method:'edition/facts',params:{index}},'*'));
      text.replaceWith(button);
    }
  });
  observe.observe(root,{childList:true,subtree:true});
});
