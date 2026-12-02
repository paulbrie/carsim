// The importer's readers (#395), no dependencies: a GeoTIFF's floats (Copernicus DEM's tiles: tiled, DEFLATE, the
// floating-point predictor) and an OpenStreetMap .osm.pbf (its blobs, zlib, the protobuf of nodes and ways).
import { readFileSync, openSync, readSync, closeSync, fstatSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

// ---------- GeoTIFF ----------
/** A single-band float32 GeoTIFF: { w, h, lon0, lat0, dlon, dlat (degrees a pixel; lat0 the top edge), at(col, row) }. */
export function readTiff(path) {
  const b = readFileSync(path), le = b[0] === 0x49;
  const u16 = o => le ? b.readUInt16LE(o) : b.readUInt16BE(o), u32 = o => le ? b.readUInt32LE(o) : b.readUInt32BE(o);
  const f64 = o => le ? b.readDoubleLE(o) : b.readDoubleBE(o);
  const ifd = u32(4), n = u16(ifd), T = {};
  for (let i = 0; i < n; i++) {
    const o = ifd + 2 + i * 12, tag = u16(o), type = u16(o + 2), cnt = u32(o + 4);
    const size = { 3: 2, 4: 4, 12: 8, 16: 8 }[type] || 1, at = cnt * size > 4 ? u32(o + 8) : o + 8;
    T[tag] = Array.from({ length: cnt }, (_, k) => type === 3 ? u16(at + 2 * k) : type === 12 ? f64(at + 8 * k) : u32(at + 4 * k));
  }
  const w = T[256][0], h = T[257][0], tw = T[322][0], th = T[323][0], comp = T[259][0], pred = T[317]?.[0] ?? 1, bits = T[258][0];
  if (bits !== 32 || T[339]?.[0] !== 3) throw new Error(`${path}: not float32`);
  if (comp !== 8 && comp !== 32946) throw new Error(`${path}: compression ${comp}`);
  const offs = T[324], lens = T[325], across = Math.ceil(w / tw), px = new Float32Array(w * h);
  for (let t = 0; t < offs.length; t++) {
    const raw = inflateSync(b.subarray(offs[t], offs[t] + lens[t])), row = tw * 4, tx = (t % across) * tw, ty = Math.floor(t / across) * th;
    const out = Buffer.alloc(raw.length);
    for (let y = 0; y < th; y++) {
      const r = raw.subarray(y * row, (y + 1) * row);
      if (pred === 3) {                                                  // bytes differenced along the row, then by significance
        for (let i = 1; i < row; i++) r[i] = (r[i] + r[i - 1]) & 255;
        for (let i = 0; i < tw; i++) for (let k = 0; k < 4; k++) out[y * row + i * 4 + k] = r[k * tw + i];
      } else r.copy(out, y * row);
      for (let i = 0; i < tw; i++) {
        const X = tx + i, Y = ty + y; if (X >= w || Y >= h) continue;
        px[Y * w + X] = pred === 3 ? out.readFloatBE(y * row + i * 4) : le ? out.readFloatLE(y * row + i * 4) : out.readFloatBE(y * row + i * 4);
      }
    }
  }
  const scale = T[33550], tie = T[33922];                               // degrees a pixel; the tie point (pixel 0, 0 at lon, lat)
  return { w, h, lon0: tie[3], lat0: tie[4], dlon: scale[0], dlat: scale[1], px, at: (c, r) => px[r * w + c] };
}

// ---------- OSM PBF ----------
// protobuf: varints, length-delimited fields
function* fields(buf, a = 0, b = buf.length) {
  let p = a;
  while (p < b) {
    let key = 0, s = 0, c; do { c = buf[p++]; key += (c & 127) * 2 ** s; s += 7; } while (c & 128);
    const f = Math.floor(key / 8), t = key & 7;
    if (t === 0) { let v = 0; s = 0; do { c = buf[p++]; v += (c & 127) * 2 ** s; s += 7; } while (c & 128); yield [f, t, v]; }
    else if (t === 2) { let l = 0; s = 0; do { c = buf[p++]; l += (c & 127) * 2 ** s; s += 7; } while (c & 128); yield [f, t, p, p + l]; p += l; }
    else if (t === 5) { yield [f, t, buf.readUInt32LE(p)]; p += 4; }
    else if (t === 1) { yield [f, t, buf.readDoubleLE(p)]; p += 8; }
    else throw new Error('protobuf wire type ' + t);
  }
}
function packed(buf, a, b, out = []) {
  let p = a;
  while (p < b) { let v = 0, s = 0, c; do { c = buf[p++]; v += (c & 127) * 2 ** s; s += 7; } while (c & 128); out.push(v); }
  return out;
}
const zz = v => (v % 2 ? -(v + 1) / 2 : v / 2);                         // zigzag (sint64), exact below 2^53

/**
 * Every block of an .osm.pbf, in order: onBlock({ strings, nodes(cb(id, lat, lon, tags)), ways(cb(id, tags, refs)) }).
 * Tags as { key: value }; refs as node ids.
 */
export function readPbf(path, onBlock) {
  const fd = openSync(path, 'r'), size = fstatSync(fd).size, head = Buffer.alloc(4);
  let pos = 0;
  try {
    while (pos < size) {
      readSync(fd, head, 0, 4, pos); const hl = head.readUInt32BE(0); pos += 4;
      const hb = Buffer.alloc(hl); readSync(fd, hb, 0, hl, pos); pos += hl;
      let type = '', ds = 0;
      for (const [f, t, a, b] of fields(hb)) { if (f === 1 && t === 2) type = hb.toString('utf8', a, b); if (f === 3) ds = a; }
      const bb = Buffer.alloc(ds); readSync(fd, bb, 0, ds, pos); pos += ds;
      if (type !== 'OSMData') continue;
      let data = null;
      for (const [f, t, a, b] of fields(bb)) { if (f === 1) data = bb.subarray(a, b); if (f === 3) data = inflateSync(bb.subarray(a, b)); }
      if (data) onBlock(block(data));
    }
  } finally { closeSync(fd); }
}
function block(d) {
  let strings = [], gran = 100, latOff = 0, lonOff = 0; const groups = [];
  for (const [f, t, a, b] of fields(d)) {
    if (f === 1) for (const [g, , x, y] of fields(d, a, b)) { if (g === 1) strings.push(d.toString('utf8', x, y)); }
    else if (f === 2) groups.push([a, b]);
    else if (f === 17) gran = a; else if (f === 19) latOff = a; else if (f === 20) lonOff = a;
  }
  const deg = v => (1e-9 * (latOff + gran * v));
  return {
    strings,
    nodes(cb) {
      for (const [ga, gb] of groups) for (const [f, , a, b] of fields(d, ga, gb)) {
        if (f !== 2) continue;                                          // (dense nodes only: what extracts are made of)
        let ids, lats, lons, kv = [];
        for (const [g, , x, y] of fields(d, a, b)) { if (g === 1) ids = packed(d, x, y); else if (g === 8) lats = packed(d, x, y); else if (g === 9) lons = packed(d, x, y); else if (g === 10) kv = packed(d, x, y); }
        let id = 0, la = 0, lo = 0, k = 0;
        for (let i = 0; i < ids.length; i++) {
          id += zz(ids[i]); la += zz(lats[i]); lo += zz(lons[i]);
          let tags = null;
          if (kv.length) { while (kv[k] !== 0) { (tags ||= {})[strings[kv[k]]] = strings[kv[k + 1]]; k += 2; } k++; }
          cb(id, 1e-9 * (latOff + gran * la), 1e-9 * (lonOff + gran * lo), tags);
        }
      }
    },
    ways(cb) {
      for (const [ga, gb] of groups) for (const [f, , a, b] of fields(d, ga, gb)) {
        if (f !== 3) continue;
        let id = 0, keys = [], vals = [], refs = [];
        for (const [g, t, x, y] of fields(d, a, b)) { if (g === 1) id = x; else if (g === 2) keys = packed(d, x, y); else if (g === 3) vals = packed(d, x, y); else if (g === 8) refs = packed(d, x, y); }
        const tags = {}; keys.forEach((kk, i) => { tags[strings[kk]] = strings[vals[i]]; });
        let r = 0; cb(id, tags, refs.map(v => (r += zz(v))));
      }
    },
  };
}
