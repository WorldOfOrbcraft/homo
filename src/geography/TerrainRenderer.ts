import type{Camera,ProjectionId,Viewport}from'../../shared/map'
import type{Bounds}from'../../shared/geography'
const vertex=`#version 300 es
in vec2 position;void main(){gl_Position=vec4(position,0.,1.);}`
const fragment=`#version 300 es
precision highp float;
uniform vec2 viewport;uniform float ratio;uniform float scale;uniform vec2 center;uniform int projection;
uniform sampler2D overview;uniform sampler2D regional;uniform sampler2D detail;
uniform vec4 regionalBounds;uniform vec4 detailBounds;uniform vec3 ready;
out vec4 outputColor;
const float PI=3.141592653589793;const float M=.8660254037844386;
float wrap(float x){return mod(x+180.,360.)-180.;}
vec2 sampleUV(vec2 geo,vec4 bounds){float lon=geo.x;float mid=(bounds.x+bounds.z)*.5;lon+=360.*floor((mid-lon+180.)/360.);return vec2((lon-bounds.x)/(bounds.z-bounds.x),(bounds.w-geo.y)/(bounds.w-bounds.y));}
bool inside(vec2 uv){return all(greaterThanEqual(uv,vec2(0.)))&&all(lessThanEqual(uv,vec2(1.)));}
void main(){
 vec2 pixel=vec2(gl_FragCoord.x,viewport.y*ratio-gl_FragCoord.y)/ratio;
 float x=(pixel.x-viewport.x*.5)/scale,y=(viewport.y*.5-pixel.y)/scale;
 float lon,lat;
 if(projection==0){
  if(abs(y)>1.31736314)discard;
  float l=y;
  for(int i=0;i<8;i++){float l2=l*l,l6=l2*l2*l2;float f=l*(1.340264-.081106*l2+l6*(.000893+.003796*l2))-y;float d=1.340264-3.*.081106*l2+l6*(7.*.000893+9.*.003796*l2);l-=f/d;}
  float l2=l*l,l6=l2*l2*l2;
  float lambda=M*x*(1.340264-3.*.081106*l2+l6*(7.*.000893+9.*.003796*l2))/cos(l);
  if(abs(lambda)>PI||abs(sin(l)/M)>1.)discard;
  float phi=asin(sin(l)/M),a=cos(lambda)*cos(phi),b=sin(lambda)*cos(phi),c=sin(phi);
  lon=atan(b,a*cos(center.y)-c*sin(center.y))+center.x;
  lat=asin(clamp(c*cos(center.y)+a*sin(center.y),-1.,1.));
 }else{
  if(abs(x)>PI)discard;
  lon=x+center.x;lat=2.*atan(exp(y+log(tan(PI*.25+center.y*.5))))-PI*.5;
  if(abs(lat)>1.48442223)discard;
 }
 vec2 geo=vec2(wrap(lon*180./PI),lat*180./PI);
 vec4 color=vec4(0.);
 if(ready.x>.5)color=texture(overview,vec2((geo.x+180.)/360.,(90.-geo.y)/180.));
 vec2 uv=sampleUV(geo,regionalBounds);if(ready.y>.5&&inside(uv))color=texture(regional,uv);
 uv=sampleUV(geo,detailBounds);if(ready.z>.5&&inside(uv)){vec4 top=texture(detail,uv);color=mix(color,top,top.a);}
 if(color.a<.01)discard;
 outputColor=vec4(color.rgb*.78,color.a);
}`
export class TerrainRenderer{
 private gl:WebGL2RenderingContext;private program:WebGLProgram;private textures:WebGLTexture[]=[];private ready=[0,0,0];private bounds:Bounds[]=[[-180,-90,180,90],[-180,-90,180,90],[-180,-90,180,90]]
 private canvas:HTMLCanvasElement;private buffer:WebGLBuffer|null=null;private uniforms:Record<string,WebGLUniformLocation|null>={}
 constructor(canvas:HTMLCanvasElement){
  this.canvas=canvas
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,premultipliedAlpha:false});if(!gl)throw new Error('WebGL2 unavailable');this.gl=gl
  const compile=(type:number,code:string)=>{const shader=gl.createShader(type)!;gl.shaderSource(shader,code);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader)??'Shader error');return shader}
  this.program=gl.createProgram()!;const shaders=[compile(gl.VERTEX_SHADER,vertex),compile(gl.FRAGMENT_SHADER,fragment)];for(const shader of shaders)gl.attachShader(this.program,shader);gl.linkProgram(this.program);if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw new Error('Terrain program link failed');for(const shader of shaders)gl.deleteShader(shader)
  gl.useProgram(this.program);this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW)
  for(const name of ['viewport','ratio','scale','center','projection','ready','regionalBounds','detailBounds'])this.uniforms[name]=gl.getUniformLocation(this.program,name)
  const position=gl.getAttribLocation(this.program,'position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0)
  for(let i=0;i<3;i++){const texture=gl.createTexture()!;this.textures.push(texture);gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));gl.uniform1i(gl.getUniformLocation(this.program,['overview','regional','detail'][i]),i)}
 }
 setImage(index:number,image:TexImageSource,bounds:Bounds){const gl=this.gl;gl.activeTexture(gl.TEXTURE0+index);gl.bindTexture(gl.TEXTURE_2D,this.textures[index]);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);this.bounds[index]=bounds;this.ready[index]=1}
 setPixels(pixels:Uint8Array,width:number,height:number,bounds:Bounds){const gl=this.gl;gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.textures[2]);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);this.bounds[2]=bounds;this.ready[2]=1}
 clearDetail(){this.ready[2]=0}
 draw(camera:Camera,kind:ProjectionId,size:Viewport,pixelRatio=Math.min(devicePixelRatio||1,2)){
  const gl=this.gl,ratio=pixelRatio,width=Math.round(size.width*ratio),height=Math.round(size.height*ratio)
  if(this.canvas.width!==width||this.canvas.height!==height){this.canvas.width=width;this.canvas.height=height}
  gl.viewport(0,0,width,height);gl.useProgram(this.program)
  gl.uniform2f(this.uniforms.viewport,size.width,size.height);gl.uniform1f(this.uniforms.ratio,ratio);gl.uniform1f(this.uniforms.scale,256*2**camera.zoom/(kind==='equal-earth'?5.413259967393:2*Math.PI));gl.uniform2f(this.uniforms.center,camera.center[1]*Math.PI/180,camera.center[0]*Math.PI/180);gl.uniform1i(this.uniforms.projection,kind==='equal-earth'?0:1)
  gl.uniform3fv(this.uniforms.ready,this.ready);gl.uniform4fv(this.uniforms.regionalBounds,this.bounds[1]);gl.uniform4fv(this.uniforms.detailBounds,this.bounds[2]);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.TRIANGLES,0,6)
 }
 dispose(){for(const texture of this.textures)this.gl.deleteTexture(texture);this.gl.deleteBuffer(this.buffer);this.gl.deleteProgram(this.program)}
}
