/* Original Paws vs Claws card artwork. All rendering stays on the player's device. */
(() => {
  "use strict";
  const ink="#191934", purple="#5434cb", paper="#fff9ed", gold="#ffb444", mint="#98ebc3";
  const route="dumhawk.com/jump";
  const font='"Avenir Next", "Arial Rounded MT Bold", system-ui, sans-serif';

  function art(c) {
    function rect(x,y,w,h,r,fill,line=0,stroke=ink){
      c.beginPath();
      c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);
      c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();
      if(fill){c.fillStyle=fill;c.fill()}
      if(line){c.lineWidth=line;c.strokeStyle=stroke;c.stroke()}
    }
    function label(value,x,y,size,fill=ink,max=999,align="left",weight=900){
      c.save();
      c.font=weight+" "+size+"px "+font;
      c.textAlign=align;c.textBaseline="middle";c.fillStyle=fill;
      c.fillText(value,x,y,max);
      c.restore();
    }
    function star(x,y,r,color=gold,angle=.18) {
      c.save();c.translate(x,y);c.rotate(angle);c.beginPath();c.moveTo(0,-r);
      const k=r*.16;
      c.quadraticCurveTo(k,-k,r,0);c.quadraticCurveTo(k,k,0,r);
      c.quadraticCurveTo(-k,k,-r,0);c.quadraticCurveTo(-k,-k,0,-r);c.closePath();
      c.fillStyle=color;c.lineWidth=4;c.lineJoin="round";c.strokeStyle=ink;c.fill();c.stroke();c.restore();
    }
    function brand(x,y){
      c.save();c.translate(x+29,y-5);c.rotate(-.22);c.fillStyle=purple;
      for(const [a,b] of [[-25,-3],[-9,-19],[10,-19],[26,-3]]){
        c.beginPath();c.ellipse(a,b,7,10,0,0,Math.PI*2);c.fill();
      }
      c.beginPath();c.moveTo(-19,12);c.quadraticCurveTo(0,-15,19,12);
      c.bezierCurveTo(36,36,10,26,0,26);c.bezierCurveTo(-10,26,-36,36,-19,12);c.fill();
      c.restore();
      label("Paws vs Claws",x+82,y,47,ink,385);
    }
    function ledge(x,y,w,fill){
      rect(x-w/2,y+12,w,43,19,"#a66f55",7);
      rect(x-w/2,y,w,38,16,fill,7);
      for(let i=-1;i<2;i++)rect(x+w*.25*i-18,y+11,36,10,5,"#fffdf4b3");
    }
    function pet(sprite,x,y,size,left=false){
      c.save();c.translate(x,y);if(left)c.scale(-1,1);
      // A soft sticker outline keeps the rendered pet legible over the park.
      c.shadowColor=paper;c.shadowBlur=0;
      for(let k=0;k<8;k++){
        c.shadowOffsetX=Math.cos(k*Math.PI/4)*7;
        c.shadowOffsetY=Math.sin(k*Math.PI/4)*7;
        c.drawImage(sprite,-size/2,-size*.92,size,size);
      }
      c.restore();
    }
    function park(img,x,y,w,h){
      c.save();
      rect(x,y,w,h,48,"#d1efff");c.clip();
      if(img){
        const scale=Math.max(w/img.width,h/img.height);
        const width=img.width*scale, height=img.height*scale;
        c.drawImage(img,x+(w-width)/2,y+(h-height)*.36,width,height);
      }
      c.fillStyle="#fff9ed40";c.fillRect(x,y,w,h);
      c.restore();rect(x,y,w,h,48,null,7);
    }
    function arrow(x,y,color=paper) {
      c.save();c.translate(x,y);c.strokeStyle=color;c.lineWidth=8;c.lineCap="round";c.lineJoin="round";
      c.beginPath();c.moveTo(-16,16);c.lineTo(16,-16);c.lineTo(-16,-16);
      c.moveTo(16,-16);c.lineTo(16,16);c.stroke();c.restore();
    }
    function routeButton(x,y,w,h,destination=route) {
      rect(x,y+6,w,h,h/2,ink);
      rect(x,y,w,h,h/2,purple,5);
      label(destination,x+28,y+h/2+1,w>500?39:34,paper,w-108);
      arrow(x+w-51,y+h/2);
    }
    return {rect,label,brand,star,park,pet,ledge,routeButton};
  }

  // This public preview represents the challenge itself. No player's result is encoded.
  function cover(c,parkImage,sprites,daily=false) {
    const {rect,label,brand,star,park,pet,ledge,routeButton}=art(c);
    c.save();c.fillStyle=paper;c.fillRect(0,0,1200,630);
    brand(61,86);
    park(parkImage,544,36,620,557);
    star(492,171,34,gold,.2);
    label("Jump",53,220,148,ink,430);
    label("to 10.",53,391,143,purple,451);
    if(daily){
      rect(526,48,228,68,30,ink);
      label("DAILY",640,84,38,paper,184,"center");
    }
    routeButton(55,487,446,87,daily?"dumhawk.com/daily":route);
    ledge(693,468,227,mint);ledge(1019,331,227,gold);
    pet(sprites.paws,686,470,241);
    pet(sprites.claws,1012,334,224,true);
    star(779,156,46,gold,-.2);star(830,211,19,paper,.14);
    star(932,454,32,mint,-.2);star(994,497,19,paper,.3);
    c.restore();
  }

  function result(c,parkImage,sprite,entry) {
    const {rect,label,brand,star,park,pet,ledge,routeButton}=art(c);
    const paws=entry.team==="paws", win=entry.score===10;
    const accent=paws?mint:gold;
    c.save();c.fillStyle=paper;c.fillRect(0,0,1080,1080);
    brand(65,86);
    rect(692,49,327,73,36,ink);
    label(entry.daily?"DAILY #"+entry.daily:(entry.calm?"NO RUSH":"CLASSIC"),855,87,35,paper,269,"center");
    park(parkImage,42,170,996,625);
    // Scoreboard set into the scene, leaving the right-hand ledge visible.
    rect(88,224,474,528,41,ink);
    rect(88,213,474,528,41,paper,7);
    rect(119,251,410,78,35,accent,5);
    label(paws?"Team Paws":"Team Claws",324,294,52,ink,350,"center");
    label(String(entry.score),win?249:268,476,win?226:254,purple,247,"center");
    label("/10",451,513,82,ink,120,"center");
    label(entry.daily?(entry.calm?"NO RUSH":entry.stars+(entry.stars===1?" STAR":" STARS")):"LANDINGS",324,617,43,ink,354,"center");
    for(let i=0;i<10;i++){
      rect(134+i*39,671,29,29,14,i<entry.score?purple:"#e4dfeb");
    }
    const petSize=paws?376:366;
    ledge(800,650,350,accent);
    pet(sprite,786,654,petSize,true);
    star(692,284,47,gold,-.22);star(762,245,23,paper,.23);
    star(946,323,33,mint,-.11);star(605,527,18,paper,.17);
    if(win){
      for(const [x,y,col] of [[606,381,purple],[856,232,gold],[978,551,mint],[983,444,purple],[630,619,gold]]){
        c.save();c.translate(x,y);c.rotate(x*.093);rect(-8,-17,16,34,5,col,3);c.restore();
      }
    }
    label(win&&(!entry.daily||entry.calm||entry.stars===10)?"Can you match all 10?":"Can you beat my score?",540,872,73,ink,949,"center");
    routeButton(279,937,522,87,entry.daily?"dumhawk.com/daily":route);
    c.restore();
  }

  function mount(get,link,busy,daily) {
    const section=get("card"),save=get("save-card"),button=get("send-card");
    const status=get("card-status"),preview=get("preview");
    let pending=null,version=0,href=null,sending=false;
    const image=new Image();
    image.onload=()=>{if(pending)render()};
    image.src=daily?"../play/park.jpg":"park.jpg";
    function clear(){
      ++version;
      pending=null;section.hidden=true;status.textContent="";button.hidden=true;
      preview.removeAttribute("src");save.removeAttribute("href");
      if(href){URL.revokeObjectURL(href);href=null}
      button.onclick=null;
    }
    function render(){
      const item=pending;
      if(!item)return;
      const id=++version;
      try {
        const canvas=document.createElement("canvas");canvas.width=canvas.height=1080;
        const context=canvas.getContext("2d");
        if(!context||!canvas.toBlob||!URL.createObjectURL)return;
        const encode=withPark=>{
          result(context,withPark?image:null,item.sprite,item);
          canvas.toBlob(blob=>{
            if(!blob||id!==version||item!==pending)return;
            const url=URL.createObjectURL(blob);
            if(href)URL.revokeObjectURL(href);
            href=url;
            const team=item.team==="paws"?"Paws":"Claws";
            const mode=item.calm?"No rush":item.daily?item.stars+(item.stars===1?" star":" stars"):"Classic";
            const fileName="paws-vs-claws-"+(item.daily?"daily-"+daily.day+"-":"")+item.team+"-"+item.score+"-of-10-"+(item.calm?"no-rush":item.daily?item.stars+"-stars":"classic")+".png";
            preview.alt="Team "+team+", "+item.score+" out of 10 landings. "+mode+". "+(item.daily?"Daily #"+item.daily+" at dumhawk.com/daily.":"Play at "+route+".");
            preview.src=save.href=href;save.download=fileName;
            get("earned").textContent="Team "+team+" · "+item.score+"/10 · "+mode;
            section.hidden=false;
            button.hidden=true;
            // Prepare the file before a tap. Some browsers require direct user activation to share.
            try{
              if(typeof navigator.share!=="function"||typeof navigator.canShare!=="function"||typeof File!=="function")return;
              const payload={...link(item.team,item.score,item.calm,item.stars),files:[new File([blob],fileName,{type:"image/png"})]};
              if(!navigator.canShare(payload))return;
              button.hidden=false;button.disabled=sending;
              button.onclick=async()=>{
                if(sending||busy()||item!==pending||id!==version)return;
                sending=true;button.disabled=true;status.textContent="";
                try{await navigator.share(payload)}
                catch(error){
                  if(error?.name!=="AbortError"&&id===version)status.textContent="Save the PNG or use the game link instead.";
                }
                finally{sending=false;button.disabled=false}
              };
            }catch{ /* The PNG download and link-only challenge remain available. */ }
          },"image/png");
        };
        const loaded=image.complete&&image.naturalWidth>0;
        try{encode(loaded)}
        catch{
          // Local file previews can deny Canvas access to a separately loaded park.
          if(loaded){canvas.width=1080;encode(false)}
        }
      } catch { /* A failed optional export must never interrupt the game. */ }
    }
    return {
      clear,
      get sending(){return sending},
      finish(round,side,sprite){
        if(!sprite || pending || !(round instanceof window.Hop.Round) || !round.over ||
           !["paws","claws"].includes(side) || !Number.isInteger(round.score) || round.score<1 || round.score>10 ||
           (round.phase==="win")!==(round.score===10))return;
        pending=Object.freeze({score:round.score,team:side,calm:round.calm,sprite,daily:daily?.number,stars:round.stars});
        render();
      }
    };
  }
  window.ParkCards=Object.freeze({mount,cover});
})();
