/* pq.js - extract Power Query (M) code from an .xlsx: finds the DataMashup part, unzips it, returns queries with their steps */
(function (root) {
  async function inflate(u8) {
    if (typeof DecompressionStream !== 'undefined') { const ds = new DecompressionStream('deflate-raw'); const w = ds.writable.getWriter(); w.write(u8); w.close(); return new Uint8Array(await new Response(ds.readable).arrayBuffer()); }
    return new Uint8Array(require('zlib').inflateRawSync(Buffer.from(u8)));
  }
  function zipIndex(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let e = u8.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('not a zip');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const out = {};
    for (let i = 0; i < n; i++) {
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)); out[name] = { method, csize, off }; p += 46 + nl + xl + cl;
    }
    return { dv, out };
  }
  async function entry(u8, idx, name) {
    const e = idx.out[name]; if (!e) return null; const dv = idx.dv; const nl = dv.getUint16(e.off + 26, true), xl = dv.getUint16(e.off + 28, true);
    const data = u8.subarray(e.off + 30 + nl + xl, e.off + 30 + nl + xl + e.csize); return e.method === 0 ? data : inflate(data);
  }
  async function extractM(buf) {
    const u8 = new Uint8Array(buf); const idx = zipIndex(u8);
    for (const name of Object.keys(idx.out)) {
      if (!/^customXml\/item\d+\.xml$/.test(name)) continue; const d = await entry(u8, idx, name); if (!d || d.length < 100) continue;
      const le = d[0] === 0xff && d[1] === 0xfe; const txt = new TextDecoder(le ? 'utf-16le' : 'utf-8').decode(d);
      const m = txt.match(/<DataMashup[^>]*>([^<]+)<\/DataMashup>/); if (!m) continue;
      const bin = Uint8Array.from(atob(m[1].trim()), c => c.charCodeAt(0)); const dv = new DataView(bin.buffer);
      const plen = dv.getUint32(4, true); const pk = bin.subarray(8, 8 + plen); const pi = zipIndex(pk);
      const f = await entry(pk, pi, 'Formulas/Section1.m'); if (f) return new TextDecoder().decode(f).replace(/^\uFEFF/, '');
    }
    return null;
  }
  // split "shared Name = let ... in Last;" into queries and top-level steps
  function parseM(code) {
    const qs = []; const re = /shared\s+(#"[^"]+"|[A-Za-z_][\w]*)\s*=\s*/g; let m; const starts = [];
    while ((m = re.exec(code))) starts.push({ name: m[1].replace(/^#"|"$/g, ''), at: m.index, body: m.index + m[0].length });
    starts.forEach((s, i) => {
      const body = code.slice(s.body, i + 1 < starts.length ? starts[i + 1].at : code.length).trim().replace(/;\s*$/, ''); const steps = [];
      const lm = body.match(/^let\b([\s\S]*)\bin\b\s*([\s\S]*)$/);
      if (lm) {
        // split on top-level commas followed by a step name
        let depth = 0, inStr = false, cur = '', parts = []; const t = lm[1];
        for (let k = 0; k < t.length; k++) { const c = t[k]; if (c === '"') inStr = !inStr; if (!inStr) { if ('([{'.includes(c)) depth++; if (')]}'.includes(c)) depth--; if (c === ',' && depth === 0) { parts.push(cur); cur = ''; continue; } } cur += c; }
        if (cur.trim()) parts.push(cur);
        parts.forEach(p => { p = p.replace(/\/\/.*$/gm, '').trim(); const sm = p.match(/^(#"[^"]+"|[A-Za-z_]\w*)\s*=\s*([\s\S]*)$/); if (sm) steps.push({ name: sm[1].replace(/^#"|"$/g, ''), m: sm[2].trim().replace(/\n\s*/g, ' ') }); });
      }
      qs.push({ name: s.name, steps, raw: body });
    });
    return qs;
  }
  const api = { extractM, parseM }; if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PQ = api;
})(typeof window !== 'undefined' ? window : globalThis);
