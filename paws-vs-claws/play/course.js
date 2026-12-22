/* Paws vs Claws • one self-contained, deterministic practice course */
(function(root) {
  "use strict";
  // From Jump Dog/Game/GameScene.swift. Native coordinates point upward.
  const IMPULSE=900, GRAVITY=1760, HOLD=0.28, BOOST=72, GLIDE=0.40, SPEED=146;
  const DT=1/120, GOAL=10, X=94, HALF=61;
  const plan=["tap","tap","hold","tap","hold","hold","tap","tap","hold","tap"];
  const heights=[0,24,0,32,9,26,3,28,0,31,12];
  const home="https://dumhawk.com/paws-vs-claws/play/";
  function build(calm) {
    const platforms=[{x:X,y:0}];
    for(let i=1;i<=GOAL;i++){
      const flight=plan[i-1]==="hold"?286:149;
      const delta=(heights[i]-heights[i-1])*(plan[i-1]==="hold"?.22:.16);
      platforms.push({x:platforms[i-1].x+flight-delta+(calm||i===1?0:35),y:heights[i]});
    }
    return platforms;
  }
  class Round {
    constructor(calm=false) {
      this.calm=calm;
      this.platforms=build(calm);
      this.phase="ready";
      this.score=this.scroll=this.y=this.v=this.age=this.ticks=this.rest=0;
      this.held=this.glide=false;
      this.reason="";
    }
    get cue(){return plan[this.score] || "done"}
    get over(){return this.phase==="miss"||this.phase==="win"}
    get remaining(){return this.platforms[this.score].x+HALF-X-this.scroll}
    down(){
      if(this.phase!=="ready" && this.phase!=="land") return false;
      this.phase="air"; this.age=0; this.held=true; this.glide=false;
      this.v=IMPULSE; return true;
    }
    up(){ this.held=false; }
    miss(text){this.phase="miss"; this.reason=text; this.held=false}
    advance(seconds) {
      if(this.over || this.phase==="ready") return;
      this.rest+=Math.max(0,seconds);
      while(this.rest+1e-10>=DT&&!this.over) {
        this.rest-=DT;
        this.step();
      }
    }
    step(){
      this.ticks++;
      if (this.phase==="land"){
        if (!this.calm) {
          // Give late landings a little breathing room and keep early ones moving.
          const speed = Math.max(.26, Math.min(1.05, .39 + (this.remaining - HALF)/90));
          this.scroll+=SPEED*speed*DT;
        }
        if(this.remaining<0) this.miss("Jump a little sooner, before the edge slips away.");
        return;
      }
      this.age+=DT;
      if(this.held && !this.glide && this.age>=HOLD) {
        this.glide=true;
        this.v=Math.min(IMPULSE*1.16,this.v+BOOST);
      }
      this.v=Math.max(-1760,this.v-GRAVITY*(this.glide?GLIDE:1)*DT);
      const before=this.y;
      this.y+=this.v*DT;
      this.scroll+=SPEED*DT;
      const next=this.platforms[this.score+1];
      if(this.v<=0 && before>=next.y && this.y<=next.y) {
        const off=X+this.scroll-next.x;
        if(Math.abs(off)<=HALF){
          this.y=next.y;this.v=0;this.score++;this.held=false;
          this.phase=this.score===GOAL?"win":"land";
        }else {
          const msg=this.cue==="hold"&&!this.glide?"Hold a little longer for the wide gap."
            :this.cue==="tap"&&this.glide?"Release sooner for the short gap."
            :off<0?"Wait a little longer before jumping.":"Take off a little sooner.";
          this.miss(msg);
        }
      }
    }
  }
  function invite(team,n,calm=false){
    const side=team==="claws"?"claws":"paws";
    const score=Number.isInteger(n)&&n>=0&&n<=10?n:0;
    const ask=score===10?"Can you match all 10?":score===0?"Race me to 10 landings!":"Can you beat it?";
    const result=score===0?"":("I landed "+score+"/10. ");
    const text="Paws vs Claws practice · Team "+(side==="claws"?"Claws":"Paws")+(calm?" · No rush":"")+". "+result+ask;
    return {title:"Paws vs Claws",text,url:home+"#"+side+"-"+score+(calm?"-calm":"")};
  }
  function challenge(hash){
    const m=/^#(paws|claws)-(10|[0-9])(-calm)?$/.exec(hash);
    if (!m) return null;
    return {team:m[1]==="paws"?"claws":"paws",rival:m[1]==="paws"?"Paws":"Claws",score:Number(m[2]),calm:!!m[3]};
  }
  const api={Round,invite,challenge,plan,DT,X,HALF,IMPULSE,GRAVITY,HOLD,BOOST,GLIDE,SPEED};
  if(typeof module==="object" && module.exports)module.exports=api;
  else root.Hop=api;
})(globalThis);
