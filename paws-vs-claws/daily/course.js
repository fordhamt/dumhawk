/* Daily courses are calculated on the device. Keep the v1 recipe stable for rematches. */
(function(root){
  "use strict";
  const DAY=86400000, FIRST="20261222", BASE="https://dumhawk.com/paws-vs-claws/daily/";
  const stamp=ms=>new Date(ms).toISOString().slice(0,10).replaceAll("-","");
  const midnight=d=>Date.UTC(+d.slice(0,4),+d.slice(4,6)-1,+d.slice(6));
  const valid=d=>typeof d==="string" && /^20[0-9]{6}$/.test(d) && d>=FIRST && stamp(midnight(d))===d;
  const number=d=>1+(midnight(d)-midnight(FIRST))/DAY;
  const label=d=>new Date(midnight(d)).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});

  function layout(day) {
    if(!valid(day))throw new RangeError("Invalid course date");
    let x=number(day)+491;
    function pick(limit){
      x=(Math.imul(x,1664525)+1013904223)>>>0;
      return Math.floor((x/4294967296)*limit);
    }
    // Always start with a hop. The next nine include four or five glides.
    const order=Array.from({length:9},(_,i)=>i+1);
    for(let i=order.length-1;i>0;i--){
      const j=pick(i+1);
      [order[j],order[i]]=[order[i],order[j]];
    }
    const moves=Array(10).fill("tap");
    for(const i of order.slice(0,4+pick(2)))moves[i]="hold";
    const heights=[0],marks=[0];
    for(let i=0;i<10;i++){
      heights.push(pick(9)*4);
      if(i>0)marks.push(24+pick(12));
    }
    return {moves,heights,marks};
  }
  function roundClass(Hop,day){
    const {moves,heights,marks}=layout(day);
    return class DailyRound extends Hop.Round {
      constructor(calm=false){
        super(calm);
        this.day=day;
        this.stars=0;
        this.hits=[];
        this.moves=moves;
        this.platforms=[{x:Hop.X,y:0}];
        for(let i=0;i<moves.length;i++){
          const glide=moves[i]==="hold",h=heights[i+1];
          const flight=(glide?286:149)-(h-heights[i])*(glide?.22:.16);
          this.platforms.push({x:this.platforms[i].x+flight+(calm?0:marks[i]),y:h});
        }
      }
      get cue(){return moves[this.score]||"done"}
      get target(){return marks[this.score]}
      step(){
        const n=this.score;
        super.step();
        if(this.score!==n){
          const center=!this.calm && Math.abs(Hop.HALF-this.remaining)<=14;
          this.hits.push(center);
          if(center)this.stars++;
        }
      }
    };
  }

  function parse(hash,today){
    const m=/^#v1-(20\d{6})-(paws|claws)-(10|\d)-(10|\d|calm)$/.exec(hash);
    if(!m||!valid(m[1])||m[1]>today)return null;
    const calm=m[4]==="calm",score=+m[3],stars=calm?0:+m[4];
    if(stars>score)return null;
    return {day:m[1],team:m[2]==="paws"?"claws":"paws",rival:m[2]==="paws"?"Paws":"Claws",calm,score,stars};
  }
  function result(score,stars,calm){
    return score+"/10"+(calm?" · No rush":" · "+stars+(stars===1?" star":" stars"));
  }
  function invite(day,side,n,calm,stars){
    if(!valid(day)||!["paws","claws"].includes(side)||!Number.isInteger(n)||n<0||n>10||
       !Number.isInteger(stars)||stars<0||stars>n||(calm&&stars))throw new RangeError("Invalid daily score");
    const game="Jump to 10 Daily",name=side==="claws"?"Claws":"Paws";
    const ask=n===10&&(calm||stars===10)?"Can you match it?":"Can you beat it?";
    const message=n?result(n,stars,calm)+". "+ask:"Try these 10 jumps"+(calm?" in No rush":"")+"!";
    return {title:game,text:game+" #"+number(day)+" · Team "+name+"\n"+message,
      url:BASE+"#v1-"+day+"-"+side+"-"+n+"-"+(calm?"calm":stars)};
  }
  function campaign(friend,query){
    if(friend)return "paws_daily_friend";
    const source=new URLSearchParams(query).get("utm_source");
    return new Map([["dailygamesatlas","paws_atlas"],["listdle","paws_listdle"],["dailygamehub","paws_dailyhub"],["playlin","paws_playlin"]]).get(source)||"paws_daily";
  }

  // At most one day of scores per mode plus the last win and current streak.
  function clean(record){
    if(!record||!valid(record.day))return null;
    const {day,first,best,tries,win,streak}=record;
    const scoreOK=s=>Number.isInteger(s)&&s>=0&&s<=120&&s%11<=Math.floor(s/11);
    if(!scoreOK(first)||!scoreOK(best)||first>best||!Number.isSafeInteger(tries)||tries<1||
       !Number.isSafeInteger(streak)||streak<0||streak>number(day)||
       !(win===null&&streak===0||valid(win)&&win<=day&&streak>0&&streak<=number(win))||
       (win===day)!==(best>=110))return null;
    return {day,first,best,tries,win,streak};
  }
  function finish(record,day,score,stars){
    const prev=clean(record),value=score*11+stars;
    if(prev&&day<prev.day)return prev;
    const same=prev?.day===day;
    let win=prev?.win||null,streak=prev?.streak||0;
    if(score===10&&win!==day){
      streak=win&&midnight(win)+DAY===midnight(day)?streak+1:1;
      win=day;
    }
    return clean({day,first:same?prev.first:value,best:same?Math.max(prev.best,value):value,
      tries:same?prev.tries+1:1,win,streak});
  }
  root.ParkCourse=Object.freeze({DAY,FIRST,BASE,stamp,midnight,valid,label,number,layout,roundClass,parse,result,invite,campaign,clean,finish});
})(globalThis);
