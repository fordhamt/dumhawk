// The app's GLES 3 calls use integer object names. WebGL 2 expects opaque references.
// Integrates world_upgrade.js for 1:1 visual parity with native AAA 3D worlds & shaders.
import {
  BIOME_ABYSS_COLORS,
  RIM_DECOR_ART_IDS,
  createWorldUpgrade,
  upgradeShaderSource,
} from './world_upgrade.js?v=4';

export function createDriver(gl, art) {
  const objects = [null], releases = new Map(), uniforms = new Map();
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const world = createWorldUpgrade(gl);

  // Per-context GL state mirror so world_upgrade.js restores derby.wasm's GlStateCache cleanly
  const locMeta = new Map(); // locId -> { prog, name }
  const shaderKind = new Map(); // shaderId -> 'sky' | 'mesh' | 'sprite' | null
  const progKind = new Map(); // progId -> 'sky' | 'mesh' | 'sprite' | null
  const rimDecorTexIds = new Set(); // GL texture object IDs uploaded from decorative rim-sticker artIds
  const state = {
    currentProg: 0,
    currentVaoObj: null,
    activeUnit: 0,
    boundTex0: 0,
    depthMask: true,
    material: 0,
    biomeId: 0,
    camPos: [0, 0, 12],
    lastColor: [1, 1, 1, 1],
    lastAccent: [1, 1, 1, 1],
    lastModel: new Float32Array(16),
    lastMvp: new Float32Array(16),
    meshLocs: {},
  };

  const handle = (object, release) => {
    if (object == null) return 0;
    const id = objects.push(object) - 1;
    if (release) releases.set(id, release);
    return id;
  };
  const release = (id) => {
    if (!id || !objects[id]) return;
    const del = releases.get(id);
    if (del) gl[del](objects[id]);
    releases.delete(id);
    objects[id] = null;
    rimDecorTexIds.delete(id);
    shaderKind.delete(id);
    progKind.delete(id);
  };
  const typed = (Type, src, count, offset = 0) => {
    if (src instanceof Type) return src.subarray(offset, offset + count);
    const all = new Type(src);
    return all.subarray(offset, offset + count);
  };
  const target = {};
  for (const key of [
    'viewport', 'clearColor', 'clear', 'enable', 'disable', 'blendFunc', 'depthFunc',
    'polygonOffset', 'enableVertexAttribArray', 'vertexAttribDivisor', 'vertexAttribPointer',
    'texParameteri', 'texParameterf', 'generateMipmap',
    'checkFramebufferStatus', 'readBuffer', 'renderbufferStorage', 'getError', 'readPixels',
  ]) target[key] = gl[key].bind(gl);

  for (const kind of ['Buffer', 'VertexArray', 'Texture', 'Framebuffer', 'Renderbuffer', 'Program', 'Shader']) {
    target['create' + kind] = (...args) => handle(gl['create' + kind](...args), 'delete' + kind);
    if (kind === 'Shader' || kind === 'Program') target['delete' + kind] = release;
    else {
      target['delete' + kind + 's'] = (n, ids, offset) => {
        for (let i = 0; i < n; i++) release(ids[i + offset]);
      };
      if (kind === 'VertexArray') {
        target.bindVertexArray = (id) => {
          state.currentVaoObj = objects[id] || null;
          gl.bindVertexArray(state.currentVaoObj);
        };
      } else if (kind === 'Texture') {
        target.bindTexture = (slot, id) => {
          if (state.activeUnit === 0 && slot === gl.TEXTURE_2D) state.boundTex0 = id;
          gl.bindTexture(slot, objects[id]);
        };
      } else {
        target['bind' + kind] = (slot, id) => gl['bind' + kind](slot, objects[id]);
      }
    }
  }

  function uploadBuffer(dest, data, size, apply) {
    if (!data) return apply(size);
    const bytes = data.BYTES_PER_ELEMENT === 1 || (data.length === size && !(data instanceof Float32Array));
    if (bytes) return apply(typed(Uint8Array, data, size));
    return apply(typed(Float32Array, data, size >> 2));
  }

  return Object.assign(target, {
    close() {
      world.dispose();
      for (const id of [...releases.keys()]) release(id);
      objects.length = 1;
      uniforms.clear();
      locMeta.clear();
      shaderKind.clear();
      progKind.clear();
      rimDecorTexIds.clear();
    },
    activeTexture(unit) {
      state.activeUnit = unit - gl.TEXTURE0;
      gl.activeTexture(unit);
    },
    depthMask(flag) {
      state.depthMask = !!flag;
      gl.depthMask(flag);
    },
    upload(id, size) {
      let pixels = art.get(id);
      if (!pixels) return false;
      if (RIM_DECOR_ART_IDS.has(id) && state.boundTex0) {
        rimDecorTexIds.add(state.boundTex0);
      }
      const longest = Math.max(pixels.width, pixels.height);
      if (size > 0 && longest > size) {
        let ratio = 1;
        while (longest / ratio > size) ratio *= 2;
        const c = document.createElement('canvas');
        c.width = Math.max(1, pixels.width / ratio);
        c.height = Math.max(1, pixels.height / ratio);
        c.getContext('2d').drawImage(pixels, 0, 0, c.width, c.height);
        pixels = c;
      }
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      return true;
    },
    getString: (k) => (k === 0x1f03 ? '' : String(gl.getParameter(k) || '')),
    getIntegerv: (k) => (k === 0x87fe || k === 0x87ff ? 0 : Number(gl.getParameter(k)) || 0),
    getFloatv: (k) => (k === 0x84ff && !aniso ? 1 : Number(gl.getParameter(k)) || 0),
    shaderSource(shader, src) {
      if (typeof src === 'string') {
        if (src.includes('uniform float uFogMix') && src.includes('uniform float uScroll')) {
          shaderKind.set(shader, 'sky');
        } else if (src.includes('void shadeSurface()')) {
          shaderKind.set(shader, 'mesh');
        } else if (src.includes('uniform float uShadeMode')) {
          shaderKind.set(shader, 'sprite');
        }
      }
      gl.shaderSource(objects[shader], upgradeShaderSource(src));
    },
    compileShader: (shader) => gl.compileShader(objects[shader]),
    getShaderiv: (shader, p) => +gl.getShaderParameter(objects[shader], p),
    getShaderInfoLog: (shader) => gl.getShaderInfoLog(objects[shader]) || '',
    attachShader(prog, shader) {
      const k = shaderKind.get(shader);
      if (k) progKind.set(prog, k);
      gl.attachShader(objects[prog], objects[shader]);
    },
    linkProgram: (prog) => gl.linkProgram(objects[prog]),
    getProgramiv: (prog, p) => +gl.getProgramParameter(objects[prog], p),
    getProgramInfoLog: (prog) => gl.getProgramInfoLog(objects[prog]) || '',
    useProgram(prog) {
      state.currentProg = prog;
      gl.useProgram(objects[prog]);
    },
    getUniformLocation(prog, name) {
      const key = prog + ':' + name;
      if (!uniforms.has(key)) {
        const uObj = gl.getUniformLocation(objects[prog], name);
        const locId = handle(uObj) || -1;
        uniforms.set(key, locId);
        if (locId >= 0) {
          locMeta.set(locId, { prog, name });
          if (progKind.get(prog) === 'mesh') {
            state.meshLocs[name] = uObj;
          }
        }
      }
      return uniforms.get(key);
    },
    uniform1i(loc, a) {
      if (loc < 0) return;
      const meta = locMeta.get(loc);
      if (meta) {
        if (meta.name === 'uMaterial') state.material = a;
        else if (meta.name === 'uBiomeId') state.biomeId = a;
      }
      gl.uniform1i(objects[loc], a);
    },
    uniform1f(loc, a) {
      if (loc < 0) return;
      const meta = locMeta.get(loc);
      // Lower SKY_FOG_MIX from 0.82 -> 0.28 so volumetric clouds and mountain/island vistas stay crisp
      if (meta && meta.name === 'uFogMix') {
        gl.uniform1f(objects[loc], Math.min(a, 0.28));
        return;
      }
      gl.uniform1f(objects[loc], a);
    },
    uniform2f: (loc, a, b) => { if (loc >= 0) gl.uniform2f(objects[loc], a, b); },
    uniform3f(loc, a, b, c) {
      if (loc < 0) return;
      const meta = locMeta.get(loc);
      if (meta) {
        if (meta.name === 'uCameraPos') {
          state.camPos[0] = a; state.camPos[1] = b; state.camPos[2] = c;
        } else if (meta.name === 'uFogColor') {
          const pal = BIOME_ABYSS_COLORS[Math.max(0, Math.min(8, state.biomeId | 0))];
          gl.uniform3f(objects[loc], pal.fog[0], pal.fog[1], pal.fog[2]);
          return;
        } else if (meta.name === 'uHeightFog') {
          // Soften height fog below deck so living reef/cloud/lava floor shines through
          gl.uniform3f(objects[loc], a - 2.4, b, Math.min(c * 0.65, 0.30));
          return;
        }
      }
      gl.uniform3f(objects[loc], a, b, c);
    },
    uniform4f(loc, a, b, c, d) {
      if (loc < 0) return;
      const meta = locMeta.get(loc);
      if (meta) {
        if (meta.name === 'uFogParams') {
          // Push distance fog out so mid-ground and grand vista diorama islands stay vivid
          gl.uniform4f(objects[loc], Math.max(a, 64.0), Math.max(b, 148.0), Math.min(c * 0.82, 0.45), d);
          return;
        } else if (meta.name === 'uColor') {
          state.lastColor[0] = a; state.lastColor[1] = b; state.lastColor[2] = c; state.lastColor[3] = d;
        } else if (meta.name === 'uAccent') {
          state.lastAccent[0] = a; state.lastAccent[1] = b; state.lastAccent[2] = c; state.lastAccent[3] = d;
        }
      }
      gl.uniform4f(objects[loc], a, b, c, d);
    },
    uniform4fv: (loc, n, v, off) => { if (loc >= 0) gl.uniform4fv(objects[loc], typed(Float32Array, v, 4 * n, off)); },
    uniformMatrix4fv(loc, n, t, v, off) {
      if (loc < 0) return;
      const arr = typed(Float32Array, v, 16 * n, off);
      const meta = locMeta.get(loc);
      if (meta && n === 1) {
        if (meta.name === 'uModel') state.lastModel.set(arr);
        else if (meta.name === 'uMvp') state.lastMvp.set(arr);
      }
      gl.uniformMatrix4fv(objects[loc], t, arr);
    },
    drawArrays(mode, first, count) {
      const pKind = progKind.get(state.currentProg);
      if (pKind === 'mesh') {
        // Suppress raw cone/sphere/box MAT_SCENERY_MATTE sea islands (replaced by bespoke 3D VAO dioramas)
        if (state.material === 23) return;
        // Upgrade MAT_ABYSS_CHASM floor + render 2-band bespoke 3D diorama world around the track
        if (state.material === 12) {
          world.drawChasmAndDioramas(state, mode, first, count);
          return;
        }
        if (first === 0 && count === 96 && (state.material === 1 || state.material === 2)
          && state.lastModel[2] !== 0 && world.drawSlopedWall(state, mode, count)) return;
        if (first === 0 && state.lastModel[10] >= 1) world.drawPostSocket(state, count);
      } else if (pKind === 'sprite') {
        // Suppress floating detached 2D rim-decor stickers beside curved rails (gameplay hazards & critters untouched)
        if (rimDecorTexIds.has(state.boundTex0)) return;
      }
      gl.drawArrays(mode, first, count);
    },
    drawArraysInstanced(mode, first, count, primcount) {
      if (progKind.get(state.currentProg) === 'sprite' && rimDecorTexIds.has(state.boundTex0)) return;
      gl.drawArraysInstanced(mode, first, count, primcount);
    },
    bufferData: (dest, size, v, usage) => uploadBuffer(dest, v, size, (x) => gl.bufferData(dest, x, usage)),
    bufferSubData: (dest, off, size, v) => uploadBuffer(dest, v, size, (x) => gl.bufferSubData(dest, off, x)),
    texImage2D: (tg, lv, f, w, h, b, fmt, type, data) => {
      let src = null;
      if (data?.length) {
        if (type === gl.FLOAT) src = new Float32Array(data);
        else {
          const buf = new Uint8Array(data);
          src = type === gl.UNSIGNED_SHORT ? new Uint16Array(buf.buffer)
            : type === gl.UNSIGNED_INT ? new Uint32Array(buf.buffer) : buf;
        }
      }
      gl.texImage2D(tg, lv, f, w, h, b, fmt, type, src);
    },
    framebufferTexture2D: (t, a, targetSlot, tex, l) => gl.framebufferTexture2D(t, a, targetSlot, objects[tex], l),
    framebufferRenderbuffer: (t, a, targetSlot, r) => gl.framebufferRenderbuffer(t, a, targetSlot, objects[r]),
    drawBuffers: (n, v, o) => gl.drawBuffers(Array.from(v).slice(o, o + n)),
    invalidateFramebuffer: (t, n, v, o) => gl.invalidateFramebuffer(t, Array.from(v).slice(o, o + n)),
    fenceSync: (cond, flags) => handle(gl.fenceSync(cond, flags), 'deleteSync'),
    clientWaitSync: (id, flags, timeout) => gl.clientWaitSync(objects[id], flags, timeout),
    deleteSync: release,
  });
}
