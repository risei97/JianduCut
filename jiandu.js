// JianduCut · 李晟 (risei97) · Non-commercial research only. Cite the source. See LICENSE.
'use strict';

const JianduCut = (() => {
  const version = '0.2.0-alpha';
  const url = 'https://github.com/risei97/JianduCut';
  const citation = '李晟 (risei97). JianduCut v' + version + '. ' + url;
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  const clamp = (x, min, max) => Math.max(min, Math.min(x, max));

  // All indices are one-based Unicode code points, including supplementary Han.
  // Keep the original text alongside the normalized sequence. A fracture is not a slot.
  function parse(input) {
    check(typeof input === 'string', 'text');
    const raw = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const chars = Array.from(raw);
    check(chars.length > 0 && chars.length <= 4096, 'length');
    const slots = [], parts = [], breaks = [];
    let start = 0;
    for (let i = 0; i <= chars.length; i++) {
      if (i < chars.length && !'\n|｜'.includes(chars[i])) continue;
      const row = chars.slice(start, i);
      const body = row.filter(c => !/[ \t　]/u.test(c)).join('');
      if (body) {
        check(body.replace(/〼/g, '').length, 'text');
        const segment = parts.length + 1;
        parts.push({ n: segment, start: start + 1, stop: i, body });
        let offset = 0, pos = 0;
        row.forEach((char, k) => {
          if (/[ \t　]/u.test(char)) return;
          offset++;
          const origin = start + k + 1;
          if (char === '〼') {
            breaks.push({ after: slots.length, origin, segment });
            return;
          }
          check(/^[\p{Unified_Ideograph}\uF900-\uFAFF\u{2F800}-\u{2FA1F}〇□]$/u.test(char),
                'symbol ' + origin + ' U+' + char.codePointAt(0).toString(16).toUpperCase());
          slots.push({ char, origin, segment, offset, pos: ++pos, index: slots.length + 1 });
        });
      } else {
        check((i === chars.length || chars[i] === '\n') &&
              (start === 0 || chars[start - 1] === '\n'), 'segment');
      }
      start = i + 1;
    }
    check(slots.length && slots.length <= 384 && parts.length <= 24, 'length');
    return { raw, parts, slots, breaks, seq: slots.map(s => s.char).join('') };
  }

  function validBox(q, width, height) {
    return Array.isArray(q) && q.length === 4 && q.every(Number.isInteger) &&
      0 <= q[0] && q[0] < q[2] && q[2] <= width &&
      0 <= q[1] && q[1] < q[3] && q[3] <= height;
  }

  function validate(reading, boxes, w, h) {
    check(boxes.length === reading.slots.length, 'length');
    const seen = new Set();
    for (let i = 0; i < boxes.length; i++) {
      const q = boxes[i];
      if (q === null) continue;
      check(reading.slots[i].char !== '□' && validBox(q, w, h), 'box');
      check(!seen.has(q.join(',')), 'duplicate');
      seen.add(q.join(','));
    }
  }

  // Local dark-pixel test. Sliding column sums keep the extra scratch space O(width).
  // This mask is for proposals and warnings only. Never use it to generate crops.
  function inkMask({ width: w, height: h, data }) {
    check(data.length === w * h * 4 && w > 0 && h > 0, 'size');
    const gray = new Uint8Array(w * h), bits = new Uint8Array(w * h);
    for (let i = 0, k = 0; i < gray.length; i++, k += 4) {
      gray[i] = (77 * data[k] + 150 * data[k + 1] + 29 * data[k + 2] + 128) >> 8;
    }
    const r = clamp(Math.round(w * 0.09), 5, 40);
    const sums = new Float64Array(w), squares = new Float64Array(w);
    function row(y, sign) {
      if (y < 0 || y >= h) return;
      for (let x = 0; x < w; x++) {
        const v = gray[y * w + x];
        sums[x] += sign * v;
        squares[x] += sign * v * v;
      }
    }
    for (let j = 0; j < r; j++) row(j, 1);
    for (let y = 0; y < h; y++) {
      row(y + r, 1);
      row(y - r - 1, -1);
      const rows = Math.min(h, y + r + 1) - Math.max(0, y - r);
      let sum = 0, sum2 = 0;
      for (let x = -r; x < w; x++) {
        if (x + r < w) { sum += sums[x + r]; sum2 += squares[x + r]; }
        if (x < 0) continue;
        if (x > r) { sum -= sums[x - r - 1]; sum2 -= squares[x - r - 1]; }
        const count = rows * (Math.min(w, x + r + 1) - Math.max(0, x - r));
        const mean = sum / count, k = y * w + x, v = gray[k];
        const variance = Math.max(0, sum2 / count - mean * mean);
        bits[k] = v < 194 && mean - v > Math.max(16, Math.sqrt(variance)) ? 1 : 0;
      }
    }
    return { w, h, bits, body: findBody(gray, w, h) };
  }

  // Printed plates often have a white surround, a stamp and a horizontal ruler.
  // Trim only when a long, contiguous body is visible. The reader can override it.
  function findBody(gray, w, h) {
    const full = [0, 0, w, h];
    let white = 0;
    const edge = Math.max(1, Math.floor(h * 0.04));
    for (let i = 0; i < w * edge; i++) if (gray[i] >= 236) white++;
    if (white < 0.82 * w * edge) return full;
    const runs = [];
    for (let y = 0; y < h; y++) {
      let n = 0;
      for (let x = 0; x < w; x++) if (gray[y * w + x] < 221) n++;
      if (n < Math.max(4, w * .056)) continue;
      const last = runs[runs.length - 1];
      if (!last || y - last[1] > h * .012) runs.push([y, y + 1]);
      else last[1] = y + 1;
    }
    runs.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
    if (!runs.length) return full;
    const [top, bottom] = runs[0], length = bottom - top;
    if (length < .38 * h || length < 48 ||
        (runs[1] && runs[1][1] - runs[1][0] > .4 * length)) return full;
    let left = w, right = 0;
    for (let x = 0; x < w; x++) {
      let n = 0;
      for (let y = top; y < bottom; y++) if (gray[y * w + x] < 221) n++;
      if (n >= .23 * length) { left = Math.min(left, x); right = x + 1; }
    }
    if (right - left < 12 || length < 1.4 * (right - left)) return full;
    return [left, top, right, bottom];
  }

  function darkCount({ bits, w }, [x, y, right, bottom], stop = Infinity) {
    let count = 0;
    for (let v = y; v < bottom; v++) {
      for (let u = x; u < right; u++) {
        count += bits[v * w + u];
        if (count >= stop) return count;
      }
    }
    return count;
  }

  function shared(a, b, mask) {
    if (!a || !b) return false;
    const q = [Math.max(a[0], b[0]), Math.max(a[1], b[1]),
               Math.min(a[2], b[2]), Math.min(a[3], b[3])];
    return validBox(q, mask.w, mask.h) && darkCount(mask, q, 1) > 0;
  }

  // Single-column baseline. Find low-ink seams near the expected slot boundaries.
  // Viterbi over at most 33 candidate seams per boundary. Empty bands stay empty.
  function seams(density, pitch, n) {
    const h = density.length;
    let prev = [{ y: 0, cost: 0 }];
    for (let i = 1; i <= n; i++) {
      const band = i === n ? 0 : Math.floor(pitch * 0.8);
      const center = Math.round(i * pitch);
      const step = Math.max(1, Math.ceil(band / 16)), choices = [];
      for (let delta = -Math.floor(band / step) * step; delta <= band; delta += step) {
        const y = center + delta;
        const cross = y === h ? 0 : density[y - 1] + density[y];
        let best = null;
        for (const last of prev) {
          const span = (y - last.y) / pitch;
          if (span < 0.32 || span > 1.7) continue;
          const cost = last.cost + 7 * cross + 0.24 * (delta / pitch) ** 2 + 0.45 * (span - 1) ** 2;
          if (!best || cost < best.cost) best = { y, cost, parent: last };
        }
        if (best) choices.push(best);
      }
      prev = choices;
    }
    const cuts = [];
    for (let last = prev[0]; last; last = last.parent) cuts.push(last.y);
    return cuts.reverse();
  }

  function propose(mask, reading, region = mask.body || [0, 0, mask.w, mask.h]) {
    check(validBox(region, mask.w, mask.h), 'box');
    const [left, above, right, below] = region;
    const w = right - left, h = below - above;
    const bits = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const start = (y + above) * mask.w + left;
      bits.set(mask.bits.subarray(start, start + w), y * w);
    }
    const n = reading.slots.length, pitch = h / n;
    check(reading.parts.length === 1, 'multiline');
    check(pitch >= 8 && w >= 8, 'small');
    const margin = Math.floor(w * (mask.body?.every((v, i) => region[i] === v) ? 0.1 : 0.025)), rows = new Float64Array(h);
    const minimum = Math.max(2, Math.round(w * 0.012));
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let x = margin; x < w - margin; x++) sum += bits[y * w + x];
      rows[y] = sum >= minimum ? sum / w : 0;
    }
    const cuts = seams(rows, pitch, n);
    check(cuts.length === n + 1, 'small');
    return reading.slots.map(({ char }, i) => {
      if (char === '□') return null;
      const top = cuts[i], bottom = cuts[i + 1];
      let x0 = w, y0 = h, x1 = 0, y1 = 0, count = 0;
      for (let y = top; y < bottom; y++) {
        if (!rows[y]) continue;
        for (let x = margin; x < w - margin; x++) {
          if (!bits[y * w + x]) continue;
          x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1);
          y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
          count++;
        }
      }
      if (count < Math.max(10, w * pitch * 0.002) || x1 - x0 < 2 || y1 - y0 < 2) return null;
      const pad = Math.max(2, Math.round(Math.min(pitch, w) * 0.044));
      return [left + Math.max(0, x0 - pad), above + Math.max(top, y0 - pad),
              left + Math.min(w, x1 + pad), above + Math.min(bottom, y1 + pad)];
    });
  }

  // Preserve separate warnings. A dark pixel may be wood grain, damage or writing.
  function concerns(reading, boxes, mask) {
    validate(reading, boxes, mask.w, mask.h);
    const notes = boxes.map(() => new Set());
    const cuts = new Set(reading.breaks.map(b => b.after));
    reading.slots.forEach(({ char, segment }, i) => {
      const q = boxes[i], before = boxes[i - 1];
      if (char === '□') { notes[i].add('unknown'); return; }
      if (cuts.has(i) || cuts.has(i + 1)) notes[i].add('fracture');
      if (!q) {
        notes[i].add('missing');
        for (const j of [i - 1, i + 1]) {
          const s = reading.slots[j];
          if (!s || s.segment !== segment) continue;
          if (s.char === char && boxes[j]) notes[i].add('repeat');
          if (!boxes[j] && s.char !== '□' && !cuts.has(Math.max(i, j))) notes[i].add('run');
        }
        return;
      }
      if (darkCount(mask, q, 10) < 10) notes[i].add('faint');
      const [x, y, r, b] = q;
      if ([[x, y, r, y + 1], [x, b - 1, r, b], [x, y, x + 1, b], [r - 1, y, r, b]]
          .some(side => darkCount(mask, side, 2) >= 2)) notes[i].add('edge');
      if (before && reading.slots[i - 1].segment === segment && before[1] + before[3] >= y + b) {
        notes[i].add('order');
        notes[i - 1].add('order');
      }
      for (let j = 0; j < i; j++) {
        if (shared(q, boxes[j], mask)) {
          notes[i].add('shared'); notes[j].add('shared');
        }
      }
    });
    return notes.map(note => Array.from(note));
  }

  return { version, url, citation, check, clamp, parse, validBox, validate, inkMask,
           darkCount, shared, propose, concerns };
})();
if (typeof module !== 'undefined') module.exports = JianduCut;
