// Recorrido continuo por el taller: geometría y luz salen de Blender (datos.bin); aquí solo se mueven operario, piezas y cámara.
import * as T from './three.module.min.js';
const $=id=>document.getElementById(id),V3=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),B='taller/';
const lim=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),sua=(a,b,x)=>{x=lim((x-a)/(b-a));return x*x*(3-2*x);},mez=(a,b,t)=>a+(b-a)*t;
const NP=30;

// ---------- carga ----------
let hecho=0,total=0;
let avisa=()=>{};const pinta=()=>avisa(total?hecho/total:0);
async function baja(u,peso){total+=peso;const r=await fetch(u);if(!r.ok)throw Error(u);
  if(!r.body){hecho+=peso;pinta();return r.arrayBuffer();}
  const l=r.body.getReader(),tr=[];let n=0;for(;;){const {done,value}=await l.read();if(done)break;tr.push(value);n+=value.length;hecho+=Math.min(value.length,Math.max(0,peso-(n-value.length)));pinta();}
  const o=new Uint8Array(n);let k=0;for(const t of tr){o.set(t,k);k+=t.length;}return o.buffer;}
async function abre(b){if('DecompressionStream' in window)return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const f=await import('./fflate.js');return f.gunzipSync(new Uint8Array(b)).buffer;}
const foto=async u=>{const i=new Image();i.src=B+u;await i.decode();return i;};
async function tex(u,srgb=true){const t=new T.Texture(await foto(u));t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.flipY=true;t.anisotropy=4;t.needsUpdate=true;return t;}
const TA={i2:Int16Array,u2:Uint16Array,u4:Uint32Array,i1:Int8Array,u1:Uint8Array,f2:Uint16Array};

