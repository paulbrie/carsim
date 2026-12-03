// Networks trained on routes (#390): a network learns to drive a region's roads from A to B on random routes of one region
// and is examined on routes of another it has never seen. It runs on the simulator module (carsim.mjs, built from the
// engine as it is: lib/sim-module/serve.mjs), several sims at once in worker threads, each a region of its own.
//
//   node scripts/routes/train.mjs [--from net.json] [--inputs speed,line6,...] [--gens 20] [--pop 12] [--pieces 4]
//        [--half 600] [--region routes-train] [--exam-region routes-exam] [--exams 6] [--workers 8] [--sigma 0.03] [--lr 0.02]
//        [--seed 1] [--out net.json]
//
// - A try is a piece of a random route (two towns 2 to 6 km apart) through one of its turns: `half` m before it to `half`
//   m after (the route's start or end if nearer), driven by sim.routeRun: the stretch the network reads follows the route
//   through the junction, so it has to take the turn. Its score: the metres it got along the piece (all of them, and a
//   metre for every second it had left, when it got to B), less 10 m for every second off the roads and half the piece
//   for a wreck (with pieces of 700 m and 3 m a second saved, it learned to floor it: wrecked on 5 of 6 exam routes).
// - Each generation tries the same pieces (new ones every generation) with `pop` variations of the network (pairs, plus
//   and minus the same noise, each weight's noise in proportion to its size), and moves the network towards the better
//   ones by their ranks (evolution strategies, Adam's steps). The network it starts from: --from (a network's file, the
//   lab's or the module's), else the docs' own (agents.md: the line 15 m ahead, the pace notes) with the inputs asked
//   for, the new ones at nothing.
// - The exam: `exams` routes between towns of the other region (2 to 6 km apart, the same ones every time for the same
//   --exam-region), before the training and after it: how many it gets to B, and in what time. The file written (--out)
//   is the network ({ kind: 'carsim-autopilot', inputs, h, w, ... }) with that exam: the lab's Load and sim.autopilot take it.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const HERE = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(HERE), '../..');
const NET = { inputs: ['speed', 'line6', 'line15', 'line30', 'offset', 'yaw', 'pace'], h: 0, w: [0, -0.8, -2.2, 0, 0, 0, 0, -40, 0, 0, 0, 0, 0, 4, 0, 28] };

