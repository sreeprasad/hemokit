const enc = new TextEncoder();
const dec = new TextDecoder();

let wasmExports = null;
let wasmAudit = null;
let allTools = [];
let activeCategory = "All";
let currentTool = null;
let uploadedBytes = null;
let uploadedName = "";
let multiFiles = []; // [{ name, bytes }]
let lastBinaryOut = null;
let lastTextOut = null;
let deferredInstallPrompt = null;
let cropDrag = null;

const $ = (id) => document.getElementById(id);

async function sha256Hex(buffer) {
  if (!crypto?.subtle) return "(unavailable over non-HTTPS origin)";
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function packHkmfBundle(files) {
  let total = 8;
  const encodedNames = files.map((f) => {
    const nb = enc.encode(f.name);
    total += 8 + nb.length + f.bytes.length;
    return nb;
  });
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  out[0] = 72; out[1] = 75; out[2] = 77; out[3] = 70; // "HKMF"
  dv.setUint32(4, files.length, true);
  let pos = 8;
  for (let i = 0; i < files.length; i++) {
    const nb = encodedNames[i];
    const db = files[i].bytes;
    dv.setUint32(pos, nb.length, true);
    dv.setUint32(pos + 4, db.length, true);
    pos += 8;
    out.set(nb, pos); pos += nb.length;
    out.set(db, pos); pos += db.length;
  }
  return out;
}

async function bootWasm() {
  const resp = await fetch("./hemokit.wasm");
  const bytes = await resp.arrayBuffer();
  const mod = await WebAssembly.compile(bytes);
  const imports = WebAssembly.Module.imports(mod);
  const exportsList = WebAssembly.Module.exports(mod).map((x) => `${x.name} (${x.kind})`);
  const inst = await WebAssembly.instantiate(mod, {});
  wasmExports = inst.exports;
  if (typeof wasmExports.__wasm_call_ctors === "function") {
    wasmExports.__wasm_call_ctors();
  }

  const hash = await sha256Hex(bytes);
  wasmAudit = {
    sizeBytes: bytes.byteLength,
    sha256: hash,
    importCount: imports.length,
    imports,
    exports: exportsList,
  };

  const badge = $("auditBadge");
  if (imports.length === 0) {
    badge.className = "pill pill-ok";
    badge.textContent = `✓ 0 WASM Imports · caps: [] · ${(bytes.byteLength / 1024 / 1024).toFixed(1)} MB`;
  } else {
    badge.className = "pill pill-err";
    badge.textContent = `⚠ ${imports.length} WASM Imports`;
  }
  $("auditDetails").textContent = JSON.stringify(wasmAudit, null, 2);

  const needed = wasmExports.hemokit_list_tools(0, 0) >>> 0;
  const ptr = wasmExports.blood_alloc(needed, 16) >>> 0;
  const written = wasmExports.hemokit_list_tools(ptr, needed) >>> 0;
  const jsonText = dec.decode(new Uint8Array(wasmExports.memory.buffer, ptr, written));
  wasmExports.blood_free(ptr, needed);
  allTools = JSON.parse(jsonText);

  const catCount = new Set(allTools.map((t) => t.category)).size;
  $("searchInput").placeholder = `Search ${allTools.length} tools across ${catCount} categories… (press /)`;
  const heroP = $("heroSubtitle");
  if (heroP) {
    heroP.innerHTML = `${allTools.length} offline-first tools across ${catCount} categories — PDF (including Multi-File Merge), Images (with interactive Crop &amp; Resize), Audio/FLAC, Privacy/CDR, Archives, Data, Crypto, Dev, Text, Design, Utilities, Business &amp; Social — compiled from one <strong>Blood <code>caps: []</code></strong> core.`;
  }

  renderCategories();
  renderGrid();
}

function callWasmTool(toolId, inputBytes, argStr) {
  const e = wasmExports;
  const tb = enc.encode(toolId);
  const ab = enc.encode(argStr || "");
  const tp = tb.length ? (e.blood_alloc(tb.length, 16) >>> 0) : 0;
  const ip = inputBytes.length ? (e.blood_alloc(inputBytes.length, 16) >>> 0) : 0;
  const ap = ab.length ? (e.blood_alloc(ab.length, 16) >>> 0) : 0;

  if (tb.length) new Uint8Array(e.memory.buffer, tp, tb.length).set(tb);
  if (inputBytes.length) new Uint8Array(e.memory.buffer, ip, inputBytes.length).set(inputBytes);
  if (ab.length) new Uint8Array(e.memory.buffer, ap, ab.length).set(ab);

  let cap = Math.max(inputBytes.length + 65536, 262144);
  let op = e.blood_alloc(cap, 16) >>> 0;
  let total = e.hemokit_run(tp, tb.length, ip, inputBytes.length, ap, ab.length, op, cap) >>> 0;
  if (total > cap) {
    e.blood_free(op, cap);
    cap = total;
    op = e.blood_alloc(cap, 16) >>> 0;
    total = e.hemokit_run(tp, tb.length, ip, inputBytes.length, ap, ab.length, op, cap) >>> 0;
  }

  const view = new DataView(e.memory.buffer, op, total);
  const status = view.getUint8(0);
  const metaLen = view.getUint32(1, true);
  const payloadLen = view.getUint32(5, true);
  const metaText = dec.decode(new Uint8Array(e.memory.buffer, op + 9, metaLen));
  const payloadCopy = new Uint8Array(e.memory.buffer, op + 9 + metaLen, payloadLen).slice();

  e.blood_free(op, cap);
  if (tp) e.blood_free(tp, tb.length);
  if (ip) e.blood_free(ip, inputBytes.length);
  if (ap) e.blood_free(ap, ab.length);

  if (status === 2) return { ok: false, error: metaText };
  const meta = JSON.parse(metaText);
  return {
    ok: true,
    isBinary: status === 1,
    report: meta.report,
    mime: meta.mime,
    ext: meta.ext,
    bytes: payloadCopy,
    text: status === 0 ? dec.decode(payloadCopy) : "",
  };
}

function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function renderCategories() {
  const cats = ["All", ...new Set(allTools.map((t) => t.category))];
  const bar = $("catBar");
  bar.innerHTML = "";
  for (const cat of cats) {
    const count = cat === "All" ? allTools.length : allTools.filter((t) => t.category === cat).length;
    const btn = document.createElement("button");
    btn.className = `cat-chip ${cat === activeCategory ? "active" : ""}`;
    btn.textContent = `${cat} (${count})`;
    btn.onclick = () => { activeCategory = cat; renderCategories(); renderGrid(); };
    bar.appendChild(btn);
  }
}

function renderGrid() {
  const q = $("searchInput").value.trim().toLowerCase();
  const filtered = allTools.filter((t) => {
    if (activeCategory !== "All" && t.category !== activeCategory) return false;
    if (!q) return true;
    return (
      t.id.toLowerCase().includes(q) ||
      t.name.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q)
    );
  });

  const grid = $("toolGrid");
  grid.innerHTML = "";
  for (const t of filtered) {
    const card = document.createElement("div");
    card.className = "tool-card";
    card.onclick = () => openTool(t);
    card.innerHTML = `
      <div class="tool-card-top">
        <h3>${escapeHtml(t.name)}</h3>
        <span class="tag ${t.category === "Privacy" ? "tag-privacy" : ""}">${escapeHtml(t.category)}</span>
      </div>
      <p>${escapeHtml(t.description)}</p>
      <div class="tool-card-foot">
        <span class="tag">${escapeHtml(t.id)}</span>
        ${t.is_multi ? '<span class="tag tag-privacy">Multi-File</span>' : (t.is_binary ? '<span class="tag tag-warn">Binary File</span>' : "")}
      </div>
    `;
    grid.appendChild(card);
  }
}

