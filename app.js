// JianduCut · 李晟 (risei97) · Non-commercial research only. Cite the source. See LICENSE.
'use strict';

(() => {
  const J = JianduCut, R = Records;
  const el = id => document.getElementById(id);
  const tr = key => labels[key]?.[el('lang').selectedIndex] ?? key;
  const click = (id, fn) => { el(id).onclick = fn; };
  const board = el('board'), sheet = el('sheet'), marks = el('marks');
  const source = { canvas: el('photo') };
  let region = null, choosing = false;
  let mask = null, reading = null, boxes = [], methods = [], notes = [];
  let index = 0, scale = 1, zoom = 1, visible = true, drawing = false;
  let busy = false, dirty = false, drag = null, timer;
  const history = [];

  function say(message, error = false) {
    const notice = el('notice');
    clearTimeout(timer);
    notice.textContent = message;
    notice.className = error ? 'error' : '';
    notice.hidden = false;
    timer = setTimeout(() => { notice.hidden = true; }, error ? 6000 : 3000);
  }

  function report(err) {
    const [key, ...context] = String(err.message).split(' ');
    say(labels[key] ? [tr(key), ...context].join(' ') : tr('error'), true);
  }

  async function run(fn) {
    if (busy || drag) return;
    busy = true;
    document.body.classList.add('busy');
    const disabled = Array.from(document.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)'));
    disabled.forEach(node => { node.disabled = true; });
    let error = null;
    try { await fn(); } catch (err) { error = err; }
    finally {
      disabled.forEach(node => { node.disabled = false; });
      document.body.classList.remove('busy');
      busy = false;
      render();
    }
    if (error) report(error);
  }

  function approve() { return !dirty || window.confirm(tr('confirm')); }
  function install(next, changed) {
    reading = next?.reading || null;
    boxes = next?.boxes || [];
    methods = next?.methods || [];
    notes = reading ? J.concerns(reading, boxes, mask) : [];
    index = 0;
    drag = null;
    choosing = false;
    visible = true;
    drawing = false;
    dirty = changed;
    history.length = 0;
    el('reading').value = reading?.raw ?? '';
    if (next?.attribution) {
      const { kind, item, text } = next.attribution;
      el('kind').value = kind;
      el('item').value = item;
      el('credit').value = text;
    }
    el('slots').scrollTop = 0;
    render();
    fit();
  }

  async function openImage(file) {
    if (!file || !approve()) return;
    J.check(file.size <= 64 * 1024 * 1024 && /\.(png|jpe?g|bmp|webp)$/i.test(file.name), 'size');
    const bytes = await file.arrayBuffer();
    const head = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 12));
    J.check(head[0] === 137 && head[1] === 80 || head[0] === 255 && head[1] === 216 ||
      head[0] === 66 && head[1] === 77 || String.fromCharCode(...head.slice(8)) === 'WEBP', 'size');
    const hash = await R.sha256(bytes);
    const image = await createImageBitmap(file);
    const w = image.width, h = image.height;
    const canvas = document.createElement('canvas');
    try {
      J.check(w > 0 && h > 0 && w * h <= 12000000 && Math.max(w, h) <= 16384, 'size');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(image, 0, 0);
      mask = J.inkMask(ctx.getImageData(0, 0, w, h));
    } finally { image.close(); }
    region = mask.body;
    canvas.id = 'photo';
    source.canvas.replaceWith(canvas);
    Object.assign(source, { canvas, hash, name: file.name });
    const [kind, item] = R.sampleIds.get(hash) || ['other', ''];
    el('kind').value = kind;
    el('item').value = item;
    el('credit').value = '';
    el('identity').textContent = file.name + ' · ' + w + ' × ' + h;
    el('identity').title = hash;
    zoom = 1;
    install(null, false);
    board.scrollTo(0, 0);
  }

  function apply(auto) {
    try {
      J.check(mask, 'need');
      const next = J.parse(el('reading').value);
      const result = auto ? J.propose(mask, next, region) : next.slots.map(() => null);
      if (boxes.some(Boolean) && !window.confirm(tr('confirm'))) return;
      install({ reading: next, boxes: result, methods: result.map(() => auto ? 'projection' : 'manual') }, true);
    } catch (err) { report(err); }
  }

  function select(i, follow = true) {
    if (!reading || drag) return;
    index = J.clamp(i, 0, boxes.length - 1);
    drawing = false;
    render();
    const slot = el('slots').children[index], wrap = el('slots');
    if (slot) {
      const b = slot.getBoundingClientRect(), a = wrap.getBoundingClientRect();
      if (b.top < a.top || b.bottom > a.bottom) wrap.scrollTop += (b.top + b.bottom - a.top - a.bottom) / 2;
    }
    if (follow && visible && boxes[index]) {
      const box = marks.querySelector('.current')?.getBoundingClientRect();
      if (!box) return;
      const view = board.getBoundingClientRect();
      if (box.top < view.top || box.bottom > view.bottom)
        board.scrollTop += (box.top + box.bottom - view.top - view.bottom) / 2;
      if (box.left < view.left || box.right > view.right)
        board.scrollLeft += (box.left + box.right - view.left - view.right) / 2;
    }
  }

  function edit(q) {
    if (!reading || reading.slots[index].char === '□') return;
    if (String(q) === String(boxes[index])) return;
    const copy = boxes.slice();
    copy[index] = q;
    try { J.validate(reading, copy, mask.w, mask.h); } catch (err) { report(err); return; }
    history.push({ index, box: boxes[index], method: methods[index] });
    if (history.length > 200) history.shift();
    boxes = copy;
    methods[index] = 'manual';
    notes = J.concerns(reading, boxes, mask);
    dirty = true;
    drawing = false;
    render();
  }
  function undo() {
    const old = history.pop();
    if (!old) return;
    boxes[old.index] = old.box;
    methods[old.index] = old.method;
    notes = J.concerns(reading, boxes, mask);
    dirty = true;
    select(old.index);
  }

  function fit() {
    if (!mask) return;
    scale = Math.max(0.001, Math.min((board.clientHeight - 24) / mask.h, (board.clientWidth - 94) / mask.w)) * zoom;
    sheet.style.width = mask.w * scale + 'px';
    sheet.style.height = mask.h * scale + 'px';
    paintBoxes();
  }
  function setZoom(z) {
    zoom = J.clamp(z, 1, 16);
    fit();
    select(index);
    if (zoom === 1) board.scrollTo(0, 0);
  }

  function paintBoxes() {
    marks.replaceChildren();
    marks.hidden = !visible;
    if (!visible || !mask) return;
    marks.classList.toggle('drawing', choosing || drawing);
    if (region && (!reading || choosing || region !== mask.body)) {
      const q = drag?.mode === 'area' ? drag.preview : region;
      const node = document.createElement('div');
      node.className = 'area';
      Object.assign(node.style, { left: q[0] * scale + 'px', top: q[1] * scale + 'px',
        width: (q[2] - q[0]) * scale + 'px', height: (q[3] - q[1]) * scale + 'px' });
      marks.append(node);
    }
    if (!reading || choosing) return;
    boxes.forEach((box, i) => {
      const q = drag && i === index ? drag.preview : box;
      if (!q) return;
      const node = document.createElement('div');
      node.dataset.i = i;
      node.className = 'rect' + (i === index ? ' current' : '');
      Object.assign(node.style, { left: q[0] * scale + 'px', top: q[1] * scale + 'px',
        width: (q[2] - q[0]) * scale + 'px', height: (q[3] - q[1]) * scale + 'px' });
      const badge = document.createElement('b');
      badge.textContent = i + 1;
      node.append(badge);
      if (i === index) {
        for (let k = 0; k < 4; k++) {
          const handle = document.createElement('i');
          handle.dataset.corner = k;
          handle.className = 'handle';
          handle.style.left = (k & 1) ? '100%' : '0';
          handle.style.top = (k & 2) ? '100%' : '0';
          node.append(handle);
        }
      }
      marks.append(node);
    });
  }

  function crop(target, q, max = Infinity) {
    const w = q[2] - q[0], h = q[3] - q[1];
    const ratio = Math.min(1, max / Math.max(w, h));
    target.width = Math.max(1, Math.round(w * ratio));
    target.height = Math.max(1, Math.round(h * ratio));
    target.getContext('2d').drawImage(source.canvas, q[0], q[1], w, h, 0, 0, target.width, target.height);
  }

  function render() {
    const q = boxes[index], current = reading?.slots[index];
    const known = current && current.char !== '□';
    const changed = !!reading && reading.raw !== el('reading').value;
    sheet.hidden = !mask;
    el('empty').hidden = !!mask;
    el('region').textContent = tr(choosing ? 'cancel' : 'region');
    el('region').classList.toggle('active', choosing);
    el('region').disabled = el('full').disabled = !mask;
    el('toggle').textContent = tr(visible ? 'hide' : 'show');
    el('draw').textContent = tr(drawing ? 'cancel' : 'redraw');
    el('draw').classList.toggle('active', drawing);
    for (const id of ['import', 'suggest', 'apply', 'toggle', 'in', 'out', 'fit', 'kind', 'item', 'credit', 'reading'])
      el(id).disabled = !mask;
    el('in').disabled = !mask || zoom >= 16;
    el('out').disabled = !mask || zoom <= 1;
    el('save').disabled = !reading;
    el('prev').disabled = !index;
    el('next').disabled = !reading || index === boxes.length - 1;
    el('clear').disabled = !q;
    el('undo').disabled = !history.length;
    el('draw').disabled = !known;
    el('tips').textContent = !mask ? tr('offline') : choosing ? tr('areaTip') : !current ? tr(visible ? 'selectedArea' : 'show') :
      changed ? tr('changed') : !visible ? tr('show') : !known ? tr('unknown') :
      tr(drawing || !q ? 'draw' : 'move');
    el('position').textContent = current ? String(index + 1).padStart(3, '0') + ' / ' + boxes.length : '—';
    el('glyph').textContent = current?.char ?? '·';
    el('state').textContent = !current ? tr('review') : tr(q ? methods[index] : known ? 'missing' : 'unknown');
    el('crop').hidden = !q;
    el('nocrop').textContent = q ? '' : !current ? tr(mask ? 'reading' : 'need') : tr(known ? 'missing' : 'unknown');
    el('coordinates').textContent = q ? '(' + q.slice(0, 2).join(', ') + ') → (' + q.slice(2).join(', ') +
      ') · ' + (q[2] - q[0]) + ' × ' + (q[3] - q[1]) : '—';
    el('warnings').textContent = !current ? '' :
      notes[index].map(k => tr(k === 'order' ? 'orderWarn' : k)).join(' · ') || tr('inspect');
    el('counts').textContent = boxes.filter(Boolean).length + ' / ' + boxes.length + ' ' + tr('boxes');
    if (q) crop(el('crop'), q, 480);
    const slots = el('slots'), oldScroll = slots.scrollTop;
    slots.replaceChildren();
    reading?.slots.forEach((slot, i) => {
      const btn = document.createElement('button'), thumb = document.createElement('canvas');
      if (boxes[i]) crop(thumb, boxes[i], 116);
      else { thumb.width = 1; thumb.height = 1; btn.classList.add('empty'); }
      if (notes[i].length && boxes[i]) btn.classList.add('flag');
      const name = document.createElement('span'), num = document.createElement('small');
      num.textContent = slot.index;
      name.append(num, slot.char);
      btn.append(thumb, name);
      btn.setAttribute('aria-current', String(i === index));
      btn.onclick = () => select(i);
      slots.append(btn);
    });
    slots.scrollTop = oldScroll;
    paintBoxes();
  }

  function point(event) {
    const b = sheet.getBoundingClientRect();
    return [J.clamp(Math.round((event.clientX - b.left) / b.width * mask.w), 0, mask.w),
      J.clamp(Math.round((event.clientY - b.top) / b.height * mask.h), 0, mask.h)];
  }
  marks.onpointerdown = event => {
    if ((!reading && !choosing) || !visible || busy || drag || event.button !== 0) return;
    if (choosing) {
      const [x, y] = point(event);
      drag = { id: event.pointerId, x, y, mode: 'area', preview: [x, y, x, y] };
      marks.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }
    const hit = event.target.closest('.rect');
    if (!drawing && hit && Number(hit.dataset.i) !== index) {
      select(Number(hit.dataset.i), false); return;
    }
    if (reading.slots[index].char === '□') return;
    const [x, y] = point(event), q = boxes[index];
    if (q && !hit && !drawing) { say(tr('redraw')); return; }
    const corner = event.target.dataset.corner;
    drag = { id: event.pointerId, x, y, preview: q, mode: 'new' };
    if (q && !drawing && hit) {
      if (corner == null) drag.mode = 'move';
      else {
        drag.x = q[Number(corner) & 1 ? 0 : 2];
        drag.y = q[Number(corner) & 2 ? 1 : 3];
      }
    }
    marks.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  marks.onpointermove = event => {
    if (!drag || drag.id !== event.pointerId) return;
    const [x, y] = point(event), q = boxes[index];
    if (drag.mode === 'move') {
      const dx = J.clamp(x - drag.x, -q[0], mask.w - q[2]);
      const dy = J.clamp(y - drag.y, -q[1], mask.h - q[3]);
      drag.preview = [q[0] + dx, q[1] + dy, q[2] + dx, q[3] + dy];
    } else {
      drag.preview = [Math.min(x, drag.x), Math.min(y, drag.y), Math.max(x, drag.x), Math.max(y, drag.y)];
    }
    paintBoxes();
  };
  marks.onpointerup = event => {
    if (!drag || drag.id !== event.pointerId) return;
    const q = drag.preview, mode = drag.mode;
    drag = null;
    if (mode === 'area') {
      if (q[2] - q[0] >= 8 && q[3] - q[1] >= 8) {
        region = q;
        choosing = false;
        say(tr('areaTip'));
      } else say(tr('small'), true);
      render(); return;
    }
    if (J.validBox(q, mask.w, mask.h)) edit(q);
    paintBoxes();
  };
  marks.onlostpointercapture = marks.onpointercancel = () => { drag = null; paintBoxes(); };

  async function readXml(file) {
    if (!file || !approve()) return;
    J.check(mask && file.size <= 4 * 1024 * 1024, 'xml');
    const next = await R.restore(await file.text(), source);
    region = next.region || mask.body;
    const sample = R.sampleIds.get(source.hash);
    if (sample) {
      next.attribution = { kind: sample[0], item: sample[1],
        text: next.attribution?.text || el('credit').value };
    } else if (!next.attribution) {
      next.attribution = { kind: 'other', item: el('item').value, text: el('credit').value };
    }
    install(next, false);
  }

  const png = canvas => new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('size')), 'image/png');
  });

  async function save() {
    J.check(reading && reading.raw === el('reading').value, 'changed');
    const attribution = { kind: el('kind').value, item: el('item').value, text: el('credit').value };
    const files = await R.describe({ source, reading, boxes, methods, mask, attribution, region });
    say(tr('working'));
    const scratch = document.createElement('canvas');
    let pixels = 0;
    for (let i = 0; i < boxes.length; i++) {
      const q = boxes[i];
      if (!q) continue;
      pixels += (q[2] - q[0]) * (q[3] - q[1]);
      J.check(pixels <= 32000000, 'size');
      crop(scratch, q);
      files[R.filename(i + 1)] = await png(scratch);
    }
    const sums = [];
    for (const [name, data] of Object.entries(files)) {
      const digest = await R.sha256(typeof data === 'string' ? data : await data.arrayBuffer());
      sums.push(digest + '  ' + name);
    }
    files.SHA256SUMS = sums.join('\n') + '\n';
    const blob = await R.zip(files);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'JianduCut-' + source.hash.slice(0, 12) + '.zip';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    dirty = false;
    say(tr('ready'));
  }

  function language() {
    document.documentElement.lang = ['zh-Hans', 'ja', 'en'][el('lang').selectedIndex];
    document.querySelectorAll('[data-i]').forEach(node => { node.textContent = tr(node.dataset.i); });
    el('citation').textContent = J.citation;
    render();
  }

  click('copy', async () => {
    try { await navigator.clipboard.writeText(J.citation); say(tr('copied')); }
    catch { window.prompt(tr('copy'), J.citation); }
  });
  click('open', () => el('file').click());
  click('choose', () => el('file').click());
  click('import', () => el('xml').click());
  for (const [name, open] of [['file', openImage], ['xml', readXml]]) {
    el(name).onchange = event => {
      const file = event.target.files[0];
      event.target.value = '';
      run(() => open(file));
    };
  }
  for (const type of ['dragover', 'drop']) window.addEventListener(type, e => e.preventDefault());
  board.ondragover = () => board.classList.add('over');
  board.ondragleave = () => board.classList.remove('over');
  board.ondrop = e => {
    board.classList.remove('over');
    const file = e.dataTransfer.files[0];
    if (file) run(() => openImage(file));
  };
  for (const id of ['kind', 'item', 'credit', 'reading']) {
    el(id).oninput = () => { dirty = true; };
  }
  el('reading').onchange = render;
  click('apply', () => apply(false));
  click('suggest', () => apply(true));
  click('save', () => run(save));
  click('prev', () => select(index - 1));
  click('next', () => select(index + 1));
  click('in', () => setZoom(zoom * 1.5));
  click('out', () => setZoom(zoom / 1.5));
  click('fit', () => setZoom(1));
  click('region', () => { choosing = !choosing; visible = true; drawing = false; render(); });
  click('full', () => { region = [0, 0, mask.w, mask.h]; choosing = false; visible = true; render(); });
  click('toggle', () => { choosing = false; visible = !visible; drawing = false; render(); });
  click('undo', undo);
  click('clear', () => edit(null));
  click('draw', () => { choosing = false; visible = true; drawing = !drawing; render(); });
  el('lang').onchange = language;
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && choosing) { drag = null; choosing = false; render(); return; }
    if (busy || drag || !reading || choosing || event.target.matches('input,textarea,select')) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') undo();
    else if (event.key === 'ArrowRight') select(index + 1);
    else if (event.key === 'ArrowLeft') select(index - 1);
    else if (event.key === 'Delete' || event.key === 'Backspace') edit(null);
    else if (event.key === 'Escape') { drawing = false; render(); }
    else return;
    event.preventDefault();
  });
  window.addEventListener('beforeunload', event => {
    if (dirty) { event.preventDefault(); event.returnValue = ''; }
  });
  new ResizeObserver(fit).observe(board);
  language();
})();
