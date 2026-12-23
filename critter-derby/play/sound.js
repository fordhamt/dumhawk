// A single course soundtrack streams only after the player presses Race.
export class Sound {
  enabled=true; running=false; music=null; ctx=null; effects=new Map(); last={}; track='';roll=null;
  unlock(){
    try {
      if(!this.ctx){
        this.ctx=new AudioContext();
        this.mix=this.ctx.createGain();this.mix.connect(this.ctx.destination);
        this.mix.gain.value=Number(this.enabled);
      }
      if(this.enabled)this.ctx.resume().catch(()=>{});
    } catch {}
  }
  async fetch(name) {
    if(this.effects.has(name))return this.effects.get(name);
    if(!this.ctx)return;
    const request=fetch(new URL('audio/sfx_'+name+'.ogg',import.meta.url)).then(r=>r.arrayBuffer())
      .then(b=>this.ctx.decodeAudioData(b)).catch(()=>null);
    this.effects.set(name,request);
    return request;
  }
  async play(name,volume=.35){
    if(!this.enabled||!this.ctx)return;
    const now=performance.now();
    if(now-this.last[name]<120)return;
    this.last[name]=now;
    const b=await this.fetch(name);
    if(!b||performance.now()-now>500||!this.enabled)return;
    const node=this.ctx.createBufferSource(),gain=this.ctx.createGain();
    node.buffer=b;gain.gain.value=volume;node.connect(gain).connect(this.mix);node.start();
  }
  async open(track){
    this.stop();this.track=track;this.unlock();
    if(!this.enabled)return;
    for(const s of ['countdown_tick','countdown_go','spring_twang','critter_bonk','overtake_whoosh','bumper_boing_1','door_shatter','podium_fanfare','photo_shutter','marble_clack_1','yeetus_smash'])this.fetch(s);
    const m=new Audio(new URL('audio/bgm_'+track+'.m4a',import.meta.url));
    this.music=m;m.loop=true;m.volume=.22;
    const surface=/glacier|christmas/.test(track)?'ice':/canyon|volcano/.test(track)?'stone':'wood';
    const b=await this.fetch('roll_'+surface+'_loop');
    if(this.music!==m||!b||!this.ctx)return;
    this.roll=this.ctx.createBufferSource();this.roll.buffer=b;this.roll.loop=true;
    this.level=this.ctx.createGain();this.level.gain.value=0;this.roll.connect(this.level).connect(this.mix);this.roll.start();
  }
  toggle(){
    this.enabled=!this.enabled;this.unlock();
    if(this.enabled&&this.running&&!this.music){this.open(this.track);this.resume();}
    if(this.mix)this.mix.gain.value=Number(this.enabled);
    if(this.music){this.music.muted=!this.enabled;if(this.enabled&&this.running)this.resume();}
    if(this.enabled)this.play('ui_tap');
  }
  resume(){
    this.running=true;
    if(this.enabled)this.music?.play().catch(()=>{});
    if(this.mix)this.mix.gain.value=Number(this.enabled);
  }
  pause(){this.running=false;this.music?.pause();if(this.mix)this.mix.gain.value=0;}
  stop(){
    this.running=false;
    if(this.music){this.music.pause();this.music.removeAttribute('src');this.music.load();}
    this.music=null;this.roll?.stop();this.roll=null;
  }
  frame(h){
    if(this.roll)this.level.gain.value=h.canHop?Math.min(h.speed/125,.1):0;
    if(!this.enabled||!this.running)return;
    for(const e of h.events){
      const effect=/BUMPER|BOUNCE/.test(e)?'bumper_boing_1':/BONK/.test(e)?'critter_bonk':/HAMMER|YEET/.test(e)?'yeetus_smash':
        e==='PHOTO_FINISH'?'photo_shutter':e==='DOOR_SHATTERED'?'door_shatter':
        e==='LEAD_CHANGE'?'overtake_whoosh':/MARBLE/.test(e)?'marble_clack_1':'';
      if(effect){this.play(effect,.14);break;}
    }
  }
}
