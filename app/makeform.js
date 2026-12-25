'use strict';
/* Generator "Form" (id 'form'): abstract bodies, ray marched on the graphics card and lit hard, so that dots, lines and characters have clear edges to work with.
   Registers through DotMakers.register (helpers: makeloop.js). Everything is a function of the loop phase ph with a whole number of turns per loop,
   so the picture at the end of the loop is the picture at its start. Without WebGL (Node, old devices) a plain 2D sphere is drawn instead.
   A new body: write a distance function in FS, give it the next number in map(), and add it to FORMS. */
(function (root) {
  if (typeof require === 'function' && !globalThis.I18n) require('./i18n.js');
  const tr = (s, v) => (globalThis.I18n ? globalThis.I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)));
  const M = root.DotMakers || (typeof require !== 'undefined' ? require('./makers.js') : null);
  const L = root.DotMakeLoop || (typeof require !== 'undefined' ? require('./makeloop.js') : null);
  if (!M || !L) return;
  const { TAU, clamp, hex } = L;

  const FORMS = [['orbs', 'Tropfen'], ['knot', 'Kleeblattknoten'], ['rings', 'Ringe'], ['spike', 'Stachel'], ['pillars', 'Säulen'], ['tunnel', 'Tunnel'], ['cubes', 'Würfel'], ['slices', 'Scheiben'],
    ['ribbon', 'Band'], ['gyro', 'Gitterkugel'], ['waves', 'Wellen'], ['tower', 'Turm']];
  /* body, second material, background, rim light */
  const INKS = {
    mono: ['#f4f1ea', '#8d8a84', '#000000', '#ffffff'], signal: ['#f4f1ea', '#ff3b1f', '#000000', '#ff3b1f'], acid: ['#d8ff2a', '#f4f1ea', '#05070a', '#ffffff'],
    cobalt: ['#e9ecff', '#2440ff', '#02030a', '#6f8bff'], candy: ['#ff5fc4', '#ffe14a', '#12041c', '#7be0ff'], paper: ['#2a2826', '#ff3b1f', '#efeae0', '#141210']
  };

  const FS = `#version 300 es
precision highp float;
uniform vec2 S;uniform float ph,seed,zoom;uniform int F;uniform vec3 A,B,G,R;in vec2 v;out vec4 o;
#define T 6.2831853
float mat;
mat2 r2(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7))+seed)*43758.5453);}
float smn(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float tor(vec3 p,float a,float b){return length(vec2(length(p.xz)-a,p.y))-b;}
float map(vec3 p){
 mat=0.;
 if(F==0){float d=length(p)-.62;for(int i=0;i<6;i++){float a=float(i)*1.047+seed;vec3 c=vec3(cos(a+T*ph),sin(a*2.+T*ph)*.75,sin(a+T*ph))*(.72+.34*sin(T*ph*2.+a*3.));d=smn(d,length(p-c)-.3,.34);}return d;}
 if(F==1){p.xz*=r2(T*ph);p.xy*=r2(.5);float a=atan(p.z,p.x),r=length(p.xz)-1.;vec2 q=vec2(r,p.y)*r2(a*1.5+T*ph);q.y=abs(q.y)-.36;mat=step(.5,fract(a*24./T+.5));return (length(q)-.235)*.6;}
 if(F==2){p.yz*=r2(1.05);p.xy*=r2(.35);float d=9.;for(int i=0;i<7;i++){float k=float(i);vec3 q=p;float a=T*ph+k*.42;q.xy*=r2(sin(a)*.9);q.yz*=r2(cos(a)*.9);float e=tor(q,.28+k*.2,.062);if(e<d){d=e;mat=mod(k,3.)==1.?1.:0.;}}return d*.85;}
 if(F==3){p.xz*=r2(T*ph);p.xy*=r2(.4);float r=length(p);vec3 n=p/max(r,.001);float s=sin(n.x*9.+seed)*sin(n.y*9.+T*ph)*sin(n.z*9.);float k=pow(abs(s),1.6);mat=step(.42,k);return (r-.72-.75*k*(.7+.3*sin(T*ph*2.)))*.36;}
 if(F==4){p.y+=.75;p.xz*=r2(.785);vec2 c=clamp(floor(p.xz/.36+.5),-6.,6.);float d=9.;for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){vec2 e=clamp(c+vec2(i,j),-6.,6.);float w=length(e+.001);float h=.12+.62*pow(.5+.5*sin(w*.95-T*ph*2.),2.)+.22*h1(e);vec3 q=vec3(p.x-e.x*.36,p.y-h*.5,p.z-e.y*.36);float b=box(q,vec3(.155,h*.5+.2,.155),.018);if(b<d){d=b;mat=step(.86,h1(e+7.));}}return d*.8;}
 if(F==5){float z=p.z-ph*4.8;p.xy+=vec2(sin(p.z*.55),cos(p.z*.4))*.22;float k=floor(z/.6+.5);float a=atan(p.y,p.x)+k*.32;float n=5.+floor(mod(seed,3.));float w=cos(floor(.5+a*n/T)*T/n-a)*length(p.xy);float d=abs(w-1.12)-.07;d=max(d,abs(z-k*.6)-.17);mat=step(.5,mod(k,4.)<1.?1.:0.);return d*.62;}
 if(F==6){p.xz*=r2(T*ph);p.xy*=r2(.615);p.yz*=r2(.4);float s=.47+.27*(.5-.5*cos(T*ph*2.));vec3 c=clamp(floor(p/s+.5),-1.,1.);vec3 q=p-c*s;mat=step(.5,mod(c.x+c.y*2.+c.z*3.+18.,5.)<1.?1.:0.);return box(q,vec3(.215),.025)*.8;}
 if(F==7){p.xy*=r2(.55);p.yz*=r2(.35);float k=clamp(floor(p.y/.2+.5),-6.,6.);float y=k*.2;float r=sqrt(max(0.,1.5-y*y))*(.86+.14*sin(T*ph*2.+k));vec2 c=vec2(cos(T*ph+k*.5),sin(T*ph+k*.5))*.26;mat=mod(k+12.,4.)==1.?1.:0.;vec2 d=vec2(length(p.xz-c)-r,abs(p.y-y)-.052);return (length(max(d,0.))+min(max(d.x,d.y),0.)-.012)*.7;}
 if(F==8){p.xz*=r2(T*ph);p.yz*=r2(.7);float a=atan(p.z,p.x),r=length(p.xz)-1.02;vec2 q=vec2(r,p.y)*r2(a*1.5+T*ph);mat=step(0.,q.x)*step(.3,abs(q.y));vec2 b=abs(q)-vec2(.045,.5);return (length(max(b,0.))+min(max(b.x,b.y),0.)-.02)*.6;}
 if(F==9){vec3 q=p;q.xz*=r2(T*ph);q.xy*=r2(.5);float s=5.4;float g=abs(dot(sin(q*s+seed),cos(q.yzx*s)))/s-.055;float d=max(g*.75,abs(length(p)-1.12)-.16);float c=length(p)-.52-.06*sin(T*ph*2.);if(c<d){mat=1.;return c*.9;}return d*.8;}
 if(F==10){float w=sin(p.x*1.7+T*ph)*.2+sin(p.z*2.3-T*ph)*.17+sin((p.x+p.z)*1.2+T*ph+seed)*.2;float d=(p.y+.7-w)*.55;float k=length(p-vec3(sin(T*ph)*.55,.42+.2*sin(T*ph*2.),0.))-.5;if(k<d){mat=1.;return k;}return d;}
 if(F==11){p.y+=.05;float k=clamp(floor(p.y/.17+.5),-8.,8.);float a=k*.2+T*ph+sin(T*ph+k*.3)*.5;vec3 q=vec3(p.x,p.y-k*.17,p.z);q.xz*=r2(a);mat=mod(k+12.,5.)==0.?1.:0.;return box(q,vec3(.86-.045*abs(k),.068,.86-.045*abs(k)),.012)*.6;}
 return length(p)-1.;
}
vec3 nor(vec3 p){vec2 e=vec2(.0012,0.);return normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));}
float sha(vec3 p,vec3 l){float t=.04,r=1.;for(int i=0;i<26;i++){float h=map(p+l*t);r=min(r,9.*h/t);t+=clamp(h,.03,.25);if(r<.01||t>4.)break;}return clamp(r,0.,1.);}
void main(){
 vec2 q=(v-.5)*S/min(S.x,S.y)*2.;
 vec3 ro=vec3(0.,.35,4.6),rd;
 if(F==4){ro=vec3(0.,3.1,3.9);}if(F==10){ro=vec3(0.,1.15,4.2);}if(F==5){ro=vec3(0.,0.,3.);}
 vec3 ta=F==5?vec3(sin(T*ph)*.15,cos(T*ph)*.15,0.):F==4?vec3(0.,-.35,0.):vec3(0.);
 vec3 w=normalize(ta-ro),u=normalize(cross(w,vec3(0.,1.,0.))),k=cross(u,w);
 rd=normalize(q.x*u+q.y*k+w*(F==5?1.05:3.05)*zoom);
 float t=.0,far=F==5?16.:11.;bool hit=false;
 for(int i=0;i<150;i++){float d=map(ro+rd*t);if(d<.0012*t){hit=true;break;}t+=d;if(t>far)break;}
 vec3 c=G;
 if(hit){vec3 p=ro+rd*t;map(p);float m=mat;vec3 n=nor(p),l=normalize(F==5?ro+vec3(.4,.5,-1.)-p:vec3(-.62,.78,.52));
  float di=max(dot(n,l),0.);di*=F==5?1.:sha(p+n*.01,l);float fr=pow(1.-max(dot(n,-rd),0.),3.);float sp=pow(max(dot(reflect(rd,n),l),0.),26.);
  float ao=clamp(map(p+n*.16)/.16,0.,1.)*.6+.4;float bk=max(dot(n,normalize(vec3(.8,-.3,-.35))),0.);
  c=mix(A,B,m)*(.045+.95*di)*ao+R*(bk*.38+fr*.3)*ao+vec3(sp)*.65;
  if(F==5)c*=exp(-t*.2)*1.7;if(F==10||F==4)c=mix(c,G,smoothstep(5.,far,t));}
 o=vec4(pow(clamp(c,0.,1.),vec3(.4545)),1.);}`;

  let GLX = null;
  function gpu() {
    if (GLX) return GLX.ok ? GLX : null;
    GLX = { ok: false };
    if (typeof document === 'undefined') return null;
    try {
      const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true, antialias: false }); if (!gl) return null;
      const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
      const pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nout vec2 v;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;v=p;gl_Position=vec4(p*2.-1.,0,1);}'));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      const u = {}; ['S', 'ph', 'seed', 'zoom', 'F', 'A', 'B', 'G', 'R'].forEach(k => { u[k] = gl.getUniformLocation(pr, k); });
      GLX = { ok: true, cv, gl, pr, u };
      cv.addEventListener('webglcontextlost', () => { GLX = null; });
    } catch (e) { if (root.DotLog) root.DotLog.add('make', 'Form', String(e && e.message || e)); }
    return GLX.ok ? GLX : null;
  }
  const lin = h => hex(h).map(v => Math.pow(v / 255, 2.2));

  function build(p, seed, W, H) { const R = M.rng(seed * 6151 + 29); return { W, H, s: R() * 6, off: R() }; }

  function draw(ctx, m, p, W, H, t) {
    const ph = (L.tph(t) * (p.tempo === 'fast' ? 2 : 1) + m.off) % 1, ink = INKS[p.ink] || INKS.mono, g = gpu();
    ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    if (g) {
      const k = Math.min(1, 960 / Math.max(W, H)), w = Math.max(8, Math.round(W * k)), h = Math.max(8, Math.round(H * k)), gl = g.gl;
      if (g.cv.width !== w || g.cv.height !== h) { g.cv.width = w; g.cv.height = h; }
      gl.viewport(0, 0, w, h); gl.useProgram(g.pr);
      gl.uniform2f(g.u.S, w, h); gl.uniform1f(g.u.ph, ph); gl.uniform1f(g.u.seed, m.s); gl.uniform1f(g.u.zoom, p.zoom);
      gl.uniform1i(g.u.F, Math.max(0, FORMS.findIndex(f => f[0] === p.form)));
      ['A', 'B', 'G', 'R'].forEach((n, i) => gl.uniform3fv(g.u[n], lin(ink[i])));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      ctx.imageSmoothingEnabled = true; ctx.drawImage(g.cv, 0, 0, W, H);
    } else {
      const r = Math.min(W, H) * 0.32 * p.zoom, a = TAU * ph, x = W / 2, y = H / 2;
      ctx.fillStyle = ink[2]; ctx.fillRect(0, 0, W, H);
      const q = ctx.createRadialGradient(x + Math.cos(a) * r * 0.4, y - r * 0.4 + Math.sin(a) * r * 0.2, r * 0.05, x, y, r);
      q.addColorStop(0, ink[0]); q.addColorStop(0.6, ink[1]); q.addColorStop(1, ink[2]);
      ctx.fillStyle = q; ctx.beginPath(); ctx.arc(x, y, clamp(r, 1, 1e5), 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  L.reg('form', {
    label: 'Form', code: 'FO', thumbSeed: 3,
    params: [
      { k: 'form', label: 'Körper', opts: FORMS, def: 'orbs' },
      { k: 'ink', label: 'Farbstimmung', opts: [['mono', 'Schwarzweiß'], ['signal', 'Signalrot'], ['acid', 'Säuregelb'], ['cobalt', 'Kobalt'], ['candy', 'Bonbon'], ['paper', 'Auf Papier']], def: 'mono' },
      { k: 'zoom', label: 'Zoom', min: 0.5, max: 3, step: 0.01, def: 1 },
      { k: 'tempo', label: 'Tempo', opts: [['calm', 'ruhig'], ['fast', 'doppelt']], def: 'calm' }
    ],
    build, draw,
    info(m, p) { return tr('Schleife {s} s', { s: L.PERIOD }); }
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { FORMS, INKS };
})(typeof self !== 'undefined' ? self : this);