if (!isMainThread) {
  // ---- a worker: sims by region, tries on request ----
  const M = await import(workerData.module), sims = new Map();
  const simOf = async seed => { let s = sims.get(seed); if (!s) sims.set(seed, s = await M.createSim({ car: workerData.car, region: seed })); return s; };
  parentPort.on('message', async job => {
    const out = [];
    for (const t of job.tries) {
      const sim = await simOf(t.region);
      sim.route.drive(t.from, t.to);
      const r = sim.routeRun(t.net, { seconds: t.seconds });
      out.push({ arrived: r.arrived, time: r.time, seconds: r.seconds, length: r.length, left: r.left, why: r.why, offRoad: r.offRoad, speeding: r.speeding, km: r.km, replans: r.replans });
    }
    parentPort.postMessage({ id: job.id, out });
  });
} else {
  // ---- the trainer ----
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const gens = +arg('gens', 20), pop = Math.max(2, +arg('pop', 12) >> 1 << 1), pieces = +arg('pieces', 4), half = +arg('half', 600), exams = +arg('exams', 6);
  const region = arg('region', 'routes-train'), examRegion = arg('exam-region', 'routes-exam'), car = arg('car', 'rs6');
  const sigma = +arg('sigma', 0.03), lr = +arg('lr', 0.02), seed = arg('seed', '1'), out = arg('out', null);
  const nWork = Math.max(1, +arg('workers', Math.min(8, os.cpus().length - 2)));
  const t0 = Date.now(), say = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(5)} s]`, ...a);

  const { simModule } = await import(pathToFileURL(path.join(ROOT, 'lib/sim-module/serve.mjs')).href);
  const modFile = path.join(os.tmpdir(), `carsim-routes-${process.pid}.mjs`);
  fs.writeFileSync(modFile, simModule(ROOT).source);
  const M = await import(pathToFileURL(modFile).href);
  const plan = await M.createSim({ car, region }), planExam = await M.createSim({ car, region: examRegion });
  const rng = plan.raw.region.REG.mod.rng;

  // the network to start from, with the inputs asked for (the slots it had keep their weights)
  const inputsAll = plan.inputs;                                        // [{ id, names }] in the network's order
  const from = arg('from', null), base = from ? JSON.parse(fs.readFileSync(from, 'utf8')) : NET, b0 = base.network ?? base.autopilot?.training ?? base;
  if (b0.h) throw new Error('train: a network without a hidden layer (h 0) to start from, for now');
  const want = (arg('inputs', null)?.split(',') ?? [...b0.inputs, 'rays']).filter(id => inputsAll.some(q => q.id === id));
  const slots = ids => inputsAll.filter(q => ids.includes(q.id)).flatMap(q => q.names.map((_, k) => `${q.id}/${k}`));
  const oldS = slots(b0.inputs), newS = slots(want), I0 = oldS.length, I = newS.length, O = 2, bw = b0.best || b0.w;
  const w0 = new Float64Array(I * O + O);
  for (let k = 0; k < O; k++) { for (let i = 0; i < I; i++) { const j = oldS.indexOf(newS[i]); if (j >= 0) w0[k * I + i] = bw[k * I0 + j]; } w0[I * O + k] = bw[I0 * O + k]; }
  const inputs = inputsAll.filter(q => want.includes(q.id)).map(q => q.id);
  const net = w => ({ inputs, h: 0, w: Array.from(w) });
  say(`${I} inputs (${inputs.join(', ')}), ${w0.length} weights; ${nWork} workers; region ${region}, exam on ${examRegion}`);

  // a piece of a route around one of its turns: [from, to, length]
  const at = (R, ro, m) => { let c = 0; for (const g of ro.legs) { const F = R.fine(g.e), L = Math.abs(g.b - g.a) * F.ds; if (m <= c + L + 1e-6) { const i = g.a + Math.round((m - c) / F.ds) * g.dir; return R.pointKey({ e: g.e.id, s: i * F.ds }); } c += L; } const g = ro.legs.at(-1); return R.pointKey({ e: g.e.id, s: g.b * R.fine(g.e).ds }); };
  const piecesFor = (sim, key, n) => {
    const R = sim.raw.region.REG.R, r = rng(key), outp = [];
    for (let k = 0, guard = 0; outp.length < n && guard < 50; guard++) {
      const ro = R.randomRoute(r, 2000, 6000); if (!ro) continue;
      const T = R.routeTurns(ro).filter(t => t.turn !== 'arrive' && t.turn !== 'straight'), m = T.length ? T[Math.floor(r() * T.length)].at : ro.L * r();
      const a = Math.max(0, m - half), b = Math.min(ro.L, m + half); if (b - a < 500) continue;
      outp.push({ from: at(R, ro, a), to: at(R, ro, b), length: b - a }); k++;
    }
    return outp;
  };
  const examRoutes = (() => { const R = planExam.raw.region.REG.R, r = rng(`exam/${examRegion}`), o = []; while (o.length < exams) { const ro = R.randomRoute(r, 2000, 6000); if (ro) o.push({ from: R.pointKey(ro.A), to: R.pointKey(ro.B), length: ro.L }); } return o; })();

  // the workers
  const W = Array.from({ length: nWork }, () => new Worker(HERE, { workerData: { module: pathToFileURL(modFile).href, car } }));
  let jid = 0; const wait = new Map();
  for (const w of W) w.on('message', m => { wait.get(m.id)(m.out); wait.delete(m.id); });
  const runAll = async tries => {
    const per = Array.from({ length: nWork }, () => []); tries.forEach((t, i) => per[i % nWork].push([i, t]));
    const res = new Array(tries.length);
    await Promise.all(per.map((L, k) => L.length && new Promise(ok => { const id = ++jid; wait.set(id, o => { o.forEach((r, j) => { res[L[j][0]] = r; }); ok(); }); W[k].postMessage({ id, tries: L.map(x => x[1]) }); })));
    return res;
  };
  const score = (r, p) => {
    const got = r.arrived ? p.length + Math.max(0, p.seconds - r.time) : Math.max(0, p.length - (r.left ?? p.length));
    return got - 10 * r.offRoad - (r.why === 'wrecked' ? p.length / 2 : 0);
  };
  const exam = async w => {
    const res = await runAll(examRoutes.map(e => ({ region: examRegion, from: e.from, to: e.to, seconds: 60 + e.length / 8, net: net(w) })));
    const ok = res.filter(r => r.arrived);
    return { routes: res.length, arrived: ok.length, time: Math.round(ok.reduce((a, r) => a + r.time, 0) * 10) / 10, km: Math.round(examRoutes.filter((_, i) => res[i].arrived).reduce((a, e) => a + e.length, 0)) / 1000,
      offRoad: Math.round(res.reduce((a, r) => a + r.offRoad, 0) * 10) / 10, speeding: Math.round(res.reduce((a, r) => a + r.speeding, 0) * 10) / 10, each: res.map(r => ({ why: r.why, time: r.time, left: r.left })) };
  };
  const examLine = e => `${e.arrived}/${e.routes} routes to B (${e.km} km in ${e.time} s), ${e.offRoad} s off the roads, ${e.speeding} s over the limit`;

  const before = await exam(w0); say('exam before:', examLine(before));
  // evolution strategies: antithetic noise scaled by each weight's size, ranks, Adam
  const n = w0.length, scale = Float64Array.from(w0, v => Math.max(0.5, Math.abs(v))), w = Float64Array.from(w0), m1 = new Float64Array(n), m2 = new Float64Array(n);
  const noise = rng(`noise/${seed}`), gauss = () => { let u = 0, v = 0; while (!u) u = noise(); v = noise(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  let best = { fit: -Infinity, w: Float64Array.from(w), gen: -1 };
  for (let g = 0; g < gens; g++) {
    const P = piecesFor(plan, `pieces/${seed}/${g}`, pieces).map(p => ({ ...p, seconds: 15 + p.length / 6 }));
    const eps = Array.from({ length: pop / 2 }, () => Float64Array.from({ length: n }, gauss));
    const cand = [w, ...eps.flatMap(e => [Float64Array.from(w, (v, i) => v + sigma * scale[i] * e[i]), Float64Array.from(w, (v, i) => v - sigma * scale[i] * e[i])])];
    const res = await runAll(cand.flatMap(c => P.map(p => ({ region, from: p.from, to: p.to, seconds: p.seconds, net: net(c) }))));
    const fit = cand.map((_, c) => P.reduce((a, p, k) => a + score(res[c * P.length + k], p), 0) / P.length);
    const arrived = cand.map((_, c) => P.filter((_, k) => res[c * P.length + k].arrived).length);
    if (fit[0] > best.fit) best = { fit: fit[0], w: Float64Array.from(w), gen: g };
    // ranks of the pairs' scores, centred
    const order = fit.slice(1).map((f, i) => [f, i]).sort((a, b) => a[0] - b[0]), u = new Float64Array(pop);
    order.forEach(([, i], r) => { u[i] = r / (pop - 1) - 0.5; });
    const t = g + 1;
    for (let i = 0; i < n; i++) {
      let gr = 0; for (let k = 0; k < pop / 2; k++) gr += (u[2 * k] - u[2 * k + 1]) * eps[k][i];
      gr /= pop * sigma;                                                 // (in units of the weight's own scale)
      m1[i] = 0.9 * m1[i] + 0.1 * gr; m2[i] = 0.999 * m2[i] + 0.001 * gr * gr;
      w[i] += scale[i] * lr * (m1[i] / (1 - 0.9 ** t)) / (Math.sqrt(m2[i] / (1 - 0.999 ** t)) + 1e-8);
    }
    say(`gen ${g + 1}/${gens}: the network ${fit[0].toFixed(0)} (${arrived[0]}/${P.length} to B), the variations ${Math.min(...fit.slice(1)).toFixed(0)} to ${Math.max(...fit.slice(1)).toFixed(0)}`);
  }
  // the last network, examined on the routes it has never seen
  const after = await exam(w); say('exam after: ', examLine(after));
  const file = { kind: 'carsim-autopilot', name: `Routes ${region}`, vehicle: car, inputs, h: 0, w: Array.from(w), best: Array.from(w),
    routes: { trained: { region, generations: gens, pop, pieces, sigma, lr, seed }, exam: { region: examRegion, routes: examRoutes, before, after } } };
  if (out) { fs.writeFileSync(out, JSON.stringify(file, null, 1)); say('written', out); }
  for (const x of W) await x.terminate();
  plan.dispose(); planExam.dispose(); fs.rmSync(modFile, { force: true });
}
