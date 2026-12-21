/* Đổi nền: màu pastel, ombre hoặc ảnh từ máy – riêng cho nền trang và thanh bên.
 * Lưu trên trình duyệt của máy này (mỗi người tự chọn nền của mình). */
(function () {
  'use strict';
  const KEY = 'so-diem-bg-v1';
  const IMG_KEY = t => 'so-diem-bg-img-' + t;
  const PASTEL = [
    ['Hồng', '#fdf2f8'], ['Đào', '#ffedd5'], ['Vàng kem', '#fef9c3'], ['Chanh', '#ecfccb'],
    ['Bạc hà', '#ccfbf1'], ['Xanh trời', '#e0f2fe'], ['Oải hương', '#ede9fe'], ['Xám sương', '#f1f5f9'],
  ];
  const OMBRE = [
    ['Biển xanh', 'linear-gradient(135deg, #e0f2fe 0%, #dbeafe 45%, #ede9fe 100%)'],
    ['Hoàng hôn', 'linear-gradient(135deg, #ffe4e6 0%, #fed7aa 55%, #fde68a 100%)'],
    ['Bạc hà', 'linear-gradient(135deg, #ccfbf1 0%, #d1fae5 50%, #e0f2fe 100%)'],
    ['Kẹo bông', 'linear-gradient(135deg, #fce7f3 0%, #e0e7ff 50%, #cffafe 100%)'],
    ['Đào hồng', 'linear-gradient(135deg, #ffedd5 0%, #fce7f3 100%)'],
    ['Tím mộng', 'linear-gradient(135deg, #ede9fe 0%, #fae8ff 50%, #fce7f3 100%)'],
    ['Chanh mật', 'linear-gradient(135deg, #ecfccb 0%, #fef9c3 100%)'],
    ['Bầu trời', 'linear-gradient(180deg, #bfdbfe 0%, #e0f2fe 45%, #f8fafc 100%)'],
  ];
  const DEF = { page: { type: 'default', dim: 0.35 }, sb: { type: 'default', dim: 0.55 } };

  let cfg;
  try { cfg = Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { cfg = JSON.parse(JSON.stringify(DEF)); }
  const getImg = t => { try { return localStorage.getItem(IMG_KEY(t)) || ''; } catch (e) { return ''; } };
  const saveCfg = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* bỏ qua */ } };

  /** giá trị CSS background cho 1 vùng; '' = mặc định */
  function cssOf(t, forSidebar) {
    const c = cfg[t] || DEF[t];
    if (c.type === 'color' || c.type === 'grad') return c.v || '';
    if (c.type === 'img') {
      const img = getImg(t);
      if (!img) return '';
      const d = Math.max(0, Math.min(0.9, Number(c.dim) || 0));
      const veil = `linear-gradient(rgba(255,255,255,${d}), rgba(255,255,255,${d}))`;
      return `${veil}, url("${img}") center / cover no-repeat${forSidebar ? '' : ' fixed'}`;
    }
    return '';
  }
  function apply() {
    const page = cssOf('page', false);
    document.body.style.background = page;
    document.body.classList.toggle('has-bg', !!page);
    const sb = document.getElementById('sidebar');
    if (sb) {
      let v = cfg.sb.type === 'same' ? cssOf('page', true) : cssOf('sb', true);
      sb.style.background = v;
      sb.classList.toggle('has-bg', !!v);
    }
  }

  // ---------- Hộp thoại ----------
  let target = 'page';
  function sw(kind, name, val) {
    const c = cfg[target];
    const on = c.type === kind && c.v === val;
    return `<button type="button" class="bg-sw ${on ? 'on' : ''}" data-bgkind="${kind}" data-bgval="${val.replace(/"/g, '&quot;')}" title="${name}" style="background:${val}"><span>${name}</span></button>`;
  }
  function render() {
    const dlg = document.getElementById('bgDialog');
    const c = cfg[target];
    const img = getImg(target);
    const isSb = target === 'sb';
    dlg.querySelector('#bgBody').innerHTML = `
      <div class="bg-seg">
        <button type="button" data-bgtarget="page" class="${target === 'page' ? 'on' : ''}">🖼️ Nền trang</button>
        <button type="button" data-bgtarget="sb" class="${isSb ? 'on' : ''}">📁 Nền thanh bên</button>
      </div>
      <div class="bg-quick">
        <button type="button" class="bg-sw bg-def ${c.type === 'default' ? 'on' : ''}" data-bgkind="default" data-bgval=""><span>Mặc định</span></button>
        ${isSb ? `<button type="button" class="bg-sw bg-same ${c.type === 'same' ? 'on' : ''}" data-bgkind="same" data-bgval=""><span>Giống nền trang</span></button>` : ''}
      </div>
      <div class="bg-h">🍬 Màu pastel</div>
      <div class="bg-grid">${PASTEL.map(([n, v]) => sw('color', n, v)).join('')}</div>
      <div class="bg-h">🌈 Ombre</div>
      <div class="bg-grid">${OMBRE.map(([n, v]) => sw('grad', n, v)).join('')}</div>
      <div class="bg-row">
        <label class="bg-pick">🎨 Màu tuỳ chọn <input type="color" id="bgColor" value="${c.type === 'color' && /^#/.test(c.v || '') ? c.v : '#e0f2fe'}"></label>
        <label class="btn bg-file">📷 Ảnh từ máy…<input type="file" id="bgFile" accept="image/*" hidden></label>
      </div>
      ${img ? `<div class="bg-img ${c.type === 'img' ? 'on' : ''}">
        <button type="button" class="bg-thumb" data-bgkind="img" data-bgval="" style="background-image:url('${img}')" title="Dùng ảnh này"></button>
        <div class="bg-img-ctl">
          <label>Làm mờ ảnh cho dễ đọc <input type="range" id="bgDim" min="0" max="0.9" step="0.05" value="${Number(c.dim) || 0}"></label>
          <button type="button" class="btn" id="bgDelImg">🗑 Xoá ảnh</button>
        </div></div>` : ''}
      <p class="dialog-msg" id="bgMsg"></p>`;
  }
  function msg(t) { const m = document.getElementById('bgMsg'); if (m) m.textContent = t; }

  /** thu nhỏ ảnh (cạnh dài ≤ 1920px, JPEG) để lưu được trong trình duyệt */
  function shrink(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onerror = () => rej(new Error('Không đọc được ảnh'));
      fr.onload = () => {
        const im = new Image();
        im.onerror = () => rej(new Error('File không phải ảnh'));
        im.onload = () => {
          const k = Math.min(1, 1920 / Math.max(im.width, im.height));
          const cv = document.createElement('canvas');
          cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          let q = 0.82, out = cv.toDataURL('image/jpeg', q);
          while (out.length > 1.6e6 && q > 0.4) { q -= 0.12; out = cv.toDataURL('image/jpeg', q); }
          res(out);
        };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  function set(kind, val) {
    cfg[target] = Object.assign({}, cfg[target], { type: kind, v: val });
    saveCfg(); apply(); render();
  }

  function init() {
    const dlg = document.getElementById('bgDialog');
    if (!dlg) return;
    apply();
    document.addEventListener('click', e => {
      const open = e.target.closest('[data-bgopen]');
      if (open) {
        e.preventDefault();
        const menu = document.getElementById('moreMenu'); if (menu) menu.hidden = true;
        render(); dlg.showModal(); return;
      }
      if (!dlg.contains(e.target)) return;
      const tg = e.target.closest('[data-bgtarget]');
      if (tg) { target = tg.dataset.bgtarget; render(); return; }
      const s = e.target.closest('[data-bgkind]');
      if (s) { set(s.dataset.bgkind, s.dataset.bgval); return; }
      if (e.target.id === 'bgDelImg') {
        try { localStorage.removeItem(IMG_KEY(target)); } catch (er) { /* bỏ qua */ }
        if (cfg[target].type === 'img') cfg[target].type = 'default';
        saveCfg(); apply(); render(); return;
      }
      if (e.target.closest('[data-bgclose]')) dlg.close();
    });
    dlg.addEventListener('input', e => {
      if (e.target.id === 'bgColor') { cfg[target] = Object.assign({}, cfg[target], { type: 'color', v: e.target.value }); saveCfg(); apply(); }
      if (e.target.id === 'bgDim') { cfg[target].dim = Number(e.target.value); saveCfg(); apply(); }
    });
    dlg.addEventListener('change', async e => {
      if (e.target.id === 'bgColor') render();
      if (e.target.id !== 'bgFile' || !e.target.files[0]) return;
      msg('Đang xử lý ảnh…');
      try {
        const data = await shrink(e.target.files[0]);
        try { localStorage.setItem(IMG_KEY(target), data); }
        catch (er) { msg('Ảnh quá lớn, trình duyệt không lưu được. Hãy chọn ảnh nhỏ hơn.'); return; }
        cfg[target] = Object.assign({}, cfg[target], { type: 'img' });
        saveCfg(); apply(); render();
        msg('✓ Đã đặt ảnh làm nền. Kéo thanh “Làm mờ” nếu chữ khó đọc.');
      } catch (er) { msg(er.message); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
