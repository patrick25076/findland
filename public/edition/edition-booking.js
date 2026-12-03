(() => {
  const storyCopy = {
    safari:'“Can you find a husky safari for two in Rovaniemi on Friday morning?”',
    repair:'“There’s a leak under my sink in Kallio. Who can fix it?”'
  };
  const host = document.getElementById('demo-frame');
  const slot = document.getElementById('card-slot');
  const controls = document.getElementById('host-actions');
  const confirm = document.getElementById('confirmation');
  const announcement = document.getElementById('flow-announcement');
  const restart = document.getElementById('restart');
  const dialog = document.getElementById('source-dialog');
  let story, stage, frame, selected, time, run, index, envelope;
  let visible=false;

  function send(message) {
    frame?.contentWindow.postMessage({jsonrpc:'2.0',...message},'*');
  }
  function motion() {
    send({method:'edition/motion',params:{playing:visible && !document.hidden && document.documentElement.dataset.motionPlaying==='true'}});
  }
  addEventListener('edition-motion',motion);
  document.addEventListener('visibilitychange',motion);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;motion();}).observe(host);

  function announce(text) { announcement.textContent=text; }
  function action(label,fn) {
    const button=document.createElement('button');
    button.type='button';button.className='quiet-action';button.textContent=label;
    button.addEventListener('click',fn);
    controls.append(button);
  }
  function display(next,view) {
    stage=next;envelope=view;
    confirm.hidden=true;
    restart.hidden=stage==='comparison';
    host.querySelectorAll('.flow-nav li').forEach((el,i)=>{
      if (['comparison','business','booking'][i]===stage) el.setAttribute('aria-current','step');
      else el.removeAttribute('aria-current');
    });
    // Crossfade: the old card stays on screen until the new one has drawn and told us its height, so a
    // switch never flashes an empty frame or jumps in size.
    const old=frame;
    const oldHeight=old?.getBoundingClientRect().height;
    if(old){send({id:'close',method:'ui/resource-teardown',params:{}});old.classList.remove('current');old.classList.add('outgoing');}
    slot.querySelector('.plain-answer')?.remove();
    frame=document.createElement('iframe');
    frame.title={comparison:'Matching businesses',business:'Business details',booking:'Booking status'}[stage];
    frame.setAttribute('sandbox','allow-scripts');
    frame.className='current'+(old?' incoming':'');
    if(oldHeight)frame.style.height=Math.min(620,oldHeight)+'px';
    frame.src='/edition/cards/edition-card.html';
    slot.querySelectorAll('iframe.outgoing').forEach(f=>{if(f!==old)f.remove();});
    slot.append(frame);
    if(old){const mine=frame;mine.reveal=()=>{if(!mine.classList.contains('incoming'))return;mine.classList.remove('incoming');old.classList.add('gone');setTimeout(()=>old.remove(),340);};setTimeout(()=>mine.reveal(),1200);}
    updateControls();
    announce(view.say || view.data?.say || frame.title);
  }
  function chooseStory(key) {
    if(!Object.hasOwn(editionFixtures,key))return;
    story=editionFixtures[key];
    // The sample shows only businesses with a scripted owner reply, so every "Ask the owner" leads somewhere.
    const r=story.comparison.data.results;
    story.comparison.data.results=r.filter(b=>story.journeys[b.id]);
    selected=null;time=null;run=null;index=0;
    document.querySelector('.story-picks input[value="'+key+'"]').checked=true;
    document.getElementById('request-quote').textContent=storyCopy[key];
    display('comparison',story.comparison);
  }
  function details(business) {
    selected=business;
    display('business',{type:'business',ok:true,mode:'fixture',say:business.name,data:business});
  }
  function showBooking() {
    display('booking',run.states[index]);
  }
  function nextState() {
    if(!run || index>=run.states.length-1)return;
    index++;
    showBooking();
  }
  function cancel() {
    if(!run?.cancelled || envelope.data.status!=='in_window')return;
    run={states:[run.cancelled]};index=0;showBooking();
  }
  function updateControls() {
    controls.replaceChildren();
    if(stage==='business'){
      action('Back to matches',()=>display('comparison',story.comparison));
    }else if(stage==='booking'){
      const status=envelope.data?.status;
      if(index<run.states.length-1){
        const label={sent_to_owner:'Show owner’s reply',confirmed:'Open cancellation window',in_window:'End demo window'}[status];
        if(label)action(label,nextState);
      }
      if(status==='in_window' && run.cancelled)action('Cancel this booking',cancel);
    }
  }

  // Match the chat message emitted by the original card against the finite
  // business/time choices in its displayed fixture. Never send it to a service.
  function matchRequest(text,business,party) {
    const suffix=party ? ', '+party+(party===1?' person':' people') : '';
    return business.times.find(t=>text==='Book '+business.name+' ('+business.id+') for '+t.label+suffix+'. Confirm the details with me first.');
  }
  // Cards v3 send "Ask <name> for the <offer>, <when>, for <n>." from their "Ask the owner" buttons.
  const askedFor=(text,b)=>typeof text==='string' && text.startsWith('Ask '+b.name);
  const askedTime=(text,b)=>b.times.find(t=>t.when_label && text.includes(t.when_label)) || b.times.find(t=>t.label && text.includes(t.label));
  function onMessage(text) {
    if(stage==='comparison'){
      const party=story.comparison.data.request.party_size;
      const business=story.comparison.data.results.find(b=>(b.bookable && matchRequest(text,b,party)) || askedFor(text,b));
      if(!business)return false;
      details(business);
      return true;
    }
    if(stage==='business' && selected.bookable){
      const chosen=matchRequest(text,selected,null) || (askedFor(text,selected) ? (askedTime(text,selected) || selected.times.find(t=>story.journeys[selected.id]?.[t.at])) : null);
      if(!chosen || !story.journeys[selected.id]?.[chosen.at])return false;
      time=chosen;
      const count=story.comparison.data.request.party_size;
      document.getElementById('request-summary').textContent=selected.name+' · '+chosen.label+' · '+count+(count===1?' person':' people')+'.';
      confirm.hidden=false;controls.replaceChildren();
      document.getElementById('send-request').focus({preventScroll:true});
      confirm.scrollIntoView({block:'nearest'});
      return true;
    }
    if(stage==='booking' && envelope.data?.status==='counter_offer' && run.accepted){
      const data=envelope.data;
      if(text==='Take the owner\'s other time, '+data.owner_answer.other_label+', for booking '+data.id+'.'){
        run=run.accepted;
      }else if(text==='Turn down the owner\'s other time for booking '+data.id+'.'){
        // The fixture retains the offer for audit; a resolved offer has no actions.
        const decline=structuredClone(run.declined);
        decline.data.owner_answer=null;
        run={states:[decline]};
      }else return false;
      index=0;showBooking();return true;
    }
    return false;
  }
  function source(url) {
    if(!selected)return false;
    const facts=selected.facts.filter(f=>f.source===url || url===selected.website);
    if(!facts.length)return false;
    document.getElementById('source-address').textContent=url;
    const nodes=facts.map(f=>{const li=document.createElement('li');li.textContent=f.value;return li;});
    document.getElementById('source-facts').replaceChildren(...nodes);
    dialog.showModal();
    return true;
  }
  window.addEventListener('message',event=>{
    if(event.source!==frame?.contentWindow || event.data?.jsonrpc!=='2.0')return;
    const m=event.data,params=m.params||{};
    // Keep the sender, since some actions replace the active frame.
    const reply=(result)=>event.source.postMessage({jsonrpc:'2.0',id:m.id,result},'*');
    const fail=()=>event.source.postMessage({jsonrpc:'2.0',id:m.id,error:{code:-32602,message:'Unavailable in this sample'}},'*');
    if(m.method==='ui/initialize'){
      reply({protocolVersion:'2026-01-26',hostInfo:{name:'FindLand Edition',version:'1'},hostCapabilities:{openLinks:{},serverTools:{}},hostContext:{theme:'dark',displayMode:'inline',locale:'en-GB',timeZone:'Europe/Helsinki'}});
    }else if(m.method==='ui/notifications/initialized'){
      send({method:'ui/notifications/tool-result',params:{structuredContent:envelope,content:[{type:'text',text:envelope.say||''}]}});
      motion();
    }else if(m.method==='ui/notifications/size-changed'){
      if(Number.isFinite(params.height) && params.height>0)frame.style.height=Math.min(1600,Math.ceil(params.height))+'px';
      if(frame.reveal)requestAnimationFrame(()=>frame.reveal());
    }else if(m.method==='edition/facts' && stage==='comparison'){
      const row=story.comparison.data.results[params.index];
      if(row && !row.bookable)details(row);
    }else if(m.method==='ui/message'){
      if(onMessage(params.content?.[0]?.text))reply({});else fail();
    }else if(m.method==='ui/open-link'){
      if(source(params.url))reply({});else fail();
    }else if(m.method==='tools/call' && params.name==='get_booking' && stage==='booking' && params.arguments?.id===envelope.data?.id){
      if(index<run.states.length-1){
        index++;envelope=run.states[index];updateControls();announce(envelope.data.say);
      }
      reply({structuredContent:envelope,content:[{type:'text',text:envelope.say}]});
    }else if(m.method==='ui/update-model-context')reply({});
    else if(m.method && m.id!=null)fail();
  });

  document.getElementById('send-request').addEventListener('click',()=>{
    if(confirm.hidden || stage!=='business' || !time)return;
    run=story.journeys[selected.id][time.at];index=0;showBooking();host.focus({preventScroll:true});
    host.scrollIntoView({block:'nearest'});
  });
  document.getElementById('change-time').addEventListener('click',()=>details(selected));
  document.getElementById('close-source').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
  document.querySelector('.story-picks').addEventListener('change',event=>chooseStory(event.target.value));
  restart.addEventListener('click',()=>chooseStory(document.querySelector('[name="story"]:checked').value));
  document.getElementById('owner-example').addEventListener('click',()=>{
    chooseStory('repair');
    selected=story.comparison.data.results.find(b=>b.id==='door-kaamos-putki');time=selected.times[0];
    run=story.journeys[selected.id][time.at];index=run.states.findIndex(e=>e.data?.status==='counter_offer');
    showBooking();host.focus({preventScroll:true});host.scrollIntoView({block:'center'});
  });
  chooseStory('safari');

  // Until the visitor touches the demo, it turns between the two stories on its own. Pointer over it pauses;
  // any choice inside it, or keyboard focus, stops the turning for good.
  let rotating=true, over=false;
  const stopRotating=()=>{rotating=false;};
  host.addEventListener('pointerenter',()=>{over=true;});
  host.addEventListener('pointerleave',()=>{over=false;});
  host.addEventListener('focusin',stopRotating);
  document.querySelector('.story-picks').addEventListener('pointerdown',stopRotating);
  addEventListener('message',e=>{if(e.source===frame?.contentWindow && ['ui/message','ui/open-link','edition/facts'].includes(e.data?.method))stopRotating();});
  setInterval(()=>{
    if(!rotating||over||!visible||document.hidden||stage!=='comparison'||matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.motionPlaying==='false')return;
    chooseStory(story===editionFixtures.safari?'repair':'safari');
  },7000);
})();
