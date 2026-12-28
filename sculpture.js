(() => {
  'use strict';
  const canvas = document.querySelector('#points');
  const toggle = document.querySelector('#toggle');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const { PI, sin, cos, hypot } = Math, TAU = 2 * PI;
  const names = ['Trefoil','Orbit','Ripple'];
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi,x));
  const unit = a => { const m = hypot(...a); return a.map(x => x / m); };
  const cross = ([x,y,z],[a,b,c]) => [y*c-z*b,z*a-x*c,x*b-y*a];
  const center = (t,k) => {
    if (k === 0) return [sin(t)+2*sin(2*t),cos(t)-2*cos(2*t),-1.18*sin(3*t)];
    if (k === 1) return [2.52*cos(t),2.52*sin(t),1.3*sin(2*t)];
    return [2.32*cos(t),2.32*sin(t),.75*cos(5*t)];
  };

  // Sample a bundle of helical filaments around the tangent of each closed curve.
  function sculpture(k) {
    const rows = k ? 420 : 740, cols = 132;
    const data = new Float32Array(rows*cols*8);
    let seed = 92847, i = 0;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let j=0; j<rows; j++) {
      const t = TAU*j/rows, p = center(t,k), q = center(t+.0001,k);
      const tangent = unit(q.map((x,l) => x-p[l]));
      const a = unit(cross(tangent,[0,0,1])), b = cross(tangent,a);
      for (let h=0; h<cols; h++) {
        const f = h/cols, v = TAU*f + t*(k===1 ? 1 : 2);
        const wave = sin(12*TAU*f + 2.6*sin(3*t)+.4*sin(2*v));
        const scatter = random() < .095 ? random()**3 : 0;
        const radius = (.85 + .048*wave + .095*sin(4*v+3*t) + .08*cos(3*t)
          + (k===1 ? .31*cos(3*v-t) : k===2 ? .23*sin(5*t) : 0)) + scatter*.75 + random()*.014;
        const n = a.map((x,l)=>x*cos(v)+b[l]*sin(v));
        for (let l=0; l<3; l++) data[i++] = p[l]+n[l]*radius+(random()-.5)*(.018+scatter*.7);
        for (const x of n) data[i++] = x;
        data[i++] = (.57+.43*random()) * (.81+.19*wave) * (1-.83*scatter);
        data[i++] = .64 + random()**3*.88;
      }
    }
    return data;
  }
  let k=0, data, angle=0, pitch=0, yaw=0, roll=0;
  let visible=true, running=!motion.matches, timer=0, then=0, drag=null;
  let w,h,dpr;
  const gl = canvas.getContext('webgl',{alpha:true,antialias:false,premultipliedAlpha:true});
  let upload, paint;
  if (gl) {
    const program = gl.createProgram();
    function shader(type, code) {
      const s=gl.createShader(type);
      gl.shaderSource(s,code);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program,s);
    }
    shader(gl.VERTEX_SHADER,`
      attribute vec3 pos, norm;
      attribute vec2 tone;
      uniform mat3 rotation;
      uniform vec2 scale;
      uniform float size;
      varying vec4 tint;
      void main() {
        vec3 p=rotation*pos;
        vec3 n=rotation*norm;
        float z=clamp(0.52+p.z*.21,0.,1.);
        float light=clamp(dot(n,vec3(-.48,.58,.66)),0.,1.);
        float rim=pow(1.-abs(n.z),2.);
        float intensity=(.40+.60*z)*(.28+1.08*light+.56*rim)*tone.x;
        float lime=smoothstep(-1.45,1.65,-p.y+.38*p.x+.42*n.y+.5*sin(p.z*1.7));
        vec3 color=mix(vec3(.98,1.,.95),vec3(.69,1.,.24),lime);
        tint=vec4(color,intensity*(n.z<-.15?.38:1.));
        gl_Position=vec4(p.xy*scale,0.,1.);
        gl_PointSize=max(1.25,size*tone.y*(.84+.3*z));
      }`);
    shader(gl.FRAGMENT_SHADER,`
      precision mediump float;
      varying vec4 tint;
      void main(){
        float alpha=(1.-smoothstep(.25,.5,length(gl_PointCoord-.5)))*tint.a;
        gl_FragColor=vec4(tint.rgb*alpha,alpha);
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_COLOR);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    for (const [key,len,start] of [['pos',3,0],['norm',3,12],['tone',2,24]]) {
      const attr=gl.getAttribLocation(program,key);
      gl.enableVertexAttribArray(attr);
      gl.vertexAttribPointer(attr,len,gl.FLOAT,false,32,start);
    }
    const uniform = key => gl.getUniformLocation(program,key);
    const matrix=uniform('rotation'), scale=uniform('scale'), size=uniform('size');
    upload=()=>gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    paint=(m,s,r)=>{
      gl.viewport(0,0,w,h);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniformMatrix3fv(matrix,false,m);
      gl.uniform2f(scale,2*s/w,2*s/h);
      gl.uniform1f(size,r);
      gl.drawArrays(gl.POINTS,0,data.length/8);
    };
    canvas.addEventListener('webglcontextlost', e=>{ e.preventDefault(); cancelAnimationFrame(timer); });
    canvas.addEventListener('webglcontextrestored', ()=>location.reload());
  } else {
    // A lightweight 2D projection also works with hardware acceleration disabled.
    const ctx=canvas.getContext('2d');
    upload=()=>{};
    paint=(m,s,r)=>{
      ctx.clearRect(0,0,w,h);
      ctx.globalCompositeOperation='screen';
      for (let i=0; i<data.length; i+=16) {
        const x=data[i], y=data[i+1], z=data[i+2];
        const X=m[0]*x+m[3]*y+m[6]*z, Y=m[1]*x+m[4]*y+m[7]*z;
        const Z=m[2]*x+m[5]*y+m[8]*z, n=m[2]*data[i+3]+m[5]*data[i+4]+m[8]*data[i+5];
        const side=data[i+7]*r;
        ctx.fillStyle=Y<X*.38 ? '#aaff39' : '#f6fff1';
        ctx.globalAlpha=clamp((.39+.15*Z)*data[i+6]*(n<-.15?.4:1),.01,1);
        ctx.fillRect(w*.5+X*s,h*.5-Y*s,side,side);
      }
    };
  }
  function render() {
    const x = pitch+.27*cos(angle*.8)+[-.13,.48,.1][k];
    const y = yaw+.48*sin(angle)+[.22,0,.19][k];
    const z = roll+.51+angle*.32;
    const a=cos(x), b=sin(x), c=cos(y), d=sin(y), e=cos(z), f=sin(z);
    const m=[e*c,f*c,-d, e*d*b-f*a,f*d*b+e*a,c*b, e*d*a+f*b,f*d*a-e*b,c*a];
    const s=Math.min(w,h)/[8.47,8.70,8.2][k];
    paint(m,s,clamp(s*.028,1.44*dpr,3.2*dpr));
  }
  function resize() {
    dpr=Math.min(devicePixelRatio || 1,2);
    w=canvas.width=Math.round(canvas.clientWidth*dpr);
    h=canvas.height=Math.round(canvas.clientHeight*dpr);
    render();
  }
  function frame(now) {
    if (now-then >= (gl?32:62)) {
      angle+=Math.min(80,now-then)*.000195;
      then=now;
      render();
    }
    timer=requestAnimationFrame(frame);
  }
  function update() {
    cancelAnimationFrame(timer);
    toggle.setAttribute('aria-label',running?'Pause rotation':'Play rotation');
    toggle.querySelector('use').setAttribute('href', running?'#pause':'#play');
    if (visible && running && !drag && !document.hidden) timer=requestAnimationFrame(frame);
  }
  function change(delta) {
    k=(k+delta+names.length)%names.length;
    angle=pitch=yaw=roll=0;
    data=sculpture(k);
    upload();
    document.querySelector('#shape').textContent=names[k];
    document.querySelector('#count').textContent='0'+(k+1)+' / 03';
    resize();
  }
  toggle.onclick=()=>{running=!running;update()};
  document.querySelector('#prev').onclick=()=>change(-1);
  document.querySelector('#next').onclick=()=>change(1);
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    drag=[e.clientX,e.clientY,pitch,yaw];
    update();
  };
  canvas.onpointermove=e=>{
    if(!drag) return;
    pitch=drag[2]+(e.clientY-drag[1])*.009;
    yaw=drag[3]+(e.clientX-drag[0])*.009;
    render();
  };
  canvas.onlostpointercapture=()=>{drag=null;update()};
  canvas.onkeydown=e=>{
    if(e.key===' ') {e.preventDefault();toggle.click();return;}
    if(!['ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.key)) return;
    e.preventDefault();
    pitch+=.16*((e.key==='ArrowUp')-(e.key==='ArrowDown'));
    yaw+=.16*((e.key==='ArrowRight')-(e.key==='ArrowLeft'));
    render();
  };
  change(0);
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;update()}).observe(canvas);
  motion.addEventListener('change',()=>{running=!motion.matches;update()});
  document.addEventListener('visibilitychange',update);
  update();
})();