function renderInteractiveControls(tool) {
  const bar = $("interactiveBar");
  bar.innerHTML = "";
  bar.classList.add("hidden");

  if (tool.id === "img-to-jpeg") {
    bar.classList.remove("hidden");
    bar.innerHTML = `<label>JPEG Quality: <strong id="qVal">85</strong><input id="qSlider" type="range" min="1" max="100" value="85" /></label>`;
    const sl = $("qSlider");
    sl.oninput = () => { $("qVal").textContent = sl.value; $("argInput").value = sl.value; runCurrentTool(); };
  } else if (tool.id === "img-resize") {
    bar.classList.remove("hidden");
    bar.innerHTML = `<label>Scale %: <strong id="sVal">50%</strong><input id="sSlider" type="range" min="10" max="200" step="5" value="50" /></label>
      <button class="preset-pill" data-sz="256x256">256×256</button>
      <button class="preset-pill" data-sz="512x512">512×512</button>
      <button class="preset-pill" data-sz="1024x1024">1024×1024</button>
      <button class="preset-pill" data-sz="1280x720">1280×720</button>`;
    const sl = $("sSlider");
    sl.oninput = () => { $("sVal").textContent = `${sl.value}%`; $("argInput").value = `${sl.value}%`; runCurrentTool(); };
    bar.querySelectorAll(".preset-pill").forEach((b) => {
      b.onclick = () => { $("argInput").value = b.dataset.sz; runCurrentTool(); };
    });
  } else if (tool.id === "color-convert" || tool.id === "color-palette") {
    bar.classList.remove("hidden");
    bar.innerHTML = `<label>Pick Color: <input id="colorPicker" type="color" value="#e11d48" /></label>
      ${tool.id === "color-convert" ? '<label>Compare Against: <input id="colorPicker2" type="color" value="#0b0d12" /></label>' : ""}`;
    $("colorPicker").oninput = (ev) => { $("inputArea").value = ev.target.value; runCurrentTool(); };
    if ($("colorPicker2")) {
      $("colorPicker2").oninput = (ev) => { $("argInput").value = ev.target.value; runCurrentTool(); };
    }
  } else if (tool.id === "audio-tone-wav") {
    bar.classList.remove("hidden");
    bar.innerHTML = `<label>Frequency: <strong id="fVal">440 Hz</strong><input id="fSlider" type="range" min="80" max="2000" step="10" value="440" /></label>
      <label>Duration: <strong id="dVal">1.5s</strong><input id="dSlider" type="range" min="0.2" max="5.0" step="0.1" value="1.5" /></label>
      ${["sine", "square", "triangle", "saw", "noise"].map((w) => `<button class="preset-pill ${w === "sine" ? "active" : ""}" data-wave="${w}">${w}</button>`).join("")}`;
    const sync = () => {
      $("fVal").textContent = `${$("fSlider").value} Hz`;
      $("dVal").textContent = `${$("dSlider").value}s`;
      $("inputArea").value = `${$("fSlider").value}, ${$("dSlider").value}`;
      runCurrentTool();
    };
    $("fSlider").oninput = sync;
    $("dSlider").oninput = sync;
    bar.querySelectorAll(".preset-pill").forEach((b) => {
      b.onclick = () => {
        bar.querySelectorAll(".preset-pill").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        $("argInput").value = b.dataset.wave;
        runCurrentTool();
      };
    });
  } else if (tool.id === "audio-sfx-wav") {
    bar.classList.remove("hidden");
    bar.innerHTML = `<span>Sound Effect Preset:</span>` +
      ["chime", "coin", "laser", "alert", "chord", "sweep"].map((s) =>
        `<button class="preset-pill ${s === "chime" ? "active" : ""}" data-sfx="${s}">${s}</button>`
      ).join("");
    bar.querySelectorAll(".preset-pill").forEach((b) => {
      b.onclick = () => {
        bar.querySelectorAll(".preset-pill").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        $("inputArea").value = b.dataset.sfx;
        runCurrentTool();
      };
    });
  }
}

