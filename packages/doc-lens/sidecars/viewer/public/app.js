(function () {
  const DEEP_LINK_BASE = 'sidecar://windrise-doc-lens/viewer/';
  const DEEP_LINK_TEMPLATE = 'sidecar://windrise-doc-lens/viewer/?file=<encodedPath>';

  const I18N = {
    zh: {
      pickFile: '打开本地文件',
      copyLink: '复制深链',
      deepLinkCopied: '已复制 Windrise Doc Lens 深链接到剪贴板。',
      reveal: '目录定位',
      openExternal: '系统打开',
      outline: '目录',
      outlineTitle: '文档目录',
      fitWidth: '适合宽度',
      searchPlaceholder: '查找文本...',
      approveBtn: '授权并预览',
      cancelBtn: '取消',
      externalPrompt: '安全提示：该文档位于当前工作区外（{path}），是否授权本次会话只读预览？',
      emptyTitle: '暂无可预览的 Word / PDF 文档',
      emptyDesc:
        '将 .docx、.doc 或 .pdf 拖入此处，或点击上方「打开本地文件」离线预览；当前工作区与对话生成的文档也会自动同步到列表。',
      quoteBtn: '引用发给 AI',
      quoteSent: '已将选中内容引用发送到当前对话。',
      quoteUnavailable: '当前未连接活动对话，引用内容已复制到剪贴板。',
      dropText: '松开鼠标即可离线预览 Word / PDF',
      noMatches: '无匹配',
      fallbackTitle: '无法直接在面板内渲染此老式 .doc 文件',
      localSourceTag: '本地拖入',
      autoRefreshed: '检测到文档已更新，已自动热刷新。',
      loadFailed: '文档加载失败：',
      openExternalBtn: '用系统默认软件打开',
    },
    en: {
      pickFile: 'Open Local File',
      copyLink: 'Deep Link',
      deepLinkCopied: 'Copied Windrise Doc Lens deep link to clipboard.',
      reveal: 'Reveal',
      openExternal: 'Open App',
      outline: 'TOC',
      outlineTitle: 'Outline',
      fitWidth: 'Fit Width',
      searchPlaceholder: 'Search text...',
      approveBtn: 'Approve & Preview',
      cancelBtn: 'Cancel',
      externalPrompt: 'Security Notice: Document is outside active workspace ({path}). Authorize read-only preview for this session?',
      emptyTitle: 'No Word / PDF Document Selected',
      emptyDesc:
        'Drop a .docx, .doc, or .pdf here, or click "Open Local File" to preview offline. Workspace and chat artifact documents appear here automatically.',
      quoteBtn: 'Quote to AI',
      quoteSent: 'Quoted excerpt sent to the active conversation.',
      quoteUnavailable: 'No active Antigravity conversation attached; copied quote to clipboard.',
      dropText: 'Drop Word or PDF file to preview offline',
      noMatches: '0 hits',
      fallbackTitle: 'Cannot render legacy binary .doc inline',
      localSourceTag: 'Local drop',
      autoRefreshed: 'Document changed on disk; reloaded automatically.',
      loadFailed: 'Failed to load document: ',
      openExternalBtn: 'Open with Default App',
    },
  };

  const state = {
    lang: localStorage.getItem('windrise_doc_lens_lang') || ((navigator.language || '').startsWith('zh') ? 'zh' : 'en'),
    theme: localStorage.getItem('windrise_doc_lens_theme') || 'light',
    files: [],
    activeDoc: null,
    pendingExternal: null,
    pdfDoc: null,
    pdfScale: 'fit-width',
    pdfCurrentPage: 1,
    pdfTotalPages: 1,
    pdfSearchHits: [],
    pdfSearchIndex: -1,
    renderSeq: 0,
    statusTimer: null,
  };

  function buildDeepLink(filePath) {
    if (!filePath) return DEEP_LINK_BASE;
    const normalized = String(filePath).replace(/\\/g, '/');
    return DEEP_LINK_TEMPLATE.replace('<encodedPath>', encodeURIComponent(normalized));
  }

  function t(key, vars = {}) {
    const dict = I18N[state.lang] || I18N.en;
    let str = dict[key] ?? I18N.en[key] ?? key;
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
    return str;
  }

  function sidecarFetch(url, options = {}) {
    if (window.sidecar && typeof window.sidecar.fetch === 'function') {
      return window.sidecar.fetch(url, options);
    }
    return fetch(url, options);
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
  }

  function showStatusBanner(msg, timeoutMs = 3500) {
    const el = document.getElementById('status-banner');
    if (!el) return;
    clearTimeout(state.statusTimer);
    el.textContent = msg;
    el.hidden = false;
    if (timeoutMs > 0) {
      state.statusTimer = setTimeout(() => {
        el.hidden = true;
      }, timeoutMs);
    }
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes)) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(2)} MB`;
  }

  function applyStaticLabels() {
    document.getElementById('btn-pick-file').textContent = t('pickFile');
    document.getElementById('btn-copy-link').textContent = t('copyLink');
    document.getElementById('btn-reveal').textContent = t('reveal');
    document.getElementById('btn-open-external').textContent = t('openExternal');
    document.getElementById('btn-outline').textContent = t('outline');
    document.getElementById('outline-title').textContent = t('outlineTitle');
    document.getElementById('empty-title').textContent = t('emptyTitle');
    document.getElementById('empty-desc').textContent = t('emptyDesc');
    document.getElementById('btn-quote-ai').textContent = t('quoteBtn');
    document.getElementById('drop-overlay-text').textContent = t('dropText');
    document.getElementById('pdf-search').placeholder = t('searchPlaceholder');
    document.getElementById('btn-approve-external').textContent = t('approveBtn');
    document.getElementById('btn-dismiss-external').textContent = t('cancelBtn');
    document.getElementById('btn-lang').textContent = state.lang === 'zh' ? 'EN' : '中文';
    const fitOpt = document.querySelector('#zoom-select option[value="fit-width"]');
    if (fitOpt) fitOpt.textContent = t('fitWidth');
  }

  function hideAllViewContainers() {
    document.getElementById('empty-state').hidden = true;
    document.getElementById('pdf-container').hidden = true;
    document.getElementById('docx-container').hidden = true;
    document.getElementById('doc-html-container').hidden = true;
    document.getElementById('fallback-container').hidden = true;
  }

  function renderFileDropdown() {
    const select = document.getElementById('doc-select');
    select.textContent = '';
    if (state.files.length === 0 && !state.activeDoc?.localBuffer) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = t('emptyTitle');
      select.appendChild(opt);
      return;
    }
    if (state.activeDoc?.localBuffer) {
      const opt = document.createElement('option');
      opt.value = '__local__';
      opt.textContent = `[${t('localSourceTag')}] ${state.activeDoc.name}`;
      opt.selected = true;
      select.appendChild(opt);
    }
    for (const file of state.files) {
      const opt = document.createElement('option');
      opt.value = file.path;
      opt.textContent = `${file.name} (${formatBytes(file.size)})`;
      if (state.activeDoc && !state.activeDoc.localBuffer && state.activeDoc.path === file.path) {
        opt.selected = true;
      }
      select.appendChild(opt);
    }
  }

  function updateToolbarForActiveDoc() {
    const controls = document.getElementById('viewer-controls');
    const pdfNav = document.getElementById('pdf-nav');
    const searchGroup = document.getElementById('search-group');
    const btnCopyLink = document.getElementById('btn-copy-link');
    const btnReveal = document.getElementById('btn-reveal');
    const btnOpenExt = document.getElementById('btn-open-external');
    const metaPill = document.getElementById('doc-meta-pill');

    if (!state.activeDoc) {
      controls.hidden = true;
      btnCopyLink.hidden = true;
      btnReveal.hidden = true;
      btnOpenExt.hidden = true;
      return;
    }

    controls.hidden = false;
    const isLocalDrop = Boolean(state.activeDoc.localBuffer);
    btnCopyLink.hidden = isLocalDrop;
    btnReveal.hidden = isLocalDrop;
    btnOpenExt.hidden = isLocalDrop;

    const isPdf = state.activeDoc.ext === '.pdf' || Boolean(state.pdfDoc);
    pdfNav.hidden = !isPdf;
    searchGroup.hidden = !isPdf;
    metaPill.textContent = `${state.activeDoc.ext.toUpperCase()} · ${formatBytes(state.activeDoc.size)}`;
  }

  async function renderPdfBytes(arrayBuffer, seq) {
    if (!window.pdfjsLib) {
      throw new Error('pdfjsLib unavailable');
    }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.js';
    const loadingTask = window.pdfjsLib.getDocument({
      data: arrayBuffer,
      cMapUrl: '/vendor/cmaps/',
      cMapPacked: true,
    });
    const pdf = await loadingTask.promise;
    if (seq !== state.renderSeq) {
      await pdf.destroy();
      return;
    }

    state.pdfDoc = pdf;
    state.pdfTotalPages = pdf.numPages;
    state.pdfCurrentPage = 1;
    document.getElementById('page-total').textContent = String(pdf.numPages);
    document.getElementById('page-input').max = String(pdf.numPages);
    document.getElementById('page-input').value = '1';

    await buildPdfOutline(pdf);
    await renderAllPdfPages(pdf, seq);
    updateToolbarForActiveDoc();
  }

  async function buildPdfOutline(pdf) {
    const outlineList = document.getElementById('outline-list');
    outlineList.textContent = '';
    try {
      const outline = await pdf.getOutline();
      if (!outline || outline.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'muted';
        empty.style.padding = '8px';
        empty.textContent = state.lang === 'zh' ? '此 PDF 无目录大纲' : 'No outline in PDF';
        outlineList.appendChild(empty);
        return;
      }

      async function addItems(items, depth) {
        for (const item of items) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'outline-item';
          btn.style.paddingLeft = `${8 + depth * 12}px`;
          btn.textContent = item.title || '(Untitled)';
          btn.addEventListener('click', async () => {
            try {
              let dest = item.dest;
              if (typeof dest === 'string') {
                dest = await pdf.getDestination(dest);
              }
              if (Array.isArray(dest) && dest[0]) {
                const idx = await pdf.getPageIndex(dest[0]);
                scrollToPdfPage(idx + 1);
              }
            } catch {
              // Ignore malformed outline destination
            }
          });
          outlineList.appendChild(btn);
          if (Array.isArray(item.items) && item.items.length > 0 && depth < 3) {
            await addItems(item.items, depth + 1);
          }
        }
      }
      await addItems(outline, 0);
    } catch {
      // Ignore outline errors
    }
  }

  async function renderAllPdfPages(pdf, seq) {
    const container = document.getElementById('pdf-container');
    container.textContent = '';
    container.hidden = false;

    const stageWidth = Math.max(280, document.getElementById('viewer-stage').clientWidth - 48);
    const dpr = window.devicePixelRatio || 1;

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
      if (seq !== state.renderSeq) return;
      const page = await pdf.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale =
        state.pdfScale === 'fit-width'
          ? Math.max(0.5, Math.min(2.4, stageWidth / baseViewport.width))
          : Number(state.pdfScale) || 1;
      const viewport = page.getViewport({ scale });

      const wrap = document.createElement('div');
      wrap.className = 'pdf-page-wrap';
      wrap.dataset.pageNumber = String(pageNum);
      wrap.style.width = `${Math.floor(viewport.width)}px`;
      wrap.style.height = `${Math.floor(viewport.height)}px`;

      const badge = document.createElement('span');
      badge.className = 'pdf-page-badge';
      badge.textContent = `${pageNum} / ${pdf.numPages}`;
      wrap.appendChild(badge);

      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;
      wrap.appendChild(canvas);

      const textLayerDiv = document.createElement('div');
      textLayerDiv.className = 'textLayer';
      textLayerDiv.style.width = `${Math.floor(viewport.width)}px`;
      textLayerDiv.style.height = `${Math.floor(viewport.height)}px`;
      wrap.appendChild(textLayerDiv);

      container.appendChild(wrap);

      const ctx = canvas.getContext('2d');
      await page.render({
        canvasContext: ctx,
        viewport,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null,
      }).promise;

      try {
        const textContent = await page.getTextContent();
        if (window.pdfjsLib.renderTextLayer) {
          await window.pdfjsLib.renderTextLayer({
            textContentSource: textContent,
            container: textLayerDiv,
            viewport,
            textDivs: [],
          }).promise;
        }
      } catch {
        // Text layer failure shouldn't hide rendered canvas
      }
    }
  }

  function scrollToPdfPage(pageNum) {
    const clamped = Math.max(1, Math.min(state.pdfTotalPages, Number(pageNum) || 1));
    state.pdfCurrentPage = clamped;
    document.getElementById('page-input').value = String(clamped);
    const el = document.querySelector(`.pdf-page-wrap[data-page-number="${clamped}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function applyDocxZoom() {
    const el = document.getElementById('docx-container');
    if (el.hidden) return;
    if (state.pdfScale === 'fit-width') {
      el.style.transform = '';
      return;
    }
    const scale = Number(state.pdfScale) || 1;
    el.style.transform = scale === 1 ? '' : `scale(${scale})`;
  }

  async function renderDocxBytes(arrayBuffer, seq) {
    if (!window.docx || typeof window.docx.renderAsync !== 'function') {
      throw new Error('docx-preview unavailable');
    }
    const container = document.getElementById('docx-container');
    container.textContent = '';
    container.hidden = false;
    await window.docx.renderAsync(arrayBuffer, container, null, {
      inWrapper: true,
      ignoreWidth: false,
      ignoreHeight: false,
      breakPages: true,
      useBase64URL: true,
    });
    if (seq !== state.renderSeq) return;
    applyDocxZoom();
  }

  function renderLegacyDocFallback(reason) {
    const el = document.getElementById('fallback-container');
    el.textContent = '';
    el.hidden = false;

    const icon = document.createElement('div');
    icon.className = 'empty-icon';
    icon.textContent = '📝';
    const title = document.createElement('h3');
    title.textContent = t('fallbackTitle');
    const p = document.createElement('p');
    p.textContent = reason;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary';
    btn.textContent = t('openExternalBtn');
    btn.addEventListener('click', () => openExternalCurrent(false));

    el.append(icon, title, p, btn);
  }

  async function loadAndRenderActiveDoc() {
    const doc = state.activeDoc;
    if (!doc) {
      hideAllViewContainers();
      document.getElementById('empty-state').hidden = false;
      updateToolbarForActiveDoc();
      return;
    }

    const seq = ++state.renderSeq;
    state.pdfDoc = null;
    state.pdfSearchHits = [];
    state.pdfSearchIndex = -1;
    document.getElementById('search-status').textContent = '';
    document.getElementById('outline-drawer').hidden = true;
    hideAllViewContainers();
    updateToolbarForActiveDoc();

    try {
      if (doc.localBuffer) {
        if (doc.ext === '.pdf') {
          await renderPdfBytes(doc.localBuffer.slice(0), seq);
        } else if (doc.ext === '.docx') {
          await renderDocxBytes(doc.localBuffer.slice(0), seq);
        } else {
          renderLegacyDocFallback(t('fallbackTitle'));
        }
        return;
      }

      const res = await sidecarFetch(`/api/file?path=${encodeURIComponent(doc.path)}`);
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || `HTTP ${res.status}`);
      }

      if (doc.ext === '.pdf') {
        const buf = await res.arrayBuffer();
        await renderPdfBytes(buf, seq);
      } else if (doc.ext === '.docx') {
        const buf = await res.arrayBuffer();
        await renderDocxBytes(buf, seq);
      } else if (doc.ext === '.doc') {
        const payload = await res.json();
        if (seq !== state.renderSeq) return;
        if (payload.mode === 'html' && window.DOMPurify) {
          const box = document.getElementById('doc-html-container');
          box.innerHTML = window.DOMPurify.sanitize(payload.html || '');
          box.hidden = false;
        } else if (payload.mode === 'pdf' && payload.pdfBase64) {
          const bin = Uint8Array.from(atob(payload.pdfBase64), (c) => c.charCodeAt(0));
          await renderPdfBytes(bin.buffer, seq);
        } else {
          renderLegacyDocFallback(payload.reason || t('fallbackTitle'));
        }
      }
    } catch (err) {
      if (seq === state.renderSeq) {
        showStatusBanner(`${t('loadFailed')}${err.message || err}`, 6000);
        document.getElementById('empty-state').hidden = false;
      }
    }
  }

  function showExternalPendingBanner(pending) {
    state.pendingExternal = pending;
    const banner = document.getElementById('external-banner');
    const text = document.getElementById('external-banner-text');
    if (!pending) {
      banner.hidden = true;
      return;
    }
    text.textContent = t('externalPrompt', { path: pending.path });
    banner.hidden = false;
  }

  async function refreshFileList({ deepLinkFile = null, selectNewestIfEmpty = true } = {}) {
    const url = deepLinkFile ? `/api/files?file=${encodeURIComponent(deepLinkFile)}` : '/api/files';
    const res = await sidecarFetch(url);
    if (!res.ok) return;
    const data = await res.json();
    state.files = Array.isArray(data.files) ? data.files : [];

    if (data.externalPending) {
      showExternalPendingBanner(data.externalPending);
    }

    if (data.selectedFile) {
      state.activeDoc = data.selectedFile;
      renderFileDropdown();
      await loadAndRenderActiveDoc();
      return;
    }

    if (data.fileError) {
      showStatusBanner(`${t('loadFailed')}${data.fileError}`, 5000);
    }

    if (selectNewestIfEmpty && !state.activeDoc && state.files.length > 0 && !data.externalPending) {
      state.activeDoc = state.files[0];
      renderFileDropdown();
      await loadAndRenderActiveDoc();
      return;
    }

    renderFileDropdown();
    updateToolbarForActiveDoc();
  }

  async function openExternalCurrent(reveal) {
    if (!state.activeDoc || state.activeDoc.localBuffer) return;
    await sidecarFetch('/api/open-external', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: state.activeDoc.path, reveal: Boolean(reveal) }),
    });
  }

  function runPdfTextSearch(direction = 1) {
    const query = document.getElementById('pdf-search').value.trim().toLowerCase();
    for (const old of document.querySelectorAll('.textLayer .search-hit')) {
      old.classList.remove('search-hit');
    }
    state.pdfSearchHits = [];
    if (!query) {
      document.getElementById('search-status').textContent = '';
      return;
    }

    const spans = document.querySelectorAll('.textLayer span');
    for (const span of spans) {
      if ((span.textContent || '').toLowerCase().includes(query)) {
        span.classList.add('search-hit');
        state.pdfSearchHits.push(span);
      }
    }

    if (state.pdfSearchHits.length === 0) {
      document.getElementById('search-status').textContent = t('noMatches');
      return;
    }

    state.pdfSearchIndex =
      (state.pdfSearchIndex + direction + state.pdfSearchHits.length) % state.pdfSearchHits.length;
    const target = state.pdfSearchHits[state.pdfSearchIndex];
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    document.getElementById('search-status').textContent =
      `${state.pdfSearchIndex + 1}/${state.pdfSearchHits.length}`;
  }

  function updateQuoteBar() {
    const sel = window.getSelection();
    const text = sel ? sel.toString().trim() : '';
    const bar = document.getElementById('quote-bar');
    if (!text || !state.activeDoc) {
      bar.hidden = true;
      return;
    }
    document.getElementById('quote-preview').textContent = text;
    bar.hidden = false;
  }

  async function sendQuoteToAi() {
    const sel = window.getSelection();
    const excerpt = sel ? sel.toString().trim() : '';
    if (!excerpt || !state.activeDoc) return;

    const location = state.pdfDoc ? `p.${state.pdfCurrentPage}` : 'excerpt';
    const message = `> [Windrise Doc Lens] ${state.activeDoc.name} (${location})\n${excerpt
      .split(/\r?\n/)
      .slice(0, 40)
      .map((l) => `> ${l}`)
      .join('\n')}`;

    try {
      if (window.sidecar?.agent?.sendMessage && window.sidecar.conversationId) {
        await window.sidecar.agent.sendMessage(message);
        showStatusBanner(t('quoteSent'));
        document.getElementById('quote-bar').hidden = true;
        return;
      }
      const bridgeRes = await sidecarFetch('/_sidecar/send-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: window.sidecar?.conversationId || undefined,
          message,
          file: state.activeDoc.name,
          location,
          excerpt,
        }),
      });
      if (bridgeRes.ok) {
        showStatusBanner(t('quoteSent'));
        document.getElementById('quote-bar').hidden = true;
        return;
      }
      const res = await sidecarFetch('/api/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file: state.activeDoc.name, location, excerpt }),
      });
      if (res.ok) {
        showStatusBanner(t('quoteSent'));
        document.getElementById('quote-bar').hidden = true;
        return;
      }
    } catch {
      // Fallback to clipboard below
    }

    try {
      await navigator.clipboard.writeText(message);
    } catch {
      // Ignore clipboard error
    }
    showStatusBanner(t('quoteUnavailable'));
    document.getElementById('quote-bar').hidden = true;
  }

  function openLocalFileObject(file) {
    if (!file) return;
    const ext = (file.name.match(/\.[^.]+$/)?.[0] || '').toLowerCase();
    if (!['.docx', '.doc', '.pdf'].includes(ext)) {
      showStatusBanner(`${t('loadFailed')}${file.name}`, 4000);
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      state.activeDoc = {
        path: file.name,
        name: file.name,
        ext,
        size: file.size,
        mtimeMs: file.lastModified || Date.now(),
        localBuffer: reader.result,
      };
      renderFileDropdown();
      await loadAndRenderActiveDoc();
    };
    reader.readAsArrayBuffer(file);
  }

  function bindEvents() {
    document.getElementById('btn-lang').addEventListener('click', () => {
      state.lang = state.lang === 'zh' ? 'en' : 'zh';
      localStorage.setItem('windrise_doc_lens_lang', state.lang);
      applyStaticLabels();
      renderFileDropdown();
    });

    document.getElementById('btn-theme').addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('windrise_doc_lens_theme', state.theme);
      applyTheme();
    });

    document.getElementById('btn-copy-link').addEventListener('click', async () => {
      if (!state.activeDoc || state.activeDoc.localBuffer) return;
      const link = buildDeepLink(state.activeDoc.path);
      try {
        await navigator.clipboard.writeText(link);
        showStatusBanner(t('deepLinkCopied'));
      } catch {
        showStatusBanner(link, 5000);
      }
    });

    document.getElementById('doc-select').addEventListener('change', async (e) => {
      const val = e.target.value;
      if (!val || val === '__local__') return;
      const found = state.files.find((f) => f.path === val);
      if (found) {
        state.activeDoc = found;
        await loadAndRenderActiveDoc();
      }
    });

    document.getElementById('btn-refresh').addEventListener('click', () => {
      void refreshFileList({ selectNewestIfEmpty: false });
    });

    document.getElementById('btn-pick-file').addEventListener('click', () => {
      document.getElementById('file-input').click();
    });

    document.getElementById('file-input').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) openLocalFileObject(file);
      e.target.value = '';
    });

    document.getElementById('btn-reveal').addEventListener('click', () => void openExternalCurrent(true));
    document.getElementById('btn-open-external').addEventListener('click', () => void openExternalCurrent(false));

    document.getElementById('btn-approve-external').addEventListener('click', async () => {
      if (!state.pendingExternal) return;
      const pending = state.pendingExternal;
      const res = await sidecarFetch('/api/approve-external', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: pending.path,
          token: pending.approvalToken,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && data.file) {
          showExternalPendingBanner(null);
          state.activeDoc = data.file;
          await refreshFileList({ selectNewestIfEmpty: false });
          await loadAndRenderActiveDoc();
        }
      }
    });

    document.getElementById('btn-dismiss-external').addEventListener('click', () => {
      showExternalPendingBanner(null);
    });

    document.getElementById('btn-outline').addEventListener('click', () => {
      const drawer = document.getElementById('outline-drawer');
      drawer.hidden = !drawer.hidden;
    });
    document.getElementById('btn-close-outline').addEventListener('click', () => {
      document.getElementById('outline-drawer').hidden = true;
    });

    document.getElementById('btn-prev').addEventListener('click', () => scrollToPdfPage(state.pdfCurrentPage - 1));
    document.getElementById('btn-next').addEventListener('click', () => scrollToPdfPage(state.pdfCurrentPage + 1));
    document.getElementById('page-input').addEventListener('change', (e) => scrollToPdfPage(e.target.value));

    const zoomSelect = document.getElementById('zoom-select');
    zoomSelect.addEventListener('change', async () => {
      state.pdfScale = zoomSelect.value;
      if (state.pdfDoc) {
        const seq = ++state.renderSeq;
        await renderAllPdfPages(state.pdfDoc, seq);
      } else {
        applyDocxZoom();
      }
    });

    function stepZoom(delta) {
      const steps = ['0.75', '1', '1.25', '1.5', '2'];
      const curr = state.pdfScale === 'fit-width' ? '1' : String(state.pdfScale);
      const idx = Math.max(0, steps.indexOf(curr));
      const next = steps[Math.max(0, Math.min(steps.length - 1, idx + delta))];
      zoomSelect.value = next;
      zoomSelect.dispatchEvent(new Event('change'));
    }

    document.getElementById('btn-zoom-out').addEventListener('click', () => stepZoom(-1));
    document.getElementById('btn-zoom-in').addEventListener('click', () => stepZoom(1));

    document.getElementById('pdf-search').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') runPdfTextSearch(e.shiftKey ? -1 : 1);
    });
    document.getElementById('btn-search-next').addEventListener('click', () => runPdfTextSearch(1));
    document.getElementById('btn-search-prev').addEventListener('click', () => runPdfTextSearch(-1));

    document.addEventListener('selectionchange', updateQuoteBar);
    document.getElementById('btn-quote-ai').addEventListener('click', () => void sendQuoteToAi());

    const dropOverlay = document.getElementById('drop-overlay');
    let dragCounter = 0;
    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragCounter += 1;
      dropOverlay.hidden = false;
    });
    window.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) dropOverlay.hidden = true;
    });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragCounter = 0;
      dropOverlay.hidden = true;
      const file = e.dataTransfer?.files?.[0];
      if (file) openLocalFileObject(file);
    });
  }

  function startAutoRefreshPolling() {
    setInterval(async () => {
      const doc = state.activeDoc;
      if (!doc || doc.localBuffer || document.hidden) return;
      try {
        const res = await sidecarFetch(`/api/meta?path=${encodeURIComponent(doc.path)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (
          data?.file &&
          (data.file.mtimeMs !== doc.mtimeMs || data.file.size !== doc.size)
        ) {
          state.activeDoc = data.file;
          await loadAndRenderActiveDoc();
          showStatusBanner(t('autoRefreshed'));
        }
      } catch {
        // Ignore transient polling errors
      }
    }, 2000);
  }

  async function init() {
    applyTheme();
    applyStaticLabels();
    bindEvents();

    const params = new URLSearchParams(window.location.search);
    const deepLinkFile = params.get('file');

    if (window.sidecar && typeof window.sidecar.getWorkspaceUris === 'function') {
      try {
        const uris = await window.sidecar.getWorkspaceUris();
        if (Array.isArray(uris) && uris.length > 0) {
          await sidecarFetch('/api/sync-workspaces', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ workspaceUris: uris }),
          });
        }
      } catch {
        // Ignore workspace sync errors
      }

      if (typeof window.sidecar.onWorkspaceChange === 'function') {
        window.sidecar.onWorkspaceChange(async (nextUris) => {
          try {
            await sidecarFetch('/api/sync-workspaces', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ workspaceUris: nextUris }),
            });
            await refreshFileList({ selectNewestIfEmpty: false });
          } catch {
            // Ignore
          }
        });
      }
    }

    await refreshFileList({ deepLinkFile, selectNewestIfEmpty: true });
    startAutoRefreshPolling();
  }

  void init();
})();
