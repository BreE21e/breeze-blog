(() => {
  "use strict";

  // World coordinates are shared by both renderers and the accessible, projected hit targets.
  const W = 2.88, H = 1.76, Z = .112, RADIUS = .105, HUB = .603, HUB_Y = .085;
  const EYE = 6.4, TWOPI = Math.PI * 2;
  const unit = (x,y,z) => { const k=Math.hypot(x,y,z) || 1; return [x/k,y/k,z/k]; };
  const rgb = n => "rgb(" + [n,n+1,n+3].map(v=>Math.min(255,Math.round(v))).join(",") + ")";
  const clamp = (n,a,b) => Math.max(a,Math.min(b,n));

  function outline(w,h,r,steps=8) {
    const points = [];
    for (const [cx,cy,start] of [[w/2-r,h/2-r,0],[-w/2+r,h/2-r,90],[-w/2+r,-h/2+r,180],[w/2-r,-h/2+r,270]]) {
      for (let j=0;j<=steps;j++) {
        const a=(start+j*90/steps)*Math.PI/180, dx=Math.cos(a), dy=Math.sin(a);
        points.push([cx+r*dx,cy+r*dy,dx,dy]);
      }
    }
    return points;
  }
  const hullShape = outline(W,H,RADIUS);
  const pickVertices = [-Z,Z].flatMap(z=>outline(W,H,RADIUS,1).map(([x,y])=>[x,y,z]));
  function matrix(x,y,z,scale,yaw,pitch,roll) {
    const ay=Math.cos(yaw),by=Math.sin(yaw), ax=Math.cos(pitch),bx=Math.sin(pitch), az=Math.cos(roll),bz=Math.sin(roll);
    return new Float32Array([
      (az*ay-bz*bx*by)*scale,(bz*ay+az*bx*by)*scale,-ax*by*scale,0,
      -bz*ax*scale,az*ax*scale,bx*scale,0,
      (az*by+bz*bx*ay)*scale,(bz*by-az*bx*ay)*scale,ax*ay*scale,0,
      x,y,z,1
    ]);
  }
  function project(m, point, frame) {
    const [x,y,z]=point, wx=m[0]*x+m[4]*y+m[8]*z+m[12], wy=m[1]*x+m[5]*y+m[9]*z+m[13], wz=m[2]*x+m[6]*y+m[10]*z+m[14];
    const k=frame.unit*EYE/(EYE-wz);
    return [frame.w/2+wx*k,frame.h/2-wy*k,wz];
  }

  // Project the corners of a box that includes the hubs, in camera units.
  const corners = [-W/2, W/2].flatMap(x =>
    [-H/2, H/2].flatMap(y => [-Z-.04, Z+.04].map(z => [x,y,z]))
  );
  function projectedEdge(m, direction, axis = 1) {
    let edge = -Infinity;
    for (const [x, y, z] of corners) {
      const position = m[axis]*x + m[axis+4]*y + m[axis+8]*z + m[axis+12];
      const depth = m[2]*x + m[6]*y + m[10]*z + m[14];
      edge = Math.max(edge, direction * position * EYE / (EYE - depth));
    }
    return edge;
  }

  // The furthest corner travels the least per unit of vertical translation.
  function farScale(m) {
    const depthRadius = Math.abs(m[2])*W/2 + Math.abs(m[6])*H/2 + Math.abs(m[10])*(Z+.04);
    return (EYE - m[14] + depthRadius) / EYE;
  }

  // Even shells that are separated in 3D can overlap in perspective.
  function separate(upper, lower, share) {
    const overlap = projectedEdge(lower, 1) + projectedEdge(upper, -1) + .06;
    if (overlap <= 0) return;
    upper[13] += overlap * share * farScale(upper);
    lower[13] -= overlap * (1 - share) * farScale(lower);
  }

  function hull(points) {
    const sorted=points.sort((a,b)=>a[0]-b[0] || a[1]-b[1]);
    function half(list) {
      const out=[];
      for (const p of list) {
        while(out.length>=2) {
          const a=out[out.length-2], b=out[out.length-1];
          if ((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])>0) break;
          out.pop();
        }
        out.push(p);
      }
      out.pop();return out;
    }
    return half(sorted).concat(half(sorted.slice().reverse()));
  }

  function createModel(lite = false) {
    const vertices=[];
    function vertex(p,n,material) {
      const back=material===1;
      vertices.push(p[0],p[1],p[2],...n, .5+(back?-p[0]:p[0])/W, .5-p[1]/H,material);
    }
    function tri(a,b,c,n,m) {vertex(a,n,m);vertex(b,n,m);vertex(c,n,m);}
    function quad(a,b,c,d,n,m) {tri(a,b,c,n,m);tri(a,c,d,n,m);}
    // Connect bevel loops with smooth vertex normals. Sidewalls and face print have different finishes.
    const rings=[[-Z,.080,-.88,2],[-Z+.019,.033,-.55,2],[-Z+.045,0,-.15,2],[-.025,0,0,3],[-.016,.012,0,4],[.014,.012,0,4],[.024,0,0,3],[Z-.044,0,.14,2],[Z-.018,.033,.55,2],[Z,.080,.88,2]];
    const loops=rings.map(([z,inset,lip])=>outline(W-inset,H-inset,Math.max(.052,RADIUS-inset*.42),lite?4:8).map(([x,y,nx,ny])=>({p:[x,y,z],n:unit(nx,ny,lip*2)})));
    for(let k=1;k<loops.length;k++){
      const a=loops[k-1],b=loops[k],m=rings[k][3];
      for(let i=0;i<a.length;i++){
        const j=(i+1)%a.length;
        for(const q of [a[i],a[j],b[j],a[i],b[j],b[i]])vertex(q.p,q.n,m);
      }
    }
    for(const sign of [-1,1]){
      const loop=loops[sign>0?loops.length-1:0];
      for(let i=0;i<loop.length;i++)tri([0,0,Z*sign],loop[i].p,loop[(i+1)%loop.length].p,[0,0,sign],sign>0?0:1);
    }
    function band(cx,cy,levels,sign,segments=48){
      if (lite) segments = segments === 48 ? 24 : 10;
      for(let k=1;k<levels.length;k++){
        const [ra,za]=levels[k-1],[rb,zb,mat]=levels[k];
        for(let i=0;i<segments;i++){
          const a=i*TWOPI/segments,b=(i+1)*TWOPI/segments;
          const at=(r,z,t)=>[cx+r*Math.cos(t),cy+r*Math.sin(t),sign*z];
          const normal=t=>unit((zb-za)*Math.cos(t),(zb-za)*Math.sin(t),(ra-rb)*sign);
          const pa=at(ra,za,a),pb=at(ra,za,b),pc=at(rb,zb,b),pd=at(rb,zb,a);
          for(const [pt,ang] of [[pa,a],[pb,b],[pc,b],[pa,a],[pc,b],[pd,a]])vertex(pt,normal(ang),mat);
        }
      }
    }
    for(const sign of [-1,1]){
      for(const cx of [-HUB,HUB]){
        band(cx,HUB_Y,[[.261,Z+.001],[.253,Z+.014,2],[.232,Z+.022,2],[.217,Z+.005,3],[.207,Z-.019,3],[.196,Z-.026,5],[.147,Z-.026,5],[.135,Z-.041,2],[.133,.011,4]],sign);
        for(let i=0;i<6;i++){
          const a=i*TWOPI/6+.21, at=(r,t)=>[cx+r*Math.cos(t),HUB_Y+r*Math.sin(t),sign*(Z-.016)];
          quad(at(.196,a-.13),at(.197,a+.15),at(.119,a+.205),at(.117,a-.14),[0,0,sign],5);
        }
      }
      // Recessed head shield across the foot with a real stepped silhouette.
      const feet=[[-.90,-.825],[.90,-.825],[.74,-.56],[-.74,-.56]];
      const bot=feet.map(([x,y])=>[x,y,sign*(Z+.002)]),top=feet.map(([x,y])=>[x*.985,y+.011,sign*(Z+.033)]);
      for(let i=0;i<4;i++){const j=(i+1)%4;const dx=feet[j][0]-feet[i][0],dy=feet[j][1]-feet[i][1];quad(bot[i],bot[j],top[j],top[i],unit(dy,-dx,.5*sign),3);}
      quad(...top,[0,0,sign],sign>0?0:1);
      for(const [x,y] of [[-1.305,.735],[1.305,.735],[-1.305,-.729],[1.305,-.729],[0,-.514]]){
        band(x,y,[[.046,Z],[.043,Z+.011,2],[.036,Z+.019,5],[.032,Z+.020,5],[.003,Z+.020,5]],sign,16);
        const rr=.025,ww=.004,ang=.66,xv=Math.cos(ang),yv=Math.sin(ang);
        for(let i=0;i<2;i++){
          const u=i?-yv:xv,v=i?xv:yv; const ps=[[-rr,-ww],[rr,-ww],[rr,ww],[-rr,ww]].map(([a,b])=>[x+a*u-b*v,y+a*v+b*u,sign*(Z+.021)]);
          quad(...ps,[0,0,sign],4);
        }
      }
    }
    // Tape-head apertures sit along the lower edge, visible at grazing angles.
    for(const [x,span] of [[-.85,.16],[-.45,.11],[0,.33],[.45,.11],[.85,.16]]){
      quad([x-span,-H/2-.001,-.045],[x+span,-H/2-.001,-.045],[x+span,-H/2-.001,.045],[x-span,-H/2-.001,.045],[0,-1,0],4);
    }
    return new Float32Array(vertices);
  }

  function round(ctx,x,y,w,h,r,fill,stroke,width=1){
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);
    if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
  }
  function paintFace(article,index) {
    const c=document.createElement("canvas");c.width=1024;c.height=640;
    const g=c.getContext("2d");if(!g)throw new Error("Canvas texture unavailable");
    const band=g.createLinearGradient(0,0,990,650);
    [[0,"#1c1d20"],[.21,"#33353a"],[.49,"#15161a"],[.79,"#22252a"],[1,"#404349"]].forEach(([t,col])=>band.addColorStop(t,col));
    g.fillStyle=band;g.fillRect(0,0,c.width,c.height);
    let seed=0xabe1;
    for(let i=0;i<2100;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const x=seed%1024;seed=(Math.imul(seed,1664525)+1013904223)>>>0;const y=seed%640;g.fillStyle=i%2?"rgba(216,220,225,.033)":"rgba(0,0,0,.065)";g.fillRect(x,y,8+seed%124,1);}
    round(g,15,14,994,612,32,null,"#9a9da3",2); round(g,24,22,976,596,26,null,"#08090b",4);
    round(g,53,64,918,404,26,"#15171c","#868a91",3);round(g,62,73,900,386,20,null,"#44484f",1);
    // Off-white pad print contrasts with the polished, light-dependent dark body.
    g.fillStyle="#edece6";g.font="bold 63px Arial";g.fillText("BreE2e",86,144);
    g.font="bold 18px Arial";g.fillStyle="#a5abba";g.fillText("J O U R N A L",89,170);
    g.textAlign="right";g.font="bold 36px Arial";g.fillStyle="#e5e6e7";g.fillText("METAL",932,128);
    g.font="17px monospace";g.fillStyle="#adb4bf";g.fillText("N° "+String(index+1).padStart(2,"0"),930,160);g.textAlign="left";
    for(const [y,col,h] of [[189,"#a8adb6",3],[197,"#51545c",2],[203,"#415ca6",3]]){g.fillStyle=col;g.fillRect(84,y,851,h);}
    const cy=(.5-HUB_Y/H)*640;
    round(g,131,222,762,157,60,"#191c21","#484e58",3);
    for(const sign of [-1,1]){
      const cx=(.5+sign*HUB/W)*1024,ring=(r,co)=>{g.beginPath();g.arc(cx,cy,r,0,TWOPI);g.fillStyle=co;g.fill();};
      ring(89,"#909397");ring(85,"#3f4247");ring(77,"#d1d3d2");ring(69,"#787c80");ring(60,"#1b1c20");ring(43,"#090a0c");
      for(let k=0;k<6;k++){g.save();g.translate(cx,cy);g.rotate(k*TWOPI/6-.19);g.fillStyle="#d4d6d5";g.fillRect(43,-10,23,20);g.restore();}
    }
    const glass=g.createLinearGradient(405,235,628,353);
    [[0,"#34373c"],[.24,"#111317"],[.40,"#383c43"],[.63,"#16191e"],[1,"#484c54"]].forEach(([t,v])=>glass.addColorStop(t,v));
    round(g,401,248,222,84,9,glass,"#a9adb3",4);
    g.save();g.beginPath();g.roundRect(406,254,212,71,6);g.clip();
    for(const [cx,r] of [[362,105],[657,85]]){g.fillStyle="#171414";g.beginPath();g.arc(cx,290,r,0,TWOPI);g.fill();for(let n=r-2;n>16;n-=4){g.strokeStyle=n%3?"#49433f":"#2e2c2b";g.lineWidth=1.4;g.beginPath();g.arc(cx,290,n,0,TWOPI);g.stroke();}}
    g.fillStyle="rgba(220,227,238,.12)";g.beginPath();g.moveTo(477,248);g.lineTo(498,248);g.lineTo(547,337);g.lineTo(526,337);g.fill();g.restore();
    const title=article.title || "BreE2e";
    g.fillStyle="#d8dbe0";g.font='bold 21px Arial,"Microsoft YaHei",sans-serif';
    let caption=title;while(caption.length>1 && g.measureText(caption).width>605)caption=caption.slice(0,-1);
    g.fillText(caption+(caption.length<title.length?"…":""),87,418);
    g.font="13px monospace";g.fillStyle="#979eaa";g.fillText("BreE2e  /  PERSONAL RECORDINGS",88,442);
    for(let i=0;i<39;i++){g.fillStyle=i%3?"#b6bcc5":"#65707e";g.fillRect(796+i*3.4,404,1+(i*7%3),29);}
    for(let y=491;y<=592;y+=5){for(const x of [49,903]){g.fillStyle=y%2?"#36393e":"#171a1f";g.fillRect(x,y,69,2);}}
    g.strokeStyle="#898b8c";g.lineWidth=2;g.beginPath();g.moveTo(177,610);g.lineTo(246,524);g.lineTo(777,524);g.lineTo(846,610);g.stroke();
    for(const [cx,rr] of [[295,17],[389,10],[638,10],[730,17]]){g.beginPath();g.arc(cx,580,rr,0,TWOPI);g.fillStyle="#0c0d0f";g.fill();g.strokeStyle="#696b6f";g.stroke();}
    for(const [x,y] of [[48,47],[975,47],[48,589],[975,589],[512,507]]){g.save();g.translate(x,y);g.fillStyle="#a3a5a7";g.beginPath();g.arc(0,0,11,0,TWOPI);g.fill();g.rotate(.7);g.fillStyle="#25282b";g.fillRect(-7,-1.6,14,3.2);g.fillRect(-1.6,-7,3.2,14);g.restore();}
    return c;
  }

  const vertexSource = [
    "attribute vec3 aPosition; attribute vec3 aNormal; attribute vec2 aUV; attribute float aMat;",
    "uniform mat4 uModel; uniform vec2 uProjection;",
    "varying vec3 world; varying vec3 normal; varying vec3 local; varying vec2 uv; varying float material;",
    "void main(){",
    "  world=(uModel*vec4(aPosition,1.0)).xyz; normal=mat3(uModel)*aNormal; local=aPosition; uv=aUV; material=aMat;",
    "  float depth=6.4-world.z; gl_Position=vec4(world.xy*uProjection,1.0121*depth-.3018,depth);",
    "}"
  ].join("\n");
  const fragmentSource = [
    "precision highp float;",
    "uniform sampler2D uLabel; uniform vec2 uLamp;",
    "varying vec3 world; varying vec3 normal; varying vec3 local; varying vec2 uv; varying float material;",
    // An analytic studio environment: large white softboxes, a narrow strip, and a dark lower hemisphere.
    "float boxLight(vec3 r,vec3 d,vec2 size,float feather){",
    "  d=normalize(d); float k=dot(r,d); if(k<.001)return 0.;",
    "  vec3 x=normalize(cross(vec3(0.,1.,0.),d)); vec3 y=cross(d,x);",
    "  vec2 a=abs(vec2(dot(r,x),dot(r,y))/k)-size;",
    "  return 1.-smoothstep(-feather,feather,max(a.x,a.y));",
    "}",
    "void main(){",
    " vec3 n=normalize(normal); vec3 v=normalize(vec3(0.,0.,6.4)-world);",
    " bool printed=material<1.5;",
    " if(printed && length(vec2(abs(local.x)-.603,local.y-.085))<.2165)discard;",
    " vec3 base; float metallic; float rough;",
    " if(printed){base=texture2D(uLabel,uv).rgb; metallic=.25; rough=.135;}",
    " else if(material<2.5){base=vec3(.305,.312,.326); metallic=.97; rough=.045;}",
    " else if(material<3.5){base=vec3(.115,.124,.14); metallic=.79; rough=.11;}",
    " else if(material<4.5){base=vec3(.026,.029,.037); metallic=.15; rough=.24;}",
    " else{base=vec3(.57,.586,.60); metallic=.85; rough=.115;}",
    " vec3 l=normalize(vec3(-.52+uLamp.x*.15,.67+uLamp.y*.1,1.));",
    " vec3 r=reflect(-v,n); r=normalize(r+vec3(uLamp.x*.2,uLamp.y*.16,0.));",
    " float a=boxLight(r,vec3(-.77,.75,.49),vec2(.19,.95),rough);",
    " float b=boxLight(r,vec3(.78,.34,.73),vec2(.76,.074),rough*.81);",
    " float c=boxLight(r,vec3(.02,-.87,.46),vec2(1.2,.12),rough);",
    " float d=boxLight(r,vec3(-.44,.21,-.93),vec2(.24,.69),rough);",
    " float sky=.065+.16*smoothstep(-.4,.86,r.y);",
    " vec3 studio=vec3(sky)+vec3(1.18,1.22,1.30)*a+vec3(1.72,1.73,1.78)*b+vec3(1.08,1.11,1.19)*c+vec3(.88,.97,1.09)*d;",
    " float nv=max(dot(n,v),0.); float fres=pow(1.-nv,3.);",
    " float diffuse=.53+.45*max(dot(n,l),0.)+.095*max(dot(n,normalize(vec3(.4,-.6,1.))),0.);",
    " vec3 color=base*diffuse*(1.-metallic*.34)+studio*(.055+.54*metallic+.47*fres);",
    " if(material>1.5 && material<3.5){float hair=sin((local.x*91.+local.z*137.+local.y*23.)*13.); color*=.98+.022*hair;}",
    " color=color/(vec3(1.)+max(vec3(0.),color-vec3(.89))*.72);",
    " gl_FragColor=vec4(clamp(color,0.,1.),1.);",
    "}"
  ].join("\n");

  class MetalGL {
    constructor(canvas) {
      const options={alpha:true,depth:true,premultipliedAlpha:false,powerPreference:"low-power"};
      // Probe once on a tiny surface. Keep the full-quality path for hardware GPUs.
      const probe=document.createElement("canvas");probe.width=probe.height=1;
      const trial=probe.getContext("webgl",{...options,antialias:false});
      const debug=trial?.getExtension("WEBGL_debug_renderer_info");
      const description=debug?trial.getParameter(debug.UNMASKED_RENDERER_WEBGL):"";
      this.lite=/swiftshader|llvmpipe|software rasterizer|basic render driver/i.test(description);
      const gl=canvas.getContext("webgl",{...options,antialias:!this.lite});
      trial?.getExtension("WEBGL_lose_context")?.loseContext();
      if(!gl)throw new Error("WebGL unavailable");
      this.gl=gl;
      const program=gl.createProgram();
      for(const [kind,src] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]){
        const shader=gl.createShader(kind);gl.shaderSource(shader,src);gl.compileShader(shader);
        if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program,shader);gl.deleteShader(shader);
      }
      gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      const geo=createModel(this.lite), buffer=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,geo,gl.STATIC_DRAW);this.count=geo.length/9;
      for(const [name,size,offset] of [["aPosition",3,0],["aNormal",3,3],["aUV",2,6],["aMat",1,8]]){
        const attr=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,size,gl.FLOAT,false,36,offset*4);
      }
      this.model=gl.getUniformLocation(program,"uModel");this.projection=gl.getUniformLocation(program,"uProjection");this.lamp=gl.getUniformLocation(program,"uLamp");
      gl.uniform1i(gl.getUniformLocation(program,"uLabel"),0);gl.activeTexture(gl.TEXTURE0);
      this.textures=new Map();gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);gl.clearColor(0,0,0,0);
    }
    render(items,frame,textureFor,light) {
      const gl=this.gl;
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(this.projection,2*frame.unit*EYE/frame.w,2*frame.unit*EYE/frame.h);gl.uniform2f(this.lamp,light[0],light[1]);
      const active = new Set(items.map(o => o.index));
      for(const o of items){
        let tex=this.textures.get(o.index);
        if(!tex){
          tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,textureFor(o.index));this.textures.set(o.index,tex);
        } else {
          gl.bindTexture(gl.TEXTURE_2D, tex);
          this.textures.delete(o.index); this.textures.set(o.index, tex);
        }
        gl.uniformMatrix4fv(this.model,false,o.m);gl.drawArrays(gl.TRIANGLES,0,this.count);
      }
      for (const [index, tex] of this.textures) {
        if (this.textures.size <= 10) break;
        if (!active.has(index)) { gl.deleteTexture(tex); this.textures.delete(index); }
      }
    }
  }

  function poly(ctx,pts) {ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();}
  // A projective texture is subdivided into small affine triangles for browsers without a GPU context.
  function imageTriangle(ctx,img,a,b,c,ta,tb,tc) {
    const ax=tb[0]-ta[0],ay=tb[1]-ta[1], bx=tc[0]-ta[0],by=tc[1]-ta[1], det=ax*by-ay*bx;
    const xx=((b[0]-a[0])*by-(c[0]-a[0])*ay)/det, xy=((b[1]-a[1])*by-(c[1]-a[1])*ay)/det;
    const yx=((c[0]-a[0])*ax-(b[0]-a[0])*bx)/det, yy=((c[1]-a[1])*ax-(b[1]-a[1])*bx)/det;
    ctx.save();
    const mid=[(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3];
    poly(ctx,[a,b,c].map(p=>p.map((v,i)=>v+(v-mid[i])*.004)));ctx.clip();
    ctx.transform(xx,xy,yx,yy,a[0]-xx*ta[0]-yx*ta[1],a[1]-xy*ta[0]-yy*ta[1]);
    ctx.drawImage(img,0,0);ctx.restore();
  }
  class MetalCanvas {
    constructor(canvas){this.ctx=canvas.getContext("2d",{alpha:true});if(!this.ctx)throw new Error("Canvas unavailable");}
    render(items,f,textureFor,light){
      const ctx=this.ctx;ctx.setTransform(f.dpr,0,0,f.dpr,0,0);ctx.clearRect(0,0,f.w,f.h);
      for(const {m,index} of items){
        const face=m[8]*-m[12]+m[9]*-m[13]+m[10]*(EYE-m[14])>=0?1:-1;
        const A=hullShape.map(([x,y])=>project(m,[x,y,-Z],f)),B=hullShape.map(([x,y])=>project(m,[x,y,Z],f));
        const walls=[];
        for(let i=0;i<A.length;i++){
          const j=(i+1)%A.length,dx=hullShape[j][0]-hullShape[i][0],dy=hullShape[j][1]-hullShape[i][1];
          const n=unit(dy,-dx,0),nx=m[0]*n[0]+m[4]*n[1],ny=m[1]*n[0]+m[5]*n[1],nz=m[2]*n[0]+m[6]*n[1];
          const lum=Math.abs(nx*(-.6+light[0]*.17)+ny*.64+nz*.43);
          walls.push({p:[A[i],A[j],B[j],B[i]],shade:35+171*lum**2.2,z:(A[i][2]+B[j][2])*.5});
        }
        walls.sort((a,b)=>a.z-b.z);
        for(const wall of walls){poly(ctx,wall.p);ctx.fillStyle=rgb(wall.shade);ctx.fill();ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.55;ctx.stroke();}
        const rim=face>0?B:A;
        ctx.save();poly(ctx,rim);ctx.clip();ctx.fillStyle="#24262b";ctx.fill();
        const img=textureFor(index), toScreen=(u,v)=>project(m,[(u-.5)*W*face,(.5-v)*H,Z*face],f);
        const projectUV=(u,v)=>[u*img.width,v*img.height];
        const sx=4,sy=3;
        for(let j=0;j<sy;j++)for(let i=0;i<sx;i++){
          const u=i/sx,v=j/sy,up=(i+1)/sx,vp=(j+1)/sy;
          const pts=[[u,v],[up,v],[up,vp],[u,vp]],d=pts.map(p=>toScreen(...p)),uv=pts.map(p=>projectUV(...p));
          imageTriangle(ctx,img,d[0],d[1],d[2],uv[0],uv[1],uv[2]);imageTriangle(ctx,img,d[0],d[2],d[3],uv[0],uv[2],uv[3]);
        }
        const xx=rim.map(v=>v[0]),yy=rim.map(v=>v[1]),left=Math.min(...xx),right=Math.max(...xx),top=Math.min(...yy),bot=Math.max(...yy);
        const stripe=clamp(.5+m[8]*.44+light[0]*.10,.16,.84);
        const flash=ctx.createLinearGradient(left,bot,right+1,top);
        for(const [pos,alpha] of [[0,.02],[stripe-.12,.015],[stripe-.015,.24],[stripe,.34],[stripe+.04,.11],[stripe+.12,.025],[1,.07]])flash.addColorStop(pos,"rgba(244,248,255,"+alpha+")");
        ctx.fillStyle=flash;ctx.fillRect(left,top,right-left,bot-top);ctx.restore();
        poly(ctx,rim);ctx.lineWidth=1.3;ctx.strokeStyle="rgba(228,234,246,.70)";ctx.stroke();
      }
    }
  }

  class CassetteStage {
    constructor(canvas,hitLayer,articles,onSelect,onPick,onWake){
      this.canvas=canvas;this.layer=hitLayer;this.articles=articles;this.labels=new Map();this.buttons=new Map();this.onWake=onWake;
      this.f={w:1,h:1,dpr:1,unit:1};
      try {this.backend=new MetalGL(canvas);this.mode="webgl";}
      catch {this.useCanvas();}
      if(this.mode==="webgl"){
        canvas.addEventListener("webglcontextlost",event=>{event.preventDefault();this.useCanvas();onWake();},{once:true});
      }
      this.pick=onPick;this.select=onSelect;
    }
    useCanvas(){
      const replacement=document.createElement("canvas");replacement.className="tape-canvas";replacement.setAttribute("aria-hidden","true");
      this.canvas.replaceWith(replacement);this.canvas=replacement;this.backend=new MetalCanvas(replacement);this.mode="canvas";
      if(this.f.w>1)this.resize(this.f.w,this.f.h);
    }
    resize(w,h){
      const native=window.devicePixelRatio||1;
      this.quality ??= 1;
      const baseDpr=this.backend.lite ? Math.min(native,w<720?1.05:.82,Math.sqrt(350000/Math.max(1,w*h))) : Math.min(native,this.mode==="webgl"?1.7:1.3);
      const budget = this.mode==="canvas" ? 770000 : 2100000;
      const dpr = Math.min(baseDpr, Math.sqrt(budget/Math.max(1,w*h))) * this.quality;
      const widthLimit = w * (w < 720 ? .325 : .266);
      const heightLimit = h * (this.articles.length === 2 ? .275 : .34);
      this.f = {w: Math.max(1,w), h: Math.max(1,h), dpr, unit: Math.min(widthLimit, heightLimit, 430)};
      const width = Math.max(1, Math.round(w*dpr)), height = Math.max(1, Math.round(h*dpr));
      if (this.canvas.width !== width) this.canvas.width = width;
      if (this.canvas.height !== height) this.canvas.height = height;
    }
    adapt(frameMs) {
      this.slowFrames = frameMs>25 && frameMs<115 ? (this.slowFrames || 0)+1 : 0;
      if (this.slowFrames >= 12 && this.quality>.73) {
        this.quality = Math.max(.73,this.quality-.135);
        this.resize(this.f.w,this.f.h); this.slowFrames=0;
      }
    }
    getTexture(i){
      let label = this.labels.get(i);
      if (!label) label = paintFace(this.articles[i], i);
      this.labels.delete(i); this.labels.set(i, label);
      if (this.labels.size > 10) this.labels.delete(this.labels.keys().next().value);
      return label;
    }
    render(pose){
      const f = {...this.f}, items = [], seen = new Set();
      const pair = this.articles.length === 2;
      const spread = pair && f.w < 720 ? .08 : .19;
      const first=Math.max(0,Math.floor(pose.slot)-2),last=Math.min(this.articles.length-1,Math.ceil(pose.slot)+2);
      // Reserve each rotated shell's vertical extent, including its raised hubs.
      // With two articles keep both shells inside the viewport until a pick lands.
      const pairOffset = pair ? (.5 - pose.slot) * (1 - pose.focus) : 0;
      const rows = [];
      for (let i = first; i <= last; i++) {
        const d = i - pose.slot, k = Math.abs(d);
        const approach = pose.focus * Math.max(0, 1 - k);
        const x = (Math.sin(d * 1.72) - pairOffset) * f.w / f.unit * spread;
        const z = -k * .68 + approach * .72;
        const scale = .83 / (1 + k * .12);
        const m = matrix(x, 0, z, scale, pose.yaw + d * .70, pose.pitch + d * .115, pose.roll + d * .19);
        const half = Math.abs(m[1]) * W / 2 + Math.abs(m[5]) * H / 2 + Math.abs(m[9]) * (Z + .04);
        const above = rows.at(-1);
        const y = above ? above.y - Math.max(1.18, above.half + half + .10) : 0;
        rows.push({index: i, orientation: m, half, y, z});
      }
      if (!rows.length) return;
      const centerSlot = pose.slot + pairOffset;
      const pivot = Math.floor(centerSlot) - first;
      const fraction = centerSlot - Math.floor(centerSlot);
      const upper = rows[pivot], lower = rows[pivot + 1] || upper;
      const center = upper.y + (lower.y - upper.y) * fraction;
      for (const row of rows) {
        row.orientation[13] = row.y - center + pose.bob + pose.focus * .10;
      }
      // Keep the selected tape anchored and work out towards both ends.
      if (upper !== lower) separate(upper.orientation, lower.orientation, fraction);
      for (let i = pivot - 1; i >= 0; i--) {
        separate(rows[i].orientation, rows[i+1].orientation, 1);
      }
      for (let i = pivot + 2; i < rows.length; i++) {
        separate(rows[i-1].orientation, rows[i].orientation, 0);
      }
      // Fit both projected shells during rotation. Keep the same projection
      // for drawing and picking, and release the fit as a tape moves forward.
      if (pair && pose.focus < 1) {
        let fit = f.unit;
        for (const {orientation: m} of rows) {
          const x = Math.max(projectedEdge(m, 1, 0), projectedEdge(m, -1, 0));
          const y = Math.max(projectedEdge(m, 1), projectedEdge(m, -1));
          fit = Math.min(fit, f.w * .47 / x, f.h * .42 / y);
        }
        f.unit = fit + (f.unit - fit) * pose.focus;
      }
      for (const {index: i, orientation, z} of rows) {
        if (Math.abs(i - pose.slot) > 2.55) continue;
        const points=pickVertices.map(vertex=>project(orientation,vertex,f));
        const xs=points.map(pt=>pt[0]), ys=points.map(pt=>pt[1]);
        const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
        if (right<0 || left>f.w || bottom<0 || top>f.h) continue;
        items.push({index:i,m:orientation,depth:z,outline:hull(points),left,top,width:Math.max(1,right-left),height:Math.max(1,bottom-top)});
      }
      items.sort((a,b)=>a.depth-b.depth);
      this.backend.render(items,f,i=>this.getTexture(i),pose.light);
      if (this.canvas.dataset.renderer !== this.mode) this.canvas.dataset.renderer = this.mode;
      for(let k=0;k<items.length;k++){
        const {index,m}=items[k];seen.add(index);
        let button=this.buttons.get(index);
        if(!button){
          button=document.createElement("button");button.type="button";button.className="tape-hit";button.setAttribute("aria-haspopup","dialog");
          button.setAttribute("aria-label","预览《"+this.articles[index].title+"》");button.dataset.index=String(index);
          button.addEventListener("click",()=>this.pick(index,button));
          button.addEventListener("focus",()=>{if(button.matches(":focus-visible") && Math.abs(index-this.currentSlot)>.68)this.select(index);});
          this.layer.append(button);this.buttons.set(index,button);
        }
        const {outline:h,left:l,top:t,width:w,height}=items[k];
        button.style.transform = "translate(" + l.toFixed(2) + "px," + t.toFixed(2) + "px)";
        button.style.width=w.toFixed(2)+"px";button.style.height=height.toFixed(2)+"px";
        button.style.clipPath="polygon("+h.map(pt=>((pt[0]-l)/w*100).toFixed(2)+"% "+((pt[1]-t)/height*100).toFixed(2)+"%").join(",")+")";
        button.style.zIndex=String(k+1);
      }
      this.currentSlot=pose.slot;
      for(const [index,button] of this.buttons){if(!seen.has(index)){button.remove();this.buttons.delete(index);}}

    }
  }
  window.BreE2eCassetteStage=CassetteStage;
})();
