(() => {
  const canvas = document.getElementById('pixel-night');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let overridden = false;
  let playing = !media.matches;
  let visible = false;
  let timer = 0;
  let elapsed = 20;
  let last = 0;
  let gl, program, buffer, clock, resolution;

  // Edition's pixel sky: sample a moving curtain and an ice field on a grid,
  // then quantize their light with the Bayer threshold of that pixel.
  const fragment = `
    precision highp float;
    uniform vec2 size;
    uniform float t;
    float hash(vec2 p) {
      p = fract(p * vec2(123.34,456.21)); p += dot(p,p+45.32);
      return fract(p.x*p.y);
    }
    float noise(vec2 p) {
      vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                 mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
    }
    float fbm(vec2 p) {
      float v=0., a=.5;
      for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}
      return v;
    }
    float b2(vec2 a){a=floor(a);return fract(a.x*.5+a.y*a.y*.75);}
    float b4(vec2 a){return b2(.5*a)*.25+b2(a);}
    float b8(vec2 a){return b4(.5*a)*.25+b2(a);}
    void main() {
      vec2 px=floor(gl_FragCoord.xy), uv=px/size;
      float x=uv.x*size.x/size.y, horizon=.245;
      float light=.025, green=0.;
      if(uv.y>horizon){
        float above=uv.y-horizon;
        light+=.075*exp(-above*9.);
        for(int i=0;i<3;i++){
          float fi=float(i);
          float ridge=.50+fi*.057+.085*sin(x*2.13+t*.039+fi*.9)
                     +.22*(fbm(vec2(x*.85+fi*2.9,t*.024))-.45);
          float d=uv.y-ridge;
          float band=smoothstep(-.028,.002,d)*exp(-max(0.,d)*(8.+fi*3.));
          float curtains=fbm(vec2(x*19.+fi*3.,uv.y*1.6-t*.09));
          float a=band*pow(curtains,1.55)*(1.12-fi*.20);
          green+=a;
        }
        light+=green*.52;
        float star=hash(px+13.);
        if(star>.998)light+=.31*(.65+.35*sin(t*.4+star*81.));
      }else{
        float down=horizon-uv.y;
        float depth=1./(down*3.2+.022);
        vec2 water=vec2((uv.x-.52)*size.x/size.y*depth,depth*.53+t*.14);
        float floe=fbm(water*vec2(.34,2.4))*.82+noise(water*vec2(1.6,9.))*.28;
        light+=smoothstep(.38,.81,floe)*(.28+exp(-down*11.)*.09);
        green=.065*exp(-down*17.);
      }
      float grain=b8(px)-.5;
      float q=floor(clamp(light,0.,1.)*9.+grain+.5)/9.;
      // Edition palette: glacier-blue light, the aurora's mist green, and a night that deepens to sea blue
      // towards the ice. Quantized like the light, so the blue stays in the same pixels.
      vec3 tone=mix(vec3(.66,.76,1.),vec3(.45,.94,.68),smoothstep(.018,.58,green));
      float sea=floor((1.-uv.y)*7.+grain*.9+.5)/7.;
      vec3 night=mix(vec3(.008,.012,.035),vec3(.035,.085,.21),sea*sea);
      gl_FragColor=vec4(night+q*tone,1.);
    }`;

  function initialise() {
    gl = canvas.getContext('webgl', { alpha:false, antialias:false, depth:false, powerPreference:'low-power' });
    if (!gl) return false;
    function compile(type, source) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) { gl.deleteShader(shader); return null; }
      return shader;
    }
    const vert=compile(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}');
    const frag=compile(gl.FRAGMENT_SHADER,fragment);
    if (!vert || !frag) return false;
    program=gl.createProgram();
    gl.attachShader(program,vert);gl.attachShader(program,frag);gl.linkProgram(program);
    gl.deleteShader(vert);gl.deleteShader(frag);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const pos=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
    clock=gl.getUniformLocation(program,'t');resolution=gl.getUniformLocation(program,'size');
    return true;
  }
  let ready=initialise();
  canvas.hidden=!ready;

  function paint() {
    clearTimeout(timer);
    if (!ready || !visible || document.hidden) { last=0; return; }
    const box=canvas.parentElement.getBoundingClientRect();
    const cell=box.width<700?3:3.5;
    const w=Math.max(2,Math.round(box.width/cell)),h=Math.max(2,Math.round(box.height/cell));
    if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
    const now=performance.now();
    if(playing && last)elapsed+=Math.min(.18,(now-last)/1000);
    last=playing?now:0;
    gl.viewport(0,0,w,h);gl.uniform2f(resolution,w,h);gl.uniform1f(clock,elapsed);gl.drawArrays(gl.TRIANGLES,0,3);
    if(playing)timer=setTimeout(paint,95);
  }
  function sync() {
    document.documentElement.dataset.motionPlaying=String(playing);
    document.querySelectorAll('[data-motion-control]').forEach(button=>{
      const label=playing?'Pause motion':'Play motion';
      (button.querySelector('.motion-word')||button).textContent=label;
      button.dataset.paused=String(!playing);
      button.setAttribute('aria-label',label);
    });
    dispatchEvent(new Event('edition-motion'));
    paint();
  }
  document.querySelectorAll('[data-motion-control]').forEach(button=>button.addEventListener('click',()=>{
    overridden=true;playing=!playing;sync();
  }));
  media.addEventListener('change',()=>{if(!overridden){playing=!media.matches;sync();}});
  document.addEventListener('visibilitychange',paint);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;paint();}).observe(canvas.parentElement);
  new ResizeObserver(paint).observe(canvas.parentElement);
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();ready=false;canvas.hidden=true;clearTimeout(timer);});
  canvas.addEventListener('webglcontextrestored',()=>{ready=initialise();canvas.hidden=!ready;paint();});
  sync();
})();
