// The app's GLES 3 calls use integer object names. WebGL 2 expects opaque references.
export function createDriver(gl, art) {
  const objects = [null], releases = new Map(), uniforms = new Map();
  const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
  const handle = (object, release) => {
    if(object == null) return 0;
    const id=objects.push(object)-1;
    if(release) releases.set(id,release);
    return id;
  };
  const release = id => {
    if(!id || !objects[id]) return;
    const del = releases.get(id);
    if(del) gl[del](objects[id]);
    releases.delete(id); objects[id]=null;
  };
  const typed=(Type,src,count,offset=0)=>{
    if(src instanceof Type)return src.subarray(offset,offset+count);
    const all = new Type(src);
    return all.subarray(offset,offset+count);
  };
  const target = {};
  for (const key of ['viewport','clearColor','clear','enable','disable','blendFunc','depthFunc','depthMask',
    'polygonOffset','enableVertexAttribArray','vertexAttribDivisor','vertexAttribPointer','drawArrays',
    'drawArraysInstanced','activeTexture','texParameteri','texParameterf','generateMipmap','checkFramebufferStatus',
    'readBuffer','renderbufferStorage','getError','readPixels']) target[key]=gl[key].bind(gl);
  for(const kind of ['Buffer','VertexArray','Texture','Framebuffer','Renderbuffer','Program','Shader']){
    target['create'+kind]=(...args)=>handle(gl['create'+kind](...args),'delete'+kind);
    if(kind==='Shader'||kind==='Program')target['delete'+kind]=release;
    else {
      target['delete'+kind+'s']=(n,ids,offset)=>{for(let i=0;i<n;i++)release(ids[i+offset]);};
      if(kind==='VertexArray') target.bindVertexArray=id=>gl.bindVertexArray(objects[id]);
      else target['bind'+kind]=(slot,id)=>gl['bind'+kind](slot,objects[id]);
    }
  }
  function uploadBuffer(dest, data, size, apply) {
    if (!data) return apply(size);
    const bytes = data.BYTES_PER_ELEMENT===1 || data.length===size && !(data instanceof Float32Array);
    if(bytes) return apply(typed(Uint8Array,data,size));
    return apply(typed(Float32Array,data,size>>2));
  }
  return Object.assign(target,{
    close() {
      for (const id of [...releases.keys()]) release(id);
      objects.length=1; uniforms.clear();
    },
    upload(id,size){
      let pixels=art.get(id);
      if(!pixels) return false;
      const longest=Math.max(pixels.width,pixels.height);
      if(size>0 && longest>size){
        let ratio=1;while(longest/ratio>size)ratio*=2;
        const c=document.createElement('canvas');c.width=Math.max(1,pixels.width/ratio);c.height=Math.max(1,pixels.height/ratio);
        c.getContext('2d').drawImage(pixels,0,0,c.width,c.height);pixels=c;
      }
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
      return true;
    },
    getString:k=>k===0x1f03?'':String(gl.getParameter(k)||''),
    getIntegerv:k=>(k===0x87fe||k===0x87ff)?0:Number(gl.getParameter(k))||0,
    getFloatv:k=>k===0x84ff&&!aniso?1:Number(gl.getParameter(k))||0,
    shaderSource:(shader,src)=>gl.shaderSource(objects[shader],src),
    compileShader:shader=>gl.compileShader(objects[shader]),
    getShaderiv:(shader,p)=>+gl.getShaderParameter(objects[shader],p),
    getShaderInfoLog:shader=>gl.getShaderInfoLog(objects[shader])||'',
    attachShader:(prog,shader)=>gl.attachShader(objects[prog],objects[shader]),
    linkProgram:prog=>gl.linkProgram(objects[prog]),
    getProgramiv:(prog,p)=>+gl.getProgramParameter(objects[prog],p),
    getProgramInfoLog:prog=>gl.getProgramInfoLog(objects[prog])||'',
    useProgram(prog){gl.useProgram(objects[prog]);},
    getUniformLocation(prog,name){
      const key=prog+':'+name;
      if(!uniforms.has(key))uniforms.set(key,handle(gl.getUniformLocation(objects[prog],name))||-1);
      return uniforms.get(key);
    },
    uniform1i:(loc,a)=>{if(loc>=0) gl.uniform1i(objects[loc],a);},
    uniform1f:(loc,a)=>{if(loc>=0) gl.uniform1f(objects[loc],a);},
    uniform2f:(loc,a,b)=>{if(loc>=0) gl.uniform2f(objects[loc],a,b);},
    uniform3f:(loc,a,b,c)=>{if(loc>=0) gl.uniform3f(objects[loc],a,b,c);},
    uniform4f:(loc,a,b,c,d)=>{if(loc>=0) gl.uniform4f(objects[loc],a,b,c,d);},
    uniform4fv:(loc,n,v,off)=>{if(loc>=0)gl.uniform4fv(objects[loc],typed(Float32Array,v,4*n,off));},
    uniformMatrix4fv:(loc,n,t,v,off)=>{if(loc>=0)gl.uniformMatrix4fv(objects[loc],t,typed(Float32Array,v,16*n,off));},
    bufferData:(dest,size,v,usage)=>uploadBuffer(dest,v,size,x=>gl.bufferData(dest,x,usage)),
    bufferSubData:(dest,off,size,v)=>uploadBuffer(dest,v,size,x=>gl.bufferSubData(dest,off,x)),
    texImage2D:(tg,lv,f,w,h,b,fmt,type,data)=>{
      let src=null;
      if(data?.length){
        if(type===gl.FLOAT)src=new Float32Array(data);
        else {
          const b=new Uint8Array(data);
          src=type===gl.UNSIGNED_SHORT?new Uint16Array(b.buffer):type===gl.UNSIGNED_INT?new Uint32Array(b.buffer):b;
        }
      }
      gl.texImage2D(tg,lv,f,w,h,b,fmt,type,src);
    },
    framebufferTexture2D:(t,a,target,tex,l)=>gl.framebufferTexture2D(t,a,target,objects[tex],l),
    framebufferRenderbuffer:(t,a,target,r)=>gl.framebufferRenderbuffer(t,a,target,objects[r]),
    drawBuffers:(n,v,o)=>gl.drawBuffers(Array.from(v).slice(o,o+n)),
    invalidateFramebuffer:(t,n,v,o)=>gl.invalidateFramebuffer(t,Array.from(v).slice(o,o+n)),
    fenceSync:(cond,flags)=>handle(gl.fenceSync(cond,flags),'deleteSync'),
    clientWaitSync:(id,flags,timeout)=>gl.clientWaitSync(objects[id],flags,timeout),
    deleteSync:release
  });
}
