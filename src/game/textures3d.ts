import * as THREE from 'three';

export interface ProceduralTexturePack {
  terrainAlbedo: THREE.CanvasTexture;
  terrainBump: THREE.CanvasTexture;
  stoneWallAlbedo: THREE.CanvasTexture;
  stoneWallBump: THREE.CanvasTexture;
  roofShingleAlbedo: THREE.CanvasTexture;
  barkAlbedo: THREE.CanvasTexture;
  fabricAlbedo: THREE.CanvasTexture;
  metalAlbedo: THREE.CanvasTexture;
  sparkleSprite: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  isSRGB: boolean,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTexturePack(maxAnisotropy = 4): ProceduralTexturePack {
  const aniso = Math.min(8, maxAnisotropy);

  // 1. Neutral high-detail terrain grain (multiplied with vertex biome colors!)
  const [tColC, tColCtx] = makeCanvas(256);
  const [tBumpC, tBumpCtx] = makeCanvas(256);
  tColCtx.fillStyle = '#dcdcdc';
  tColCtx.fillRect(0, 0, 256, 256);
  tBumpCtx.fillStyle = '#808080';
  tBumpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * 256;
    const y = (Math.sin(i * 78.233) * 23421.631 % 1 + 1) % 1 * 256;
    const w = 1 + (i % 4);
    const h = 2 + (i % 5);
    const shade = 195 + (i % 55);
    tColCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    tColCtx.fillRect(x, y, w, h);
    const bShade = 95 + (i % 90);
    tBumpCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    tBumpCtx.fillRect(x, y, w, h);
  }
  const terrainAlbedo = finalizeTex(tColC, true, 48, 48, aniso);
  const terrainBump = finalizeTex(tBumpC, false, 48, 48, aniso);

  // 2. Medieval Stone & Plaster Masonry
  const [sColC, sColCtx] = makeCanvas(256);
  const [sBumpC, sBumpCtx] = makeCanvas(256);
  sColCtx.fillStyle = '#9ca3af';
  sColCtx.fillRect(0, 0, 256, 256);
  sBumpCtx.fillStyle = '#444444';
  sBumpCtx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 32;
    for (let x = -32; x < 256; x += 64) {
      const shade = 175 + ((r * 13 + x * 7) % 45);
      sColCtx.fillStyle = `rgb(${shade},${shade - 4},${shade - 10})`;
      sColCtx.fillRect(x + offset + 3, r * rowH + 3, 58, rowH - 6);
      sBumpCtx.fillStyle = `rgb(${165 + ((r * 7) % 45)},${165 + ((r * 7) % 45)},${165 + ((r * 7) % 45)})`;
      sBumpCtx.fillRect(x + offset + 3, r * rowH + 3, 58, rowH - 6);
    }
  }
  const stoneWallAlbedo = finalizeTex(sColC, true, 2, 2, aniso);
  const stoneWallBump = finalizeTex(sBumpC, false, 2, 2, aniso);

  // 3. Roof Shingles
  const [rC, rCtx] = makeCanvas(256);
  rCtx.fillStyle = '#d4d4d8';
  rCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 24) {
    const off = ((y / 24) % 2) * 16;
    for (let x = -16; x < 256; x += 32) {
      const v = 185 + ((x + y) % 45);
      rCtx.fillStyle = `rgb(${v},${v},${v})`;
      rCtx.beginPath();
      rCtx.roundRect(x + off + 2, y + 2, 28, 20, 6);
      rCtx.fill();
    }
  }
  const roofShingleAlbedo = finalizeTex(rC, true, 3, 3, aniso);

  // 4. Organic Tree Bark
  const [bC, bCtx] = makeCanvas(128);
  bCtx.fillStyle = '#6b472b';
  bCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 180; i++) {
    const x = (i * 19) % 128;
    const y = (i * 37) % 128;
    bCtx.fillStyle = i % 2 === 0 ? '#4e321d' : '#825a3a';
    bCtx.fillRect(x, y, 4, 22);
  }
  const barkAlbedo = finalizeTex(bC, true, 2, 3, aniso);

  // 5. Woven Tunic / Cloak Cloth
  const [fC, fCtx] = makeCanvas(128);
  fCtx.fillStyle = '#e5e5e5';
  fCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    fCtx.fillStyle = y % 8 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)';
    fCtx.fillRect(0, y, 128, 2);
  }
  for (let x = 0; x < 128; x += 4) {
    fCtx.fillStyle = x % 8 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)';
    fCtx.fillRect(x, 0, 2, 128);
  }
  const fabricAlbedo = finalizeTex(fC, true, 3, 3, aniso);

  // 6. Brushed Forged Metal
  const [mC, mCtx] = makeCanvas(128);
  mCtx.fillStyle = '#e2e8f0';
  mCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    const v = 205 + ((y * 13) % 40);
    mCtx.fillStyle = `rgb(${v},${v},${v})`;
    mCtx.fillRect(0, y, 128, 1);
  }
  const metalAlbedo = finalizeTex(mC, true, 2, 2, aniso);

  // 7. Soft Radial Glow Particle
  const [pC, pCtx] = makeCanvas(64);
  const grad = pCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,240,190,0.65)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  pCtx.fillStyle = grad;
  pCtx.fillRect(0, 0, 64, 64);
  const sparkleSprite = finalizeTex(pC, true, 1, 1, 1);

  return {
    terrainAlbedo,
    terrainBump,
    stoneWallAlbedo,
    stoneWallBump,
    roofShingleAlbedo,
    barkAlbedo,
    fabricAlbedo,
    metalAlbedo,
    sparkleSprite,
    dispose: () => {
      terrainAlbedo.dispose();
      terrainBump.dispose();
      stoneWallAlbedo.dispose();
      stoneWallBump.dispose();
      roofShingleAlbedo.dispose();
      barkAlbedo.dispose();
      fabricAlbedo.dispose();
      metalAlbedo.dispose();
      sparkleSprite.dispose();
    },
  };
}

export function createAtmosphericSkyDome(
  zenithHex: number,
  horizonHex: number,
  sunHex: number
): THREE.Mesh {
  const geo = new THREE.SphereGeometry(210, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(zenithHex) },
      bottomColor: { value: new THREE.Color(horizonHex) },
      sunColor: { value: new THREE.Color(sunHex) },
      sunDir: { value: new THREE.Vector3(0.45, 0.35, -0.82).normalize() },
      time: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      uniform vec3 sunColor;
      uniform vec3 sunDir;
      uniform float time;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y * 0.85 + 0.15, 0.0, 1.0);
        vec3 col = mix(bottomColor, topColor, pow(h, 0.65));

        // Soft drifting clouds
        if (d.y > 0.02) {
          vec2 uv = d.xz / (d.y + 0.35) * 1.4 + vec2(time * 0.012, time * 0.005);
          float c = noise(uv * 2.0) * 0.6 + noise(uv * 4.5) * 0.4;
          float cloudMask = smoothstep(0.55, 0.85, c) * smoothstep(0.02, 0.25, d.y);
          col = mix(col, mix(bottomColor, vec3(1.0, 0.97, 0.92), 0.72), cloudMask * 0.42);
        }

        // Solar / Celestial glow disc
        float sunAmt = max(dot(d, normalize(sunDir)), 0.0);
        col += sunColor * pow(sunAmt, 14.0) * 0.45;
        col += sunColor * smoothstep(0.996, 0.9992, sunAmt) * 1.25;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'skyDome';
  return mesh;
}
