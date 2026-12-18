import{createViewportContext,resizeViewportCanvas}from'@dajiaohuang/orbcraft/view'
import{createProgramGate,type ProgramGate}from'@dajiaohuang/orbcraft/gpu'
import type{Camera,ProjectionId,Viewport}from'../../shared/map'
import type{Bounds}from'../../shared/geography'

export interface TerrainRenderFrame {
 camera:Camera
 projection:ProjectionId
 size:Viewport
 pixelRatio:number
 scale:number
}
const vertex=`#version 300 es
in vec2 position;void main(){gl_Position=vec4(position,0.,1.);}`
const fragment=`#version 300 es
precision highp float;
uniform vec2 viewport;uniform vec2 framebuffer;uniform float scale;uniform vec2 center;uniform vec2 turn;uniform float mercatorOffset;uniform int projection;
uniform highp sampler2D overview;uniform highp sampler2D regional;uniform highp sampler2D detail;uniform highp sampler2D paleo;uniform int paleoReady;uniform highp sampler2D paleoDetail;uniform int paleoDetailReady;uniform vec4 paleoDetailBounds;
uniform vec4 regionalBounds;uniform vec4 detailBounds;uniform vec3 ready;uniform int maskOnly;
out vec4 outputColor;
const float PI=3.141592653589793;const float M=.8660254037844386;
float sinAcc(float x){x=mod(x+PI,2.*PI)-PI;if(x>PI*.5)x=PI-x;else if(x< -PI*.5)x=-PI-x;float q=x*x;return x*(1.+q*(-.1666666666666667+q*(.0083333333333333+q*(-.0001984126984127+q*(.0000027557319224+q*(-.0000000250521084+q*.0000000001605904))))));}
float cosAcc(float x){return sinAcc(x+PI*.5);}
float wrap(float x){return mod(x+180.,360.)-180.;}
vec2 sampleUV(vec2 geo,vec4 bounds){float lon=geo.x;float mid=(bounds.x+bounds.z)*.5;lon+=360.*floor((mid-lon+180.)/360.);return vec2((lon-bounds.x)/(bounds.z-bounds.x),(bounds.w-geo.y)/(bounds.w-bounds.y));}
bool inside(vec2 uv){return all(greaterThanEqual(uv,vec2(0.)))&&all(lessThanEqual(uv,vec2(1.)));}
void main(){
 // Fractional pixel ratios can round the backing width and height differently.
 vec2 pixel=vec2(gl_FragCoord.x,framebuffer.y-gl_FragCoord.y)*viewport/framebuffer;
 // The view's bearing turns the map about the middle of the viewport: the pixel turned back (cos, sin of the bearing), as
 // Orbcraft's rotatingCameras turns a pixel back before the model inverts it.
 vec2 d=pixel-viewport*.5;d=vec2(turn.x*d.x-turn.y*d.y,turn.y*d.x+turn.x*d.y);
 float x=d.x/scale,y=-d.y/scale;
 float lon,lat;
 if(projection==0){
  if(abs(y)>1.31736314)discard;
  float l=y;
  for(int i=0;i<8;i++){float l2=l*l,l6=l2*l2*l2;float f=l*(1.340264-.081106*l2+l6*(.000893+.003796*l2))-y;float d=1.340264-3.*.081106*l2+l6*(7.*.000893+9.*.003796*l2);l-=f/d;}
  float l2=l*l,l6=l2*l2*l2;
  float lambda=M*x*(1.340264-3.*.081106*l2+l6*(7.*.000893+9.*.003796*l2))/cosAcc(l);
  if(abs(lambda)>PI||abs(sinAcc(l)/M)>1.)discard;
  float phi=asin(sinAcc(l)/M),a=cosAcc(lambda)*cosAcc(phi),b=sinAcc(lambda)*cosAcc(phi),c=sinAcc(phi);
  lon=atan(b,a*cosAcc(center.y)-c*sinAcc(center.y))+center.x;
  lat=asin(clamp(c*cosAcc(center.y)+a*sinAcc(center.y),-1.,1.));
 }else if(projection==2){
  float r2=x*x+y*y;if(r2>1.)discard;
  float z=sqrt(max(0.,1.-r2));
  lat=asin(clamp(y*cosAcc(center.y)+z*sinAcc(center.y),-1.,1.));
  lon=center.x+atan(x,z*cosAcc(center.y)-y*sinAcc(center.y));
 }else if(projection>=3){
  // The inverses of d3's raw projections (natural-earth from d3-geo, Mollweide from d3-geo-projection, the two
  // azimuthal ones with d3's clip angle of 180° − 0.001°), then the rotation that puts the camera point at the centre.
  float l,p;
  if(projection==3){
   p=y;
   for(int i=0;i<25;i++){float p2=p*p,p4=p2*p2;p-=(p*(1.007226+p2*(.015085+p4*(-.044475+.028874*p2-.005916*p4)))-y)/(1.007226+p2*(.015085*3.+p4*(-.044475*7.+.028874*9.*p2-.005916*11.*p4)));}
   if(abs(p)>PI*.5)discard;
   float p2=p*p;
   l=x/(.8707+p2*(-.131979+p2*(-.013791+p2*p2*p2*(.003971-.001529*p2))));
   if(abs(l)>PI)discard;
  }else if(projection==4){
   if(abs(y)>1.4142135623730951)discard;
   float t=asin(y/1.4142135623730951);
   l=x/(.9003163161571061*cosAcc(t));
   if(abs(l)>PI)discard;
   p=asin(clamp((2.*t+sinAcc(2.*t))/PI,-1.,1.));
  }else{
   float z=sqrt(x*x+y*y);
   if(projection==5&&z>2.)discard;
   float angle=projection==5?2.*asin(z*.5):z;
   if(angle>3.1415752002)discard;
   float s=sinAcc(angle),k=cosAcc(angle);
   l=atan(x*s,z*k);p=z>0.?asin(clamp(y*s/z,-1.,1.)):0.;
  }
  float a=cosAcc(l)*cosAcc(p),b=sinAcc(l)*cosAcc(p),c=sinAcc(p);
  lon=atan(b,a*cosAcc(center.y)-c*sinAcc(center.y))+center.x;
  lat=asin(clamp(c*cosAcc(center.y)+a*sinAcc(center.y),-1.,1.));
 }else{
  if(abs(x)>PI)discard;
  lon=x+center.x;lat=asin(tanh(y+mercatorOffset));
  if(abs(lat)>1.48442223)discard;
 }
 vec2 geo=vec2(wrap(lon*180./PI),lat*180./PI);
 if(maskOnly>0){vec2 maskUV=sampleUV(geo,detailBounds);if(ready.z<.5||!inside(maskUV))discard;ivec2 maskSize=textureSize(detail,0);ivec2 cell=clamp(ivec2(floor(maskUV*vec2(maskSize))),ivec2(0),maskSize-1);float sampleValue=texelFetch(detail,cell,0).r;
  if(maskOnly==1){if(sampleValue<.5)discard;outputColor=vec4(1.,.706,.329,.21);return;}
  int code=int(floor(sampleValue*255.+.5)),category=code%4;bool sensitivity=code>=4;
  if(category==2){outputColor=sensitivity?vec4(.92,.36,.55,.65):vec4(.7,.35,.9,.65);return;}
  if(category==3){outputColor=sensitivity?vec4(.48,.68,.45,.65):vec4(.2,.6,1.,.65);return;}
  if(sensitivity){outputColor=vec4(1.,.706,.329,.4);return;}discard;
 }
 if(paleoReady>0){vec4 p=texture(paleo,vec2((geo.x+180.)/360.,(90.-geo.y)/180.));vec2 uv=sampleUV(geo,paleoDetailBounds);if(paleoDetailReady>0&&inside(uv)){vec4 fine=texture(paleoDetail,uv);p=mix(p,fine,fine.a);}outputColor=vec4(p.rgb*.78,p.a);return;}
 vec4 color=vec4(0.);
 if(ready.x>.5)color=texture(overview,vec2((geo.x+180.)/360.,(90.-geo.y)/180.));
 vec2 uv=sampleUV(geo,regionalBounds);if(ready.y>.5&&inside(uv))color=texture(regional,uv);
 uv=sampleUV(geo,detailBounds);if(ready.z>.5&&inside(uv)){vec4 top=texture(detail,uv);color=mix(color,top,top.a);}
 if(color.a<.01)discard;
 outputColor=vec4(color.rgb*.78,color.a);
}`
// The branch of the fragment shader that inverts each projection.
const shaderProjection:Record<ProjectionId,number>={'equal-earth':0,mercator:1,orthographic:2,'natural-earth':3,mollweide:4,'azimuthal-equal-area':5,'azimuthal-equidistant':6}
export interface TerrainRendererOptions{
 /**
  * With KHR_parallel_shader_compile, return without waiting for the terrain program: it links while the data loads.
  * A draw with nothing to show (no texture ready, so every pixel is discarded) only clears; a draw with content waits
  * for the rest of the link, so a ready layer never shows blank. A program that fails calls onFailure once and draws
  * nothing. Without the extension, or by default, the constructor links and throws on failure, as before.
  */
 deferCompile?:boolean
 onFailure?:()=>void
}
const samplerNames=['overview','regional','detail','paleo','paleoDetail']
const uniformNames=['viewport','framebuffer','scale','center','turn','mercatorOffset','projection','ready','regionalBounds','detailBounds','maskOnly','paleoReady','paleoDetailReady','paleoDetailBounds']
export class TerrainRenderer{
 private paleoDetailReady=0
 private paleoDetailBounds:Bounds=[-180,-90,180,90]
 private paleoReady=0
 // Identifies the global paleo grid now uploaded (empty when none), so a request for the same grid can reuse it.
 paleoKey=''
 private maskOnly=0
 private gl:WebGL2RenderingContext;private gate:ProgramGate<0>;private program:WebGLProgram|undefined;private failed=false;private constructed=false;private options:TerrainRendererOptions;private textures:WebGLTexture[]=[];private ready=[0,0,0];private bounds:Bounds[]=[[-180,-90,180,90],[-180,-90,180,90],[-180,-90,180,90]]
 private canvas:HTMLCanvasElement;private buffer:WebGLBuffer|null=null;private uniforms:Record<string,WebGLUniformLocation|null>={}
 constructor(canvas:HTMLCanvasElement,options:TerrainRendererOptions={}){
  this.canvas=canvas;this.options=options
  const gl=createViewportContext(canvas,'webgl2',{alpha:true,antialias:false,premultipliedAlpha:false});if(!gl)throw new Error('WebGL2 unavailable');this.gl=gl
  // One terrain program; the gate links it in the background when the driver can, and owns it until dispose.
  this.gate=createProgramGate(gl,()=>({vertex,fragment}),{onSettle:(_key,linked)=>{if(!linked)this.fail()}})
  this.gate.request(0)
  if(!(options.deferCompile&&this.gate.background)&&!this.useProgram(true)){this.gate.dispose();throw new Error('Terrain program link failed')}
  this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW)
  for(let i=0;i<5;i++){const texture=gl.createTexture()!;this.textures.push(texture);gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))}
  if(this.program)this.bindProgram(this.program)
  this.constructed=true
 }
 /** Binds the linked program (waiting for the driver only with `wait`); false while it compiles or after it failed. */
 private useProgram(wait:boolean):boolean{
  if(this.program){this.gl.useProgram(this.program);return true}
  if(this.failed)return false
  const program=this.gate.get(0,wait)
  if(program===undefined)return false
  if(!program){this.fail();return false}
  this.program=program
  if(this.buffer)this.bindProgram(program)
  this.gl.useProgram(program)
  return true
 }
 private bindProgram(program:WebGLProgram){
  const gl=this.gl;gl.useProgram(program)
  for(const name of uniformNames)this.uniforms[name]=gl.getUniformLocation(program,name)
  gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer)
  const position=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0)
  samplerNames.forEach((name,unit)=>gl.uniform1i(gl.getUniformLocation(program,name),unit))
 }
 // The constructor reports its own failure by throwing; onFailure covers a link that fails after it returned.
 private fail(){if(this.failed)return;this.failed=true;if(this.constructed)this.options.onFailure?.()}
 setImage(index:number,image:TexImageSource,bounds:Bounds){const gl=this.gl;gl.activeTexture(gl.TEXTURE0+index);gl.bindTexture(gl.TEXTURE_2D,this.textures[index]);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);this.bounds[index]=bounds;this.ready[index]=1}
 setPixels(pixels:Uint8Array,width:number,height:number,bounds:Bounds){const gl=this.gl;gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.textures[2]);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);this.bounds[2]=bounds;this.ready[2]=1}
 setPaleoPixels(pixels:Uint8Array,width:number,height:number,key=''){this.paleoKey=key;const gl=this.gl;gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,this.textures[3]);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);this.paleoReady=1}
 setPaleoDetail(pixels:Uint8Array,width:number,height:number,bounds:Bounds){const gl=this.gl;gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,this.textures[4]);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);this.paleoDetailBounds=bounds;this.paleoDetailReady=1}
 clearPaleoDetail(){this.paleoDetailReady=0}
 clearPaleo(){this.paleoReady=0;this.paleoDetailReady=0;this.paleoKey=''}
 clearDetail(){this.ready[2]=0}
 setMask(pixels:Uint8Array,width:number,height:number,bounds:Bounds,mode:'sensitivity'|'red-topology'='sensitivity'){
  const gl=this.gl;this.ready[2]=0;if(pixels.length!==width*height||width>gl.getParameter(gl.MAX_TEXTURE_SIZE)||height>gl.getParameter(gl.MAX_TEXTURE_SIZE)||gl.isContextLost())throw Error('Sensitivity mask texture unsupported')
  this.maskOnly=mode==='red-topology'?2:1;gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.textures[2]);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);try{gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,width,height,0,gl.RED,gl.UNSIGNED_BYTE,pixels)}finally{gl.pixelStorei(gl.UNPACK_ALIGNMENT,4)}
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('Sensitivity texture upload failed')
  this.bounds[2]=bounds;this.ready[2]=1
 }
 draw({camera,projection:kind,size,pixelRatio,scale}:TerrainRenderFrame){
  const gl=this.gl
  resizeViewportCanvas(this.canvas,{viewport:size,pixelRatio})
  const {width,height}=this.canvas
  gl.viewport(0,0,width,height)
  // Nothing ready means every pixel is discarded: clear without waiting for a program still linking.
  const content=this.ready.some(Boolean)||this.paleoReady>0
  if(!this.useProgram(content)){gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);return}
  gl.uniform1i(this.uniforms.maskOnly,this.maskOnly);gl.uniform1i(this.uniforms.paleoReady,this.paleoReady);gl.uniform1i(this.uniforms.paleoDetailReady,this.paleoDetailReady);gl.uniform4fv(this.uniforms.paleoDetailBounds,this.paleoDetailBounds)
  gl.uniform2f(this.uniforms.viewport,size.width,size.height);gl.uniform2f(this.uniforms.framebuffer,width,height);gl.uniform1f(this.uniforms.scale,scale);gl.uniform2f(this.uniforms.center,camera.center[1]*Math.PI/180,camera.center[0]*Math.PI/180);gl.uniform1i(this.uniforms.projection,shaderProjection[kind]);const bearing=(camera.bearing??0)*Math.PI/180;gl.uniform2f(this.uniforms.turn,Math.cos(bearing),Math.sin(bearing))
  if(kind==='mercator')gl.uniform1f(this.uniforms.mercatorOffset,Math.log(Math.tan(Math.PI/4+camera.center[0]*Math.PI/360)))
  gl.uniform3fv(this.uniforms.ready,this.ready);gl.uniform4fv(this.uniforms.regionalBounds,this.bounds[1]);gl.uniform4fv(this.uniforms.detailBounds,this.bounds[2]);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.TRIANGLES,0,6)
 }
 dispose(){for(const texture of this.textures)this.gl.deleteTexture(texture);this.gl.deleteBuffer(this.buffer);this.gate.dispose();this.program=undefined}
}
