//@@ particles
/* =====================================================================
   DUST, TIRE SMOKE & THROWN GROUND (#367)
   Four kinds of particle in one ring (the oldest is written over):
     dust   fine, the ground's colour: left in the air, taken by the wind, spreading as it thins
     clod   thrown ground: sand grains or clods of earth on their own flight, till they land
     smoke  burnt rubber off a tire that slides on asphalt or a bridge's deck: hot, so it rises as it spreads
     spray  the coarse cloud of a thrown sheet of sand or earth: it flies with the clods and falls back
   Drawn as one mesh of quads facing the camera, sorted back to front each frame (drawParticles): puffs of noise that
   break up as they age, lit by the weather's sun and sky, fading into the ground under them instead of being cut by
   it, each with its own colour (the ground its wheel was on).
   ===================================================================== */
const MAXP = 8000, P_DUST = 0, P_CLOD = 1, P_SMOKE = 2, P_SPRAY = 3;
const pPos = new Float32Array(MAXP * 3), pVel = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3);
const pAge = new Float32Array(MAXP), pLife = new Float32Array(MAXP), pSize = new Float32Array(MAXP), pBase = new Float32Array(MAXP);
const pAlpha = new Float32Array(MAXP), pA0 = new Float32Array(MAXP), pRot = new Float32Array(MAXP), pSpin = new Float32Array(MAXP);
const pGnd = new Float32Array(MAXP), pSeed = new Float32Array(MAXP), pKind = new Uint8Array(MAXP), pAux = new Uint8Array(MAXP);
let pNext = 0, pLive = 0, pTick = 0;
// what is sent to the GPU: the live ones, in drawing order
const pIA = new Float32Array(MAXP * 4), pIB = new Float32Array(MAXP * 4), pIC = new Float32Array(MAXP * 4), pID = new Float32Array(MAXP * 4);
const pGeo = new THREE.InstancedBufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
pGeo.setIndex([0, 1, 2, 0, 2, 3]);
for (const [name, arr] of [['iA', pIA], ['iB', pIB], ['iC', pIC], ['iD', pID]]) pGeo.setAttribute(name, new THREE.InstancedBufferAttribute(arr, 4).setUsage(THREE.DynamicDrawUsage));
pGeo.instanceCount = 0;
// the puffs' texture: two layers of cloudy noise that tile (r: the billows, g: finer), made once
const pNoise = (() => {
  const S = 128, d = new Uint8Array(S * S * 4);
  let seed = 367; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const layer = (cells) => { const g = Float32Array.from({ length: cells * cells }, rnd); return (u, v) => {
    const x = u * cells, y = v * cells, i = Math.floor(x), j = Math.floor(y), fx = smooth(x - i), fy = smooth(y - j), a = (i % cells) + (j % cells) * cells, b = ((i + 1) % cells) + (j % cells) * cells, c = (i % cells) + ((j + 1) % cells) * cells, e = ((i + 1) % cells) + ((j + 1) % cells) * cells;
    return lerp(lerp(g[a], g[b], fx), lerp(g[c], g[e], fx), fy); }; };
  const L = [4, 8, 16, 32, 64].map(layer);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, o = (y * S + x) * 4;
    const a = L[0](u, v) * 0.5 + L[1](u, v) * 0.27 + L[2](u, v) * 0.14 + L[3](u, v) * 0.09, b = L[2](u, v) * 0.5 + L[3](u, v) * 0.3 + L[4](u, v) * 0.2;
    d[o] = Math.round(255 * clamp((a - 0.2) / 0.6, 0, 1)); d[o + 1] = Math.round(255 * clamp((b - 0.2) / 0.6, 0, 1)); d[o + 2] = 0; d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
})();
const pMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { noiseT: { value: pNoise }, sunDir: { value: SUN_DIR }, sunL: { value: new THREE.Color() }, skyL: { value: new THREE.Color() }, gndL: { value: new THREE.Color() },
    fogCol: { value: HAZE }, fogNear: { value: 70 }, fogFar: { value: 280 } },
  // iA: where, half its size · iB: its velocity, its turn · iC: colour, alpha · iD: the ground's height under it, its own number, how far gone (0-1), its kind
  vertexShader: `attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec4 iD;
    varying vec2 vC; varying vec2 vAx; varying vec4 vCol; varying vec4 vP; varying vec3 vV;
    void main(){
      vec4 mv = viewMatrix * vec4(iA.xyz, 1.);
      vec2 ax = vec2(cos(iB.w), sin(iB.w)); float sx = iA.w, sy = iA.w;
      if (iD.w > 0.5 && iD.w < 1.5) {                       // thrown: a streak along its flight, as a camera's shutter leaves
        vec2 vv = (mat3(viewMatrix) * iB.xyz).xy; float l = length(vv);
        if (l > 0.01) { ax = vv / l; sx += min(l * 0.006, 0.07); }
      }
      vec2 off = ax * position.x * sx + vec2(-ax.y, ax.x) * position.y * sy;
      mv.xy += off;
      vC = position.xy; vAx = ax; vCol = iC; vV = mv.xyz;
      float h = iA.y + viewMatrix[1][0] * off.x + viewMatrix[1][1] * off.y - iD.x;      // this corner above the ground
      vP = vec4(h / max(iA.w * 0.35, 0.04), iD.y, iD.z, iD.w);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `uniform sampler2D noiseT; uniform vec3 sunDir; uniform vec3 sunL; uniform vec3 skyL; uniform vec3 gndL; uniform vec3 fogCol; uniform float fogNear; uniform float fogFar;
    varying vec2 vC; varying vec2 vAx; varying vec4 vCol; varying vec4 vP; varying vec3 vV;
    void main(){
      float r2 = dot(vC, vC); if (r2 > 1.) discard;
      float a, soft = 1., puff = 0.;
      vec2 nxy = vC;
      if (vP.w > 0.5 && vP.w < 1.5) a = smoothstep(1., 0.25, r2);            // a grain, a clod: solid
      else {
        vec2 uv = vC * (0.17 + 0.07 * fract(vP.y * 7.31)) + vec2(vP.y, fract(vP.y * 3.77));
        vec4 n = texture2D(noiseT, uv);
        float d = (1. - r2) * (1. - r2), dens = d * (0.22 + 1.55 * (n.r * 0.7 + n.g * 0.3));
        float e = 0.03 + vP.z * vP.z * 0.5;                                   // older: only its thicker parts are left
        a = smoothstep(e, e + 0.3, dens);
        nxy += (vec2(n.r, n.g) - 0.5) * 1.1;                                  // the billows catch the light
        soft = clamp(vP.x, 0., 1.) * smoothstep(0.25, 1.6, -vV.z);            // into the ground, and away right at the lens
        puff = 1.;
      }
      vec2 n2 = (vAx * nxy.x + vec2(-vAx.y, vAx.x) * nxy.y) * 0.8;
      vec3 N = vec3(n2, sqrt(max(1. - dot(n2, n2), 0.05)));
      vec3 sv = (viewMatrix * vec4(sunDir, 0.)).xyz;
      float up = dot(viewMatrix[1].xyz, N), sd = dot(N, sv), lit = max(sd * 0.5 + 0.5, 0.);
      lit = mix(lit * lit, 0.6 + 0.4 * sd, puff);                             // a cloud lets the light through: its far side is not dark
      vec3 light = mix(gndL, skyL, up * 0.5 + 0.5) + sunL * lit;
      light += sunL * pow(max(dot(normalize(vV), sv), 0.), 4.) * 0.5 * (1. - 0.6 * a) * puff;   // and glows where it is thin, seen against the sun
      vec3 col = vCol.rgb * light;
      col = mix(col, fogCol, clamp((-vV.z - fogNear) / (fogFar - fogNear), 0., 1.));
      gl_FragColor = vec4(col, a * vCol.a * soft);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
const points = new THREE.Mesh(pGeo, pMat);
points.frustumCulled = false; points.renderOrder = 3; points.visible = false;
scene.add(points);

function emit(kind, x, y, z, vx, vy, vz, life, size, alpha, r, g, b, aux = 0) {
  const i = pNext; pNext = (pNext + 1) % MAXP;
  if (pLife[i] <= 0) pLive++;
  const o = i * 3;
  pPos[o] = x; pPos[o + 1] = y; pPos[o + 2] = z; pVel[o] = vx; pVel[o + 1] = vy; pVel[o + 2] = vz; pCol[o] = r; pCol[o + 1] = g; pCol[o + 2] = b;
  pAge[i] = 0; pLife[i] = life; pBase[i] = size; pSize[i] = size; pA0[i] = alpha; pAlpha[i] = 0; pKind[i] = kind; pAux[i] = aux;
  pRot[i] = Math.random() * 6.283; pSpin[i] = (Math.random() - 0.5) * (kind === P_CLOD ? 0 : 1.1); pSeed[i] = Math.random(); pGnd[i] = y - 0.12;
}
const wind = new THREE.Vector3(1.4, 0, 0.5);
const fxGround = (x, z, y) => BRIDGES.length ? surfaceAt(x, z, y + 0.5) : heightAt(x, z);
function updateParticles(dt) {
  if (!pLive || !(dt > 0)) return;
  pTick++;
  const kd = Math.exp(-1.8 * dt), ks = Math.exp(-1.5 * dt), kc = Math.exp(-0.7 * dt), kp = Math.exp(-2.6 * dt);
  for (let i = 0; i < MAXP; i++) {
    if (pLife[i] <= 0) continue;
    const age = pAge[i] += dt, t = age / pLife[i], o = i * 3, kind = pKind[i];
    if (t >= 1) { pLife[i] = 0; pAlpha[i] = 0; pLive--; continue; }
    if (kind === P_CLOD) {                                  // a flight: gravity, a little air
      pVel[o + 1] -= G * dt; pVel[o] *= kc; pVel[o + 2] *= kc;
      pAlpha[i] = pA0[i] * (1 - t * t);
      pPos[o] += pVel[o] * dt; pPos[o + 1] += pVel[o + 1] * dt; pPos[o + 2] += pVel[o + 2] * dt;
      if (pVel[o + 1] < 0) {
        const g = fxGround(pPos[o], pPos[o + 2], pPos[o + 1]);
        if (pPos[o + 1] < g) {
          if (pAux[i] > 0 && pVel[o + 1] < -2.5) {          // a clod of earth: one more hop, slower
            pAux[i]--; pPos[o + 1] = g + 0.01; pVel[o + 1] *= -0.26; pVel[o] *= 0.5; pVel[o + 2] *= 0.5;
          } else {
            pLife[i] = 0; pAlpha[i] = 0; pLive--;
            if (Math.random() < 0.22) emit(P_DUST, pPos[o], g + 0.1, pPos[o + 2], pVel[o] * 0.15, 0.3, pVel[o + 2] * 0.15, 0.9 + Math.random() * 0.8, 0.14 + pBase[i] * 2, 0.2,
              Math.min(1, pCol[o] * 1.25), Math.min(1, pCol[o + 1] * 1.25), Math.min(1, pCol[o + 2] * 1.25));
          }
        }
      }
      continue;
    }
    if (kind === P_DUST) {                                  // left in the air: slowed to the wind, a slight lift, spreading
      pVel[o] = wind.x + (pVel[o] - wind.x) * kd; pVel[o + 1] = 0.25 + (pVel[o + 1] - 0.25) * kd; pVel[o + 2] = wind.z + (pVel[o + 2] - wind.z) * kd;
      pSize[i] = pBase[i] * (1 + 2.6 * t);
      pAlpha[i] = pA0[i] * Math.min(1, age / 0.12) * (1 - t) * (1 - t * 0.5);
    } else if (kind === P_SMOKE) {                          // hot: it rises while it cools, and spreads as smoke does (with the root of its age)
      const lift = 0.3 + 1.5 * (1 - t) * (1 - t);
      pVel[o] = wind.x * 0.8 + (pVel[o] - wind.x * 0.8) * ks; pVel[o + 1] = lift + (pVel[o + 1] - lift) * ks; pVel[o + 2] = wind.z * 0.8 + (pVel[o + 2] - wind.z * 0.8) * ks;
      pSize[i] = pBase[i] + (0.55 + 0.4 * pSeed[i]) * Math.sqrt(age);
      pAlpha[i] = pA0[i] * Math.min(1, age / 0.07) * Math.pow(pBase[i] / pSize[i], 0.8) * (1 - t) * (1 - t);
    } else {                                                // spray: thrown, but light: the air stops it and it sinks back
      pVel[o + 1] -= G * 0.55 * dt; pVel[o] *= kp; pVel[o + 1] *= kp; pVel[o + 2] *= kp;
      pSize[i] = pBase[i] * (1 + 2.4 * t);
      pAlpha[i] = pA0[i] * Math.min(1, age / 0.06) * (1 - t) * (1 - t);
    }
    pRot[i] += pSpin[i] * dt;
    pPos[o] += pVel[o] * dt; pPos[o + 1] += pVel[o + 1] * dt; pPos[o + 2] += pVel[o + 2] * dt;
    if (((i + pTick) & 3) === 0) pGnd[i] = fxGround(pPos[o], pPos[o + 2], pPos[o + 1]);
    const low = pGnd[i] + pSize[i] * 0.35;                  // it lies on the ground, it doesn't go into it
    if (pPos[o + 1] < low) { pPos[o + 1] = low; if (pVel[o + 1] < 0) pVel[o + 1] = 0; }
  }
}
// a frame's picture of them: the live ones from the farthest to the nearest (in 512 steps of depth), and the light they are in
const pIdx = new Uint16Array(MAXP), pBkt = new Uint16Array(MAXP), pOrd = new Uint16Array(MAXP), pCnt = new Int32Array(513), pDir = new THREE.Vector3();
function drawParticles() {
  if (!pLive) { if (points.visible) { points.visible = false; pGeo.instanceCount = 0; } return; }
  const U = pMat.uniforms, c = camera.position, d = pDir.set(0, 0, -1).applyQuaternion(camera.quaternion);
  U.sunL.value.copy(sun.color).multiplyScalar(sun.intensity / Math.PI); U.skyL.value.copy(hemi.color).multiplyScalar(hemi.intensity / Math.PI); U.gndL.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity / Math.PI);
  U.fogNear.value = scene.fog.near; U.fogFar.value = scene.fog.far;
  let n = 0, lo = Infinity, hi = -Infinity;
  for (let i = 0; i < MAXP; i++) {
    if (pLife[i] <= 0 || pAlpha[i] < 0.004) continue;
    const o = i * 3, z = (pPos[o] - c.x) * d.x + (pPos[o + 1] - c.y) * d.y + (pPos[o + 2] - c.z) * d.z;
    if (z < -pSize[i]) continue;                            // behind the camera
    pIdx[n] = i; pIA[n] = z; n++; if (z < lo) lo = z; if (z > hi) hi = z;   // (pIA: the depths for a moment, written over below)
  }
  const k = 511.99 / Math.max(hi - lo, 1e-3);
  pCnt.fill(0);
  for (let j = 0; j < n; j++) { const b = ((hi - pIA[j]) * k) | 0; pBkt[j] = b; pCnt[b + 1]++; }
  for (let b = 0; b < 512; b++) pCnt[b + 1] += pCnt[b];
  for (let j = 0; j < n; j++) pOrd[pCnt[pBkt[j]]++] = pIdx[j];
  for (let j = 0; j < n; j++) {
    const i = pOrd[j], o = i * 3, q = j * 4;
    pIA[q] = pPos[o]; pIA[q + 1] = pPos[o + 1]; pIA[q + 2] = pPos[o + 2]; pIA[q + 3] = pSize[i];
    pIB[q] = pVel[o]; pIB[q + 1] = pVel[o + 1]; pIB[q + 2] = pVel[o + 2]; pIB[q + 3] = pRot[i];
    pIC[q] = pCol[o]; pIC[q + 1] = pCol[o + 1]; pIC[q + 2] = pCol[o + 2]; pIC[q + 3] = pAlpha[i];
    pID[q] = pGnd[i]; pID[q + 1] = pSeed[i]; pID[q + 2] = pAge[i] / pLife[i]; pID[q + 3] = pKind[i];
  }
  for (const name of ['iA', 'iB', 'iC', 'iD']) { const A = pGeo.attributes[name]; A.clearUpdateRanges(); A.addUpdateRange(0, n * 4); A.needsUpdate = true; }
  pGeo.instanceCount = n; points.visible = n > 0;
}
function clearParticles() { pLife.fill(0); pAlpha.fill(0); pLive = 0; }
//@@ wheels
/* What a wheel raises (#367), ours and every other car's: wheelFx, from FX (filled in by whoever has the wheel):
   where it touches (x, y, z), the tire's heading (fx, fz), its speed over the ground (vx, vy, vz), its tread's (wr: the
   wheel's turning × its radius), its load (N; rest: when the car stands), the ground under it (surf; hard: asphalt or a
   deck; loose: 1 when unpacked), the wheel's radius R, k (how much of it: less for the cars far away) and slide (the
   tire's sliding speed when the caller knows it better: another player's skid marks; -1: from the speeds).
   On hard ground a sliding tire heats (in a third of a second) and smokes, more the faster it slides and the more it
   carries; on loose ground it raises dust by its speed and its slip, and throws the ground the way its tread moves over
   it: back and up off a spinning wheel (from 11° to 57° up, at up to 0.6 of the tread's speed, on top of the car's
   own), ahead of a locked one, to the side from a slide. Sand flies as grains in a sheet, earth as clods that hop once. */
