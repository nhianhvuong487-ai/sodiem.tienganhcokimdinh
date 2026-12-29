/* Sổ điểm học sinh – lưu dữ liệu trong localStorage của trình duyệt */
(function () {
  'use strict';

  const STORAGE_KEY = 'so-diem-data-v1';
  const UI_KEY = 'so-diem-ui-v1';
  const DEFAULT_SESSIONS = 10;

  const DEFAULT_CLASSES = [
    { id: '7', name: 'Lớp 7' },
    { id: '8', name: 'Lớp 8' },
    { id: '9.1', name: '9.1', group: 'Lớp 9' },
    { id: '9.2', name: '9.2', group: 'Lớp 9' },
    { id: '9.S', name: '9.S', group: 'Lớp 9' },
    { id: 'ielts', name: 'Lớp IELTS', notes: [
      { key: 'btvn', label: 'Ghi chú kiểm tra BTVN' },
      { key: 'ktdg', label: 'Nội dung bài KT đầu giờ' },
    ] },
  ];
  // Danh sách lớp có thể thêm / xoá (lưu trong state.config, đồng bộ qua doc "_config")
  let CLASSES = DEFAULT_CLASSES.map(c => Object.assign({}, c));
  // Link riêng theo khối: ?lop=78 (lớp 7 + 8) hoặc ?lop=9 (các lớp 9). Không có → tất cả các lớp
  const SITE = (() => { const v = (new URLSearchParams(location.search).get('lop') || '').replace(/\D/g, ''); return v === '78' || v === '9' ? v : ''; })();
  const SITE_NAME = SITE === '78' ? 'Lớp 7 + 8' : SITE === '9' ? 'Các lớp 9' : '';
  function inSite(c) {
    if (!SITE) return true;
    const m = String(c.group || c.name || c.id).match(/\d+/);
    const n = m ? Number(m[0]) : NaN;
    return SITE === '78' ? (n === 7 || n === 8) : n === 9;
  }
  /** Các lớp hiện trên link này */
  function siteClasses() { return CLASSES.filter(inSite); }
  function fixCls() { const v = siteClasses(); if (!v.some(c => c.id === ui.cls)) { ui.cls = v.length ? v[0].id : ui.cls; ui.session = 'all'; } }
  let TRASH = [];   // lớp đã xoá – vẫn giữ dữ liệu, khôi phục được
  const CONFIG_DOC = '_config';
  // Vai trò: phụ huynh chỉ xem điểm của con; giáo viên nhập mật khẩu để sửa
  const TEACHER_PASSWORD = '2026';
  const ROLE_KEY = 'so-diem-role', PARENT_KEY = 'so-diem-parent';
  let PARENT = null;               // {cid, stId} khi đang ở chế độ phụ huynh
  let dataReady = false;
  const readyCbs = [];

  const SHEETS = [
    { id: 'trenlop', name: 'Điểm trên lớp', type: 'sessions' },
    { id: 'khaosat', name: 'Điểm khảo sát', type: 'sessions', target: true },
    { id: 'nhanxet', name: 'Nhận xét', type: 'review' },
    { id: 'kehoach', name: 'Kế hoạch IELTS', type: 'plan' },
  ];

  // Các cột nhỏ mặc định trong mỗi buổi (có thể thêm / xoá trên giao diện)
  const DEFAULT_COLS = [
    { key: 'dd', label: 'Điểm danh', type: 'attend' },
    { key: 'btvn', label: 'BTVN', type: 'check' },
    { key: 'chepnghe', label: 'Chép nghe', type: 'check' },
    { key: 'chepphat', label: 'Chép phạt', type: 'check' },
    { key: 'nghe', label: 'Điểm nghe', type: 'score' },
    { key: 'tumoi', label: 'Điểm từ mới', type: 'score' },
    { key: 'kttt', label: 'Điểm kiến thức trọng tâm', type: 'score' },
    { key: 'ktdg', label: 'Điểm KT đầu giờ', type: 'score' },
  ];

  // Sheet khảo sát mặc định: theo tháng, mỗi tháng Điểm nghe – Điểm nói – Điểm bài làm
  const KS_MONTHS = [8, 9, 10, 11, 12];
  const KS_COLS = [
    { key: 'nghe', label: 'Điểm nghe', type: 'score', noTarget: true },
    { key: 'noi', label: 'Điểm nói', type: 'score', noTarget: true },
    { key: 'bailam', label: 'Điểm bài làm', type: 'score' },
  ];

  // Mỗi buổi một màu (sắc độ HSL)
  const SESSION_HUES = [215, 190, 160, 235, 200, 172, 145, 250, 205, 182, 225, 135];

  const FONTS = [
    { name: 'Be Vietnam Pro', css: "'Be Vietnam Pro', system-ui, sans-serif" },
    { name: 'Nunito', css: "'Nunito', system-ui, sans-serif" },
    { name: 'Quicksand', css: "'Quicksand', system-ui, sans-serif" },
    { name: 'Lexend', css: "'Lexend', system-ui, sans-serif" },
    { name: 'Montserrat', css: "'Montserrat', system-ui, sans-serif" },
    { name: 'Inter', css: "'Inter', system-ui, sans-serif" },
    { name: 'Roboto', css: "'Roboto', system-ui, sans-serif" },
    { name: 'Arial', css: 'Arial, Helvetica, sans-serif' },
    { name: 'Times New Roman', css: "'Times New Roman', Times, serif" },
  ];
  const SIZES = [12, 13, 14, 15, 16, 18, 20];

  const SKILLS = ['', 'Listening', 'Reading', 'Writing', 'Speaking', 'Vocabulary', 'Grammar', 'Mock test', 'Khác'];

  // ---------- State ----------
  let state = load(STORAGE_KEY) || { classes: {} };
  if (!state.classes) state.classes = {};
  const ui = Object.assign({ cls: '7', sheet: 'trenlop', session: 'all', font: FONTS[0].name, size: 14 }, load(UI_KEY) || {});
  applyConfig(state.config);
  if (!state.config) state.config = { classes: clone(CLASSES), trash: clone(TRASH) };
  fixCls();

  function applyConfig(cfg) {
    if (cfg && Array.isArray(cfg.classes)) {
      CLASSES = cfg.classes.map(c => Object.assign({}, c));
      TRASH = Array.isArray(cfg.trash) ? cfg.trash.map(c => Object.assign({}, c)) : [];
    } else {
      CLASSES = DEFAULT_CLASSES.map(c => Object.assign({}, c));
      TRASH = [];
    }
  }
  function configObj() { return { classes: clone(CLASSES), trash: clone(TRASH) }; }
  function saveConfig() {
    state.config = configObj();
    sync(COL_CLASSES, CONFIG_DOC, ['classes'], state.config.classes);
    sync(COL_CLASSES, CONFIG_DOC, ['trash'], state.config.trash);
    save();
  }
  if (!ui.reviewMonths || typeof ui.reviewMonths !== 'object') ui.reviewMonths = {};
  validSheet();

  /** Sheet điểm trên lớp của tháng hiện tại (theo lịch); chưa có thì tháng gần nhất trước đó */
  function currentMonthSheet(cid) {
    const now = new Date().getMonth() + 1;
    const list = scoreSheetsOf(cid).map(m => ({ m, n: monthNo(m.name) }));
    const same = list.find(x => x.n === now);
    if (same) return same.m;
    // tháng gần nhất trước tháng hiện tại (tính vòng năm học: tháng 8 → tháng 7 năm sau)
    const order = n => (n - 8 + 12) % 12;
    const before = list.filter(x => x.n !== null && order(x.n) < order(now)).sort((a, b) => order(b.n) - order(a.n));
    return before.length ? before[0].m : list[list.length - 1].m;
  }
  function pickCurrentMonth() {
    const m = currentMonthSheet(ui.cls);
    if (m && m.id !== ui.sheet) { ui.sheet = m.id; ui.session = 'all'; saveUI(); }
  }

  function load(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }
  let saveTimer = null;
  function save() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 250); }
  function saveNow() {
    clearTimeout(saveTimer);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { alert('Không lưu được dữ liệu: ' + e.message); }
  }
  function saveUI() { try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch (e) { /* ignore */ } }
  window.addEventListener('beforeunload', () => { saveNow(); flush(); });

  // ---------- Đồng bộ chung qua Firebase (xem cloud.js) ----------
  // Firestore: collection "sodiem_classes" (doc = lớp, chứa danh sách HS)
  //            collection "sodiem_sheets"  (doc = "<lớp>__<sheet>", chứa điểm)
  const COL_CLASSES = 'sodiem_classes';
  const COL_SHEETS = 'sodiem_sheets';
  let cloud = null;
  let cloudReady = false;  // đã tải xong dữ liệu chung
  const pending = {};      // thay đổi chưa gửi: "col\u0001id" -> [[path, value], ...]
  const remote = {};       // bản dữ liệu mới nhất từ máy chủ: "col\u0001id" -> object
  let flushTimer = null;
  let inflight = 0;

  function clone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  function sheetDocId(cid, sid) { return cid + '__' + sid; }
  function setPath(obj, path, value, del) {
    let o = obj;
    for (let i = 0; i < path.length - 1; i++) {
      if (!o[path[i]] || typeof o[path[i]] !== 'object' || Array.isArray(o[path[i]])) o[path[i]] = {};
      o = o[path[i]];
    }
    const last = path[path.length - 1];
    if (value === undefined && !del) delete o[last];
    else o[last] = value;
  }

  // ---------- Hoàn tác / Làm lại ----------
  // Mỗi thay đổi của mình đều đi qua sync(col, id, path, value). Ta ghi lại đường dẫn đã sửa,
  // so với bản chụp "baseline" (trạng thái trước khi sửa) để biết giá trị cũ / mới.
  // Hoàn tác chỉ trả lại đúng các ô mình đã sửa, không đụng tới thay đổi của người khác.
  const UNDO_LIMIT = 100;
  let undoStack = [], redoStack = [];
  let baseline = null;          // bản chụp state trước thao tác đang mở
  let touched = null;           // Map "col|id|path" -> {col, id, path}
  let undoTimer = null;
  let replaying = false;

  function undoTouch(col, id, path) {
    if (replaying) return;
    if (!touched) touched = new Map();
    const k = col + '\u0001' + id + '\u0001' + path.join('\u0001');
    if (!touched.has(k)) touched.set(k, { col, id, path: path.slice(), view: { cls: ui.cls, sheet: ui.sheet } });
    clearTimeout(undoTimer);
    undoTimer = setTimeout(commitUndo, 800);
    updateUndoButtons();
  }
  function takeBaseline() { if (!touched) baseline = clone(state); }

  /** Đọc / ghi giá trị theo (col, id, path) trên một bản state bất kỳ */
  function locate(root, col, id) {
    if (col === COL_SHEETS) {
      const i = id.lastIndexOf('__');
      const cid = id.slice(0, i), sid = id.slice(i + 2);
      const c = root.classes[cid] || (root.classes[cid] = { students: [], sheets: {} });
      if (!c.sheets) c.sheets = {};
      return { kind: 'sheet', obj: c.sheets[sid] || (c.sheets[sid] = {}) };
    }
    if (id === CONFIG_DOC) return { kind: 'config', obj: root.config || (root.config = { classes: clone(DEFAULT_CLASSES), trash: [] }) };
    const c = root.classes[id] || (root.classes[id] = { students: [], sheets: {} });
    if (!c.students) c.students = [];
    return { kind: 'class', obj: c };
  }
  function getAt(root, col, id, path) {
    const L = locate(root, col, id);
    if (L.kind === 'class') {
      if (path[0] !== 'students') return undefined;
      const st = L.obj.students.find(s => s.id === path[1]);
      if (!st) return undefined;
      if (path.length === 2) return { name: st.name, order: st.order || 0 };
      return st[path[2]];
    }
    let o = L.obj;
    for (const k of path) { if (o == null || typeof o !== 'object') return undefined; o = o[k]; }
    return clone(o);
  }
  function setAt(root, col, id, path, value) {
    const L = locate(root, col, id);
    if (L.kind === 'class') {
      if (path[0] !== 'students') return;
      const list = L.obj.students;
      let st = list.find(s => s.id === path[1]);
      if (path.length === 2) {
        if (value === undefined) { L.obj.students = list.filter(s => s.id !== path[1]); return; }
        if (!st) { st = { id: path[1] }; list.push(st); }
        st.name = value.name; st.order = value.order;
      } else {
        if (!st) return;
        if (value === undefined) delete st[path[2]]; else st[path[2]] = value;
      }
      L.obj.students.sort((a, b) => (a.order || 0) - (b.order || 0));
      return;
    }
    setPath(L.obj, path, clone(value));
  }

  function commitUndo() {
    clearTimeout(undoTimer);
    if (!touched) return;
    const ops = [];
    let view = null;
    touched.forEach(t => {
      const before = baseline ? getAt(baseline, t.col, t.id, t.path) : undefined;
      const after = getAt(state, t.col, t.id, t.path);
      if (JSON.stringify(before) !== JSON.stringify(after)) ops.push({ col: t.col, id: t.id, path: t.path, before, after });
      if (!view) view = t.view;
    });
    touched = null;
    baseline = clone(state);
    if (!ops.length) return;
    undoStack.push({ ops, view, label: undoLabel(ops) });
    if (undoStack.length > UNDO_LIMIT) undoStack.shift();
    redoStack = [];
    updateUndoButtons();
  }
  function undoLabel(ops) {
    const p = ops[0].path[0], n = ops.length;
    if (ops[0].id === CONFIG_DOC) return 'thay đổi lớp';
    if (p === 'students') return n > 2 ? 'thay đổi danh sách học sinh' : 'sửa học sinh';
    if (p === 'cols') return 'thay đổi cột';
    if (p === 'sessions') return 'thay đổi buổi';
    if (p === 'rows') return 'sửa kế hoạch';
    if (p === 'notes') return 'sửa ghi chú';
    if (p === 'items') return 'sửa nhận xét';
    if (p === 'targets') return 'sửa điểm mục tiêu';
    if (p === 'totals') return 'sửa tổng số câu';
    return n > 1 ? `sửa ${n} ô` : 'sửa ô';
  }
  function replay(entry, which) {
    replaying = true;
    // áp dụng ngược thứ tự khi hoàn tác để các thao tác nhiều bước trả về đúng
    const ops = which === 'before' ? entry.ops.slice().reverse() : entry.ops;
    ops.forEach(op => {
      setAt(state, op.col, op.id, op.path, op[which]);
      sync(op.col, op.id, op.path, op[which]);
    });
    replaying = false;
    if (ops.some(op => op.id === CONFIG_DOC && op.col === COL_CLASSES)) applyConfig(state.config);
    baseline = clone(state);
    save();
    if (entry.view) {
      const okCls = CLASSES.some(c => c.id === entry.view.cls);
      if (okCls) ui.cls = entry.view.cls;
      ui.sheet = entry.view.sheet;
    }
    fixCls();
    saveUI();
    renderClassTabs();
    renderSheetTabs();
    renderToolbar();
    renderContent();
    if ($('#classDialog') && $('#classDialog').open) renderClassManager();
  }
  function blurEditing() {
    const a = document.activeElement;
    if (a && a !== document.body && a.blur) a.blur();
  }
  function doUndo() {
    blurEditing();
    commitUndo();
    const e = undoStack.pop();
    if (!e) return;
    replay(e, 'before');
    redoStack.push(e);
    updateUndoButtons(`↶ Đã hoàn tác: ${e.label}`);
  }
  function doRedo() {
    blurEditing();
    commitUndo();
    const e = redoStack.pop();
    if (!e) return;
    replay(e, 'after');
    undoStack.push(e);
    updateUndoButtons(`↷ Đã làm lại: ${e.label}`);
  }
  function resetUndo() {
    clearTimeout(undoTimer);
    if (!state.config) state.config = configObj();
    undoStack = []; redoStack = []; touched = null; baseline = clone(state);
    updateUndoButtons();
  }
  let toastTimer = null;
  function updateUndoButtons(msg) {
    const u = document.getElementById('undoBtn'), r = document.getElementById('redoBtn');
    if (u) { u.disabled = !undoStack.length && !touched; u.title = undoStack.length ? `Hoàn tác: ${undoStack[undoStack.length - 1].label} (Ctrl+Z)` : 'Hoàn tác (Ctrl+Z)'; }
    if (r) { r.disabled = !redoStack.length; r.title = redoStack.length ? `Làm lại: ${redoStack[redoStack.length - 1].label} (Ctrl+Y)` : 'Làm lại (Ctrl+Y)'; }
    if (msg) {
      const t = document.getElementById('toast');
      if (!t) return;
      t.textContent = msg;
      t.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
    }
  }

  /** Ghi một thay đổi lên đám mây (value === undefined nghĩa là xoá) */
  function sync(col, id, path, value) {
    if (PARENT) return;   // phụ huynh chỉ xem, không ghi gì lên đám mây
    undoTouch(col, id, path);
    if (!cloud) return;
    const k = col + '\u0001' + id;
    (pending[k] = pending[k] || []).push([path, clone(value)]);
    setStatus('saving');
    clearTimeout(flushTimer);
    flushTimer = setTimeout(flush, 400);
  }

  function flush() {
    clearTimeout(flushTimer);
    if (!cloud) return;
    Object.keys(pending).forEach(k => {
      const ops = pending[k];
      delete pending[k];
      const [col, id] = k.split('\u0001');
      const patch = {};
      ops.forEach(([path, value]) => setPath(patch, path, value === undefined ? cloud.DELETE : value, true));
      inflight++;
      cloud.write(col, id, patch)
        .then(() => { inflight--; if (!inflight && !Object.keys(pending).length) setStatus('saved'); })
        .catch(err => { inflight--; setStatus('error', err); });
    });
  }

  /** Dữ liệu máy chủ + các thay đổi mình chưa kịp gửi */
  function withPending(col, id, data) {
    const d = clone(data) || {};
    (pending[col + '\u0001' + id] || []).forEach(([path, value]) => setPath(d, path, value));
    return d;
  }

  function studentsFromMap(map) {
    return Object.entries(map || {})
      .filter(([, v]) => v && typeof v === 'object')
      .sort((a, b) => (a[1].order || 0) - (b[1].order || 0) || a[0].localeCompare(b[0]))
      .map(([id, v]) => ({ id, name: v.name || '', order: v.order || 0 }));
  }

  function applyDoc(col, id, data) {
    remote[col + '\u0001' + id] = data;
    const d = withPending(col, id, data);
    if (col === COL_CLASSES) {
      if (id === CONFIG_DOC) {
        state.config = d && Array.isArray(d.classes) ? d : undefined;
        applyConfig(state.config);
        return;
      }
      classData(id).students = studentsFromMap(d.students);
    } else if (col === COL_SHEETS) {
      const i = id.lastIndexOf('__');
      if (i <= 0) return;
      const cid = id.slice(0, i), sid = id.slice(i + 2);
      if (!sheetDef(sid)) return;
      classData(cid).sheets[sid] = d;
    }
  }

  function viewSnapshot() {
    const extra = ui.sheet === 'nhanxet' ? [sheetData(ui.cls, 'khaosat'), ...scoreSheetsOf(ui.cls).map(m => sheetData(ui.cls, m.id))] : null;
    return JSON.stringify([classData(ui.cls).students, sheetData(ui.cls, ui.sheet), extra]);
  }
  function configSnapshot() { return JSON.stringify([CLASSES, TRASH]); }

  let remoteRenderTimer = null;
  function onRemoteDoc(col, id, data) {
    const cfgBefore = configSnapshot();
    const before = viewSnapshot();
    applyDoc(col, id, data);
    save();
    takeBaseline();
    if (configSnapshot() !== cfgBefore) {
      fixCls();
      validSheet();
      renderClassTabs();
      renderSheetTabs();
      if ($('#classDialog').open) renderClassManager();
    }
    if (viewSnapshot() === before) return;
    clearTimeout(remoteRenderTimer);
    remoteRenderTimer = setTimeout(() => renderKeepFocus(), 120);
  }

  function hasLocalData() {
    return Object.values(state.classes).some(c => (c.students && c.students.length) ||
      Object.values(c.sheets || {}).some(sh => sh.rows && sh.rows.length));
  }

  /** Đẩy toàn bộ dữ liệu trên máy này lên đám mây (lần đầu, hoặc khi khôi phục) */
  function uploadAll() {
    const jobs = [];
    jobs.push(cloud.replace(COL_CLASSES, CONFIG_DOC, configObj()));
    Object.keys(state.classes).forEach(cid => {
      if (!CLASSES.some(c => c.id === cid) && !TRASH.some(c => c.id === cid)) return;
      const c = classData(cid);
      const map = {};
      c.students.forEach((s, i) => { map[s.id] = { name: s.name, order: s.order || i + 1 }; });
      jobs.push(cloud.replace(COL_CLASSES, cid, { students: map }));
      Object.keys(c.sheets).forEach(sid => {
        if (!sheetDef(sid)) return;
        jobs.push(cloud.replace(COL_SHEETS, sheetDocId(cid, sid), clone(sheetData(cid, sid))));
      });
    });
    setStatus('saving');
    return Promise.all(jobs).then(() => setStatus('saved'), err => setStatus('error', err));
  }

  function setStatus(kind, err) {
    const el = document.getElementById('syncStatus');
    if (!el) return;
    const map = {
      local: ['💾 Chỉ lưu trên máy này', 'Chưa kết nối Firebase: điểm chỉ lưu trên trình duyệt này.'],
      loading: ['⏳ Đang tải dữ liệu chung…', ''],
      saving: ['⏳ Đang lưu…', ''],
      saved: ['☁️ Đã lưu chung', 'Mọi người mở link đều thấy và sửa được cùng một bảng điểm.'],
      error: ['⚠️ Lỗi đồng bộ', 'Không lưu được lên máy chủ: ' + (err && err.message ? err.message : err)],
    };
    const [text, title] = map[kind] || map.local;
    el.textContent = text;
    el.title = title;
    el.className = 'sync ' + kind;
    if (kind === 'error') console.error('Lỗi đồng bộ:', err);
  }

  /** cloud.js gọi hàm này khi đã kết nối Firebase */
  async function connectCloud(adapter) {
    cloud = adapter;
    setStatus('loading');
    try {
      const all = await adapter.loadAll([COL_CLASSES, COL_SHEETS]);
      const empty = !all[COL_CLASSES].length && !all[COL_SHEETS].length;
      if (empty && hasLocalData() && !PARENT) {
        await uploadAll();
      } else {
        state = { classes: {} };
        applyConfig(undefined);
        all[COL_CLASSES].forEach(d => applyDoc(COL_CLASSES, d.id, d.data));
        fixCls();
        all[COL_SHEETS].forEach(d => applyDoc(COL_SHEETS, d.id, d.data));
        validSheet();
        if (isClassScore(ui.sheet)) pickCurrentMonth();
        saveNow();
        renderAll();
      }
      setStatus('saved');
      cloudReady = true;
      markReady();
      resetUndo();
      adapter.subscribe([COL_CLASSES, COL_SHEETS], onRemoteDoc, err => setStatus('error', err));
    } catch (err) {
      setStatus('error', err);
      markReady();
    }
  }
  window.SoDiem = { connectCloud, setStatus, localOnly: markReady };

  function classData(cid) {
    if (!state.classes[cid]) state.classes[cid] = { students: [], sheets: {} };
    const c = state.classes[cid];
    if (!c.students) c.students = [];
    if (!c.sheets) c.sheets = {};
    return c;
  }
  // Sheet theo tháng: id "mon_…", lưu trong cấu hình lớp (class.months)
  function findMonth(mid) {
    for (const c of [...CLASSES, ...TRASH]) {
      const m = (c.months || []).find(x => x.id === mid) || (c.monthsTrash || []).find(x => x.id === mid);
      if (m) return m;
    }
    return null;
  }
  function sheetDef(sid) {
    const f = SHEETS.find(s => s.id === sid);
    if (f) return f;
    if (typeof sid === 'string' && sid.startsWith('mon_')) {
      const m = findMonth(sid);
      return { id: sid, name: m ? m.name : 'Tháng', type: 'sessions', month: true };
    }
    return undefined;
  }
  function classEntry(cid) { return CLASSES.find(c => c.id === cid) || TRASH.find(c => c.id === cid); }
  const BASE_MONTH = 'Tháng 11';   // sheet "Điểm trên lớp" hiện có của mọi lớp là tháng 11
  function baseMonthName(cid) { return (classEntry(cid) || {}).baseMonth || BASE_MONTH; }
  function isClassScore(sid) { return sid === 'trenlop' || (typeof sid === 'string' && sid.startsWith('mon_')); }
  /** Các sheet điểm trên lớp của lớp, theo thứ tự tháng: [{id, name}] */
  function scoreSheetsOf(cid) {
    return [{ id: 'trenlop', name: baseMonthName(cid) }, ...(((classEntry(cid) || {}).months) || []).map(m => ({ id: m.id, name: m.name }))];
  }
  function sheetTitle(cid, sid) {
    if (isClassScore(sid)) {
      const m = scoreSheetsOf(cid).find(x => x.id === sid);
      return 'Điểm trên lớp – ' + (m ? m.name : '');
    }
    return (sheetDef(sid) || {}).name || '';
  }
  function sheetsOf(cid) {
    const months = ((classEntry(cid) || {}).months || []).map(m => sheetDef(m.id));
    const list = PARENT ? [SHEETS[0], ...months, SHEETS[1]] : [SHEETS[0], ...months, SHEETS[1], SHEETS[2]];
    if (PARENT) return list;
    if (isIeltsClass(cid)) list.push(SHEETS[3]);
    return list;
  }
  /** Sheet "Kế hoạch IELTS" chỉ có ở lớp IELTS (id / tên / nhóm có chữ "ielts") */
  function isIeltsClass(cid) {
    const c = classEntry(cid) || {};
    return /ielts/i.test([cid, c.name, c.group].join(' '));
  }
  function validSheet() {
    if (!sheetsOf(ui.cls).some(s => s.id === ui.sheet)) { ui.sheet = 'trenlop'; ui.session = 'all'; }
  }
  function sheetData(cid, sid) {
    const c = classData(cid);
    const type = sheetDef(sid).type;
    if (!c.sheets[sid]) c.sheets[sid] = type === 'plan' ? { rows: [] } : type === 'review' ? { items: {} } : {};
    const sh = c.sheets[sid];
    if (type === 'review') {
      if (!sh.items || typeof sh.items !== 'object') sh.items = {};
    } else if (type === 'sessions') {
      if (!sh.totals) sh.totals = {};
      if (!sh.data) sh.data = {};
      if (sheetDef(sid).target && !sh.targets) sh.targets = {};
      if (sid === 'khaosat' && (!Array.isArray(sh.sessions) || !sh.sessions.length) && (!Array.isArray(sh.cols) || !sh.cols.length)) {
        // khảo sát chia theo tháng: Điểm nghe – Điểm nói – Điểm bài làm (nhập thẳng điểm /10)
        sh.sessions = KS_MONTHS.map(m => ({ id: 't' + m, name: 'Tháng ' + m }));
        sh.cols = KS_COLS.map(c => Object.assign({}, c));
        KS_MONTHS.forEach(m => { sh.totals['t' + m] = Object.assign({}, ...KS_COLS.map(c => ({ [c.key]: 10 }))); });
      }
      if (!Array.isArray(sh.sessions)) sh.sessions = Array.from({ length: DEFAULT_SESSIONS }, (_, i) => ({ id: String(i + 1) }));
      if (!Array.isArray(sh.cols)) sh.cols = DEFAULT_COLS.map(c => Object.assign({}, c));
    } else if (!sh.rows) sh.rows = [];
    return sh;
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  // ---------- Tính toán ----------
  function num(v) {
    if (v === '' || v === null || v === undefined || v === true || v === false) return null;
    const n = Number(typeof v === 'string' ? v.trim().replace(',', '.') : v);
    return Number.isFinite(n) ? n : null;
  }
  /** Quy đổi số câu đúng ra điểm /10 dựa trên tổng số câu của bài */
  function toTen(correct, total) {
    const c = num(correct), t = num(total);
    if (c === null || t === null || t <= 0) return null;
    return Math.round((c / t) * 10 * 100) / 100;
  }
  function fmt(n) {
    if (n === null || n === undefined) return '';
    return (Math.round(n * 100) / 100).toString().replace('.', ',');
  }
  function gradeClass(n) {
    if (n === null) return '';
    if (n >= 8) return 'good';
    if (n >= 6.5) return 'ok';
    if (n >= 5) return 'mid';
    return 'bad';
  }
  function getCell(sh, stId, sid, key) {
    return sh.data[stId] && sh.data[stId][sid] ? sh.data[stId][sid][key] : undefined;
  }
  function getTotal(sh, sid, key) { return sh.totals[sid] ? sh.totals[sid][key] : undefined; }
  /** Các cột hiển thị trong một buổi (cột có thể chỉ áp dụng / bị xoá ở một số buổi) */
  function colsFor(sh, sid) {
    return sh.cols.filter(c => (!c.only || c.only.includes(sid)) && !(c.skip || []).includes(sid));
  }
  function isMark(c) { return c.type === 'attend' || c.type === 'check'; }
  /** Cột kiểm tra BTVN có thêm trạng thái "N" = hôm trước nghỉ (không tính vào tỷ lệ) */
  function isBtvnCol(c) { return !!c && c.type === 'check' && /btvn|bài tập về nhà/i.test(c.label || ''); }
  function isSkipped(v) { return v === 'n'; }
  function attendCol(sh) { return sh.cols.find(c => c.type === 'attend'); }
  function isPresent(v) { return v === true || v === 'v'; }
  function isAbsent(v) { return v === 'x'; }
  function sessionAbsent(sh, stId, sid) {
    return colsFor(sh, sid).some(c => c.type === 'attend' && isAbsent(getCell(sh, stId, sid, c.key)));
  }
  function attendance(sh, stId) {
    const col = attendCol(sh);
    if (!col) return null;
    return sh.sessions.filter(s => isPresent(getCell(sh, stId, s.id, col.key))).length;
  }
  function absences(sh, stId) {
    return sh.sessions.filter(s => sessionAbsent(sh, stId, s.id)).length;
  }
  function studentAvg(sh, stId) {
    let sum = 0, cnt = 0;
    sh.sessions.forEach(s => colsFor(sh, s.id).forEach(c => {
      if (c.type !== 'score') return;
      const v = toTen(getCell(sh, stId, s.id, c.key), getTotal(sh, s.id, c.key));
      if (v !== null) { sum += v; cnt++; }
    }));
    return cnt ? sum / cnt : null;
  }
  // ---------- Thống kê: tỷ lệ làm BTVN, tỷ lệ đạt từ mới / kiến thức trọng tâm ----------
  const PASS_SCORE = 5;
  const STAT_DEFS = [
    { key: 'btvn', title: 'Tỷ lệ làm BTVN', short: 'BTVN', test: c => c.type === 'check' && /btvn|bài tập về nhà/i.test(c.label) },
    { key: 'tumoi', title: 'Tỷ lệ đạt từ mới', short: 'Từ mới', test: c => c.type === 'score' && /từ mới|từ vựng/i.test(c.label) },
    { key: 'kttt', title: 'Tỷ lệ đạt trọng tâm', short: 'Trọng tâm', test: c => c.type === 'score' && /trọng tâm/i.test(c.label) },
  ];
  function statColsOf(sh) {
    return STAT_DEFS.map(d => ({ def: d, col: sh.cols.find(d.test) })).filter(x => x.col);
  }
  /** {ok, total}: BTVN = số buổi ✓ / số buổi đã chấm ✓ hoặc ✗; điểm = số bài ≥ 5 / số bài có điểm */
  function statOf(sh, stId, def, col) {
    let ok = 0, total = 0;
    sh.sessions.forEach(s => {
      if (!colsFor(sh, s.id).includes(col)) return;
      const v = getCell(sh, stId, s.id, col.key);
      if (def.key === 'btvn') {
        if (isPresent(v)) { ok++; total++; } else if (isAbsent(v)) total++;
      } else {
        const sc = toTen(v, getTotal(sh, s.id, col.key));
        if (sc !== null) { total++; if (sc >= PASS_SCORE) ok++; }
      }
    });
    return { ok, total };
  }
  function pctHTML(st) {
    if (!st.total) return '<span class="muted">–</span>';
    const p = Math.round(st.ok / st.total * 100);
    const cls = p >= 80 ? 'good' : p >= 50 ? 'mid' : 'bad';
    return `<span class="pct ${cls}">${p}%</span><span class="frac">${st.ok}/${st.total}</span>`;
  }

  function convInfo(correct, total) {
    const c = num(correct);
    if (c === null) return { text: '', cls: '' };
    const t = num(total);
    if (t === null || t <= 0) return { text: 'thiếu tổng', cls: 'warn' };
    const v = toTen(c, t);
    return { text: fmt(v) + '/10', cls: gradeClass(v) };
  }

  /** Màu ô điểm.
   *  Sheet có điểm mục tiêu (khảo sát): ≥ mục tiêu xanh, < 5 đỏ, còn lại giữ nguyên.
   *  Sheet khác: ≥ 5 xanh, < 5 đỏ. */
  /** Mục tiêu áp dụng cho 1 tháng: tháng đã đạt mục tiêu cũ thì giữ mục tiêu lúc đó */
  function targetFor(sh, stId, sid) {
    const locked = sid && sh.targetAt && sh.targetAt[stId] ? num(sh.targetAt[stId][sid]) : null;
    return locked !== null ? locked : num((sh.targets || {})[stId]);
  }
  function targetClass(sh, stId, score, col, sid) {
    if (score === null || score === undefined) return '';
    if (!sh.targets) return score >= 5 ? 'tgt-hit' : 'tgt-low';
    const tg = targetFor(sh, stId, sid);
    if (tg !== null && score >= tg && !(col && col.noTarget)) return 'tgt-hit';
    if (score < 5) return 'tgt-low';
    return '';
  }
  /** Nội dung hiển thị trong ô điểm khi không gõ: điểm /10 (hoặc số câu đúng nếu chưa có tổng) */
  function scoreDisplay(v, t) {
    const sc = toTen(v, t);
    if (sc !== null) return fmt(sc);
    return num(v) === null ? '' : fmt(num(v));
  }
  function scoreTitle(v, t, label) {
    const c = num(v), tt = num(t);
    if (c === null) return `${label}: nhập số câu đúng`;
    if (tt === null || tt <= 0) return `${label}: ${fmt(c)} câu đúng – chưa nhập tổng số câu`;
    return `${label}: ${fmt(c)}/${fmt(tt)} câu đúng = ${fmt(toTen(c, tt))} điểm`;
  }

  // ---------- Helpers ----------
  const $ = sel => document.querySelector(sel);
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }
  function className(cid) {
    const c = CLASSES.find(x => x.id === cid) || TRASH.find(x => x.id === cid);
    if (!c) return 'Lớp';
    return c.group ? 'Lớp ' + c.name : c.name;
  }
  function sessionLabel(sh, sid) {
    const i = sh.sessions.findIndex(s => s.id === sid);
    return (sh.sessions[i] && sh.sessions[i].name) || 'Buổi ' + (i + 1);
  }
  function hueOf(sh, sid) {
    const i = sh.sessions.findIndex(s => s.id === sid);
    return SESSION_HUES[(i < 0 ? 0 : i) % SESSION_HUES.length];
  }
  // ---------- Xem theo trang buổi: "‹ Buổi 3 đến 7 ›" ----------
  function todayISO() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  function perPage() { return PARENT || ui.perPage === 'all' ? Infinity : (Number(ui.perPage) || 5); }   // phụ huynh: luôn hiện tất cả
  function sessKey() { return ui.cls + '__' + ui.sheet; }
  /** Trang mặc định: có buổi hôm nay, nếu không thì buổi gần nhất đã có dữ liệu (kèm buổi kế tiếp) */
  function defaultStart(sh, pp) {
    const t = todayISO();
    let idx = sh.sessions.findIndex(s => s.date === t);
    if (idx < 0) {
      const students = classData(ui.cls).students;
      for (let i = sh.sessions.length - 1; i >= 0 && idx < 0; i--) {
        const sid = sh.sessions[i].id;
        if (students.some(st => sh.data[st.id] && sh.data[st.id][sid] && Object.keys(sh.data[st.id][sid]).length)) idx = i;
      }
      if (idx < 0) return 0;
      idx = Math.min(idx + 1, sh.sessions.length - 1);
    }
    return Math.max(0, idx - pp + 1);
  }
  function sessWindow(sh) {
    const n = sh.sessions.length, pp = perPage();
    if (pp >= n) return { start: 0, end: n };
    let start = ui.sessStart && ui.sessStart[sessKey()];
    if (start == null) start = defaultStart(sh, pp);
    start = Math.max(0, Math.min(start, n - pp));
    return { start, end: start + pp };
  }
  function visibleSessions(sh) {
    const w = sessWindow(sh);
    return sh.sessions.slice(w.start, w.end);
  }
  function shiftWindow(dir) {
    const sh = sheetData(ui.cls, ui.sheet);
    const w = sessWindow(sh), pp = Math.min(perPage(), sh.sessions.length);
    if (!ui.sessStart) ui.sessStart = {};
    ui.sessStart[sessKey()] = Math.max(0, Math.min(w.start + dir * pp, sh.sessions.length - pp));
    saveUI(); renderContent();
  }
  /** Nhảy tới trang cuối (vừa thêm buổi / tháng mới) */
  function shiftWindowToEnd() {
    const sh = sheetData(ui.cls, ui.sheet);
    if (!ui.sessStart) ui.sessStart = {};
    ui.sessStart[sessKey()] = Math.max(0, sh.sessions.length - perPage());
    saveUI(); renderContent();
  }
  /** Thanh chuyển trang buổi phía trên bảng */
  function renderPager() {
    const el = $('#pager');
    if (!el) return;
    const def = sheetDef(ui.sheet);
    if (def.type !== 'sessions') { el.innerHTML = ''; return; }
    const sh = sheetData(ui.cls, ui.sheet);
    const n = sh.sessions.length;
    const w = sessWindow(sh);
    const first = sh.sessions[w.start], last = sh.sessions[w.end - 1];
    const lab = s => s ? sessionLabel(sh, s.id) : '';
    const range = !n ? 'Chưa có buổi' : w.end - w.start <= 1 ? lab(first)
      : (/^Buổi \d+$/.test(lab(first)) && /^Buổi \d+$/.test(lab(last)) ? `${lab(first)} đến ${lab(last).replace('Buổi ', '')}` : `${lab(first)} đến ${lab(last)}`);
    el.innerHTML = `<div class="pager"><button class="pg" data-pg="-1" ${w.start <= 0 ? 'disabled' : ''} title="Các buổi trước">‹</button>
        <span class="pg-label">${esc(range)}</span>
        <button class="pg" data-pg="1" ${w.end >= n ? 'disabled' : ''} title="Các buổi sau">›</button></div>
      <span class="pg-count">${n} ${/^Buổi/.test(lab(first) || 'Buổi') ? 'buổi' : 'cột'} trong ${isClassScore(ui.sheet) ? 'tháng' : 'sheet'}</span>
      <select id="perPage" class="pg-per" title="Số buổi mỗi trang">
        ${[['5', '5 buổi / trang'], ['10', '10 buổi / trang'], ['all', 'Hiện tất cả']].map(([v, t]) => `<option value="${v}" ${String(ui.perPage || '5') === v ? 'selected' : ''}>${t}</option>`).join('')}
      </select>`;
  }
  const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  function shortDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return '';
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return `${WEEKDAY[d.getDay()]}, ${Number(m[3])}/${Number(m[2])}`;
  }
  /** Ảnh đại diện chữ cái: chữ đầu của tên (chữ cuối trong họ tên) */
  function avatarOf(name) {
    const w = String(name || '?').trim().split(/\s+/);
    const ch = (w[w.length - 1] || '?').charAt(0).toUpperCase();
    let h = 0; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) % 360;
    return { ch, hue: h };
  }

  // ---------- Font ----------
  function applyFont() {
    const f = FONTS.find(x => x.name === ui.font) || FONTS[0];
    document.documentElement.style.setProperty('--font', f.css);
    document.documentElement.style.setProperty('--fs', (Number(ui.size) || 14) + 'px');
  }
  function renderFontControls() {
    $('#fontSel').innerHTML = FONTS.map(f => `<option value="${esc(f.name)}" style="font-family:${esc(f.css)}">${esc(f.name)}</option>`).join('');
    $('#fontSel').value = ui.font;
    $('#sizeSel').innerHTML = SIZES.map(s => `<option value="${s}">${s}px</option>`).join('');
    $('#sizeSel').value = String(ui.size);
  }

  // ---------- Render ----------
  function renderClassTabs() {
    if (PARENT) {
      const st = classData(PARENT.cid).students.find(x => x.id === PARENT.stId) || { name: '' };
      const av = avatarOf(st.name);
      $('#classTabs').innerHTML = `<div class="sb-parent"><span class="av" style="--ah:${av.hue}">${esc(av.ch)}</span>
        <div class="sb-name"><small>Phụ huynh của</small><b>${esc(st.name)}</b><small>${esc(className(PARENT.cid))}</small></div></div>
        <button class="sb-item sb-manage" data-exitrole="1" title="Quay về trang chọn Phụ huynh / Giáo viên"><span class="sb-av">↩</span><span class="sb-name">Thoát</span></button>`;
      return;
    }
    if (!ui.folders || typeof ui.folders !== 'object') ui.folders = {};
    const item = c => {
      const short = String(c.name).replace(/^Lớp\s+/i, '').slice(0, 4);
      return `<button data-cls="${esc(c.id)}" class="sb-item ${c.id === ui.cls ? 'active' : ''}" title="${esc(c.group ? c.group + ' – ' + c.name : c.name)}">
        <span class="sb-av">${esc(short)}</span><span class="sb-name">${esc(c.group ? c.name : c.name)}</span><span class="cnt" data-cnt="${esc(c.id)}"></span></button>`;
    };
    let html = '';
    let i = 0;
    const LIST = siteClasses();
    while (i < LIST.length) {
      const c = LIST[i];
      if (c.group) {
        const g = c.group;
        const members = [];
        while (i < LIST.length && LIST[i].group === g) { members.push(LIST[i]); i++; }
        const open = ui.folders[g] !== false || members.some(m => m.id === ui.cls);
        html += `<div class="sb-folder ${open ? 'open' : ''}">
          <button class="sb-folder-head" data-folder="${esc(g)}" title="${esc(g)}"><span class="caret">▸</span><span class="sb-av folder">📁</span><span class="sb-name">${esc(g)}</span><span class="cnt">${members.reduce((a, m) => a + classData(m.id).students.length, 0)}</span></button>
          <div class="sb-folder-body">${members.map(item).join('')}</div></div>`;
      } else {
        html += item(c);
        i++;
      }
    }
    html += `<button class="sb-item sb-manage" id="manageClasses" title="Thêm, đổi tên, xoá hoặc khôi phục lớp"><span class="sb-av">⚙</span><span class="sb-name">Quản lý lớp</span></button>`;
    $('#classTabs').innerHTML = html;
    updateCounts();
  }

  /** Sĩ số từng lớp: số trên nút lớp + dòng tổng */
  function updateCounts() {
    let all = 0;
    siteClasses().forEach(c => {
      const n = classData(c.id).students.length;
      all += n;
      const el = document.querySelector(`[data-cnt="${CSS.escape(c.id)}"]`);
      if (el) el.textContent = n;
    });
    const stat = document.getElementById('classStat');
    if (stat) stat.innerHTML = `<b>${classData(ui.cls).students.length}</b> học sinh · ${SITE ? esc(SITE_NAME) : 'cả trung tâm'} <b>${all}</b>`;
    const crumb = document.getElementById('crumbName');
    if (crumb) crumb.textContent = className(ui.cls);
  }

  function renderSheetTabs() {
    validSheet();
    const inScore = isClassScore(ui.sheet);
    $('#sheetTabs').innerHTML = SHEETS.filter(s => PARENT ? (s.id === 'trenlop' || s.id === 'khaosat') : (s.id !== 'kehoach' || isIeltsClass(ui.cls))).map(s => {
      const act = (s.id === 'trenlop' ? inScore : s.id === ui.sheet) ? 'active' : '';
      const icon = { trenlop: '☑', khaosat: '📊', nhanxet: '✎', kehoach: '📘' }[s.id] || '';
      return `<button data-sheet="${s.id}" class="${act}"><span class="tab-ic">${icon}</span>${esc(s.name)}</button>`;
    }).join('');
    // Hàng tháng (bên dưới): chỉ hiện khi đang ở "Điểm trên lớp"
    const row = $('#monthTabs');
    if (!inScore) { row.hidden = true; row.innerHTML = ''; return; }
    row.hidden = false;
    row.innerHTML = '<span class="mt-label">📅 Tháng:</span>' + scoreSheetsOf(ui.cls).map(m => {
      const act = m.id === ui.sheet ? 'active' : '';
      const x = m.id === 'trenlop' ? '' : `<span class="tab-x" data-delmonth="${esc(m.id)}" title="Xoá sheet ${esc(m.name)}">×</span>`;
      const now = monthNo(m.name) === new Date().getMonth() + 1;
      const ed = act ? `<span class="tab-ed" data-renmonth="${esc(m.id)}" title="Đổi tên ${esc(m.name)}">✎</span>` : '';
      return `<button data-sheet="${esc(m.id)}" class="month-tab ${act} ${now ? 'is-now' : ''}" title="${now ? 'Tháng hiện tại · ' : ''}Bấm ✎ hoặc bấm đúp để đổi tên">${now ? '📍 ' : ''}${esc(m.name)}${ed}${x}</button>`;
    }).join('') + `<button class="add-month" id="addMonth" title="Thêm sheet điểm theo tháng cho ${esc(className(ui.cls))}">+ Thêm tháng</button>`;
  }

  function renderToolbar() {
    validSheet();
    if (PARENT) { $('#toolbar').innerHTML = ''; return; }
    const def = sheetDef(ui.sheet);
    let html = '';
    if (def.type === 'sessions') {
      const sh = sheetData(ui.cls, ui.sheet);
      html += `<input type="text" id="newStudent" placeholder="Nhập họ tên học sinh rồi Enter">
        <button class="btn primary" id="addStudent">+ Thêm HS</button>
        <button class="btn" id="bulkAdd">Dán danh sách</button>
        <button class="btn" id="sortNames" title="Sắp xếp theo tên (chữ cuối của họ tên), ví dụ “Thu An” xếp theo “An”">↕ Sắp xếp A→Z</button>
        <button class="btn soft" id="addCol">+ Thêm cột</button>
        <button class="btn soft" id="delCol">− Xoá cột</button>
        <button class="btn soft" id="addSession">${def.target ? '+ Thêm tháng' : '+ Thêm buổi'}</button>`;
      void sh;
    } else if (def.type === 'review') {
      const ks = sheetData(ui.cls, 'khaosat');
      const cur = reviewMonthIds();
      html += `<span class="rv-month">Nhận xét tháng:
          ${ks.sessions.map(s => `<label class="rv-m ${cur.includes(s.id) ? 'on' : ''}"><input type="checkbox" data-rvm="${esc(s.id)}" ${cur.includes(s.id) ? 'checked' : ''}>${esc(sessionLabel(ks, s.id))}</label>`).join('')}
        </span>
        <button class="btn primary" id="copyAllReviews">📋 Sao chép tất cả nhận xét</button>
        <button class="btn" id="regenAllReviews" title="Bỏ các chỗ đã sửa tay, viết lại toàn bộ nhận xét của tháng này">↺ Viết lại tất cả</button>`;
    } else {
      html += `<button class="btn primary" id="addPlan">+ Thêm dòng kế hoạch</button>`;
    }
    html += `<span class="undo-group"><button class="btn" id="undoBtn" disabled>↶ Hoàn tác</button><button class="btn" id="redoBtn" disabled>↷ Làm lại</button></span>
`;
    $('#toolbar').innerHTML = html;
    updateUndoButtons();

    if (def.type === 'review') {
      $('#hint').innerHTML = `Tích chọn <b>một hoặc nhiều tháng</b> (VD tháng 10 + 11). Bảng lấy <b>điểm khảo sát</b> (Nghe – Nói – Bài làm) và tỷ lệ BTVN / từ mới / trọng tâm của các tháng đó. Cô ghi ý vào 2 cột <b>Kỹ năng Nghe – Nói – Đọc – Viết</b> và <b>Kỹ năng làm bài</b> (mỗi ý một dòng hoặc cách nhau dấu chấm phẩy), ghi cả điểm tốt lẫn điểm cần cải thiện — web tự tách: <i>tốt, ổn, tiến bộ…</i> là khen; <i>cần, chưa, còn, tuy nhiên…</i> là góp ý (kèm gợi ý). Ý ở cột nào được đưa xuống đúng mục đó (mục 4 / mục 5); mục 2, 3 lấy theo tỷ lệ đạt từ mới / trọng tâm và làm BTVN. Để trống thì web tự nhận xét dựa trên điểm. Web tự thêm nhận xét về <b>làm BTVN</b> và <b>học từ mới</b> theo tỷ lệ ở sheet điểm trên lớp <b>đúng tháng đó</b> — chưa có dữ liệu thì để trống (BTVN ≥ 90%: chăm chỉ; 60–90%: cần thường xuyên hơn; dưới 60%: cần chăm chỉ hơn — từ mới: ≥ 80% / 50–80% / dưới 50%). Có thể sửa tay từng nhận xét; bấm <b>↺ Viết lại</b> để quay về bản tự động.`;
      return;
    }
    $('#hint').innerHTML = def.type === 'sessions'
      ? `Hàng <b>“Tổng số câu”</b>: nhập tổng số câu của bài. Ô điểm: nhập <b>số câu đúng</b> → khi rời ô sẽ tự hiện <b>điểm /10</b> (bấm lại vào ô để xem/sửa số câu đúng).
         Điểm danh, chép nghe, chép phạt: bấm 1 lần = <b>✓</b>, 2 lần = <b>✗</b>, 3 lần = xoá. <b>BTVN</b>: <b style="color:#059669">✓</b> đã làm → <b style="color:#e11d48">✗</b> chưa làm → <b style="color:#d97706">N</b> hôm trước nghỉ (không tính vào tỷ lệ) → xoá. Vắng (✗ điểm danh) thì chỉ các ô của buổi đó bôi đỏ. Nút <b>↕ Sắp xếp A→Z</b> xếp theo tên (chữ cuối của họ tên). Dùng phím <b>← → ↑ ↓</b> để di chuyển giữa các ô, <b>Enter</b> để xuống ô dưới. <b>Ctrl+Z</b> hoàn tác, <b>Ctrl+Y</b> làm lại. Đổi chỗ cột: kéo thả tiêu đề cột hoặc bấm <b>‹ ›</b>. Cuối mỗi dòng: <b>tỷ lệ làm BTVN</b> (số buổi ✓ / số buổi đã chấm) và <b>tỷ lệ đạt</b> từ mới, trọng tâm (số bài từ 5 điểm / số bài có điểm).
         ${def.target ? '' : '<br><b>🔥 Chuỗi</b> dưới tên HS: <b>đi học</b> = số buổi được <b style="color:#16a34a">✓</b> điểm danh trong tháng này; <b>BTVN</b> = số buổi làm BTVN liên tiếp trong tháng (✗ thì về 0; ô trống và N không làm đứt chuỗi). Màu lửa: <span class="streak t1"><i>🔥</i>1–2</span> <span class="streak t2"><i>🔥</i>3–4</span> <span class="streak t3"><i>🔥</i>5–7</span> <span class="streak t4"><i>🔥</i>8–9</span> <span class="streak t5"><i>🔥</i>10</span> (tối đa 10 buổi/tháng)<br>'}
         ${def.target ? 'Cột <b>Điểm mục tiêu</b>: ô điểm <b>≥ mục tiêu</b> bôi xanh, <b>dưới 5</b> bôi đỏ, còn lại giữ nguyên.' : 'Điểm <b>từ 5 trở lên</b> bôi xanh, <b>dưới 5</b> bôi đỏ.'}
         <span class="legend"><span class="hit">${def.target ? 'đạt mục tiêu' : '≥ 5'}</span><span class="low">dưới 5</span><span class="abs">vắng</span></span>`
      : 'Lập kế hoạch học IELTS cho ' + esc(className(ui.cls)) + '. Dữ liệu tự lưu trên trình duyệt này.';
  }

  function renderContent() {
    const wrap = $('#content');
    const sl = wrap.scrollLeft, st = wrap.scrollTop;
    updateCounts();
    validSheet();
    renderPager();
    const type = sheetDef(ui.sheet).type;
    if (type === 'sessions') renderSessions();
    else if (type === 'review') renderReview();
    else renderPlan();
    wrap.scrollLeft = sl;
    wrap.scrollTop = st;
    if (PARENT) markChild();
  }

  function cellHTML(sh, stId, sid, c, extraCls, style) {
    const v = getCell(sh, stId, sid, c.key);
    const ref = `${sid}|${c.key}`;
    const title = `${esc(c.label)} – ${esc(sessionLabel(sh, sid))}`;
    if (isMark(c)) {
      const btvn = isBtvnCol(c);
      const cls = isPresent(v) ? 'present' : isAbsent(v) ? 'absent' : (btvn && isSkipped(v)) ? 'skipped' : '';
      const txt = isPresent(v) ? '✓' : isAbsent(v) ? '✗' : (btvn && isSkipped(v)) ? 'N' : '';
      const tint = c.type === 'check' ? (isPresent(v) ? 'mark-yes' : isAbsent(v) ? 'mark-no' : (btvn && isSkipped(v)) ? 'mark-off' : '') : '';
      const help = btvn ? '✓ đã làm / ✗ chưa làm / N hôm trước nghỉ (không tính)' : '✓ / ✗';
      return `<td class="chk ${extraCls} ${tint}" ${style}><button class="att-btn ${cls}" data-attcell="${ref}" title="${title}: bấm để đổi ${help}">${txt}</button></td>`;
    }
    if (c.type === 'text') {
      return `<td class="text ${extraCls}" ${style}><input type="text" data-cell="${ref}" value="${esc(v ?? '')}" title="${title}"></td>`;
    }
    const t = getTotal(sh, sid, c.key);
    const over = num(v) !== null && num(t) !== null && num(v) > num(t);
    const noTotal = num(v) !== null && (num(t) === null || num(t) <= 0);
    const tc = targetClass(sh, stId, toTen(v, t), c, sid);
    return `<td class="score ${extraCls} ${tc}" ${style}><input type="text" inputmode="decimal" class="score-in ${over ? 'over' : ''} ${noTotal ? 'nototal' : ''}" data-cell="${ref}" data-kind="score" value="${esc(scoreDisplay(v, t))}" placeholder="–" title="${esc(scoreTitle(v, t, c.label + ' – ' + sessionLabel(sh, sid)))}"></td>`;
  }

  function renderSessions() {
    const sh = sheetData(ui.cls, ui.sheet);
    const students = classData(ui.cls).students;
    const sessions = visibleSessions(sh);
    const hasAttend = !!attendCol(sh);
    const st = s => `style="--h:${hueOf(sh, s.id)}"`;
    const today = todayISO();
    const isToday = s => s.date === today;
    const hasTarget = !!sheetDef(ui.sheet).target;
    const lead = hasTarget ? 3 : 2;
    const cf = {};
    sessions.forEach(s => { cf[s.id] = colsFor(sh, s.id); });
    const width = sessions.reduce((a, s) => a + Math.max(cf[s.id].length, 1), 0);
    const defNow = sheetDef(ui.sheet);
    const notes = defNow.type === 'sessions' && !defNow.target ? ((CLASSES.find(c => c.id === ui.cls) || {}).notes || []) : [];

    let h = `<h2 class="print-title">${esc(className(ui.cls))} – ${esc(sheetTitle(ui.cls, ui.sheet))}</h2>`;
    h += '<table class="grid"><thead><tr>';
    h += '<th rowspan="2" class="sticky c-stt">STT</th><th rowspan="2" class="sticky c-name">Họ và tên</th>';
    if (hasTarget) h += '<th rowspan="2" class="sticky c-target">Điểm<br>mục tiêu<br>(/10)</th>';
    sessions.forEach(s => {
      const full = sessionLabel(sh, s.id);
      const shortLbl = s.name ? full : full.replace(/^Buổi\s+/, 'B');
      h += `<th colspan="${Math.max(cf[s.id].length, 1)}" class="sh sess-start ${isToday(s) ? 'today' : ''}" ${st(s)}><div class="sh-top"><span class="sess-lbl" data-rensess="${esc(s.id)}" title="${esc(full)} · bấm đúp để đổi tên (VD: Tháng 11)">${esc(shortLbl)}</span>${defNow.target ? `<span class="sess-mv"><button class="sess-mvb" data-mvsess="${esc(s.id)}|-1" title="Chuyển ${esc(full)} sang trái" ${sh.sessions[0] === s ? 'disabled' : ''}>‹</button><button class="sess-mvb" data-mvsess="${esc(s.id)}|1" title="Chuyển ${esc(full)} sang phải" ${sh.sessions[sh.sessions.length - 1] === s ? 'disabled' : ''}>›</button></span>` : ''}<button class="sess-del" data-delsess="${esc(s.id)}" title="Xoá ${esc(full)}">×</button></div>${s.name ? '' : `<label class="sh-date ${s.date ? '' : 'no-date'}" title="${s.date ? 'Bấm để sửa ngày học' : 'Bấm để chọn ngày học'}">${s.date ? esc(shortDate(s.date)) + ' <span class="sd-ed">✎</span>' : '+ ngày'}<input type="date" class="sdate" data-sdate="${esc(s.id)}" value="${esc(s.date || '')}"></label>`}</th>`;
    });
    const stats = isClassScore(ui.sheet) ? statColsOf(sh) : [];
    h += '<th rowspan="3" class="sess-start">Tổng số<br>buổi đi học</th><th rowspan="3">Số buổi<br>vắng</th><th rowspan="3">Điểm TB<br>(/10)</th>';
    stats.forEach((x, i) => { h += `<th rowspan="3" class="stat-h ${i === 0 ? 'sess-start' : ''}" title="${x.def.key === 'btvn' ? 'Số buổi ✓ / số buổi đã chấm ✓ hoặc ✗' : 'Số bài đạt từ 5 điểm / số bài có điểm'}">${esc(x.def.title).replace('Tỷ lệ ', 'Tỷ lệ<br>')}</th>`; });
    h += '<th rowspan="3"></th></tr><tr>';
    sessions.forEach(s => {
      if (!cf[s.id].length) { h += `<th class="sub ss sess-start" ${st(s)}>(chưa có cột)</th>`; return; }
      cf[s.id].forEach((c, i) => {
        const n = cf[s.id].length;
        h += `<th class="sub ss ${i === 0 ? 'sess-start' : ''} ${isToday(s) ? 'today' : ''}" ${st(s)} draggable="true" data-dragcol="${esc(c.key)}" data-dragsess="${esc(s.id)}" title="Kéo để đổi chỗ cột · bấm đúp tên để đổi tên"><span class="lbl" data-rencol="${esc(c.key)}">${esc(c.label)}</span><span class="col-tools"><button class="col-move" data-colmove="${esc(c.key)}" data-colmovesess="${esc(s.id)}" data-dir="-1" ${i === 0 ? 'disabled' : ''} title="Dời cột sang trái">‹</button><button class="col-del" data-delcol="${esc(c.key)}" data-delcolsess="${esc(s.id)}" title="Xoá cột “${esc(c.label)}”">×</button><button class="col-move" data-colmove="${esc(c.key)}" data-colmovesess="${esc(s.id)}" data-dir="1" ${i === n - 1 ? 'disabled' : ''} title="Dời cột sang phải">›</button></span></th>`;
      });
    });
    h += `</tr><tr class="totals-row"><th colspan="${lead}" class="sticky c-stt" style="text-align:right">Tổng số câu →</th>`;
    sessions.forEach(s => {
      if (!cf[s.id].length) { h += `<th class="sc sess-start" ${st(s)}></th>`; return; }
      cf[s.id].forEach((c, i) => {
        const cls = `sc ${i === 0 ? 'sess-start' : ''}`;
        if (c.type === 'score') {
          const t = getTotal(sh, s.id, c.key);
          h += `<th class="${cls}" ${st(s)}><input type="text" inputmode="decimal" class="total" data-total="${esc(s.id)}|${esc(c.key)}" value="${esc(t ?? '')}" placeholder="tổng" title="Tổng số câu – ${esc(c.label)} – ${esc(sessionLabel(sh, s.id))}"></th>`;
        } else h += `<th class="${cls}" ${st(s)}></th>`;
      });
    });
    h += '</tr></thead><tbody>';

    if (!students.length) {
      h += `<tr><td class="empty" colspan="${lead + width + 4 + stats.length}">Chưa có học sinh. Hãy thêm học sinh ở thanh công cụ phía trên.</td></tr>`;
    }

    students.forEach((stu, idx) => {
      h += `<tr data-st="${stu.id}"><td class="sticky c-stt">${idx + 1}</td>`;
      const av = avatarOf(stu.name);
      h += `<td class="sticky c-name"><div class="stu"><span class="av" style="--ah:${av.hue}">${esc(av.ch)}</span><div class="stu-main"><input class="name" data-name="${stu.id}" value="${esc(stu.name)}"><span class="stu-pill" data-pill>${pillHTML(sh, stu.id)}</span></div></div></td>`;
      if (hasTarget) h += `<td class="sticky c-target"><input type="text" inputmode="decimal" class="target" data-target="${stu.id}" value="${esc(sh.targets[stu.id] ?? '')}" placeholder="—" title="Điểm mục tiêu (/10)"></td>`;
      sessions.forEach(s => {
        const abs = sessionAbsent(sh, stu.id, s.id) ? 'absent' : '';
        if (!cf[s.id].length) { h += `<td class="sc sess-start ${abs}" ${st(s)}></td>`; return; }
        cf[s.id].forEach((c, i) => { h += cellHTML(sh, stu.id, s.id, c, `sc ${i === 0 ? 'sess-start' : ''} ${abs} ${isToday(s) ? 'today' : ''}`, st(s)); });
      });
      const avg = studentAvg(sh, stu.id);
      const att = attendance(sh, stu.id);
      h += `<td class="att sess-start" data-att>${hasAttend ? `${att}/${sh.sessions.length}` : '—'}</td>`;
      h += `<td class="att" style="color:var(--bad)">${absences(sh, stu.id) || ''}</td>`;
      h += `<td class="avg" data-avg><span class="conv ${gradeClass(avg)}">${fmt(avg)}</span></td>`;
      stats.forEach((x, i) => { h += `<td class="stat ${i === 0 ? 'sess-start' : ''}" data-stat="${x.def.key}">${pctHTML(statOf(sh, stu.id, x.def, x.col))}</td>`; });
      h += `<td><button class="del" data-del="${stu.id}" title="Xoá học sinh">×</button></td></tr>`;
    });

    // Dòng ghi chú theo buổi (lớp IELTS)
    notes.forEach(nt => {
      h += `<tr class="note-row"><td colspan="${lead}" class="sticky c-stt note-lbl">${esc(nt.label)}</td>`;
      sessions.forEach(s => {
        const val = sh.notes && sh.notes[s.id] ? sh.notes[s.id][nt.key] : '';
        h += `<td colspan="${Math.max(cf[s.id].length, 1)}" class="sc sess-start note-cell" ${st(s)}><textarea data-note="${esc(s.id)}|${esc(nt.key)}" rows="3" placeholder="${esc(nt.label)} – ${esc(sessionLabel(sh, s.id))}">${esc(val || '')}</textarea></td>`;
      });
      h += `<td colspan="${4 + stats.length}" class="sess-start"></td></tr>`;
    });
    h += '</tbody>';

    if (students.length) {
      h += `<tfoot><tr><td colspan="${lead}" class="sticky c-stt foot-lbl">TỔNG KẾT</td>`;
      sessions.forEach(s => {
        if (!cf[s.id].length) { h += `<td class="sc sess-start" ${st(s)}></td>`; return; }
        cf[s.id].forEach((c, i) => {
          h += `<td class="sc ${i === 0 ? 'sess-start' : ''}" ${st(s)} data-foot="${esc(s.id)}|${esc(c.key)}"></td>`;
        });
      });
      h += '<td class="sess-start" data-foot="att"></td><td></td><td data-foot="avg"></td>';
      stats.forEach((x, i) => { h += `<td class="stat ${i === 0 ? 'sess-start' : ''}" data-foot="stat:${x.def.key}"></td>`; });
      h += '<td></td></tr></tfoot>';
    }
    h += '</table>';
    $('#content').innerHTML = h;
    updateFooter();
    fixHeader();
  }

  // Cố định 3 hàng tiêu đề khi cuộn dọc
  const headObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => fixHeader()) : null;
  function fixHeader() {
    const thead = document.querySelector('#content thead');
    if (headObserver && thead && !thead.dataset.observed) {
      thead.dataset.observed = '1';
      headObserver.disconnect();
      thead.querySelectorAll('tr').forEach(tr => headObserver.observe(tr));
    }
    // Cột cố định bên trái: đo độ rộng thật để cột điểm mục tiêu luôn nằm sát cột tên
    const table = document.querySelector('#content table.grid');
    const stt = document.querySelector('#content thead th.c-stt');
    const name = document.querySelector('#content thead th.c-name');
    if (table && stt && name) {
      table.style.setProperty('--left-name', stt.getBoundingClientRect().width + 'px');
      table.style.setProperty('--left-target', (stt.getBoundingClientRect().width + name.getBoundingClientRect().width) + 'px');
    }
    let top = 0;
    document.querySelectorAll('#content thead tr').forEach(tr => {
      tr.querySelectorAll('th').forEach(th => { if (th.rowSpan === 1 || top === 0) th.style.top = top + 'px'; });
      top += tr.getBoundingClientRect().height;
    });
  }

  function updateFooter() {
    const sh = sheetData(ui.cls, ui.sheet);
    const students = classData(ui.cls).students;
    document.querySelectorAll('#content [data-foot]').forEach(td => {
      const f = td.dataset.foot;
      if (f === 'att') {
        const vals = students.map(st => attendance(sh, st.id)).filter(v => v !== null);
        td.textContent = vals.length ? fmt(vals.reduce((a, b) => a + b, 0) / vals.length) + ' buổi' : '';
        return;
      }
      if (f.startsWith('stat:')) {
        const x = statColsOf(sh).find(y => y.def.key === f.slice(5));
        if (!x) return;
        const sum = students.reduce((a, st) => { const r = statOf(sh, st.id, x.def, x.col); a.ok += r.ok; a.total += r.total; return a; }, { ok: 0, total: 0 });
        td.innerHTML = pctHTML(sum);
        return;
      }
      if (f === 'avg') {
        const avgs = students.map(st => studentAvg(sh, st.id)).filter(v => v !== null);
        const a = avgs.length ? avgs.reduce((x, y) => x + y, 0) / avgs.length : null;
        td.innerHTML = `<span class="conv ${gradeClass(a)}">${fmt(a)}</span>`;
        return;
      }
      const [sid, key] = f.split('|');
      const col = sh.cols.find(c => c.key === key);
      if (!col) return;
      if (col.type === 'attend') {
        const cnt = students.filter(st => isPresent(getCell(sh, st.id, sid, key))).length;
        const abs = students.filter(st => isAbsent(getCell(sh, st.id, sid, key))).length;
        td.innerHTML = (cnt || abs) ? `${cnt}/${students.length}${abs ? ` <span style="color:var(--bad)">✗${abs}</span>` : ''}` : '';
      } else if (col.type === 'check') {
        const yes = students.filter(st => isPresent(getCell(sh, st.id, sid, key))).length;
        const no = students.filter(st => isAbsent(getCell(sh, st.id, sid, key))).length;
        const off = isBtvnCol(col) ? students.filter(st => isSkipped(getCell(sh, st.id, sid, key))).length : 0;
        td.innerHTML = (yes || no || off) ? `✓${yes}${no ? ` <span style="color:var(--bad)">✗${no}</span>` : ''}${off ? ` <span style="color:#b45309">N${off}</span>` : ''}` : '';
      } else if (col.type === 'score') {
        const vals = students.map(st => toTen(getCell(sh, st.id, sid, key), getTotal(sh, sid, key))).filter(v => v !== null);
        const a = vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : null;
        td.innerHTML = `<span class="conv ${gradeClass(a)}">${fmt(a)}</span>`;
      }
    });
  }

  /** Nhãn nhỏ dưới tên: BTVN đã làm / đã chấm trong sheet tháng */
  function pillHTML(sh, stId) {
    if (!isClassScore(ui.sheet)) return '';
    let h = streakHTML(ui.cls, stId, [ui.sheet]);
    const x = statColsOf(sh).find(y => y.def.key === 'btvn');
    if (!x) return h;
    const r = statOf(sh, stId, x.def, x.col);
    if (!r.total) return h;
    const cls = r.ok === r.total ? 'ok' : r.ok === 0 ? 'none' : 'part';
    const txt = r.ok === r.total ? 'Đủ BTVN' : r.ok === 0 ? 'Chưa làm BTVN' : 'Thiếu BTVN';
    return h + `<span class="pill ${cls}">${txt} ${r.ok}/${r.total}</span>`;
  }

  // ---------- Chuỗi 🔥: đi học liên tiếp / làm BTVN đầy đủ liên tiếp – chỉ tính trong tháng đang xem ----------
  /** {att:{cur,best}, hw:{cur,best}} — vắng / không làm thì chuỗi về 0; ô trống, "N" (hôm trước nghỉ) không tính */
  function streakOf(cid, stId, sheetIds) {
    const r = { att: { cur: 0, best: 0 }, hw: { cur: 0, best: 0 } };
    const step = (o, v) => { if (v === true) { o.cur++; o.best = Math.max(o.best, o.cur); } else if (v === false) o.cur = 0; };
    scoreSheetsOf(cid).filter(m => sheetIds.includes(m.id)).forEach(m => {
      const sh = sheetData(cid, m.id);
      const ac = attendCol(sh), hc = sh.cols.find(isBtvnCol);
      sh.sessions.forEach(s => {
        const cols = colsFor(sh, s.id);
        if (ac && cols.includes(ac)) {
          const v = getCell(sh, stId, s.id, ac.key);
          if (isPresent(v)) { r.att.cur++; r.att.best = r.att.cur; }   // lửa đi học = số buổi được ✓ điểm danh trong tháng
        }
        if (hc && cols.includes(hc)) {
          const v = getCell(sh, stId, s.id, hc.key);
          step(r.hw, isPresent(v) ? true : isAbsent(v) ? false : null);
        }
      });
    });
    [r.att, r.hw].forEach(o => { o.cur = Math.min(o.cur, STREAK_MAX); o.best = Math.min(o.best, STREAK_MAX); });
    return r;
  }
  const STREAK_MAX = 10;   // mỗi tháng tối đa 10 buổi
  /** Màu chuỗi (thang 10 buổi/tháng): 1–2 xám · 3–4 cam · 5–7 đỏ · 8–9 tím · 10 xanh (cả tháng) */
  function streakTier(n) { return n >= 10 ? 5 : n >= 8 ? 4 : n >= 5 ? 3 : n >= 3 ? 2 : 1; }
  const STREAK_TIER_NAME = ['', 'mới bắt đầu', 'cam', 'đỏ', 'tím', 'xanh – trọn tháng'];
  function streakHTML(cid, stId, sheetIds) {
    const k = streakOf(cid, stId, sheetIds);
    const one = (o, kind, lbl, what) => o.cur ? `<span class="streak t${streakTier(o.cur)}" data-kind="${kind}" title="${kind === 'att' ? `Đi học: ${o.cur}/${STREAK_MAX} buổi được ✓ điểm danh trong tháng` : `Chuỗi ${what}: ${o.cur}/${STREAK_MAX} buổi liên tiếp trong tháng · dài nhất ${o.best} buổi`} · lửa ${STREAK_TIER_NAME[streakTier(o.cur)]}"><i>🔥</i>${o.cur}<small>${lbl}</small></span>` : '';
    return one(k.att, 'att', 'đi học', 'đi học') + one(k.hw, 'hw', 'BTVN', 'làm BTVN đầy đủ');
  }

  function updateRow(tr) {
    const sh = sheetData(ui.cls, ui.sheet);
    const stId = tr.dataset.st;
    const pill = tr.querySelector('[data-pill]');
    if (pill) pill.innerHTML = pillHTML(sh, stId);
    const avg = studentAvg(sh, stId);
    const att = attendance(sh, stId);
    tr.querySelector('[data-att]').textContent = att === null ? '—' : `${att}/${sh.sessions.length}`;
    tr.querySelector('[data-avg]').innerHTML = `<span class="conv ${gradeClass(avg)}">${fmt(avg)}</span>`;
    tr.querySelectorAll('[data-stat]').forEach(td => {
      const x = statColsOf(sh).find(y => y.def.key === td.dataset.stat);
      if (x) td.innerHTML = pctHTML(statOf(sh, stId, x.def, x.col));
    });
  }

  function updateScoreCell(tr, sid, key) {
    // ô đã bị vẽ lại / đã chuyển sang sheet khác thì bỏ qua
    if (!tr || !tr.isConnected || sheetDef(ui.sheet).type !== 'sessions') return;
    const sh = sheetData(ui.cls, ui.sheet);
    const v = getCell(sh, tr.dataset.st, sid, key);
    const t = getTotal(sh, sid, key);
    const input = tr.querySelector(`input[data-cell="${CSS.escape(sid + '|' + key)}"]`);
    if (!input) return;
    const col = sh.cols.find(c => c.key === key);
    if (document.activeElement !== input) input.value = scoreDisplay(v, t);
    input.title = scoreTitle(v, t, (col ? col.label : '') + ' – ' + sessionLabel(sh, sid));
    input.classList.toggle('over', num(v) !== null && num(t) !== null && num(v) > num(t));
    input.classList.toggle('nototal', num(v) !== null && (num(t) === null || num(t) <= 0));
    const td = input.closest('td');
    td.classList.remove('tgt-hit', 'tgt-low');
    const tc = targetClass(sh, tr.dataset.st, toTen(v, t), col, sid);
    if (tc) td.classList.add(tc);
  }

  function renderPlan() {
    const sh = sheetData(ui.cls, ui.sheet);
    let h = `<h2 class="print-title">${esc(className(ui.cls))} – Kế hoạch IELTS</h2>`;
    h += `<table class="grid plan"><thead><tr>
      <th class="w-week">STT / Tuần</th><th class="w-date">Ngày</th><th class="w-skill">Kỹ năng</th>
      <th class="w-content">Nội dung bài học</th><th class="w-mat">Tài liệu</th><th class="w-target">Mục tiêu (band)</th>
      <th class="w-done">Hoàn thành</th><th class="w-note">Ghi chú</th><th></th></tr></thead><tbody>`;
    if (!sh.rows.length) h += '<tr><td class="empty" colspan="9">Chưa có kế hoạch. Bấm “+ Thêm dòng kế hoạch”.</td></tr>';
    sh.rows.forEach((r, i) => {
      h += `<tr class="${r.done ? 'done' : ''}" data-row="${i}">
        <td><input data-plan="week" value="${esc(r.week)}"></td>
        <td><input type="date" data-plan="date" value="${esc(r.date)}"></td>
        <td><select data-plan="skill">${SKILLS.map(sk => `<option ${r.skill === sk ? 'selected' : ''}>${sk}</option>`).join('')}</select></td>
        <td><textarea data-plan="content" rows="1">${esc(r.content)}</textarea></td>
        <td><textarea data-plan="material" rows="1">${esc(r.material)}</textarea></td>
        <td><input data-plan="target" value="${esc(r.target)}"></td>
        <td class="chk"><input type="checkbox" data-plan="done" ${r.done ? 'checked' : ''}></td>
        <td><textarea data-plan="note" rows="1">${esc(r.note)}</textarea></td>
        <td><button class="del" data-delrow="${i}" title="Xoá dòng">×</button></td></tr>`;
    });
    h += '</tbody></table>';
    $('#content').innerHTML = h;
  }

  function renderAll() {
    applyFont();
    document.getElementById('app').classList.toggle('sb-collapsed', !!ui.sbCollapsed && !isNarrow());
    renderClassTabs();
    renderSheetTabs();
    renderToolbar();
    renderContent();
  }

  /** Thanh bên: máy tính = thu gọn chỉ còn biểu tượng; điện thoại = trượt ra / vào */
  function isNarrow() { return window.matchMedia('(max-width: 900px)').matches; }
  function toggleSidebar() {
    const app = document.getElementById('app');
    if (isNarrow()) { app.classList.toggle('sb-open'); return; }
    ui.sbCollapsed = !app.classList.contains('sb-collapsed');
    app.classList.toggle('sb-collapsed', ui.sbCollapsed);
    saveUI();
    setTimeout(fixHeader, 220);
  }

  /** Vẽ lại khi người khác sửa, giữ nguyên ô đang nhập của mình */
  const FOCUS_ATTRS = ['data-cell', 'data-total', 'data-name', 'data-target', 'data-plan', 'data-attcell', 'data-sdate', 'data-note', 'data-rv', 'data-rvtext'];
  /** Đổi / xoá ngày của một buổi rồi vẽ lại tiêu đề */
  function setSessionDate(sh, ses, iso) {
    if (iso) ses.date = iso; else delete ses.date;
    sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['sessions'], sh.sessions);
    save(); commitUndo();
    renderContent();
  }
  /** Bấm vào ngày ở tiêu đề buổi: mở lịch chọn ngày; trình duyệt không hỗ trợ thì cho gõ ngày */
  function pickSessionDate(inp) {
    if (!inp) return;
    try { if (typeof inp.showPicker === 'function') { inp.showPicker(); return; } } catch (e) { /* rơi xuống cách gõ tay */ }
    const sh = sheetData(ui.cls, ui.sheet);
    const ses = sh.sessions.find(x => x.id === inp.dataset.sdate);
    if (!ses) return;
    const cur = ses.date ? ses.date.split('-').reverse().join('/') : '';
    const v = prompt('Nhập ngày học (ngày/tháng/năm, VD 16/12/2026).\nĐể trống để xoá ngày.', cur);
    if (v === null) return;
    if (!v.trim()) { setSessionDate(sh, ses, ''); return; }
    const m = /^(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?$/.exec(v.trim());
    if (!m) { toast('Ngày không đúng dạng ngày/tháng/năm'); return; }
    let y = m[3] ? Number(m[3]) : new Date().getFullYear(); if (y < 100) y += 2000;
    const d = new Date(y, Number(m[2]) - 1, Number(m[1]));
    if (d.getDate() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1) { toast('Ngày không hợp lệ'); return; }
    setSessionDate(sh, ses, `${y}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`);
  }
  function renderKeepFocus() {
    const a = document.activeElement;
    let keep = null;
    if (a && $('#content').contains(a)) {
      const attr = FOCUS_ATTRS.find(x => a.hasAttribute(x));
      const tr = a.closest('tr') || a.closest('[data-card]');
      if (attr) {
        keep = { attr, val: a.getAttribute(attr), st: tr && tr.dataset.st, row: tr && tr.dataset.row, value: a.value, type: a.type };
        try { keep.s = a.selectionStart; keep.e = a.selectionEnd; } catch (e) { /* number input */ }
      }
    }
    renderContent();
    if (!keep) return;
    let scope = '#content ';
    if (keep.st) scope += `[data-st="${CSS.escape(keep.st)}"] `;
    else if (keep.row !== undefined) scope += `tr[data-row="${CSS.escape(keep.row)}"] `;
    const el = document.querySelector(`${scope}[${keep.attr}="${CSS.escape(keep.val)}"]`);
    if (!el) return;
    el.focus();
    if (keep.type !== 'checkbox' && el.tagName !== 'BUTTON' && el.tagName !== 'SELECT' && el.value !== keep.value) el.value = keep.value;
    if (keep.s != null) { try { el.setSelectionRange(keep.s, keep.e); } catch (e) { /* ignore */ } }
  }

  // ---------- Sheet theo tháng ----------
  function nextMonthName(cid) {
    const ms = scoreSheetsOf(cid);
    const last = ms[ms.length - 1].name;
    const m = /(\d+)\s*$/.exec(last);
    const n = m ? (Number(m[1]) % 12) + 1 : new Date().getMonth() + 1;
    return 'Tháng ' + n;
  }
  function addMonth() {
    const c = CLASSES.find(x => x.id === ui.cls);
    if (!c) return;
    const name = prompt(`Tên sheet tháng mới cho ${className(ui.cls)}:`, nextMonthName(ui.cls));
    if (!name || !name.trim()) return;
    if (scoreSheetsOf(ui.cls).some(m => m.name.trim().toLowerCase() === name.trim().toLowerCase()) &&
        !confirm(`${className(ui.cls)} đã có sheet “${name.trim()}”. Vẫn tạo thêm sheet trùng tên?`)) return;
    const id = 'mon_' + uid();
    // lấy sẵn bộ cột của tháng gần nhất (hoặc sheet Điểm trên lớp), không lấy điểm
    const ms = c.months || [];
    const src = sheetData(ui.cls, ms.length ? ms[ms.length - 1].id : 'trenlop');
    c.months = [...ms, { id, name: name.trim() }];
    const sh = classData(ui.cls).sheets[id] = {
      sessions: Array.from({ length: DEFAULT_SESSIONS }, (_, i) => ({ id: String(i + 1) })),
      cols: src.cols.map(col => { const x = Object.assign({}, col); delete x.only; delete x.skip; return x; }),
      totals: {}, data: {},
    };
    sync(COL_SHEETS, sheetDocId(ui.cls, id), ['cols'], sh.cols);
    sync(COL_SHEETS, sheetDocId(ui.cls, id), ['sessions'], sh.sessions);
    ui.sheet = id; ui.session = 'all'; saveUI();
    saveConfig();
    renderSheetTabs(); renderToolbar(); renderContent();
  }
  function renameMonth(mid) {
    if (mid === 'trenlop') {
      const c = CLASSES.find(x => x.id === ui.cls);
      if (!c) return;
      const name = prompt('Tên tháng của sheet này:', baseMonthName(ui.cls));
      if (!name || !name.trim()) return;
      c.baseMonth = name.trim();
      saveConfig();
      renderSheetTabs(); renderContent();
      return;
    }
    const c = CLASSES.find(x => (x.months || []).some(m => m.id === mid));
    if (!c) return;
    const m = c.months.find(x => x.id === mid);
    const name = prompt('Tên mới cho sheet:', m.name);
    if (!name || !name.trim()) return;
    c.months = c.months.map(x => x.id === mid ? Object.assign({}, x, { name: name.trim() }) : x);
    saveConfig();
    renderSheetTabs(); renderToolbar(); renderContent();
  }
  function deleteMonth(mid) {
    const c = CLASSES.find(x => (x.months || []).some(m => m.id === mid));
    if (!c) return;
    const m = c.months.find(x => x.id === mid);
    if (!confirm(`Xoá sheet “${m.name}” của ${className(c.id)}?\n\nĐiểm trong sheet vẫn được giữ: có thể bấm Hoàn tác (Ctrl+Z) hoặc khôi phục trong ⚙ Lớp → “Tháng đã xoá”.`)) return;
    const pos = c.months.findIndex(x => x.id === mid);
    c.months = c.months.filter(x => x.id !== mid);
    c.monthsTrash = [Object.assign({}, m, { deletedAt: Date.now(), pos }), ...(c.monthsTrash || [])];
    if (ui.sheet === mid) { ui.sheet = 'trenlop'; ui.session = 'all'; saveUI(); }
    saveConfig();
    renderSheetTabs(); renderToolbar(); renderContent();
    if ($('#classDialog').open) renderClassManager();
  }
  function restoreMonth(cid, mid) {
    const c = CLASSES.find(x => x.id === cid);
    if (!c) return;
    const m = (c.monthsTrash || []).find(x => x.id === mid);
    if (!m) return;
    c.monthsTrash = c.monthsTrash.filter(x => x.id !== mid);
    const back = { id: m.id, name: m.name };
    const ms = (c.months || []).slice();
    ms.splice(Number.isInteger(m.pos) ? Math.min(m.pos, ms.length) : ms.length, 0, back);
    c.months = ms;
    ui.cls = cid; ui.sheet = mid; ui.session = 'all'; saveUI();
    saveConfig();
    renderClassTabs(); renderSheetTabs(); renderToolbar(); renderContent();
    if ($('#classDialog').open) renderClassManager();
  }

  // ---------- Nhận xét: lấy điểm khảo sát + tự viết nhận xét ----------
  /** Các tháng khảo sát đang chọn (chọn được nhiều tháng, VD: tháng 10 + 11) */
  function reviewMonthIds() {
    const ks = sheetData(ui.cls, 'khaosat');
    const ids = ks.sessions.map(s => s.id);
    let saved = ui.reviewMonths[ui.cls];
    if (typeof saved === 'string') saved = saved.split('+');
    if (Array.isArray(saved)) {
      const ok = ids.filter(x => saved.includes(x));
      if (ok.length) return ok;
    }
    // mặc định: tháng gần nhất có điểm
    const students = classData(ui.cls).students;
    for (let i = ids.length - 1; i >= 0; i--) {
      const sid = ids[i];
      if (students.some(st => colsFor(ks, sid).some(c => c.type === 'score' && toTen(getCell(ks, st.id, sid, c.key), getTotal(ks, sid, c.key)) !== null))) return [sid];
    }
    return ids.length ? [ids[ids.length - 1]] : [];
  }
  /** Khoá lưu nhận xét cho lựa chọn tháng hiện tại, VD "t10+t11" */
  function reviewMonth() { return reviewMonthIds().join('+'); }
  /** Tên kỹ năng: Nghe / Nói / Bài làm */
  function shortLabel(label) { return String(label || '').replace(/^\s*điểm\s+/i, '').trim().toLowerCase(); }
  function skillRank(label) { const t = shortLabel(label); return /nghe/.test(t) ? 0 : /nói/.test(t) ? 1 : /bài làm|bài tập/.test(t) ? 2 : 3; }
  /** Điểm khảo sát của 1 HS trong 1 tháng, theo thứ tự Nghe – Nói – Bài làm */
  function reviewScores(stId, sid) {
    const ks = sheetData(ui.cls, 'khaosat');
    return colsFor(ks, sid).filter(c => c.type === 'score').slice().sort((a, b) => skillRank(a.label) - skillRank(b.label)).map(c => ({
      col: c, label: shortLabel(c.label), value: toTen(getCell(ks, stId, sid, c.key), getTotal(ks, sid, c.key)),
    }));
  }
  function avgOf(scores) {
    const v = scores.map(x => x.value).filter(x => x !== null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  }
  const dot = n => String(Math.round(n * 100) / 100);
  const dot1 = n => String(Math.round(n * 10) / 10);
  const cap = t => t ? t.charAt(0).toUpperCase() + t.slice(1) : t;

  // ---------- Bộ câu mẫu (lời văn gửi phụ huynh) ----------
  // Từ khoá cô ghi ở cột Điểm mạnh → cụm từ trau chuốt (ghép sau "Con …")
  const STRONG_LIB = [
    [/tự tin|mạnh dạn|\bnói\b|giao tiếp/, 'tự tin, mạnh dạn khi giao tiếp bằng tiếng Anh'],
    [/phát âm/, 'phát âm chuẩn, rõ ràng'],
    [/ngữ pháp|cấu trúc/, 'nắm vững cấu trúc câu, ngữ pháp'],
    [/\bnghe\b/, 'có kỹ năng nghe hiểu tốt'],
    [/đọc/, 'đọc hiểu nhanh, chính xác'],
    [/từ mới|từ vựng/, 'chăm học từ mới, vốn từ vựng phong phú'],
    [/trọng tâm|học bài/, 'nắm chắc kiến thức trọng tâm'],
    [/btvn|bài tập về nhà|bài về nhà/, 'hoàn thành bài tập về nhà đầy đủ'],
    [/viết/, 'viết câu mạch lạc, diễn đạt rõ ý'],
    [/phát biểu|xây dựng bài|tích cực/, 'tích cực phát biểu xây dựng bài'],
    [/tập trung|chú ý/, 'tập trung, chú ý nghe giảng'],
    [/chăm|chịu khó/, 'chăm chỉ, chịu khó'],
    [/tiến bộ/, 'tiến bộ rõ rệt so với trước'],
    [/cẩn thận/, 'làm bài cẩn thận'],
    [/ngoan|lễ phép/, 'ngoan ngoãn, lễ phép'],
    [/sáng tạo/, 'có nhiều ý tưởng sáng tạo'],
  ];
  // Từ khoá ở cột Cần cải thiện → [điều cần cải thiện, gợi ý ngắn]
  const WEAK_LIB = [
    [/đọc\s*(kỹ\s*)?đề|đề bài|(^|\s)đề(\s|$)/, 'đọc kỹ đề bài trước khi làm', 'con gạch chân từ khóa trong đề rồi đối chiếu lại đáp án.'],
    [/lỗi( sai)? nhỏ|cẩn thận|ẩu|sót|lỗi sai/, 'cẩn thận hơn để tránh những lỗi sai nhỏ', 'con đọc lại bài một lượt trước khi nộp.'],
    [/viết lại câu/, 'luyện thêm dạng viết lại câu', 'mỗi ngày con làm 5 câu theo các cấu trúc đã học.'],
    [/chính tả/, 'chú ý viết đúng chính tả', 'con ghi lại những từ hay sai và tự kiểm tra mỗi ngày.'],
    [/phát âm/, 'luyện phát âm chuẩn hơn', 'mỗi ngày con nghe và nhại theo audio bài học khoảng 10 phút.'],
    [/từ mới|từ vựng|vốn từ/, 'ôn từ vựng đều đặn hơn', 'mỗi ngày con học 5–10 từ bằng flashcard.'],
    [/trọng tâm|học bài/, 'ôn lại kiến thức trọng tâm kỹ hơn', 'con xem lại phần trọng tâm trong vở trước mỗi buổi học.'],
    [/ngữ pháp|cấu trúc|(^|\s)thì(\s|$)/, 'củng cố thêm kiến thức ngữ pháp', 'con ôn lại công thức và làm thêm 5–10 câu mỗi ngày.'],
    [/tập trung|mất trật tự|nói chuyện|làm việc riêng/, 'tập trung hơn trong giờ học', 'con ghi chép ý chính khi cô giảng bài.'],
    [/\bnghe\b/, 'luyện thêm kỹ năng nghe', 'mỗi ngày con nghe lại bài trên lớp kèm transcript 10–15 phút.'],
    [/đọc/, 'rèn thêm kỹ năng đọc hiểu', 'mỗi ngày con đọc một đoạn ngắn và tóm tắt ý chính.'],
    [/\bnói\b|tự tin|rụt rè|nhút nhát/, 'mạnh dạn, tự tin hơn khi nói', 'mỗi ngày con tập nói 3–5 câu về một chủ đề quen thuộc.'],
    [/viết/, 'luyện thêm kỹ năng viết', 'mỗi tuần con viết một đoạn ngắn 5–7 câu để cô chữa.'],
    [/chép phạt/, 'hoàn thành bài chép phạt đúng hạn', 'con làm ngay trong buổi tối được giao.'],
    [/btvn|bài tập về nhà|bài về nhà|bài tập/, 'hoàn thành bài tập về nhà đầy đủ hơn', 'con làm bài ngay trong ngày được giao, bố mẹ nhắc con giúp cô.'],
    [/muộn|vắng|nghỉ/, 'đi học đầy đủ, đúng giờ', 'khi phải nghỉ, con xin bài và làm bù trong tuần.'],
    [/phát biểu|xung phong|hăng hái/, 'hăng hái phát biểu xây dựng bài hơn', 'mỗi buổi con đặt mục tiêu giơ tay phát biểu ít nhất 2 lần.'],
    [/sách vở|đồ dùng|quên/, 'chuẩn bị đầy đủ sách vở, đồ dùng học tập', 'con soạn cặp sách từ tối hôm trước theo thời khoá biểu.'],
    [/ghi chép|chép bài|ghi bài/, 'ghi chép bài đầy đủ hơn', 'con ghi lại ý chính và ví dụ cô viết trên bảng.'],
  ];
  const DEFAULT_TIP = 'con đặt một mục tiêu nhỏ mỗi tuần, cô và bố mẹ cùng theo dõi để nhắc nhở con.';

  function splitItems(text) {
    return String(text || '').split(/\n|;|•/).map(x => x.replace(/^\s*[-–+*]\s*/, '').trim().replace(/[.。]+$/, '')).filter(Boolean);
  }
  function expandAbbr(t) { return t.replace(/\bbtvn\b/gi, 'bài tập về nhà').replace(/\bktdg\b/gi, 'kiểm tra đầu giờ'); }
  /** Bỏ chữ "con" ở đầu và viết thường chữ cái đầu để ghép vào câu */
  function clean(t) { return expandAbbr(t).trim().replace(/^con\s+/i, '').replace(/^./, ch => ch.toLowerCase()); }
  /** phần ngữ cảnh cô ghi thêm, ví dụ "… khi viết lại câu" */
  function contextTail(t) { const m = /\s(khi|ở|trong|phần)\s.+$/i.exec(t); return m ? expandAbbr(m[0]) : ''; }
  function wordCount(t) { return t.split(/\s+/).filter(Boolean).length; }
  /** a, b và c */
  function joinVi(arr) { return arr.length > 1 ? arr.slice(0, -1).join(', ') + ' và ' + arr[arr.length - 1] : (arr[0] || ''); }

  /** Mỗi ý cô ghi → một cụm từ (giữ lời cô nếu ý dài hoặc không khớp từ khoá) */
  function strongPhrase(it) {
    const low = it.toLowerCase();
    if (wordCount(it) >= 10) return clean(it);
    let hits = [...new Set(STRONG_LIB.filter(([re]) => re.test(low)).map(x => x[1]))];
    // "chăm chỉ, chịu khó" chung chung: bỏ nếu đã có ý cụ thể hơn (VD: chăm học từ mới)
    if (hits.length > 1) hits = hits.filter(h => h !== 'chăm chỉ, chịu khó');
    return hits.length ? hits.join(', ') : clean(it);
  }
  // Ý cô ghi trộn khen + góp ý: tự tách theo chữ (tốt/ổn/tiến bộ… = khen; cần/chưa/còn/tuy nhiên… = góp ý)
  const NEG_RE = /(^|[\s,.;])(cần|chưa|còn|yếu|kém|hạn chế|sai|quên|ẩu|rụt rè|nhút nhát|không)(?=$|[\s,.;])/i;
  const POS_RE = /có cải thiện|đã cải thiện|tốt|ổn|tiến bộ|vững|tự tin|chăm|giỏi|chuẩn|trôi chảy|nhanh|đầy đủ|cẩn thận|tích cực|rõ ràng|chắc|lưu loát/i;
  function classify(it) {
    const m = /^(.*?)[\s,.;]+(tuy nhiên|nhưng|song|con cần|cần|còn)(\s.*)$/i.exec(it);
    if (m && m[1].trim() && POS_RE.test(m[1]) && !NEG_RE.test(m[1])) {
      const conn = m[2].toLowerCase();
      const rest = (/^(tuy nhiên|nhưng|song)$/.test(conn) ? m[3] : conn + m[3]).trim().replace(/^[,\s]+/, '');
      return { strong: [m[1].trim().replace(/[,\s]+$/, '')], weak: rest ? [rest] : [] };
    }
    if (NEG_RE.test(it)) return { strong: [], weak: [it] };
    if (POS_RE.test(it)) return { strong: [it], weak: [] };
    // không có chữ khen / chê: khớp một vấn đề quen thuộc (đọc đề, lỗi nhỏ, chính tả…) thì là góp ý
    const low = it.toLowerCase();
    return WEAK_LIB.some(([re]) => re.test(low)) ? { strong: [], weak: [it] } : { strong: [it], weak: [] };
  }
  const isSkillWord = t => /^(kĩ|kỹ) năng/i.test(t);
  /** Một ý tốt → câu: giữ lời cô (ý dài) hoặc dùng cụm từ trau chuốt (ý ngắn) */
  function strongSentence(it) {
    const body = clean(it);
    return cap((isSkillWord(body) ? '' : 'Con ') + body) + '.';
  }
  /** Một ý cần cải thiện → câu ngắn kèm gợi ý */
  const SECTION_TIP = {
    vocab: 'mỗi ngày con ôn 5–10 từ bằng flashcard và xem lại phần trọng tâm trước buổi học.',
    btvn: 'con làm bài ngay trong ngày được giao, bố mẹ nhắc con giúp cô.',
  };
  function weakSentence(it, sec) {
    const low = it.toLowerCase();
    // gợi ý theo từ khoá xuất hiện đầu tiên trong câu
    let hit = null, at = Infinity;
    WEAK_LIB.forEach(e => { const i = low.search(e[0]); if (i >= 0 && i < at) { at = i; hit = e; } });
    let sentence;
    const body = clean(it);
    if (isSkillWord(body)) sentence = body;                              // "Kĩ năng nói còn chưa tốt…"
    else if (NEG_RE.test(body) || /^nên\s/.test(body)) sentence = 'Con ' + body;   // giữ lời cô
    else if (hit) sentence = 'Con cần ' + hit[1] + contextTail(it);     // "lỗi nhỏ khi viết lại câu" → câu trau chuốt
    else sentence = 'Con cần ' + body;
    return `${cap(sentence)}. Gợi ý: ${hit ? hit[2] : (SECTION_TIP[sec] || DEFAULT_TIP)}`;
  }
  const joinPh = g => g.length < 2 ? (g[0] || '') : g.slice(0, -1).join(', ') + (g.some(x => x.includes(',')) ? ', đồng thời ' : ' và ') + g[g.length - 1];

  // Ý về từ vựng / BTVN (dù ghi ở cột nào) đưa sang mục 2 / mục 3
  const SECTION_OVERRIDE = [
    ['btvn', /btvn|bài tập về nhà|bài về nhà|chép phạt/],
    ['vocab', /từ mới|từ vựng|vốn từ|trọng tâm|học bài/],
  ];
  // Ý ghi theo kiểu cũ (Điểm mạnh / Cần cải thiện): đoán cột theo từ khoá xuất hiện trước
  function legacyCol(it) {
    const low = it.toLowerCase();
    const a = low.search(/nghe|nói|noí|đọc|viết|phát âm|trọng âm|tự tin/);
    const b = low.search(/viết lại câu|đề|lỗi|cẩn thận|ngữ pháp|làm bài|tập trung|nói chuyện|làm việc riêng/);
    if (a < 0) return 'test';
    if (b < 0) return 'skill';
    return a < b ? 'skill' : 'test';
  }
  function legacySection(it) {
    const o = SECTION_OVERRIDE.find(([, re]) => re.test(it.toLowerCase()));
    return o ? o[0] : legacyCol(it);
  }
  /** Ý cô ghi ở 1 cột ('skill' → mục 4, 'test' → mục 5), giữ nguyên thứ tự.
   *  Trả về [{text, kind}] — kind 'strong'/'weak' chỉ có với ý ghi kiểu cũ (Điểm mạnh / Cần cải thiện). */
  function columnNotes(item, col) {
    item = item || {};
    if (item.skill !== undefined || item.test !== undefined) return splitItems(item[col]).map(text => ({ text }));
    return [...splitItems(item.strong).map(text => ({ text, kind: 'strong' })), ...splitItems(item.weak).map(text => ({ text, kind: 'weak' }))]
      .filter(x => legacyCol(x.text) === col);
  }
  /** Một ý cô ghi → câu hoàn chỉnh: phần khen giữ lời cô, phần góp ý kèm gợi ý ngắn */
  function noteSentence(note, sec) {
    const fixed = KW_SENT[note.text.toLowerCase()];
    if (fixed) return fixed;
    const c = note.kind ? { strong: note.kind === 'strong' ? [note.text] : [], weak: note.kind === 'weak' ? [note.text] : [] } : classify(note.text);
    const parts = c.strong.map(x => wordCount(x) < 5 ? `Con ${strongPhrase(x)}.` : strongSentence(x));
    c.weak.forEach(x => parts.push(weakSentence(x, sec)));
    return parts.join(' ');
  }
  /** Mục 4 / mục 5 từ cột tương ứng: mỗi ý một dòng */
  function columnText(item, col) {
    const lines = columnNotes(item, col).map(n => noteSentence(n, col)).filter(Boolean);
    return lines.length ? '\n' + lines.map(l => '- ' + l).join('\n') : '';
  }
  /** Câu từ các ý cô ghi trong một mục: ý ngắn gộp lại cho gọn, ý dài giữ lời cô */
  function notesText(n, sec) {
    const parts = [];
    const short = n.strong.filter(x => wordCount(x) < 5), long = n.strong.filter(x => wordCount(x) >= 5);
    const ph = [...new Set(short.map(strongPhrase))];
    if (ph.length) parts.push(`Con ${joinPh(ph)}.`);
    long.forEach(x => parts.push(strongSentence(x)));
    n.weak.forEach(w => parts.push(weakSentence(w, sec)));
    return parts.join(' ');
  }

  // ---- Tỷ lệ BTVN / từ mới / trọng tâm của các tháng đang chọn ----
  function monthNo(t) { const m = /tháng\s*(\d+)/i.exec(t || ''); return m ? Number(m[1]) : null; }
  /** Sheet điểm trên lớp đúng tháng với tháng khảo sát. Không có thì bỏ qua (để trống). */
  function diligenceSheet(sid) {
    const ks = sheetData(ui.cls, 'khaosat');
    const want = monthNo(sessionLabel(ks, sid));
    return want === null ? null : (scoreSheetsOf(ui.cls).find(m => monthNo(m.name) === want) || null);
  }
  /** Cộng dồn tỷ lệ qua các tháng: {btvn, tumoi, kttt: {ok,total}, sheets:[tên]} */
  function diligenceOf(stId, key) {
    const out = { btvn: { ok: 0, total: 0 }, tumoi: { ok: 0, total: 0 }, kttt: { ok: 0, total: 0 }, sheets: [] };
    String(key).split('+').filter(Boolean).forEach(sid => {
      const m = diligenceSheet(sid);
      if (!m) return;
      out.sheets.push(m.name);
      const sh = sheetData(ui.cls, m.id);
      statColsOf(sh).forEach(x => { const r = statOf(sh, stId, x.def, x.col); out[x.def.key].ok += r.ok; out[x.def.key].total += r.total; });
    });
    return out;
  }
  const MIN_SESSIONS = 2;   // cần ít nhất 2 buổi / 2 bài có dữ liệu mới đánh giá

  /** Gắn số liệu vào cuối câu đầu: "Con … đầy đủ (2/2 buổi)." */
  function withCount(text, nums) {
    if (!text || !nums) return text;
    const i = text.indexOf('.');
    return i < 0 ? `${text} (${nums})` : `${text.slice(0, i)} (${nums})${text.slice(i)}`;
  }
  // ---- 5 mục của mẫu nhận xét ----
  function secScores(st, ids) {
    const ks = sheetData(ui.cls, 'khaosat');
    const parts = [], all = [], bySkill = {};
    ids.forEach(sid => {
      const sc = reviewScores(st.id, sid).filter(x => x.value !== null);
      if (!sc.length) return;
      sc.forEach(x => { all.push(x.value); (bySkill[x.label] = bySkill[x.label] || []).push(x.value); });
      const line = sc.map(x => `${cap(x.label)} ${dot(x.value)}`).join(' – ');
      parts.push(ids.length > 1 ? `${sessionLabel(ks, sid)}: ${line}` : line);
    });
    if (!all.length) return '';
    const avg = all.reduce((a, b) => a + b, 0) / all.length;
    return `${parts.join('; ')} (trung bình ${dot1(avg)}).`;
  }
  function secVocab(dg) {
    const t = dg.tumoi, k = dg.kttt;
    const ok = t.ok + k.ok, total = t.total + k.total;
    const nums = [t.total ? `từ vựng đạt ${t.ok}/${t.total} bài` : '', k.total ? `trọng tâm đạt ${k.ok}/${k.total} bài` : ''].filter(Boolean).join(', ');
    let auto = '';
    if (total >= MIN_SESSIONS) {
      const r = ok / total;
      if (r >= 0.8) auto = `Con học bài chăm chỉ, nắm chắc từ vựng và kiến thức trọng tâm (${nums}).`;
      else if (r >= 0.5) auto = `Con đã có cố gắng (${nums}) nhưng cần ôn luyện thường xuyên hơn. Gợi ý: mỗi ngày con ôn 5–10 từ bằng flashcard và xem lại phần trọng tâm trước buổi học.`;
      else auto = `Con chưa nắm chắc từ vựng và kiến thức trọng tâm (${nums}). Gợi ý: mỗi ngày con học 5–10 từ và nhờ bố mẹ kiểm tra lại, trước buổi học ôn lại phần trọng tâm.`;
    }
    return auto;
  }
  /** Mục 3: luôn có nội dung — theo tỷ lệ làm BTVN (từ 1 buổi được chấm), chưa có dữ liệu thì nhắc chung */
  function secBtvn(dg) {
    const b = dg.btvn;
    if (!b.total) return 'Con cần duy trì làm bài tập về nhà đầy đủ, đều đặn sau mỗi buổi học.';
    const r = b.ok / b.total;
    if (r >= 0.9) return `Con hoàn thành bài tập về nhà đầy đủ, đều đặn (${b.ok}/${b.total} buổi).`;
    if (r >= 0.6) return `Con đã có ý thức làm bài tập về nhà nhưng cần duy trì đều đặn hơn (${b.ok}/${b.total} buổi). Gợi ý: con làm bài ngay trong ngày được giao, bố mẹ nhắc con giúp cô.`;
    return `Con chưa hoàn thành bài tập về nhà đầy đủ (mới làm ${b.ok}/${b.total} buổi). Gợi ý: con dành một khung giờ cố định mỗi tối để làm bài.`;
  }
  /** Mục 4: ý ở cột "Kỹ năng Nghe – Nói – Đọc – Viết"; để trống thì dựa vào điểm Nghe / Nói */
  function secSkills(st, ids, item) {
    const notes = columnText(item, 'skill');
    if (notes) return notes;
    const by = {};
    ids.forEach(sid => reviewScores(st.id, sid).forEach(x => { if (x.value !== null) (by[x.label] = by[x.label] || []).push(x.value); }));
    const avg = k => by[k] ? by[k].reduce((a, b) => a + b, 0) / by[k].length : null;
    const lines = [];
    [['nghe', 'Nghe', 'có kỹ năng nghe hiểu tốt'], ['nói', 'Nói', 'tự tin, mạnh dạn khi nói tiếng Anh']].forEach(([k, label, good]) => {
      const v = avg(k);
      if (v === null) return;
      if (v >= 8) lines.push(`- ${label}: Con ${good} (${dot(v)} điểm).`);
      else if (v >= 6.5) lines.push(`- ${label}: Con đạt mức khá (${dot(v)} điểm), cần luyện thêm để tiến bộ hơn.`);
      else lines.push(`- ${label}: ${weakSentence(k)}`);
    });
    return lines.length ? '\n' + lines.join('\n') : '';
  }
  function secTest(st, ids, item) {
    const notes = columnText(item, 'test');
    if (notes) return notes;
    const v = [];
    ids.forEach(sid => reviewScores(st.id, sid).forEach(x => { if (x.value !== null && /bài làm|bài tập/.test(x.label)) v.push(x.value); }));
    if (!v.length) return '';
    const a = v.reduce((x, y) => x + y, 0) / v.length;
    if (a >= 8) return 'Con làm bài cẩn thận, trình bày rõ ràng.';
    if (a >= 6.5) return 'Con làm bài khá tốt nhưng cần đọc kỹ đề và kiểm tra lại bài trước khi nộp.';
    return 'Con cần cẩn thận hơn khi làm bài. Gợi ý: con đọc kỹ đề, gạch chân từ khóa và soát lại đáp án trước khi nộp.';
  }

  /** Mẫu nhận xét gửi phụ huynh (5 mục) */
  function generateComment(st, key, item) {
    const ks = sheetData(ui.cls, 'khaosat');
    const ids = String(key).split('+').filter(Boolean);
    const nums = ids.map(sid => monthNo(sessionLabel(ks, sid))).filter(x => x !== null);
    const months = nums.length ? 'tháng ' + nums.join(' + ') : 'tháng ' + (new Date().getMonth() + 1);
    const dg = diligenceOf(st.id, key);
    const line = (no, title, text) => `${no}. ${title}: ${text || ''}`.trimEnd();
    return [
      `🌟 Kính gửi PH nhận xét môn Tiếng Anh ${months} của con ${st.name}`,
      line(1, 'Điểm kiểm tra cuối tháng', secScores(st, ids)),
      line(2, 'Từ vựng và kiến thức trọng tâm', secVocab(dg)),
      line(3, 'Bài tập về nhà', secBtvn(dg)),
      line(4, 'Kỹ năng Nghe – Nói – Đọc – Viết', secSkills(st, ids, item)),
      line(5, 'Kỹ năng làm bài', secTest(st, ids, item)),
      '❤️ Kính mong PH tiếp tục quan tâm, phối hợp cùng cô để giúp con tiến bộ hơn mỗi ngày. Cô cảm ơn sự đồng hành của Quý phụ huynh!',
    ].join('\n');
  }
  function reviewItem(stId, sid) {
    const rv = sheetData(ui.cls, 'nhanxet');
    return (rv.items[sid] && rv.items[sid][stId]) || {};
  }
  /** Các ý cô ghi mà bản sửa tay được viết dựa trên */
  function basisOf(it) { return ['skill', 'test', 'strong', 'weak'].map(k => (it[k] || '').trim()).join('\u0001'); }
  /** Bản sửa tay còn dùng được không (chưa có ý mới so với lúc sửa) */
  function hasOverride(it) { return typeof it.text === 'string' && !!it.text && (it.basis === undefined || it.basis === basisOf(it)); }
  function reviewText(st, sid) {
    const it = reviewItem(st.id, sid);
    return hasOverride(it) ? it.text : generateComment(st, sid, it);
  }
  function setReviewField(stId, sid, field, value) {
    const rv = sheetData(ui.cls, 'nhanxet');
    if (!rv.items[sid]) rv.items[sid] = {};
    if (!rv.items[sid][stId]) rv.items[sid][stId] = {};
    if (value) rv.items[sid][stId][field] = value; else delete rv.items[sid][stId][field];
    sync(COL_SHEETS, sheetDocId(ui.cls, 'nhanxet'), ['items', sid, stId, field], value || undefined);
    save();
  }

  /** Từ khoá gợi ý cho 2 ô nhận xét ngắn – chia nhóm theo kỹ năng / dạng bài.
   *  Mỗi từ khoá có sẵn câu hoàn chỉnh (và gợi ý cho ý cần cải thiện). */
  const RV_KW = {
    skill: [
      { g: '🎧 Nghe', good: [
        ['nghe hiểu tốt', 'Con có kỹ năng nghe hiểu tốt, nắm được ý chính của bài nghe.'],
        ['nghe điền từ chính xác', 'Con nghe điền từ chính xác, bắt được các từ khóa quan trọng.'],
        ['nghe chọn đáp án tốt', 'Con làm tốt dạng nghe chọn đáp án.'],
        ['chép nghe đầy đủ', 'Con hoàn thành bài chép nghe đầy đủ, chính xác.'],
        ['quen tốc độ nói nhanh', 'Con đã quen với tốc độ nói nhanh trong bài nghe.'],
        ['kỹ năng nghe tiến bộ', 'Kỹ năng nghe của con có tiến bộ rõ rệt so với trước.'],
      ], bad: [
        ['nghe điền từ còn sai', 'Con nghe điền từ còn sai một số từ.', 'mỗi ngày con nghe lại bài kèm transcript 10–15 phút, chú ý các từ khóa.'],
        ['nghe được nhưng viết sai chính tả', 'Con nghe được nhưng còn viết sai chính tả từ.', 'con ghi lại các từ hay sai và luyện viết lại mỗi ngày.'],
        ['chưa bắt được ý chính', 'Con chưa bắt được ý chính của bài nghe.', 'trước khi nghe con đọc kỹ câu hỏi và đoán trước nội dung.'],
        ['chưa quen tốc độ nói nhanh', 'Con chưa quen với tốc độ nói nhanh trong bài nghe.', 'mỗi ngày con nghe một video tiếng Anh ngắn, bắt đầu từ tốc độ chậm.'],
        ['hay chọn nhầm đáp án bẫy', 'Con còn hay chọn nhầm đáp án bẫy khi nghe.', 'con nghe hết câu, chú ý các từ như but, however, actually rồi mới chọn.'],
        ['chép nghe chưa đầy đủ', 'Con làm bài chép nghe chưa đầy đủ.', 'con nghe từng câu ngắn, dừng lại chép rồi mới nghe tiếp.'],
        ['mất tập trung khi nghe bài dài', 'Con dễ mất tập trung với các bài nghe dài.', 'con luyện nghe các đoạn 2–3 phút rồi tóm tắt lại ý chính.'],
      ] },
      { g: '🗣️ Nói', good: [
        ['nói tự tin, lưu loát', 'Con tự tin, mạnh dạn và nói khá lưu loát.'],
        ['phát âm chuẩn', 'Con phát âm chuẩn, rõ ràng.'],
        ['ngữ điệu tự nhiên', 'Con nói với ngữ điệu tự nhiên, có nhấn nhá.'],
        ['trả lời đủ ý, có mở rộng', 'Con trả lời câu hỏi đầy đủ ý và biết mở rộng câu trả lời.'],
        ['dùng từ vựng phong phú khi nói', 'Con dùng từ vựng phong phú khi nói.'],
        ['hăng hái luyện nói', 'Con hăng hái tham gia các hoạt động luyện nói trên lớp.'],
      ], bad: [
        ['nói chưa tự tin', 'Con nói chưa tự tin, còn rụt rè.', 'mỗi ngày con tập nói 3–5 câu về một chủ đề quen thuộc.'],
        ['phát âm chưa chuẩn', 'Con phát âm một số từ chưa chuẩn.', 'mỗi ngày con nghe và nhại theo audio bài học khoảng 10 phút.'],
        ['hay quên âm cuối', 'Con còn hay quên phát âm âm cuối (s, ed, t…).', 'con luyện đọc chậm, chú ý bật rõ âm cuối của từ.'],
        ['đặt sai trọng âm', 'Con còn đặt sai trọng âm ở một số từ.', 'khi học từ mới con tra phiên âm và đánh dấu trọng âm.'],
        ['trả lời còn quá ngắn', 'Con trả lời còn quá ngắn, chưa mở rộng ý.', 'con tập trả lời theo công thức: câu trả lời – lý do – ví dụ.'],
        ['nói còn ngập ngừng', 'Con nói còn ngập ngừng, chưa trôi chảy.', 'con chuẩn bị ý trước và tập nói thành tiếng trước gương.'],
        ['nói còn sai ngữ pháp', 'Con còn mắc lỗi ngữ pháp khi nói.', 'con chú ý thì và cách chia động từ khi nói.'],
      ] },
      { g: '📖 Đọc', good: [
        ['đọc hiểu tốt', 'Con đọc hiểu tốt, nắm được ý chính của đoạn văn.'],
        ['tìm thông tin nhanh', 'Con tìm thông tin trong bài đọc nhanh và chính xác.'],
        ['đoán nghĩa từ theo ngữ cảnh tốt', 'Con biết đoán nghĩa từ mới dựa vào ngữ cảnh.'],
        ['làm tốt câu hỏi suy luận', 'Con làm tốt các câu hỏi suy luận trong bài đọc.'],
        ['đọc to rõ ràng, lưu loát', 'Con đọc to rõ ràng, lưu loát.'],
      ], bad: [
        ['đọc hiểu còn chậm', 'Con đọc hiểu còn chậm.', 'mỗi ngày con đọc một đoạn ngắn và tóm tắt ý chính.'],
        ['chưa tìm được ý chính', 'Con chưa xác định được ý chính của đoạn văn.', 'con đọc kỹ câu đầu và câu cuối mỗi đoạn để nắm ý chính.'],
        ['còn dịch từng từ', 'Con còn hay dịch từng từ nên đọc chậm.', 'con tập đọc lướt để hiểu cả câu thay vì dịch từng từ.'],
        ['vốn từ đọc còn hạn chế', 'Vốn từ của con còn hạn chế nên gặp khó khi đọc hiểu.', 'con ghi lại từ mới trong bài đọc và ôn 5–10 từ mỗi ngày.'],
        ['còn sai câu hỏi suy luận', 'Con còn sai ở các câu hỏi suy luận.', 'con tìm câu chứa thông tin trong bài và gạch chân bằng chứng cho đáp án.'],
        ['đọc to còn vấp', 'Con đọc to chưa rõ ràng, còn vấp.', 'mỗi ngày con đọc to một đoạn ngắn khoảng 5 phút.'],
      ] },
      { g: '✍️ Viết', good: [
        ['viết câu mạch lạc', 'Con viết câu mạch lạc, diễn đạt rõ ý.'],
        ['viết đúng ngữ pháp', 'Con viết câu đúng ngữ pháp.'],
        ['dùng từ nối tốt', 'Con biết dùng từ nối để liên kết các câu.'],
        ['bố cục đoạn văn rõ ràng', 'Đoạn văn của con có bố cục rõ ràng.'],
        ['dùng từ vựng hay khi viết', 'Con biết dùng nhiều từ vựng hay khi viết.'],
        ['chữ viết sạch đẹp', 'Chữ viết của con sạch đẹp, trình bày gọn gàng.'],
      ], bad: [
        ['viết còn sai chính tả', 'Con viết còn sai chính tả một số từ.', 'con ghi lại những từ hay sai và tự kiểm tra mỗi ngày.'],
        ['viết câu còn sai ngữ pháp', 'Câu con viết còn sai ngữ pháp.', 'con ôn lại công thức và làm thêm 5–10 câu mỗi ngày.'],
        ['chia động từ còn sai', 'Con còn chia sai động từ khi viết.', 'con xác định chủ ngữ và thì của câu trước khi chia động từ.'],
        ['thiếu từ nối, câu rời rạc', 'Bài viết của con còn thiếu từ nối, các câu còn rời rạc.', 'con học và áp dụng các từ nối như first, then, because, however.'],
        ['ý còn ít, chưa phát triển', 'Bài viết của con còn ít ý, chưa phát triển ý.', 'trước khi viết con lập dàn ý 3 ý chính kèm ví dụ.'],
        ['câu văn còn đơn giản', 'Con viết câu còn đơn giản, hay lặp cấu trúc.', 'con tập dùng câu ghép và các cấu trúc đã học.'],
        ['chữ viết còn cẩu thả', 'Chữ viết của con còn cẩu thả, khó đọc.', 'con viết chậm lại và trình bày cẩn thận hơn.'],
      ] },
    ],
    test: [
      { g: '🔎 Đọc đề & cẩn thận', good: [
        ['làm bài cẩn thận', 'Con làm bài cẩn thận, ít sai sót.'],
        ['đọc kỹ đề', 'Con có thói quen đọc kỹ đề trước khi làm bài.'],
        ['biết soát lại bài', 'Con biết soát lại bài trước khi nộp.'],
        ['trình bày rõ ràng', 'Con trình bày bài rõ ràng, sạch đẹp.'],
      ], bad: [
        ['cần đọc kỹ đề', 'Con cần đọc kỹ đề bài trước khi làm.', 'con gạch chân từ khóa trong đề rồi đối chiếu lại đáp án.'],
        ['làm bài còn ẩu', 'Con làm bài còn ẩu, hay sai những lỗi không đáng có.', 'con đọc lại bài một lượt trước khi nộp.'],
        ['còn lỗi sai nhỏ', 'Con còn mắc một số lỗi sai nhỏ.', 'con đọc lại bài một lượt trước khi nộp.'],
        ['còn bỏ sót câu', 'Con còn bỏ sót câu khi làm bài.', 'làm xong con đếm lại số câu và kiểm tra đã đủ đáp án chưa.'],
        ['chưa soát lại bài', 'Con chưa có thói quen soát lại bài.', 'con dành 3–5 phút cuối giờ để kiểm tra lại bài.'],
      ] },
      { g: '📐 Ngữ pháp', good: [
        ['nắm vững ngữ pháp', 'Con nắm vững kiến thức ngữ pháp.'],
        ['chia thì chính xác', 'Con chia thì của động từ chính xác.'],
        ['làm tốt viết lại câu', 'Con làm tốt dạng bài viết lại câu.'],
        ['làm tốt từ loại (word form)', 'Con làm tốt dạng bài từ loại (word form).'],
      ], bad: [
        ['ngữ pháp chưa chắc', 'Kiến thức ngữ pháp của con chưa chắc.', 'con ôn lại công thức và làm thêm 5–10 câu mỗi ngày.'],
        ['còn nhầm lẫn các thì', 'Con còn nhầm lẫn giữa các thì.', 'con lập bảng dấu hiệu nhận biết các thì và ôn lại mỗi tuần.'],
        ['còn lỗi nhỏ khi viết lại câu', 'Con còn mắc lỗi nhỏ khi làm dạng viết lại câu.', 'mỗi ngày con làm 5 câu theo các cấu trúc đã học.'],
        ['còn sai từ loại (word form)', 'Con còn sai ở dạng bài từ loại (word form).', 'con ôn đuôi danh từ, tính từ, trạng từ và xác định vị trí của từ trong câu.'],
        ['còn sai giới từ', 'Con còn hay sai giới từ.', 'con học giới từ theo cụm, ví dụ interested in, good at.'],
        ['chưa vững câu bị động, câu điều kiện', 'Con chưa vững câu bị động và câu điều kiện.', 'con ôn lại công thức và làm thêm bài tập cho từng dạng.'],
      ] },
      { g: '🧩 Dạng bài', good: [
        ['làm tốt trắc nghiệm', 'Con làm tốt phần trắc nghiệm.'],
        ['làm tốt phát âm, trọng âm', 'Con làm tốt phần phát âm và trọng âm.'],
        ['làm tốt đọc điền từ', 'Con làm tốt dạng bài đọc điền từ.'],
        ['làm tốt sắp xếp câu', 'Con làm tốt dạng bài sắp xếp câu.'],
        ['làm tốt viết đoạn văn', 'Con làm tốt phần viết đoạn văn.'],
      ], bad: [
        ['còn sai phát âm, trọng âm', 'Con còn sai ở phần phát âm và trọng âm.', 'khi học từ mới con chú ý phiên âm và đánh dấu trọng âm.'],
        ['còn yếu đọc điền từ', 'Con còn yếu dạng bài đọc điền từ.', 'con đọc cả câu, xác định loại từ cần điền rồi mới chọn đáp án.'],
        ['còn yếu sắp xếp câu', 'Con còn gặp khó ở dạng bài sắp xếp câu.', 'con tìm chủ ngữ – động từ trước rồi ghép các thành phần còn lại.'],
        ['còn yếu tìm lỗi sai', 'Con còn yếu dạng bài tìm lỗi sai.', 'con kiểm tra lần lượt thì, chủ ngữ – động từ, giới từ và từ loại.'],
        ['còn mất điểm viết đoạn văn', 'Phần viết đoạn văn của con còn mất điểm.', 'con lập dàn ý trước khi viết và soát lỗi ngữ pháp sau khi viết.'],
      ] },
      { g: '⏱️ Thời gian & thái độ', good: [
        ['làm bài nhanh, đúng giờ', 'Con làm bài nhanh, hoàn thành đúng thời gian.'],
        ['tập trung trong giờ học', 'Con tập trung, chú ý nghe giảng.'],
        ['tích cực phát biểu', 'Con tích cực phát biểu xây dựng bài.'],
        ['chăm chỉ, chịu khó', 'Con chăm chỉ, chịu khó trong học tập.'],
        ['có tiến bộ rõ rệt', 'Con có tiến bộ rõ rệt so với trước.'],
      ], bad: [
        ['làm bài còn chậm', 'Con làm bài còn chậm, chưa kịp thời gian.', 'con làm câu dễ trước, câu khó để sau và luyện làm đề có bấm giờ.'],
        ['chưa tập trung trong giờ học', 'Con chưa tập trung trong giờ học.', 'con ghi chép ý chính khi cô giảng bài.'],
        ['chưa hăng hái phát biểu', 'Con chưa hăng hái phát biểu xây dựng bài.', 'mỗi buổi con đặt mục tiêu giơ tay phát biểu ít nhất 2 lần.'],
        ['còn nói chuyện riêng', 'Con còn hay nói chuyện riêng trong giờ học.', 'con ngồi ngay ngắn và tập trung vào bài giảng của cô.'],
        ['dễ bỏ cuộc với câu khó', 'Con còn dễ bỏ cuộc khi gặp câu khó.', 'con thử loại trừ các đáp án sai và không bỏ trống câu nào.'],
      ] },
    ],
  };
  /** từ khoá (chữ thường) → câu hoàn chỉnh */
  const KW_SENT = {};
  Object.values(RV_KW).forEach(groups => groups.forEach(g => {
    g.good.forEach(([k, sen]) => { KW_SENT[k.toLowerCase()] = sen; });
    g.bad.forEach(([k, sen, tip]) => { KW_SENT[k.toLowerCase()] = `${sen} Gợi ý: ${tip}`; });
  }));
  const kwTab = {};   // nhóm từ khoá đang mở của từng thẻ: "stId|col" → số thứ tự nhóm
  function legacyText(item, col) {
    return splitItems([item.strong, item.weak].join('\n')).filter(x => legacyCol(x) === col).map(x => '- ' + x).join('\n');
  }
  function noteValue(item, col) {
    return item.skill === undefined && item.test === undefined ? legacyText(item, col) : (item[col] || '');
  }
  function kwChipsHTML(col, value, stId) {
    const have = new Set(splitItems(value).map(x => x.toLowerCase()));
    const groups = RV_KW[col];
    const cur = Math.min(kwTab[stId + '|' + col] || 0, groups.length - 1);
    const tabs = groups.map((g, i) => {
      const n = [...g.good, ...g.bad].filter(([k]) => have.has(k.toLowerCase())).length;
      return `<button type="button" class="kw-tab ${i === cur ? 'on' : ''}" data-kwtab="${i}" data-kwcol="${col}">${esc(g.g)}${n ? `<span class="kw-n">${n}</span>` : ''}</button>`;
    }).join('');
    const g = groups[cur];
    const chip = (k, cls) => `<button type="button" class="kw ${cls} ${have.has(k.toLowerCase()) ? 'on' : ''}" data-kw="${esc(k)}" data-kwcol="${col}">${cls === 'good' ? '＋' : '△'} ${esc(k)}</button>`;
    return `<div class="kw-tabs">${tabs}</div>
      <div class="kw-row"><span class="kw-lbl" title="Điểm tốt">👍</span>${g.good.map(([k]) => chip(k, 'good')).join('')}</div>
      <div class="kw-row"><span class="kw-lbl" title="Cần cải thiện">💡</span>${g.bad.map(([k]) => chip(k, 'bad')).join('')}</div>`;
  }

  function renderReview() {
    const ks = sheetData(ui.cls, 'khaosat');
    const students = classData(ui.cls).students;
    const ids = reviewMonthIds();
    const key = reviewMonth();
    const label = ids.map(sid => sessionLabel(ks, sid)).join(' + ');
    const groups = ids.map(sid => ({ sid, cols: reviewScores('', sid).map(x => x.col) }));
    const shNames = [...new Set(ids.map(diligenceSheet).filter(Boolean).map(m => m.name))].join(' + ') || 'chưa có sheet tháng này';
    let h = `<h2 class="print-title">${esc(className(ui.cls))} – Nhận xét ${esc(label)}</h2>`;
    h += `<div class="rv-intro">💌 Nhận xét gửi phụ huynh – <b>${esc(label)}</b> · chuyên cần lấy từ ${esc(shNames)}.
      Ghi ý ngắn hoặc bấm các từ khoá, phần <b>✨ Nhận xét hoàn chỉnh</b> sẽ tự viết lại.</div>`;
    if (!students.length) h += `<div class="empty rv-empty">Lớp chưa có học sinh.</div>`;
    h += `<div class="rv-cards">`;
    students.forEach((st, i) => {
      const item = reviewItem(st.id, key);
      const vals = [];
      let chips = '';
      groups.forEach(g => g.cols.forEach(c => {
        const v = toTen(getCell(ks, st.id, g.sid, c.key), getTotal(ks, g.sid, c.key));
        if (v !== null) vals.push(v);
        const mon = ids.length > 1 ? ` <i>${esc(sessionLabel(ks, g.sid).replace(/^tháng\s*/i, 'T'))}</i>` : '';
        chips += `<span class="rv-sc ${targetClass(ks, st.id, v, c, g.sid)}"><small>${esc(cap(shortLabel(c.label)))}${mon}</small><b>${v === null ? '–' : fmt(v)}</b></span>`;
      }));
      const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
      chips += `<span class="rv-sc avg ${avg === null ? '' : avg >= 5 ? 'tgt-hit' : 'tgt-low'}"><small>Trung bình</small><b>${avg === null ? '–' : fmt(Math.round(avg * 10) / 10)}</b></span>`;
      const dg = diligenceOf(st.id, key);
      const stat = (t, x) => `<span class="rv-st"><small>${t}</small>${pctHTML(x)}</span>`;
      const av = avatarOf(st.name);
      const edited = hasOverride(item);
      const skillText = noteValue(item, 'skill'), testText = noteValue(item, 'test');
      h += `<div class="rv-card" data-card="${esc(st.id)}" data-st="${esc(st.id)}">
        <div class="rv-head"><span class="av" style="--ah:${av.hue}">${esc(av.ch)}</span>
          <div class="rv-who"><b>${esc(st.name)}</b><small>STT ${i + 1}</small></div>
          <span class="rv-flag" ${edited ? '' : 'hidden'}>✏️ đã sửa tay</span></div>
        <div class="rv-scores">${chips}</div>
        <div class="rv-stats">${stat('Làm BTVN', dg.btvn)}${stat('Đạt từ mới', dg.tumoi)}${stat('Đạt trọng tâm', dg.kttt)}<span class="rv-streak">${streakHTML(ui.cls, st.id, [...new Set(ids.map(diligenceSheet).filter(Boolean).map(m => m.id))])}</span></div>
        <div class="rv-note"><div class="rv-note-h">🎧 Kỹ năng Nghe – Nói – Đọc – Viết</div>
          <textarea data-rv="skill" rows="2" placeholder="Ghi ngắn hoặc bấm từ khoá bên dưới…">${esc(skillText)}</textarea>
          <div class="kw-box" data-kwbox="skill">${kwChipsHTML('skill', skillText, st.id)}</div></div>
        <div class="rv-note"><div class="rv-note-h">📝 Kỹ năng làm bài</div>
          <textarea data-rv="test" rows="2" placeholder="Ghi ngắn hoặc bấm từ khoá bên dưới…">${esc(testText)}</textarea>
          <div class="kw-box" data-kwbox="test">${kwChipsHTML('test', testText, st.id)}</div></div>
        <div class="rv-full"><div class="rv-full-h"><span>✨ Nhận xét hoàn chỉnh</span><span class="spacer"></span>
          <button class="btn" data-rvregen="${esc(st.id)}" ${edited ? '' : 'hidden'} title="Bỏ chỗ sửa tay, viết lại theo các ý ngắn">↺ Viết lại</button>
          <button class="btn primary" data-rvcopy="${esc(st.id)}">📋 Sao chép</button></div>
          <textarea data-rvtext="${esc(st.id)}" rows="8">${esc(reviewText(st, key))}</textarea></div>
      </div>`;
    });
    h += '</div>';
    $('#content').innerHTML = h;
    document.querySelectorAll('#content [data-rvtext]').forEach(autoSize);
    document.querySelectorAll('#content [data-rv]').forEach(autoSize);
  }
  /** Lưu ô nhận xét ngắn (cột skill / test) của 1 HS rồi viết lại nhận xét hoàn chỉnh */
  function saveShortNote(card, col, value) {
    const stId = card.dataset.st;
    const sid = reviewMonth();
    const before = reviewItem(stId, sid);
    const hadEdit = typeof before.text === 'string' && !!before.text;
    // HS còn ý ghi kiểu cũ (Điểm mạnh / Cần cải thiện): lưu luôn cột còn lại để không mất ý
    if (before.skill === undefined && before.test === undefined && (before.strong || before.weak)) {
      const other = col === 'skill' ? 'test' : 'skill';
      const ota = card.querySelector(`textarea[data-rv="${other}"]`);
      if (ota && ota.value) setReviewField(stId, sid, other, ota.value);
    }
    setReviewField(stId, sid, col, value);
    if (hadEdit) {
      setReviewField(stId, sid, 'text', '');
      setReviewField(stId, sid, 'basis', '');
      const st = classData(ui.cls).students.find(s => s.id === stId);
      toast(`↻ Nhận xét của ${st ? st.name : 'học sinh'} đã được viết lại theo ý mới`);
    }
    const box = card.querySelector(`[data-kwbox="${col}"]`);
    if (box) box.innerHTML = kwChipsHTML(col, value, stId);
    refreshCard(stId);
  }
  /** Bấm từ khoá: có rồi thì bỏ, chưa có thì thêm thành 1 dòng mới */
  function toggleKeyword(btn) {
    const card = btn.closest('[data-card]');
    const col = btn.dataset.kwcol, kw = btn.dataset.kw;
    const ta = card.querySelector(`textarea[data-rv="${col}"]`);
    const items = splitItems(ta.value);
    const i = items.findIndex(x => x.toLowerCase() === kw.toLowerCase());
    if (i >= 0) items.splice(i, 1); else items.push(kw);
    ta.value = items.map(x => '- ' + x).join('\n');
    autoSize(ta);
    saveShortNote(card, col, ta.value);
  }
  function autoSize(ta) { ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 4) + 'px'; }
  /** Cập nhật thẻ nhận xét của một học sinh khi cô sửa điểm mạnh / cần cải thiện */
  function refreshCard(stId) {
    const st = classData(ui.cls).students.find(s => s.id === stId);
    const card = document.querySelector(`[data-card="${CSS.escape(stId)}"]`);
    if (!st || !card) return;
    const sid = reviewMonth();
    const it = reviewItem(stId, sid);
    const edited = hasOverride(it);
    const ta = card.querySelector('textarea[data-rvtext]');
    if (document.activeElement !== ta) ta.value = reviewText(st, sid);
    autoSize(ta);
    card.querySelector('.rv-flag').hidden = !edited;
    card.querySelector('[data-rvregen]').hidden = !edited;
  }
  async function copyText(text) {
    let ok = false;
    try { if (navigator.clipboard) { await navigator.clipboard.writeText(text); ok = true; } } catch (e) { ok = false; }
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
    }
    return ok;
  }
  function toast(msg) { updateUndoButtons(msg); }

  // ---------- Hành động ----------
  function addStudents(names) {
    const c = classData(ui.cls);
    const base = Math.max(Date.now(), ...c.students.map(s => (s.order || 0) + 1));
    names.map(x => x.trim()).filter(Boolean).forEach((name, i) => {
      const st = { id: uid(), name, order: base + i };
      c.students.push(st);
      sync(COL_CLASSES, ui.cls, ['students', st.id], { name, order: st.order });
    });
    save();
    renderContent();
  }

  // ---------- Quản lý lớp: thêm / đổi tên / xoá (vào thùng rác) / khôi phục ----------
  function fullClassName(c) { return c.group ? c.group + ' – ' + c.name : c.name; }
  function renderClassManager() {
    $('#classList').innerHTML = CLASSES.map((c, i) => `
      <li><span class="cl-name">${esc(fullClassName(c))}</span>
        <span class="muted">${classData(c.id).students.length} HS</span>
        <span class="cl-actions">
          <button type="button" class="btn" data-clsup="${i}" ${i === 0 ? 'disabled' : ''} title="Lên">↑</button>
          <button type="button" class="btn" data-clsdown="${i}" ${i === CLASSES.length - 1 ? 'disabled' : ''} title="Xuống">↓</button>
          <button type="button" class="btn" data-clsren="${esc(c.id)}">Đổi tên</button>
          <button type="button" class="btn danger-soft" data-clsdel="${esc(c.id)}">Xoá</button>
        </span></li>`).join('');
    const mTrash = [];
    CLASSES.forEach(c => (c.monthsTrash || []).forEach(m => mTrash.push({ c, m })));
    $('#monthTrashBox').hidden = !mTrash.length;
    $('#monthTrashList').innerHTML = mTrash.map(({ c, m }) => `
      <li><span class="cl-name">${esc(fullClassName(c))} – ${esc(m.name)}</span>
        <span class="muted">xoá lúc ${esc(new Date(m.deletedAt || 0).toLocaleString('vi-VN'))}</span>
        <span class="cl-actions"><button type="button" class="btn primary" data-monrestore="${esc(m.id)}" data-moncls="${esc(c.id)}">↺ Khôi phục</button></span></li>`).join('');
    $('#trashBox').hidden = !TRASH.length;
    $('#trashList').innerHTML = TRASH.map(c => `
      <li><span class="cl-name">${esc(fullClassName(c))}</span>
        <span class="muted">${classData(c.id).students.length} HS · xoá lúc ${esc(new Date(c.deletedAt || 0).toLocaleString('vi-VN'))}</span>
        <span class="cl-actions"><button type="button" class="btn primary" data-clsrestore="${esc(c.id)}">↺ Khôi phục</button></span></li>`).join('');
  }
  function openClassManager() {
    $('#newClassName').value = '';
    renderClassManager();
    $('#classDialog').showModal();
  }
  function afterClassChange() {
    saveConfig();
    renderClassManager();
    renderClassTabs();
    renderToolbar();
    renderContent();
  }
  function addClass() {
    const name = $('#newClassName').value.trim();
    if (!name) { $('#newClassName').focus(); return; }
    if ([...CLASSES, ...TRASH].some(c => fullClassName(c).toLowerCase() === name.toLowerCase() || c.name.toLowerCase() === name.toLowerCase())) {
      if (!confirm(`Đã có lớp tên “${name}” (hoặc trong mục Lớp đã xoá). Vẫn tạo lớp mới trùng tên?`)) return;
    }
    const c = { id: 'c' + uid(), name };
    CLASSES.push(c);
    $('#newClassName').value = '';
    ui.cls = c.id; ui.session = 'all'; saveUI();
    afterClassChange();
  }
  function renameClass(id) {
    const c = CLASSES.find(x => x.id === id);
    if (!c) return;
    const name = prompt('Tên mới cho lớp:', c.name);
    if (!name || !name.trim()) return;
    c.name = name.trim();
    afterClassChange();
  }
  function deleteClass(id) {
    const c = CLASSES.find(x => x.id === id);
    if (!c) return;
    const n = classData(id).students.length;
    if (!confirm(`Xoá lớp “${fullClassName(c)}” (${n} học sinh)?\n\nLớp sẽ được chuyển vào mục “Lớp đã xoá”. Học sinh và điểm vẫn được giữ nguyên, bạn có thể KHÔI PHỤC lại bất cứ lúc nào.`)) return;
    const pos = CLASSES.findIndex(x => x.id === id);
    CLASSES = CLASSES.filter(x => x.id !== id);
    TRASH.unshift(Object.assign({}, c, { deletedAt: Date.now(), pos }));
    if (ui.cls === id) { fixCls(); saveUI(); }
    afterClassChange();
  }
  function restoreClass(id) {
    const c = TRASH.find(x => x.id === id);
    if (!c) return;
    TRASH = TRASH.filter(x => x.id !== id);
    const back = Object.assign({}, c);
    delete back.deletedAt;
    delete back.pos;
    const pos = Number.isInteger(c.pos) ? Math.min(Math.max(c.pos, 0), CLASSES.length) : CLASSES.length;
    CLASSES.splice(pos, 0, back);
    ui.cls = id; ui.session = 'all'; saveUI();
    afterClassChange();
  }
  function moveClass(i, d) {
    const j = i + d;
    if (j < 0 || j >= CLASSES.length) return;
    [CLASSES[i], CLASSES[j]] = [CLASSES[j], CLASSES[i]];
    afterClassChange();
  }

  /** Sắp xếp học sinh theo tên (chữ cuối), rồi đến họ và tên đệm – theo bảng chữ cái tiếng Việt */
  const viCollator = new Intl.Collator('vi', { sensitivity: 'base', numeric: true });
  function nameKey(full) {
    const w = String(full || '').trim().split(/\s+/);
    return { given: w[w.length - 1] || '', rest: w.slice(0, -1).join(' ') };
  }
  function sortStudents() {
    const c = classData(ui.cls);
    if (c.students.length < 2) return;
    if (!confirm(`Sắp xếp ${c.students.length} học sinh của ${className(ui.cls)} theo tên A→Z?\n(Ví dụ “Thu An” xếp theo chữ “An”.)`)) return;
    c.students.sort((a, b) => {
      const x = nameKey(a.name), y = nameKey(b.name);
      return viCollator.compare(x.given, y.given) || viCollator.compare(x.rest, y.rest) || viCollator.compare(a.name, b.name);
    });
    c.students.forEach((st, i) => {
      st.order = i + 1;
      sync(COL_CLASSES, ui.cls, ['students', st.id, 'order'], st.order);
    });
    save();
    renderContent();
  }

  function deleteStudent(id) {
    const c = classData(ui.cls);
    const st = c.students.find(s => s.id === id);
    if (!st) return;
    if (!confirm(`Xoá học sinh “${st.name}” và toàn bộ điểm của em ở tất cả các sheet?`)) return;
    c.students = c.students.filter(s => s.id !== id);
    Object.values(c.sheets).forEach(sh => { if (sh.data) delete sh.data[id]; if (sh.targets) delete sh.targets[id]; if (sh.targetAt) delete sh.targetAt[id]; });
    sync(COL_CLASSES, ui.cls, ['students', id], undefined);
    sheetsOf(ui.cls).filter(d => d.type === 'sessions').forEach(d => {
      sync(COL_SHEETS, sheetDocId(ui.cls, d.id), ['data', id], undefined);
      if (d.target) { sync(COL_SHEETS, sheetDocId(ui.cls, d.id), ['targets', id], undefined); sync(COL_SHEETS, sheetDocId(ui.cls, d.id), ['targetAt', id], undefined); }
    });
    save();
    renderContent();
  }

  function syncColsSessions(sh) {
    sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['cols'], sh.cols);
    sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['sessions'], sh.sessions);
  }

  /** Ô chọn buổi trong hộp thoại thêm / xoá cột */
  function sessionPicker(box, checkedIds) {
    const sh = sheetData(ui.cls, ui.sheet);
    box.innerHTML = sh.sessions.map(s => `<label class="pick" style="--h:${hueOf(sh, s.id)}"><input type="checkbox" value="${esc(s.id)}" ${checkedIds.includes(s.id) ? 'checked' : ''}> ${esc(sessionLabel(sh, s.id))}</label>`).join('') +
      '<span class="pick-all"><button type="button" class="btn" data-pickall="1">Chọn tất cả</button><button type="button" class="btn" data-pickall="0">Bỏ chọn</button></span>';
  }
  function pickedSessions(box) { return [...box.querySelectorAll('input[type=checkbox]:checked')].map(i => i.value); }

  function openAddColumn() {
    const sh = sheetData(ui.cls, ui.sheet);
    $('#colName').value = '';
    $('#colType').value = 'score';
    sessionPicker($('#colSessions'), sh.sessions.map(s => s.id));
    $('#colDialog').showModal();
  }

  function addColumn(label, type, sids) {
    const sh = sheetData(ui.cls, ui.sheet);
    if (!sids.length) { alert('Hãy chọn ít nhất một buổi.'); return; }
    const col = { key: 'c' + uid(), label, type };
    if (sids.length < sh.sessions.length) col.only = sids;
    sh.cols.push(col);
    syncColsSessions(sh);
    save();
    renderContent();
  }

  /** Đổi chỗ cột: thứ tự cột dùng chung cho mọi buổi của lớp / sheet này */
  function placeColumn(key, targetKey, after) {
    const sh = sheetData(ui.cls, ui.sheet);
    if (key === targetKey) return;
    const col = sh.cols.find(c => c.key === key);
    if (!col || !sh.cols.some(c => c.key === targetKey)) return;
    const rest = sh.cols.filter(c => c.key !== key);
    const j = rest.findIndex(c => c.key === targetKey) + (after ? 1 : 0);
    rest.splice(j, 0, col);
    if (rest.map(c => c.key).join() === sh.cols.map(c => c.key).join()) return;
    sh.cols = rest;
    sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['cols'], sh.cols);
    save();
    renderContent();
  }
  function moveColumn(key, sid, dir) {
    const sh = sheetData(ui.cls, ui.sheet);
    const vis = colsFor(sh, sid);
    const i = vis.findIndex(c => c.key === key);
    const other = vis[i + dir];
    if (i < 0 || !other) return;
    placeColumn(key, other.key, dir > 0);
    const btn = document.querySelector(`[data-colmove="${CSS.escape(key)}"][data-colmovesess="${CSS.escape(sid)}"][data-dir="${dir}"]`);
    if (btn && !btn.disabled) btn.focus({ preventScroll: true });
  }

  function openDeleteColumn(key, sid) {
    const sh = sheetData(ui.cls, ui.sheet);
    if (!sh.cols.length) { alert('Không còn cột nào để xoá.'); return; }
    $('#delColSel').innerHTML = sh.cols.map(c => `<option value="${esc(c.key)}">${esc(c.label)}</option>`).join('');
    if (key) $('#delColSel').value = key;
    sessionPicker($('#delColSessions'), sid ? [sid] : sh.sessions.map(s => s.id));
    $('#delColDialog').showModal();
  }

  /** Xoá cột khỏi các buổi đã chọn; chọn tất cả các buổi thì xoá hẳn cột */
  function deleteColumn(key, sids) {
    const sh = sheetData(ui.cls, ui.sheet);
    const col = sh.cols.find(c => c.key === key);
    if (!col || !sids.length) return;
    const shown = sh.sessions.map(s => s.id).filter(id => colsFor(sh, id).includes(col));
    const remain = shown.filter(id => !sids.includes(id));
    const names = sids.length === sh.sessions.length ? 'tất cả các buổi' : sids.map(id => sessionLabel(sh, id)).join(', ');
    if (!confirm(`Xoá cột “${col.label}” khỏi ${names}?\nĐiểm trong cột ở các buổi này sẽ bị xoá.`)) return;
    if (!remain.length) {
      sh.cols = sh.cols.filter(c => c.key !== key);
    } else {
      col.skip = [...new Set([...(col.skip || []), ...sids])];
    }
    Object.entries(sh.data).forEach(([stId, byS]) => sids.forEach(sid => {
      if (byS[sid] && key in byS[sid]) {
        delete byS[sid][key];
        sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['data', stId, sid, key], undefined);
      }
    }));
    sids.forEach(sid => {
      if (sh.totals[sid] && key in sh.totals[sid]) {
        delete sh.totals[sid][key];
        sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['totals', sid, key], undefined);
      }
    });
    syncColsSessions(sh);
    save();
    renderContent();
  }

  function renameColumn(key) {
    const sh = sheetData(ui.cls, ui.sheet);
    const col = sh.cols.find(c => c.key === key);
    if (!col) return;
    const name = prompt('Tên mới cho cột:', col.label);
    if (name && name.trim()) { col.label = name.trim(); sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['cols'], sh.cols); save(); renderContent(); }
  }

  function addSession() {
    const sh = sheetData(ui.cls, ui.sheet);
    if (sheetDef(ui.sheet).target) {
      // Điểm khảo sát: mỗi cột lớn là 1 tháng → gợi ý tháng tiếp theo
      const last = sh.sessions.length ? monthNo(sessionLabel(sh, sh.sessions[sh.sessions.length - 1].id)) : null;
      const next = last === null ? new Date().getMonth() + 1 : last % 12 + 1;
      const name = prompt('Tên tháng khảo sát mới:', 'Tháng ' + next);
      if (!name || !name.trim()) return;
      if (sh.sessions.some(x => (x.name || '').trim().toLowerCase() === name.trim().toLowerCase()) &&
          !confirm(`Điểm khảo sát đã có “${name.trim()}”. Vẫn thêm tháng trùng tên?`)) return;
      sh.sessions.push({ id: 's' + uid(), name: name.trim() });
      sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['sessions'], sh.sessions);
      sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['cols'], sh.cols);
      save();
      renderToolbar();
      renderContent();
      shiftWindowToEnd();
      return;
    }
    sh.sessions.push({ id: 's' + uid() });
    sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['sessions'], sh.sessions);
    sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['cols'], sh.cols);
    save();
    renderToolbar();
    renderContent();
  }

  /** Đổi chỗ một buổi / tháng với buổi bên cạnh (dir = -1 trái, 1 phải); điểm đi theo tháng */
  function moveSession(sid, dir) {
    const sh = sheetData(ui.cls, ui.sheet);
    const i = sh.sessions.findIndex(x => x.id === sid), j = i + dir;
    if (i < 0 || j < 0 || j >= sh.sessions.length) return;
    [sh.sessions[i], sh.sessions[j]] = [sh.sessions[j], sh.sessions[i]];
    sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['sessions'], sh.sessions);
    save();
    // giữ tháng vừa chuyển trong khung nhìn
    const w = sessWindow(sh);
    if (j < w.start || j >= w.end) { if (!ui.sessStart) ui.sessStart = {}; ui.sessStart[sessKey()] = Math.max(0, j < w.start ? j : j - (w.end - w.start) + 1); saveUI(); }
    renderContent();
    const b = document.querySelector(`[data-mvsess="${CSS.escape(sid + '|' + dir)}"]`);
    if (b && !b.disabled) b.focus();
  }
  function deleteSession(sid) {
    const sh = sheetData(ui.cls, ui.sheet);
    const label = sessionLabel(sh, sid);
    if (!confirm(`Xoá ${label} và toàn bộ điểm của buổi này? Các buổi sau sẽ được đánh số lại.`)) return;
    sh.sessions = sh.sessions.filter(s => s.id !== sid);
    Object.values(sh.data).forEach(byS => { delete byS[sid]; });
    delete sh.totals[sid];
    sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['sessions'], sh.sessions);
    sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['cols'], sh.cols);
    if (String(ui.session) === sid) { ui.session = 'all'; saveUI(); }
    save();
    renderToolbar();
    renderContent();
  }

  // ---------- Xuất file Excel thật (.xlsx) – tiếng Việt luôn đúng font trên Excel Mac / Windows ----------
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  /** Nén các file thành .zip (kiểu "store", không nén) – đủ cho .xlsx */
  function makeZip(files) {
    const enc = new TextEncoder();
    const parts = [], central = [];
    let offset = 0;
    files.forEach(f => {
      const name = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true);
      h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true);
      c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true);
      c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + data.length;
    });
    const cdSize = central.reduce((a, x) => a + x.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  const xmlEsc = v => String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function colName(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  /** Bảng (mảng các dòng) → file .xlsx. Dòng đầu in đậm + cố định; số "8,5" lưu thành số. */
  function makeXlsx(rows, sheetName) {
    const width = Math.max(...rows.map(r => r.length), 1);
    const widths = Array.from({ length: width }, (_, c) => Math.min(60, Math.max(6, ...rows.map(r => String(r[c] ?? '').split('\n').reduce((a, l) => Math.max(a, l.length), 0) + 2))));
    let sheet = '<sheetData>';
    rows.forEach((r, ri) => {
      sheet += `<row r="${ri + 1}">`;
      r.forEach((v, ci) => {
        if (v === null || v === undefined || v === '') return;
        const ref = colName(ci) + (ri + 1);
        const str = String(v);
        const isNum = typeof v === 'number' || /^-?\d+([.,]\d+)?$/.test(str.trim());
        const style = ri === 0 ? 1 : str.includes('\n') ? 2 : 0;
        if (isNum && ri > 0) sheet += `<c r="${ref}" s="${style}"><v>${Number(str.trim().replace(',', '.'))}</v></c>`;
        else sheet += `<c r="${ref}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${xmlEsc(str)}</t></is></c>`;
      });
      sheet += '</row>';
    });
    sheet += '</sheetData>';
    const ws = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>
${sheet}</worksheet>`;
    const safeName = xmlEsc(String(sheetName || 'Sheet1').replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31) || 'Sheet1');
    return makeZip([
      { name: '[Content_Types].xml', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
      { name: '_rels/.rels', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
      { name: 'xl/workbook.xml', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${safeName}" sheetId="1" r:id="rId1"/></sheets></workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
      { name: 'xl/styles.xml', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment wrapText="1" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` },
      { name: 'xl/worksheets/sheet1.xml', text: ws },
    ]);
  }

  function download(filename, content, type) {
    const blob = content instanceof Blob ? content : new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    // giữ đường dẫn tạm một lúc để trình duyệt lấy đúng tên file
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 60000);
  }

  function exportCsv() {
    const def = sheetDef(ui.sheet);
    const sh = sheetData(ui.cls, ui.sheet);
    const rows = [];
    if (def.type === 'sessions') {
      const students = classData(ui.cls).students;
      const hasTarget = !!def.target;
      const head = ['STT', 'Họ và tên'].concat(hasTarget ? ['Điểm mục tiêu'] : []);
      const totalsRow = ['', 'Tổng số câu'].concat(hasTarget ? [''] : []);
      sh.sessions.forEach(s => colsFor(sh, s.id).forEach(c => {
        head.push(`${sessionLabel(sh, s.id)}${s.date ? ' (' + s.date + ')' : ''} - ${c.label}${c.type === 'score' ? ' (/10)' : ''}`);
        totalsRow.push(c.type === 'score' ? (getTotal(sh, s.id, c.key) ?? '') : '');
      }));
      const stats = isClassScore(ui.sheet) ? statColsOf(sh) : [];
      head.push('Tổng số buổi đi học', 'Số buổi vắng', 'Điểm TB (/10)', ...stats.map(x => x.def.title));
      rows.push(head, totalsRow);
      students.forEach((st, i) => {
        const r = [i + 1, st.name].concat(hasTarget ? [fmt(num(sh.targets[st.id]))] : []);
        sh.sessions.forEach(s => colsFor(sh, s.id).forEach(c => {
          const v = getCell(sh, st.id, s.id, c.key);
          if (c.type === 'attend') r.push(isPresent(v) ? 'có mặt' : isAbsent(v) ? 'vắng' : '');
          else if (c.type === 'check') r.push(isPresent(v) ? '✓' : isAbsent(v) ? '✗' : (isBtvnCol(c) && isSkipped(v)) ? 'N (hôm trước nghỉ)' : '');
          else if (c.type === 'text') r.push(v ?? '');
          else r.push(fmt(toTen(v, getTotal(sh, s.id, c.key))));
        }));
        const att = attendance(sh, st.id);
        r.push(att === null ? '' : att, absences(sh, st.id), fmt(studentAvg(sh, st.id)));
        stats.forEach(x => { const q = statOf(sh, st.id, x.def, x.col); r.push(q.total ? `${Math.round(q.ok / q.total * 100)}% (${q.ok}/${q.total})` : ''); });
        rows.push(r);
      });
    } else if (def.type === 'review') {
      const ks = sheetData(ui.cls, 'khaosat');
      const ids = reviewMonthIds(), key = reviewMonth();
      const head = ['STT', 'Họ và tên'];
      ids.forEach(sid => reviewScores('', sid).forEach(x => head.push(`${cap(x.label)} (${sessionLabel(ks, sid)})`)));
      rows.push([...head, 'Trung bình', 'Làm BTVN', 'Đạt từ mới', 'Đạt trọng tâm', 'Kỹ năng Nghe – Nói – Đọc – Viết', 'Kỹ năng làm bài', 'Nhận xét']);
      const pct = q => q.total ? `${Math.round(q.ok / q.total * 100)}% (${q.ok}/${q.total})` : '';
      classData(ui.cls).students.forEach((st, i) => {
        const sc = []; ids.forEach(sid => reviewScores(st.id, sid).forEach(x => sc.push(x.value)));
        const it = reviewItem(st.id, key);
        const avg = avgOf(sc.map(v => ({ value: v })));
        const dg = diligenceOf(st.id, key);
        rows.push([i + 1, st.name, ...sc.map(fmt), avg === null ? '' : fmt(Math.round(avg * 10) / 10), pct(dg.btvn), pct(dg.tumoi), pct(dg.kttt), it.skill ?? it.strong ?? '', it.test ?? it.weak ?? '', reviewText(st, key)]);
      });
    } else {
      rows.push(['STT / Tuần', 'Ngày', 'Kỹ năng', 'Nội dung bài học', 'Tài liệu', 'Mục tiêu (band)', 'Hoàn thành', 'Ghi chú']);
      sh.rows.forEach(r => rows.push([r.week, r.date, r.skill, r.content, r.material, r.target, r.done ? 'x' : '', r.note]));
    }
    const title = `${className(ui.cls)} - ${sheetTitle(ui.cls, ui.sheet)}${def.type === 'review' ? ' ' + reviewMonthIds().map(sid => sessionLabel(sheetData(ui.cls, 'khaosat'), sid)).join(' + ') : ''}`;
    // tên file không dấu để tải được trên mọi trình duyệt / máy; nội dung bên trong vẫn có dấu đầy đủ
    const fileName = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
      .replace(/[–—]/g, '-').replace(/[^\x20-\x7E]/g, '').replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim() || 'so-diem';
    // tên tab trong Excel tối đa 31 ký tự: "Lớp 7 - Tháng 11", "Lớp 7 - Điểm khảo sát"…
    const part = isClassScore(ui.sheet) ? (scoreSheetsOf(ui.cls).find(m => m.id === ui.sheet) || {}).name || def.name
      : def.type === 'review' ? 'Nhận xét ' + reviewMonthIds().map(sid => monthNo(sessionLabel(sheetData(ui.cls, 'khaosat'), sid)) || '').join('+') : def.name;
    const tab = (`${className(ui.cls)} - ${part}`.length <= 31 ? `${className(ui.cls)} - ${part}` : part).slice(0, 31);
    download(`${fileName}.xlsx`, makeXlsx(rows, tab), '');
  }

  function backupText() { saveNow(); return JSON.stringify(state); }

  function backupFile() {
    const d = new Date().toISOString().slice(0, 10);
    download(`so-diem-sao-luu-${d}.json`, backupText(), 'application/json');
  }

  function openBackup() {
    $('#backupText').value = backupText();
    $('#backupMsg').textContent = '';
    $('#backupDialog').showModal();
    $('#backupText').select();
  }

  async function copyBackup() {
    const ta = $('#backupText');
    ta.focus();
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    if (!ok && navigator.clipboard) {
      try { await navigator.clipboard.writeText(ta.value); ok = true; } catch (e) { ok = false; }
    }
    $('#backupMsg').textContent = ok ? '✅ Đã sao chép. Mở web mới → Khôi phục → dán vào.' : 'Không tự sao chép được: hãy bấm vào ô, nhấn Ctrl+A rồi Ctrl+C (điện thoại: giữ tay → Chọn tất cả → Sao chép).';
  }

  /** Nạp dữ liệu sao lưu (chuỗi JSON) – ghi đè dữ liệu hiện tại */
  function restoreText(text) {
    try {
      const data = JSON.parse(String(text).trim());
      if (!data || typeof data.classes !== 'object') throw new Error('Dữ liệu không đúng định dạng sổ điểm');
      if (!confirm('Khôi phục sẽ GHI ĐÈ toàn bộ dữ liệu hiện tại' + (cloud ? ' (bảng điểm chung của mọi người)' : '') + '. Tiếp tục?')) return false;
      state = data;
      applyConfig(state.config);
      fixCls();
      saveNow();
      renderAll();
      if (cloud) uploadAll();
      resetUndo();
      alert('Đã khôi phục dữ liệu.');
      return true;
    } catch (e) {
      alert('Không đọc được dữ liệu: ' + e.message);
      return false;
    }
  }

  function restore(file) {
    const reader = new FileReader();
    reader.onload = () => { if (restoreText(reader.result)) $('#restoreDialog').close(); };
    reader.readAsText(file);
  }

  // ---------- Nhập điểm từ app Chấm Phiếu ----------
  // App Chấm Phiếu chép vào bộ nhớ tạm một dòng JSON {type:'cham-phieu', classId, month, max, scores:[{id,name,score,listen?,speak?}]}.
  // listen / speak là điểm nghe / nói thang 10, ghi vào cột có chữ "nghe" / "nói" của tháng.
  // Ở đây dán vào, xem trước, rồi ghi vào sheet "Điểm khảo sát" đúng tháng, qua sync() như khi nhập tay (hoàn tác được).
  let cpData = null;
  function setupChamPhieu() {
    const b = document.createElement('button');
    b.id = 'cpOpen'; b.textContent = '📥 Nhập điểm từ Chấm Phiếu';
    $('#moreMenu').prepend(b);
    const d = document.createElement('dialog');
    d.id = 'cpDialog'; d.className = 'wide';
    d.innerHTML = `
      <h3>Nhập điểm từ Chấm Phiếu</h3>
      <p>Trong app Chấm Phiếu, mở tab Kết quả, bấm <b>Đưa điểm vào Sổ điểm</b>, rồi dán vào ô dưới.</p>
      <textarea id="cpText" rows="3" placeholder="Dán vào đây"></textarea>
      <div id="cpBody" hidden>
        <p id="cpInfo"></p>
        <label class="field">Tháng khảo sát <select id="cpMonth"></select></label>
        <label class="field">Cột điểm bài làm <select id="cpCol"></select></label>
        <div id="cpList" style="max-height:38vh;overflow:auto;margin-top:10px"></div>
        <label id="cpOverLbl" style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="cpOver" style="width:auto"> <span id="cpOverTxt"></span></label>
      </div>
      <p id="cpMsg" class="dialog-msg" role="status"></p>
      <div class="dialog-actions">
        <button type="button" class="btn" data-close="1">Đóng</button>
        <button type="button" class="btn primary" id="cpApply" disabled>Ghi điểm</button>
      </div>`;
    document.body.appendChild(d);
    b.addEventListener('click', () => {
      cpData = null; $('#cpText').value = ''; $('#cpBody').hidden = true; $('#cpMsg').textContent = ''; $('#cpApply').disabled = true;
      d.showModal(); $('#cpText').focus();
    });
    $('#cpText').addEventListener('input', cpRead);
    $('#cpMonth').addEventListener('change', () => { cpCols(); cpPreview(); });
    $('#cpCol').addEventListener('change', cpPreview);
    $('#cpOver').addEventListener('change', cpPreview);
    $('#cpApply').addEventListener('click', cpApply);
  }
  function cpRead() {
    cpData = null; $('#cpBody').hidden = true; $('#cpApply').disabled = true; $('#cpMsg').textContent = '';
    const raw = $('#cpText').value.trim();
    if (!raw) return;
    let j = null;
    try { j = JSON.parse(raw); } catch (e) { /* báo lỗi bên dưới */ }
    if (!j || j.type !== 'cham-phieu' || !Array.isArray(j.scores) || !(num(j.max) > 0)) { $('#cpMsg').textContent = 'Nội dung này không phải điểm chép từ app Chấm Phiếu.'; return; }
    const cls = CLASSES.find(c => c.id === j.classId) || CLASSES.find(c => c.name === j.className);
    if (!cls) { $('#cpMsg').textContent = `Sổ điểm không có lớp “${j.className}”.`; return; }
    const list = classData(cls.id).students, max = num(j.max);
    const same = (a, b) => String(a || '').normalize('NFC').trim().toLowerCase() === String(b || '').normalize('NFC').trim().toLowerCase();
    const rows = [], lost = [];
    const ten = x => { const v = num(x); return v !== null && v >= 0 && v <= 10 ? v : null; };
    j.scores.forEach(x => {
      let st = list.find(s => s.id === x.id);
      if (!st) { const byName = list.filter(s => same(s.name, x.name)); if (byName.length === 1) st = byName[0]; }
      const v = num(x.score);
      if (!st || rows.some(r => r.st.id === st.id)) lost.push(x.name);
      else rows.push({ st, part: !!x.partial, main: !x.partial && v !== null && v >= 0 && v <= max ? v : null, listen: ten(x.listen), speak: ten(x.speak) });
    });
    cpData = { cid: cls.id, max, rows, lost };
    $('#cpInfo').textContent = `${/^lớp/i.test(cls.name) ? cls.name : 'Lớp ' + cls.name} · ${j.exam || ''} · ${rows.length} em`;
    const sh = sheetData(cls.id, 'khaosat'), sel = $('#cpMonth');
    sel.innerHTML = '';
    const add = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); };
    sh.sessions.forEach((s, i) => add(s.id, s.name || 'Buổi ' + (i + 1)));
    const want = Number(j.month) >= 1 && Number(j.month) <= 12 ? Number(j.month) : new Date().getMonth() + 1;
    const hit = sh.sessions.find(s => monthNo(s.name) === want);
    if (!hit) add('new:' + want, `Tháng ${want} (thêm mới)`);
    sel.value = hit ? hit.id : 'new:' + want;
    $('#cpOver').checked = false;
    $('#cpBody').hidden = false;
    cpCols(); cpPreview();
  }
  function cpCols() {
    const sh = sheetData(cpData.cid, 'khaosat'), sel = $('#cpCol'), old = sel.value;
    const cols = colsFor(sh, $('#cpMonth').value).filter(c => c.type === 'score');
    sel.innerHTML = '';
    cols.forEach(c => { const o = document.createElement('option'); o.value = c.key; o.textContent = c.label; sel.appendChild(o); });
    const def = cols.find(c => c.key === old) || cols.find(c => /bài làm/i.test(c.label)) || cols[cols.length - 1];
    if (def) sel.value = def.key;
  }
  /** Các cột sẽ ghi (bài làm, nghe, nói); mỗi cột: từng em có điểm cũ, điểm mới, có ghi hay không */
  function cpPlan() {
    const sh = sheetData(cpData.cid, 'khaosat'), sid = $('#cpMonth').value, over = $('#cpOver').checked;
    const cols = colsFor(sh, sid).filter(c => c.type === 'score'), main = cols.find(c => c.key === $('#cpCol').value);
    const want = [
      { f: 'listen', label: 'Nghe', max: 10, col: cols.find(c => c !== main && /nghe/i.test(c.label)) },
      { f: 'speak', label: 'Nói', max: 10, col: cols.find(c => c !== main && /nói/i.test(c.label)) },
      { f: 'main', label: 'Bài làm', max: cpData.max, col: main },
    ].filter(w => cpData.rows.some(r => r[w.f] !== null));
    const parts = want.filter(w => w.col).map(w => {
      const key = w.col.key, total = num(getTotal(sh, sid, key));
      const used = Object.keys(sh.data).some(id => num(getCell(sh, id, sid, key)) !== null);
      // Cột đã có điểm: giữ "Tổng số câu" của cột và quy đổi; cột còn trống: đặt tổng = điểm tối đa của phần này
      const T = used && total > 0 ? total : w.max;
      const cells = new Map(cpData.rows.filter(r => r[w.f] !== null).map(r => {
        const raw = getCell(sh, r.st.id, sid, key), has = num(raw) !== null;
        const val = T === w.max ? r[w.f] : Math.round(r[w.f] / w.max * T * 100) / 100;
        const same = has && num(raw) === val;
        return [r.st.id, { has, same, val, old: has ? (toTen(raw, total) ?? num(raw)) : null, neu: toTen(r[w.f], w.max), write: !same && (!has || over) }];
      }));
      return { key, label: w.label, T, setTotal: total !== T, cells };
    });
    return { sh, sid, parts, noCol: want.filter(w => !w.col).map(w => w.label) };
  }
  function cpPreview() {
    const box = $('#cpList'); box.innerHTML = '';
    const p = cpPlan(), all = p.parts.flatMap(x => [...x.cells.values()]);
    const line = (a, b, c) => { const d = document.createElement('div'); d.style.cssText = 'display:flex;gap:10px;padding:5px 2px;border-bottom:1px solid rgba(120,140,180,.25)'; [[a, 'flex:1'], [b, 'flex:1.6;font-weight:600'], [c, 'flex:1.2;text-align:right;opacity:.75']].forEach(([t, s]) => { const x = document.createElement('span'); x.style.cssText = s; x.textContent = t; d.appendChild(x); }); box.appendChild(d); };
    cpData.rows.forEach(r => {
      const got = p.parts.map(x => ({ label: x.label, c: x.cells.get(r.st.id) })).filter(x => x.c), note = [];
      got.forEach(({ label, c }) => { if (c.has && !c.same) note.push(c.write ? `${label}: thay cho ${fmt(c.old)}` : `${label}: giữ điểm cũ ${fmt(c.old)}`); });
      if (r.part) note.push('thiếu điểm tự luận, chưa ghi bài làm');
      if (!note.length) note.push(!got.length ? 'không có điểm để ghi' : got.every(x => x.c.same) ? 'đã có điểm này' : 'điểm mới');
      line(r.st.name, got.map(x => `${x.label} ${fmt(x.c.neu)}`).join(' · ') || '–', note.join('; '));
    });
    cpData.lost.forEach(n => line(n, '–', 'không tìm thấy trong lớp, bỏ qua'));
    const clash = all.filter(c => c.has && !c.same).length, n = cpData.rows.filter(r => p.parts.some(x => (x.cells.get(r.st.id) || {}).write)).length;
    $('#cpOverLbl').style.display = clash ? 'flex' : 'none';
    $('#cpOverTxt').textContent = `Ghi đè ${clash} ô đã có điểm khác`;
    $('#cpMsg').textContent = p.noCol.length ? `Tháng này không có cột cho: ${p.noCol.join(', ')}.` : '';
    $('#cpApply').textContent = n ? `Ghi điểm ${n} em` : 'Không có gì để ghi';
    $('#cpApply').disabled = !n;
  }
  function cpApply() {
    if (!cpData) return;
    const cfg = window.FIREBASE_CONFIG;
    if (cfg && cfg.projectId && (!cloud || !cloudReady)) { $('#cpMsg').textContent = 'Sổ điểm chưa tải xong dữ liệu chung. Đợi vài giây rồi bấm lại.'; return; }
    commitUndo();
    const cid = cpData.cid, doc = sheetDocId(cid, 'khaosat');
    let { sh, sid, parts } = cpPlan();
    parts = parts.filter(x => [...x.cells.values()].some(c => c.write));
    if (!parts.length) return;
    ui.cls = cid; ui.sheet = 'khaosat'; ui.session = 'all'; saveUI();
    const rem = remote[COL_SHEETS + '\u0001' + doc];
    let shape = !rem || !Array.isArray(rem.sessions) || !Array.isArray(rem.cols);
    // máy chủ chưa có khung sheet này: gửi cả "Tổng số câu" mặc định để máy khác thấy giống máy này
    if (shape) Object.entries(sh.totals).forEach(([i, o]) => Object.entries(o).forEach(([k, v]) => sync(COL_SHEETS, doc, ['totals', i, k], v)));
    if (sid.startsWith('new:')) {
      const m = sid.slice(4);
      sid = sh.sessions.some(s => s.id === 't' + m) ? 's' + uid() : 't' + m;
      sh.sessions.push({ id: sid, name: 'Tháng ' + m });
      shape = true;
    }
    if (shape) { sync(COL_SHEETS, doc, ['sessions'], sh.sessions); sync(COL_SHEETS, doc, ['cols'], sh.cols); }
    const done = new Set();
    parts.forEach(x => {
      if (x.setTotal || shape) {
        if (!sh.totals[sid]) sh.totals[sid] = {};
        sh.totals[sid][x.key] = x.T;
        sync(COL_SHEETS, doc, ['totals', sid, x.key], x.T);
      }
      x.cells.forEach((c, stId) => { if (c.write) { writeCell(stId, sid, x.key, c.val); done.add(stId); } });
    });
    commitUndo();
    renderAll();
    $('#cpDialog').close();
    updateUndoButtons(`Đã ghi điểm ${done.size} em. Bấm ↶ để hoàn tác.`);
  }

  // ---------- Sự kiện ----------
  document.addEventListener('click', e => {
    // menu ⋯ ở đầu trang
    const menu = $('#moreMenu');
    if (menu && !menu.hidden && !e.target.closest('.menu-wrap')) menu.hidden = true;
    if (e.target.closest('#moreBtn')) { menu.hidden = !menu.hidden; return; }
    if (e.target.closest('#moreMenu button')) menu.hidden = true;
    // thanh bên
    if (e.target.closest('#sbToggle')) { toggleSidebar(); return; }
    if (e.target.closest('#sbOverlay')) { document.getElementById('app').classList.remove('sb-open'); return; }
    const fh = e.target.closest('[data-folder]');
    if (fh) {
      if (document.getElementById('app').classList.contains('sb-collapsed')) { toggleSidebar(); return; }
      ui.folders[fh.dataset.folder] = !fh.parentElement.classList.contains('open'); saveUI(); fh.parentElement.classList.toggle('open'); return;
    }
    const pg = e.target.closest('[data-pg]');
    if (pg) { shiftWindow(Number(pg.dataset.pg)); return; }
    const sd = e.target.closest && e.target.closest('.sh-date');
    if (sd) { e.preventDefault(); pickSessionDate(sd.querySelector('input[data-sdate]')); return; }
    const kt = e.target.closest && e.target.closest('[data-kwtab]');
    if (kt) {
      e.preventDefault();
      const card = kt.closest('[data-card]'), col = kt.dataset.kwcol;
      kwTab[card.dataset.st + '|' + col] = Number(kt.dataset.kwtab);
      card.querySelector(`[data-kwbox="${col}"]`).innerHTML = kwChipsHTML(col, card.querySelector(`textarea[data-rv="${col}"]`).value, card.dataset.st);
      return;
    }
    const kwb = e.target.closest && e.target.closest('[data-kw]');
    if (kwb) { e.preventDefault(); toggleKeyword(kwb); return; }
    const rm = e.target.closest && e.target.closest('[data-renmonth]');
    if (rm) { e.preventDefault(); commitUndo(); renameMonth(rm.dataset.renmonth); return; }
    const dm = e.target.closest && e.target.closest('[data-delmonth]');
    if (dm) { e.preventDefault(); commitUndo(); deleteMonth(dm.dataset.delmonth); return; }
    const t = e.target.closest('button');
    if (!t) return;
    // mỗi lần bấm nút là một bước hoàn tác riêng
    if (t.id !== 'undoBtn' && t.id !== 'redoBtn') commitUndo();
    const d = t.dataset;
    if (d.close) { t.closest('dialog').close(); return; }
    if (d.cls) { document.getElementById('app').classList.remove('sb-open'); ui.cls = d.cls; ui.session = 'all'; validSheet(); if (isClassScore(ui.sheet)) pickCurrentMonth(); saveUI(); renderAll(); return; }
    if (d.monrestore) { restoreMonth(d.moncls, d.monrestore); return; }
    if (d.rvcopy) {
      const st = classData(ui.cls).students.find(s => s.id === d.rvcopy);
      const ta = document.querySelector(`[data-rvtext="${CSS.escape(d.rvcopy)}"]`);
      if (st && ta) copyText(ta.value).then(ok => toast(ok ? `📋 Đã sao chép nhận xét của ${st.name}` : 'Không sao chép được – hãy chọn chữ rồi Ctrl+C'));
      return;
    }
    if (d.rvregen) {
      setReviewField(d.rvregen, reviewMonth(), 'text', '');
      setReviewField(d.rvregen, reviewMonth(), 'basis', '');
      refreshCard(d.rvregen);
      return;
    }
    if (d.sheet) {
      if (d.sheet === 'trenlop' && !t.classList.contains('month-tab')) {
        // tab chính "Điểm trên lớp": mở tháng hiện tại theo lịch
        if (isClassScore(ui.sheet)) return;
        ui.sheet = 'trenlop'; pickCurrentMonth(); ui.session = 'all'; saveUI(); renderAll(); return;
      }
      if (d.sheet === ui.sheet) return;   // đã mở rồi: không vẽ lại (để bấm đúp đổi tên được)
      ui.sheet = d.sheet; ui.session = 'all'; saveUI(); renderAll(); return;
    }
    if (d.del) { deleteStudent(d.del); return; }
    if (d.clsdel) { deleteClass(d.clsdel); return; }
    if (d.clsren) { renameClass(d.clsren); return; }
    if (d.clsrestore) { restoreClass(d.clsrestore); return; }
    if (d.clsup) { moveClass(Number(d.clsup), -1); return; }
    if (d.clsdown) { moveClass(Number(d.clsdown), 1); return; }
    if (d.delcol) { openDeleteColumn(d.delcol, d.delcolsess); return; }
    if (d.colmove) { moveColumn(d.colmove, d.colmovesess, Number(d.dir)); return; }
    if (d.pickall) { t.closest('dialog').querySelectorAll('.pick input').forEach(i => { i.checked = d.pickall === '1'; }); return; }
    if (d.delsess) { deleteSession(d.delsess); return; }
    if (d.mvsess) { const [sid, dir] = d.mvsess.split('|'); moveSession(sid, Number(dir)); return; }
    if (d.attcell) {
      // Vòng: trống → ✓ → ✗ → trống (điểm danh, chép nghe, chép phạt…)
      // Riêng BTVN: trống → ✓ đã làm → ✗ chưa làm → N hôm trước nghỉ → trống
      const tr = t.closest('tr[data-st]');
      const [sid, key] = d.attcell.split('|');
      const sh = sheetData(ui.cls, ui.sheet);
      const v = getCell(sh, tr.dataset.st, sid, key);
      const btvn = isBtvnCol(sh.cols.find(c => c.key === key));
      const next = isPresent(v) ? 'x' : isAbsent(v) ? (btvn ? 'n' : null) : isSkipped(v) ? null : true;
      writeCell(tr.dataset.st, sid, key, next);
      renderContent();
      const again = document.querySelector(`tr[data-st="${CSS.escape(tr.dataset.st)}"] [data-attcell="${CSS.escape(d.attcell)}"]`);
      if (again) again.focus();
      return;
    }
    if (d.delrow !== undefined) {
      const sh = sheetData(ui.cls, ui.sheet);
      if (confirm('Xoá dòng kế hoạch này?')) { sh.rows.splice(Number(d.delrow), 1); sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['rows'], sh.rows); save(); renderContent(); }
      return;
    }
    switch (t.id) {
      case 'addStudent': {
        const inp = $('#newStudent');
        addStudents([inp.value]);
        inp.value = '';
        inp.focus();
        break;
      }
      case 'sortNames': sortStudents(); break;
      case 'addMonth': addMonth(); break;
      case 'copyAllReviews': {
        const sid = reviewMonth();
        const txt = classData(ui.cls).students.map(st => reviewText(st, sid)).join('\n\n────────────\n\n');
        copyText(txt).then(ok => toast(ok ? '📋 Đã sao chép nhận xét của cả lớp' : 'Không sao chép được'));
        break;
      }
      case 'regenAllReviews': {
        const sid = reviewMonth();
        const rv = sheetData(ui.cls, 'nhanxet');
        const ids = Object.keys(rv.items[sid] || {}).filter(id => hasOverride(rv.items[sid][id]));
        if (!ids.length) { toast('Chưa có nhận xét nào sửa tay'); break; }
        if (!confirm(`Bỏ phần sửa tay của ${ids.length} nhận xét và viết lại tự động? (Có thể Hoàn tác)`)) break;
        ids.forEach(id => { setReviewField(id, sid, 'text', ''); setReviewField(id, sid, 'basis', ''); });
        renderContent();
        break;
      }
      case 'undoBtn': doUndo(); break;
      case 'redoBtn': doRedo(); break;
      case 'manageClasses': openClassManager(); break;
      case 'addClassBtn': addClass(); break;
      case 'bulkAdd': $('#bulkNames').value = ''; $('#bulkDialog').showModal(); break;
      case 'addCol': openAddColumn(); break;
      case 'delCol': openDeleteColumn(); break;
      case 'addSession': addSession(); break;
      case 'addPlan': {
        const sh = sheetData(ui.cls, ui.sheet);
        sh.rows.push({ week: String(sh.rows.length + 1), date: '', skill: 'Listening', content: '', material: '', target: '', done: false, note: '' });
        sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['rows'], sh.rows);
        save();
        renderContent();
        break;
      }
      case 'exportCsv': exportCsv(); break;
      case 'printBtn': window.print(); break;
      case 'backupBtn': openBackup(); break;
      case 'copyBackup': copyBackup(); break;
      case 'fileBackup': backupFile(); break;
      case 'restoreBtn': $('#restoreText').value = ''; $('#restoreDialog').showModal(); break;
      case 'restorePasteOk': if (restoreText($('#restoreText').value)) $('#restoreDialog').close(); break;
      case 'restoreFile': $('#importFile').click(); break;
    }
  });

  // Ô điểm: khi bấm vào thì hiện số câu đúng để sửa, khi rời ô thì hiện điểm /10
  document.addEventListener('focusin', e => {
    const t = e.target;
    // chuyển sang ô khác: chốt bước hoàn tác của ô trước
    if (t.closest && t.closest('#content')) commitUndo();
    if (t.dataset && t.dataset.target !== undefined) t.dataset.orig = t.value;
    if (t.dataset && t.dataset.kind === 'score') {
      const tr = t.closest('tr[data-st]');
      const [sid, key] = t.dataset.cell.split('|');
      const v = getCell(sheetData(ui.cls, ui.sheet), tr.dataset.st, sid, key);
      t.value = num(v) === null ? '' : fmt(num(v));
      t.select();
    }
  });
  document.addEventListener('focusout', e => {
    const t = e.target;
    if (t.dataset && t.dataset.kind === 'score') {
      const tr = t.closest('tr[data-st]');
      const [sid, key] = t.dataset.cell.split('|');
      setTimeout(() => updateScoreCell(tr, sid, key), 0);
    }
  });

  document.addEventListener('dblclick', e => {
    const sl = e.target.closest && e.target.closest('[data-rensess]');
    if (sl) {
      const sh = sheetData(ui.cls, ui.sheet);
      const ses = sh.sessions.find(x => x.id === sl.dataset.rensess);
      if (!ses) return;
      const name = prompt('Tên buổi (để trống = dùng tên mặc định "Buổi n"):', ses.name || sessionLabel(sh, ses.id));
      if (name === null) return;
      const i = sh.sessions.indexOf(ses);
      if (!name.trim() || name.trim() === 'Buổi ' + (i + 1)) delete ses.name; else ses.name = name.trim();
      sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['sessions'], sh.sessions);
      save(); renderToolbar(); renderContent();
      return;
    }
    const mt = (e.target.closest && e.target.closest('button.month-tab[data-sheet]')) ||
      (e.target.closest && e.target.closest('#monthTabs') && document.querySelector('#monthTabs button.month-tab.active'));
    if (mt) { renameMonth(mt.dataset.sheet); return; }
    const lbl = e.target.closest('[data-rencol]');
    if (lbl) renameColumn(lbl.dataset.rencol);
  });

  // ---------- Kéo thả tiêu đề cột để đổi chỗ ----------
  let dragCol = null;
  function clearDropMarks() { document.querySelectorAll('#content th.drop-before, #content th.drop-after').forEach(th => th.classList.remove('drop-before', 'drop-after')); }
  $('#content').addEventListener('dragstart', e => {
    const th = e.target.closest && e.target.closest('th[data-dragcol]');
    if (!th) return;
    dragCol = { key: th.dataset.dragcol, sid: th.dataset.dragsess };
    th.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', dragCol.key); } catch (err) { /* ignore */ }
  });
  $('#content').addEventListener('dragover', e => {
    if (!dragCol) return;
    const th = e.target.closest && e.target.closest('th[data-dragcol]');
    clearDropMarks();
    if (!th || th.dataset.dragsess !== dragCol.sid || th.dataset.dragcol === dragCol.key) return;
    e.preventDefault();
    const r = th.getBoundingClientRect();
    th.classList.add(e.clientX > r.left + r.width / 2 ? 'drop-after' : 'drop-before');
  });
  $('#content').addEventListener('drop', e => {
    if (!dragCol) return;
    const th = e.target.closest && e.target.closest('th[data-dragcol]');
    e.preventDefault();
    if (th && th.dataset.dragsess === dragCol.sid) {
      commitUndo();
      const r = th.getBoundingClientRect();
      placeColumn(dragCol.key, th.dataset.dragcol, e.clientX > r.left + r.width / 2);
    }
    clearDropMarks();
    dragCol = null;
  });
  $('#content').addEventListener('dragend', () => {
    clearDropMarks();
    document.querySelectorAll('#content th.dragging').forEach(th => th.classList.remove('dragging'));
    dragCol = null;
  });

  // ---------- Di chuyển giữa các ô bằng phím mũi tên (như Excel) ----------
  const NAV_SEL = 'input:not([type=hidden]):not([type=date]):not([type=checkbox]), textarea, select, button.att-btn, input[type=checkbox]';
  function navCells(tr) {
    return [...tr.querySelectorAll(NAV_SEL)].filter(el => !el.disabled && el.offsetParent !== null);
  }
  function navRows() {
    return [...document.querySelectorAll('#content thead tr.totals-row, #content tbody tr')].filter(tr => navCells(tr).length);
  }
  function centerX(el) { const r = (el.closest('td,th') || el).getBoundingClientRect(); return r.left + r.width / 2; }
  /** Cuộn để ô không bị cột cố định bên trái / hàng tiêu đề che mất */
  function ensureVisible(el) {
    const wrap = $('#content');
    const cell = el.closest('td,th') || el;
    const r = cell.getBoundingClientRect(), w = wrap.getBoundingClientRect();
    let leftEdge = w.left;
    wrap.querySelectorAll('thead tr:first-child th.sticky').forEach(th => { leftEdge = Math.max(leftEdge, th.getBoundingClientRect().right); });
    const head = wrap.querySelector('thead');
    const topEdge = head && !cell.closest('thead') ? head.getBoundingClientRect().bottom : w.top;
    const isSticky = cell.classList.contains('sticky');
    if (!isSticky && r.left < leftEdge) wrap.scrollLeft -= (leftEdge - r.left) + 4;
    else if (r.right > w.right) wrap.scrollLeft += (r.right - w.right) + 4;
    if (r.top < topEdge) wrap.scrollTop -= (topEdge - r.top) + 4;
    else if (r.bottom > w.bottom) wrap.scrollTop += (r.bottom - w.bottom) + 4;
  }
  function goTo(el) {
    if (!el) return false;
    el.focus({ preventScroll: true });
    ensureVisible(el);
    if (el.tagName === 'INPUT' && el.type === 'text' && el.select) { try { el.select(); } catch (err) { /* ignore */ } }
    return true;
  }
  function moveFrom(el, dir) {
    const tr = el.closest('tr');
    if (!tr) return false;
    if (dir === 'left' || dir === 'right') {
      const cells = navCells(tr);
      const i = cells.indexOf(el);
      return goTo(cells[i + (dir === 'right' ? 1 : -1)]);
    }
    const rows = navRows();
    let i = rows.indexOf(tr);
    const x = centerX(el);
    while (true) {
      i += dir === 'down' ? 1 : -1;
      if (i < 0 || i >= rows.length) return false;
      const cells = navCells(rows[i]);
      // ô trong dòng kia nằm thẳng cột nhất (kể cả ô gộp nhiều cột như dòng ghi chú)
      let best = null, bestD = Infinity;
      cells.forEach(c => {
        const box = (c.closest('td,th') || c).getBoundingClientRect();
        const d = x >= box.left && x <= box.right ? 0 : Math.min(Math.abs(x - box.left), Math.abs(x - box.right));
        if (d < bestD) { bestD = d; best = c; }
      });
      if (best) return goTo(best);
    }
  }
  /** Ô chữ dài (tên, ghi chú): chỉ nhảy ô khi con trỏ đã ở đầu / cuối */
  function caretAllows(el, dir) {
    const isLongText = el.tagName === 'TEXTAREA' || el.classList.contains('name') || (el.dataset.plan && el.tagName === 'INPUT');
    if (!isLongText) return true;
    let a, b;
    try { a = el.selectionStart; b = el.selectionEnd; } catch (err) { return true; }
    if (a == null) return true;
    const len = el.value.length;
    if (dir === 'left') return a === 0 && b === 0;
    if (dir === 'right') return a === len && b === len;
    if (el.tagName !== 'TEXTAREA') return true;
    if (dir === 'up') return el.value.lastIndexOf('\n', a - 1) === -1;
    return el.value.indexOf('\n', b) === -1;
  }
  $('#content').addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    const el = e.target;
    if (!el.matches || !el.matches(NAV_SEL)) return;
    const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
    let dir = map[e.key];
    // Enter ở ô nhập (không phải ô ghi chú / nút) = xuống ô dưới, Shift+Enter = lên
    if (e.key === 'Enter' && el.tagName === 'INPUT') dir = e.shiftKey ? 'up' : 'down';
    if (!dir) return;
    if (e.shiftKey && e.key !== 'Enter') return;           // Shift+mũi tên: để chọn chữ
    if (el.tagName === 'SELECT' && (dir === 'up' || dir === 'down')) return;
    if (!caretAllows(el, dir)) return;
    if (moveFrom(el, dir)) e.preventDefault();
    else if (e.key === 'Enter') e.preventDefault();
  });

  // Ctrl+Z hoàn tác, Ctrl+Y / Ctrl+Shift+Z làm lại (Cmd trên Mac)
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k !== 'z' && k !== 'y') return;
    const t = e.target;
    // ô ghi chú và các ô ngoài bảng (thêm HS, hộp thoại): để trình duyệt tự hoàn tác chữ
    if (t.tagName === 'TEXTAREA' || (t.matches && t.matches('input, select') && !$('#content').contains(t))) return;
    if (document.querySelector('dialog[open]')) return;
    e.preventDefault();
    if (k === 'y' || e.shiftKey) doRedo(); else doUndo();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.id === 'newClassName') { e.preventDefault(); addClass(); return; }
    if (e.key === 'Enter' && e.target.id === 'newStudent') {
      e.preventDefault();
      $('#addStudent').click();
    }
  });

  $('#bulkDialog').addEventListener('close', () => {
    if ($('#bulkDialog').returnValue === 'ok') addStudents($('#bulkNames').value.split(/\r?\n/));
  });
  $('#colDialog').addEventListener('close', () => {
    const name = $('#colName').value.trim();
    if ($('#colDialog').returnValue === 'ok' && name) addColumn(name, $('#colType').value, pickedSessions($('#colSessions')));
  });
  $('#delColDialog').addEventListener('close', () => {
    if ($('#delColDialog').returnValue !== 'ok') return;
    const sids = pickedSessions($('#delColSessions'));
    if (!sids.length) { alert('Hãy chọn ít nhất một buổi.'); return; }
    deleteColumn($('#delColSel').value, sids);
  });

  $('#importFile').addEventListener('change', e => {
    const f = e.target.files[0];
    if (f) restore(f);
    e.target.value = '';
  });

  $('#fontSel').addEventListener('change', e => { ui.font = e.target.value; saveUI(); applyFont(); fixHeader(); });
  $('#sizeSel').addEventListener('change', e => { ui.size = Number(e.target.value); saveUI(); applyFont(); fixHeader(); });
  window.addEventListener('resize', fixHeader);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fixHeader);

  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'perPage') { ui.perPage = t.value; saveUI(); renderContent(); return; }
    if (t.dataset.rvm) {
      const sel = [...document.querySelectorAll('#toolbar [data-rvm]:checked')].map(x => x.dataset.rvm);
      if (!sel.length) { t.checked = true; toast('Cần chọn ít nhất một tháng'); return; }
      ui.reviewMonths[ui.cls] = sel; saveUI(); renderToolbar(); renderContent(); return;
    }
    if (t.dataset.sdate) {
      const sh = sheetData(ui.cls, ui.sheet);
      const ses = sh.sessions.find(x => x.id === t.dataset.sdate);
      if (ses) {
        setSessionDate(sh, ses, t.value);
      }
      return;
    }
    if (t.type === 'checkbox' && t.dataset.cell) { setCell(t, t.checked); return; }
    if (t.dataset.plan && (t.type === 'checkbox' || t.tagName === 'SELECT' || t.type === 'date')) setPlan(t);
  });

  document.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.target) {
      const sh = sheetData(ui.cls, ui.sheet);
      const v = num(t.value);
      const stId = t.dataset.target;
      // Đổi mục tiêu: tháng nào đã đạt mục tiêu cũ (đang bôi xanh) thì giữ mục tiêu cũ cho tháng đó
      const orig = num(t.dataset.orig);
      if (orig !== null && v !== orig) {
        sh.sessions.forEach(ses => {
          if (sh.targetAt && sh.targetAt[stId] && sh.targetAt[stId][ses.id] !== undefined) return;
          const hit = colsFor(sh, ses.id).some(c => c.type === 'score' && !c.noTarget &&
            (toTen(getCell(sh, stId, ses.id, c.key), getTotal(sh, ses.id, c.key)) ?? -1) >= orig);
          if (!hit) return;
          if (!sh.targetAt) sh.targetAt = {};
          if (!sh.targetAt[stId]) sh.targetAt[stId] = {};
          sh.targetAt[stId][ses.id] = orig;
          sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['targetAt', stId, ses.id], orig);
        });
      }
      if (v === null) delete sh.targets[stId]; else sh.targets[stId] = v;
      sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['targets', t.dataset.target], v === null ? undefined : v);
      save();
      const tr = t.closest('tr[data-st]');
      tr.querySelectorAll('input[data-kind="score"]').forEach(inp => {
        const [sid, key] = inp.dataset.cell.split('|');
        updateScoreCell(tr, sid, key);
      });
      return;
    }
    if (t.dataset.name) {
      const st = classData(ui.cls).students.find(s => s.id === t.dataset.name);
      if (st) { st.name = t.value; sync(COL_CLASSES, ui.cls, ['students', st.id, 'name'], st.name); save(); }
      return;
    }
    if (t.dataset.total) {
      const [sid, key] = t.dataset.total.split('|');
      const sh = sheetData(ui.cls, ui.sheet);
      if (!sh.totals[sid]) sh.totals[sid] = {};
      const v = num(t.value);
      if (v === null) delete sh.totals[sid][key]; else sh.totals[sid][key] = v;
      sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['totals', sid, key], v === null ? undefined : v);
      save();
      document.querySelectorAll('#content tbody tr[data-st]').forEach(tr => { updateScoreCell(tr, sid, key); updateRow(tr); });
      updateFooter();
      return;
    }
    if (t.dataset.rv) {
      autoSize(t);
      saveShortNote(t.closest('[data-card]'), t.dataset.rv, t.value);
      return;
    }
    if (t.dataset.rvtext) {
      autoSize(t);
      const st = classData(ui.cls).students.find(s => s.id === t.dataset.rvtext);
      const auto = st ? generateComment(st, reviewMonth(), reviewItem(st.id, reviewMonth())) : '';
      const manual = t.value === auto ? '' : t.value;
      setReviewField(t.dataset.rvtext, reviewMonth(), 'text', manual);
      setReviewField(t.dataset.rvtext, reviewMonth(), 'basis', manual ? basisOf(reviewItem(t.dataset.rvtext, reviewMonth())) : '');
      const card = t.closest('[data-card]');
      const edited = t.value !== auto && !!t.value;
      card.querySelector('.rv-flag').hidden = !edited;
      card.querySelector('[data-rvregen]').hidden = !edited;
      return;
    }
    if (t.dataset.note) {
      const [sid, key] = t.dataset.note.split('|');
      const sh = sheetData(ui.cls, ui.sheet);
      if (!sh.notes) sh.notes = {};
      if (!sh.notes[sid]) sh.notes[sid] = {};
      if (t.value) sh.notes[sid][key] = t.value; else delete sh.notes[sid][key];
      sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['notes', sid, key], t.value || undefined);
      save();
      return;
    }
    if (t.dataset.kind === 'score') { setCell(t, num(t.value)); return; }
    if (t.dataset.cell && t.type === 'text' && !t.dataset.kind) { setCell(t, t.value === '' ? null : t.value); return; }
    if (t.dataset.plan && t.type !== 'checkbox' && t.tagName !== 'SELECT' && t.type !== 'date') setPlan(t);
  });

  function writeCell(stId, sid, key, value) {
    const sh = sheetData(ui.cls, ui.sheet);
    if (!sh.data[stId]) sh.data[stId] = {};
    if (!sh.data[stId][sid]) sh.data[stId][sid] = {};
    if (value === null || value === false) delete sh.data[stId][sid][key];
    else sh.data[stId][sid][key] = value;
    sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['data', stId, sid, key], value === null || value === false ? undefined : value);
    save();
  }

  function setCell(input, value) {
    const tr = input.closest('tr[data-st]');
    const [sid, key] = input.dataset.cell.split('|');
    writeCell(tr.dataset.st, sid, key, value);
    if (input.dataset.kind === 'score') updateScoreCell(tr, sid, key);
    updateRow(tr);
    updateFooter();
  }

  function setPlan(input) {
    const tr = input.closest('tr[data-row]');
    const sh = sheetData(ui.cls, ui.sheet);
    const row = sh.rows[Number(tr.dataset.row)];
    const f = input.dataset.plan;
    row[f] = input.type === 'checkbox' ? input.checked : input.value;
    if (f === 'done') tr.classList.toggle('done', input.checked);
    sync(COL_SHEETS, sheetDocId(ui.cls, ui.sheet), ['rows'], sh.rows);
    save();
  }

  // ---------- Trang chọn vai trò: Phụ huynh (chỉ xem điểm của con) / Giáo viên (mật khẩu) ----------
  function markReady() { if (dataReady) return; dataReady = true; readyCbs.splice(0).forEach(f => f()); }
  function whenReady(f) { if (dataReady) f(); else readyCbs.push(f); }
  const normName = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
  /** Tìm học sinh theo tên (không phân biệt dấu, hoa thường; gõ thiếu cũng được: "thu an", "an") */
  function findStudents(q) {
    const n = normName(q);
    if (n.length < 2) return [];
    const toks = n.split(' ');
    const out = [];
    siteClasses().forEach(c => classData(c.id).students.forEach(st => {
      const sn = normName(st.name), words = sn.split(' ');
      if (sn.includes(n) || toks.every(t => words.some(w => w.startsWith(t)))) out.push({ cid: c.id, stId: st.id, name: st.name, exact: sn === n });
    }));
    return out.sort((a, b) => (b.exact - a.exact) || a.name.localeCompare(b.name, 'vi'));
  }
  function setRole(r) { try { if (r) localStorage.setItem(ROLE_KEY, r); else localStorage.removeItem(ROLE_KEY); } catch (e) { /* bỏ qua */ } }
  function getRole() { try { return localStorage.getItem(ROLE_KEY); } catch (e) { return null; } }
  function showGate(step) {
    document.documentElement.classList.add('need-role');
    ['rgPick', 'rgParent', 'rgTeacher'].forEach(id => { $('#' + id).hidden = id !== step; });
    if (step === 'rgParent') { $('#rgName').focus(); searchParent(); }
    if (step === 'rgTeacher') { $('#rgMsg').textContent = ''; $('#rgPass').value = ''; $('#rgPass').focus(); }
  }
  function hideGate() { document.documentElement.classList.remove('need-role'); }
  function searchParent() {
    const box = $('#rgResults'), q = $('#rgName').value;
    if (normName(q).length < 2) { box.innerHTML = '<p class="rg-hint">Gõ ít nhất 2 chữ của tên con, web sẽ tự tìm.</p>'; return; }
    if (!dataReady) { box.innerHTML = '<p class="rg-hint">⏳ Đang tải dữ liệu điểm…</p>'; whenReady(searchParent); return; }
    const list = findStudents(q).slice(0, 12);
    if (!list.length) { box.innerHTML = '<p class="rg-hint">Không tìm thấy học sinh tên này. Kiểm tra lại tên (có thể gõ không dấu) hoặc hỏi giáo viên.</p>'; return; }
    box.innerHTML = '<p class="rg-hint">Chọn đúng tên của con:</p>' + list.map(x => {
      const av = avatarOf(x.name);
      return `<button type="button" class="rg-hit" data-pcid="${esc(x.cid)}" data-pst="${esc(x.stId)}"><span class="av" style="--ah:${av.hue}">${esc(av.ch)}</span><b>${esc(x.name)}</b><small>${esc(className(x.cid))}</small><span class="rg-go">Xem điểm ›</span></button>`;
    }).join('');
  }
  function enterParent(cid, stId) {
    PARENT = { cid, stId };
    childScrolled = false;
    document.documentElement.classList.add('parent-mode');
    try { localStorage.setItem(PARENT_KEY, JSON.stringify(PARENT)); } catch (e) { /* bỏ qua */ }
    setRole('parent');
    ui.cls = cid; ui.sheet = 'trenlop'; ui.session = 'all';
    pickCurrentMonth();
    hideGate();
    renderAll();
  }
  function exitRole() {
    PARENT = null;
    document.documentElement.classList.remove('parent-mode');
    setRole(null);
    try { localStorage.removeItem(PARENT_KEY); } catch (e) { /* bỏ qua */ }
    $('#moreMenu').hidden = true;
    renderAll();
    showGate('rgPick');
  }
  let childScrolled = false;
  function markChild() {
    document.querySelectorAll('#content input, #content textarea, #content select').forEach(i => { i.readOnly = true; i.tabIndex = -1; if (i.tagName === 'SELECT') i.disabled = true; });
    const tr = document.querySelector(`#content tr[data-st="${CSS.escape(PARENT.stId)}"]`);
    if (!tr) return;
    tr.classList.add('my-child');
    if (!childScrolled) { childScrolled = true; setTimeout(() => tr.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60); }
  }
  // Phụ huynh: chặn mọi thao tác sửa trong bảng (chỉ xem, chuyển trang buổi / tháng)
  const blockIn = e => PARENT && e.target.closest && (e.target.closest('#content') || e.target.closest('#monthTabs [data-delmonth], #monthTabs [data-renmonth], #addMonth'));
  ['beforeinput', 'paste', 'drop', 'dblclick', 'dragstart'].forEach(ev => document.addEventListener(ev, e => { if (blockIn(e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true));
  document.addEventListener('click', e => {
    if (!blockIn(e)) return;
    if (e.target.closest('button, input, label, select, textarea, [data-attcell]')) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  document.addEventListener('keydown', e => {
    if (!PARENT) return;
    if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); }
    if (e.target.closest && e.target.closest('#content') && (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  // Sự kiện của trang chọn vai trò
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-role], [data-rgback], [data-pcid], [data-exitrole]');
    if (!t) return;
    if (t.dataset.exitrole) { e.preventDefault(); if (PARENT || confirm('Thoát chế độ giáo viên? Lần sau vào cần nhập lại mật khẩu.')) exitRole(); return; }
    if (t.dataset.role) { showGate(t.dataset.role === 'parent' ? 'rgParent' : 'rgTeacher'); return; }
    if (t.dataset.rgback) { showGate('rgPick'); return; }
    if (t.dataset.pcid) enterParent(t.dataset.pcid, t.dataset.pst);
  });
  let rgTimer = null;
  $('#rgName').addEventListener('input', () => { clearTimeout(rgTimer); rgTimer = setTimeout(searchParent, 200); });
  $('#rgName').addEventListener('keydown', e => { if (e.key === 'Enter') { const f = $('#rgResults .rg-hit'); if (f && $('#rgResults').querySelectorAll('.rg-hit').length === 1) f.click(); } });
  $('#rgTeacherForm').addEventListener('submit', e => {
    e.preventDefault();
    if ($('#rgPass').value.trim() === TEACHER_PASSWORD) { setRole('teacher'); hideGate(); renderAll(); return; }
    $('#rgMsg').textContent = 'Sai mật khẩu, thử lại nhé.';
    $('#rgPass').select();
  });

  if (SITE) {
    document.title = 'Sổ Điểm – ' + SITE_NAME;
    document.querySelectorAll('.sb-title small, #roleGate .auth-sub').forEach(el => { el.textContent = 'Tiếng Anh · ' + SITE_NAME; });
    document.querySelectorAll('a[href="./"]').forEach(a => { a.href = './?lop=' + SITE; });
  }
  setupChamPhieu();
  renderFontControls();
  setTimeout(markReady, 8000);   // mạng chậm / không kết nối được: dùng dữ liệu đã lưu trên máy
  // vai trò đã chọn trên máy này
  (function initRole() {
    const role = getRole();
    if (role === 'teacher') { hideGate(); return; }
    let p = null;
    try { p = JSON.parse(localStorage.getItem(PARENT_KEY) || 'null'); } catch (e) { p = null; }
    if (role === 'parent' && p && p.cid && p.stId && inSite(classEntry(p.cid) || { id: p.cid })) {
      PARENT = p;
      document.documentElement.classList.add('parent-mode');
      ui.cls = p.cid; ui.sheet = 'trenlop';
      hideGate();
      // dữ liệu tải xong mà không còn học sinh này → về trang chọn
      whenReady(() => { if (PARENT && (!inSite(classEntry(PARENT.cid) || {}) || !classData(PARENT.cid).students.some(x => x.id === PARENT.stId))) exitRole(); });
      return;
    }
    showGate('rgPick');
  })();
  if (isClassScore(ui.sheet)) pickCurrentMonth();   // mở web: hiện sheet đúng tháng hiện tại
  renderAll();
  baseline = clone(state);
})();
