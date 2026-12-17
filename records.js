// JianduCut · 李晟 (risei97) · Non-commercial research only. Cite the source. See LICENSE.
'use strict';

const Records = (() => {
  const J = typeof module !== 'undefined' ? require('./jiandu.js') : JianduCut;
  const { check } = J;
  const sources = {
    ihp: '中央研究院歷史語言研究所、數位文化中心，簡牘字典—史語所藏居延漢簡資料庫 ' +
      'https://wcd-ihp.ascdc.sinica.edu.tw/woodslip/ · https://wcd-ihp.ascdc.sinica.edu.tw/woodslip/terms.html',
    deep: 'Yiran Liu et al. DeepJiandu. Science Data Bank (2025). https://doi.org/10.57760/sciencedb.08560 ' +
      '· Scientific Data 12, 398 (2025). https://doi.org/10.1038/s41597-025-04716-3',
    other: ''
  };
  const sampleIds = new Map([
    ['5a8998381bfe68908ffa6bb38b3e600402ce3f0970b7b683d77841b615c26d56', ['ihp', '221.30']],
    ['60715bbcfe5c989cf6f1747ac879cb08d5ac9bd7e9690da7e6df798870bd904e', ['deep', 'train/1001.bmp']]
  ]);
  const encoder = new TextEncoder();
  const num = n => String(n).padStart(3, '0');
  const filename = n => 'crops/' + num(n) + '.png';
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
  const tags = obj => Object.entries(obj).map(([k, v]) =>
    '<' + k + '>' + escape(v) + '</' + k + '>').join('');
  const clean = s => String(s).replace(/[\u0000-\u001f\u007f]/gu, ' ').trim();
  const neutral = s => /^[=+\-@＝＋－＠]/u.test(clean(s)) ? "'" + clean(s) : clean(s);
  async function sha256(bytes) {
    check(globalThis.crypto && crypto.subtle, 'crypto');
    const raw = typeof bytes === 'string' ? encoder.encode(bytes) : bytes;
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', raw)))
      .map(v => v.toString(16).padStart(2, '0')).join('');
  }

  async function describe(model) {
    const { source, reading, boxes, methods, mask, attribution } = model;
    const { kind, item, text } = attribution;
    check(Object.hasOwn(sources, kind), 'xml');
    const notes = J.concerns(reading, boxes, mask);
    const reference = [sources[kind], clean(item)].filter(Boolean).join(' · ');
    const credit = [J.citation, 'Non-commercial research only. Attribution required.',
      'Image / 图版  ' + (reference || '—'), 'Transcription / 释文  ' + (clean(text) || '—'),
      'Source SHA-256  ' + source.hash,
      'Crops are rectangular extracts. Check rights and cite the underlying materials separately.',
      '所有裁片供人工核查。使用本软件须注明软件来源。图文材料须遵循原来源的许可。', ''].join('\n');
    const flags = { reviewed: 0, handwriting_eligible: 0, auto_training: 0 };
    const seq = reading.slots.filter((_, i) => boxes[i]).map(s => s.char).join('');
    const sourceInfo = {
      slip: clean(item), source_sha256: source.hash, program: 'JianduCut v' + J.version,
      software_citation: J.citation, image_source: reference, transcription_source: clean(text),
      proposal_area: model.region?.join(',') || '', source_kind: kind, purpose: 'review-only', order: 'provided_reading_order',
      text_sha256: await sha256(reading.raw), ...flags
    };
    const xml = ['<?xml version="1.0" encoding="UTF-8"?>', '<annotation>',
      tags({ filename: clean(source.name) }), '<source>' + tags(sourceInfo) + '</source>',
      '<size>' + tags({ width: mask.w, height: mask.h, depth: 3 }) + '</size>',
      tags({ raw_transcription: reading.raw, source_sequence: reading.seq,
        reading_order: reading.parts.map(p => p.body).join('\n'), sequence: seq,
        coordinates: 'zero_based_half_open' }), '<transcription_segments>'];
    for (const p of reading.parts) {
      xml.push('<segment n="' + p.n + '" start="' + p.start + '" stop="' + p.stop +
               '">' + escape(p.body) + '</segment>');
    }
    for (const b of reading.breaks) {
      xml.push('<break after="' + b.after + '" origin="' + b.origin + '" segment="' + b.segment + '"/>');
    }
    xml.push('</transcription_segments>');
    const slots = [], objects = [];
    const table = [['source_text_index', 'name', 'origin_index', 'segment_index', 'segment_text_index',
      'status', 'xmin', 'ymin', 'xmax', 'ymax', 'crop_file', 'review_flags', 'image_source',
      'transcription_source', 'software_citation', 'source_sha256', 'auto_training', 'handwriting_eligible']];
    reading.slots.forEach((s, i) => {
      const q = boxes[i], status = q ? methods[i] : s.char === '□' ? 'unknown' : 'missing';
      const path = q ? filename(s.index) : '', review = notes[i].join(',');
      const meta = tags({ name: s.char, source_text_index: s.index, origin_index: s.origin,
        segment_index: s.segment, segment_text_index: s.pos, segment_raw_index: s.offset,
        location_status: status, review_flags: review, review_required: 1, ...flags });
      if (!q) slots.push('<slot>' + meta + '</slot>');
      else objects.push('<object>' + meta + tags({ idx: objects.length + 1, crop_file: path }) +
        '<bndbox>' + tags({ xmin: q[0], ymin: q[1], xmax: q[2], ymax: q[3] }) + '</bndbox></object>');
      table.push([s.index, s.char, s.origin, s.segment, s.pos, status, ...(q || ['', '', '', '']),
        path, review, reference, text, J.citation, source.hash, 0, 0]);
    });
    xml.push('<unboxed>', ...slots, '</unboxed>', ...objects, '</annotation>', '');
    return { 'review.xml': xml.join('\n'), 'slots.tsv': '\uFEFF' +
      table.map(row => row.map(neutral).join('\t')).join('\r\n') + '\r\n', 'CITATION.txt': credit };
  }

  // Accept only a matched source file and explicit slot indices. Never infer VOC order.
  async function restore(raw, source) {
    check(raw.length < 4 * 1024 * 1024 && !/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(raw), 'xml');
    const doc = new DOMParser().parseFromString(raw, 'application/xml');
    const root = doc.documentElement;
    check(root.tagName === 'annotation' && !doc.querySelector('parsererror'), 'xml');
    const get = (el, path) => el.querySelector(':scope > ' + path)?.textContent ?? '';
    const meta = key => get(root, 'source > ' + key);
    const w = source.canvas.width, h = source.canvas.height;
    check(meta('source_sha256') === source.hash && +get(root, 'size > width') === w &&
          +get(root, 'size > height') === h, 'mismatch');
    const reading = J.parse(get(root, 'raw_transcription'));
    check(get(root, 'source_sequence') === reading.seq &&
      meta('text_sha256') === await sha256(reading.raw), 'xml');
    const boxes = reading.slots.map(() => null), methods = boxes.map(() => 'import');
    const done = new Set();
    for (const el of root.querySelectorAll(':scope > object, :scope > unboxed > slot')) {
      const i = Number(get(el, 'source_text_index')) - 1, slot = reading.slots[i];
      check(slot && !done.has(i) && slot.char === get(el, 'name') &&
            slot.origin === Number(get(el, 'origin_index')), 'xml');
      done.add(i);
      if (el.tagName !== 'object') { check(!el.querySelector('bndbox'), 'xml'); continue; }
      boxes[i] = ['xmin', 'ymin', 'xmax', 'ymax'].map(k => {
        const s = get(el, 'bndbox > ' + k);
        check(/^[0-9]+$/.test(s), 'box');
        return Number(s);
      });
      const method = get(el, 'location_status');
      if (meta('program').startsWith('JianduCut ') && ['manual', 'projection'].includes(method)) methods[i] = method;
    }
    check(done.size === boxes.length && get(root, 'sequence') === reading.slots
      .filter((_, i) => boxes[i]).map(s => s.char).join(''), 'xml');
    J.validate(reading, boxes, w, h);
    const kind = meta('source_kind');
    const attribution = Object.hasOwn(sources, kind)
      ? { kind, item: meta('slip'), text: meta('transcription_source') } : null;
    const q = meta('proposal_area').split(',').map(Number);
    return { reading, boxes, methods, attribution, region: J.validBox(q, w, h) ? q : null };
  }

  // ZIP32, stored entries. Only internally generated ASCII names are accepted.
  const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
    let c = value;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0);
    return c;
  });
  async function zip(files) {
    const parts = [], directory = [];
    let offset = 0, size = 0;
    for (const [name, value] of Object.entries(files)) {
      check(/^(crops\/\d{3}\.png|slots\.tsv|review\.xml|CITATION\.txt|SHA256SUMS)$/.test(name), 'zip');
      const bytes = typeof value === 'string' ? encoder.encode(value) : new Uint8Array(await value.arrayBuffer());
      const file = encoder.encode(name);
      let crc = 0xffffffff;
      for (const b of bytes) crc = crcTable[(crc ^ b) & 255] ^ (crc >>> 8);
      const local = new Uint8Array(30 + file.length), l = new DataView(local.buffer);
      l.setUint32(0, 0x04034b50, true);
      l.setUint16(4, 20, true);
      l.setUint16(12, 33, true);
      l.setUint32(14, ~crc, true);
      l.setUint32(18, bytes.length, true);
      l.setUint32(22, bytes.length, true);
      l.setUint16(26, file.length, true);
      local.set(file, 30);
      const central = new Uint8Array(46 + file.length), d = new DataView(central.buffer);
      d.setUint32(0, 0x02014b50, true);
      d.setUint16(4, 20, true);
      central.set(local.subarray(4, 30), 6);
      d.setUint32(42, offset, true);
      central.set(file, 46);
      parts.push(local, bytes);
      directory.push(central);
      offset += local.length + bytes.length;
      size += central.length;
      check(offset < 256 * 1024 * 1024, 'size');
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, directory.length, true);
    end.setUint16(10, directory.length, true);
    end.setUint32(12, size, true);
    end.setUint32(16, offset, true);
    return new Blob([...parts, ...directory, end], { type: 'application/zip' });
  }
  return { sources, sampleIds, sha256, describe, restore, filename, zip };
})();
if (typeof module !== 'undefined') module.exports = Records;
