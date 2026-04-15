// ═══════════════════════════════════════════════════════
//  PIXELLAB — UI Controller
//  - Image tray + Add Image button
//  - Op Pipeline (chain multiple ops)
//  - Fast FFT | AI Studio (pure DIP)
// ═══════════════════════════════════════════════════════
const UI = (() => {
  let images = [];
  let primaryIdx = 0;
  let secondaryIdx = -1;
  let currentSection = 'arithmetic';

  // Pipeline state
  let pipelineSteps = [];   // [{key, label, params}]

  const inputCanvas    = document.getElementById('input-canvas');
  const outputCanvas   = document.getElementById('output-canvas');
  const fileInput      = document.getElementById('file-input');
  const addFileInput   = document.getElementById('add-file-input');
  const uploadZone     = document.getElementById('upload-zone');
  const workspace      = document.getElementById('workspace');
  const controlsPanel  = document.getElementById('controls-panel');
  const imageInfo      = document.getElementById('image-info');
  const outputInfo     = document.getElementById('output-info');
  const loadingOverlay = document.getElementById('loading-overlay');
  const loadingText    = document.getElementById('loading-text');
  const resultMsg      = document.getElementById('result-msg');
  const traySlots      = document.getElementById('tray-slots');
  const addImgBtn      = document.getElementById('add-image-btn');
  const pipelineStepsEl= document.getElementById('pipeline-steps');
  const pipelineOutputs= document.getElementById('pipeline-outputs');
  const pipelineHint   = document.getElementById('pipeline-hint');
  const pipelineSelect = document.getElementById('pipeline-op-select');

  // ─── ALL OPS AVAILABLE IN PIPELINE ───────────────────
  const PIPELINE_OPS = [
    // Intensity
    { key:'gray',    label:'Grayscale',        fn: a => DIP.intensity.toGrayscale(a) },
    { key:'comp',    label:'Complement',        fn: a => DIP.intensity.complement(a) },
    { key:'log',     label:'Log Transform',     fn: a => DIP.intensity.logTransform(a,1) },
    { key:'gamma05', label:'Gamma γ=0.5',       fn: a => DIP.intensity.gammaTransform(a,0.5) },
    { key:'gamma2',  label:'Gamma γ=2.0',       fn: a => DIP.intensity.gammaTransform(a,2.0) },
    { key:'histeq',  label:'Hist Equalize',     fn: a => DIP.intensity.histogramEqualize(a) },
    { key:'cstretch',label:'Contrast Stretch',  fn: a => DIP.intensity.contrastStretch(a,50,200) },
    { key:'thr128',  label:'Threshold 128',     fn: a => DIP.intensity.threshold(a,128) },
    { key:'islice',  label:'Intensity Slice',   fn: a => DIP.intensity.intensitySlicing(a,80,170) },
    { key:'bp7',     label:'Bit Plane 7',       fn: a => DIP.intensity.bitPlaneSlice(a,7) },
    { key:'bp0',     label:'Bit Plane 0',       fn: a => DIP.intensity.bitPlaneSlice(a,0) },
    // Binary
    { key:'tobin',   label:'To Binary',         fn: a => DIP.binary.toBinary(a) },
    { key:'bcomp',   label:'Binary Complement', fn: a => DIP.binary.complement(DIP.binary.toBinary(a)) },
    // Filters
    { key:'gaussian3',label:'Gaussian Blur 3×3',fn: a => DIP.filters.apply(a,'gaussian3') },
    { key:'gaussian5',label:'Gaussian Blur 5×5',fn: a => DIP.filters.apply(a,'gaussian5') },
    { key:'sharpen', label:'Sharpen',           fn: a => DIP.filters.apply(a,'sharpen') },
    { key:'sobel',   label:'Sobel Edge',        fn: a => DIP.filters.sobelEdge(a) },
    { key:'laplacian8',label:'Laplacian 8',     fn: a => DIP.filters.apply(a,'laplacian8') },
    { key:'emboss',  label:'Emboss',            fn: a => DIP.filters.apply(a,'emboss') },
    { key:'median3', label:'Median 3×3',        fn: a => DIP.filters.medianFilter(a,3) },
    { key:'unsharp', label:'Unsharp Mask',      fn: a => DIP.filters.unsharpMask(a,1.5) },
    { key:'canny',   label:'Canny Edge',        fn: a => DIP.filters.cannySimple(a) },
    // Geometric
    { key:'rot90',   label:'Rotate 90°',        fn: a => DIP.geometric.rotate(a,90) },
    { key:'fliph',   label:'Flip Horizontal',   fn: a => DIP.geometric.flipH(a) },
    { key:'flipv',   label:'Flip Vertical',     fn: a => DIP.geometric.flipV(a) },
    // Noise / restore
    { key:'gnoise',  label:'Add Gaussian Noise',fn: a => DIP.restoration.addGaussianNoise(a,20) },
    { key:'spnoise', label:'Add Salt & Pepper', fn: a => DIP.restoration.addSaltPepper(a,0.03) },
    { key:'wiener',  label:'Wiener Filter',     fn: a => DIP.restoration.wienerFilter(a,0.01) },
    // AI Studio
    { key:'ghibli',  label:'✦ AI: Ghibli',      fn: a => DIP.aiStudio.ghibli(a) },
    { key:'cyberpunk',label:'✦ AI: Cyberpunk',  fn: a => DIP.aiStudio.cyberpunk(a) },
    { key:'anime',   label:'✦ AI: Anime',       fn: a => DIP.aiStudio.anime(a) },
    { key:'sketch',  label:'✦ AI: Sketch',      fn: a => DIP.aiStudio.sketch(a) },
    { key:'vintage', label:'✦ AI: Vintage',     fn: a => DIP.aiStudio.vintage(a) },
    { key:'neonGlow',label:'✦ AI: Neon Glow',   fn: a => DIP.aiStudio.neonGlow(a) },
  ];

  // Populate pipeline select
  PIPELINE_OPS.forEach(op => {
    const o = document.createElement('option'); o.value = op.key; o.textContent = op.label;
    pipelineSelect.appendChild(o);
  });

  // Add Step button
  document.getElementById('pipeline-add-op-btn').addEventListener('click', () => {
    const key = pipelineSelect.value;
    const op = PIPELINE_OPS.find(o => o.key === key);
    if (!op) return;
    pipelineSteps.push({ key, label: op.label });
    renderPipelineSteps();
  });

  // Clear pipeline
  document.getElementById('pipeline-clear-btn').addEventListener('click', () => {
    pipelineSteps = []; pipelineOutputs.innerHTML = '';
    renderPipelineSteps();
    pipelineHint.textContent = 'Add operations to pipeline → apply them in sequence to the input image.';
  });

  // Back button — removes the last step
  document.getElementById('pipeline-back-btn').addEventListener('click', () => {
    if (pipelineSteps.length === 0){ showMsg('No steps to remove', 'error'); return; }
    const removed = pipelineSteps.pop();
    renderPipelineSteps();
    showMsg(`Removed: "${removed.label}"`, 'success');
  });

  // Run pipeline
  document.getElementById('pipeline-run-btn').addEventListener('click', runPipeline);

  function renderPipelineSteps(){
    pipelineStepsEl.innerHTML = '';
    if (pipelineSteps.length === 0){
      pipelineHint.textContent = 'Add operations to pipeline → apply them in sequence to the input image.';
      return;
    }
    pipelineHint.textContent = `${pipelineSteps.length} step(s) ready. Click ▶ Run Pipeline.`;
    pipelineSteps.forEach((step, i) => {
      const row = document.createElement('div'); row.className = 'pipeline-step';
      const num = document.createElement('span'); num.className = 'step-num'; num.textContent = `${i+1}.`;
      const lbl = document.createElement('span'); lbl.className = 'step-label'; lbl.textContent = step.label;
      const rm  = document.createElement('button'); rm.className = 'step-rm'; rm.innerHTML = '✕';
      rm.onclick = () => { pipelineSteps.splice(i, 1); renderPipelineSteps(); };
      row.appendChild(num); row.appendChild(lbl); row.appendChild(rm);
      pipelineStepsEl.appendChild(row);
    });
  }

  function runPipeline(){
    if (pipelineSteps.length === 0){ showMsg('Add at least one step to the pipeline', 'error'); return; }
    showLoading('Running pipeline…');
    pipelineOutputs.innerHTML = '';
    setTimeout(() => {
      try {
        let current = getInputData();
        const snapshots = [{ label: 'Input', imgData: DIP.copyImageData(current) }];

        pipelineSteps.forEach(step => {
          const op = PIPELINE_OPS.find(o => o.key === step.key);
          if (!op) return;
          current = op.fn(current);
          snapshots.push({ label: step.label, imgData: DIP.copyImageData(current) });
        });

        // Show all snapshots as thumbnails
        snapshots.forEach((snap, si) => {
          const thumb = document.createElement('div'); thumb.className = 'pipe-thumb';
          const c = document.createElement('canvas');
          c.width = snap.imgData.width; c.height = snap.imgData.height;
          c.getContext('2d').putImageData(snap.imgData, 0, 0);
          if (si === snapshots.length - 1) c.classList.add('active-thumb');
          const lbl = document.createElement('div'); lbl.className = 'pipe-thumb-label';
          lbl.textContent = (si === 0 ? '📥 ' : `${si}. `) + snap.label;
          thumb.appendChild(c); thumb.appendChild(lbl);
          // Click to set as main output
          thumb.addEventListener('click', () => {
            document.querySelectorAll('.pipe-thumb canvas').forEach(x => x.classList.remove('active-thumb'));
            c.classList.add('active-thumb');
            displayOutput(snap.imgData);
            showMsg(`Pipeline step "${snap.label}" set as output`, 'success');
          });
          pipelineOutputs.appendChild(thumb);
        });

        // Show final result in main output
        displayOutput(current);
        pipelineHint.textContent = `Pipeline complete ✓ — ${pipelineSteps.length} step(s) applied. Click any thumbnail to inspect a step.`;
        showMsg(`Pipeline done: ${pipelineSteps.length} steps ✓`, 'success');
      } catch(e) {
        showMsg('Pipeline error: ' + e.message, 'error');
      }
      hideLoading();
    }, 20);
  }

  // ─── UPLOAD ─────────────────────────────────────────
  uploadZone.addEventListener('click', () => fileInput.click());
  uploadZone.addEventListener('dragover', e => { e.preventDefault(); uploadZone.classList.add('drag-over'); });
  uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
  uploadZone.addEventListener('drop', e => { e.preventDefault(); uploadZone.classList.remove('drag-over'); loadFiles([...e.dataTransfer.files]); });
  fileInput.addEventListener('change', () => { loadFiles([...fileInput.files]); fileInput.value=''; });

  // "Add Image" button in tray
  addImgBtn.addEventListener('click', () => addFileInput.click());
  addFileInput.addEventListener('change', () => { loadFiles([...addFileInput.files]); addFileInput.value=''; });

  function loadFiles(files){
    let loaded = 0;
    files.filter(f => f.type.startsWith('image/')).forEach(f => {
      const url = URL.createObjectURL(f);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        c.getContext('2d').drawImage(img, 0, 0);
        const imgData = c.getContext('2d').getImageData(0, 0, img.width, img.height);
        images.push({ img, imgData, name: f.name });
        loaded++;
        if (images.length === 1) { primaryIdx = 0; showWorkspace(); }
        if (images.length === 2 && secondaryIdx === -1) secondaryIdx = 1;
        renderTray();
        if (loaded === 1) setPrimary(images.length - (files.length > 1 ? files.length : 1));
      };
      img.src = url;
    });
  }

  // ─── TRAY ────────────────────────────────────────────
  function renderTray(){
    traySlots.innerHTML = '';
    images.forEach((item, i) => {
      const slot = document.createElement('div');
      slot.className = 'tray-slot' + (i === primaryIdx ? ' primary' : i === secondaryIdx ? ' secondary' : '');
      const im = document.createElement('img'); im.src = item.img.src;
      const badge = document.createElement('span'); badge.className = 'slot-badge';
      badge.textContent = i === primaryIdx ? 'A' : i === secondaryIdx ? 'B' : i + 1;
      const rm = document.createElement('button'); rm.className = 'rm-slot'; rm.innerHTML = '✕';
      rm.onclick = e => { e.stopPropagation(); removeImage(i); };
      slot.appendChild(im); slot.appendChild(badge); slot.appendChild(rm);
      slot.addEventListener('click', () => handleSlotClick(i));
      slot.title = item.name + '\n(Left-click: set as A / Right-click: set as B)';
      slot.addEventListener('contextmenu', e => { e.preventDefault(); setSecondary(i); });
      traySlots.appendChild(slot);
    });
    // Hint
    const hint = document.createElement('div'); hint.className = 'tray-hint';
    hint.innerHTML = images.length < 2
      ? '⬡ Click "Add Image" to load a 2nd image for arithmetic ops'
      : `A=${images[primaryIdx]?.name||'?'}${secondaryIdx>=0?' | B='+images[secondaryIdx]?.name:''}\nLeft-click=set A  Right-click=set B`;
    traySlots.appendChild(hint);
  }

  function handleSlotClick(i){ setPrimary(i); }
  function setPrimary(i){
    primaryIdx = i;
    if (secondaryIdx === i) secondaryIdx = -1;
    setActiveImage(i); renderTray();
  }
  function setSecondary(i){
    secondaryIdx = (secondaryIdx === i) ? -1 : i;
    if (secondaryIdx === primaryIdx) secondaryIdx = -1;
    renderTray(); showMsg(secondaryIdx >= 0 ? `Image B set to: ${images[i].name}` : 'Image B cleared', 'success');
  }
  function removeImage(i){
    images.splice(i, 1);
    if (primaryIdx >= images.length) primaryIdx = images.length - 1;
    if (secondaryIdx >= images.length || secondaryIdx === i) secondaryIdx = -1;
    if (images.length > 0) setActiveImage(primaryIdx);
    renderTray();
  }

  function setActiveImage(i){
    primaryIdx = i;
    if (!images[i]) return;
    const { imgData, name } = images[i];
    inputCanvas.width = imgData.width; inputCanvas.height = imgData.height;
    inputCanvas.getContext('2d').putImageData(imgData, 0, 0);
    imageInfo.textContent = `${imgData.width} × ${imgData.height} px | ${name}`;
    outputCanvas.width = imgData.width; outputCanvas.height = imgData.height;
    outputCanvas.getContext('2d').clearRect(0, 0, imgData.width, imgData.height);
    outputInfo.textContent = '';
    document.getElementById('input-label').textContent = `Input A — ${name}`;
  }

  function showWorkspace(){
    uploadZone.classList.add('hidden');
    workspace.classList.remove('hidden');
    renderSection(currentSection);
  }

  // ─── NAV ─────────────────────────────────────────────
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentSection = btn.dataset.section;
      controlsPanel.className = 'controls-panel';
      if (images.length > 0) renderSection(currentSection);
    });
  });

  document.getElementById('reset-btn').addEventListener('click', () => { if (images[primaryIdx]) setActiveImage(primaryIdx); });
  document.getElementById('download-btn').addEventListener('click', () => {
    const link = document.createElement('a'); link.download = 'pixellab_output.png'; link.href = outputCanvas.toDataURL(); link.click();
  });
  document.getElementById('use-output-btn').addEventListener('click', () => {
    const imgData = outputCanvas.getContext('2d').getImageData(0, 0, outputCanvas.width, outputCanvas.height);
    if (imgData.width === 0) return;
    const c = document.createElement('canvas'); c.width = imgData.width; c.height = imgData.height;
    c.getContext('2d').putImageData(imgData, 0, 0);
    const img = new Image(); img.src = c.toDataURL();
    images.push({ img, imgData, name: 'output.png' });
    primaryIdx = images.length - 1;
    setActiveImage(primaryIdx); renderTray();
    showMsg('Output added as new image ✓', 'success');
  });

  // ─── HELPERS ─────────────────────────────────────────
  function section(title){ const d = document.createElement('div'); d.className = 'ctrl-section'; const t = document.createElement('div'); t.className = 'ctrl-title'; t.textContent = title; d.appendChild(t); return d; }

  function opGrid(ops, onClick){
    const g = document.createElement('div'); g.className = 'op-grid';
    ops.forEach(([label, key, cls]) => {
      const b = document.createElement('button'); b.className = 'op-btn' + (cls ? ' ' + cls : ''); b.textContent = label;
      b.addEventListener('click', () => { document.querySelectorAll('.op-btn').forEach(x => x.classList.remove('active')); b.classList.add('active'); onClick(key, b); });
      g.appendChild(b);
    });
    return g;
  }

  function paramRow(label, type, opts = {}){
    const row = document.createElement('div'); row.className = 'param-row';
    const lbl = document.createElement('label'); lbl.textContent = label; row.appendChild(lbl);
    if (type === 'range'){
      const inp = document.createElement('input'); inp.type = 'range'; inp.min = opts.min ?? 0; inp.max = opts.max ?? 255; inp.value = opts.value ?? 128; inp.step = opts.step ?? 1;
      const val = document.createElement('span'); val.className = 'val'; val.textContent = inp.value;
      inp.addEventListener('input', () => { val.textContent = inp.value; if (opts.live) opts.live(+inp.value); });
      row.appendChild(inp); row.appendChild(val); return { row, inp };
    } else if (type === 'select'){
      const sel = document.createElement('select');
      (opts.options || []).forEach(([v, l]) => { const o = document.createElement('option'); o.value = v; o.textContent = l; sel.appendChild(o); });
      row.appendChild(sel); return { row, inp: sel };
    } else {
      const inp = document.createElement('input'); inp.type = type; Object.assign(inp, opts); row.appendChild(inp); return { row, inp };
    }
  }

  function runBtn(text, fn, cls = ''){
    const b = document.createElement('button'); b.className = 'run-btn ' + cls; b.textContent = text;
    b.addEventListener('click', fn); return b;
  }
  function infoBox(text){ const d = document.createElement('div'); d.className = 'info-box'; d.textContent = text; return d; }
  function outputText(){ const d = document.createElement('div'); d.className = 'output-text'; return d; }

  function getInputData(){ return inputCanvas.getContext('2d').getImageData(0, 0, inputCanvas.width, inputCanvas.height); }
  function getImg2Data(){
    if (secondaryIdx < 0 || !images[secondaryIdx]) return null;
    return images[secondaryIdx].imgData;
  }
  function matchAndGetImg2(a){
    const b = getImg2Data(); if (!b) return null;
    if (b.width === a.width && b.height === a.height) return b;
    // resize b to match a
    const c = document.createElement('canvas'); c.width = a.width; c.height = a.height;
    const bc = document.createElement('canvas'); bc.width = b.width; bc.height = b.height;
    bc.getContext('2d').putImageData(b, 0, 0);
    c.getContext('2d').drawImage(bc, 0, 0, a.width, a.height);
    return c.getContext('2d').getImageData(0, 0, a.width, a.height);
  }
  function displayOutput(imgData){ DIP.putImageData(outputCanvas, imgData); outputInfo.textContent = `${imgData.width} × ${imgData.height} px`; }
  function showLoading(msg = 'Processing…'){ loadingText.textContent = msg; loadingOverlay.classList.remove('hidden'); }
  function hideLoading(){ loadingOverlay.classList.add('hidden'); }
  function showMsg(msg, type = 'success'){ resultMsg.textContent = msg; resultMsg.className = 'result-msg ' + type; resultMsg.classList.remove('hidden'); clearTimeout(resultMsg._t); resultMsg._t = setTimeout(() => resultMsg.classList.add('hidden'), 3000); }

  function needsSecondImage(){
    if (secondaryIdx < 0 || !images[secondaryIdx]){
      showMsg('Please right-click a 2nd image in the tray to set as Image B', 'error'); return true;
    }
    return false;
  }

  // ─── SECTION ROUTER ──────────────────────────────────
  function renderSection(s){
    controlsPanel.innerHTML = '';
    ({ arithmetic: renderArithmetic, transforms: renderTransforms, geometric: renderGeometric,
       enhancement: renderEnhancement, filters: renderFilters, frequency: renderFrequency,
       restoration: renderRestoration, compression: renderCompression,
       reconstruction: renderReconstruction, ai: renderAI }[s] || (() => {}))();
  }

  // ─── ARITHMETIC ──────────────────────────────────────
  function renderArithmetic(){
    const s = section('Arithmetic & Logical Ops');
    const notice = infoBox('Image A = primary (left-click tray)\nImage B = secondary (right-click tray)\nBlue border = A  |  Orange border = B');
    s.appendChild(notice);

    let alphaVal = 0.5, kVal = 50;
    const { row: aRow, inp: aInp } = paramRow('Alpha', 'range', { min: 0, max: 100, value: 50 });
    aInp.addEventListener('input', () => alphaVal = aInp.value / 100);
    const { row: kRow, inp: kInp } = paramRow('Scalar K', 'range', { min: -128, max: 128, value: 50 });
    kInp.addEventListener('input', () => kVal = +kInp.value);
    s.appendChild(aRow); s.appendChild(kRow);

    s.appendChild(opGrid([
      ['A + B', 'add'], ['A − B', 'sub'],
      ['A × B', 'mul'], ['A ÷ B', 'div'],
      ['Blend (α)', 'blend'], ['|A − B|', 'diff'],
      ['A AND B', 'and'], ['A OR B', 'or'],
      ['A XOR B', 'xor'], ['NOT A', 'not'],
      ['A + K', 'sadd'], ['A × K', 'smul'],
    ], key => {
      const a = getInputData();
      const needsB = ['add','sub','mul','div','blend','diff','and','or','xor'].includes(key);
      if (needsB && needsSecondImage()) return;
      const b = needsB ? matchAndGetImg2(a) : null;
      let out;
      switch (key){
        case 'add':   out = DIP.arithmetic.add(a, b, alphaVal); break;
        case 'sub':   out = DIP.arithmetic.subtract(a, b); break;
        case 'mul':   out = DIP.arithmetic.multiply(a, b); break;
        case 'div':   out = DIP.arithmetic.divide(a, b); break;
        case 'blend': out = DIP.arithmetic.blend(a, b, alphaVal); break;
        case 'diff':  out = DIP.arithmetic.difference(a, b); break;
        case 'and':   out = DIP.arithmetic.and(a, b); break;
        case 'or':    out = DIP.arithmetic.or(a, b); break;
        case 'xor':   out = DIP.arithmetic.xor(a, b); break;
        case 'not':   out = DIP.arithmetic.not(a); break;
        case 'sadd':  out = DIP.arithmetic.scalarAdd(a, kVal); break;
        case 'smul':  out = DIP.arithmetic.scalarMultiply(a, kVal / 50); break;
      }
      if (out) displayOutput(out);
    }));

    const s2 = section('Binary Image Ops');
    s2.appendChild(opGrid([
      ['To Binary', 'bin', 'full'],['Complement', 'bcomp', 'full'],
      ['A ∩ B', 'bint'],['A ∪ B', 'bunion'],['A − B', 'bdiff'],
    ], key => {
      const a = getInputData();
      const needsB = ['bint','bunion','bdiff'].includes(key);
      if (needsB && needsSecondImage()) return;
      const b2 = needsB ? matchAndGetImg2(a) : null;
      let out;
      switch (key){
        case 'bin':    out = DIP.binary.toBinary(a); break;
        case 'bcomp':  out = DIP.binary.complement(a); break;
        case 'bint':   out = DIP.binary.intersection(a, b2); break;
        case 'bunion': out = DIP.binary.union(a, b2); break;
        case 'bdiff':  out = DIP.binary.difference(a, b2); break;
      }
      if (out) displayOutput(out);
    }));

    controlsPanel.appendChild(s);
    controlsPanel.appendChild(s2);
  }

  // ─── TRANSFORMS ──────────────────────────────────────
  function renderTransforms(){
    const s = section('Monotonic & Intensity Transforms');
    let gamma = 1, logC = 1, lo = 50, hi = 200;
    const { row: gRow, inp: gInp } = paramRow('Gamma γ', 'range', { min: 1, max: 400, value: 100 });
    gInp.addEventListener('input', () => gamma = gInp.value / 100);
    const { row: cRow, inp: cInp } = paramRow('Log C', 'range', { min: 1, max: 400, value: 100 });
    cInp.addEventListener('input', () => logC = cInp.value / 100);
    const { row: loRow, inp: loInp } = paramRow('Stretch Lo', 'range', { min: 0, max: 128, value: 50 });
    loInp.addEventListener('input', () => lo = +loInp.value);
    const { row: hiRow, inp: hiInp } = paramRow('Stretch Hi', 'range', { min: 128, max: 255, value: 200 });
    hiInp.addEventListener('input', () => hi = +hiInp.value);
    s.appendChild(gRow); s.appendChild(cRow); s.appendChild(loRow); s.appendChild(hiRow);
    s.appendChild(opGrid([
      ['Grayscale', 'gray', 'full'],['Complement', 'comp', 'full'],
      ['Log Transform', 'log'],['Power/Gamma', 'gamma'],
      ['Hist Equalize', 'histeq', 'full'],['Contrast Stretch', 'cs', 'full'],
    ], key => {
      const a = getInputData(); let out;
      switch (key){
        case 'gray':   out = DIP.intensity.toGrayscale(a); break;
        case 'comp':   out = DIP.intensity.complement(a); break;
        case 'log':    out = DIP.intensity.logTransform(a, logC); break;
        case 'gamma':  out = DIP.intensity.gammaTransform(a, gamma); break;
        case 'histeq': out = DIP.intensity.histogramEqualize(a); break;
        case 'cs':     out = DIP.intensity.contrastStretch(a, lo, hi); break;
      }
      if (out) displayOutput(out);
    }));

    const s2 = section('Thresholding & Slicing');
    let thr = 128, slLo = 80, slHi = 170, bp = 7;
    const { row: tRow, inp: tInp } = paramRow('Threshold', 'range', { min: 0, max: 255, value: 128 });
    tInp.addEventListener('input', () => thr = +tInp.value);
    const { row: slLoRow, inp: slLoInp } = paramRow('Slice Lo', 'range', { min: 0, max: 128, value: 80 });
    slLoInp.addEventListener('input', () => slLo = +slLoInp.value);
    const { row: slHiRow, inp: slHiInp } = paramRow('Slice Hi', 'range', { min: 128, max: 255, value: 170 });
    slHiInp.addEventListener('input', () => slHi = +slHiInp.value);
    const { row: bpRow, inp: bpInp } = paramRow('Bit Plane', 'range', { min: 0, max: 7, value: 7, step: 1 });
    bpInp.addEventListener('input', () => bp = +bpInp.value);
    s2.appendChild(tRow); s2.appendChild(slLoRow); s2.appendChild(slHiRow); s2.appendChild(bpRow);
    s2.appendChild(opGrid([
      ['Threshold', 'thr', 'full'],['Intensity Slice', 'islice', 'full'],['Bit Plane Slice', 'bps', 'full'],
    ], key => {
      const a = getInputData(); let out;
      switch (key){
        case 'thr':    out = DIP.intensity.threshold(a, thr); break;
        case 'islice': out = DIP.intensity.intensitySlicing(a, slLo, slHi); break;
        case 'bps':    out = DIP.intensity.bitPlaneSlice(a, bp); break;
      }
      if (out) displayOutput(out);
    }));

    controlsPanel.appendChild(s); controlsPanel.appendChild(s2);
  }

  // ─── GEOMETRIC ───────────────────────────────────────
  function renderGeometric(){
    const s = section('Geometric Transformations');
    let tx = 20, ty = 20, angle = 45, sx = 1.5, sy = 1.5, shx = 0.3, shy = 0;
    const rows = [
      paramRow('Tx (px)', 'range', { min: -200, max: 200, value: 20 }),
      paramRow('Ty (px)', 'range', { min: -200, max: 200, value: 20 }),
      paramRow('Angle °', 'range', { min: -180, max: 180, value: 45 }),
      paramRow('Scale X', 'range', { min: 10, max: 400, value: 150, step: 5 }),
      paramRow('Scale Y', 'range', { min: 10, max: 400, value: 150, step: 5 }),
      paramRow('Shear X', 'range', { min: -100, max: 100, value: 30 }),
      paramRow('Shear Y', 'range', { min: -100, max: 100, value: 0 }),
    ];
    rows[0].inp.addEventListener('input', () => tx = +rows[0].inp.value);
    rows[1].inp.addEventListener('input', () => ty = +rows[1].inp.value);
    rows[2].inp.addEventListener('input', () => angle = +rows[2].inp.value);
    rows[3].inp.addEventListener('input', () => sx = rows[3].inp.value / 100);
    rows[4].inp.addEventListener('input', () => sy = rows[4].inp.value / 100);
    rows[5].inp.addEventListener('input', () => shx = rows[5].inp.value / 100);
    rows[6].inp.addEventListener('input', () => shy = rows[6].inp.value / 100);
    rows.forEach(r => s.appendChild(r.row));
    const { row: intRow, inp: intInp } = paramRow('Interpolation', 'select', { options: [['bilinear', 'Bilinear'], ['nearest', 'Nearest Neighbor']] });
    s.appendChild(intRow);
    s.appendChild(opGrid([
      ['Translate', 'translate'],['Rotate', 'rotate'],
      ['Scale', 'scale'],['Shear', 'shear'],
      ['Flip Horizontal', 'fliph', 'full'],['Flip Vertical', 'flipv', 'full'],
    ], key => {
      const a = getInputData(); let out;
      switch (key){
        case 'translate': out = DIP.geometric.translate(a, tx, ty); break;
        case 'rotate':    out = DIP.geometric.rotate(a, angle); break;
        case 'scale':     out = DIP.geometric.scale(a, sx, sy, intInp.value); break;
        case 'shear':     out = DIP.geometric.shear(a, shx, shy); break;
        case 'fliph':     out = DIP.geometric.flipH(a); break;
        case 'flipv':     out = DIP.geometric.flipV(a); break;
      }
      if (out) displayOutput(out);
    }));
    controlsPanel.appendChild(s);
  }

  // ─── ENHANCEMENT ─────────────────────────────────────
  function renderEnhancement(){
    const s = section('Watermarking');
    let wmAlpha = 30;
    const { row: waRow, inp: waInp } = paramRow('Strength', 'range', { min: 1, max: 100, value: 30 });
    waInp.addEventListener('input', () => wmAlpha = +waInp.value);
    s.appendChild(waRow);
    s.appendChild(infoBox('Host = Image A   Watermark = Image B\n(Right-click Image B in tray)'));
    s.appendChild(opGrid([
      ['Embed Watermark', 'wmembed', 'full'],
      ['Extract Watermark', 'wmextract', 'full'],
    ], key => {
      if (needsSecondImage()) return;
      const a = getInputData(), b = matchAndGetImg2(a);
      const out = key === 'wmembed' ? DIP.watermark.embed(a, b, wmAlpha) : DIP.watermark.extract(a, b);
      displayOutput(out);
    }));

    const s2 = section('Template Matching');
    s2.appendChild(infoBox('Scene = Image A   Template = Image B\nFinds best SSD match and draws bounding box'));
    s2.appendChild(runBtn('Run Template Matching', () => {
      if (needsSecondImage()) return;
      showLoading('Matching template…');
      setTimeout(() => {
        try {
          const a = getInputData(), b = getImg2Data();
          displayOutput(DIP.templateMatch.matchSSD(a, b));
        } catch (e) { showMsg('Match error: ' + e.message, 'error'); }
        hideLoading();
      }, 30);
    }));

    controlsPanel.appendChild(s); controlsPanel.appendChild(s2);
  }

  // ─── FILTERS ─────────────────────────────────────────
  function renderFilters(){
    const s = section('Spatial Filters');
    s.appendChild(opGrid([
      ['Box Blur 3×3', 'boxBlur3'],['Gaussian 3×3', 'gaussian3'],
      ['Gaussian 5×5', 'gaussian5'],['Sharpen', 'sharpen'],
      ['Sharpen ×2', 'sharpen2'],['Emboss', 'emboss'],
      ['Motion Blur', 'motionBlur'],['Unsharp Mask', 'unsharp'],
      ['Sobel Edge', 'sobel'],['Prewitt X', 'edgePrewittX'],
      ['Prewitt Y', 'edgePrewittY'],['Laplacian 4', 'laplacian4'],
      ['Laplacian 8', 'laplacian8'],['Canny (approx)', 'canny'],
    ], key => {
      const a = getInputData(); let out;
      switch (key){
        case 'sobel':   out = DIP.filters.sobelEdge(a); break;
        case 'canny':   out = DIP.filters.cannySimple(a); break;
        case 'unsharp': out = DIP.filters.unsharpMask(a); break;
        default:        out = DIP.filters.apply(a, key);
      }
      if (out) displayOutput(out);
    }));

    const s2 = section('Median Filter');
    let mSize = 3;
    const { row: msRow, inp: msInp } = paramRow('Kernel Size', 'range', { min: 3, max: 9, value: 3, step: 2 });
    msInp.addEventListener('input', () => mSize = +msInp.value);
    s2.appendChild(msRow);
    s2.appendChild(runBtn('Apply Median Filter', () => {
      showLoading('Applying median filter…');
      setTimeout(() => { displayOutput(DIP.filters.medianFilter(getInputData(), mSize)); hideLoading(); }, 20);
    }));

    const s3 = section('Custom Kernel (JSON)');
    const ta = document.createElement('textarea');
    ta.style.cssText = 'width:100%;height:80px;background:var(--bg3);border:1px solid var(--border);color:var(--text);border-radius:8px;padding:8px;font-size:11px;font-family:Space Mono,monospace;resize:none;';
    ta.value = '[[-1,-1,-1],[-1,8,-1],[-1,-1,-1]]';
    s3.appendChild(ta);
    s3.appendChild(runBtn('Apply Custom Kernel', () => {
      try { displayOutput(DIP.filters.customKernel(getInputData(), JSON.parse(ta.value))); }
      catch (e) { showMsg('Invalid kernel: ' + e.message, 'error'); }
    }));

    controlsPanel.appendChild(s); controlsPanel.appendChild(s2); controlsPanel.appendChild(s3);
  }

  // ─── FREQUENCY ───────────────────────────────────────
  function renderFrequency(){
    const s = section('Fourier Transform & Frequency Domain Filtering');
    s.appendChild(infoBox('Uses Cooley-Tukey FFT — fast on any image size.\nAll filters operate in frequency domain.'));

    let fParam = 30;
    const { row: fpRow, inp: fpInp } = paramRow('Cutoff / D₀', 'range', { min: 2, max: 120, value: 30 });
    fpInp.addEventListener('input', () => fParam = +fpInp.value);
    s.appendChild(fpRow);

    s.appendChild(opGrid([
      ['FFT Magnitude', 'fftmag', 'full'],
      ['FFT Phase', 'fftphase', 'full'],
      ['Ideal LP Filter', 'ilp'],['Ideal HP Filter', 'ihp'],
      ['Butterworth LP', 'bwlp'],['Butterworth HP', 'bwhp'],
      ['Gaussian LP', 'glp'],['Gaussian HP', 'ghp'],
      ['Band-Pass', 'bp'],['Band-Reject', 'br'],
    ], key => {
      showLoading('Computing FFT…');
      setTimeout(() => {
        const a = getInputData(); let out;
        switch (key){
          case 'fftmag':  out = DIP.fourier.spectrum(a); break;
          case 'fftphase':out = DIP.fourier.phaseSpectrum(a); break;
          case 'ilp':     out = DIP.fourier.idealLowPass(a, fParam); break;
          case 'ihp':     out = DIP.fourier.idealHighPass(a, fParam); break;
          case 'bwlp':    out = DIP.fourier.butterworthLP(a, fParam); break;
          case 'bwhp':    out = DIP.fourier.butterworthHP(a, fParam); break;
          case 'glp':     out = DIP.fourier.gaussianLP(a, fParam); break;
          case 'ghp':     out = DIP.fourier.gaussianHP(a, fParam); break;
          case 'bp':      out = DIP.fourier.bandPass(a, fParam * 0.5, fParam); break;
          case 'br':      out = DIP.fourier.bandReject(a, fParam * 0.5, fParam); break;
        }
        if (out) displayOutput(out); hideLoading();
      }, 20);
    }));
    controlsPanel.appendChild(s);
  }

  // ─── RESTORATION ─────────────────────────────────────
  function renderRestoration(){
    const s = section('Image Degradation & Restoration');
    let sigma = 25, spDens = 0.05, wienerN = 0.01;
    const { row: nsRow, inp: nsInp } = paramRow('Gaussian σ', 'range', { min: 1, max: 80, value: 25 });
    nsInp.addEventListener('input', () => sigma = +nsInp.value);
    const { row: spRow, inp: spInp } = paramRow('S&P Density%', 'range', { min: 1, max: 20, value: 5 });
    spInp.addEventListener('input', () => spDens = spInp.value / 100);
    const { row: wnRow, inp: wnInp } = paramRow('Wiener NSR', 'range', { min: 1, max: 100, value: 1 });
    wnInp.addEventListener('input', () => wienerN = wnInp.value / 1000);
    s.appendChild(nsRow); s.appendChild(spRow); s.appendChild(wnRow);
    s.appendChild(opGrid([
      ['Add Gaussian Noise', 'gnoise', 'full'],
      ['Add Salt & Pepper', 'spnoise', 'full'],
      ['Wiener Filter', 'wiener'],['Least Square Filter', 'lsq'],
      ['Inverse (approx)', 'inverse'],['Median Restore', 'medrestore'],
    ], key => {
      const a = getInputData(); let out;
      switch (key){
        case 'gnoise':     out = DIP.restoration.addGaussianNoise(a, sigma); break;
        case 'spnoise':    out = DIP.restoration.addSaltPepper(a, spDens); break;
        case 'wiener':     out = DIP.restoration.wienerFilter(a, wienerN); break;
        case 'lsq':        out = DIP.restoration.leastSquareFilter(a); break;
        case 'inverse':    out = DIP.filters.apply(a, 'sharpen2'); break;
        case 'medrestore': out = DIP.filters.medianFilter(a, 3); break;
      }
      if (out) displayOutput(out);
    }));
    controlsPanel.appendChild(s);
  }

  // ─── COMPRESSION ─────────────────────────────────────
  function renderCompression(){
    const s = section('Compression Analysis');
    const outArea = outputText();
    s.appendChild(infoBox('Statistical compression analysis of current image'));
    s.appendChild(opGrid([
      ['Run-Length Encode', 'rle', 'full'],
      ['Huffman Analysis', 'huffman', 'full'],
      ['PCA Statistics', 'pca', 'full'],
    ], key => {
      const a = getInputData(); let txt = '';
      switch (key){
        case 'rle': { const r = DIP.compression.runLengthEncode(a); txt = `RUN-LENGTH ENCODING\n${'─'.repeat(28)}\nOriginal pixels : ${r.originalBytes}\nRLE pairs       : ${r.encodedPairs}\nCompression ratio: ${r.ratio}:1\n\nFirst 10 pairs:\n` + r.pairs.slice(0, 10).map(([v, c]) => `  val=${v.toString().padEnd(3)} run=${c}`).join('\n'); break; }
        case 'huffman': { const r = DIP.compression.huffmanEncode(a); txt = `HUFFMAN ENCODING\n${'─'.repeat(28)}\nEntropy         : ${r.entropy} bits/px\nUnique symbols  : ${r.uniqueSymbols}\n\nTop 8 symbols:\n` + r.topFreq.map(({ v, f }) => `  val=${String(v).padEnd(3)} freq=${f}`).join('\n') + '\n\nLower entropy = higher compressibility'; break; }
        case 'pca': { const r = DIP.compression.pcaInfo(a); txt = `PCA STATISTICS\n${'─'.repeat(28)}\nMean   : ${r.mean}\nVariance: ${r.variance}\nStd Dev : ${r.std}\n\nPCA compresses by projecting to principal components. High variance = more info in top components.`; break; }
      }
      outArea.textContent = txt;
    }));

    const s2 = section('JPEG Quality Simulation');
    let jpegQ = 50;
    const { row: jqRow, inp: jqInp } = paramRow('Quality', 'range', { min: 1, max: 100, value: 50 });
    jqInp.addEventListener('input', () => jpegQ = +jqInp.value);
    s2.appendChild(jqRow);
    s2.appendChild(runBtn('Simulate JPEG', async () => {
      showLoading('Encoding JPEG…');
      const a = getInputData();
      const { imgData, size } = await DIP.compression.jpegQuality(a, jpegQ);
      displayOutput(imgData);
      outArea.textContent = `JPEG Q=${jpegQ}\nFile size  : ${(size / 1024).toFixed(1)} KB\nRaw RGB size: ${(a.width * a.height * 3 / 1024).toFixed(1)} KB\nRatio      : ${(a.width * a.height * 3 / size).toFixed(2)}:1`;
      hideLoading();
    }));

    s.appendChild(outArea); controlsPanel.appendChild(s); controlsPanel.appendChild(s2);
  }

  // ─── RECONSTRUCTION ──────────────────────────────────
  function renderReconstruction(){
    const s = section('Image Reconstruction (CT-like)');
    let numAngles = 36;
    const { row: naRow, inp: naInp } = paramRow('Projection Angles', 'range', { min: 8, max: 180, value: 36, step: 4 });
    naInp.addEventListener('input', () => numAngles = +naInp.value);
    s.appendChild(naRow);
    s.appendChild(infoBox('Simulates CT reconstruction via back-projection.\nBased on Fourier Slice Theorem principles.\n(Filtered Back Projection adds sharpening ramp)'));
    s.appendChild(opGrid([
      ['Back Projection', 'bp', 'full'],
      ['Filtered Back Projection', 'fbp', 'full'],
    ], key => {
      showLoading('Reconstructing…');
      setTimeout(() => {
        let out = DIP.reconstruction.backProjection(getInputData(), numAngles);
        if (key === 'fbp') out = DIP.filters.apply(out, 'sharpen');
        displayOutput(out); hideLoading();
      }, 30);
    }));
    controlsPanel.appendChild(s);
  }

  // ─── AI STUDIO ───────────────────────────────────────
  function renderAI(){
    controlsPanel.className = 'controls-panel section-ai';
    const s = section('✦ AI Studio — Pure DIP Style Engine');
    s.appendChild(infoBox('All effects computed locally via DIP algorithms.\nNo internet or API required.'));

    const aiResult = outputText();

    const styles = [
      ['🌿 Ghibli', 'ghibli'],
      ['🌆 Cyberpunk', 'cyberpunk'],
      ['✏️ Anime / Cel', 'anime'],
      ['🖼️ Oil Painting', 'oilPainting'],
      ['📷 Vintage Film', 'vintage'],
      ['🎨 Pop Art', 'popArt'],
      ['🏔️ Ukiyo-e', 'ukiyoe'],
      ['✏️ Pencil Sketch', 'sketch'],
      ['🎨 Watercolor', 'watercolor'],
      ['💫 Neon Glow', 'neonGlow'],
      ['🌡️ Infrared', 'infrared'],
      ['🔍 Object Detect', 'objectDetect'],
    ];

    const grid = document.createElement('div'); grid.className = 'op-grid';
    styles.forEach(([label, key]) => {
      const b = document.createElement('button'); b.className = 'op-btn ai-op';
      b.textContent = label;
      b.addEventListener('click', () => {
        document.querySelectorAll('.op-btn').forEach(x => x.classList.remove('active')); b.classList.add('active');
        showLoading(`Applying ${label}…`);
        setTimeout(() => {
          try {
            const a = getInputData();
            if (key === 'objectDetect'){
              const res = DIP.aiStudio.objectDetect(a);
              displayOutput(res.imgData);
              aiResult.textContent = res.text;
            } else {
              const out = DIP.aiStudio[key](a);
              displayOutput(out);
              aiResult.textContent = `${label} applied.\nTechnique: ${getTechDesc(key)}`;
            }
          } catch (e) { showMsg('Error: ' + e.message, 'error'); aiResult.textContent = e.message; }
          hideLoading();
        }, 20);
      });
      grid.appendChild(b);
    });

    s.appendChild(grid); s.appendChild(aiResult);
    controlsPanel.appendChild(s);
  }

  function getTechDesc(key){
    const map = {
      ghibli: 'Median filter + Gaussian blur + saturation boost + Sobel edge overlay',
      cyberpunk: 'S-curve contrast + neon color mapping + unsharp mask glow',
      anime: 'Posterization (5 levels) + saturation ×2 + bold edge overlay',
      oilPainting: 'Intensity-bin mode filter with radius=4',
      vintage: 'Sepia matrix + film grain + vignette',
      popArt: '3-level posterize + palette mapping + edge reinforcement',
      ukiyoe: 'Palette quantization to 6 colors + strong Canny edges',
      sketch: 'Grayscale + invert + Gaussian blur + color dodge blend',
      watercolor: 'Multi-pass median + Gaussian + edge bleed',
      neonGlow: 'Sobel edge extraction + sinusoidal hue mapping',
      infrared: 'Grayscale heat-map remapping (cool→blue, warm→red)',
      objectDetect: 'Sobel edges → threshold → BFS connected-component labeling'
    };
    return map[key] || key;
  }

  return { init(){} };
})();

UI.init();