const FX = { x: 0, y: 0, z: 0, fx: 0, fz: 1, vx: 0, vy: 0, vz: 0, wr: 0, load: 0, rest: 4000, surf: null, hard: false, deck: false, loose: 1, R: 0.33, k: 1, slide: -1 };
const FX_FAR2 = 170 * 170, fxStates = new WeakMap(), fxT = [0, 0, 0], fxV = new THREE.Vector3(), fxF = new THREE.Vector3();
const fxSt = W => fxStates.get(W) || (fxStates.set(W, { d: 0, c: 0, s: 0, p: 0, heat: 0 }), fxStates.get(W));   // a wheel's own: what it owes of each kind, its tread's heat
const fxR = () => Math.random() - 0.5;
function wheelFx(st, dt) {
  const F = FX, SF = F.surf || SURF, k = F.k, R = F.R;
  const vLong = F.vx * F.fx + F.vz * F.fz, lx = F.vx - vLong * F.fx, lz = F.vz - vLong * F.fz, vLat = Math.hypot(lx, lz);
  const over = F.wr - vLong, slipSpeed = Math.abs(over) + 0.6 * vLat, sp = Math.hypot(F.vx, F.vz), sg = Math.sign(F.wr);
  const spin = Math.max(0, over * sg), bx = -sg * F.fx, bz = -sg * F.fz;         // the tread faster than the ground, and the way it throws
  const slide = F.slide >= 0 ? F.slide : Math.max(0, Math.hypot(over, vLat) - 1 - 0.1 * Math.abs(vLong));
  // ---- smoke: the tread's heat follows how hard it rubs
  const q = F.hard ? clamp((slide - 1) / 7, 0, 1) * clamp(F.load / F.rest, 0.3, 1.3) : 0, h = st.heat += (q - st.heat) * Math.min(1, dt / (q > st.heat ? 0.3 : 0.8));
  if (h > 0.03) {
    st.s = Math.min(st.s + 55 * h * (0.25 + 0.75 * Math.min(q, 1)) * k * dt, 8);
    while (st.s >= 1) {
      st.s--;
      const up = spin > 3 && Math.random() < 0.4 ? Math.random() : 0, thr = Math.min(spin, 14) * 0.22, c = 0.84 + 0.12 * Math.random();
      emit(P_SMOKE, F.x + fxR() * 0.25 + bx * R * up * 0.9, F.y + 0.1 + Math.random() * 0.1 + R * up * 1.1, F.z + fxR() * 0.25 + bz * R * up * 0.9,
        F.vx * 0.25 + bx * thr + fxR() * 1.6, 0.4 + Math.random() + thr * 0.25, F.vz * 0.25 + bz * thr + fxR() * 1.6,
        1.3 + 2.3 * h + Math.random() * 1.4, 0.22 + 0.12 * Math.random() + 0.08 * h, 0.42 + 0.36 * h, c * 0.95, c * 0.97, c);
    }
  }
  if (F.deck) return;
  // ---- dust: by the speed and the slip, less on packed ground
  const D = SF.dust, wk = F.load / 2000 * F.loose * k;
  st.d = Math.min(st.d + Math.min((slipSpeed * 14 + sp * 1.4) * wk * SF.dustK * 0.55, 150) * dt, 8);
  while (st.d >= 1) {
    st.d--;
    const c = 0.9 + 0.2 * Math.random(), ov = clamp(over, -20, 20) * 0.25;
    emit(P_DUST, F.x + fxR() * 0.4, F.y + 0.12, F.z + fxR() * 0.4, F.vx * 0.35 - F.fx * ov + lx * 0.2 + fxR(), 0.5 + Math.random() * 1.2, F.vz * 0.35 - F.fz * ov + lz * 0.2 + fxR(),
      1.7 + Math.random() * 1.9, 0.26 + Math.random() * 0.24, 0.34, D[0] * c, D[1] * c, D[2] * c);
  }
  if (F.hard || !SF.roostK || slipSpeed <= 1.2) { st.c = st.p = 0; return; }
  // ---- thrown ground: off the tread that spins, or pushed by the tire that slides
  const rate = Math.min((slipSpeed - 1.2) * 22 * F.loose * k * Math.min(1, F.load / 600) * SF.roostK, 260) * dt, clods = SF.coh > 3000;   // (cohesive ground comes off in clods)
  st.c = Math.min(st.c + rate * (clods ? 1.7 : 1), 12); st.p = Math.min(st.p + rate * (clods ? 0.35 : 0.3), 6);
  const under = spin > 0 ? 0 : vLong - F.wr, px = F.fx * under + lx, pz = F.fz * under + lz, pm = Math.hypot(px, pz), C0 = SF.color;
  const fling = () => {
    if (Math.random() * (spin + pm * 0.6) < spin) {
      const el = 0.2 + 0.8 * Math.random() ** 2, s = Math.min(Math.abs(F.wr), 22) * (0.28 + 0.34 * Math.random()), ce = Math.cos(el) * s, j = fxR() * 0.3 * s;
      fxT[0] = F.vx + bx * ce - bz * j; fxT[1] = Math.max(F.vy, 0) + Math.sin(el) * s; fxT[2] = F.vz + bz * ce + bx * j; return true;
    }
    const e = 0.45 + 0.45 * Math.random(), j = fxR() * 0.3;
    fxT[0] = px * e - pz * j; fxT[1] = pm * (0.1 + 0.3 * Math.random()); fxT[2] = pz * e + px * j; return false;
  };
  while (st.c >= 1) {
    st.c--;
    const off = fling() ? R * 0.4 : 0, r = Math.random(), c = clods ? 0.6 + 0.3 * Math.random() : 0.7 + 0.2 * Math.random();
    emit(P_CLOD, F.x + fxR() * 0.3 + bx * off, F.y + 0.08 + Math.random() * 0.1, F.z + fxR() * 0.3 + bz * off, fxT[0], fxT[1], fxT[2],
      2.4, clods ? 0.014 + 0.042 * r * r * r : 0.008 + 0.016 * r * r, clods ? 0.95 : 0.8, C0[0] * c, C0[1] * c, C0[2] * c, clods ? 1 : 0);
  }
  while (st.p >= 1) {
    st.p--;
    fling(); const e = 0.55 + 0.3 * Math.random(), c = 0.9 + 0.15 * Math.random();
    emit(P_SPRAY, F.x + fxR() * 0.3, F.y + 0.15, F.z + fxR() * 0.3, fxT[0] * e, fxT[1] * e, fxT[2] * e,
      0.7 + 0.6 * Math.random(), 0.15 + 0.15 * Math.random(), clods ? 0.3 : 0.42, lerp(D[0], C0[0], 0.3) * c, lerp(D[1], C0[1], 0.3) * c, lerp(D[2], C0[2], 0.3) * c);
  }
}
// a whole car's wheels, as the physics left them (ours; the autopilot's rival, kept aside in its own state)
function emitFromWheels(dt, c = car) {
  const F = FX; F.k = 1; F.slide = -1; F.R = c.R; F.rest = c.mass * G / (c.wheels.length || 4);
  for (const W of c.wheels) {
    const st = fxSt(W);
    if (!W.contact) { st.heat *= Math.exp(-dt / 0.8); continue; }
    const P = W.P, fl = Math.hypot(W.fwd.x, W.fwd.z) || 1;
    fxV.subVectors(P, c.pos); fxF.crossVectors(c.w, fxV).add(c.vel);          // the wheel's own speed: the car's, and its turning's
    F.x = P.x; F.y = P.y; F.z = P.z; F.fx = W.fwd.x / fl; F.fz = W.fwd.z / fl; F.vx = fxF.x; F.vy = fxF.y; F.vz = fxF.z;
    F.wr = W.omega * c.R; F.load = W.load; F.surf = W.surf; F.deck = !!W.deck; F.hard = F.deck || !!W.surf?.rigid; F.loose = 1 - 0.6 * (W.cUnder || 0);
    wheelFx(st, dt);
  }
}
// the cars the physics doesn't drive wheel by wheel: the bots, from their speed along their line and their slide when
// knocked (their wheels roll); and the rival
function emitOthers(dt) {
  const R = AI.rv; if (AI.race && R && R.on && !R.in && R.mode === 'car') emitFromWheels(dt, R.c);
  const F = FX;
  for (const b of BOTS.list) {
    const V = b.V; if (!V?.wheels || camera.position.distanceToSquared(b.pos) > FX_FAR2) continue;
    const tRest = b.tRest ?? V.REST, lv = b.lv || 0;
    F.vx = b.fx * b.v - b.fz * lv; F.vy = 0; F.vz = b.fz * b.v + b.fx * lv; F.fx = b.hx; F.fz = b.hz; F.wr = F.vx * F.fx + F.vz * F.fz;
    F.k = 0.7; F.slide = -1; F.R = V.R; F.rest = F.load = V.mass * G / 4;
    for (const W of V.wheels) {
      fxV.set(W.hp.x, W.hp.y - tRest, W.hp.z).applyQuaternion(b.q).add(b.pos);
      F.y = surfaceAt(fxV.x, fxV.z, fxV.y); F.deck = surfDeck; F.x = fxV.x; F.z = fxV.z;
      const kc = cellIndex(fxV.x, fxV.z); F.surf = F.deck ? SURFACES.asphalt : surfAtCell(kc); F.hard = F.deck || !!F.surf.rigid; F.loose = F.deck ? 0.4 : 1 - 0.6 * C[kc];
      wheelFx(fxSt(W), dt);
    }
  }
}
// in a replay: the wheels as the tape has them (where they touch from the car's pose, their turning from the tape's spin)
function replayFx(dt, A, C) {
  if (!(dt > 0)) return;
  const R = car.R, q = car.q, span = C.t - A.t;
  car.w.set(0, 0, 0);                                                           // (not on the tape; stopReplay puts ours back)
  car.wheels.forEach((W, i) => {
    const a = A.w[i], c = C.w[i] || a; if (!a || !W.contact) return;
    fxV.copy(W.hp).applyQuaternion(q).add(car.pos).addScaledVector(down, W.t); const yHub = fxV.y; fxV.addScaledVector(down, R);
    W.P.set(fxV.x, Math.min(surfaceAt(fxV.x, fxV.z, yHub), yHub), fxV.z);
    const ang = (W.front ? car.steer : 0) + (W.toe || 0); W.fwd.set(Math.sin(ang), 0, Math.cos(ang)).applyQuaternion(q);
    W.omega = span > 1e-4 ? (c[1] - a[1]) / span : 0; W.load = a[10] ?? car.mass * G / 4; W.cUnder = a[11] ?? 0;
  });
  emitFromWheels(dt);
}
