(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const {challenge,X,HALF}=window.Hop;
  const canvas=$("scene"), ctx=canvas.getContext("2d");
  if(!ctx || !window.requestAnimationFrame) return;
  const point=$("field"), input=$("calm"), team=$("team"), tip=$("tip");
  const ink="#191934", violet="#5434cb", orange="#ffb444";
  const sprites={}, dots=[];
  if($("daily-date")&&!window.ParkDaily)return;
  const daily=window.ParkDaily?.mount($,window.Hop,location);
  const {Round,invite}=daily||window.Hop;
  const friend=daily?daily.guest:challenge(location.hash);
  // Daily and practice choose fixed tags. Never pass through a caller's query or score.
  const tag=daily ? daily.campaign : (friend ? "paws_practice_friend" : "paws_practice");
  if(tag){
    $("install").href="https://apps.apple.com/app/apple-store/id6759199023?pt=126899949&ct="+tag+"&mt=8";
    const android=$("android");
    if(android){
      const attribution="utm_source=dumhawk&utm_campaign="+tag;
      android.href="https://play.google.com/store/apps/details?id=com.dumhawk.pawsvsclaws&"+attribution+"&referrer="+encodeURIComponent(attribution);
    }
  }
  let side=friend?.team||"paws", state, frame=0, last=0, active=null, paused=false;
  let stamp=0,sharing=false;
  const cards=window.ParkCards?.mount($,invite,()=>sharing,daily);
  input.checked=friend?.calm??!!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if(friend&&!daily) $("rival").textContent="Team "+friend.rival+(friend.score?" scored "+friend.score+"/10":" challenges you")+(friend.calm?" · No rush":" · Practice");
  for(let i=0;i<10;i++) dots.push($("dots").appendChild(document.createElement("i")));
  ctx.scale(2,2);

  // Follow the native sprite factory by clearing only edge-connected neutral pixels.
  // The release character art has a light checkerboard beyond the ink contour.
  function pet(side,url) {
    const im=new Image();
    im.onload=()=>{
      const c=document.createElement("canvas"), n=im.naturalWidth;
      c.width=c.height=n;
      const g=c.getContext("2d");
      if(!g) return;
      g.drawImage(im,0,0);
      const p=g.getImageData(0,0,n,n), a=p.data, open=[0], seen=new Uint8Array(n*n);
      while(open.length){
        const i=open.pop();
        if(seen[i]) continue;
        seen[i]=1;
        const j=i*4, lo=Math.min(a[j],a[j+1],a[j+2]), hi=Math.max(a[j],a[j+1],a[j+2]);
        if(a[j+3]>25&&(lo<192||hi-lo>24))continue;
        a[j+3]=0;
        if(i%n)open.push(i-1);
        if((i+1)%n)open.push(i+1);
        if(i>=n)open.push(i-n);
        if(i<n*n-n)open.push(i+n);
      }
      g.putImageData(p,0,0);
      sprites[side]=c;
      if(state?.over&&side===team.dataset.team)cards?.finish(state,side,c);
      draw();
    };
    im.src=url;
  }
  function box(x,y,w,h,r,color,border=ink,size=3){
    ctx.beginPath();
    ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
    ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
    ctx.fillStyle=color;ctx.fill();
    if(border){ctx.lineWidth=size;ctx.strokeStyle=border;ctx.stroke()}
  }
  function text(s,x,y,size=20,color=ink) {
    ctx.fillStyle=color;ctx.textAlign="center";ctx.font="900 "+size+"px system-ui,sans-serif";ctx.fillText(s,x,y);
  }
  function draw(){
    if(!state)return;
    const floor=417;
    ctx.clearRect(0,0,520,495);
    ctx.fillStyle="rgba(255,252,234,.30)";ctx.fillRect(0,0,520,495);
    for(const [i,p] of state.platforms.entries()) {
      const x=p.x-state.scroll, y=floor-p.y*.85;
      if(x < -72 || x>592)continue;
      const next=i===state.score+1, current=i===state.score;
      const hold=state.cue==="hold";
      const color=current?"#97e4bd":next?(hold?"#c4adff":"#ffca63"):"#fff3d0";
      box(x-HALF,y+4,HALF*2,21,8,"#a66555");
      box(x-HALF,y,HALF*2,16,7,color);
      for(let j=-1;j<=1;j++)box(x+j*29-6,y+5,13,5,2,"#fffce69c",null);
      if(daily&&!state.calm&&i>0&&(next||current)){
        box(x-14,y-1,28,18,4,"#ffd544",ink,2);
        text("★",x,y+13,15);
      }
      if(next&&!state.over) {
        box(x-44,y-59,88,37,10,hold?violet:orange);
        text(hold?"HOLD":"TAP",x,y-33,21,hold?"white":ink);
        ctx.fillStyle=ink;ctx.beginPath();ctx.moveTo(x-7,y-15);ctx.lineTo(x+7,y-15);ctx.lineTo(x,y-6);ctx.fill();
      }
    }
    const feet=floor-state.y*.85;
    ctx.save();
    ctx.translate(X,feet-27);
    if(state.phase==="air")ctx.rotate(-Math.min(.19,Math.max(-.16,state.v/3500)));
    if(state.phase==="air"&&state.glide) {
      for(let j=0;j<3;j++)box(-71+j*6,-14+j*13,27-j*4,5,2,"#fffef7",null);
    }
    if(sprites[side])ctx.drawImage(sprites[side],-44,-42,86,76);
    else {
      box(-28,-20,56,46,15,side==="paws"?"#eceef7":orange);
      box(-26,-30,13,17,5,orange);box(12,-30,13,17,5,orange);
      box(-11,-3,5,9,2,ink,null);box(11,-3,5,9,2,ink,null);
      box(-4,9,9,6,2,ink,null);
    }
    ctx.restore();
    if(state.phase==="air"){
      const label=state.glide?"Glide!":state.held?"Keep holding…":"Hop!";
      const offset=248;
      box(offset-85,14,170,37,13,"#fff9ed");
      text(label,offset,40,19);
    }
    if(state.phase==="win"){
      for(let i=0;i<31;i++) {
        ctx.save();ctx.translate((i*137)%510,30+(i*53)%300);ctx.rotate(i*2.9);
        box(0,0,8,18,2,[orange,violet,"#5bcb99"][i%3],ink,1);ctx.restore();
      }
    }
  }
  function refresh(){
    const ready=state.phase==="ready", over=state.over;
    const cue=state.cue==="hold"?"Hold to glide":"Tap for a short jump";
    input.disabled=team.disabled=!(ready||over);
    team.textContent=(side==="claws"?"Team Claws":"Team Paws")+" ⇄";
    team.dataset.team=side;
    team.setAttribute("aria-label",(side==="claws"?"Team Claws. Switch to Paws":"Team Paws. Switch to Claws"));
    $("count").textContent=state.score+" / 10";
    dots.forEach((d,i)=>d.className=i<state.score?(daily&&state.hits[i]?"hit center":"hit"):"");
    $("signal").textContent=paused?"Tap to resume":ready?"Tap to start":state.phase==="miss"?"Tap to retry":state.phase==="win"?"10 for 10!":"";
    const message=paused?"Paused. Return to the park to continue.":ready?(input.checked?"Tap to jump. The park waits after each landing.":"Tap the park or use Space to start."):
      state.phase==="win"?"All 10! Challenge a friend or tap to play again.":state.phase==="miss"?state.score+" of 10. "+state.reason:
      state.phase==="land"?state.score+" of 10. "+cue+".":state.glide?"Gliding. Release before the next jump.":"Jumping…";
    if(tip.textContent!==message)tip.textContent=message;
    $("share").disabled=!ready&&!over;
    $("share").textContent=over&&state.score>0?"Share game link ↗":"Challenge a friend ↗";
    daily?.show(state);
    if(over)cards?.finish(state,side,sprites[side]);
    $("again").setAttribute("aria-label",(over?"Retry":"Reset")+(daily?" daily course":" practice"));
    $("again").textContent=over?"↻ Retry":"↻ Reset";
    draw();
  }
  function reset() {
    cancelAnimationFrame(frame); frame=0; paused=false; active=null; stamp++;
    $("manual").hidden=true; $("manual").value=""; $("notice").textContent="";
    cards?.clear();
    state=new Round(input.checked); refresh();
  }
  function animate(now){
    frame=0;
    if(paused||state.over||state.phase==="ready")return;
    const before=state.phase, glide=state.glide;
    state.advance(Math.max(0,Math.min(.1,(now-last)/1000)));last=now;
    if(before!==state.phase||glide!==state.glide)refresh(); else draw();
    if(!state.over&&!(state.calm&&state.phase==="land"))frame=requestAnimationFrame(animate);
  }
  function resume(){
    if(!frame){last=performance.now();frame=requestAnimationFrame(animate)}
  }
  function start(key,auto=false){
    if(active!==null)return;
    if(paused){paused=false;refresh();resume();return}
    if(state.over)reset();
    if(!state.down())return;
    stamp++;$("manual").hidden=true;$("manual").value="";$("notice").textContent="";
    if(!auto) active=key;
    else if(key==="short")state.up();
    refresh();resume();
  }
  function end(key){
    if(key!==active)return;
    active=null;
    state.up();
  }
  point.addEventListener("pointerdown",e=>{
    if(e.isPrimary===false||e.button!==0)return;
    e.preventDefault();point.setPointerCapture?.(e.pointerId);start(e.pointerId);
  });
  for(const event of ["pointerup","pointercancel","lostpointercapture"])point.addEventListener(event,e=>end(e.pointerId));
  point.addEventListener("contextmenu",e=>e.preventDefault());
  point.addEventListener("click",e=>{if(e.detail===0)start("short",true)});
  document.addEventListener("keydown",e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||!(e.code==="Space"||e.key==="Enter"))return;
    if(e.target!==point&&e.target!==document.body)return;
    e.preventDefault();
    if(!e.repeat)start(e.code||e.key);
  });
  document.addEventListener("keyup",e=>end(e.code||e.key));
  function pause(){
    active=null;state.up();
    if(!state.over&&state.phase!=="ready"){
      paused=true;cancelAnimationFrame(frame);frame=0;refresh();
    }
  }
  document.addEventListener("visibilitychange",()=>{if(document.hidden)pause()});
  window.addEventListener("blur",pause);
  team.onclick=()=>{side=side==="claws"?"paws":"claws";reset()};
  input.onchange=reset;
  $("again").onclick=()=>{const retry=state.over;reset();point.focus({preventScroll:true});if(retry)start("short",true)};
  $("quick").onclick=()=>start("short",true);
  $("long").onclick=()=>start("long",true);
  $("share").onclick=async()=>{
    if(sharing||cards?.sending||(!state.over&&state.phase!=="ready"))return;
    const link=invite(side,state.score,input.checked), msg=link.text+"\n"+link.url;
    const generation=stamp;
    sharing=true;$("notice").textContent="";$("manual").hidden=true;
    try{
      if(typeof navigator.share==="function")await navigator.share(link);
      else{await navigator.clipboard.writeText(msg);if(stamp===generation)$("notice").textContent="Invite copied. Paste it into a chat."}
    }catch(err){
      if(err?.name!=="AbortError"&&stamp===generation){
        $("notice").textContent="Copy this invite to send it yourself.";
        $("manual").value=msg;$("manual").hidden=false;$("manual").focus();$("manual").select();
      }
    }finally{sharing=false}
  };
  reset();
  for(const [side,url] of Object.entries(window.practicePets||{}))pet(side,url);
  $("fallback").hidden=true;
  for(const key of ["arcade","share","assist"]) $(key).hidden=false;
})();
