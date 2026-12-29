// 揚塵與土粒：踏地、蹬地、跪地、球彈地。每一粒的位置都由「離事件多久」直接算出，跳著算圖結果也一樣
import * as THREE from 'three';
import { texNoiseGLSL } from './shade.js';

const PUFF = 26, GRAIN = 46, EV = 14, G = 9.81;
const h1 = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();

export function makeDust() {
  const root = new THREE.Group();
  const qg = new THREE.PlaneGeometry(1, 1), aA = new THREE.InstancedBufferAttribute(new Float32Array(PUFF * EV * 2), 2); qg.setAttribute('aA', aA);
  const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { col: { value: new THREE.Color('#b98f72') } },
    vertexShader: `attribute vec2 aA; varying vec2 vU; varying vec2 vA; void main() { vU = uv * 2.0 - 1.0; vA = aA; vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = length(instanceMatrix[0].xyz); c.xy += position.xy * s; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `uniform vec3 col; varying vec2 vU; varying vec2 vA; ${texNoiseGLSL}
      void main() { float r = length(vU); float n = texNoise(vec3(vU * 1.7 + vA.y * 40.0, vA.y * 9.0)) * 0.65 + texNoise(vec3(vU * 4.3 + vA.y * 17.0, 3.0)) * 0.35; float a = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.9) * vA.x; if (a < 0.003) discard; gl_FragColor = vec4(col * (0.86 + 0.28 * n), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
  const puffs = new THREE.InstancedMesh(qg, pm, PUFF * EV); puffs.frustumCulled = false; puffs.renderOrder = 6;
  const gm = new THREE.MeshStandardMaterial({ color: '#7c4a34', roughness: 1 });
  const grains = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), gm, GRAIN * EV); grains.frustumCulled = false; grains.castShadow = true;
  root.add(puffs, grains);
  // evs = [{ age, p:[x,y,z], dir:[x,z], a（強度 0~1）, seed }]
  root.userData.set = evs => {
    let n = 0, k = 0;
    for (const e of evs.filter(e => e.age >= 0 && e.age < 2.2 && e.a > 0.02).slice(0, EV)) {
      const d = e.dir || [0, 0], sd = e.seed || 1, V = e.sp || 1;
      for (let i = 0; i < PUFF; i++) {
        const an = h1(i, sd) * 6.283, sp = (0.25 + 0.75 * h1(i, sd + 1)) * 0.95 * Math.sqrt(e.a), up = (0.10 + 0.50 * h1(i, sd + 2)) * Math.sqrt(e.a), kd = 4.2, f = (1 - Math.exp(-kd * e.age)) / kd;
        _p.set(e.p[0] + (Math.cos(an) * sp + d[0] * 1.3) * f, (e.p[1] || 0) + 0.012 + up * f * 1.4 + 0.02 * e.age, e.p[2] + (Math.sin(an) * sp + d[1] * 1.3) * f);
        const sz = (0.045 + 0.16 * f * 4.2 + 0.10 * e.age) * (0.6 + 0.8 * h1(i, sd + 3)) * (0.55 + 0.45 * e.a);
        _m.makeScale(sz, sz, sz).setPosition(_p); puffs.setMatrixAt(n, _m);
        aA.setXY(n, 0.17 * Math.min(1, e.a * 1.3) * Math.min(1, e.age / 0.02) * Math.exp(-e.age * 2.1), h1(i, sd + 4)); n++;
      }
      for (let i = 0; i < GRAIN; i++) {
        const an = h1(i, sd + 7) * 6.283, sp = (0.3 + 1.3 * h1(i, sd + 8) ** 2) * Math.sqrt(e.a) * V, up = (0.35 + 1.75 * h1(i, sd + 9) ** 2) * Math.sqrt(e.a) * (0.5 + 0.5 * V), T = 2 * up / G, a = Math.min(e.age, T), y = up * a - G / 2 * a * a, f = a + (e.age > T ? 0.10 * (1 - Math.exp(-(e.age - T) * 14)) : 0);
        _p.set(e.p[0] + (Math.cos(an) * sp + d[0] * 1.8 * V) * f, (e.p[1] || 0) + 0.002 + Math.max(0, y), e.p[2] + (Math.sin(an) * sp + d[1] * 1.8 * V) * f);
        const sz = 0.0010 + 0.0050 * h1(i, sd + 10) ** 3 * (0.5 + e.a); _q.setFromEuler(_e.set(i + a * 22, i * 2 + a * 13, 0)); _m.compose(_p, _q, _s.set(sz, sz * 0.8, sz)); grains.setMatrixAt(k++, _m);
      }
    }
    puffs.count = n; grains.count = k; puffs.visible = n > 0; grains.visible = k > 0; puffs.instanceMatrix.needsUpdate = grains.instanceMatrix.needsUpdate = aA.needsUpdate = true;
  };
  root.userData.set([]); return root;
}
