/* Khung giống Sổ điểm cho bản website: thanh bên (đổi trang, chọn lớp), đầu trang, tab gạch chân. Nền, font lấy theo lựa chọn ở Sổ điểm. */
(() => {
  const UI_KEY = 'so-diem-ui-v1';
  let ui = {}; try { ui = JSON.parse(localStorage.getItem(UI_KEY)) || {}; } catch (e) {}
  const saveUI = patch => { try { localStorage.setItem(UI_KEY, JSON.stringify(Object.assign(JSON.parse(localStorage.getItem(UI_KEY)) || {}, patch))); } catch (e) {} };
  const FONTS = { 'Be Vietnam Pro': 1, Nunito: 1, Quicksand: 1, Lexend: 1, Montserrat: 1, Inter: 1, Roboto: 1, Arial: 0, 'Times New Roman': 0 };
  if (ui.font in FONTS && ui.font !== 'Be Vietnam Pro') {
    document.documentElement.style.setProperty('--font', `'${ui.font}', system-ui, sans-serif`);
    if (FONTS[ui.font]) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${ui.font.replace(/ /g, '+')}:wght@400;500;600;700&display=swap`; document.head.append(l); }
  }

  const box = document.createElement('div'); box.className = 'app'; box.id = 'app';
  box.innerHTML = `
    <aside class="sidebar" id="sidebar">
      <a class="sb-brand" href="../" title="Về Sổ điểm"><span class="sb-logo">✦</span><span class="sb-title"><b>Sổ Điểm</b><small>Tiếng Anh</small></span></a>
      <nav class="sb-list" aria-label="Chuyển trang">
        <a class="sb-item" href="../" title="Sổ điểm"><span class="sb-av">📒</span><span class="sb-name">Sổ điểm</span></a>
        <a class="sb-item active" href="#cham" aria-current="page" title="Chấm phiếu"><span class="sb-av">📝</span><span class="sb-name">Chấm phiếu</span></a>
      </nav>
      <div class="sb-section">Lớp học</div>
      <nav class="sb-list" id="sbClasses" aria-label="Chọn lớp"></nav>
      <div class="sb-bottom"><button type="button" class="btn sb-bgbtn" data-bgopen="1">🎨 Đổi nền</button></div>
    </aside>
    <div class="sb-overlay" id="sbOverlay"></div>
    <div class="main-col">
      <header class="topbar">
        <button class="icon-btn" id="sbToggle" type="button" title="Thu gọn / mở thanh bên" aria-label="Thu gọn hoặc mở thanh bên">☰</button>
        <div class="crumb"><span class="crumb-root">Chấm phiếu</span><span class="crumb-sep">/</span><b id="crumbName"></b><span class="pill-live" id="crumbStat"></span></div>
        <div class="top-right"></div>
      </header>
    </div>`;
  const q = s => box.querySelector(s), bar = document.querySelector('header.bar'), main = document.querySelector('main');
  q('.top-right').append(bar.querySelector('#sync'));
  const pick = bar.querySelector('.exam-pick'), lbl = document.createElement('span');
  lbl.className = 'mt-label'; lbl.textContent = '📝 Bài kiểm tra:'; pick.prepend(lbl);
  const tabs = bar.querySelector('.tabs'), IC = { lop: '👥', phieu: '📄', 'dap-an': '✅', cham: '📷', 'ket-qua': '📊' };
  tabs.querySelectorAll('button').forEach(b => { const i = document.createElement('span'); i.className = 'tab-ic'; i.setAttribute('aria-hidden', 'true'); i.textContent = IC[b.dataset.tab]; b.prepend(i); });
  bar.before(box); bar.remove();
  main.prepend(tabs, pick); q('.main-col').append(main);

  const dlg = document.createElement('dialog'); dlg.id = 'bgDialog';
  dlg.innerHTML = '<h2>🎨 Đổi nền</h2><p class="muted small">Dùng chung với Sổ điểm, chỉ lưu trên máy này.</p><div id="bgBody"></div><div class="dialog-actions"><button type="button" class="btn primary" data-bgclose="1">Xong</button></div>';
  document.body.append(dlg);

  const narrow = () => matchMedia('(max-width: 900px)').matches, close = () => box.classList.remove('sb-open');
  box.classList.toggle('sb-collapsed', !!ui.sbCollapsed);
  q('#sbToggle').addEventListener('click', () => { if (narrow()) box.classList.toggle('sb-open'); else saveUI({ sbCollapsed: box.classList.toggle('sb-collapsed') }); });
  q('#sbOverlay').addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  q('.sb-list .active').addEventListener('click', close);
  q('.sb-bgbtn').addEventListener('click', close);

  const onLop = () => !document.querySelector('#p-lop').hidden;
  // mở bài mới nhất của lớp; false = lớp chưa có bài nào
  const openExamOf = id => {
    if (exam().classId === id) return true;
    const to = store.exams.filter(e => e.classId === id).pop();
    if (to) { store.cur = to.id; last = null; persist(); }
    return !!to;
  };
  const chooseClass = id => {
    if (!openExamOf(id)) go('lop');
    curCls = id; renderAll(); close();
  };
  const paint = () => {
    const nav = q('#sbClasses'), e = exam(), on = onLop() ? curCls : e && e.classId; nav.textContent = '';
    const add = (cls, av, name, title, cnt, fn) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'sb-item ' + cls; b.title = title; b.onclick = fn;
      [['sb-av', av], ['sb-name', name], ...(cnt == null ? [] : [['cnt', cnt]])].forEach(([c, t]) => { const s = document.createElement('span'); s.className = c; s.textContent = t; b.append(s); });
      nav.append(b);
    };
    sorted().forEach(c => add(c.id === on ? 'active' : '', c.name.replace(/lớp/i, '').trim().slice(0, 4) || '•', c.name, c.name, c.students.length, () => chooseClass(c.id)));
    add('sb-manage', '⚙', 'Quản lý lớp', 'Thêm lớp, sửa danh sách học sinh', null, () => { go('lop'); close(); });
    const c = classById(on), n = store.results.filter(r => r.examId === (e && e.id)).length, nEx = store.exams.filter(x => x.classId === on).length;
    q('#crumbName').textContent = c ? c.name : 'Chưa chọn lớp';
    q('#crumbStat').textContent = c ? `${c.students.length} học sinh · ${onLop() ? nEx + ' bài kiểm tra' : n + ' phiếu đã chấm'}` : `${n} phiếu đã chấm`;
  };
  // các hàm vẽ của app gọi nhau qua tên toàn cục nên bọc lại là thanh bên luôn cập nhật theo
  for (const f of ['renderExamSel', 'renderClasses', 'renderResults']) { const old = window[f]; window[f] = (...a) => { const r = old(...a); paint(); return r; }; }
  // tab Lớp và các tab khác luôn nói về cùng một lớp
  const oldGo = window.go;
  window.go = t => {
    const was = onLop(); oldGo(t);
    if (was !== onLop()) { if (was) { if (curCls) openExamOf(curCls); } else curCls = exam().classId || curCls; renderAll(); }
    box.classList.toggle('on-lop', onLop());
  };
  box.classList.toggle('on-lop', onLop());
  paint();
})();
