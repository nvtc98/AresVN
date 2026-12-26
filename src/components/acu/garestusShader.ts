/* Làm động tranh GARESTUS ở trang /acu bằng WebGL thuần.
   Toạ độ bên dưới tính theo ảnh gốc garestus.png. */

export const ART = { src: "/images/acu/garestus.png", w: 1472, h: 704 };

/** Mức trôi theo con trỏ của một vật ở độ gần z (0..1), tính theo tỉ lệ khung. */
export const parallax = (z: number) => (z * 0.8 - 0.3) * 0.022;

export const zoom = (t: number) => 1.035 * (1 + 0.008 * Math.sin(t * 0.5));

/** Bản đồ độ sâu vẽ tay: R = độ gần, G = vật thể (tinh vân không trôi ở đó). */
function depthMap() {
  const canvas = document.createElement("canvas");
  canvas.width = ART.w / 2;
  canvas.height = ART.h / 2;
  const c = canvas.getContext("2d");
  if (!c) return canvas;
  c.scale(0.5, 0.5);
  c.fillStyle = "#000";
  c.fillRect(0, 0, ART.w, ART.h);
  c.filter = "blur(6px)";

  const poly = (points: number[][], color: string) => {
    c.fillStyle = color;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.fill();
  };
  const disc = (x: number, y: number, r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };

  // thân và đầu
  poly(
    [
      [230, 704], [470, 560], [515, 470], [620, 310], [690, 285], [645, 235],
      [680, 90], [705, 55], [735, 80], [775, 50], [835, 140], [800, 190],
      [825, 235], [780, 260], [800, 290], [920, 295], [990, 370], [1045, 350],
      [1060, 250], [1150, 230], [1180, 260], [1110, 370], [1120, 470],
      [990, 540], [905, 500], [870, 704],
    ],
    "rgb(100,255,0)",
  );
  // các hành tinh
  disc(1069, 248, 82, "rgb(140,255,0)");
  disc(300, 665, 70, "rgb(160,255,0)");
  disc(522, 375, 116, "rgb(215,255,0)");
  for (const [x, y, r] of [
    [294, 104, 40], [129, 516, 28], [983, 63, 22], [1398, 286, 40],
    [75, 210, 115], [1320, 30, 75],
  ]) {
    disc(x, y, r, "rgb(150,255,0)");
  }
  poly(
    [[880, 704], [960, 570], [1110, 470], [1300, 440], [1472, 480], [1472, 704]],
    "rgb(255,255,0)",
  );
  return canvas;
}

const VERTEX = `
attribute vec2 p;
varying vec2 v;
void main(){ v = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0,1); }`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;
uniform sampler2D img, dep;
uniform float t, z;
uniform vec2 m;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+1.),f.x), f.y);
}
float fbm(vec2 p){ return .5*n(p)+.25*n(p*2.1)+.125*n(p*4.3); }
void main(){
  vec2 a = vec2(2.09,1.);
  vec2 uv = (v-.5)/z+.5;
  vec3 d = texture2D(dep,uv).rgb;
  uv -= m*(d.r-.3)*.022;
  d = texture2D(dep,uv).rgb;
  // tinh vân cuộn
  vec2 q = uv*a*3.;
  uv += (vec2(fbm(q+t*.06), fbm(q+7.3-t*.05))-.45)*.012*(1.-d.g);
  vec3 c = texture2D(img,uv).rgb;
  // mây sáng trôi qua
  c += c*smoothstep(.35,.75,fbm(q*1.6+vec2(t*.09,-t*.04)))*.16*(1.-d.g);
  // hào quang sau đầu
  vec2 hp = (uv-vec2(.5,.235))*a;
  float r = length(hp), an = atan(hp.y,hp.x);
  float rays = n(vec2(an*9.+t*.25,1.))*n(vec2(an*23.-t*.4,5.));
  c += vec3(1.,.75,.95)*rays*exp(-r*4.5)*.45*(1.-d.g);
  c *= 1.+.1*sin(t*1.4)*exp(-r*5.);
  // nhẫn trên ngực
  float ring = length((uv-vec2(842./1472.,386./704.))*a);
  c += vec3(1.,.55,.25)*exp(-ring*55.)*(.45+.4*sin(t*2.3));
  // vệt sáng quét qua mũ
  float helm = smoothstep(.17,.04,r)*smoothstep(.3,.75,max(c.r,c.b));
  c += helm*.35*exp(-pow((hp.x+hp.y)-mod(t*.22,1.6)+.8,2.)*260.);
  // sao lấp lánh và bụi bay gần
  for(int i=0;i<2;i++){
    float fi = float(i);
    vec2 g = (v-m*.012*(fi+1.))*a*(26.-fi*14.)+vec2(t*(.06+fi*.12),-t*(.1+fi*.18));
    vec2 id = floor(g), f = fract(g)-.5;
    float k = h(id+fi*19.);
    if(k>.86){
      f -= vec2(h(id+1.7),h(id+4.1))*.6-.3;
      float tw = .5+.5*sin(t*(1.+k*3.)+k*40.);
      c += mix(vec3(.6,.8,1.),vec3(1.,.6,.9),h(id+9.))*exp(-length(f)*(20.-fi*7.))*tw*(.9-fi*.3);
    }
  }
  // sao băng
  float cyc = mod(t,7.), seed = floor(t/7.);
  vec2 s0 = vec2(.1+h(vec2(seed,1.))*.7, .05+h(vec2(seed,2.))*.2), dir = normalize(vec2(1.,.42));
  vec2 rel = (v-s0)*a-dir*cyc*.9;
  float along = dot(rel,dir), off = abs(dot(rel,vec2(-dir.y,dir.x)));
  if(along<0. && cyc<1.6) c += vec3(.8,.9,1.)*exp(-off*900.)*exp(along*14.)*(1.-d.g);
  gl_FragColor = vec4(c,1.);
}`;

/** Trả về null nếu máy không chạy được WebGL; khi đó vẫn còn ảnh tĩnh bên dưới. */
export function createScene(canvas: HTMLCanvasElement, image: HTMLImageElement) {
  const gl = canvas.getContext("webgl");
  if (!gl) return null;

  const program = gl.createProgram()!;
  const shaders = [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ].map(([type, source]) => {
    const shader = gl.createShader(type as number)!;
    gl.shaderSource(shader, source as string);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const textures = [image, depthMap()].map((source, unit) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
    gl.uniform1i(gl.getUniformLocation(program, unit ? "dep" : "img"), unit);
    return texture;
  });

  const time = gl.getUniformLocation(program, "t");
  const scale = gl.getUniformLocation(program, "z");
  const mouse = gl.getUniformLocation(program, "m");

  return {
    draw(t: number, x: number, y: number) {
      // vẽ đúng độ phân giải màn hình để ảnh không bị phóng hai lần
      const ratio = Math.min(window.devicePixelRatio || 1, 2, 4096 / canvas.clientWidth);
      const w = Math.round(canvas.clientWidth * ratio);
      const h = Math.round(canvas.clientHeight * ratio);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.uniform1f(time, t);
      gl.uniform1f(scale, zoom(t));
      gl.uniform2f(mouse, x, y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    // không gọi loseContext: canvas còn được dùng lại khi effect chạy lần nữa
    dispose() {
      textures.forEach((texture) => gl.deleteTexture(texture));
      shaders.forEach((shader) => gl.deleteShader(shader));
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