function renderMultiFileList() {
  const list = $("multiList");
  $("multiCount").textContent = `${multiFiles.length} file(s) queued`;
  list.innerHTML = "";
  multiFiles.forEach((f, idx) => {
    const row = document.createElement("div");
    row.className = "multi-item";
    row.innerHTML = `
      <span class="multi-item-idx">#${idx + 1}</span>
      <span class="multi-item-name">${escapeHtml(f.name)}</span>
      <span class="multi-item-size">${f.bytes.length.toLocaleString()} B</span>
      <button class="btn btn-sm btn-ghost" data-act="up" title="Move up">↑</button>
      <button class="btn btn-sm btn-ghost" data-act="down" title="Move down">↓</button>
      <button class="btn btn-sm btn-ghost" data-act="rm" title="Remove">✕</button>
    `;
    row.querySelector('[data-act="up"]').onclick = () => {
      if (idx > 0) { [multiFiles[idx - 1], multiFiles[idx]] = [multiFiles[idx], multiFiles[idx - 1]]; renderMultiFileList(); }
    };
    row.querySelector('[data-act="down"]').onclick = () => {
      if (idx + 1 < multiFiles.length) { [multiFiles[idx + 1], multiFiles[idx]] = [multiFiles[idx], multiFiles[idx + 1]]; renderMultiFileList(); }
    };
    row.querySelector('[data-act="rm"]').onclick = () => {
      multiFiles.splice(idx, 1); renderMultiFileList();
    };
    list.appendChild(row);
  });
}

