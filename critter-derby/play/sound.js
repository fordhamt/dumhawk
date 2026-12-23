// One user-initiated course soundtrack. Contacts and loop levels come from the mobile race.
const voices=['ui_tap','countdown_tick','countdown_go','bumper_boing_1','door_shatter','yeetus_smash',
  'photo_shutter','podium_fanfare','pack_rumble_loop',
  ...[1,2,3,4].map(n=>'marble_clack_'+n),
  ...['ice','wood','stone'].flatMap(m=>['roll_'+m+'_loop','drop_'+m,...[1,2,3].map(n=>'tap_'+m+'_'+n)])];
const clips={BUMPER_BOING:'bumper_boing_1',PHOTO_FINISH_SHUTTER:'photo_shutter'};
export class Sound {
  enabled=true; running=false; music=null; ctx=null; track=''; generation=0;
  effects=new Map(); loops=new Map(); playing=new Set(); last=new Map();
  unlock(){
    try {
      if(!this.ctx){
        const ctx=new AudioContext(),mix=ctx.createGain(),limit=ctx.createDynamicsCompressor();
        limit.threshold.value=-5;limit.ratio.value=10;limit.knee.value=4;limit.attack.value=.002;limit.release.value=.12;
        mix.gain.value=Number(this.enabled);mix.connect(limit).connect(ctx.destination);
        this.ctx=ctx;this.mix=mix;
      }
      if(this.enabled)this.ctx.resume().catch(()=>{});
    } catch {}
  }
  async decode(name,format){
    const response=await fetch(new URL('audio/sfx_'+name+'.'+format,import.meta.url));
    if(!response.ok)throw Error('Unavailable sound');
    const buffer=await this.ctx.decodeAudioData(await response.arrayBuffer());
    if(!buffer?.length)throw Error('Empty sound');
    return buffer;
  }
  async sample(name){
    // WebKit may support Ogg in a media element but reject it in Web Audio.
    // Share one real decode before choosing a format for the rest of the field.
    this.probe??=this.decode(name,'ogg').then(buffer=>({name,buffer})).catch(()=>null);
    const first=await this.probe;
    if(first?.name===name)return first.buffer;
    if(first){
      try {return await this.decode(name,'ogg');} catch {}
    }
    return this.decode(name,'wav');
  }
  fetch(name){
    if(!this.ctx)return;
    if(!this.effects.has(name)){
      const task=this.sample(name).catch(()=>{
        this.effects.delete(name);
        return null;
      });
      this.effects.set(name,task);
    }
    return this.effects.get(name);
  }
  async play(name,gain=.55,pan=0,pitch=1,contact=false){
    if(!this.enabled||!this.ctx||gain<=0)return;
    const then=performance.now(),generation=this.generation;
    if(!contact&&then-this.last.get(name)<90)return;
    if(!contact)this.last.set(name,then);
    const b=await this.fetch(name);
    if(!b||generation!==this.generation||!this.enabled||
       (contact?(!this.running||performance.now()-then>125):performance.now()-then>500))return;
    try {
      const src=this.ctx.createBufferSource(),g=this.ctx.createGain();
      src.buffer=b;src.playbackRate.value=pitch;g.gain.value=gain;
      src.connect(g);
      if(pan&&this.ctx.createStereoPanner){
        const p=this.ctx.createStereoPanner();p.pan.value=pan;g.connect(p).connect(this.mix);
      }else g.connect(this.mix);
      this.playing.add(src);src.onended=()=>this.playing.delete(src);src.start();
    } catch {}
  }
  loop(key,name,gain,pitch){
    let entry=this.loops.get(key);
    if(entry&&(!gain||entry.name!==name)){
      this.loops.delete(key);
      if(entry.src){
        const t=this.ctx.currentTime;
        entry.g.gain.setTargetAtTime(0,t,.004);entry.src.stop(t+.024);
      }
      entry=null;
    }
    if(!gain)return;
    if(!entry){
      entry={name,gain,pitch};this.loops.set(key,entry);
      this.fetch(name).then(b=>{
        if(!b||this.loops.get(key)!==entry||!this.running||!this.enabled)return;
        const src=this.ctx.createBufferSource(),g=this.ctx.createGain();
        src.buffer=b;src.loop=true;src.playbackRate.value=entry.pitch;
        g.gain.value=0;g.gain.setTargetAtTime(entry.gain,this.ctx.currentTime,.009);
        src.connect(g).connect(this.mix);src.start();entry.src=src;entry.g=g;
      }).catch(()=>{});
    }else{
      entry.gain=gain;entry.pitch=pitch;
      if(entry.src){
        entry.g.gain.setTargetAtTime(gain,this.ctx.currentTime,.009);
        entry.src.playbackRate.setTargetAtTime(pitch,this.ctx.currentTime,.009);
      }
    }
  }
  open(track){
    this.stop();this.track=track;this.unlock();
    if(!this.enabled)return;
    if(this.ctx)for(const s of voices)this.fetch(s);
    const m=new Audio(new URL('audio/bgm_'+track+'.m4a',import.meta.url));
    this.music=m;m.loop=true;m.volume=.46;
    // Start from the gesture so that the subsequent countdown can resume on mobile.
    m.muted=true;
    m.play().then(()=>{if(!this.running||m!==this.music)m.pause();}).catch(()=>{});
  }
  silence(){
    this.generation++;this.last.clear();
    if(this.mix)this.mix.gain.value=0;
    for(const node of this.playing)node.stop();
    this.playing.clear();
    for(const entry of this.loops.values())entry.src?.stop();
    this.loops.clear();
  }
  toggle(){
    this.enabled=!this.enabled;
    if(!this.enabled){
      this.silence();if(this.music)this.music.muted=true;
      return;
    }
    const running=this.running;
    if(running&&!this.music)this.open(this.track);
    this.unlock();
    if(running)this.resume();
    if(this.mix)this.mix.gain.value=1;
    this.play('ui_tap');
  }
  resume(){
    this.running=true;
    if(this.music&&this.enabled){this.music.muted=false;this.music.play().catch(()=>{});}
    if(this.mix)this.mix.gain.value=Number(this.enabled);
  }
  pause(){this.running=false;this.music?.pause();this.silence();}
  stop(){
    this.pause();
    if(this.music){this.music.removeAttribute('src');this.music.load();}
    this.music=null;
    if(this.mix)this.mix.gain.value=Number(this.enabled);
  }
  frame(engine){
    if(!this.enabled||!this.running||!this.ctx||!engine.soundFrame)return;
    const packet=engine.soundFrame();
    if(!packet)return;
    for(const voice of packet.split('|')){
      const [cue,vol,x,rate]=voice.split(','),name=clips[cue]||cue.toLowerCase();
      if(name.endsWith('_loop')){
        this.loop(name==='pack_rumble_loop'?'pack':'roll',name,vol/10000,rate/10000);
      }else this.play(name,vol/10000,x/10000,rate/10000,true);
    }
  }
}