// ---------- tono: AgX como en el render ----------
T.ShaderChunk.tonemapping_pars_fragment=T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',`
const float CV[49]=float[49](0.0000,0.0000,0.0000,0.0000,0.0000,0.0000,0.0000,0.0000,0.0000,0.0000,0.0179,0.0252,0.0252,0.0345,0.0415,0.0523,0.0610,0.0735,0.0848,0.0998,0.1166,0.1370,0.1596,0.1856,0.2175,0.2533,0.2933,0.3411,0.3945,0.4536,0.5145,0.5723,0.6266,0.6774,0.7206,0.7633,0.7997,0.8315,0.8630,0.8874,0.9114,0.9353,0.9555,0.9716,0.9878,1.0000,1.0000,1.0000,1.0000);
float curva(float x){x*=48.;int i=min(int(x),47);return mix(CV[i],CV[i+1],x-float(i));}
vec3 CustomToneMapping(vec3 color){
  const mat3 I=mat3(vec3(0.856627153315983,0.137318972929847,0.11189821299995),vec3(0.0951212405381588,0.761241990602591,0.0767994186031903),vec3(0.0482516061458583,0.101439036467562,0.811302368396859));
  const mat3 O=mat3(vec3(1.1271005818144368,-0.1413297634984383,-0.14132976349843826),vec3(-0.11060664309660323,1.157823702216272,-0.11060664309660294),vec3(-0.016493938717834573,-0.016493938717834257,1.2519364065950405));
  color=LINEAR_SRGB_TO_LINEAR_REC2020*(color*toneMappingExposure);color=I*color;color=max(color,1e-10);color=(log2(color)+12.47393)/(4.026069+12.47393);color=clamp(color,0.,1.);
  color=vec3(curva(color.r),curva(color.g),curva(color.b));
  color=O*color;color=pow(max(vec3(0.),color),vec3(2.2));color=LINEAR_REC2020_TO_LINEAR_SRGB*color;return clamp(color,0.,1.);}`);

const lienzo=$('gl'),R=new T.WebGLRenderer({canvas:lienzo,antialias:true,powerPreference:'high-performance'});
R.toneMapping=T.CustomToneMapping;R.toneMappingExposure=1.23;R.setClearColor(0x9db4c6);
const E=new T.Scene(),cam=new T.PerspectiveCamera(50,1,.08,420);cam.up.set(0,0,1);
let H,DV,ARR,envs=[];const lee=a=>new TA[a[2]](DV,H.base+a[0],a[1]);
function indices(a){const d=lee(a),o=new Uint32Array(d.length);let s=0;for(let k=0;k<d.length;k++){const z=d[k];s+=(z>>>1)^-(z&1);o[k]=s;}return o;}

// ---------- materiales ----------
const reloj={value:0};
function matFijo(env){
  const m=new T.MeshStandardMaterial({side:T.DoubleSide,envMap:env});
  m.onBeforeCompile=s=>{s.uniforms.arr={value:ARR};
    s.vertexShader='attribute vec3 aCo,aLz;attribute vec4 aRm;attribute vec2 aUv;varying vec3 vCo,vLz;varying vec4 vRm;varying vec2 vU;flat varying float vLy;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCo=aCo*aCo;vLz=aLz*aLz*6.;vRm=aRm;vU=aUv;vLy=floor(aRm.w*255.+.5);');
    s.fragmentShader='precision highp sampler2DArray;uniform sampler2DArray arr;varying vec3 vCo,vLz;varying vec4 vRm;varying vec2 vU;flat varying float vLy;\n'+s.fragmentShader
      .replace('#include <color_fragment>','diffuseColor.rgb=vCo;if(vLy<254.)diffuseColor.rgb*=texture(arr,vec3(vU,vLy)).rgb;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=vRm.x;').replace('#include <metalnessmap_fragment>','float metalnessFactor=vRm.y;')
      .replace('#include <emissivemap_fragment>','totalEmissiveRadiance=diffuseColor.rgb*vRm.z*16.;')
      .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.indirectDiffuse=vLz*material.diffuseColor;reflectedLight.indirectSpecular*=smoothstep(.0,.45,dot(vLz,vec3(.33)));');};
  m.customProgramCacheKey=()=>'fijo';return m;}
const vidrio=(env,osc)=>new T.MeshStandardMaterial({color:osc?0x14222e:0xdfeeea,transparent:true,opacity:osc?.5:.09,roughness:.03,metalness:0,envMap:env,envMapIntensity:3,side:T.DoubleSide,depthWrite:false});
function malla(g){
  const G=new T.BufferGeometry(),a=(n,q,k,no)=>G.setAttribute(n,new T.BufferAttribute(lee(q),k,no));
  a('position',g.p,3,false);a('normal',g.no,3,true);a('aCo',g.co,3,true);a('aLz',g.lz,3,true);a('aRm',g.rm,4,true);
  const u=lee(g.uv),f=new Float32Array(u.length);for(let k=0;k<u.length;k++)f[k]=u[k]/2048;G.setAttribute('aUv',new T.BufferAttribute(f,2));
  G.setIndex(new T.BufferAttribute(indices(g.i),1));G.computeBoundingSphere();
  const zona=x=>x<9.2&&g.c[1]<5.7&&g.n[0]!=='f'?0:x<19?1:x<31?2:x<43?3:x<54.5?4:6,v=/^vidrio|_v$/.test(g.n),z=zona(g.c[0]);
  const m=new T.Mesh(G,v?(matsV[g.n==='van_v'?9:z]=matsV[g.n==='van_v'?9:z]||vidrio(envs[z],g.n==='van_v')):(mats[z]=mats[z]||matFijo(envs[z])));m.position.set(...g.c);m.scale.setScalar(g.s);if(v)m.renderOrder=5;
  const o=new T.Group();o.add(m);o.matrixAutoUpdate=false;o.g=g;o.m=m;
  if(g.an){const V=lee(g.an[1]);o.an={n:g.an[0],V};m.frustumCulled=false;const P=new Float32Array(V.length/g.an[0]);G.setAttribute('position',new T.BufferAttribute(P,3).setUsage(T.DynamicDrawUsage));o.P=P;}
  return o;}
const mats=[],matsV=[];

// ---------- suelo con reflejo ----------
const RT=new T.WebGLRenderTarget(512,512,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}),cr=new T.PerspectiveCamera(),mR=new T.Matrix4(),conR={value:1};
let nave,calle,mezC={value:0},esconde=[];
function suelos(piso,lzN,lzC,lzC0){
  nave=new T.Mesh(new T.PlaneGeometry(54,14),new T.MeshBasicMaterial({map:piso}));nave.position.set(27,7,.001);
  nave.material.onBeforeCompile=s=>{Object.assign(s.uniforms,{lz:{value:lzN},rf:{value:RT.texture},mR:{value:mR},cR:conR});
    s.vertexShader='varying vec4 vR;varying vec3 vW;uniform mat4 mR;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;vR=mR*vec4(vW,1.);');
    s.fragmentShader=`uniform sampler2D lz,rf;uniform float cR;varying vec4 vR;varying vec3 vW;
      float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}\n`+s.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 L=texture2D(lz,vMapUv).rgb;L=L*L*6.;float n=ns(vW.xy*9.)*.5+ns(vW.xy*23.)*.3+ns(vW.xy*61.)*.2;vec3 v=normalize(cameraPosition-vW);float fr=.035+.6*pow(1.-max(v.z,0.),4.);
      outgoingLight=diffuseColor.rgb*(.93+.14*n)*L;if(cR>0.){vec2 q=vR.xy/vR.w+(n-.5)*.012;vec3 r=texture2D(rf,q,1.6+2.2*n).rgb;outgoingLight+=min(r,vec3(5.))*fr*(1.25-.6*n);}
      #include <opaque_fragment>`);};
  calle=new T.Mesh(new T.PlaneGeometry(50,50),new T.MeshBasicMaterial({color:new T.Color(.105,.107,.109)}));calle.position.set(79,3,-.002);
  calle.material.map=lzC;calle.material.onBeforeCompile=s=>{Object.assign(s.uniforms,{l0:{value:lzC0},mz:mezC});
    s.fragmentShader='uniform sampler2D l0;uniform float mz;\n'+s.fragmentShader.replace('#include <map_fragment>','vec3 L=mix(texture2D(map,vMapUv).rgb,texture2D(l0,vMapUv).rgb,mz);diffuseColor.rgb*=L*L*6.;');};
  const lejos=new T.Mesh(new T.PlaneGeometry(700,700),new T.MeshBasicMaterial({color:new T.Color(.17,.19,.21)}));lejos.position.set(70,40,-.06);
  const cielo=new T.Mesh(new T.SphereGeometry(300,24,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec3 p;\nvoid main(){float h=max(normalize(p).z,0.);vec3 c=mix(vec3(.60,.82,1.05),vec3(.10,.27,.72),pow(h,.5));gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'}));cielo.renderOrder=-1;cielo.frustumCulled=false;
  E.add(nave,calle,lejos,cielo);esconde=[nave,calle,lejos];}
const mira=V3(),bias=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
function reflejo(){
  cr.copy(cam,false);cr.position.z*=-1;const d=V3().copy(mira);d.z*=-1;cr.up.set(0,0,-1);cr.lookAt(d);cr.updateMatrixWorld();cr.projectionMatrix.copy(cam.projectionMatrix);
  mR.copy(bias).multiply(cr.projectionMatrix).multiply(cr.matrixWorldInverse);
  esconde.forEach(o=>o.visible=false);const tm=R.toneMapping;R.toneMapping=T.NoToneMapping;R.setRenderTarget(RT);R.clear();R.render(E,cr);R.setRenderTarget(null);R.toneMapping=tm;esconde.forEach(o=>o.visible=true);}

// ---------- operario ----------
let og,NB,h0,bM,bT,per={},sondas;const uP={value:Array.from({length:12},()=>V3(.4,.4,.4))},uBl={value:0};
const hf=T.DataUtils.fromHalfFloat;
async function persona(){
  NB=H.bn.length;h0=H.h0;bM=new Float32Array(NB*16);bT=new T.DataTexture(bM,4,NB,T.RGBAFormat,T.FloatType);bT.needsUpdate=true;
  const tx={};await Promise.all(['mono','mono_b','bota','pelo','ojo','ceja','pest','piel'].map(async n=>tx[n]=await tex(n+'.webp')));
  og=new T.Group();E.add(og);
  for(const p of H.per){
    const G=new T.BufferGeometry(),P=lee(p.p),U=lee(p.uv);G.setAttribute('position',new T.BufferAttribute(Float32Array.from(P,v=>v/16000),3));G.setAttribute('uv',new T.BufferAttribute(Float32Array.from(U,v=>v/16000),2));
    G.setAttribute('normal',new T.BufferAttribute(lee(p.no),3,true));G.setAttribute('bi',new T.BufferAttribute(lee(p.bi),4,false));G.setAttribute('bw',new T.BufferAttribute(lee(p.bw),4,true));G.setIndex(new T.BufferAttribute(indices(p.i),1));
    const col=p.co;if(p.vid)G.setAttribute('aVi',new T.BufferAttribute(Float32Array.from(lee(p.vid)),1));if(col)G.setAttribute('aCo',new T.BufferAttribute(lee(col),3,true));
    const m=new T.MeshStandardMaterial({roughness:{mono:.9,bota:.55,pelo:.5,ojo:.08,piel:.5}[p.n]||.45,map:tx[p.n]||null,envMap:envs[2],envMapIntensity:p.n==='mono'?.35:.8,side:T.DoubleSide});
    if(p.n==='pelo'||p.n==='ceja'||p.n==='pest'){m.transparent=true;m.alphaTest=p.n==='pelo'?.4:.05;if(p.n==='pelo'){m.transparent=false;m.alphaToCoverage=true;}}
    if(p.n==='ojo')m.alphaTest=.3;if(p.n==='gafas'){m.transparent=true;}
    m.onBeforeCompile=s=>{Object.assign(s.uniforms,{bT:{value:bT},uP,uBl,mB:{value:tx.mono_b}});
      s.vertexShader='#define GH\nuniform highp sampler2D bT;attribute vec4 bi,bw;varying vec3 vNW,vPW;'+(col?'attribute vec3 aCo;attribute float aVi;varying float vVi;varying vec3 vCo;':'')+'\nmat4 hb(float i){int k=int(i+.5);return mat4(texelFetch(bT,ivec2(0,k),0),texelFetch(bT,ivec2(1,k),0),texelFetch(bT,ivec2(2,k),0),texelFetch(bT,ivec2(3,k),0));}\n'+s.vertexShader
        .replace('#include <beginnormal_vertex>','vec4 pw=bw/dot(bw,vec4(1.));mat4 mB4=hb(bi.x)*pw.x+hb(bi.y)*pw.y+hb(bi.z)*pw.z+hb(bi.w)*pw.w;vec3 objectNormal=normalize(mat3(mB4)*normal);vNW=objectNormal;')
        .replace('#include <begin_vertex>','vec3 transformed=(mB4*vec4(position,1.)).xyz;vPW=transformed;'+(col?'vCo=aCo*aCo;vVi=aVi;':''));
      s.fragmentShader='uniform vec3 uP[12];uniform float uBl;uniform sampler2D mB;varying vec3 vNW,vPW;'+(col?'varying vec3 vCo;varying float vVi;':'')+'\n'+s.fragmentShader
        .replace('#include <color_fragment>',(/pelo|ceja|pest/.test(p.n)?'diffuseColor.rgb=min(vec3(min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b))),vec3(.03))*vec3(1.15,1.,.9)+.004;':'')+(col?'diffuseColor.rgb=vCo;'+(p.n==='gafas'?'diffuseColor.a=mix(1.,.1,step(.5,vVi));':''):'')+(p.n==='mono'?'diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(mB,vMapUv).rgb,uBl);':''))
        .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
          vec3 nw=normalize(vNW)*(gl_FrontFacing?1.:-1.),n2=nw*nw;float al=clamp((vPW.z-.35)/1.1,0.,1.);
          vec3 a=(nw.x>0.?uP[0]:uP[1])*n2.x+(nw.y>0.?uP[2]:uP[3])*n2.y+(nw.z>0.?uP[4]:uP[5])*n2.z,b=(nw.x>0.?uP[6]:uP[7])*n2.x+(nw.y>0.?uP[8]:uP[9])*n2.y+(nw.z>0.?uP[10]:uP[11])*n2.z;
          vec3 L=mix(a,b,al);reflectedLight.indirectDiffuse=L*material.diffuseColor;reflectedLight.indirectSpecular*=.6*smoothstep(0.,.4,dot(L,vec3(.33)));`);};
    m.customProgramCacheKey=()=>'per_'+p.n;
    const q=new T.Mesh(G,m);q.frustumCulled=false;if(m.transparent)q.renderOrder=6;og.add(q);per[p.n]=q;}
  // sombra de contacto
  const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,2,32,32,32);r.addColorStop(0,'rgba(0,0,0,.62)');r.addColorStop(.5,'rgba(0,0,0,.26)');r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,64,64);
  const t=new T.CanvasTexture(c),mk=(w,h,o)=>{const s=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t,transparent:true,opacity:o,depthWrite:false,toneMapped:false}));s.renderOrder=2;E.add(s);esconde.push(s);return s;};
  per.som=[mk(.3,.42,1),mk(.3,.42,1),mk(1.1,1.1,.75)];per.van=mk(7.6,3.1,0);per.van.material.opacity=0;}
function clip(a){const [n,m,p,q]=a;return {n,P:lee(p),Q:lee(q)};}
const nP=()=>({P:new Float32Array(NB*3),Q:new Float32Array(NB*4)});
function muestra(c,f,ciclo,o){ // fotograma interpolado
  const n=c.n;f=ciclo?((f%n)+n)%n:lim(f,0,n-1);const a=Math.floor(f)%n,b=ciclo?(a+1)%n:Math.min(a+1,n-1),t=f-Math.floor(f);
  for(let k=0;k<NB;k++){const i=(a*NB+k)*3,j=(b*NB+k)*3;for(let d=0;d<3;d++)o.P[k*3+d]=mez(c.P[i+d],c.P[j+d],t)/8000;
    const u=(a*NB+k)*4,v=(b*NB+k)*4;let s=0,l=0;for(let d=0;d<4;d++)s+=c.Q[u+d]*c.Q[v+d];s=s<0?-1:1;for(let d=0;d<4;d++){const w=mez(c.Q[u+d],s*c.Q[v+d],t);o.Q[k*4+d]=w;l+=w*w;}l=1/Math.sqrt(l||1);for(let d=0;d<4;d++)o.Q[k*4+d]*=l;}return o;}
function raiz(o,x,y,z,yaw){const c=Math.cos(yaw),s=Math.sin(yaw),hc=Math.cos(yaw/2),hs=Math.sin(yaw/2);
  for(let k=0;k<NB;k++){const i=k*3,a=o.P[i],b=o.P[i+1];o.P[i]=x+c*a-s*b;o.P[i+1]=y+s*a+c*b;o.P[i+2]+=z;const j=k*4,qx=o.Q[j],qy=o.Q[j+1],qz=o.Q[j+2],qw=o.Q[j+3];o.Q[j]=hc*qx-hs*qy;o.Q[j+1]=hc*qy+hs*qx;o.Q[j+2]=hc*qz+hs*qw;o.Q[j+3]=hc*qw-hs*qz;}return o;}
function mezcla(a,b,t,o){for(let k=0;k<NB*3;k++)o.P[k]=mez(a.P[k],b.P[k],t);for(let k=0;k<NB;k++){const j=k*4;let s=0,l=0;for(let d=0;d<4;d++)s+=a.Q[j+d]*b.Q[j+d];s=s<0?-1:1;for(let d=0;d<4;d++){const w=mez(a.Q[j+d],s*b.Q[j+d],t);o.Q[j+d]=w;l+=w*w;}l=1/Math.sqrt(l||1);for(let d=0;d<4;d++)o.Q[j+d]*=l;}return o;}
const O=V3();
function aplica(o){O.set(o.P[0],o.P[1],0);og.position.copy(O);og.updateMatrixWorld();for(let k=0;k<NB;k++){const j=k*4,x=o.Q[j],y=o.Q[j+1],z=o.Q[j+2],w=o.Q[j+3],m=k*16,h=h0[k];
    const a=1-2*(y*y+z*z),b=2*(x*y+z*w),c=2*(x*z-y*w),d=2*(x*y-z*w),e=1-2*(x*x+z*z),f=2*(y*z+x*w),g=2*(x*z+y*w),i=2*(y*z-x*w),l=1-2*(x*x+y*y);
    bM[m]=a;bM[m+1]=b;bM[m+2]=c;bM[m+3]=0;bM[m+4]=d;bM[m+5]=e;bM[m+6]=f;bM[m+7]=0;bM[m+8]=g;bM[m+9]=i;bM[m+10]=l;bM[m+11]=0;
    bM[m+12]=o.P[k*3]-O.x-(a*h[0]+d*h[1]+g*h[2]);bM[m+13]=o.P[k*3+1]-O.y-(b*h[0]+e*h[1]+i*h[2]);bM[m+14]=o.P[k*3+2]-(c*h[0]+f*h[1]+l*h[2]);bM[m+15]=1;}bT.needsUpdate=true;}
function luzEn(x,y){x=lim(x,0,79.99);y=lim(y,0,13.99);const i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j;
  for(let z=0;z<2;z++)for(let d=0;d<6;d++){const v=[0,0,0];let W=0;for(const [a,b,w] of [[0,0,(1-fx)*(1-fy)],[1,0,fx*(1-fy)],[0,1,(1-fx)*fy],[1,1,fx*fy]]){const o=(((i+a)*15+(j+b))*2+z)*18+d*3,r=sondas[o],g=sondas[o+1],bb=sondas[o+2];const q=w*(r+g+bb>.02?1:.02);W+=q;v[0]+=r*q;v[1]+=g*q;v[2]+=bb*q;}
    const u=uP.value[z*6+d],k=.12;u.x+=(v[0]/W-u.x)*k;u.y+=(v[1]/W-u.y)*k;u.z+=(v[2]/W-u.z)*k;}}

// ---------- piezas de cada paso ----------
const est=[],grupos={};
const REPOSO={13:.5,23:.5,29:.5},MANO=new Set([2,3,11,22,24,25,26]);
function pistas(){for(let i=1;i<=NP;i++){const d=H.pasos[i];est[i]={...d,c:clip(d.pose),f:REPOSO[i]||0,yaw:d.yaw*Math.PI/180,dur:d.pp?3.4:d.n/12.5,obj:[]};if([1,12].includes(i))est[i].dur=3.2;if(i===4||i===27)est[i].dur=5;if(i===22)est[i].dur=4.4;
    for(const r of d.rig)est[i].obj.push({o:grupos[r.g],t:r.t});for(const n of d.soft)est[i].obj.push({o:grupos[n],an:true});}}
const q1=new T.Quaternion(),q2=new T.Quaternion(),p1=V3(),p2=V3(),uno=V3(1,1,1);
const marco=(e,f)=>e.pp?(1-Math.abs(1-2*(((f%1)+1)%1)))*(e.n-1):(((f%1)+1)%1)*e.n; // fase 0..1 -> fotograma
function piezas(i){const e=est[i];if(!e.obj.length)return;const f=marco(e,e.f),n=e.n,a=Math.floor(f)%n,b=e.pp?Math.min(a+1,n-1):(a+1)%n,t=f-Math.floor(f);
  for(const x of e.obj){if(x.an){const V=x.o.an.V,L=x.o.P.length;for(let k=0;k<L;k++)x.o.P[k]=mez(V[a*L+k],V[b*L+k],t);x.o.m.geometry.attributes.position.needsUpdate=true;continue;}
    if(x.libre)continue;const A=x.t[a],C=x.t[b];p1.set(A[0],A[1],A[2]).lerp(p2.set(C[0],C[1],C[2]),t);q1.set(A[3],A[4],A[5],A[6]).slerp(q2.set(C[3],C[4],C[5],C[6]),t);x.o.matrix.compose(p1,q1,uno);x.o.matrixWorldNeedsUpdate=true;}}

// ---------- serrín, virutas y laca ----------
const NG=260,pg=[];let puntos,fg=0;
const gira=(x,y,r)=>r?[-x,-y]:[x,y],CH={7:[13.2,9.6,0,.02,-.425,.9,-1.3,.1,.9],9:[20.3,3,1,.02,-.425,.9,-1.3,.1,.9],15:[24.9,2.6,1,0,.02,.93,-.7,-.8,.3],16:[31.9,3,1,0,-.12,.8,-.3,-.9,.1]};
function polvo(){const G=new T.BufferGeometry();G.setAttribute('position',new T.BufferAttribute(new Float32Array(NG*3),3));G.setAttribute('q',new T.BufferAttribute(new Float32Array(NG*2),2));
  puntos=new T.Points(G,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{c:{value:V3(.8,.6,.36)},e:{value:1},bl:{value:0}},vertexShader:'attribute vec2 q;varying float a;uniform float e;void main(){a=q.y;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=e*q.x/-p.z;gl_Position=projectionMatrix*p;}',
    fragmentShader:'varying float a;uniform vec3 c;uniform float bl;void main(){float d=length(gl_PointCoord-.5)*2.;float k=bl>.5?exp(-d*d*4.)*(1.-smoothstep(.8,1.,d)):step(d,.95);if(k*a<.004)discard;gl_FragColor=vec4(c,a*k);\n#include <colorspace_fragment>\n}'}));
  puntos.frustumCulled=false;puntos.renderOrder=7;E.add(puntos);esconde.push(puntos);for(let i=0;i<NG;i++)pg.push({v:0});}
const gs=()=>(Math.random()+Math.random()+Math.random()-1.5)*1.1;
function chispas(dt,i,on){const U=puntos.material.uniforms,laca=i===22;let o=null;
  if(on){if(CH[i]){const c=CH[i],[a,b]=gira(c[3],c[4],c[2]),[u,v]=gira(c[6],c[7],c[2]);o=[c[0]+a,c[1]+b,c[5],u,v,c[8],.24,.5];}
    else if(i===14)o=[29.4+grupos.cnc.matrix.elements[12],11.7,.99,0,-.9,.6,.5,.55];
    else if(laca){const m=est[22].obj.find(x=>!x.an).o.matrix,p=p1.set(38.62,2.49,1.358).applyMatrix4(m);o=[p.x,p.y,p.z,0,-2.6,0,.28,.3];}}
  U.bl.value=laca?1:0;if(laca)U.c.value.set(.60,.68,.58);else U.c.value.set(.72,.53,.30);U.e.value=R.domElement.height/(2*Math.tan(cam.fov*Math.PI/360));
  fg+=on&&o?dt*(laca?330:300):0;const P=puntos.geometry.attributes.position,Q=puntos.geometry.attributes.q;
  for(let k=0;k<NG;k++){const g=pg[k];if(g.v<=0){if(fg>=1&&o){fg--;g.d=g.v=o[7]*(.6+.8*Math.random());g.p=[o[0]+gs()*.012,o[1]+gs()*.012,o[2]+gs()*.012];const w=.4+.9*Math.random(),s=o[6];g.w=laca?[gs()*.42,o[4]*(.8+.3*Math.random()),gs()*.42]:[o[3]*w+gs()*s,o[4]*w+gs()*s,o[5]*w+gs()*s];g.s=laca?.10:.005+.006*Math.random();}else{Q.setXY(k,0,0);continue;}}
    g.v-=dt;if(!laca)g.w[2]-=9.8*dt;for(let d=0;d<3;d++)g.p[d]+=g.w[d]*dt;P.setXYZ(k,...g.p);Q.setXY(k,laca?g.s*(1+3*(1-g.v/g.d)):g.s,laca?.055*lim(g.v/g.d*2):lim(g.v/g.d*4));if(g.v<=0)Q.setXY(k,0,0);}
  fg=Math.min(fg,20);P.needsUpdate=Q.needsUpdate=true;}

// ---------- recorrido ----------
const ruta={};
function rutas(){for(let i=1;i<NP;i++){const r=H.ruta[i],o={emp:r.emp};for(const k of ['p','ch','cv']){const p=r[k],s=[0];for(let j=1;j<p.length;j++)s.push(s[j-1]+Math.hypot(p[j][0]-p[j-1][0],p[j][1]-p[j-1][1]));o[k]={p,s,L:s[s.length-1]||.001};}for(const k of ['ch','cv']){const c=o[k];let v=0;c.s=c.p.map((_,j)=>j/(c.p.length-1)*o.p.L);for(let j=1;j<c.p.length;j++)v=Math.max(v,Math.hypot(c.p[j][0]-c.p[j-1][0],c.p[j][1]-c.p[j-1][1])/(c.s[j]-c.s[j-1]));c.L=o.p.L;c.v=v;}o.Le=r.emp?o.p.s[r.emp-1]:0;ruta[i]=o;}}
function en(c,s,o){const S=c.s;s=lim(s,0,c.L);let a=0,b=S.length-1;while(b-a>1){const m=(a+b)>>1;if(S[m]<=s)a=m;else b=m;}const t=S[b]>S[a]?(s-S[a])/(S[b]-S[a]):0,A=c.p[a],C=c.p[b];o.x=mez(A[0],C[0],t);o.y=mez(A[1],C[1],t);o.z=mez(A[2]||0,C[2]||0,t);return o;}
const S={i:1,modo:'obra',t:0,seg:null,pend:0,vel:1,yaw:0,x:0,y:0,anda:0,van:0,vv:0};
let onPaso=()=>{},auto=true,A_,B_,C_,D_;
const dentro=V3(),fut=V3(),pos=V3(),obj=V3();
function sal(dir){const de=S.i,a=de+dir;if(a<1)return false;if(a>NP){reinicia();return true;}
  const k=dir>0?de:a,r=ruta[k],L=r.p.L,emp=dir>0&&r.emp,sube=k===29&&dir>0;S.seg={de,a,k,rev:dir<0,r,L,s:0,v:0,emp,sube,t:0,vm:Math.max(L<2?.4:.75,Math.min(L<2?.8:1.35,2.8/r['c'+orient()].v))};S.modo='anda';S.t=0;S.vel=1;S.yaw=est[de].yaw;onPaso(a);
  if(a===6)suelta(6);if(a===20)suelta(20);if(de===30){S.van=0;S.vv=0;}return true;}
function suelta(i){const x=est[i].obj[0];x.libre=false;x.o.matrix.identity();}
function reinicia(){$('velo').classList.add('on');S.modo='fin';setTimeout(()=>{S.i=1;S.modo='obra';S.t=0;S.van=S.vv=0;S.seg=null;suelta(6);suelta(20);S.pend=0;S.yaw=est[1].yaw;for(let k=1;k<=NP;k++){est[k].f=REPOSO[k]||0;piezas(k);}caja29.copy(est[29].obj[0].o.matrix);camYa=false;onPaso(1);$('velo').classList.remove('on');},900);}
export function toca(dir){if(S.modo==='fin')return;if(S.modo==='obra'){if(!sal(dir)&&dir<0)return;}else{S.pend=lim(S.pend+dir,-3,3);S.vel=2.4;if(dir>0||S.pend<0)onPaso(lim(S.seg.a+S.pend,1,NP));}}
const giro=(a,b,t)=>{let d=(b-a)%(2*Math.PI);if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;return a+d*t;};
const caja29=new T.Matrix4();let blan=0,mR0=new T.Matrix4(),mRi=new T.Matrix4();
const mat2=(m,x,y,a)=>m.makeRotationZ(a).setPosition(x,y,0);
function mueve(dt){
  const e=est[S.i];let epi=e,wE=1,bl=[20,21,22,23].includes(S.i)?1:0;
  if(S.modo!=='anda'){
    S.t+=dt;e.f+=dt/e.dur;piezas(S.i);muestra(e.c,marco(e,e.f),!e.pp,A_);
    if(S.i===30){if(S.modo==='obra'){S.vv=Math.min(9,S.vv+dt*(S.t>.5?1.5+S.t*.35:0));S.van+=S.vv*dt;}raiz(A_,e.pos[0]+S.van,e.pos[1],0,e.yaw);S.x=e.pos[0]+S.van;S.y=e.pos[1];}
    else{raiz(A_,e.pos[0],e.pos[1],0,e.yaw);S.x=e.pos[0];S.y=e.pos[1];}
    aplica(A_);dentro.set(S.x,S.y,1.15);S.anda=0;
    if(S.i===30&&S.van>34&&S.modo==='obra')reinicia();
    else if(S.modo==='obra'&&S.i<30&&((auto&&S.t>5.6)))sal(1);
  }else{
    const g=S.seg,n=est[g.a],dT=dt*S.vel;g.t+=dT;const vmax=g.emp&&g.s<g.r.Le?.95:g.vm,falta=g.L-g.s;
    g.v=Math.min(g.v+dT*2.2,vmax,Math.sqrt(2*1.6*Math.max(falta,.0004))+.05);g.s=Math.min(g.L,g.s+g.v*dT);
    const s=g.rev?g.L-g.s:g.s,c=g.r.p;en(c,s,pos);en(c,s+(g.rev?-.35:.35),fut);en(c,s-(g.rev?-.12:.12),obj);const dx=fut.x-obj.x,dy=fut.y-obj.y;
    const yT=Math.hypot(dx,dy)>.05?Math.atan2(dy,dx)+Math.PI/2:S.yaw;S.yaw=giro(S.yaw,yT,1-Math.exp(-dT*7));
    // pose: andar (o empujar) mezclado con el paso que deja y el que empieza
    const an=H.cA,em=H.cE,fE=g.emp?1-sua(g.r.Le-.05,g.r.Le+.45,g.s):0;muestra(an,g.s/1.36*an.n,true,B_);if(fE>0){muestra(em,g.s/1.15*em.n,true,C_);mezcla(B_,C_,fE,B_);}
    raiz(B_,pos.x,pos.y,0,S.yaw);
    const w0=sua(0,g.de===1||g.de===30?1:.55,g.t);if(w0<1){const o=est[g.de];muestra(o.c,marco(o,o.f),!o.pp,A_);raiz(A_,o.pos[0],o.pos[1],0,o.yaw);mezcla(A_,B_,w0,B_);}
    if(!g.fin&&falta<(g.sube?.1:.42)){g.fin=.0001;}
    if(g.fin){g.fin+=dT/(g.sube||g.a===1?1.1:.6);const w=sua(0,1,g.fin);muestra(n.c,marco(n,n.f),!n.pp,A_);raiz(A_,n.pos[0],n.pos[1],0,n.yaw);mezcla(B_,A_,w,B_);wE=w;epi=w>.5?n:est[g.de];}else epi=g.t<.5?est[g.de]:null;
    aplica(B_);S.x=pos.x;S.y=pos.y;dentro.set(pos.x,pos.y,1.2);S.anda=g.s;
    // la pieza que deja vuelve a su sitio
    const o=est[g.de],r=REPOSO[g.de]||0;let d=((r-o.f)%1+1)%1;if(d>.5)d-=1;if(g.t>.35){o.f+=lim(d,-dT*.9,dT*.9);}piezas(g.de);
    if(g.emp){const x=est[g.de].obj[0],ok=g.s<=g.r.Le;x.libre=true;if(ok||!g.puesto){en(c,Math.min(s,g.r.Le),obj);const y=ok?S.yaw:g.yl;g.yl=y;mRi.copy(mat2(mR0,est[g.de].pos[0],est[g.de].pos[1],est[g.de].yaw)).invert();x.o.matrix.copy(mat2(mR0,obj.x,obj.y,y)).multiply(mRi);x.o.matrixWorldNeedsUpdate=true;if(!ok)g.puesto=true;}}
    const b0=[20,21,22,23].includes(g.de)?1:0,b1=[20,21,22,23].includes(g.a)?1:0;bl=mez(b0,b1,sua(.35,.7,g.s/g.L));
    if(g.fin>=1){S.i=g.a;S.modo='obra';S.t=0;S.seg=null;if(S.pend){const q=Math.sign(S.pend);S.pend-=q;const v=S.pend?2.4:1;sal(q);S.vel=Math.max(v,1.8);}else S.vel=1;}
  }
  uBl.value=bl;const ep=epi?epi.epi:[false,false,false];per.cascos.visible=ep[0];per.masc.visible=ep[1];per.gafas.visible=ep[2];
  for(let i=1;i<=NP;i++)if(MANO.has(i)){const v=S.modo!=='anda'?S.i===i:(S.seg.de===i&&S.seg.t<.3)||(S.seg.a===i&&S.seg.fin>.55);for(const x of est[i].obj)if(!x.an)x.o.visible=v;}
  // cabezal del CNC
  const act=S.i===14&&S.modo==='obra'?1:0;blan+=(act-blan)*(1-Math.exp(-dt*2));reloj.value+=dt*blan;grupos.cnc.matrix.makeTranslation(blan*(.24*Math.sin(reloj.value*1.9)),0,0);grupos.cnc.matrixWorldNeedsUpdate=true;
  // furgoneta
  const cie=S.i===30?1:S.modo==='anda'&&S.seg.k===29?(S.seg.rev?1-sua(.1,.5,S.seg.s/S.seg.L):sua(.12,.55,S.seg.s/S.seg.L)):0;
  const vx=S.van,bo=.004*Math.sin(vx*3);for(const [n,o] of Object.entries(grupos)){if(!/^(van|pL|pR|rueda)/.test(n))continue;const m=o.matrix.makeTranslation(vx,0,bo);
    if(n[0]==='p'){const s=n[1]==='R'?-1:1,py=10+s*.925;m.multiply(mR0.makeTranslation(57.3,py,0)).multiply(mRi.makeRotationZ(s*118*Math.PI/180*cie)).multiply(mR0.makeTranslation(-57.3,-py,0));}
    if(n[0]==='r'){const x=57.3+(n[5]==='0'?1.15:4.95);m.multiply(mR0.makeTranslation(x,10,.36)).multiply(mRi.makeRotationY(vx/.36)).multiply(mR0.makeTranslation(-x,-10,-.36));}o.matrixWorldNeedsUpdate=true;}
  {const x=est[29].obj[0],ad=S.i===30?1:S.modo==='anda'&&S.seg.k===29?sua(0,.1,(S.seg.rev?S.seg.L-S.seg.s:S.seg.s)/S.seg.L):0;if(ad>0){mR0.makeTranslation(vx+.5*ad,0,bo);x.o.matrix.premultiply(mR0);if(S.i===30)x.o.matrix.copy(mRi.copy(caja29).premultiply(mR0));x.o.matrixWorldNeedsUpdate=true;}else caja29.copy(x.o.matrix);}
  mezC.value=sua(.0,1.2,vx);per.van.position.set(60.2+vx,10,.004);per.van.material.opacity=.95*mezC.value;
  // sombra y luz del operario
  const pie=k=>{const j=H.pie[k]*16,h=h0[H.pie[k]];return [bM[j]*h[0]+bM[j+4]*h[1]+bM[j+8]*h[2]+bM[j+12]+O.x,bM[j+1]*h[0]+bM[j+5]*h[1]+bM[j+9]*h[2]+bM[j+13]+O.y,bM[j+2]*h[0]+bM[j+6]*h[1]+bM[j+10]*h[2]+bM[j+14]];};
  const f0=pie(0),f1=pie(1),zs=S.x<9.2&&S.y<5.6?.027:.006;[f0,f1].forEach((f,k)=>{const s=per.som[k];s.position.set(f[0],f[1],zs);s.rotation.z=S.yaw;s.material.opacity=lim(1-(f[2]-.09)*7)*.9;s.visible=S.i!==30||S.modo==='anda';});per.som[2].position.set((f0[0]+f1[0])/2,(f0[1]+f1[1])/2,zs-.002);per.som[2].visible=per.som[0].visible;
  luzEn(S.x,S.y);chispas(dt,S.i,S.modo==='obra');}

// ---------- cámara ----------
let gy=0,gp=0,wy=0,camYa=false,lente=26,bob=0,arr=0;const cP=V3(),cM=V3(),cT=V3();
const orient=()=>innerWidth>innerHeight?'h':'v';
function camara(dt){
  const f=orient(),F=H.cam;let L;arr+=dt;
  if(S.modo!=='anda'){const c=F[S.i][f];cP.set(...c.a);cT.set(...c.b);L=c.l;if(S.i===30){const k=sua(2,16,S.van);cT.x+=S.van*.93;cT.z-=.2*k;cP.x-=0;}
    const r=sua(0,1.5,S.t);cP.x+=.07*Math.sin(arr*.31)*r;cP.y+=.07*Math.sin(arr*.23+1)*r;cP.z+=.025*Math.sin(arr*.4)*r;}
  else{const g=S.seg,c=g.r['c'+f],p=lim(g.s/g.L),q=g.rev?1-p:p;en(c,q*c.L,cP);const A=F[g.de][f],Z=F[g.a][f],w=sua(0,.2,p)*(1-sua(.72,1,p));
    cT.set(...A.b).lerp(p2.set(...Z.b),sua(.3,.8,p));cT.lerp(dentro,w*.92);L=mez(mez(A.l,Z.l,p),23,w*.7);bob=g.s;cP.z+=.016*Math.sin(bob*2*Math.PI/.68)*w;}
  const k=camYa?1-Math.exp(-dt*(S.vel>1?5:3.2)):1;pos.copy(cP);if(camYa){pos.sub(cam.position).multiplyScalar(k);const m=2.9*Math.max(1,S.vel)*dt,l=pos.length();if(l>m)pos.multiplyScalar(m/l);cam.position.add(pos);}else cam.position.copy(pos);
  {const nu=!camYa,dx=cT.x-cam.position.x,dy=cT.y-cam.position.y,h=Math.hypot(dx,dy),y=Math.atan2(dy,dx),i=Math.atan2(cT.z-cam.position.z,S.modo==='anda'?Math.max(h,2.6):h);
    if(nu){gy=y;gp=i;wy=0;}else{let d=(y-gy)%(2*Math.PI);if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;const tope=S.vel>1?2.6:1.35,q=lim(d*3.4,-tope,tope);wy+=(q-wy)*(1-Math.exp(-dt*7));gy+=wy*dt;gp+=(i-gp)*(1-Math.exp(-dt*3));}
    const r=Math.max(h,1);mira.set(cam.position.x+Math.cos(gy)*r,cam.position.y+Math.sin(gy)*r,cam.position.z+Math.tan(gp)*r);}
  lente+=(L-lente)*k;camYa=true;
  const a=cam.aspect,t=18/lente;let v;if(f==='h')v=a>=16/9?t/a:t*9/16;else v=a<=9/16?t:t*(9/16)/a;cam.fov=2*Math.atan(v)*180/Math.PI;cam.updateProjectionMatrix();cam.lookAt(mira);cam.updateMatrixWorld();}
let dpr=1;
function talla(){const w=innerWidth,h=innerHeight;R.setPixelRatio(dpr);R.setSize(w,h,false);cam.aspect=w/h;const k=Math.min(1,640/Math.max(w,h));RT.setSize(Math.round(w*k),Math.round(h*k));}

let ult=0,lento=0,cuenta=0,parada=false;
export function cuadro(dt){mueve(dt);camara(dt);if(conR.value)reflejo();R.render(E,cam);}
function bucle(t){if(!lienzo.isConnected)return;requestAnimationFrame(bucle);if(parada)return;const dt=lim((t-ult)/1000,0,.05),real=t-ult;ult=t;cuadro(dt);
  // si el aparato va justo, baja resolución y luego quita el reflejo
  if(real<400){lento=lento*.95+real*.05;if(++cuenta>90&&lento>30){cuenta=0;if(dpr>1){dpr=Math.max(1,dpr-.35);talla();}else if(conR.value)conR.value=0;}}}
export const estado=S,interno={E,R,cam,est,grupos,H:()=>H,para:v=>parada=v,auto:v=>auto=v,ir(i,t=1.5){S.i=i;S.modo='obra';S.t=0;S.seg=null;S.van=S.vv=0;camYa=false;for(let k=0;k<t*20;k++)mueve(.05);S.t=0;camYa=false;},sal,mueve,camara};
export async function empieza(cb,pr){onPaso=cb||onPaso;avisa=pr||avisa;
  const bin=await abre(await baja(B+'datos.bin',7.3e6));DV=bin;const n=new Uint32Array(bin,0,1)[0];H=JSON.parse(new TextDecoder().decode(new Uint8Array(bin,4,n)));H.base=4+n;H.cA=clip(H.andar);H.cE=clip(H.emp);H.pie=['foot.L','foot.R'].map(x=>H.bn.indexOf(x));
  if(H.base%4)throw Error('alineacion');
  const pm=new T.PMREMGenerator(R);for(const a of H.env){const t=new T.DataTexture(lee(a),256,128,T.RGBAFormat,T.HalfFloatType,T.EquirectangularReflectionMapping);t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;envs.push(pm.fromEquirectangular(t).texture);t.dispose();}
  sondas=Float32Array.from(lee(H.sondas),hf);
  // maderas, tablero e imágenes en una sola textura por capas
  const NL=17,TM=1024,D=new Uint8Array(NL*TM*TM*4),cv=document.createElement('canvas');cv.width=cv.height=TM;const c2=cv.getContext('2d',{willReadFrequently:true});
  const fs=await Promise.all(Array.from({length:NL},(_,k)=>foto('ly'+k+'.webp')));fs.forEach((im,k)=>{c2.setTransform(1,0,0,-1,0,TM);c2.drawImage(im,0,0,TM,TM);D.set(c2.getImageData(0,0,TM,TM).data,k*TM*TM*4);});
  ARR=new T.DataArrayTexture(D,TM,TM,NL);ARR.format=T.RGBAFormat;ARR.colorSpace=T.SRGBColorSpace;ARR.wrapS=ARR.wrapT=T.MirroredRepeatWrapping;ARR.minFilter=T.LinearMipmapLinearFilter;ARR.magFilter=T.LinearFilter;ARR.generateMipmaps=true;ARR.anisotropy=4;ARR.needsUpdate=true;
  const [piso,ln,lc,l0]=await Promise.all([tex('piso.webp'),tex('nave.webp',false),tex('calle.webp',false),tex('calle0.webp',false)]);suelos(piso,ln,lc,l0);
  for(const g of H.g){const o=malla(g);grupos[g.n]=o;E.add(o);}
  await persona();polvo();pistas();rutas();A_=nP();B_=nP();C_=nP();for(let k=1;k<=NP;k++)piezas(k);caja29.copy(est[29].obj[0].o.matrix);
  dpr=Math.min(devicePixelRatio||1,2);talla();addEventListener('resize',()=>{talla();camYa=false;});S.yaw=est[1].yaw;
  cuadro(.01);cuadro(.01);requestAnimationFrame(t=>{ult=t;bucle(t);});return true;}