function openTool(tool) {
  currentTool = tool;
  uploadedBytes = null;
  uploadedName = "";
  multiFiles = [];
  lastBinaryOut = null;
  lastTextOut = null;

  $("catalogView").classList.add("hidden");
  $("workbenchView").classList.remove("hidden");
  $("wbTitle").textContent = tool.name;
  $("wbCat").textContent = tool.category;
  $("wbCat").className = `tag ${tool.category === "Privacy" ? "tag-privacy" : ""}`;
  $("wbBinBadge").classList.toggle("hidden", !tool.is_binary && !tool.is_multi);
  $("wbBinBadge").textContent = tool.is_multi ? "Multi-File Mode" : "Binary File Mode";
  $("wbDesc").textContent = tool.description;

  const hasArg = Boolean(tool.arg_label);
  $("argRow").classList.toggle("hidden", !hasArg);
  $("argLabel").textContent = tool.arg_label;
  $("argInput").placeholder = tool.arg_placeholder;
  $("argInput").value = tool.sample_arg || "";

  renderInteractiveControls(tool);

  $("fileInput").multiple = Boolean(tool.is_multi);
  $("openFileLabel").textContent = tool.is_multi ? "Add Files" : "Open File";

  if (tool.is_multi) {
    $("inputArea").classList.add("hidden");
    $("fileCard").classList.add("hidden");
    $("multiFileCard").classList.remove("hidden");
    renderMultiFileList();
  } else {
    $("multiFileCard").classList.add("hidden");
    resetFileUI();
    $("inputArea").value = tool.sample_input || "";
  }

  $("outputArea").value = "";
  $("outputArea").classList.remove("hidden");
  $("binaryOutCard").classList.add("hidden");
  $("visualPreviewBox").classList.add("hidden");
  $("visualPreviewBox").innerHTML = "";
  $("reportBanner").classList.add("hidden");

  if (!tool.is_multi && tool.sample_input) {
    runCurrentTool();
  }
}

function showCatalog() {
  currentTool = null;
  $("workbenchView").classList.add("hidden");
  $("catalogView").classList.remove("hidden");
}

function resetFileUI() {
  uploadedBytes = null;
  uploadedName = "";
  $("fileCard").classList.add("hidden");
  $("cropStage").classList.add("hidden");
  $("cropRect").classList.add("hidden");
  $("cropHint").classList.add("hidden");
  $("inputArea").classList.remove("hidden");
}

