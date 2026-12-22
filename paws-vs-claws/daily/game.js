(function(root){
  "use strict";
  const D=root.ParkCourse;
  if(!D)return;
  function mount(get,Hop,location){
    const today=()=>D.stamp(Date.now()),current=today();
    const guest=D.parse(location.hash,current);
    const day=guest?.day||(D.valid(current)?current:D.FIRST);
    const date=D.label(day),number=D.number(day);
    const Round=D.roundClass(Hop,day);
    const end=D.midnight(day)+D.DAY;
    const save=get("remember"),history=get("record"),best=get("best"),first=get("first");
    const key="paws.daily.v1";
    let stats={},round=null,done=null;
    const restore=()=>{
      try{
        const saved=JSON.parse(root.localStorage.getItem(key));
        if(saved?.v!==1)return;
        save.checked=true;
        for(const mode of ["calm","classic"])stats[mode]=D.clean(saved[mode]);
      }catch{ /* Private browsing still gets a playable session. */ }
    };
    const persist=()=>{
      if(!save.checked)return;
      try{
        root.localStorage.setItem(key,JSON.stringify({v:1,classic:stats.classic,calm:stats.calm}));
        get("memory").textContent="On this browser only. Uncheck to clear saved scores.";
      }catch{
        save.checked=false;
        get("memory").textContent="Storage unavailable. Scores last until you close this page.";
      }
    };
    save.checked=false;
    if(day===current)restore();
    save.onchange=()=>{
      if(save.checked){persist();return}
      try{
        root.localStorage.removeItem(key);
        get("memory").textContent="This page still shows your scores until you leave.";
      }catch{get("memory").textContent="Use browser settings to clear saved scores."}
    };
    get("daily-date").textContent="Daily #"+number+" · "+date+" UTC";
    get("install").href="https://apps.apple.com/app/apple-store/id6759199023?pt=126899949&ct="+D.campaign(guest,location.search)+"&mt=8";
    const rival=get("rival");
    if(guest){
      rival.hidden=false;
      rival.textContent="Team "+guest.rival+(guest.score?" · "+D.result(guest.score,guest.stars,guest.calm):" invited you to play");
    }
    function clock(){
      const left=Math.ceil((end-Date.now())/60000);
      const old=day!==today();
      get("fresh").hidden=!old;
      history.hidden=get("settings").hidden=old;
      get("clock").textContent=!D.valid(today())?"Check your device date to save scores":old?"Past course · scores are for this round only":
        "Next course in "+Math.floor(left/60)+"h "+(left%60)+"m";
    }
    clock();
    root.setInterval(clock,30000);
    document.addEventListener("visibilitychange",clock);
    root.addEventListener("pageshow",clock);
    function invite(side,score,calm,stars=round?.stars||0){
      return D.invite(day,side,score,calm,stars);
    }
    function show(state){
      round=state;
      const mode=state.calm?"calm":"classic",old=day!==today();
      if(state.over&&done!==state){
        done=state;
        if(!old){
          stats[mode]=D.finish(stats[mode],day,state.score,state.stars);
          persist();
        }
      }
      const m=stats[mode],fmt=v=>(Math.floor(v/11)+"/10"+(state.calm?"":" · "+(v%11)+" ★"));
      const live=!old&&m?.day===day;
      const earned=get("stars");
      earned.hidden=state.calm;
      earned.textContent=state.calm?"No rush":state.stars+" ★";
      earned.setAttribute("aria-label",state.calm?"No rush":state.stars+" center stars");
      history.hidden=old;
      first.textContent=live?fmt(m.first):"—";
      best.textContent=live?fmt(m.best):"—";
      get("streak").textContent=(!old&&m?.win&&D.midnight(m.win)>=D.midnight(day)-D.DAY?m.streak:0)+"d";
      const note=get("compare");
      note.hidden=!state.over;
      if(state.over){
        const score=D.result(state.score,state.stars,state.calm);
        let message="Your run · "+score;
        if(guest?.score&&state.calm===guest.calm){
          const diff=state.score*11+state.stars-(guest.score*11+guest.stars);
          message=(diff>0?"You beat the challenge!":diff===0?"You matched it!":"Try again to catch Team "+guest.rival+".")+" "+score;
        }
        note.textContent=message;
      }
      get("hint").textContent=state.calm?"The park waits after each jump. Stars are for timed runs.":"Land in the gold center for a star. More stars break a tie.";
      get("settings").hidden=old;
      if(state.over)clock();
    }
    return {Round,guest,invite,show,number,day};
  }
  root.ParkDaily={mount};
})(globalThis);