function setUploadedFile(name, bytes) {
  uploadedBytes = bytes;
  uploadedName = name;
  $("inputArea").classList.add("hidden");
  $("fileCard").classList.remove("hidden");
  $("fileCardName").textContent = name;
  $("fileCardMeta").textContent = `${bytes.length.toLocaleString()} bytes loaded locally`;

  const lower = name.toLowerCase();
  const isImg = lower.endsWith(".png") || lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".webp") || lower.endsWith(".gif") || lower.endsWith(".bmp");
  if (isImg) {
    const url = URL.createObjectURL(new Blob([bytes]));
    $("inputPreviewImg").src = url;
    $("cropStage").classList.remove("hidden");
    $("cropRect").classList.add("hidden");
    $("cropHint").classList.toggle("hidden", currentTool?.id !== "img-crop");
  } else {
    $("cropStage").classList.add("hidden");
    $("cropHint").classList.add("hidden");
  }
  runCurrentTool();
}

function runCurrentTool() {
  if (!currentTool || !wasmExports) return;
  let inputBytes;
  if (currentTool.is_multi) {
    if (multiFiles.length === 0) {
      $("reportBanner").className = "report-banner err";
      $("reportBanner").textContent = "Add 1 or more files to the queue first (2+ for PDF Merge).";
      $("reportBanner").classList.remove("hidden");
      return;
    }
    inputBytes = packHkmfBundle(multiFiles);
  } else {
    inputBytes = uploadedBytes ? uploadedBytes : enc.encode($("inputArea").value);
  }

  const argStr = $("argInput").value;
  const t0 = performance.now();
  const res = callWasmTool(currentTool.id, inputBytes, argStr);
  const dt = (performance.now() - t0).toFixed(2);

  const banner = $("reportBanner");
  banner.classList.remove("hidden");
  if (!res.ok) {
    banner.className = "report-banner err";
    banner.textContent = `Error: ${res.error}`;
    $("outputArea").value = "";
    return;
  }

  banner.className = "report-banner";
  banner.textContent = `${res.report} · ${dt} ms (0-import Blood WASM)`;

  const vp = $("visualPreviewBox");
  if (res.isBinary) {
    lastBinaryOut = res;
    lastTextOut = null;
    vp.classList.add("hidden");
    vp.innerHTML = "";
    $("outputArea").classList.add("hidden");
    $("binaryOutCard").classList.remove("hidden");
    $("binaryOutMeta").textContent = `${res.bytes.length.toLocaleString()} bytes · ${res.mime}`;
    $("outputPreviewImg").classList.add("hidden");
    $("outputAudioPlayer").classList.add("hidden");
    if (res.mime.startsWith("image/")) {
      $("binaryOutIcon").textContent = "🖼️";
      $("binaryOutTitle").textContent = "Image Output Ready";
      $("outputPreviewImg").src = URL.createObjectURL(new Blob([res.bytes], { type: res.mime }));
      $("outputPreviewImg").classList.remove("hidden");
    } else if (res.mime.startsWith("audio/")) {
      $("binaryOutIcon").textContent = "🔊";
      $("binaryOutTitle").textContent = "Audio Output Ready";
      $("outputAudioPlayer").src = URL.createObjectURL(new Blob([res.bytes], { type: res.mime }));
      $("outputAudioPlayer").classList.remove("hidden");
    } else if (res.mime === "application/pdf") {
      $("binaryOutIcon").textContent = "📑";
      $("binaryOutTitle").textContent = "PDF Document Ready";
    } else if (res.mime === "application/zip") {
      $("binaryOutIcon").textContent = "📦";
      $("binaryOutTitle").textContent = "ZIP Archive Ready";
    } else {
      $("binaryOutIcon").textContent = "🛡️";
      $("binaryOutTitle").textContent = "Binary Output Ready";
    }
  } else {
    lastBinaryOut = null;
    lastTextOut = res;
    $("binaryOutCard").classList.add("hidden");
    $("outputArea").classList.remove("hidden");
    $("outputArea").value = res.text;

    if (res.mime === "image/svg+xml" && res.text.trim().startsWith("<svg")) {
      const svgUrl = URL.createObjectURL(new Blob([res.text], { type: "image/svg+xml" }));
      vp.innerHTML = `<img src="${svgUrl}" alt="SVG preview" style="max-width:100%;max-height:300px;border-radius:8px;" />`;
      vp.classList.remove("hidden");
    } else if (res.mime === "text/html") {
      const iframe = document.createElement("iframe");
      iframe.setAttribute("sandbox", "");
      iframe.srcdoc = res.text;
      vp.innerHTML = "";
      vp.appendChild(iframe);
      vp.classList.remove("hidden");
    } else if (currentTool.id === "color-palette") {
      const hexes = [...res.text.matchAll(/--color-(\d+):\s*(#[0-9a-f]{6})/gi)];
      if (hexes.length) {
        vp.innerHTML = `<div class="swatch-strip">${hexes.map((m) => `<div class="swatch-cell" style="background:${m[2]};color:${Number(m[1]) < 500 ? "#111" : "#fff"}">${m[1]}</div>`).join("")}</div>`;
        vp.classList.remove("hidden");
      } else { vp.classList.add("hidden"); }
    } else if (currentTool.id === "css-gradient") {
      const m = res.text.match(/linear-gradient\([^;]+\)/);
      if (m) {
        vp.innerHTML = `<div class="gradient-banner" style="background:${m[0]}"></div>`;
        vp.classList.remove("hidden");
      } else { vp.classList.add("hidden"); }
    } else {
      vp.classList.add("hidden");
      vp.innerHTML = "";
    }
  }
}

function triggerDownload(bytes, filename, mime) {
  const blob = new Blob([bytes], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

async function handleIncomingFiles(fileList) {
  if (!fileList || fileList.length === 0) return;
  if (currentTool?.is_multi) {
    for (const file of fileList) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      multiFiles.push({ name: file.name, bytes });
    }
    renderMultiFileList();
    if (currentTool.id !== "pdf-merge" || multiFiles.length >= 2) {
      runCurrentTool();
    }
  } else {
    const file = fileList[0];
    const bytes = new Uint8Array(await file.arrayBuffer());
    setUploadedFile(file.name, bytes);
  }
}

// Interactive Image Crop drag handler
const cropStage = $("cropStage");
cropStage.addEventListener("pointerdown", (ev) => {
  if (currentTool?.id !== "img-crop") return;
  const rect = $("inputPreviewImg").getBoundingClientRect();
  const x = Math.max(0, Math.min(ev.clientX - rect.left, rect.width));
  const y = Math.max(0, Math.min(ev.clientY - rect.top, rect.height));
  cropDrag = { x0: x, y0: y, rect };
  cropStage.setPointerCapture(ev.pointerId);
});
cropStage.addEventListener("pointermove", (ev) => {
  if (!cropDrag) return;
  const { x0, y0, rect } = cropDrag;
  const x1 = Math.max(0, Math.min(ev.clientX - rect.left, rect.width));
  const y1 = Math.max(0, Math.min(ev.clientY - rect.top, rect.height));
  const lx = Math.min(x0, x1), ly = Math.min(y0, y1);
  const lw = Math.abs(x1 - x0), lh = Math.abs(y1 - y0);
  const box = $("cropRect");
  box.style.left = `${lx}px`; box.style.top = `${ly}px`;
  box.style.width = `${lw}px`; box.style.height = `${lh}px`;
  box.classList.remove("hidden");
  const img = $("inputPreviewImg");
  if (img.naturalWidth > 0 && lw > 2 && lh > 2) {
    const sx = img.naturalWidth / rect.width;
    const sy = img.naturalHeight / rect.height;
    $("argInput").value = `${Math.round(lx * sx)},${Math.round(ly * sy)},${Math.round(lw * sx)},${Math.round(lh * sy)}`;
  }
});
cropStage.addEventListener("pointerup", () => {
  if (!cropDrag) return;
  cropDrag = null;
  runCurrentTool();
});

// Event bindings
$("homeBtn").onclick = showCatalog;
$("backBtn").onclick = showCatalog;
$("searchInput").addEventListener("input", () => {
  if (currentTool) showCatalog();
  renderGrid();
});
document.addEventListener("keydown", (ev) => {
  if (ev.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") {
    ev.preventDefault();
    $("searchInput").focus();
  }
  if (ev.key === "Escape" && currentTool && !$("auditDialog").open) {
    showCatalog();
  }
});

$("runBtn").onclick = runCurrentTool;
$("sampleBtn").onclick = () => {
  if (!currentTool || currentTool.is_multi) return;
  resetFileUI();
  $("inputArea").value = currentTool.sample_input || "";
  $("argInput").value = currentTool.sample_arg || "";
  runCurrentTool();
};
$("clearBtn").onclick = () => {
  if (currentTool?.is_multi) {
    multiFiles = [];
    renderMultiFileList();
  } else {
    resetFileUI();
    $("inputArea").value = "";
  }
  $("outputArea").value = "";
  $("visualPreviewBox").classList.add("hidden");
  $("reportBanner").classList.add("hidden");
  lastBinaryOut = null;
  lastTextOut = null;
};
$("clearFileBtn").onclick = resetFileUI;
$("clearMultiBtn").onclick = () => { multiFiles = []; renderMultiFileList(); };

$("inputArea").addEventListener("input", () => { if ($("autoRunToggle").checked) runCurrentTool(); });
$("argInput").addEventListener("input", () => { if ($("autoRunToggle").checked) runCurrentTool(); });

$("fileInput").addEventListener("change", async (ev) => {
  await handleIncomingFiles(ev.target.files);
  ev.target.value = "";
});
$("multiFileInput").addEventListener("change", async (ev) => {
  await handleIncomingFiles(ev.target.files);
  ev.target.value = "";
});

const dz = $("dropZone");
dz.addEventListener("dragover", (ev) => { ev.preventDefault(); dz.classList.add("dragover"); });
dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
dz.addEventListener("drop", async (ev) => {
  ev.preventDefault();
  dz.classList.remove("dragover");
  await handleIncomingFiles(ev.dataTransfer?.files);
});

$("swapBtn").onclick = () => {
  if (lastBinaryOut) {
    setUploadedFile(`chained.${lastBinaryOut.ext}`, lastBinaryOut.bytes);
  } else {
    resetFileUI();
    $("inputArea").value = $("outputArea").value;
    runCurrentTool();
  }
};

$("copyBtn").onclick = async () => {
  const txt = $("outputArea").value;
  if (!txt) return;
  await navigator.clipboard.writeText(txt);
  $("copyBtn").textContent = "Copied!";
  setTimeout(() => ($("copyBtn").textContent = "Copy"), 1100);
};

$("downloadBtn").onclick = () => {
  if (lastBinaryOut) {
    const base = uploadedName ? uploadedName.replace(/\.[^.]+$/, "") : (currentTool?.id || "hemokit");
    triggerDownload(lastBinaryOut.bytes, `${base}-out.${lastBinaryOut.ext}`, lastBinaryOut.mime);
  } else {
    const ext = lastTextOut?.ext || "txt";
    const mime = lastTextOut?.mime || "text/plain";
    triggerDownload(enc.encode($("outputArea").value), `${currentTool?.id || "output"}.${ext}`, mime);
  }
};
$("downloadBinBtn").onclick = $("downloadBtn").onclick;

$("auditBadge").onclick = () => $("auditDialog").showModal();
$("closeAuditBtn").onclick = () => $("auditDialog").close();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").then(() => {
    const ob = $("offlineBadge");
    ob.className = "pill pill-ok";
    ob.textContent = "✓ Offline PWA Ready";
  }).catch(() => {
    $("offlineBadge").textContent = "Local File Mode";
  });
}

window.addEventListener("beforeinstallprompt", (ev) => {
  ev.preventDefault();
  deferredInstallPrompt = ev;
  $("installBtn").classList.remove("hidden");
});
$("installBtn").onclick = async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  $("installBtn").classList.add("hidden");
};

bootWasm().catch((err) => {
  $("auditBadge").className = "pill pill-err";
  $("auditBadge").textContent = "WASM Load Failed";
  console.error(err);
});
